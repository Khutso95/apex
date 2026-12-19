import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../../context/store';
import { handValue, toCard } from '../../lib/cards';
import { commitHash, shuffledDeck } from '../../lib/fair';
import { randomHex } from '../../lib/id';
import { money } from '../../lib/money';
import { colors, type as font } from '../../theme/tokens';
import { ProofCard, readStake, StakePicker, useRound } from './shared';

function payoutFor(player: number[], dealer: number[], initial: number, total: number, doubled: boolean) {
  const you = handValue(player);
  const house = handValue(dealer);
  if (you.bust) return 0;
  if (you.blackjack && !doubled) return house.blackjack ? total : Math.floor((initial * 5) / 2);
  if (house.blackjack) return 0;
  if (house.bust || you.total > house.total) return total * 2;
  if (you.total === house.total) return total;
  return 0;
}

function drawDealer(shoe: number[], cursor: number, dealer: number[]) {
  const hand = [...dealer];
  let index = cursor;
  while (handValue(hand).total < 17 && index < shoe.length) {
    hand.push(shoe[index]);
    index += 1;
  }
  return hand;
}

export function BlackjackGame() {
  const { clientSeed, takeNonce } = useStore();
  const { begin, finish, addStake } = useRound('Apex Blackjack');
  const [stakeText, setStakeText] = useState('10');
  const [player, setPlayer] = useState<number[]>([]);
  const [dealer, setDealer] = useState<number[]>([]);
  const [shoe, setShoe] = useState<number[]>([]);
  const [cursor, setCursor] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'player' | 'done'>('idle');
  const [hideHole, setHideHole] = useState(true);
  const [message, setMessage] = useState('Dealer stands on 17. Blackjack pays 3:2.');
  const [proof, setProof] = useState<{ hash: string; seed: string | null; nonce: number; result?: string } | null>(null);
  const baseStake = useRef(0);
  const seedRef = useRef('');

  const finishHand = (playerHand: number[], dealerHand: number[], doubled: boolean) => {
    const total = doubled ? baseStake.current * 2 : baseStake.current;
    const payout = payoutFor(playerHand, dealerHand, baseStake.current, total, doubled);
    finish(payout, payout > baseStake.current ? 'Apex Blackjack · win' : payout === 0 ? 'Apex Blackjack · loss' : 'Apex Blackjack · push');
    setPlayer(playerHand);
    setDealer(dealerHand);
    setHideHole(false);
    setPhase('done');
    setProof((current) => (current ? { ...current, seed: seedRef.current, result: `You ${handValue(playerHand).total} · Dealer ${handValue(dealerHand).total}` } : current));
    if (payout === 0) setMessage(`Dealer ${handValue(dealerHand).total}. Stake lost.`);
    else if (payout === total) setMessage(`Push. ${money(payout)} returned.`);
    else setMessage(`You win ${money(payout)}.`);
  };

  const deal = async () => {
    const parsed = readStake(stakeText);
    if (!parsed.ok) {
      setMessage(parsed.reason);
      return;
    }
    const reserved = await begin(parsed.cents, 'Apex Blackjack · reserve');
    if (!reserved.ok) {
      setMessage(reserved.reason);
      return;
    }
    baseStake.current = parsed.cents;
    const serverSeed = randomHex(32);
    const nonce = takeNonce();
    seedRef.current = serverSeed;
    const nextShoe = shuffledDeck(serverSeed, clientSeed || 'apex', nonce);
    const playerHand = [nextShoe[0], nextShoe[2]];
    const dealerHand = [nextShoe[1], nextShoe[3]];
    setShoe(nextShoe);
    setCursor(4);
    setPlayer(playerHand);
    setDealer(dealerHand);
    setHideHole(true);
    setProof({ hash: commitHash(serverSeed), seed: null, nonce });
    if (handValue(playerHand).blackjack || handValue(dealerHand).blackjack) {
      finishHand(playerHand, dealerHand, false);
      return;
    }
    setPhase('player');
    setMessage(`You have ${handValue(playerHand).total}.`);
  };

  const hit = () => {
    const hand = [...player, shoe[cursor]];
    const nextCursor = cursor + 1;
    setCursor(nextCursor);
    if (handValue(hand).bust) finishHand(hand, dealer, false);
    else if (handValue(hand).total === 21) finishHand(hand, drawDealer(shoe, nextCursor, dealer), false);
    else {
      setPlayer(hand);
      setMessage(`You have ${handValue(hand).total}.`);
    }
  };

  const stand = () => finishHand(player, drawDealer(shoe, cursor, dealer), false);

  const doubleDown = async () => {
    const extra = await addStake(baseStake.current, 'Apex Blackjack · double');
    if (!extra.ok) {
      setMessage(extra.reason);
      return;
    }
    const hand = [...player, shoe[cursor]];
    const nextCursor = cursor + 1;
    setCursor(nextCursor);
    if (handValue(hand).bust) finishHand(hand, dealer, true);
    else finishHand(hand, drawDealer(shoe, nextCursor, dealer), true);
  };

  const you = player.length ? handValue(player) : null;

  return (
    <View style={{ gap: 14 }}>
      <Text style={styles.caption}>{message}</Text>
      <Hand title="Dealer" cards={dealer} hideHole={hideHole && phase !== 'done'} total={hideHole && phase !== 'done' ? null : dealer.length ? handValue(dealer).total : null} />
      <Hand title="You" cards={player} total={you?.total ?? null} />
      {phase === 'player' ? (
        <View style={styles.row}>
          <Pressable onPress={hit} style={styles.action}><Text style={styles.actionText}>Hit</Text></Pressable>
          <Pressable onPress={stand} style={styles.action}><Text style={styles.actionText}>Stand</Text></Pressable>
          {player.length === 2 ? (
            <Pressable onPress={doubleDown} style={styles.action}><Text style={styles.actionText}>Double</Text></Pressable>
          ) : null}
        </View>
      ) : (
        <>
          <StakePicker value={stakeText} onChange={setStakeText} />
          <Pressable onPress={deal} style={styles.play}><Text style={styles.playText}>{phase === 'done' ? 'Deal again' : 'Deal'}</Text></Pressable>
        </>
      )}
      {proof ? <ProofCard hash={proof.hash} serverSeed={proof.seed} clientSeed={clientSeed || 'apex'} nonce={proof.nonce} result={proof.result} /> : null}
    </View>
  );
}

function Hand({ title, cards, total, hideHole }: { title: string; cards: number[]; total: number | null; hideHole?: boolean }) {
  return (
    <View style={styles.hand}>
      <Text style={styles.caption}>{title}{total != null ? ` · ${total}` : ''}</Text>
      <View style={styles.row}>
        {cards.length === 0 ? <Text style={styles.caption}>Waiting</Text> : null}
        {cards.map((id, index) => (
          <CardFace key={`${id}-${index}`} id={id} hidden={Boolean(hideHole && index === 1)} />
        ))}
      </View>
    </View>
  );
}

function CardFace({ id, hidden }: { id: number; hidden: boolean }) {
  if (hidden) return <View style={[styles.card, styles.hole]}><Text style={styles.rank}>?</Text></View>;
  const card = toCard(id);
  return (
    <View style={styles.card}>
      <Text style={[styles.rank, { color: card.red ? colors.down : colors.text }]}>{card.rank}</Text>
      <Text style={[styles.suit, { color: card.red ? colors.down : colors.text }]}>{card.suit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caption: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  hand: { gap: 8 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  card: {
    width: 58,
    height: 80,
    borderRadius: 10,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hole: { backgroundColor: colors.surface3 },
  rank: { fontFamily: font.monoBold, fontSize: 18 },
  suit: { fontSize: 16 },
  action: { flex: 1, minHeight: 48, borderRadius: 12, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: colors.text, fontFamily: font.semibold },
  play: { minHeight: 52, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  playText: { color: colors.limeInk, fontFamily: font.semibold, fontSize: 16 },
});
