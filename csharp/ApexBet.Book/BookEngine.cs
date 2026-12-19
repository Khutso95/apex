using System.Globalization;
using System.Text.Json;

namespace ApexBet.Book;

public sealed class BookEngine
{
    private readonly AccountStore _store;
    private readonly Feed _feed;
    private readonly Lock _gate = new();
    private readonly Dictionary<string, AccountState> _accounts = new();
    private readonly List<StreamSubscription> _odds = [];
    private readonly Dictionary<string, List<StreamSubscription>> _live = new();

    public BookEngine(AccountStore store, Feed feed)
    {
        _store = store;
        _feed = feed;
        foreach (var account in store.Load()) _accounts[account.UserId] = account;
    }

    public string Source => _feed.Source;
    public List<SportsEvent> Board => _feed.Snapshot();

    public object Desk()
    {
        lock (_gate)
        {
            var accounts = _accounts.Values
                .OrderBy(account => account.UserId, StringComparer.Ordinal)
                .Select(account =>
                {
                    var books = Ledger.Balances(account.Transactions);
                    return new
                    {
                        userId = account.UserId,
                        cash = MoneyText.Format(books["user_cash"]),
                        escrow = MoneyText.Format(books["liability_escrow"]),
                        openBets = account.Bets.Count(bet => bet.Status == "open"),
                        excludedUntil = account.Play.ExcludedUntil,
                    };
                })
                .ToList();
            var bets = _accounts.Values
                .SelectMany(account => account.Bets.Select(bet => new
                {
                    userId = account.UserId,
                    status = bet.Status,
                    type = bet.Type,
                    stake = MoneyText.Format(bet.Stake),
                    potential = MoneyText.Format(bet.Potential),
                    payout = bet.Payout is int paid ? MoneyText.Format(paid) : "—",
                    createdAt = bet.CreatedAt,
                    summary = string.Join(" · ", bet.Legs.Select(leg => string.IsNullOrWhiteSpace(leg.Label) ? leg.OutcomeId : leg.Label)),
                    match = bet.Legs.FirstOrDefault()?.EventLabel ?? "",
                }))
                .OrderByDescending(bet => bet.createdAt, StringComparer.Ordinal)
                .Take(100)
                .ToList();
            return new { accounts, bets };
        }
    }

    public void Tick()
    {
        var events = _feed.Tick();
        PublishOdds(events);
        Settle(events);
    }

    public BookView OpenSession(string userId, List<Transaction>? transactions, List<Bet>? bets)
    {
        lock (_gate)
        {
            if (_accounts.TryGetValue(userId, out var existing)) return View(existing);
            List<Transaction> floated;
            List<Bet> kept;
            try
            {
                var incoming = Ledger.EnsureFloat(transactions ?? []);
                if (Ledger.IdentityGap(Ledger.Balances(incoming)) == 0 && Ledger.Balanced(incoming))
                {
                    floated = incoming;
                    kept = bets ?? [];
                }
                else
                {
                    floated = Ledger.EnsureFloat([]);
                    kept = [];
                }
            }
            catch
            {
                floated = Ledger.EnsureFloat([]);
                kept = [];
            }
            var account = new AccountState
            {
                Token = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(24)).ToLowerInvariant(),
                UserId = userId,
                Transactions = floated,
                Bets = kept,
                Play = new PlayControls(),
            };
            _accounts[userId] = account;
            _store.Save(account);
            return View(account);
        }
    }

    public object PlaceBet(string token, int stakeCents, string mode, string acceptance, List<BetLeg> legs)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            var closed = Blocked(account);
            if (closed != null) return Error(closed);
            if (stakeCents < Limits.MinStake) return Error($"Minimum stake is {MoneyText.Format(Limits.MinStake)}");
            if (stakeCents > Limits.MaxStake) return Error($"Maximum stake is {MoneyText.Format(Limits.MaxStake)}");
            if (legs.Count == 0) return Error("Add a selection");
            var priced = Price(legs, acceptance);
            if (priced.Error != null) return Error(priced.Error);
            var rows = priced.Rows;
            var created = new List<Bet>();
            var txs = account.Transactions;
            if (mode == "each_way")
            {
                if (rows.Count != 1) return Error("Each-way is one runner");
                var place = EachWay(rows[0].OutcomeId);
                if (place is not { } placePrice || placePrice.Suspended) return Error("Place price is unavailable");
                var total = stakeCents * 2;
                if (Ledger.Balances(txs)["user_cash"] < total) return Error("Insufficient cash");
                var potential = (int)Math.Floor(stakeCents * rows[0].Odds) + (int)Math.Floor(stakeCents * placePrice.Odds);
                if (potential > Limits.MaxReturn) return Error($"Maximum return is {MoneyText.Format(Limits.MaxReturn)}");
                txs = Ledger.Stake(txs, total, $"Stake · each-way {rows[0].EventLabel} · {rows[0].Label}").Transactions;
                created.Add(new Bet
                {
                    Id = Ids.New("bet"),
                    Type = "each_way",
                    Legs = [rows[0], new BetLeg { OutcomeId = placePrice.Id, EventId = rows[0].EventId, Label = $"{rows[0].Label} place", EventLabel = rows[0].EventLabel, Market = placePrice.MarketName, Odds = placePrice.Odds }],
                    Stake = total,
                    PlacedOdds = rows[0].Odds,
                    Potential = potential,
                    Status = "open",
                    CreatedAt = DateTime.UtcNow.ToString("o"),
                });
            }
            else
            {
                if (mode == "parlay" && rows.Count < 2) return Error("Add another selection to parlay");
                if (mode == "parlay" && rows.Select(row => row.EventId).Distinct().Count() != rows.Count) return Error("A parlay needs one pick per event");
                var groups = mode == "parlay" ? new List<List<BetLeg>> { rows } : rows.Select(row => new List<BetLeg> { row }).ToList();
                if (Ledger.Balances(txs)["user_cash"] < stakeCents * groups.Count) return Error("Insufficient cash");
                foreach (var group in groups)
                {
                    var combined = group.Aggregate(1d, (product, row) => product * row.Odds);
                    var potential = (int)Math.Floor(stakeCents * combined);
                    if (potential > Limits.MaxReturn) return Error($"Maximum return is {MoneyText.Format(Limits.MaxReturn)}");
                    var label = group.Count == 1 ? $"{group[0].EventLabel} · {group[0].Label} @ {group[0].Odds:0.00}" : $"{group.Count}-leg parlay @ {combined:0.00}";
                    txs = Ledger.Stake(txs, stakeCents, $"Stake · {label}").Transactions;
                    created.Add(new Bet
                    {
                        Id = Ids.New("bet"),
                        Type = group.Count > 1 ? "parlay" : "single",
                        Legs = group,
                        Stake = stakeCents,
                        PlacedOdds = combined,
                        Potential = potential,
                        Status = "open",
                        CreatedAt = DateTime.UtcNow.ToString("o"),
                    });
                }
            }
            account.Transactions = txs;
            account.Bets = [..created, ..account.Bets];
            Save(account);
            return View(account);
        }
    }

    public object Deposit(string token, int cents, string method)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            var closed = Blocked(account);
            if (closed != null) return Error(closed);
            if (cents < Limits.MinDeposit) return Error($"Minimum deposit is {MoneyText.Format(Limits.MinDeposit)}");
            if (cents > Limits.MaxDeposit) return Error($"Maximum deposit is {MoneyText.Format(Limits.MaxDeposit)}");
            var cap = Effective(account.Play).DailyDepositCents;
            if (cap != null && DepositedToday(account.Transactions) + cents > cap) return Error($"Daily deposit limit is {MoneyText.Format(cap.Value)}");
            try { account.Transactions = Ledger.Deposit(account.Transactions, cents, method).Transactions; }
            catch (Exception ex) { return Error(ex.Message); }
            Save(account);
            return View(account);
        }
    }

    public object Withdraw(string token, int cents, string method)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            if (cents < Limits.MinWithdraw) return Error($"Minimum withdrawal is {MoneyText.Format(Limits.MinWithdraw)}");
            var books = Ledger.Balances(account.Transactions);
            if (cents > books["user_cash"]) return Error("Insufficient cash");
            if (cents > books["payment_gateway"]) return Error("The payment rail cannot cover that withdrawal yet");
            try { account.Transactions = Ledger.Withdraw(account.Transactions, cents, method).Transactions; }
            catch (Exception ex) { return Error(ex.Message); }
            Save(account);
            return View(account);
        }
    }

    public object CashOut(string token, string betId)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            var bet = account.Bets.FirstOrDefault(item => item.Id == betId);
            if (bet == null || bet.Status != "open") return Error("That bet is already settled");
            var quote = CashoutQuote(bet, _feed.Snapshot());
            if (quote == null) return Error("Cash out is unavailable while a price is suspended");
            try { account.Transactions = Ledger.Payout(account.Transactions, "cashout", bet.Stake, quote.Value, $"Cash out · {bet.Legs.FirstOrDefault()?.EventLabel ?? "Slip"}").Transactions; }
            catch (Exception ex) { return Error(ex.Message); }
            bet.Status = "cashed";
            bet.Payout = quote;
            bet.SettledAt = DateTime.UtcNow.ToString("o");
            Save(account);
            return View(account);
        }
    }

    public object SettleManual(string token, string betId, string result)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            var bet = account.Bets.FirstOrDefault(item => item.Id == betId);
            if (bet == null || bet.Status != "open") return Error("That bet is already settled");
            var label = string.Join(" + ", bet.Legs.Select(leg => leg.Label));
            try
            {
                var payout = 0;
                if (result == "won")
                {
                    payout = bet.Potential;
                    account.Transactions = Ledger.Payout(account.Transactions, "bet_win", bet.Stake, payout, $"Settled win · {label}").Transactions;
                }
                else if (result == "void")
                {
                    payout = bet.Stake;
                    account.Transactions = Ledger.Payout(account.Transactions, "bet_void", bet.Stake, payout, $"Void · {label}").Transactions;
                }
                else account.Transactions = Ledger.Loss(account.Transactions, bet.Stake, $"Settled loss · {label}").Transactions;
                bet.Status = result is "won" or "void" ? result : "lost";
                bet.Payout = payout;
                bet.SettledAt = DateTime.UtcNow.ToString("o");
            }
            catch (Exception ex) { return Error(ex.Message); }
            Save(account);
            return View(account);
        }
    }

    public object Reserve(string token, int amount, string memo)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            var closed = Blocked(account);
            if (closed != null) return Error(closed);
            if (amount < Limits.MinStake) return Error($"Minimum stake is {MoneyText.Format(Limits.MinStake)}");
            try
            {
                var posted = Ledger.Reserve(account.Transactions, amount, memo);
                account.Transactions = posted.Transactions;
                Save(account);
                return new { token = account.Token, transactions = account.Transactions, bets = account.Bets, play = Effective(account.Play), txId = posted.Tx.Id };
            }
            catch (Exception ex) { return Error(ex.Message); }
        }
    }

    public object SettleCasino(string token, int stake, int payout, string memo)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            try { account.Transactions = Ledger.SettleCasino(account.Transactions, stake, payout, memo).Transactions; }
            catch (Exception ex) { return Error(ex.Message); }
            Save(account);
            return View(account);
        }
    }

    public object SetLimit(string token, int? next)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            var current = Effective(account.Play);
            if (next != null && next < Limits.MinDeposit) return Error("Set a daily limit of at least the minimum deposit, or clear it");
            var cap = current.DailyDepositCents;
            var tighter = next != null && (cap == null || next <= cap);
            string message;
            if (tighter || (next == null && cap == null))
            {
                current.DailyDepositCents = next;
                current.PendingDepositCents = null;
                current.PendingUnlimited = false;
                current.PendingDepositAt = null;
                message = next == null ? "Daily deposit limit cleared" : "Daily deposit limit updated";
            }
            else
            {
                current.PendingDepositCents = next;
                current.PendingUnlimited = next == null;
                current.PendingDepositAt = DateTime.UtcNow.ToString("o");
                message = "That increase starts in 24 hours. A lower limit applies immediately.";
            }
            account.Play = current;
            Save(account);
            return new BookView(account.Token, account.Transactions, account.Bets, current, Message: message);
        }
    }

    public object Exclude(string token, string span)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            var hours = span switch { "24h" => 24, "7d" => 24 * 7, "30d" => 24 * 30, "6m" => 24 * 183, _ => 24 };
            var until = DateTimeOffset.UtcNow.AddHours(hours);
            if (account.Play.ExcludedUntil != null && DateTimeOffset.TryParse(account.Play.ExcludedUntil, out var current) && current >= until)
                return Error("Self-exclusion can only be extended");
            account.Play.ExcludedUntil = until.ToString("o");
            Save(account);
            var zone = TimeZoneInfo.FindSystemTimeZoneById("South Africa Standard Time");
            var local = TimeZoneInfo.ConvertTime(until, zone).ToString("g", CultureInfo.GetCultureInfo("en-ZA"));
            return new BookView(account.Token, account.Transactions, account.Bets, Effective(account.Play), Message: $"Self-excluded until {local}");
        }
    }

    public object Reset(string token)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            if (account == null) return Error("Sign in again");
            _accounts.Remove(account.UserId);
            _store.Delete(account.UserId);
            return new { ok = true };
        }
    }

    public BookView? Read(string token)
    {
        lock (_gate)
        {
            var account = ByToken(token);
            return account == null ? null : View(account);
        }
    }

    public StreamSubscription SubscribeOdds(HttpResponse response, CancellationToken cancel)
    {
        var sub = new StreamSubscription(response, cancel);
        lock (_gate) _odds.Add(sub);
        return sub;
    }

    public StreamSubscription? SubscribeAccount(string token, HttpResponse response, CancellationToken cancel)
    {
        lock (_gate)
        {
            if (ByToken(token) == null) return null;
            var sub = new StreamSubscription(response, cancel);
            if (!_live.TryGetValue(token, out var list)) _live[token] = list = [];
            list.Add(sub);
            return sub;
        }
    }

    public void Forget(StreamSubscription sub)
    {
        lock (_gate)
        {
            _odds.Remove(sub);
            foreach (var list in _live.Values) list.Remove(sub);
        }
    }

    private void PublishOdds(List<SportsEvent> events)
    {
        var payload = JsonSerializer.Serialize(new { source = _feed.Source, events }, Json.Options);
        List<StreamSubscription> copy;
        lock (_gate) copy = _odds.ToList();
        WriteAll(copy, payload);
    }

    private void Settle(List<SportsEvent> events)
    {
        List<(AccountState Account, string Notice)> changed = [];
        lock (_gate)
        {
            foreach (var account in _accounts.Values)
            {
                var notes = new List<string>();
                var txs = account.Transactions;
                foreach (var bet in account.Bets.Where(bet => bet.Status == "open"))
                {
                    var graded = GradeBet(bet, events);
                    if (graded is not { } result) continue;
                    txs = result.Payout > 0
                        ? Ledger.Payout(txs, result.Status == "void" ? "bet_void" : "bet_win", bet.Stake, result.Payout, result.Memo).Transactions
                        : Ledger.Loss(txs, bet.Stake, result.Memo).Transactions;
                    bet.Status = result.Status;
                    bet.Payout = result.Payout;
                    bet.SettledAt = DateTime.UtcNow.ToString("o");
                    notes.Add(result.Notice);
                }
                if (notes.Count == 0) continue;
                account.Transactions = txs;
                var notice = string.Join("\n", notes);
                _store.Save(account);
                changed.Add((account, notice));
            }
        }
        foreach (var (account, notice) in changed) PublishAccount(account, notice);
    }

    private void Save(AccountState account)
    {
        _store.Save(account);
        PublishAccount(account, null);
    }

    private void PublishAccount(AccountState account, string? notice)
    {
        if (!_live.TryGetValue(account.Token, out var list) || list.Count == 0) return;
        var view = View(account);
        var payload = JsonSerializer.Serialize(new { view.Token, view.Transactions, view.Bets, view.Play, notice }, Json.Options);
        WriteAll(list.ToList(), payload);
    }

    private static void WriteAll(List<StreamSubscription> subs, string payload)
    {
        var body = $"data: {payload}\n\n";
        foreach (var sub in subs)
        {
            if (sub.Cancel.IsCancellationRequested) continue;
            try
            {
                sub.Response.WriteAsync(body).Wait(TimeSpan.FromSeconds(2));
                sub.Response.Body.FlushAsync().Wait(TimeSpan.FromSeconds(2));
            }
            catch { /* The next tick drops a closed browser. */ }
        }
    }

    private AccountState? ByToken(string token) => _accounts.Values.FirstOrDefault(account => account.Token == token);

    private static BookView View(AccountState account) => new(account.Token, account.Transactions, account.Bets, Effective(account.Play));

    private static object Error(string message) => new { error = message };

    private string? Blocked(AccountState account)
    {
        account.Play = Effective(account.Play);
        if (account.Play.ExcludedUntil != null && DateTimeOffset.TryParse(account.Play.ExcludedUntil, out var until) && until > DateTimeOffset.UtcNow)
            return "Self-excluded. New bets and deposits are closed until the exclusion ends.";
        return null;
    }

    private (string? Error, List<BetLeg> Rows) Price(List<BetLeg> legs, string acceptance)
    {
        var events = _feed.Snapshot();
        var priced = new List<BetLeg>();
        foreach (var leg in legs)
        {
            var found = Find(events, leg.OutcomeId);
            if (found == null) return ("A selection is no longer on the board", []);
            if (found.Value.Outcome.Suspended) return ($"{found.Value.Outcome.Label} is suspended", []);
            var current = found.Value.Outcome.Odds;
            if (acceptance == "reject" && OddsCents(current) != OddsCents(leg.Odds)) return ("Odds changed", []);
            if (acceptance == "higher" && OddsCents(current) < OddsCents(leg.Odds)) return ("Odds shortened", []);
            var ev = found.Value.Event;
            priced.Add(new BetLeg
            {
                OutcomeId = leg.OutcomeId,
                EventId = ev.Id,
                Label = found.Value.Outcome.Label,
                EventLabel = ev.Kind == "match" ? $"{ev.Home} vs {ev.Away}" : ev.Home,
                Market = found.Value.Market.Name,
                Odds = current,
            });
        }
        return (null, priced);
    }

    private OutcomeRef? EachWay(string outcomeId)
    {
        var events = _feed.Snapshot();
        var found = Find(events, outcomeId);
        if (found == null || found.Value.Market.Type != "win") return null;
        if (found.Value.Event.Sport is not ("horses" or "greyhounds")) return null;
        var market = found.Value.Event.Markets.FirstOrDefault(item => item.Type == "place");
        var outcome = market?.Outcomes.FirstOrDefault(item => item.Label == found.Value.Outcome.Label);
        if (market == null || outcome == null) return null;
        return new OutcomeRef(found.Value.Event, market, outcome);
    }

    private static (string Status, int Payout, string Memo, string Notice)? GradeBet(Bet bet, List<SportsEvent> events)
    {
        var rows = bet.Legs.Select(leg => (leg, grade: GradeLeg(leg, events))).ToList();
        if (rows.Any(row => row.grade == "open")) return null;
        var title = string.Join(" · ", bet.Legs.Select(leg => leg.EventLabel));
        if (bet.Type == "each_way")
        {
            var unit = bet.Stake / 2;
            var payout = 0;
            foreach (var row in rows)
            {
                if (row.grade == "won") payout += (int)Math.Floor(unit * row.leg.Odds);
                if (row.grade == "void") payout += unit;
            }
            var won = rows.Any(row => row.grade == "won");
            var status = won ? "won" : rows.All(row => row.grade == "void") ? "void" : "lost";
            return (status, payout, $"Settled · {title}", Notice(title, status, payout));
        }
        if (rows.Any(row => row.grade == "lost")) return ("lost", 0, $"Settled loss · {title}", Notice(title, "lost", 0));
        var winners = rows.Where(row => row.grade == "won").ToList();
        if (winners.Count == 0) return ("void", bet.Stake, $"Void · {title}", Notice(title, "void", bet.Stake));
        var combined = winners.Aggregate(1d, (product, row) => product * row.leg.Odds);
        var paid = Math.Min(Limits.MaxReturn, (int)Math.Floor(bet.Stake * combined));
        return ("won", paid, $"Settled win · {title}", Notice(title, "won", paid));
    }

    private static string GradeLeg(BetLeg leg, List<SportsEvent> events)
    {
        var found = Find(events, leg.OutcomeId);
        if (found == null) return "void";
        var ev = found.Value.Event;
        var market = found.Value.Market;
        var outcome = found.Value.Outcome;
        if (ev.Finished != true) return "open";
        if (market.Type is "1x2" or "moneyline")
        {
            if (ev.HomeScore == ev.AwayScore)
            {
                if (outcome.Short == "X") return "won";
                return market.Type == "moneyline" ? "void" : "lost";
            }
            var homeWins = ev.HomeScore > ev.AwayScore;
            var picksHome = outcome.Short == "1" || outcome.Label == ev.Home;
            var picksAway = outcome.Short == "2" || outcome.Label == ev.Away;
            if (picksHome) return homeWins ? "won" : "lost";
            if (picksAway) return homeWins ? "lost" : "won";
            return "lost";
        }
        if (market.Type == "btts") return ((outcome.Short == "Yes") == (ev.HomeScore > 0 && ev.AwayScore > 0)) ? "won" : "lost";
        if (market.Type == "total")
        {
            var digits = new string(market.Name.Where(ch => char.IsDigit(ch) || ch == '.').ToArray());
            if (!double.TryParse(digits, NumberStyles.Float, CultureInfo.InvariantCulture, out var line)) return "void";
            var total = ev.HomeScore + ev.AwayScore;
            if (Math.Abs(total - line) < 0.001) return "void";
            var over = outcome.Label.StartsWith("Over");
            return (over ? total > line : total < line) ? "won" : "lost";
        }
        if (market.Type is "win" or "place")
        {
            var places = ev.Places ?? [];
            if (places.Count == 0) return "void";
            var depth = market.Name.Contains("top 2") ? 2 : 3;
            var placed = market.Type == "win" ? places.Take(1) : places.Take(depth);
            return placed.Contains(outcome.Label) ? "won" : "lost";
        }
        return "void";
    }

    private static int? CashoutQuote(Bet bet, List<SportsEvent> events)
    {
        if (bet.Status != "open") return null;
        double current = 1;
        foreach (var leg in bet.Legs)
        {
            var found = Find(events, leg.OutcomeId);
            if (found == null || found.Value.Outcome.Suspended) return null;
            current *= found.Value.Outcome.Odds;
        }
        if (current <= 1) return null;
        var raw = (int)Math.Floor(bet.Stake * bet.PlacedOdds * 0.96 / current);
        if (raw < 1) return null;
        return Math.Min(raw, Math.Max(1, bet.Potential - 1));
    }

    private static (SportsEvent Event, Market Market, Outcome Outcome)? Find(List<SportsEvent> events, string outcomeId)
    {
        foreach (var ev in events)
            foreach (var market in ev.Markets)
            {
                var outcome = market.Outcomes.FirstOrDefault(item => item.Id == outcomeId);
                if (outcome != null) return (ev, market, outcome);
            }
        return null;
    }

    private static int OddsCents(double odds) => (int)Math.Round(odds * 100);

    private static string Notice(string title, string status, int payout) => status switch
    {
        "won" => $"{title} won · {MoneyText.Format(payout)} paid",
        "void" => $"{title} voided · stake returned",
        _ => $"{title} lost",
    };

    private static PlayControls Effective(PlayControls play)
    {
        if (play.PendingDepositAt == null || !DateTimeOffset.TryParse(play.PendingDepositAt, out var at)) return play;
        if (DateTimeOffset.UtcNow < at.AddHours(24)) return play;
        return new PlayControls
        {
            DailyDepositCents = play.PendingUnlimited ? null : play.PendingDepositCents,
            ExcludedUntil = play.ExcludedUntil,
        };
    }

    private static int DepositedToday(List<Transaction> transactions)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById("South Africa Standard Time");
        var today = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, zone).ToString("yyyy-MM-dd");
        return transactions.Where(tx => tx.Type == "deposit").Sum(tx =>
        {
            if (!DateTimeOffset.TryParse(tx.CreatedAt, out var created)) return 0;
            if (TimeZoneInfo.ConvertTime(created, zone).ToString("yyyy-MM-dd") != today) return 0;
            return tx.Entries.FirstOrDefault(entry => entry.Account == "user_cash" && entry.Direction == "credit")?.Amount ?? 0;
        });
    }

    private readonly record struct OutcomeRef(SportsEvent Event, Market Market, Outcome Outcome)
    {
        public bool Suspended => Outcome.Suspended;
        public string Id => Outcome.Id;
        public double Odds => Outcome.Odds;
        public string MarketName => Market.Name;
    }
}

public sealed record StreamSubscription(HttpResponse Response, CancellationToken Cancel);
