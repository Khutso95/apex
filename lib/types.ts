export type Account =
  | 'user_cash'
  | 'liability_escrow'
  | 'payment_gateway'
  | 'house'
  | 'casino_reserve';

export type TxType =
  | 'float'
  | 'deposit'
  | 'withdrawal'
  | 'bet_stake'
  | 'bet_win'
  | 'bet_loss'
  | 'bet_void'
  | 'cashout'
  | 'casino_reserve'
  | 'casino_settle';

export type JournalDirection = 'debit' | 'credit';

export type JournalEntry = {
  id: string;
  txId: string;
  account: Account;
  direction: JournalDirection;
  amount: number;
  memo: string;
  createdAt: string;
};

export type Transaction = {
  id: string;
  type: TxType;
  memo: string;
  createdAt: string;
  entries: JournalEntry[];
};

export type SportId =
  | 'soccer'
  | 'rugby'
  | 'cricket'
  | 'horses'
  | 'greyhounds'
  | 'golf'
  | 'tennis'
  | 'basketball'
  | 'football'
  | 'boxing'
  | 'mma'
  | 'motorsport'
  | 'darts';

export type EventKind = 'match' | 'race' | 'outright';

export type MarketType = '1x2' | 'moneyline' | 'spread' | 'total' | 'btts' | 'win' | 'place' | 'correct' | 'scorer' | 'double' | 'method';

export type Outcome = {
  id: string;
  label: string;
  short: string;
  odds: number;
  prev: number | null;
  suspended: boolean;
};

export type Market = {
  id: string;
  name: string;
  type: MarketType;
  outcomes: Outcome[];
};

export type TrackerMark = {
  minute: string;
  type: string;
  side: string;
  text: string;
};

export type MatchTracker = {
  possessionHome: number;
  ballX: number;
  ballY: number;
  shotsHome: number;
  shotsAway: number;
  cornersHome: number;
  cornersAway: number;
  holdFor?: number;
  holdReason?: string | null;
  timeline: TrackerMark[];
};

export type SportsEvent = {
  id: string;
  sport: SportId;
  kind: EventKind;
  league: string;
  home: string;
  away: string;
  live: boolean;
  startAt: string;
  clock: string;
  clockSec?: number;
  period?: string;
  homeScore: number;
  awayScore: number;
  licensed?: boolean;
  finished?: boolean;
  places?: string[];
  markets: Market[];
  tracker?: MatchTracker;
};

export type SlipLeg = {
  outcomeId: string;
  eventId: string;
  marketId: string;
  marketName: string;
  outcomeLabel: string;
  eventLabel: string;
  odds: number;
};

export type Acceptance = 'all' | 'higher' | 'reject';
export type OddsFormat = 'decimal' | 'american';
export type BetMode = 'single' | 'parlay';
export type BetStatus = 'open' | 'won' | 'lost' | 'void' | 'cashed';
export type ExclusionSpan = '24h' | '7d' | '30d' | '6m';

export type PlayControls = {
  dailyDepositCents: number | null;
  pendingDepositCents: number | null;
  pendingUnlimited: boolean;
  pendingDepositAt: string | null;
  excludedUntil: string | null;
};

export type BetLeg = {
  outcomeId: string;
  eventId: string;
  label: string;
  eventLabel: string;
  market: string;
  odds: number;
};

export type Bet = {
  id: string;
  type: 'single' | 'parlay' | 'each_way';
  legs: BetLeg[];
  stake: number;
  placedOdds: number;
  potential: number;
  status: BetStatus;
  createdAt: string;
  settledAt?: string;
  payout?: number;
};

export type User = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  passwordHash: string;
  salt: string;
  dob: string;
  address: string;
  city: string;
  postcode: string;
  kyc: 'none' | 'approved';
  createdAt: string;
};

export type PendingSignup = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  passwordHash: string;
  salt: string;
  channel: 'email' | 'phone';
  code: string;
  attempts: number;
  expiresAt: number;
};

export type GeoChoice = {
  code: string;
  name: string;
  allowed: boolean;
};
