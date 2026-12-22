import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RoomError } from '../useRoom';

interface RoomNoticeProps {
    roomId: string;
    error: RoomError | null;
    onRetry: () => void;
}

// Full-page stand-in while a room is loading or could not be joined.
export default function RoomNotice({ roomId, error, onRetry }: RoomNoticeProps) {
    const [slow, setSlow] = useState(false);

    useEffect(() => {
        const timer = window.setTimeout(() => setSlow(true), 4000);
        return () => window.clearTimeout(timer);
    }, []);

    return (
        <main className="min-h-dvh grid place-items-center p-6">
            <div className="panel p-8 w-full max-w-sm text-center" role="status">
                {error ? (
                    <>
                        <h1 className="text-2xl font-extrabold mb-2">Couldn't join</h1>
                        <p className="text-uno-muted mb-6">{error.message}</p>
                        <div className="flex gap-3">
                            <Link to="/" className="btn flex-1">Home</Link>
                            {error.code === 'name_taken' ? (
                                <Link to={`/?room=${encodeURIComponent(roomId)}`} className="btn px-3 bg-uno-yellow flex-1">Change name</Link>
                            ) : (
                                <button onClick={onRetry} className="btn px-3 bg-uno-yellow flex-1">Try again</button>
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        <h1 className="text-2xl font-extrabold">Joining room…</h1>
                        {slow && <p className="text-uno-muted mt-2">The game server is waking up. This can take up to a minute.</p>}
                    </>
                )}
            </div>
        </main>
    );
}
