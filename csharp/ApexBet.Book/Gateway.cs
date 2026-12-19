namespace ApexBet.Book;

// The house clock is the feed. A goal or a VAR review suspends every price on
// that match before the board is published on the live stream.
public static class Gateway
{
    public static void Critical(SportsEvent ev, string type, string side, string text, int holdSeconds)
    {
        ev.Tracker ??= NewTracker();
        ev.Tracker.HoldReason = type;
        ev.Tracker.HoldFor = holdSeconds;
        ev.Tracker.Timeline.Insert(0, new TrackerMark
        {
            Minute = string.IsNullOrWhiteSpace(ev.Clock) ? "Live" : ev.Clock,
            Type = type,
            Side = side,
            Text = text,
        });
        if (ev.Tracker.Timeline.Count > 12) ev.Tracker.Timeline.RemoveAt(ev.Tracker.Timeline.Count - 1);
        Suspend(ev);
    }

    public static void Suspend(SportsEvent ev)
    {
        foreach (var market in ev.Markets)
            foreach (var outcome in market.Outcomes)
                outcome.Suspended = true;
    }

    public static void Release(SportsEvent ev)
    {
        if (ev.Finished == true) return;
        if (ev.Tracker != null)
        {
            ev.Tracker.HoldReason = null;
            ev.Tracker.HoldFor = 0;
        }
        foreach (var market in ev.Markets)
            foreach (var outcome in market.Outcomes)
                outcome.Suspended = false;
    }

    public static MatchTracker NewTracker() => new() { PossessionHome = 50, BallX = 0.5, BallY = 0.5 };

    public static List<NormalizedPrice> Prices(IEnumerable<SportsEvent> events) =>
        events.SelectMany(ev => ev.Markets.SelectMany(market => market.Outcomes.Select(outcome =>
            new NormalizedPrice(ev.Id, market.Type, outcome.Id, outcome.Odds, outcome.Suspended)))).ToList();
}

public sealed record NormalizedPrice(string MatchId, string MarketType, string OutcomeId, double OddsDecimal, bool Suspended);
