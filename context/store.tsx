import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { buildBoard } from '../data/board';
import {
  cashOutBook,
  depositBook,
  excludeBook,
  limitBook,
  openBook,
  placeBook,
  reserveBook,
  resetBook,
  setBookToken,
  settleBook,
  settleCasinoBook,
  subscribeBoard,
  subscribeBook,
  withdrawBook,
} from '../lib/api';
import { randomHex, uid } from '../lib/id';
import { balances, ensureFloat, identityGap, journalTotals, tradingPnl, type Balances } from '../lib/ledger';
import { money } from '../lib/money';
import { eventLabel, findOutcome } from '../lib/odds';
import { EMPTY_PLAY } from '../lib/play';
import { sha256Hex } from '../lib/sha256';
import type {
  Acceptance,
  Bet,
  BetMode,
  ExclusionSpan,
  GeoChoice,
  PlayControls,
  OddsFormat,
  PendingSignup,
  SlipLeg,
  SportsEvent,
  Transaction,
  User,
} from '../lib/types';
import { displayDob, normalizePhone, parseDob, validateIdentity, validateSignup } from '../lib/validate';

const STORAGE_KEY = 'apexbet.v1';

type StoreValue = {
  ready: boolean;
  user: User | null;
  signedIn: boolean;
  geo: GeoChoice | null;
  pending: PendingSignup | null;
  transactions: Transaction[];
  bets: Bet[];
  events: SportsEvent[];
  slip: SlipLeg[];
  acceptance: Acceptance;
  oddsFormat: OddsFormat;
  clientSeed: string;
  nonce: number;
  toast: string | null;
  books: Balances;
  journalBalanced: boolean;
  integrityOk: boolean;
  trading: number;
  play: PlayControls;
  bookOnline: boolean;
  feedSource: string;
  setGeo: (geo: GeoChoice) => void;
  startSignup: (input: Parameters<typeof validateSignup>[0]) => string | null;
  verifyOtp: (code: string) => string | null;
  resendOtp: () => string | null;
  completeKyc: (input: { dob: string; address: string; city: string; postcode: string }) => string | null;
  signIn: (identifier: string, password: string) => string | null;
  signOut: () => void;
  resetDemo: () => void;
  setAcceptance: (value: Acceptance) => void;
  setOddsFormat: (value: OddsFormat) => void;
  setClientSeed: (value: string) => void;
  toggleSlip: (leg: SlipLeg) => void;
  removeLeg: (outcomeId: string) => void;
  clearSlip: () => void;
  refreshSlipOdds: () => void;
  placeSlip: (stakeCents: number, mode: BetMode, eachWay?: boolean) => Promise<string | null>;
  deposit: (cents: number, method: string) => Promise<string | null>;
  withdraw: (cents: number, method: string) => Promise<string | null>;
  cashOut: (betId: string) => Promise<string | null>;
  settleBet: (betId: string, result: 'won' | 'lost' | 'void') => Promise<string | null>;
  reserveCasino: (amount: number, memo: string) => Promise<{ ok: true; txId: string } | { ok: false; reason: string }>;
  settleCasino: (stake: number, payout: number, memo: string) => Promise<string | null>;
  setDailyLimit: (cents: number | null) => Promise<string | null>;
  selfExclude: (span: ExclusionSpan) => Promise<string | null>;
  takeNonce: () => number;
  dismissToast: () => void;
};

const StoreContext = createContext<StoreValue | null>(null);

function makeCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function asUser(value: unknown): User | null {
  if (!value || typeof value !== 'object') return null;
  const user = value as User;
  if (typeof user.id !== 'string' || typeof user.passwordHash !== 'string' || typeof user.salt !== 'string') return null;
  if (user.kyc !== 'none' && user.kyc !== 'approved') return null;
  return user;
}

function asTransactions(value: unknown): Transaction[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Transaction => {
    if (!item || typeof item !== 'object') return false;
    const tx = item as Transaction;
    return typeof tx.id === 'string' && typeof tx.type === 'string' && Array.isArray(tx.entries);
  });
}

function asBets(value: unknown): Bet[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Bet => {
    if (!item || typeof item !== 'object') return false;
    const bet = item as Bet;
    return typeof bet.id === 'string' && Array.isArray(bet.legs) && typeof bet.stake === 'number';
  });
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [geo, setGeoState] = useState<GeoChoice | null>(null);
  const [pending, setPending] = useState<PendingSignup | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>(() => ensureFloat([]));
  const [bets, setBets] = useState<Bet[]>([]);
  const [events, setEvents] = useState<SportsEvent[]>(() => buildBoard());
  const [slip, setSlip] = useState<SlipLeg[]>([]);
  const [acceptance, setAcceptance] = useState<Acceptance>('higher');
  const [oddsFormat, setOddsFormat] = useState<OddsFormat>('decimal');
  const [clientSeed, setClientSeedState] = useState(() => randomHex(8));
  const [nonce, setNonce] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [play, setPlay] = useState<PlayControls>(EMPTY_PLAY);
  const [bookOnline, setBookOnline] = useState(false);
  const [feedSource, setFeedSource] = useState('house');

  const txRef = useRef(transactions);
  const betsRef = useRef(bets);
  const eventsRef = useRef(events);
  const slipRef = useRef(slip);
  const acceptanceRef = useRef(acceptance);
  const userRef = useRef(user);
  const pendingRef = useRef(pending);
  const nonceRef = useRef(nonce);
  const placingRef = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    txRef.current = transactions;
    betsRef.current = bets;
    eventsRef.current = events;
    slipRef.current = slip;
    acceptanceRef.current = acceptance;
    userRef.current = user;
    pendingRef.current = pending;
    nonceRef.current = nonce;
  }, [transactions, bets, events, slip, acceptance, user, pending, nonce]);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (live && raw) {
          const data = JSON.parse(raw) as Record<string, unknown>;
          if (data.version === 1) {
            const nextUser = asUser(data.user);
            const nextTx = ensureFloat(asTransactions(data.transactions));
            const nextBets = asBets(data.bets);
            txRef.current = nextTx;
            betsRef.current = nextBets;
            userRef.current = nextUser;
            setUser(nextUser);
            setSignedIn(Boolean(data.signedIn) && Boolean(nextUser));
            setGeoState(data.geo && typeof data.geo === 'object' ? (data.geo as GeoChoice) : null);
            setPending(data.pending && typeof data.pending === 'object' ? (data.pending as PendingSignup) : null);
            setTransactions(nextTx);
            setBets(nextBets);
            if (data.acceptance === 'all' || data.acceptance === 'higher' || data.acceptance === 'reject') {
              setAcceptance(data.acceptance);
            }
            if (data.oddsFormat === 'decimal' || data.oddsFormat === 'american') setOddsFormat(data.oddsFormat);
            if (typeof data.clientSeed === 'string' && data.clientSeed.length > 0) setClientSeedState(data.clientSeed);
            if (typeof data.nonce === 'number' && Number.isInteger(data.nonce)) {
              nonceRef.current = data.nonce;
              setNonce(data.nonce);
            }
          }
        }
      } catch {
        // Keep a fresh book if storage is unreadable.
      } finally {
        if (live) setReady(true);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const payload = {
      version: 1,
      user,
      signedIn,
      geo,
      pending,
      transactions,
      bets,
      acceptance,
      oddsFormat,
      clientSeed,
      nonce,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => undefined);
  }, [ready, user, signedIn, geo, pending, transactions, bets, acceptance, oddsFormat, clientSeed, nonce]);

  const applyBook = useCallback((snapshot: { transactions?: Transaction[]; bets?: Bet[]; play?: PlayControls; token?: string }) => {
    if (snapshot.token) setBookToken(snapshot.token);
    if (snapshot.transactions) {
      const next = ensureFloat(snapshot.transactions);
      txRef.current = next;
      setTransactions(next);
    }
    if (snapshot.bets) {
      betsRef.current = snapshot.bets;
      setBets(snapshot.bets);
    }
    if (snapshot.play) setPlay(snapshot.play);
    setBookOnline(true);
  }, []);

  useEffect(() => {
    if (!ready || !signedIn || user?.kyc !== 'approved' || !user.id) return;
    let stop = false;
    let unsubscribe: () => void = () => undefined;
    (async () => {
      try {
        const snapshot = await openBook(user.id, txRef.current, betsRef.current);
        if (stop) return;
        if (!snapshot.token || !snapshot.transactions) {
          setBookOnline(false);
          notify('The book is offline');
          return;
        }
        applyBook(snapshot);
        const stopBoard = subscribeBoard((next, source) => {
          if (stop) return;
          eventsRef.current = next;
          setEvents(next);
          setFeedSource(source);
        });
        const stopBook = subscribeBook(snapshot.token, (update) => {
          if (stop) return;
          applyBook(update);
          if (update.notice) notify(update.notice);
        });
        unsubscribe = () => {
          stopBoard();
          stopBook();
        };
      } catch {
        if (!stop) {
          setBookOnline(false);
          notify('The book is offline');
        }
      }
    })();
    return () => {
      stop = true;
      unsubscribe();
    };
  }, [ready, signedIn, user?.id, user?.kyc, applyBook, notify]);

  const writeSlip = useCallback((next: SlipLeg[]) => {
    slipRef.current = next;
    setSlip(next);
  }, []);

  const setGeo = useCallback((next: GeoChoice) => setGeoState(next), []);

  const startSignup = useCallback((input: Parameters<typeof validateSignup>[0]) => {
    const error = validateSignup(input);
    if (error) return error;
    const email = input.channel === 'email' ? input.email.trim().toLowerCase() : '';
    const phone = input.channel === 'phone' ? normalizePhone(input.phone) : '';
    const existing = userRef.current;
    if (existing) {
      const emailTaken = email && existing.email.toLowerCase() === email;
      const phoneTaken = phone && existing.phone === phone;
      if (emailTaken || phoneTaken) return 'An account already uses that email or phone. Sign in instead.';
    }
    const salt = randomHex(16);
    const next: PendingSignup = {
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email,
      phone,
      salt,
      passwordHash: sha256Hex(salt + input.password),
      channel: input.channel,
      code: makeCode(),
      attempts: 0,
      expiresAt: Date.now() + 5 * 60 * 1000,
    };
    pendingRef.current = next;
    setPending(next);
    return null;
  }, []);

  const verifyOtp = useCallback((code: string) => {
    const current = pendingRef.current;
    if (!current) return 'Start registration again';
    if (current.attempts >= 5) return 'Too many attempts. Resend the code.';
    if (Date.now() > current.expiresAt) return 'That code has expired';
    if (code.trim() !== current.code) {
      const next = { ...current, attempts: current.attempts + 1 };
      pendingRef.current = next;
      setPending(next);
      return 'That code does not match';
    }
    const nextUser: User = {
      id: uid('usr'),
      firstName: current.firstName,
      lastName: current.lastName,
      email: current.email,
      phone: current.phone,
      passwordHash: current.passwordHash,
      salt: current.salt,
      dob: '',
      address: '',
      city: '',
      postcode: '',
      kyc: 'none',
      createdAt: new Date().toISOString(),
    };
    userRef.current = nextUser;
    pendingRef.current = null;
    setUser(nextUser);
    setSignedIn(true);
    setPending(null);
    return null;
  }, []);

  const resendOtp = useCallback(() => {
    const current = pendingRef.current;
    if (!current) return 'Start registration again';
    const next = { ...current, code: makeCode(), attempts: 0, expiresAt: Date.now() + 5 * 60 * 1000 };
    pendingRef.current = next;
    setPending(next);
    return null;
  }, []);

  const completeKyc = useCallback((input: { dob: string; address: string; city: string; postcode: string }) => {
    const error = validateIdentity(input);
    const born = parseDob(input.dob);
    if (error || !born) return error ?? 'Use the date format DD/MM/YYYY';
    const current = userRef.current;
    if (!current) return 'Sign in first';
    const next = {
      ...current,
      dob: displayDob(born),
      address: input.address.trim(),
      city: input.city.trim(),
      postcode: input.postcode.trim(),
      kyc: 'approved' as const,
    };
    userRef.current = next;
    setUser(next);
    return null;
  }, []);

  const signIn = useCallback((identifier: string, password: string) => {
    const current = userRef.current;
    if (!current) return 'Create an account first';
    const emailKey = identifier.trim().toLowerCase();
    const phoneKey = normalizePhone(identifier);
    const emailMatch = current.email !== '' && current.email.toLowerCase() === emailKey;
    const phoneMatch = current.phone !== '' && current.phone === phoneKey;
    if (!emailMatch && !phoneMatch) return 'No account matches that email or phone';
    if (sha256Hex(current.salt + password) !== current.passwordHash) return 'Incorrect password';
    setSignedIn(true);
    return null;
  }, []);

  const signOut = useCallback(() => {
    setSignedIn(false);
    writeSlip([]);
  }, [writeSlip]);

  const resetDemo = useCallback(() => {
    const fresh = ensureFloat([]);
    txRef.current = fresh;
    betsRef.current = [];
    slipRef.current = [];
    userRef.current = null;
    pendingRef.current = null;
    setTransactions(fresh);
    setBets([]);
    setSlip([]);
    setUser(null);
    setSignedIn(false);
    setGeoState(null);
    setPending(null);
    setAcceptance('higher');
    setOddsFormat('decimal');
    const seed = randomHex(8);
    setClientSeedState(seed);
    nonceRef.current = 0;
    setNonce(0);
    setPlay(EMPTY_PLAY);
    setBookOnline(false);
    setBookToken(null);
    resetBook().catch(() => undefined);
    notify('Account reset');
  }, [notify]);

  const setClientSeed = useCallback((value: string) => {
    setClientSeedState(value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 32));
  }, []);

  const toggleSlip = useCallback(
    (leg: SlipLeg) => {
      const prev = slipRef.current;
      if (prev.some((item) => item.outcomeId === leg.outcomeId)) {
        writeSlip(prev.filter((item) => item.outcomeId !== leg.outcomeId));
        return;
      }
      const withoutMarket = prev.filter((item) => item.marketId !== leg.marketId);
      const replacing = prev.some((item) => item.marketId === leg.marketId);
      if (!replacing && withoutMarket.length >= 12) {
        notify('A slip can hold 12 selections');
        return;
      }
      writeSlip([...withoutMarket, leg]);
    },
    [notify, writeSlip],
  );

  const removeLeg = useCallback(
    (outcomeId: string) => writeSlip(slipRef.current.filter((leg) => leg.outcomeId !== outcomeId)),
    [writeSlip],
  );

  const clearSlip = useCallback(() => writeSlip([]), [writeSlip]);

  const refreshSlipOdds = useCallback(() => {
    writeSlip(
      slipRef.current.map((leg) => {
        const found = findOutcome(eventsRef.current, leg.outcomeId);
        if (!found || found.outcome.suspended) return leg;
        return { ...leg, odds: found.outcome.odds };
      }),
    );
  }, [writeSlip]);

  const offline = 'The book is offline. Nothing was posted.';

  const placeSlip = useCallback(
    async (stakeCents: number, mode: BetMode, eachWay = false) => {
      if (placingRef.current) return 'Placement in progress';
      if (!slipRef.current.length) return 'Add a selection';
      placingRef.current = true;
      const started = performance.now();
      try {
        const snapshot = await placeBook(
          stakeCents,
          eachWay ? 'each_way' : mode,
          acceptanceRef.current,
          slipRef.current.map((leg) => ({ outcomeId: leg.outcomeId, odds: leg.odds })),
        );
        if (snapshot.error || !snapshot.transactions) return snapshot.error ?? offline;
        applyBook(snapshot);
        writeSlip([]);
        const elapsed = Math.max(1, Math.round(performance.now() - started));
        notify(`Bet accepted by the book in ${elapsed}ms`);
        return null;
      } catch {
        return offline;
      } finally {
        placingRef.current = false;
      }
    },
    [applyBook, notify, writeSlip],
  );

  const deposit = useCallback(
    async (cents: number, method: string) => {
      if (userRef.current?.kyc !== 'approved') return 'Verify your identity first';
      try {
        const snapshot = await depositBook(cents, method);
        if (snapshot.error || !snapshot.transactions) return snapshot.error ?? offline;
        applyBook(snapshot);
        notify(`Deposited ${money(cents)}`);
        return null;
      } catch {
        return offline;
      }
    },
    [applyBook, notify],
  );

  const withdraw = useCallback(
    async (cents: number, method: string) => {
      try {
        const snapshot = await withdrawBook(cents, method);
        if (snapshot.error || !snapshot.transactions) return snapshot.error ?? offline;
        applyBook(snapshot);
        notify(`Withdrawal sent · ${money(cents)}`);
        return null;
      } catch {
        return offline;
      }
    },
    [applyBook, notify],
  );

  const cashOut = useCallback(
    async (betId: string) => {
      try {
        const snapshot = await cashOutBook(betId);
        if (snapshot.error || !snapshot.transactions) return snapshot.error ?? offline;
        const paid = snapshot.bets?.find((bet) => bet.id === betId)?.payout;
        applyBook(snapshot);
        notify(paid != null ? `Cashed out ${money(paid)}` : 'Cashed out');
        return null;
      } catch {
        return offline;
      }
    },
    [applyBook, notify],
  );

  const settleBet = useCallback(
    async (betId: string, result: 'won' | 'lost' | 'void') => {
      try {
        const snapshot = await settleBook(betId, result);
        if (snapshot.error || !snapshot.transactions) return snapshot.error ?? offline;
        const paid = snapshot.bets?.find((bet) => bet.id === betId)?.payout ?? 0;
        applyBook(snapshot);
        notify(result === 'won' ? `Won ${money(paid)}` : result === 'lost' ? 'Bet lost' : 'Bet voided');
        return null;
      } catch {
        return offline;
      }
    },
    [applyBook, notify],
  );

  const reserveCasino = useCallback(
    async (amount: number, memo: string) => {
      try {
        const snapshot = await reserveBook(amount, memo);
        if (snapshot.error || !snapshot.transactions || !snapshot.txId) {
          return { ok: false as const, reason: snapshot.error ?? offline };
        }
        applyBook(snapshot);
        return { ok: true as const, txId: snapshot.txId };
      } catch {
        return { ok: false as const, reason: offline };
      }
    },
    [applyBook],
  );

  const settleCasino = useCallback(
    async (stake: number, payout: number, memo: string) => {
      try {
        const snapshot = await settleCasinoBook(stake, payout, memo);
        if (snapshot.error || !snapshot.transactions) return snapshot.error ?? offline;
        applyBook(snapshot);
        return null;
      } catch {
        return offline;
      }
    },
    [applyBook],
  );

  const setDailyLimit = useCallback(
    async (cents: number | null) => {
      try {
        const snapshot = await limitBook(cents);
        if (snapshot.error || !snapshot.play) return snapshot.error ?? offline;
        applyBook(snapshot);
        notify(snapshot.message ?? 'Limit updated');
        return null;
      } catch {
        return offline;
      }
    },
    [applyBook, notify],
  );

  const selfExclude = useCallback(
    async (span: ExclusionSpan) => {
      try {
        const snapshot = await excludeBook(span);
        if (snapshot.error || !snapshot.play) return snapshot.error ?? offline;
        applyBook(snapshot);
        notify(snapshot.message ?? 'Self-excluded');
        return null;
      } catch {
        return offline;
      }
    },
    [applyBook, notify],
  );

  const takeNonce = useCallback(() => {
    const current = nonceRef.current;
    nonceRef.current = current + 1;
    setNonce(current + 1);
    return current;
  }, []);

  const books = useMemo(() => balances(transactions), [transactions]);
  const journal = useMemo(() => journalTotals(transactions), [transactions]);
  const integrityOk = journal.balanced && identityGap(books) === 0;

  const value = useMemo<StoreValue>(
    () => ({
      ready,
      user,
      signedIn,
      geo,
      pending,
      transactions,
      bets,
      events,
      slip,
      acceptance,
      oddsFormat,
      clientSeed,
      nonce,
      toast,
      books,
      journalBalanced: journal.balanced,
      integrityOk,
      trading: tradingPnl(books.house),
      play,
      bookOnline,
      feedSource,
      setGeo,
      startSignup,
      verifyOtp,
      resendOtp,
      completeKyc,
      signIn,
      signOut,
      resetDemo,
      setAcceptance,
      setOddsFormat,
      setClientSeed,
      toggleSlip,
      removeLeg,
      clearSlip,
      refreshSlipOdds,
      placeSlip,
      deposit,
      withdraw,
      cashOut,
      settleBet,
      reserveCasino,
      settleCasino,
      setDailyLimit,
      selfExclude,
      takeNonce,
      dismissToast,
    }),
    [
      ready,
      user,
      signedIn,
      geo,
      pending,
      transactions,
      bets,
      events,
      slip,
      acceptance,
      oddsFormat,
      clientSeed,
      nonce,
      toast,
      books,
      journal.balanced,
      integrityOk,
      play,
      bookOnline,
      feedSource,
      setGeo,
      startSignup,
      verifyOtp,
      resendOtp,
      completeKyc,
      signIn,
      signOut,
      resetDemo,
      setClientSeed,
      toggleSlip,
      removeLeg,
      clearSlip,
      refreshSlipOdds,
      placeSlip,
      deposit,
      withdraw,
      cashOut,
      settleBet,
      reserveCasino,
      settleCasino,
      setDailyLimit,
      selfExclude,
      takeNonce,
      dismissToast,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used within StoreProvider');
  return value;
}

export function betTitle(bet: Bet) {
  if (bet.type === 'parlay') return `${bet.legs.length}-leg parlay`;
  if (bet.type === 'each_way') return `Each-way · ${bet.legs[0]?.label ?? 'Runner'}`;
  return bet.legs[0]?.label ?? 'Single';
}

export function betSubtitle(bet: Bet) {
  if (bet.type === 'parlay') return bet.legs.map((leg) => leg.label).join(' · ');
  return bet.legs[0]?.eventLabel ?? eventLabel({ home: 'Selection', away: '' });
}
