namespace ApexBet.Book;

public static class Limits
{
    public const int FloatCents = 5_000_000;
    public const int MinStake = 100;
    public const int MaxStake = 100_000;
    public const int MaxReturn = 2_000_000;
    public const int MinDeposit = 1_000;
    public const int MaxDeposit = 500_000;
    public const int MinWithdraw = 1_000;
}

public sealed class JournalEntry
{
    public string Id { get; set; } = "";
    public string TxId { get; set; } = "";
    public string Account { get; set; } = "";
    public string Direction { get; set; } = "";
    public int Amount { get; set; }
    public string Memo { get; set; } = "";
    public string CreatedAt { get; set; } = "";
}

public sealed class Transaction
{
    public string Id { get; set; } = "";
    public string Type { get; set; } = "";
    public string Memo { get; set; } = "";
    public string CreatedAt { get; set; } = "";
    public List<JournalEntry> Entries { get; set; } = [];
}

public sealed class BetLeg
{
    public string OutcomeId { get; set; } = "";
    public string EventId { get; set; } = "";
    public string Label { get; set; } = "";
    public string EventLabel { get; set; } = "";
    public string Market { get; set; } = "";
    public double Odds { get; set; }
}

public sealed class Bet
{
    public string Id { get; set; } = "";
    public string Type { get; set; } = "";
    public List<BetLeg> Legs { get; set; } = [];
    public int Stake { get; set; }
    public double PlacedOdds { get; set; }
    public int Potential { get; set; }
    public string Status { get; set; } = "open";
    public string CreatedAt { get; set; } = "";
    public string? SettledAt { get; set; }
    public int? Payout { get; set; }
}

public sealed class PlayControls
{
    public int? DailyDepositCents { get; set; }
    public int? PendingDepositCents { get; set; }
    public bool PendingUnlimited { get; set; }
    public string? PendingDepositAt { get; set; }
    public string? ExcludedUntil { get; set; }
}

public sealed class TrackerMark
{
    public string Minute { get; set; } = "";
    public string Type { get; set; } = "";
    public string Side { get; set; } = "";
    public string Text { get; set; } = "";
}

public sealed class MatchTracker
{
    public int PossessionHome { get; set; } = 50;
    public double BallX { get; set; } = 0.5;
    public double BallY { get; set; } = 0.5;
    public int ShotsHome { get; set; }
    public int ShotsAway { get; set; }
    public int CornersHome { get; set; }
    public int CornersAway { get; set; }
    public int HoldFor { get; set; }
    public string? HoldReason { get; set; }
    public List<TrackerMark> Timeline { get; set; } = [];
}

public sealed class Outcome
{
    public string Id { get; set; } = "";
    public string Label { get; set; } = "";
    public string Short { get; set; } = "";
    public double Odds { get; set; }
    public double? Prev { get; set; }
    public bool Suspended { get; set; }
}

public sealed class Market
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Type { get; set; } = "";
    public List<Outcome> Outcomes { get; set; } = [];
}

public sealed class SportsEvent
{
    public string Id { get; set; } = "";
    public string Sport { get; set; } = "";
    public string Kind { get; set; } = "match";
    public string League { get; set; } = "";
    public string Home { get; set; } = "";
    public string Away { get; set; } = "";
    public bool Live { get; set; }
    public string StartAt { get; set; } = "";
    public string Clock { get; set; } = "";
    public int? ClockSec { get; set; }
    public string? Period { get; set; }
    public int HomeScore { get; set; }
    public int AwayScore { get; set; }
    public bool? Licensed { get; set; }
    public bool? Finished { get; set; }
    public List<string>? Places { get; set; }
    public List<Market> Markets { get; set; } = [];
    public MatchTracker? Tracker { get; set; }
    public long StartOffsetMs { get; set; }
}

public sealed class AccountState
{
    public string Token { get; set; } = "";
    public string UserId { get; set; } = "";
    public List<Transaction> Transactions { get; set; } = [];
    public List<Bet> Bets { get; set; } = [];
    public PlayControls Play { get; set; } = new();
}

public sealed record BookView(string Token, List<Transaction> Transactions, List<Bet> Bets, PlayControls Play, string? Notice = null, string? Message = null);

public sealed record Leg(string Account, string Direction, int Amount);
