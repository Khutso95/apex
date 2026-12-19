using Microsoft.Data.Sqlite;

namespace ApexBet.Book;

public sealed class AccountStore
{
    private readonly SqliteConnection _db;

    public AccountStore(string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        _db = new SqliteConnection($"Data Source={path}");
        _db.Open();
        using var cmd = _db.CreateCommand();
        cmd.CommandText = """
            PRAGMA foreign_keys = ON;
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS accounts (
              user_id TEXT PRIMARY KEY,
              token TEXT NOT NULL UNIQUE,
              daily_deposit_cents INTEGER,
              pending_deposit_cents INTEGER,
              pending_unlimited INTEGER NOT NULL DEFAULT 0,
              pending_deposit_at TEXT,
              excluded_until TEXT
            );
            CREATE TABLE IF NOT EXISTS transactions (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
              seq INTEGER NOT NULL,
              type TEXT NOT NULL,
              memo TEXT NOT NULL,
              created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS entries (
              id TEXT PRIMARY KEY,
              tx_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
              seq INTEGER NOT NULL,
              account TEXT NOT NULL,
              direction TEXT NOT NULL,
              amount INTEGER NOT NULL,
              memo TEXT NOT NULL,
              created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS bets (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
              seq INTEGER NOT NULL,
              type TEXT NOT NULL,
              stake INTEGER NOT NULL,
              placed_odds REAL NOT NULL,
              potential INTEGER NOT NULL,
              status TEXT NOT NULL,
              payout INTEGER,
              created_at TEXT NOT NULL,
              settled_at TEXT
            );
            CREATE TABLE IF NOT EXISTS bet_legs (
              bet_id TEXT NOT NULL REFERENCES bets(id) ON DELETE CASCADE,
              seq INTEGER NOT NULL,
              outcome_id TEXT NOT NULL,
              event_id TEXT NOT NULL,
              label TEXT NOT NULL,
              event_label TEXT NOT NULL,
              market TEXT NOT NULL,
              odds REAL NOT NULL,
              PRIMARY KEY (bet_id, seq)
            );
            """;
        cmd.ExecuteNonQuery();
    }

    public List<AccountState> Load()
    {
        var accounts = Query("SELECT * FROM accounts").Select(row => new AccountState
        {
            UserId = row["user_id"],
            Token = row["token"],
            Play = new PlayControls
            {
                DailyDepositCents = IntOrNull(row, "daily_deposit_cents"),
                PendingDepositCents = IntOrNull(row, "pending_deposit_cents"),
                PendingUnlimited = row["pending_unlimited"] == "1",
                PendingDepositAt = NullIfEmpty(row, "pending_deposit_at"),
                ExcludedUntil = NullIfEmpty(row, "excluded_until"),
            },
        }).ToList();

        var entries = Query("SELECT * FROM entries ORDER BY tx_id, seq")
            .GroupBy(row => row["tx_id"])
            .ToDictionary(group => group.Key, group => group.Select(row => new JournalEntry
            {
                Id = row["id"],
                TxId = row["tx_id"],
                Account = row["account"],
                Direction = row["direction"],
                Amount = int.Parse(row["amount"]),
                Memo = row["memo"],
                CreatedAt = row["created_at"],
            }).ToList());

        var transactions = Query("SELECT * FROM transactions ORDER BY user_id, seq")
            .GroupBy(row => row["user_id"])
            .ToDictionary(group => group.Key, group => group.Select(row => new Transaction
            {
                Id = row["id"],
                Type = row["type"],
                Memo = row["memo"],
                CreatedAt = row["created_at"],
                Entries = entries.GetValueOrDefault(row["id"]) ?? [],
            }).ToList());

        var legs = Query("SELECT * FROM bet_legs ORDER BY bet_id, seq")
            .GroupBy(row => row["bet_id"])
            .ToDictionary(group => group.Key, group => group.Select(row => new BetLeg
            {
                OutcomeId = row["outcome_id"],
                EventId = row["event_id"],
                Label = row["label"],
                EventLabel = row["event_label"],
                Market = row["market"],
                Odds = double.Parse(row["odds"], System.Globalization.CultureInfo.InvariantCulture),
            }).ToList());

        var bets = Query("SELECT * FROM bets ORDER BY user_id, seq")
            .GroupBy(row => row["user_id"])
            .ToDictionary(group => group.Key, group => group.Select(row => new Bet
            {
                Id = row["id"],
                Type = row["type"],
                Legs = legs.GetValueOrDefault(row["id"]) ?? [],
                Stake = int.Parse(row["stake"]),
                PlacedOdds = double.Parse(row["placed_odds"], System.Globalization.CultureInfo.InvariantCulture),
                Potential = int.Parse(row["potential"]),
                Status = row["status"],
                CreatedAt = row["created_at"],
                SettledAt = NullIfEmpty(row, "settled_at"),
                Payout = IntOrNull(row, "payout"),
            }).ToList());

        foreach (var account in accounts)
        {
            account.Transactions = transactions.GetValueOrDefault(account.UserId) ?? [];
            account.Bets = bets.GetValueOrDefault(account.UserId) ?? [];
        }
        return accounts;
    }

    public void Save(AccountState account)
    {
        using var tx = _db.BeginTransaction();
        Exec(tx, """
            INSERT INTO accounts (user_id, token, daily_deposit_cents, pending_deposit_cents, pending_unlimited, pending_deposit_at, excluded_until)
            VALUES ($user, $token, $daily, $pending, $unlimited, $pendingAt, $excluded)
            ON CONFLICT(user_id) DO UPDATE SET
              token = excluded.token,
              daily_deposit_cents = excluded.daily_deposit_cents,
              pending_deposit_cents = excluded.pending_deposit_cents,
              pending_unlimited = excluded.pending_unlimited,
              pending_deposit_at = excluded.pending_deposit_at,
              excluded_until = excluded.excluded_until
            """,
            ("$user", account.UserId),
            ("$token", account.Token),
            ("$daily", (object?)account.Play.DailyDepositCents ?? DBNull.Value),
            ("$pending", (object?)account.Play.PendingDepositCents ?? DBNull.Value),
            ("$unlimited", account.Play.PendingUnlimited ? 1 : 0),
            ("$pendingAt", (object?)account.Play.PendingDepositAt ?? DBNull.Value),
            ("$excluded", (object?)account.Play.ExcludedUntil ?? DBNull.Value));
        Exec(tx, "DELETE FROM transactions WHERE user_id = $user", ("$user", account.UserId));
        Exec(tx, "DELETE FROM bets WHERE user_id = $user", ("$user", account.UserId));
        for (var i = 0; i < account.Transactions.Count; i++)
        {
            var row = account.Transactions[i];
            Exec(tx, "INSERT INTO transactions (id, user_id, seq, type, memo, created_at) VALUES ($id, $user, $seq, $type, $memo, $at)",
                ("$id", row.Id), ("$user", account.UserId), ("$seq", i), ("$type", row.Type), ("$memo", row.Memo), ("$at", row.CreatedAt));
            for (var e = 0; e < row.Entries.Count; e++)
            {
                var entry = row.Entries[e];
                Exec(tx, "INSERT INTO entries (id, tx_id, seq, account, direction, amount, memo, created_at) VALUES ($id, $tx, $seq, $account, $direction, $amount, $memo, $at)",
                    ("$id", entry.Id), ("$tx", row.Id), ("$seq", e), ("$account", entry.Account), ("$direction", entry.Direction), ("$amount", entry.Amount), ("$memo", entry.Memo), ("$at", entry.CreatedAt));
            }
        }
        for (var i = 0; i < account.Bets.Count; i++)
        {
            var bet = account.Bets[i];
            Exec(tx, "INSERT INTO bets (id, user_id, seq, type, stake, placed_odds, potential, status, payout, created_at, settled_at) VALUES ($id, $user, $seq, $type, $stake, $odds, $potential, $status, $payout, $at, $settled)",
                ("$id", bet.Id), ("$user", account.UserId), ("$seq", i), ("$type", bet.Type), ("$stake", bet.Stake), ("$odds", bet.PlacedOdds), ("$potential", bet.Potential), ("$status", bet.Status), ("$payout", (object?)bet.Payout ?? DBNull.Value), ("$at", bet.CreatedAt), ("$settled", (object?)bet.SettledAt ?? DBNull.Value));
            for (var l = 0; l < bet.Legs.Count; l++)
            {
                var leg = bet.Legs[l];
                Exec(tx, "INSERT INTO bet_legs (bet_id, seq, outcome_id, event_id, label, event_label, market, odds) VALUES ($bet, $seq, $outcome, $event, $label, $eventLabel, $market, $odds)",
                    ("$bet", bet.Id), ("$seq", l), ("$outcome", leg.OutcomeId), ("$event", leg.EventId), ("$label", leg.Label), ("$eventLabel", leg.EventLabel), ("$market", leg.Market), ("$odds", leg.Odds));
            }
        }
        tx.Commit();
    }

    public void Delete(string userId)
    {
        Exec(null, "DELETE FROM accounts WHERE user_id = $user", ("$user", userId));
    }

    private List<Dictionary<string, string>> Query(string sql)
    {
        using var cmd = _db.CreateCommand();
        cmd.CommandText = sql;
        using var reader = cmd.ExecuteReader();
        var rows = new List<Dictionary<string, string>>();
        while (reader.Read())
        {
            var row = new Dictionary<string, string>();
            for (var i = 0; i < reader.FieldCount; i++) row[reader.GetName(i)] = reader.IsDBNull(i) ? "" : reader.GetValue(i).ToString() ?? "";
            rows.Add(row);
        }
        return rows;
    }

    private void Exec(SqliteTransaction? tx, string sql, params (string Name, object Value)[] args)
    {
        using var cmd = _db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = sql;
        foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
        cmd.ExecuteNonQuery();
    }

    private static int? IntOrNull(Dictionary<string, string> row, string key) =>
        row.TryGetValue(key, out var value) && int.TryParse(value, out var parsed) ? parsed : null;

    private static string? NullIfEmpty(Dictionary<string, string> row, string key) =>
        row.TryGetValue(key, out var value) && value.Length > 0 ? value : null;
}
