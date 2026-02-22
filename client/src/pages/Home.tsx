import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

type View = 'MAIN' | 'CREATE' | 'JOIN';

const Home = () => {
    const navigate = useNavigate();
    const [view, setView] = useState<View>('MAIN');
    const [playerName, setPlayerName] = useState('');
    const [roomIdInput, setRoomIdInput] = useState('');
    const [scoreLimit, setScoreLimit] = useState(100);

    const generateRoomId = () => Math.random().toString(36).substring(2, 8).toUpperCase();

    const handleAction = (mode: 'create' | 'join') => {
        if (!playerName.trim()) {
            return alert('Please enter your name');
        }
        if (mode === 'join' && !roomIdInput.trim()) {
            return alert('Please enter Room ID');
        }

        const nameToSave = playerName.trim();
        localStorage.setItem('uno_player_name', nameToSave);
        const targetId = mode === 'create' ? generateRoomId() : roomIdInput.toUpperCase();
        navigate(`/lobby/${targetId}?limit=${scoreLimit}`);
    };

    const renderMain = () => (
        <>
            <div className="mb-8">
                <label className="block text-gray-700 font-bold mb-3 text-lg ml-1">
                    Your Name
                </label>
                <input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full border-2 border-black rounded-2xl px-5 py-4 text-xl outline-none focus:ring-4 focus:ring-gray-100 transition-all placeholder:text-gray-300 font-medium"
                />
            </div>

            <div className="flex flex-col gap-4">
                <button
                    onClick={() => setView('CREATE')}
                    className="w-full bg-uno-pink border-2 border-gray-400 rounded-full py-5 text-2xl font-bold text-white neo-btn-shadow hover:bg-[#F88B9C] active:translate-y-1 active:neo-btn-shadow-active transition-all cursor-pointer"
                >
                    Create Room
                </button>
                <button
                    onClick={() => setView('JOIN')}
                    className="w-full bg-uno-purple border-2 border-gray-400 rounded-full py-5 text-2xl font-bold text-white neo-btn-shadow hover:bg-[#B996FF] active:translate-y-1 active:neo-btn-shadow-active transition-all cursor-pointer"
                >
                    Join Room
                </button>
            </div>
        </>
    );

    const renderCreate = () => (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <button
                onClick={() => setView('MAIN')}
                className="flex items-center gap-2 text-gray-500 font-semibold mb-6 hover:text-gray-800 transition-colors cursor-pointer"
            >
                <ArrowLeft size={20} />
                Back
            </button>

            <div className="mb-8">
                <label className="block text-gray-700 font-bold mb-3 text-lg ml-1">
                    End Score Limit
                </label>
                <div className="relative">
                    <input
                        type="number"
                        value={scoreLimit}
                        onChange={(e) => setScoreLimit(parseInt(e.target.value) || 0)}
                        className="w-full border-2 border-black rounded-2xl px-5 py-4 text-xl outline-none focus:ring-4 focus:ring-gray-100 transition-all font-medium"
                    />
                </div>
                <p className="text-gray-400 text-sm mt-2 ml-1">Game ends when someone reaches this score</p>
            </div>

            <button
                onClick={() => handleAction('create')}
                className="w-full bg-uno-green border-2 border-gray-400 rounded-full py-5 text-2xl font-bold text-white neo-btn-shadow hover:bg-[#3dbd5e] active:translate-y-1 active:neo-btn-shadow-active transition-all cursor-pointer"
            >
                Create Game
            </button>
        </div>
    );

    const renderJoin = () => (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <button
                onClick={() => setView('MAIN')}
                className="flex items-center gap-2 text-gray-500 font-semibold mb-6 hover:text-gray-800 transition-colors cursor-pointer"
            >
                <ArrowLeft size={20} />
                Back
            </button>

            <div className="mb-8">
                <label className="block text-gray-700 font-bold mb-3 text-lg ml-1">
                    Room ID
                </label>
                <input
                    type="text"
                    value={roomIdInput}
                    onChange={(e) => setRoomIdInput(e.target.value)}
                    placeholder="Enter Room ID"
                    className="w-full border-2 border-black rounded-2xl px-5 py-4 text-xl outline-none focus:ring-4 focus:ring-gray-100 transition-all placeholder:text-gray-300 font-medium uppercase"
                />
            </div>

            <button
                onClick={() => handleAction('join')}
                className="w-full bg-uno-blue border-2 border-gray-400 rounded-full py-5 text-2xl font-bold text-white neo-btn-shadow hover:bg-[#6099ff] active:translate-y-1 active:neo-btn-shadow-active transition-all cursor-pointer"
            >
                Join Game
            </button>
        </div>
    );

    return (
        <div className="flex flex-col items-center justify-center min-h-screen p-4 bg-uno-cream font-outfit">
            {/* Logo Section */}
            <div className="text-center mb-10">
                <h1 className="text-9xl font-black flex items-center justify-center tracking-tight drop-shadow-2xl select-none">
                    <span className="text-uno-red drop-shadow-[3px_3px_0px_black]">U</span>
                    <span className="text-uno-blue drop-shadow-[3px_3px_0px_black]">N</span>
                    <span className="text-uno-green drop-shadow-[3px_3px_0px_black]">O</span>
                </h1>
                <p className="text-gray-600 text-2xl font-semibold mt-4">
                    Least Score Wins!
                </p>
            </div>

            {/* Content Board */}
            <div className="bg-white border-4 border-black rounded-[32px] neo-shadow w-full max-w-[440px] min-h-[400px] p-10 pt-12 relative flex flex-col">
                {view === 'MAIN' && renderMain()}
                {view === 'CREATE' && renderCreate()}
                {view === 'JOIN' && renderJoin()}
            </div>

            {/* Footer Text */}
            <div className="mt-12 flex items-center gap-3 text-gray-500 font-semibold text-lg">
                <span role="img" aria-label="target" className="text-xl">🎯</span>
                <p>Match numbers to play • Lowest score wins!</p>
            </div>
        </div>
    );
};

export default Home;
