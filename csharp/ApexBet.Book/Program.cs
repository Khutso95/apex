using ApexBet.Book;
using System.Text.Json;

var builder = WebApplication.CreateBuilder(args);
var port = Environment.GetEnvironmentVariable("PORT") ?? "8787";
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.PropertyNameCaseInsensitive = true;
    options.SerializerOptions.DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull;
});

var app = builder.Build();
var dataDir = Environment.GetEnvironmentVariable("APEXBET_DATA");
var database = string.IsNullOrWhiteSpace(dataDir)
    ? Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "..", "server", "data", "apexbet.sqlite"))
    : Path.Combine(dataDir, "apexbet.sqlite");
var board = Path.Combine(app.Environment.ContentRootPath, "board.json");
var book = new BookEngine(new AccountStore(database), new Feed(board));

app.Use(async (context, next) =>
{
    context.Response.Headers["Access-Control-Allow-Origin"] = "*";
    context.Response.Headers["Access-Control-Allow-Headers"] = "content-type, authorization";
    context.Response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    if (context.Request.Method == "OPTIONS")
    {
        context.Response.StatusCode = 204;
        return;
    }
    await next();
});

var webIndex = Path.Combine(app.Environment.WebRootPath ?? "", "index.html");
var hostApp = File.Exists(webIndex);
if (hostApp) app.UseStaticFiles();
if (hostApp)
{
    app.MapGet("/ops", () => Results.Content(Pages.Board("/ops"), "text/html"));
    app.MapGet("/ops/bets", () => Results.Content(Pages.Bets("/ops"), "text/html"));
    app.MapGet("/ops/accounts", () => Results.Content(Pages.Accounts("/ops"), "text/html"));
    app.MapGet("/ops/event/{id}", (string id) => Results.Content(Pages.Event(id, "/ops"), "text/html"));
    app.MapGet("/ops/api", () => Results.Content(Pages.Api("/ops"), "text/html"));
}
else
{
    app.MapGet("/", () => Results.Content(Pages.Board(), "text/html"));
    app.MapGet("/bets", () => Results.Content(Pages.Bets(), "text/html"));
    app.MapGet("/accounts", () => Results.Content(Pages.Accounts(), "text/html"));
    app.MapGet("/event/{id}", (string id) => Results.Content(Pages.Event(id), "text/html"));
    app.MapGet("/api", () => Results.Content(Pages.Api(), "text/html"));
}
app.MapGet("/v1", () => Results.Json(ApiCatalog.Index(), Json.Options));
app.MapGet("/v1/desk", () => Results.Json(book.Desk(), Json.Options));
app.MapGet("/v1/health", () => Results.Json(new { ok = true, source = book.Source, database = "sqlite", runtime = "dotnet" }));
app.MapGet("/v1/board", () => Results.Json(new { source = book.Source, events = book.Board }, Json.Options));
app.MapGet("/v1/normalized", () => Results.Json(new { source = book.Source, prices = Gateway.Prices(book.Board) }, Json.Options));

app.MapGet("/v1/odds", async (HttpContext context) =>
{
    context.Response.Headers.ContentType = "text/event-stream";
    context.Response.Headers.CacheControl = "no-cache";
    var sub = book.SubscribeOdds(context.Response, context.RequestAborted);
    var payload = JsonSerializer.Serialize(new { source = book.Source, events = book.Board }, Json.Options);
    await context.Response.WriteAsync($"data: {payload}\n\n");
    await context.Response.Body.FlushAsync();
    try { await Task.Delay(Timeout.Infinite, context.RequestAborted); }
    catch (OperationCanceledException) { }
    book.Forget(sub);
});

app.MapGet("/v1/live", async (HttpContext context) =>
{
    var token = context.Request.Query["token"].ToString();
    var sub = book.SubscribeAccount(token, context.Response, context.RequestAborted);
    if (sub == null)
    {
        context.Response.StatusCode = 401;
        await context.Response.WriteAsJsonAsync(new { error = "Sign in again" });
        return;
    }
    context.Response.Headers.ContentType = "text/event-stream";
    context.Response.Headers.CacheControl = "no-cache";
    var view = book.Read(token);
    await context.Response.WriteAsync($"data: {JsonSerializer.Serialize(view, Json.Options)}\n\n");
    await context.Response.Body.FlushAsync();
    try { await Task.Delay(Timeout.Infinite, context.RequestAborted); }
    catch (OperationCanceledException) { }
    book.Forget(sub);
});

app.MapGet("/v1/account", (HttpContext context) =>
{
    var token = context.Request.Headers.Authorization.ToString();
    if (token.StartsWith("Bearer ")) token = token[7..];
    var view = book.Read(token);
    return view == null ? Results.Json(new { error = "Sign in again" }, statusCode: 401) : Results.Json(view, Json.Options);
});

app.MapPost("/v1/session", async (HttpContext context) =>
{
    var body = await context.Request.ReadFromJsonAsync<SessionBody>(Json.Options) ?? new SessionBody();
    if (string.IsNullOrWhiteSpace(body.UserId)) return Results.Json(new { error = "Missing account" }, statusCode: 400);
    return Results.Json(book.OpenSession(body.UserId, body.Transactions, body.Bets), Json.Options);
});

app.MapPost("/v1/{**path}", async (string path, HttpContext context) =>
{
    var token = context.Request.Headers.Authorization.ToString();
    if (token.StartsWith("Bearer ")) token = token[7..];
    var body = await context.Request.ReadFromJsonAsync<JsonElement>(Json.Options);
    var route = "/v1/" + path;
    object result = route switch
    {
        "/v1/bets" => book.PlaceBet(token, Int(body, "stakeCents"), Mode(body), Acceptance(body), Legs(body)),
        "/v1/deposits" => book.Deposit(token, Int(body, "cents"), Text(body, "method", "Card")),
        "/v1/withdrawals" => book.Withdraw(token, Int(body, "cents"), Text(body, "method", "Card")),
        "/v1/cashouts" => book.CashOut(token, Text(body, "betId", "")),
        "/v1/results" => book.SettleManual(token, Text(body, "betId", ""), Result(body)),
        "/v1/casino/reserve" => book.Reserve(token, Int(body, "amount"), Text(body, "memo", "Casino reserve")),
        "/v1/casino/settle" => book.SettleCasino(token, Int(body, "stake"), Int(body, "payout"), Text(body, "memo", "Casino settle")),
        "/v1/limits" => book.SetLimit(token, NullableInt(body, "dailyDepositCents")),
        "/v1/exclusion" => book.Exclude(token, Text(body, "span", "24h")),
        "/v1/reset" => book.Reset(token),
        _ => new { error = "Not found" },
    };
    var failed = result.GetType().GetProperty("error") != null;
    return Results.Json(result, Json.Options, statusCode: failed ? 400 : 200);
});

var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
_ = Task.Run(async () =>
{
    while (await timer.WaitForNextTickAsync())
    {
        try { book.Tick(); }
        catch (Exception ex) { Console.Error.WriteLine(ex); }
    }
});

if (hostApp) app.MapFallbackToFile("index.html");

app.Run();

static int Int(JsonElement body, string name) => body.TryGetProperty(name, out var value) && value.TryGetInt32(out var parsed) ? parsed : 0;
static int? NullableInt(JsonElement body, string name)
{
    if (!body.TryGetProperty(name, out var value) || value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined) return null;
    return value.TryGetInt32(out var parsed) ? parsed : null;
}
static string Text(JsonElement body, string name, string fallback) =>
    body.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? fallback : fallback;
static string Mode(JsonElement body)
{
    var mode = Text(body, "mode", "single");
    return mode is "parlay" or "each_way" ? mode : "single";
}
static string Acceptance(JsonElement body)
{
    var acceptance = Text(body, "acceptance", "higher");
    return acceptance is "all" or "reject" ? acceptance : "higher";
}
static string Result(JsonElement body)
{
    var result = Text(body, "result", "lost");
    return result is "won" or "void" ? result : "lost";
}
static List<BetLeg> Legs(JsonElement body)
{
    if (!body.TryGetProperty("legs", out var legs) || legs.ValueKind != JsonValueKind.Array) return [];
    return legs.Deserialize<List<BetLeg>>(Json.Options) ?? [];
}

sealed class SessionBody
{
    public string? UserId { get; set; }
    public List<Transaction>? Transactions { get; set; }
    public List<Bet>? Bets { get; set; }
}
