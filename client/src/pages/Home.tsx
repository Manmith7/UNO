import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Card from '../components/Card';
import GameHistory from '../components/GameHistory';
import HowToPlay from '../components/HowToPlay';
import { generateRoomCode, getLastName, savePlayerName } from '../identity';
import socket from '../socket';

const LIMITS = [50, 100, 200];

const Home = () => {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const invitedRoom = params.get('room')?.toUpperCase() ?? '';

    const [mode, setMode] = useState<'create' | 'join'>(invitedRoom ? 'join' : 'create');
    const [name, setName] = useState(getLastName);
    const [code, setCode] = useState(invitedRoom);
    const [limit, setLimit] = useState(100);
    const [error, setError] = useState('');
    const nameRef = useRef<HTMLInputElement>(null);
    const codeRef = useRef<HTMLInputElement>(null);
    const [dialog, setDialog] = useState<'rules' | 'history' | null>(null);

    // Coming back here with the browser's back button counts as leaving.
    useEffect(() => {
        if (socket.connected) socket.emit('leaveRoom');
    }, []);

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) {
            setError('Enter your name');
            nameRef.current?.focus();
            return;
        }
        if (mode === 'join' && !code.trim()) {
            setError('Enter the room code');
            codeRef.current?.focus();
            return;
        }

        savePlayerName(trimmed);
        navigate(mode === 'create'
            ? `/lobby/${generateRoomCode()}?limit=${limit}`
            : `/lobby/${encodeURIComponent(code.trim())}`);
    };

    return (
        <main className="min-h-dvh flex flex-col items-center justify-center gap-7 px-4 py-8">
            <header className="flex flex-col items-center text-center">
                <div className="flex mb-5" aria-hidden="true">
                    <Card color="red" value="7" className="w-16 sm:w-20 -rotate-12 translate-y-2" />
                    <Card color="yellow" value="2" className="w-16 sm:w-20 -ml-5 -rotate-3" />
                    <Card color="green" value="reverse" className="w-16 sm:w-20 -ml-5 rotate-4" />
                    <Card color="wild" value="wild" className="w-16 sm:w-20 -ml-5 rotate-12 translate-y-2" />
                </div>
                <h1 className="text-5xl sm:text-6xl font-black tracking-tight">UNO Least Count</h1>
                <p className="text-lg text-uno-muted font-medium mt-2">Drop your cards. Lowest score wins.</p>
            </header>

            <form onSubmit={handleSubmit} noValidate className="panel w-full max-w-md p-5 sm:p-7 flex flex-col gap-5">
                <div>
                    <label htmlFor="name" className="block font-bold mb-2">Your name</label>
                    <input id="name" ref={nameRef} className="field" aria-invalid={!!error && !name.trim()} aria-describedby={error ? 'form-error' : undefined} value={name} maxLength={16} autoComplete="nickname"
                        onChange={e => { setName(e.target.value); setError(''); }} />
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-uno-cream" role="group" aria-label="Create or join">
                    {(['create', 'join'] as const).map(m => (
                        <button key={m} type="button" aria-pressed={mode === m}
                            onClick={() => { setMode(m); setError(''); }}
                            className={`min-h-11 rounded-xl font-bold ${mode === m ? 'bg-uno-ink text-white' : 'text-uno-muted hover:text-uno-ink'}`}>
                            {m === 'create' ? 'New room' : 'Join room'}
                        </button>
                    ))}
                </div>

                {mode === 'create' ? (
                    <fieldset>
                        <legend className="font-bold mb-2">Out at</legend>
                        <div className="grid grid-cols-3 gap-2">
                            {LIMITS.map(value => (
                                <label key={value} className={`min-h-13 grid place-items-center rounded-[14px] border-3 border-uno-ink font-bold cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-uno-blue ${limit === value ? 'bg-uno-yellow' : 'bg-white'}`}>
                                    <input type="radio" name="limit" className="sr-only" checked={limit === value} onChange={() => setLimit(value)} />
                                    {value} points
                                </label>
                            ))}
                        </div>
                    </fieldset>
                ) : (
                    <div>
                        <label htmlFor="code" className="block font-bold mb-2">Room code</label>
                        <input id="code" ref={codeRef} aria-invalid={!!error && !!name.trim()} aria-describedby={error ? 'form-error' : undefined} className="field uppercase tracking-widest" value={code} maxLength={12}
                            autoComplete="off" autoCapitalize="characters" spellCheck={false}
                            onChange={e => { setCode(e.target.value.toUpperCase()); setError(''); }} />
                    </div>
                )}

                {error && <p id="form-error" role="alert" className="font-semibold text-uno-red -my-1">{error}</p>}

                <button type="submit" className="btn min-h-14 text-lg bg-uno-green text-white">
                    {mode === 'create' ? 'Create room' : 'Join room'}
                </button>
            </form>

            <div className="flex gap-4">
                <button onClick={() => setDialog('history')} className="min-h-11 px-3 font-bold underline underline-offset-4">Your games</button>
                <button onClick={() => setDialog('rules')} className="min-h-11 px-3 font-bold underline underline-offset-4">How to play</button>
            </div>
            {dialog === 'history' && <GameHistory onClose={() => setDialog(null)} />}
            {dialog === 'rules' && <HowToPlay onClose={() => setDialog(null)} />}
        </main>
    );
};

export default Home;
