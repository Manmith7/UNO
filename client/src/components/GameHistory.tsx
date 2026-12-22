import { useEffect, useState } from 'react';
import Dialog from './Dialog';
import { getPlayerKey } from '../identity';
import socket from '../socket';
import type { HistoryReply } from '../types';

const TIMEOUT_MS = 10_000;

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function GameHistory({ onClose }: { onClose: () => void }) {
    const [reply, setReply] = useState<HistoryReply | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let ignore = false;
        socket.timeout(TIMEOUT_MS).emit('getHistory', { playerKey: getPlayerKey() }, (error: Error | null, next: HistoryReply) => {
            if (!ignore) setReply(error ? { status: 'error' } : next);
        });
        return () => { ignore = true; };
    }, [attempt]);

    return (
        <Dialog title="Your games" onClose={onClose}>
            <div aria-live="polite">
                {!reply && <p className="text-uno-muted font-medium">Loading…</p>}
                {reply?.status === 'off' && <p className="text-uno-muted font-medium">Game history isn't available right now.</p>}
                {reply?.status === 'error' && (
                    <>
                        <p className="text-uno-muted font-medium mb-4">Couldn't load your games.</p>
                        <button className="btn bg-uno-yellow" onClick={() => { setReply(null); setAttempt(n => n + 1); }}>Try again</button>
                    </>
                )}
                {reply?.status === 'ok' && reply.played === 0 && (
                    <p className="text-uno-muted font-medium">No finished games yet. Games you play to the end in this browser show up here.</p>
                )}
                {reply?.status === 'ok' && reply.played > 0 && (
                    <p className="text-lg font-bold">Won {reply.won} of {reply.played}</p>
                )}
            </div>
            {reply?.status === 'ok' && reply.played > 0 && (
                <>
                    <ul className="mt-3">
                        {reply.games.map(game => {
                            const iWon = game.players.some(p => p.isMe && p.won);
                            return (
                                <li key={game.id} className="border-t-2 border-uno-cream py-3">
                                    <div className="flex items-baseline justify-between gap-3">
                                        <p className="min-w-0 wrap-anywhere font-bold">
                                            <span className={iWon ? 'bg-uno-yellow rounded-lg px-2 py-0.5' : ''}>{iWon ? 'You won' : `${game.winner} won`}</span>
                                        </p>
                                        <time dateTime={game.finishedAt} className="shrink-0 text-sm font-medium text-uno-muted">{dateFormat.format(new Date(game.finishedAt))}</time>
                                    </div>
                                    <p className="mt-1.5 text-sm font-medium wrap-anywhere">
                                        {[...game.players].sort((a, b) => a.total - b.total).map(p => `${p.name} ${p.total}`).join(', ')}
                                    </p>
                                    <details className="mt-1 text-sm">
                                        <summary className="min-h-11 flex items-center w-fit font-bold underline underline-offset-4 cursor-pointer">
                                            {game.rounds.length} {game.rounds.length === 1 ? 'round' : 'rounds'}, out at {game.scoreLimit}
                                        </summary>
                                        <ol className="space-y-1 tabular-nums">
                                            {game.rounds.map((round, i) => (
                                                <li key={i} className="wrap-anywhere"><b>{i + 1}.</b> {round.scores.map(s => `${s.name} +${s.score}`).join(', ')}</li>
                                            ))}
                                        </ol>
                                    </details>
                                </li>
                            );
                        })}
                    </ul>
                    {reply.played > reply.games.length && <p className="text-sm text-uno-muted font-medium">Showing the last {reply.games.length} games.</p>}
                </>
            )}
        </Dialog>
    );
}
