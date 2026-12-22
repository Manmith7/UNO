import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import RoomNotice from '../components/RoomNotice';
import { getPlayerName } from '../identity';
import { MAX_PLAYERS } from '../rules';
import socket from '../socket';
import { useRoom } from '../useRoom';

const Lobby = () => {
    const roomId = (useParams().roomId ?? '').toUpperCase();
    if (!getPlayerName()) return <Navigate to={`/?room=${encodeURIComponent(roomId)}`} replace />;
    return <LobbyRoom key={roomId} roomId={roomId} />;
};

const LobbyRoom = ({ roomId }: { roomId: string }) => {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const limit = params.has('limit') ? Number(params.get('limit')) : undefined;
    const { state, me, error, connected, retry } = useRoom(roomId, limit);
    const [copied, setCopied] = useState(false);
    const [copyFailed, setCopyFailed] = useState(false);

    if (error || !state || !me) return <RoomNotice roomId={roomId} error={error} onRetry={retry} />;
    if (state.status !== 'waiting') return <Navigate to={`/game/${roomId}`} replace />;

    const { players } = state;
    const here = players.filter(p => p.isConnected).length;
    const host = players.find(p => p.isHost);
    const inviteUrl = `${window.location.origin}/lobby/${roomId}`;
    const canShare = typeof navigator.share === 'function';

    const copyInvite = async () => {
        try {
            await navigator.clipboard.writeText(inviteUrl);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            setCopyFailed(true); // blocked, or not on https
        }
    };

    const leave = () => {
        socket.emit('leaveRoom');
        navigate('/');
    };

    return (
        <main className="min-h-dvh flex flex-col items-center justify-center px-4 py-8">
            <div className="w-full max-w-md flex flex-col gap-6">
                <section className="panel p-5 sm:p-7 text-center">
                    <h1 className="font-bold text-uno-muted">Room code</h1>
                    <p className="text-5xl font-black tracking-widest mt-1 mb-5 break-all">{roomId}</p>
                    <div className="flex gap-3">
                        <button onClick={copyInvite} className="btn flex-1">
                            {copied ? <><Check size={20} /> Copied</> : <><Copy size={20} /> Copy link</>}
                        </button>
                        {canShare && (
                            <button onClick={() => navigator.share({ title: 'UNO Least Count', url: inviteUrl }).catch(() => {})} className="btn flex-1">
                                <Share2 size={20} /> Share
                            </button>
                        )}
                    </div>
                    {copyFailed && <p className="mt-4 text-sm font-semibold break-all select-all">{inviteUrl}</p>}
                </section>

                <section className="panel p-5 sm:p-7">
                    <div className="flex items-baseline justify-between mb-4">
                        <h2 className="text-xl font-extrabold">Players</h2>
                        <p aria-live="polite" className="font-semibold text-uno-muted">{players.length} of {MAX_PLAYERS}<span className="sr-only"> players: {players.map(p => p.name).join(', ')}</span></p>
                    </div>
                    <ul className="divide-y-2 divide-uno-cream">
                        {players.map(p => (
                            <li key={p.name} className="flex items-center justify-between gap-3 py-3 text-lg font-bold">
                                <span className="truncate">{p.name}{p === me && <span className="text-uno-muted font-medium"> (you)</span>}{!p.isConnected && <span className="text-uno-muted font-medium"> (reconnecting)</span>}</span>
                                {p.isHost && <span className="text-sm font-bold bg-uno-yellow rounded-lg px-2.5 py-1">Host</span>}
                            </li>
                        ))}
                    </ul>
                    <p className="mt-4 text-uno-muted font-medium">Players are out at {state.scoreLimit} points.</p>
                </section>

                <div className="flex gap-3">
                    <button onClick={leave} className="btn">Leave</button>
                    {me.isHost ? (
                        <button onClick={() => socket.emit('startGame')} disabled={here < 2 || !connected}
                            className="btn px-3 flex-1 bg-uno-green text-white">
                            {here < 2 ? 'Waiting for players' : 'Start game'}
                        </button>
                    ) : (
                        <p className="flex-1 min-w-0 wrap-anywhere grid place-items-center text-center font-semibold text-uno-muted">Waiting for {host?.name} to start</p>
                    )}
                </div>
                {!connected && <p role="status" className="text-center font-bold text-uno-red">Connection lost. Reconnecting…</p>}
            </div>
        </main>
    );
};

export default Lobby;
