using System.Text.Json;

namespace ApexBet.Book;

public sealed class Feed
{
    private readonly List<SportsEvent> _board;
    private readonly Lock _gate = new();
    public string Source { get; private set; } = "house";

    public Feed(string boardPath)
    {
        var json = File.ReadAllText(boardPath);
        _board = JsonSerializer.Deserialize<List<SportsEvent>>(json, Json.Options) ?? [];
        var now = DateTimeOffset.UtcNow;
        foreach (var ev in _board) ev.StartAt = now.AddMilliseconds(ev.StartOffsetMs).ToString("o");
    }

    public List<SportsEvent> Snapshot()
    {
        lock (_gate) return JsonSerializer.Deserialize<List<SportsEvent>>(JsonSerializer.Serialize(_board, Json.Options), Json.Options)!;
    }

    public List<SportsEvent> Tick()
    {
        lock (_gate)
        {
            for (var i = 0; i < _board.Count; i++) _board[i] = TickOne(_board[i], DateTimeOffset.UtcNow);
            return Snapshot();
        }
    }

    private static SportsEvent TickOne(SportsEvent ev, DateTimeOffset now)
    {
        if (ev.Finished == true) return ev;
        if (!ev.Live && DateTimeOffset.TryParse(ev.StartAt, out var start) && start <= now) ev = Begin(ev);
        if (ev.Kind == "race")
        {
            if (!ev.Live) return ev;
            var left = (ev.ClockSec ?? 45) - 1;
            if (left > 0)
            {
                ev.ClockSec = left;
                ev.Clock = $"Running {left}s";
                if (Random.Shared.NextDouble() < 0.45 && ev.Markets.Count > 0) Drift(ev.Markets[0], true);
                return ev;
            }
            return FinishRace(ev);
        }
        ev = AdvanceClock(ev);
        if (ev.Period == "FT") return FinishMatch(ev);
        if (ev.Live && ev.Kind == "match" && HasPitch(ev.Sport)) MoveBall(ev);
        if (ev.Tracker is { HoldFor: > 0 })
        {
            ev.Tracker.HoldFor -= 1;
            Gateway.Suspend(ev);
            if (ev.Tracker.HoldFor <= 0) Gateway.Release(ev);
            return ev;
        }
        var scored = ev.Kind == "match" && ev.Sport is "soccer" or "rugby" or "basketball" or "football";
        if (scored && ev.Live && Random.Shared.NextDouble() < ScoreChance(ev.Sport)) return Score(ev);
        if (ev.Sport == "soccer" && ev.Live && Random.Shared.NextDouble() < 0.0002) return Review(ev);
        if (Random.Shared.NextDouble() > (ev.Live ? 0.7 : 0.18) || ev.Markets.Count == 0) return ev;
        Drift(ev.Markets[Random.Shared.Next(ev.Markets.Count)], ev.Live);
        return ev;
    }

    private static SportsEvent Begin(SportsEvent ev)
    {
        if (ev.Kind == "race")
        {
            ev.Live = true;
            ev.Clock = "Running";
            ev.ClockSec = 45;
            return ev;
        }
        var period = ev.Sport is "basketball" or "football" ? "Q1" : "1H";
        var clockSec = CountsUp(ev.Sport) ? 60 : ev.Sport == "basketball" ? 12 * 60 : 15 * 60;
        ev.Live = true;
        ev.Period = period;
        ev.ClockSec = clockSec;
        ev.Clock = FormatClock(ev.Sport, period, clockSec);
        if (HasPitch(ev.Sport)) ev.Tracker ??= Gateway.NewTracker();
        return ev;
    }

    private static SportsEvent AdvanceClock(SportsEvent ev)
    {
        if (!ev.Live || ev.Kind != "match" || ev.ClockSec == null || ev.Period is null or "FT") return ev;
        if (CountsUp(ev.Sport))
        {
            var elapsed = ev.ClockSec.Value + 1;
            var minute = elapsed / 60;
            var half = ev.Sport == "rugby" ? 40 : 45;
            var full = ev.Sport == "rugby" ? 82 : 95;
            ev.ClockSec = elapsed;
            if (ev.Period == "1H" && minute >= half) ev.Period = "2H";
            if (minute >= full)
            {
                ev.Period = "FT";
                ev.Clock = "FT";
                ev.ClockSec = null;
                return ev;
            }
            ev.Clock = $"{Math.Max(1, minute)}'";
            return ev;
        }
        var remaining = ev.ClockSec.Value - 1;
        if (remaining > 0)
        {
            ev.ClockSec = remaining;
            ev.Clock = FormatClock(ev.Sport, ev.Period, remaining);
            return ev;
        }
        var next = ev.Period switch { "Q1" => "Q2", "Q2" => "Q3", "Q3" => "Q4", "Q4" => "OT", "1H" => "2H", _ => "" };
        if (next.Length == 0 || ev.Period == "OT")
        {
            ev.Period = "FT";
            ev.Clock = "FT";
            ev.ClockSec = null;
            return ev;
        }
        var reset = ev.Sport == "basketball" ? 12 * 60 : 15 * 60;
        ev.Period = next;
        ev.ClockSec = reset;
        ev.Clock = FormatClock(ev.Sport, next, reset);
        return ev;
    }

    private static SportsEvent Score(SportsEvent ev)
    {
        var homeScores = Random.Shared.NextDouble() < 0.5;
        var points = ev.Sport switch
        {
            "basketball" => Random.Shared.NextDouble() < 0.75 ? 2 : 3,
            "football" => Random.Shared.NextDouble() < 0.55 ? 3 : 7,
            "rugby" => Random.Shared.NextDouble() < 0.45 ? 3 : Random.Shared.NextDouble() < 0.5 ? 5 : 7,
            _ => 1,
        };
        if (homeScores) ev.HomeScore += points;
        else ev.AwayScore += points;
        var name = homeScores ? ev.Home : ev.Away;
        Gateway.Critical(ev, "GOAL", homeScores ? "home" : "away", $"{name} scores", 8);
        if (ev.Tracker != null)
        {
            ev.Tracker.BallX = homeScores ? 0.9 : 0.1;
            ev.Tracker.BallY = 0.5;
        }
        return ev;
    }

    private static SportsEvent Review(SportsEvent ev)
    {
        Gateway.Critical(ev, "VAR_REVIEW", "", "VAR review", 12);
        return ev;
    }

    private static void MoveBall(SportsEvent ev)
    {
        ev.Tracker ??= Gateway.NewTracker();
        var tracker = ev.Tracker;
        var attack = (tracker.PossessionHome - 50) / 50.0;
        tracker.BallX = Math.Clamp(tracker.BallX + (Random.Shared.NextDouble() - 0.45) * 0.08 + attack * 0.02, 0.06, 0.94);
        tracker.BallY = Math.Clamp(tracker.BallY + (Random.Shared.NextDouble() - 0.5) * 0.1, 0.08, 0.92);
        tracker.PossessionHome = (int)Math.Clamp(tracker.PossessionHome + Random.Shared.Next(-2, 3), 32, 68);
        if (Random.Shared.NextDouble() < 0.04)
        {
            if (tracker.BallX >= 0.5) tracker.ShotsHome++;
            else tracker.ShotsAway++;
        }
        if (Random.Shared.NextDouble() < 0.02 && (tracker.BallY < 0.2 || tracker.BallY > 0.8))
        {
            if (tracker.PossessionHome >= 50) tracker.CornersHome++;
            else tracker.CornersAway++;
        }
    }

    private static bool HasPitch(string sport) => sport is "soccer" or "rugby" or "basketball" or "football";

    private static double ScoreChance(string sport) => sport switch
    {
        "soccer" => 0.0005,
        "rugby" => 0.002,
        "football" => 0.0012,
        "basketball" => 0.02,
        _ => 0.001,
    };

    private static SportsEvent FinishMatch(SportsEvent ev)
    {
        ev.Live = false;
        ev.Finished = true;
        ev.Period = "FT";
        ev.Clock = "FT";
        ev.ClockSec = null;
        foreach (var market in ev.Markets)
            foreach (var outcome in market.Outcomes) outcome.Suspended = true;
        return ev;
    }

    private static SportsEvent FinishRace(SportsEvent ev)
    {
        var win = ev.Markets.FirstOrDefault(market => market.Type == "win");
        var pool = win?.Outcomes.Select(outcome => (outcome.Label, outcome.Odds)).ToList() ?? [];
        var places = new List<string>();
        while (pool.Count > 0)
        {
            var weights = pool.Select(item => 1 / Math.Max(item.Odds, 1.01)).ToList();
            var roll = Random.Shared.NextDouble() * weights.Sum();
            var index = pool.Count - 1;
            for (var i = 0; i < pool.Count; i++)
            {
                roll -= weights[i];
                if (roll <= 0) { index = i; break; }
            }
            places.Add(pool[index].Label);
            pool.RemoveAt(index);
        }
        ev.Live = false;
        ev.Finished = true;
        ev.Places = places;
        ev.Clock = places.Count > 0 ? $"Won · {places[0]}" : "Result";
        ev.ClockSec = null;
        foreach (var market in ev.Markets)
            foreach (var outcome in market.Outcomes) outcome.Suspended = true;
        return ev;
    }

    private static void Drift(Market market, bool live)
    {
        if (live && Random.Shared.NextDouble() < 0.08)
        {
            foreach (var outcome in market.Outcomes) outcome.Suspended = true;
            return;
        }
        foreach (var outcome in market.Outcomes)
        {
            var next = Math.Clamp(Math.Round((outcome.Odds + (Random.Shared.NextDouble() - 0.48) * (live ? 0.1 : 0.04)) * 100) / 100, 1.01, 25);
            outcome.Prev = outcome.Odds;
            outcome.Odds = next;
            outcome.Suspended = false;
        }
    }

    private static bool CountsUp(string sport) => sport is "soccer" or "rugby";

    private static string FormatClock(string sport, string period, int seconds)
    {
        if (CountsUp(sport)) return $"{Math.Max(1, seconds / 60)}'";
        return $"{period} · {Math.Max(0, seconds / 60)}:{Math.Max(0, seconds % 60):00}";
    }
}

public static class Json
{
    public static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull,
    };
}
