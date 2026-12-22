import { motion } from 'framer-motion';
import { PartyPopper, Trophy } from 'lucide-react';
import Card from './Card';
import Confetti from './Confetti';
import Dialog from './Dialog';
import type { GameState, Player } from '../types';
import { sortHand } from '../rules';

interface ResultsProps {
    state: GameState;
    me: Player;
    connected: boolean;
    onNext: () => void;
    onShowRounds: () => void;
    onLeave: () => void;
}

export default function Results({ state, me, connected, onNext, onShowRounds, onLeave }: ResultsProps) {
    const results = state.gameResults;
    if (!results) return null;

    const isOver = state.status === 'game_over';
    const who = (name: string) => (name === me.name ? 'You' : name);
    const { knocker, reason, winner } = results;

    const title = isOver && winner ? `${who(winner)} won the game!`
        : reason === 'wrong_knock' ? 'Wrong knock!'
            : `${who(knocker)} won the round`;
    const detail = reason === 'wrong_knock' ? `${who(knocker)} knocked, but someone had the same or fewer points.`
        : reason === 'empty' ? `${who(knocker)} dropped every card.`
            : `${who(knocker)} knocked with the lowest hand.`;

    const rows = [...results.totalScores]
        .sort((a, b) => a.total - b.total)
        .map(total => ({ ...total, round: results.roundScores.find(r => r.name === total.name) }));
    const here = state.players.filter(p => p.isConnected && (isOver || !p.isEliminated));
    const canStart = connected && here.length >= 2;
    const host = state.players.find(p => p.isHost);

    const iWon = isOver ? winner === me.name : reason !== 'wrong_knock' && knocker === me.name;
    // The game's winner is everyone's moment; a round is only the winner's.
    const bursts = isOver ? (iWon ? 5 : 2) : iWon ? 1 : 0;
    const Icon = isOver ? Trophy : PartyPopper;
    const banner = bursts > 0 && (
        <div className="-mx-5 -mt-5 sm:-mx-7 sm:-mt-7 mb-5 h-24 sm:h-28 grid place-items-center bg-uno-yellow border-b-3 border-uno-ink" aria-hidden="true">
            <motion.div initial={{ scale: 0, rotate: -35 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 11, delay: 0.1 }}>
                <Icon size={60} strokeWidth={2.2} fill={isOver ? '#fff' : 'none'} />
            </motion.div>
        </div>
    );

    return (
        <Dialog title={title} icon={banner}>
            {bursts > 0 && <Confetti bursts={bursts} />}
            <p className="text-uno-muted font-medium mb-4 wrap-anywhere">{detail}</p>
            <table className="w-full">
                <thead className="text-sm text-uno-muted">
                    <tr>
                        <th className="text-left font-semibold pb-2">Player</th>
                        <th className="text-right font-semibold pb-2 px-3">Round</th>
                        <th className="text-right font-semibold pb-2">Total</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(row => (
                        <tr key={row.name} className="border-t-2 border-uno-cream align-top">
                            <td className="py-3">
                                <span className="font-bold wrap-anywhere">{who(row.name)}</span>
                                {row.isEliminated && <span className="ml-2 text-sm font-bold text-uno-red">Out</span>}
                                {row.round && row.round.hand.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                        {sortHand(row.round.hand).map(c => <Card key={c.id} color={c.color} value={c.value} className="w-7" />)}
                                    </div>
                                )}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold tabular-nums">{row.round ? `+${row.round.score}` : '–'}</td>
                            <td className="py-3 text-right text-lg font-extrabold tabular-nums">{row.total}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <button onClick={onShowRounds} className="mt-3 min-h-11 font-bold underline underline-offset-4">See every round</button>
            <div className="flex gap-3 mt-3">
                <button onClick={onLeave} className="btn">Leave</button>
                {me.isHost ? (
                    <button onClick={onNext} disabled={!canStart} className="btn px-3 flex-1 bg-uno-green text-white">{here.length < 2 ? 'Waiting for players' : isOver ? 'Play again' : 'Next round'}</button>
                ) : (
                    <p className="flex-1 min-w-0 wrap-anywhere grid place-items-center text-center font-semibold text-uno-muted">Waiting for {host?.name}</p>
                )}
            </div>
        </Dialog>
    );
}
