namespace ApexBet.Book;

static class ApiCatalog
{
    public static object Index() => new { name = "Apex Bet", version = "v1", routes = Routes };

    static readonly object[] Routes =
    [
        Route("GET", "/v1", "Open", "This index."),
        Route("GET", "/v1/health", "Open", "Whether the book is online."),
        Route("GET", "/v1/board", "Open", "Current events, scores, prices, and the live tracker."),
        Route("GET", "/v1/odds", "Open", "Live price stream. A goal or VAR review suspends that match before the frame is sent."),
        Route("GET", "/v1/normalized", "Open", "Prices mapped to matchId, marketType, and oddsDecimal."),
        Route("GET", "/v1/desk", "Open", "Accounts and the bets posted to this book."),
        Route("POST", "/v1/session", "Open", "Open a session. Body: userId, transactions, bets."),
        Route("GET", "/v1/account", "Bearer", "Cash, bets, and limits for the signed-in session."),
        Route("GET", "/v1/live", "Token", "Live account stream. Pass the session token as a query."),
        Route("POST", "/v1/bets", "Bearer", "Place a bet. Body: stakeCents, mode, acceptance, legs."),
        Route("POST", "/v1/deposits", "Bearer", "Add cash. Body: cents, method."),
        Route("POST", "/v1/withdrawals", "Bearer", "Take cash out. Body: cents, method."),
        Route("POST", "/v1/cashouts", "Bearer", "Cash out an open bet. Body: betId."),
        Route("POST", "/v1/results", "Bearer", "Settle a bet. Body: betId, result."),
        Route("POST", "/v1/casino/reserve", "Bearer", "Hold a casino stake. Body: amount, memo."),
        Route("POST", "/v1/casino/settle", "Bearer", "Pay a casino round. Body: stake, payout, memo."),
        Route("POST", "/v1/limits", "Bearer", "Set the daily deposit limit. Body: dailyDepositCents."),
        Route("POST", "/v1/exclusion", "Bearer", "Start a self-exclusion. Body: span."),
        Route("POST", "/v1/reset", "Bearer", "Reset one session back to the opening float."),
    ];

    static object Route(string method, string path, string auth, string detail) => new { method, path, auth, detail };
}
