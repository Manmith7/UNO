import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CircleHelp, ListOrdered, LogOut, WifiOff } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Card from '../components/Card';
import Dialog from '../components/Dialog';
import Hand from '../components/Hand';
import HowToPlay from '../components/HowToPlay';
import Results from '../components/Results';
import RoomNotice from '../components/RoomNotice';
import ScoreSheet from '../components/ScoreSheet';
import { getPlayerName } from '../identity';
import { DRAW_SECONDS, DROP_SECONDS, KNOCK_LIMIT, cardScore, handScore, sortHand } from '../rules';
import socket from '../socket';
import type { GameCard, Player } from '../types';
import { useBackGuard } from '../useBackGuard';
import { useRoom } from '../useRoom';

const Game = () => {
    const roomId = (useParams().roomId ?? '').toUpperCase();
    if (!getPlayerName()) return <Navigate to={`/?room=${encodeURIComponent(roomId)}`} replace />;
    return <GameRoom key={roomId} roomId={roomId} />;
};

const Seat = ({ player, scoreLimit }: { player: Player; scoreLimit: number }) => {
    const away = !player.isConnected;
    return (
        <li className={`min-w-0 rounded-2xl border-3 px-2.5 py-2 transition-colors ${player.isTurn ? 'bg-uno-yellow border-uno-ink' : 'bg-white border-uno-ink/20'} ${player.isEliminated ? 'opacity-60' : ''}`}>
            <p className="flex items-center gap-1.5 font-bold leading-tight">
                <span className="truncate">{player.name}</span>
                {away && <WifiOff size={14} className="shrink-0" aria-label="Disconnected" />}
            </p>
            <div className="flex items-center justify-between gap-1 text-sm font-semibold mt-1">
                {player.isEliminated ? <span className="text-uno-red">Out</span> : (
                    <span className="flex items-center gap-1" aria-label={`${player.cards} cards`}>
                        <Card faceDown className="w-3.5" />{player.cards}
                    </span>
                )}
                <span className="tabular-nums whitespace-nowrap">{player.totalScore}<span className="hidden sm:inline short:hidden">/{scoreLimit}</span><span className="hidden min-[420px]:inline short:hidden"> pts</span></span>
            </div>
        </li>
    );
};

const GameRoom = ({ roomId }: { roomId: string }) => {
    const navigate = useNavigate();
    const { state, hand: rawHand, rounds, me, error, connected, toast, drawnCardId, retry } = useRoom(roomId);
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [dialog, setDialog] = useState<'rules' | 'scores' | 'leave' | null>(null);
    useBackGuard(!!me && !error, useCallback(() => setDialog('leave'), []));
    const hand = useMemo(() => sortHand(rawHand), [rawHand]);

    const isMyTurn = state?.status === 'playing' && !!me?.isTurn && connected;
    const canDrop = isMyTurn && state?.phase === 'drop';
    const canDraw = isMyTurn && state?.phase === 'draw';

    // Buttons lose focus when they turn off after a move. For keyboard players,
    // put it back on whatever the turn needs next.
    const mainRef = useRef<HTMLElement>(null);
    const usesKeyboard = useRef(false);
    useEffect(() => {
        const onKey = () => { usesKeyboard.current = true; };
        const onPointer = () => { usesKeyboard.current = false; };
        window.addEventListener('keydown', onKey);
        window.addEventListener('pointerdown', onPointer);
        return () => {
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('pointerdown', onPointer);
        };
    }, []);
    useEffect(() => {
        const active = document.activeElement;
        const lostFocus = !active || active === document.body || active.matches(':disabled');
        if (!usesKeyboard.current || !lostFocus) return;
        const next = canDraw ? '[data-deck]' : canDrop ? '[aria-label="Your cards"] button:enabled' : null;
        if (next) mainRef.current?.querySelector<HTMLElement>(next)?.focus();
    }, [canDraw, canDrop]);

    // Forget the selection once the turn moves on, for example on a timeout.
    if (!canDrop && selectedIds.length > 0) setSelectedIds([]);

    if (error || !state || !me) return <RoomNotice roomId={roomId} error={error} onRetry={retry} />;
    if (state.status === 'waiting') return <Navigate to={`/lobby/${roomId}`} replace />;

    const { players, discardPile, phase, droppedCount, timeLeft } = state;
    const myIndex = players.indexOf(me);
    const opponents = [...players.slice(myIndex + 1), ...players.slice(0, myIndex)]; // in turn order
    const turnPlayer = players.find(p => p.isTurn);
    const top = discardPile[discardPile.length - 1];
    const pickUp = phase === 'draw' ? discardPile[discardPile.length - droppedCount - 1] : undefined;
    const selected = hand.filter(c => selectedIds.includes(c.id));
    const points = handScore(hand);
    const canKnock = canDrop && points <= KNOCK_LIMIT;
    const matches = selected.length > 0 && !!top && cardScore(selected[0].value) === cardScore(top.value);

    const instruction = !connected ? 'Connection lost. Reconnecting…'
        : state.status !== 'playing' ? 'Round over'
        : me.isEliminated ? `You're out. Watching ${turnPlayer?.name ?? 'the game'}.`
            : canDraw ? 'Take a card from the deck or the pile'
                : canDrop ? (selected.length > 0
                    ? (matches ? 'It matches, so no draw needed' : "No match, so you'll draw after this")
                    : (canKnock ? 'Your turn. Drop any card, or knock to end the round' : `Your turn. Drop any card. Match ${top ? cardScore(top.value) : ''} to skip the draw`))
                    : `${turnPlayer?.name ?? 'Someone'} is ${phase === 'draw' ? 'drawing' : 'choosing'}`;

    const toggleCard = (card: GameCard) => {
        setSelectedIds(ids => {
            if (ids.includes(card.id)) return ids.filter(id => id !== card.id);
            const first = hand.find(c => c.id === ids[0]);
            return first && cardScore(first.value) === cardScore(card.value) ? [...ids, card.id] : [card.id];
        });
    };

    // The selection stays until the server moves the turn on, so a drop that
    // never arrived is still there to send again.
    const drop = () => socket.emit('playCards', { cards: selected });
    const draw = (fromDeck: boolean) => socket.emit('drawCard', { fromDeck });
    const leave = () => {
        socket.emit('leaveRoom');
        navigate('/', { replace: true });
    };

    const pileCard = 'w-[clamp(64px,min(19vw,15dvh),108px)]';
    const pickable = 'rounded-xl ring-4 ring-uno-yellow hover:-translate-y-1 transition-transform focus-visible:outline-4 focus-visible:outline-offset-6 focus-visible:outline-white';

    return (
        <main ref={mainRef} className="relative h-dvh min-h-[560px] flex flex-col gap-3 short:grid short:grid-cols-2 short:grid-rows-[auto_auto_1fr] short:min-h-[340px] short:gap-2 short:pt-1 max-w-5xl mx-auto px-3 sm:px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <header className="short:col-span-2 flex items-center justify-between shrink-0">
                <button onClick={() => setDialog('leave')} className="min-h-11 flex items-center gap-2 font-bold px-2 rounded-xl hover:bg-white">
                    <LogOut size={18} /> Leave
                </button>
                <h1 className="font-extrabold tracking-wider">{roomId}</h1>
                <div className="flex">
                    <button onClick={() => setDialog('scores')} className="min-h-11 flex items-center gap-2 font-bold px-2 rounded-xl hover:bg-white">
                        <ListOrdered size={18} /> Scores
                    </button>
                    <button onClick={() => setDialog('rules')} aria-label="Rules" className="min-h-11 min-w-11 flex items-center justify-center gap-2 font-bold px-2 rounded-xl hover:bg-white">
                        <CircleHelp size={18} /> <span className="hidden sm:inline">Rules</span>
                    </button>
                </div>
            </header>

            <ul aria-label="Other players" className="shrink-0 grid gap-2 justify-center short:col-start-1"
                style={{ gridTemplateColumns: `repeat(${opponents.length > 4 ? 4 : opponents.length}, minmax(0, 170px))` }}>
                {opponents.map(p => <Seat key={p.name} player={p} scoreLimit={state.scoreLimit} />)}
            </ul>

            <section aria-label="Table" className="relative flex-1 min-h-34 short:col-start-1 rounded-[28px] border-3 border-uno-ink bg-uno-felt text-white flex items-center justify-center gap-5 sm:gap-10 overflow-hidden">
                <div className="flex flex-col items-center gap-2">
                    <button data-deck onClick={() => draw(true)} disabled={!canDraw} aria-label="Draw from the deck" className={canDraw ? pickable : 'rounded-xl'}>
                        <Card faceDown className={pileCard} />
                    </button>
                    <p className="text-sm font-semibold">Deck, {state.deckCount}</p>
                </div>

                <div className="flex flex-col items-center gap-2">
                    <div className="relative">
                        <Card faceDown className={`${pileCard} invisible`} />
                        <AnimatePresence initial={false}>
                            {discardPile.slice(-4).map((card, i, shown) => (
                                <motion.div key={card.id} className="absolute inset-0"
                                    initial={{ y: 120, opacity: 0 }}
                                    animate={{ y: 0, opacity: 1, rotate: i === shown.length - 1 ? 0 : ((card.id * 7) % 25) - 12 }}
                                    exit={{ opacity: 0, transition: { duration: 0.15 } }}
                                    transition={{ type: 'spring', stiffness: 320, damping: 30 }}>
                                    <Card color={card.color} value={card.value} className="w-full" />
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                    <p className="text-sm font-semibold">{droppedCount > 1 ? `Dropped ${droppedCount}` : 'Pile'}</p>
                </div>

                <div className="flex flex-col items-center gap-2">
                    {pickUp ? (
                        <button onClick={() => draw(false)} disabled={!canDraw} aria-label="Take the previous top card" className={canDraw ? pickable : 'rounded-xl'}>
                            <Card color={pickUp.color} value={pickUp.value} className={pileCard} />
                        </button>
                    ) : (
                        <div className="rounded-xl outline-3 -outline-offset-3 outline-dashed outline-white/35"><Card faceDown className={`${pileCard} invisible`} /></div>
                    )}
                    <p className="text-sm font-semibold">Pick up</p>
                </div>

            </section>

            <AnimatePresence>
                {toast && (
                    <motion.p key={toast.id} role="status"
                        initial={{ y: -16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
                        className="absolute z-10 top-3 inset-x-3 mx-auto w-fit max-w-[92%] pointer-events-none wrap-anywhere rounded-xl bg-white border-3 border-uno-ink px-3 py-1.5 text-sm font-bold text-center">
                        {toast.text}
                    </motion.p>
                )}
            </AnimatePresence>

            <section aria-label="Your hand" className="shrink-0 min-w-0 short:col-start-2 short:row-start-2 short:row-span-2 short:self-center">
                <div className={`flex items-center gap-3 rounded-2xl border-3 px-3 py-2 ${isMyTurn ? 'bg-uno-yellow border-uno-ink' : 'bg-white border-uno-ink/20'}`}>
                    <p aria-live="polite" className="flex-1 min-w-0 wrap-anywhere font-bold leading-tight">{instruction}</p>
                    <div className="w-20 sm:w-32 h-2.5 rounded-full bg-uno-ink/15 overflow-hidden" aria-hidden="true">
                        <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${timeLeft <= 5 ? 'bg-uno-red' : 'bg-uno-ink'}`}
                            style={{ width: `${(timeLeft / (phase === 'draw' ? DRAW_SECONDS : DROP_SECONDS)) * 100}%` }} />
                    </div>
                    <span role="timer" aria-label={`${timeLeft} seconds left`} className={`w-8 text-right text-xl font-extrabold tabular-nums ${timeLeft <= 5 ? 'text-uno-red' : ''}`}>{timeLeft}</span>
                </div>

                {!me.isEliminated && (
                    <>
                        <Hand cards={hand} selectedIds={selectedIds} drawnCardId={drawnCardId} canSelect={canDrop} onToggle={toggleCard} />
                        <div className="flex items-center gap-3 mt-3">
                            <p className="leading-tight shrink-0 min-w-19">
                                <span className="block text-xl font-extrabold tabular-nums">{points} in hand</span>
                                <span className="block text-sm font-semibold text-uno-muted tabular-nums">{me.totalScore} of {state.scoreLimit} total</span>
                            </p>
                            <button onClick={drop} disabled={!canDrop || selected.length === 0} className="btn flex-1 px-3 bg-uno-green text-white">
                                {selected.length > 1 ? `Drop ${selected.length}` : 'Drop'}
                            </button>
                            <button onClick={() => socket.emit('knock')} disabled={!canKnock} className="btn flex-1 flex-col gap-0 px-3 leading-tight bg-uno-red text-white">
                                Knock
                                {points > KNOCK_LIMIT && <span className="text-xs font-semibold">at {KNOCK_LIMIT} or less</span>}
                            </button>
                        </div>
                    </>
                )}
            </section>

            {(state.status === 'finished' || state.status === 'game_over') && (
                <Results state={state} me={me} connected={connected} onLeave={leave} onShowRounds={() => setDialog('scores')}
                    onNext={() => socket.emit(state.status === 'game_over' ? 'playAgain' : 'startNextRound')} />
            )}
            {dialog === 'rules' && <HowToPlay onClose={() => setDialog(null)} />}
            {dialog === 'scores' && <ScoreSheet rounds={rounds} players={players} me={me} scoreLimit={state.scoreLimit} onClose={() => setDialog(null)} />}
            {dialog === 'leave' && (
                <Dialog title="Leave the game?" onClose={() => setDialog(null)}>
                    <p className="mb-5">Your turns are skipped while you're away. Join room {roomId} with the same name, in this browser, to get your cards back.</p>
                    <div className="flex gap-3">
                        <button onClick={() => setDialog(null)} className="btn flex-1">Stay</button>
                        <button onClick={leave} className="btn flex-1 bg-uno-red text-white">Leave</button>
                    </div>
                </Dialog>
            )}
        </main>
    );
};

export default Game;
