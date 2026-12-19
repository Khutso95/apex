using System.Globalization;

namespace ApexBet.Book;

public static class MoneyText
{
    public static string Format(int cents)
    {
        var sign = cents < 0 ? "-" : "";
        var abs = Math.Abs(cents);
        var grouped = (abs / 100).ToString("#,0", CultureInfo.InvariantCulture);
        return $"{sign}R{grouped}.{abs % 100:00}";
    }
}

public static class Ids
{
    public static string New(string prefix)
    {
        return $"{prefix}_{Guid.NewGuid():N}";
    }
}

public static class Ledger
{
    private static readonly string[] Accounts = ["user_cash", "liability_escrow", "payment_gateway", "house", "casino_reserve"];

    public static Dictionary<string, int> Balances(IEnumerable<Transaction> transactions)
    {
        var debit = Accounts.ToDictionary(account => account, _ => 0);
        var credit = Accounts.ToDictionary(account => account, _ => 0);
        foreach (var tx in transactions)
        {
            foreach (var entry in tx.Entries)
            {
                if (entry.Direction == "debit") debit[entry.Account] += entry.Amount;
                else credit[entry.Account] += entry.Amount;
            }
        }
        int CreditNormal(string account) => credit[account] - debit[account];
        return new Dictionary<string, int>
        {
            ["user_cash"] = CreditNormal("user_cash"),
            ["liability_escrow"] = CreditNormal("liability_escrow"),
            ["casino_reserve"] = CreditNormal("casino_reserve"),
            ["house"] = CreditNormal("house"),
            ["payment_gateway"] = debit["payment_gateway"] - credit["payment_gateway"],
        };
    }

    public static bool Balanced(IEnumerable<Transaction> transactions)
    {
        var debit = 0;
        var credit = 0;
        foreach (var tx in transactions)
        {
            foreach (var entry in tx.Entries)
            {
                if (entry.Direction == "debit") debit += entry.Amount;
                else credit += entry.Amount;
            }
        }
        return debit == credit;
    }

    public static int IdentityGap(Dictionary<string, int> books)
    {
        var liabilities = books["user_cash"] + books["liability_escrow"] + books["casino_reserve"] + books["house"];
        return books["payment_gateway"] - liabilities;
    }

    public static List<Transaction> EnsureFloat(List<Transaction> transactions)
    {
        if (transactions.Any(tx => tx.Type == "float")) return transactions;
        return Commit(transactions, "float", "Operator float", [
            new Leg("payment_gateway", "debit", Limits.FloatCents),
            new Leg("house", "credit", Limits.FloatCents),
        ]).Transactions;
    }

    public static (List<Transaction> Transactions, Transaction Tx) Commit(List<Transaction> transactions, string type, string memo, IReadOnlyList<Leg> legs)
    {
        if (legs.Count < 2) throw new InvalidOperationException("A journal entry needs two legs");
        foreach (var leg in legs)
        {
            if (leg.Amount <= 0) throw new InvalidOperationException("Amounts must be positive cents");
            if (!Accounts.Contains(leg.Account)) throw new InvalidOperationException("Unknown account");
        }
        var debit = legs.Where(leg => leg.Direction == "debit").Sum(leg => leg.Amount);
        var credit = legs.Where(leg => leg.Direction == "credit").Sum(leg => leg.Amount);
        if (debit != credit) throw new InvalidOperationException($"Unbalanced journal {debit} vs {credit}");

        var createdAt = DateTime.UtcNow.ToString("o");
        var id = Ids.New("tx");
        var tx = new Transaction
        {
            Id = id,
            Type = type,
            Memo = memo,
            CreatedAt = createdAt,
            Entries = legs.Select((leg, index) => new JournalEntry
            {
                Id = $"{id}_{index}",
                TxId = id,
                Account = leg.Account,
                Direction = leg.Direction,
                Amount = leg.Amount,
                Memo = memo,
                CreatedAt = createdAt,
            }).ToList(),
        };
        var next = transactions.Append(tx).ToList();
        var books = Balances(next);
        if (books["user_cash"] < 0 || books["liability_escrow"] < 0 || books["casino_reserve"] < 0 || books["payment_gateway"] < 0)
            throw new InvalidOperationException("Insufficient funds");
        if (IdentityGap(books) != 0 || !Balanced(next)) throw new InvalidOperationException("Ledger invariant failed");
        return (next, tx);
    }

    public static (List<Transaction> Transactions, Transaction Tx) Deposit(List<Transaction> transactions, int amount, string method) =>
        Commit(transactions, "deposit", $"Deposit · {method}", [new("payment_gateway", "debit", amount), new("user_cash", "credit", amount)]);

    public static (List<Transaction> Transactions, Transaction Tx) Withdraw(List<Transaction> transactions, int amount, string method) =>
        Commit(transactions, "withdrawal", $"Withdrawal · {method}", [new("user_cash", "debit", amount), new("payment_gateway", "credit", amount)]);

    public static (List<Transaction> Transactions, Transaction Tx) Stake(List<Transaction> transactions, int amount, string memo) =>
        Commit(transactions, "bet_stake", memo, [new("user_cash", "debit", amount), new("liability_escrow", "credit", amount)]);

    public static (List<Transaction> Transactions, Transaction Tx) Loss(List<Transaction> transactions, int stake, string memo) =>
        Commit(transactions, "bet_loss", memo, [new("liability_escrow", "debit", stake), new("house", "credit", stake)]);

    public static (List<Transaction> Transactions, Transaction Tx) Payout(List<Transaction> transactions, string type, int stake, int payout, string memo)
    {
        var legs = new List<Leg> { new("liability_escrow", "debit", stake) };
        if (payout > 0) legs.Add(new("user_cash", "credit", payout));
        var house = stake - payout;
        if (house > 0) legs.Add(new("house", "credit", house));
        if (house < 0) legs.Add(new("house", "debit", -house));
        return Commit(transactions, type, memo, legs);
    }

    public static (List<Transaction> Transactions, Transaction Tx) Reserve(List<Transaction> transactions, int amount, string memo) =>
        Commit(transactions, "casino_reserve", memo, [new("user_cash", "debit", amount), new("casino_reserve", "credit", amount)]);

    public static (List<Transaction> Transactions, Transaction Tx) SettleCasino(List<Transaction> transactions, int stake, int payout, string memo)
    {
        var legs = new List<Leg> { new("casino_reserve", "debit", stake) };
        if (payout > 0) legs.Add(new("user_cash", "credit", payout));
        var house = stake - payout;
        if (house > 0) legs.Add(new("house", "credit", house));
        if (house < 0) legs.Add(new("house", "debit", -house));
        return Commit(transactions, "casino_settle", memo, legs);
    }
}
