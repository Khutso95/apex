import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { exclude, cashOut, deposit, openSession, placeBet, readAccount, reserve, resetAccount, setLimit, settle, settleCasino, settleFinished, subscribeAccount, withdraw } from './accounts';
import { currentBoard, feedSource, onTick, startFeed, subscribe } from './feed';
import type { Acceptance, Bet, ExclusionSpan, Transaction } from '../lib/types';

const port = Number(process.env.PORT ?? 8787);

function send(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'content-type, authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function tokenOf(req: IncomingMessage) {
  const header = req.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

async function readJson(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  return JSON.parse(text) as Record<string, unknown>;
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    send(res, 204, {});
    return;
  }
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
  try {
    if (req.method === 'GET' && url.pathname === '/v1/health') {
      send(res, 200, { ok: true, source: feedSource(), database: 'sqlite' });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/v1/odds') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      const stop = subscribe((events, source) => {
        res.write(`data: ${JSON.stringify({ source, events })}\n\n`);
      });
      req.on('close', () => stop());
      return;
    }
    if (req.method === 'GET' && url.pathname === '/v1/live') {
      const token = url.searchParams.get('token') ?? '';
      let opened = false;
      const stop = subscribeAccount(token, (snapshot, notice) => {
        if (!opened) {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
            'Access-Control-Allow-Origin': '*',
          });
          opened = true;
        }
        res.write(`data: ${JSON.stringify({ ...snapshot, notice })}\n\n`);
      });
      if (!stop) {
        send(res, 401, { error: 'Sign in again' });
        return;
      }
      req.on('close', () => stop());
      return;
    }
    if (req.method === 'GET' && url.pathname === '/v1/account') {
      const snapshot = await readAccount(tokenOf(req));
      send(res, 'error' in snapshot ? 401 : 200, snapshot);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/v1/board') {
      send(res, 200, { source: feedSource(), events: currentBoard() });
      return;
    }
    if (req.method !== 'POST') {
      send(res, 404, { error: 'Not found' });
      return;
    }
    const body = await readJson(req);
    if (url.pathname === '/v1/session') {
      const userId = typeof body.userId === 'string' ? body.userId : '';
      if (!userId) {
        send(res, 400, { error: 'Missing account' });
        return;
      }
      const snapshot = await openSession(userId, Array.isArray(body.transactions) ? (body.transactions as Transaction[]) : [], Array.isArray(body.bets) ? (body.bets as Bet[]) : []);
      send(res, 200, snapshot);
      return;
    }
    const token = tokenOf(req);
    const result = await route(url.pathname, token, body);
    send(res, result && 'error' in result && result.error ? 400 : 200, result);
  } catch {
    send(res, 400, { error: 'The book could not read that request' });
  }
});

async function route(pathname: string, token: string, body: Record<string, unknown>) {
  if (pathname === '/v1/bets') {
    const mode = body.mode === 'parlay' || body.mode === 'each_way' ? body.mode : 'single';
    const acceptance: Acceptance = body.acceptance === 'all' || body.acceptance === 'reject' ? body.acceptance : 'higher';
    const legs = Array.isArray(body.legs) ? body.legs.filter((leg): leg is { outcomeId: string; odds: number } => {
      if (!leg || typeof leg !== 'object') return false;
      const row = leg as { outcomeId?: unknown; odds?: unknown };
      return typeof row.outcomeId === 'string' && typeof row.odds === 'number';
    }) : [];
    return placeBet(token, Number(body.stakeCents), mode, acceptance, legs);
  }
  if (pathname === '/v1/deposits') return deposit(token, Number(body.cents), String(body.method ?? 'Card'));
  if (pathname === '/v1/withdrawals') return withdraw(token, Number(body.cents), String(body.method ?? 'Card'));
  if (pathname === '/v1/cashouts') return cashOut(token, String(body.betId ?? ''));
  if (pathname === '/v1/results') {
    const result = body.result === 'won' || body.result === 'void' ? body.result : 'lost';
    return settle(token, String(body.betId ?? ''), result);
  }
  if (pathname === '/v1/casino/reserve') return reserve(token, Number(body.amount), String(body.memo ?? 'Casino reserve'));
  if (pathname === '/v1/casino/settle') return settleCasino(token, Number(body.stake), Number(body.payout), String(body.memo ?? 'Casino settle'));
  if (pathname === '/v1/limits') {
    const raw = body.dailyDepositCents;
    const cents = raw == null || raw === '' ? null : Number(raw);
    return setLimit(token, cents);
  }
  if (pathname === '/v1/exclusion') {
    const span: ExclusionSpan = body.span === '24h' || body.span === '7d' || body.span === '30d' || body.span === '6m' ? body.span : '24h';
    return exclude(token, span);
  }
  if (pathname === '/v1/reset') return resetAccount(token);
  return { error: 'Not found' };
}

onTick((events) => {
  void settleFinished(events);
});
startFeed();
server.listen(port, () => {
  console.log(`Apex Bet book listening on http://127.0.0.1:${port}`);
});
