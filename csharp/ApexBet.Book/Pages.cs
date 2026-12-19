using System.Net;

namespace ApexBet.Book;

static class Pages
{
    public static string Board(string prefix = "") => Page("board", "Live board", "Prices and scores update from the book every second.", """
          <section class="metrics">
            <article class="metric"><span>Ledger</span><strong>SQLite</strong></article>
            <article class="metric"><span>Prices</span><strong id="source">—</strong></article>
            <article class="metric"><span>Runtime</span><strong>.NET</strong></article>
            <article class="metric"><span>Events</span><strong id="count">—</strong></article>
          </section>
          <section class="board" id="board"><p class="empty">Loading the board…</p></section>
        """, """
        const board = document.getElementById('board');
        const status = document.getElementById('status');
        const statusLabel = document.getElementById('status-label');
        const bookRoot = "__BOOK_ROOT__";
        function odds(value) { return Number.isFinite(value) ? value.toFixed(2) : '—'; }
        function text(value) {
          return String(value ?? '').replace(/[&<>"']/g, function (char) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
          });
        }
        function row(event) {
          const market = (event.markets || [])[0];
          const prices = (market && market.outcomes || []).slice(0, 3).map(function (outcome) {
            const label = text(outcome.short || outcome.label);
            const price = outcome.suspended ? 'SUSP' : odds(outcome.odds);
            return '<span class="price"><b>' + label + '</b><em>' + price + '</em></span>';
          }).join('');
          const clock = event.finished ? 'FT' : (event.live ? (event.clock || 'Live') : 'Soon');
          const score = event.live || event.finished ? '<span class="score">' + event.homeScore + '–' + event.awayScore + '</span>' : '<span class="score"></span>';
          const away = event.away ? '<span class="away">' + text(event.away) + '</span>' : '<span></span>';
          const home = '<a class="match" href="' + bookRoot + '/event/' + encodeURIComponent(event.id) + '">' + text(event.home) + '</a>';
          return '<article class="row"><div class="clock' + (event.finished ? ' ft' : '') + '">' + text(clock) + '</div><div class="teams"><div class="league">' + text(event.league) + '</div><div class="names"><span>' + home + '</span>' + score + away + '</div></div><div class="prices">' + prices + '</div></article>';
        }
        async function tick() {
          try {
            const response = await fetch('/v1/board');
            if (!response.ok) throw new Error('board');
            const data = await response.json();
            const events = data.events || [];
            const ordered = events.slice().sort(function (a, b) { return Number(b.live) - Number(a.live) || Number(a.finished) - Number(b.finished); });
            document.getElementById('source').textContent = data.source ? data.source[0].toUpperCase() + data.source.slice(1) : 'House';
            document.getElementById('count').textContent = String(events.length);
            board.innerHTML = ordered.length ? ordered.map(row).join('') : '<p class="empty">No events on the board.</p>';
            status.classList.remove('off');
            statusLabel.textContent = 'Online';
          } catch (error) {
            status.classList.add('off');
            statusLabel.textContent = 'Offline';
          }
        }
        tick();
        setInterval(tick, 1000);
        """, prefix);

    public static string Bets(string prefix = "") => Page("bets", "Bets", "Stakes posted to this book, newest first.", """
          <section class="board" id="bets"><p class="empty">Loading bets…</p></section>
        """, """
        const list = document.getElementById('bets');
        function text(value) {
          return String(value ?? '').replace(/[&<>"']/g, function (char) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
          });
        }
        async function load() {
          try {
            const response = await fetch('/v1/desk');
            if (!response.ok) throw new Error('desk');
            const data = await response.json();
            const bets = data.bets || [];
            list.innerHTML = bets.length ? bets.map(function (bet) {
              return '<article class="slip"><div><span class="tag ' + text(bet.status) + '">' + text(bet.status) + '</span><strong>' + text(bet.summary || bet.type) + '</strong><p>' + text(bet.match) + '</p></div><div class="figures"><span>Stake ' + text(bet.stake) + '</span><span>Return ' + text(bet.status === 'open' ? bet.potential : bet.payout) + '</span></div></article>';
            }).join('') : '<p class="empty">No bets have been posted.</p>';
            document.getElementById('status').classList.remove('off');
            document.getElementById('status-label').textContent = 'Online';
          } catch (error) {
            document.getElementById('status').classList.add('off');
            document.getElementById('status-label').textContent = 'Offline';
            list.innerHTML = '<p class="empty">The book did not answer.</p>';
          }
        }
        load();
        setInterval(load, 2000);
        """, prefix);

    public static string Accounts(string prefix = "") => Page("accounts", "Accounts", "Cash and open stakes for every session on this book.", """
          <section class="board" id="accounts"><p class="empty">Loading accounts…</p></section>
        """, """
        const list = document.getElementById('accounts');
        function text(value) {
          return String(value ?? '').replace(/[&<>"']/g, function (char) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
          });
        }
        async function load() {
          try {
            const response = await fetch('/v1/desk');
            if (!response.ok) throw new Error('desk');
            const data = await response.json();
            const accounts = data.accounts || [];
            list.innerHTML = accounts.length ? accounts.map(function (account) {
              const hold = account.excludedUntil ? '<p>Excluded until ' + text(account.excludedUntil) + '</p>' : '<p>' + account.openBets + ' open</p>';
              return '<article class="slip"><div><strong>' + text(account.userId) + '</strong>' + hold + '</div><div class="figures"><span>Cash ' + text(account.cash) + '</span><span>Staked ' + text(account.escrow) + '</span></div></article>';
            }).join('') : '<p class="empty">No accounts have opened a session.</p>';
            document.getElementById('status').classList.remove('off');
            document.getElementById('status-label').textContent = 'Online';
          } catch (error) {
            document.getElementById('status').classList.add('off');
            document.getElementById('status-label').textContent = 'Offline';
            list.innerHTML = '<p class="empty">The book did not answer.</p>';
          }
        }
        load();
        setInterval(load, 2000);
        """, prefix);

    public static string Event(string id, string prefix = "")
    {
        var safe = WebUtility.HtmlEncode(id);
        return Page("board", "Match", "Every price on this event.", $"""
          <section class="board" id="event" data-id="{safe}"><p class="empty">Loading the match…</p></section>
        """, """
        const root = document.getElementById('event');
        const id = root.dataset.id;
        function odds(value) { return Number.isFinite(value) ? value.toFixed(2) : '—'; }
        function text(value) {
          return String(value ?? '').replace(/[&<>"']/g, function (char) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
          });
        }
        function track(event) {
          const tracker = event.tracker;
          if (!tracker || event.kind === 'race') return '';
          const hold = tracker.holdReason === 'GOAL' ? 'Goal. Markets suspended.' : tracker.holdReason === 'VAR_REVIEW' ? 'VAR review. Markets suspended.' : '';
          const banner = hold ? '<p class="hold">' + hold + '</p>' : '';
          const ball = '<i class="ball" style="left:' + (Number(tracker.ballX) * 100) + '%;top:' + (Number(tracker.ballY) * 100) + '%"></i>';
          const poss = Math.max(0, Math.min(100, Number(tracker.possessionHome) || 50));
          const bar = '<div class="bar"><span style="width:' + poss + '%"></span></div><p class="meta">' + text(event.home) + ' ' + poss + '% · ' + text(event.away) + ' ' + (100 - poss) + '%</p>';
          const stats = '<p class="meta">Shots ' + tracker.shotsHome + '–' + tracker.shotsAway + ' · Corners ' + tracker.cornersHome + '–' + tracker.cornersAway + '</p>';
          const lines = (tracker.timeline || []).map(function (item) {
            return '<li><b>' + text(item.minute) + '</b> ' + text(item.text) + '</li>';
          }).join('');
          return banner + '<div class="pitch">' + ball + '</div>' + bar + stats + (lines ? '<ul class="timeline">' + lines + '</ul>' : '');
        }
        async function load() {
          try {
            const response = await fetch('/v1/board');
            if (!response.ok) throw new Error('board');
            const data = await response.json();
            const event = (data.events || []).find(function (item) { return item.id === id; });
            if (!event) {
              root.innerHTML = '<p class="empty">This event is not on the board.</p>';
              return;
            }
            const clock = event.finished ? 'FT' : (event.live ? (event.clock || 'Live') : 'Upcoming');
            const score = event.live || event.finished ? event.homeScore + '–' + event.awayScore : '';
            const tracker = track(event);
            const markets = (event.markets || []).map(function (market) {
              const outcomes = (market.outcomes || []).map(function (outcome) {
                const price = outcome.suspended ? 'SUSP' : odds(outcome.odds);
                return '<span class="price wide"><b>' + text(outcome.label) + '</b><em>' + price + '</em></span>';
              }).join('');
              return '<section class="market"><h2>' + text(market.name) + '</h2><div class="prices">' + outcomes + '</div></section>';
            }).join('');
            root.innerHTML = '<article class="hero"><p class="league">' + text(event.league) + ' · ' + text(clock) + '</p><h2>' + text(event.home) + (event.away ? ' <span>' + score + '</span> ' + text(event.away) : '') + '</h2></article>' + tracker + markets;
            document.getElementById('status').classList.remove('off');
            document.getElementById('status-label').textContent = 'Online';
          } catch (error) {
            document.getElementById('status').classList.add('off');
            document.getElementById('status-label').textContent = 'Offline';
          }
        }
        load();
        setInterval(load, 1000);
        """, prefix);
    }

    public static string Api(string prefix = "") => Page("api", "API", "Every route the app uses to read the board and post cash and bets.", """
          <section class="board" id="routes"><p class="empty">Loading the API…</p></section>
        """, """
        const list = document.getElementById('routes');
        function text(value) {
          return String(value ?? '').replace(/[&<>"']/g, function (char) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
          });
        }
        async function load() {
          try {
            const response = await fetch('/v1');
            if (!response.ok) throw new Error('api');
            const data = await response.json();
            const routes = data.routes || [];
            list.innerHTML = routes.map(function (route) {
              const verb = String(route.method || '').toLowerCase();
              return '<article class="route"><span class="verb ' + verb + '">' + text(route.method) + '</span><code>' + text(route.path) + '</code><p>' + text(route.detail) + '</p></article>';
            }).join('');
            document.getElementById('status').classList.remove('off');
            document.getElementById('status-label').textContent = 'Online';
          } catch (error) {
            document.getElementById('status').classList.add('off');
            document.getElementById('status-label').textContent = 'Offline';
            list.innerHTML = '<p class="empty">The API did not answer.</p>';
          }
        }
        load();
        """, prefix);

    static string Page(string active, string title, string lede, string main, string script, string prefix = "")
    {
        script = script.Replace("__BOOK_ROOT__", prefix, StringComparison.Ordinal);
        string Href(string href) => href == "/" ? (prefix.Length == 0 ? "/" : prefix) : prefix + href;
        string Link(string href, string key, string label) =>
            $"<a href=\"{Href(href)}\"{(active == key ? " class=\"on\"" : "")}>{label}</a>";
        return $$"""
        <!doctype html>
        <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{{title}} · Apex Bet book</title>
          <style>
            * { box-sizing: border-box; }
            html, body { margin: 0; min-height: 100%; }
            body {
              background: radial-gradient(900px 420px at 0% 0%, rgba(255,92,57,0.18), transparent 60%), #0B0E12;
              color: #F4F7FB;
              font-family: "Segoe UI", sans-serif;
            }
            a { color: inherit; }
            .frame { min-height: 100vh; display: grid; grid-template-columns: 10px 1fr; }
            .rail { background: #FF5C39; }
            .page { max-width: 920px; margin: 0 auto; padding: 36px 32px 72px; }
            .top { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
            .brand { display: flex; align-items: flex-end; gap: 12px; text-decoration: none; }
            .bars { display: flex; align-items: flex-end; gap: 4px; height: 28px; }
            .bars i { display: block; width: 6px; border-radius: 2px; background: #F4F7FB; }
            .bars i:nth-child(1) { height: 12px; opacity: 0.45; }
            .bars i:nth-child(2) { height: 18px; opacity: 0.75; }
            .bars i:nth-child(3) { height: 28px; background: #FF5C39; }
            .word { font-family: Bahnschrift, "Segoe UI", sans-serif; font-weight: 700; letter-spacing: 0.22em; font-size: 18px; }
            .nav { display: flex; gap: 8px; margin-top: 22px; }
            .nav a { text-decoration: none; color: #9AA6B2; background: #171D25; border-radius: 999px; padding: 8px 14px; font-size: 14px; }
            .nav a.on { color: #1C0B07; background: #FF5C39; }
            .pill { display: inline-flex; align-items: center; gap: 8px; border: 1px solid rgba(125,220,176,0.45); color: #7DDCB0; border-radius: 999px; padding: 7px 14px; letter-spacing: 0.14em; text-transform: uppercase; font-size: 12px; }
            .dot { width: 8px; height: 8px; border-radius: 50%; background: #7DDCB0; box-shadow: 0 0 0 4px rgba(125,220,176,0.16); }
            .pill.off { color: #FF7A86; border-color: rgba(255,122,134,0.45); }
            .pill.off .dot { background: #FF7A86; box-shadow: 0 0 0 4px rgba(255,122,134,0.16); }
            h1 { font-family: Bahnschrift, "Segoe UI", sans-serif; font-size: clamp(40px, 6vw, 64px); line-height: 0.95; letter-spacing: -0.04em; margin: 28px 0 8px; }
            .lede { margin: 0 0 28px; color: #9AA6B2; font-size: 16px; }
            .metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
            .metric { background: #171D25; border-radius: 16px; padding: 14px 14px 12px; border-top: 3px solid #FF5C39; }
            .metric span, .league { display: block; color: #6E7A86; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; }
            .metric strong { display: block; margin-top: 8px; font-family: Consolas, "Cascadia Mono", monospace; font-size: 20px; font-weight: 600; }
            .board { display: flex; flex-direction: column; gap: 8px; margin-top: 22px; }
            .row, .slip { display: grid; grid-template-columns: 92px 1fr auto; gap: 14px; align-items: center; background: #12171D; border-radius: 14px; padding: 12px 14px; }
            .slip { grid-template-columns: 1fr auto; }
            .clock { color: #FF5C39; font-family: Consolas, "Cascadia Mono", monospace; font-size: 13px; }
            .clock.ft { color: #6E7A86; }
            .names { display: grid; grid-template-columns: 1fr auto 1fr; gap: 10px; align-items: baseline; margin-top: 4px; font-size: 16px; }
            .names .away { text-align: right; }
            .score { font-family: Consolas, "Cascadia Mono", monospace; }
            .match { text-decoration: none; }
            .match:hover { text-decoration: underline; }
            .prices { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
            .price { min-width: 72px; text-align: center; background: #232A33; border-radius: 8px; padding: 6px 8px; }
            .price.wide { min-width: 120px; }
            .price b { display: block; font-size: 12px; font-weight: 600; color: #9AA6B2; }
            .price em { display: block; margin-top: 2px; font-style: normal; font-family: Consolas, "Cascadia Mono", monospace; font-size: 14px; }
            .empty { color: #9AA6B2; padding: 24px 0; }
            .slip strong { display: block; font-size: 16px; }
            .slip p { margin: 4px 0 0; color: #9AA6B2; }
            .figures { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; font-family: Consolas, "Cascadia Mono", monospace; font-size: 13px; }
            .tag { display: inline-block; margin-right: 8px; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: #FF5C39; }
            .tag.won { color: #7DDCB0; }
            .tag.lost { color: #FF7A86; }
            .hero h2 { margin: 8px 0 0; font-size: 32px; }
            .hero .league { margin-bottom: 0; }
            .market { margin-top: 18px; }
            .market h2 { margin: 0 0 10px; font-size: 16px; color: #9AA6B2; font-weight: 600; }
            .market .prices { justify-content: flex-start; }
            .pitch { position: relative; height: 180px; margin-top: 16px; border-radius: 16px; background: #143026; overflow: hidden; }
            .pitch:before { content: ""; position: absolute; left: 50%; top: 16px; bottom: 16px; border-left: 2px solid rgba(244,247,251,0.35); }
            .ball { position: absolute; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%; background: #F4F7FB; }
            .bar { height: 8px; margin-top: 12px; border-radius: 99px; background: #A9C4FF; overflow: hidden; }
            .bar span { display: block; height: 100%; background: #FF5C39; }
            .meta { color: #9AA6B2; font-size: 13px; }
            .hold { margin: 16px 0 0; color: #1C0B07; background: #FF5C39; border-radius: 10px; padding: 8px 12px; font-weight: 600; }
            .timeline { list-style: none; padding: 0; margin: 8px 0 0; }
            .timeline li { padding: 6px 0; border-top: 1px solid rgba(244,247,251,0.08); }
            .timeline b { font-family: Consolas, "Cascadia Mono", monospace; margin-right: 8px; color: #FF5C39; }
            .route { display: grid; grid-template-columns: 72px minmax(0, 220px) 1fr; gap: 12px; align-items: center; background: #12171D; border-radius: 14px; padding: 12px 14px; }
            .verb { font-family: Consolas, "Cascadia Mono", monospace; font-size: 12px; letter-spacing: 0.08em; color: #1C0B07; background: #F4F7FB; border-radius: 6px; text-align: center; padding: 4px 0; }
            .verb.post { background: #FF5C39; }
            code { font-family: Consolas, "Cascadia Mono", monospace; font-size: 14px; }
            .route p { margin: 0; color: #9AA6B2; }
            @media (max-width: 720px) {
              .page { padding: 28px 18px 48px; }
              .metrics, .row, .slip, .route { grid-template-columns: 1fr; }
              .figures { align-items: flex-start; }
              .prices { justify-content: flex-start; }
            }
          </style>
        </head>
        <body>
          <div class="frame">
            <div class="rail"></div>
            <main class="page">
              <header class="top">
                <a class="brand" href="/">
                  <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
                  <span class="word">APEX BET</span>
                </a>
                <div class="pill" id="status"><span class="dot"></span><span id="status-label">Connecting</span></div>
              </header>
              <nav class="nav">{{Link("/", "board", "Board")}}{{Link("/bets", "bets", "Bets")}}{{Link("/accounts", "accounts", "Accounts")}}{{Link("/api", "api", "API")}}</nav>
              <h1>{{title}}</h1>
              <p class="lede">{{lede}}</p>
              {{main}}
            </main>
          </div>
          <script>
        {{script}}
          </script>
        </body>
        </html>
        """;
    }
}
