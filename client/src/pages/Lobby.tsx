import { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Copy, Users, Play, Trophy } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import socket from '../socket';

interface Player {
    id: string;
    name: string;
    score: number;
    isTurn: boolean;
    cards: number;
    isMe: boolean;
}

const Lobby = () => {
    const { roomId } = useParams();
    const [searchParams] = useSearchParams();
    const limit = parseInt(searchParams.get('limit') || '100');
    const navigate = useNavigate();
    const [players, setPlayers] = useState<Player[]>([]);
    const [scoreLimit, setScoreLimit] = useState(limit);
    const playerName = localStorage.getItem('uno_player_name');

    useEffect(() => {
        if (!playerName) {
            navigate('/');
            return;
        }

        if (socket.connected) {
            socket.emit('joinRoom', { roomId, playerName, scoreLimit: limit });
        } else {
            socket.on('connect', () => {
                socket.emit('joinRoom', { roomId, playerName, scoreLimit: limit });
            });
        }

        socket.on('gameStateUpdate', (state: any) => {
            const updatedPlayers = state.players.map((p: any) => ({
                ...p,
                isMe: p.id === socket.id
            }));
            setPlayers(updatedPlayers);
            if (state.scoreLimit) setScoreLimit(state.scoreLimit);
            if (state.status === 'playing') {
                navigate(`/game/${roomId}`);
            }
        });

        return () => {
            socket.off('gameStateUpdate');
        };
    }, [roomId, playerName, navigate, limit]);

    const handleStartGame = () => {
        socket.emit('startGame', { roomId });
    };

    const copyRoomId = () => {
        if (roomId) {
            navigator.clipboard.writeText(roomId);
            alert('Room ID copied!');
        }
    };

    return (
        <div className="min-h-screen w-full bg-[#fdfcf9] font-['Outfit'] flex flex-col items-center justify-center p-6 relative overflow-hidden">
            {/* Background Accents */}
            <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-uno-red/5 rounded-full blur-[120px]" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-uno-yellow/10 rounded-full blur-[120px]" />

            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full max-w-5xl z-10"
            >
                {/* Header Section */}
                <div className="text-center mb-12">
                    <motion.h1
                        initial={{ scale: 0.9 }}
                        animate={{ scale: 1 }}
                        className="text-6xl font-black text-gray-900 tracking-tighter mb-4"
                    >
                        Game <span className="text-uno-red">Lobby</span>
                    </motion.h1>
                    <p className="text-gray-400 font-medium text-lg">Waiting for players to join the arena...</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Left Column: Room Info */}
                    <div className="lg:col-span-5 space-y-6">
                        <section className="bg-white border-[3px] border-black rounded-[40px] p-10 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)]">
                            <div className="flex items-center justify-between mb-8">
                                <div>
                                    <h2 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-1">Room ID</h2>
                                    <p className="text-4xl font-black text-black tracking-tight">{roomId}</p>
                                </div>
                                <button
                                    onClick={copyRoomId}
                                    className="p-4 bg-gray-50 border-2 border-black rounded-2xl hover:bg-black hover:text-white transition-all active:scale-95 group"
                                    title="Copy Room ID"
                                >
                                    <Copy size={24} className="group-hover:rotate-12 transition-transform" />
                                </button>
                            </div>

                            <div className="bg-[#fef9c3]/50 border-2 border-dashed border-[#eab308]/30 rounded-[30px] p-6 mb-8">
                                <div className="flex items-center gap-3 mb-2">
                                    <div className="w-8 h-8 bg-uno-yellow rounded-full flex items-center justify-center border-2 border-black">
                                        <Trophy size={16} className="text-black" />
                                    </div>
                                    <p className="font-bold text-gray-700">Elimination Limit: <span className="text-black font-black">{scoreLimit} pts</span></p>
                                </div>
                                <p className="text-gray-400 text-sm leading-relaxed ml-11">Players who cross this point threshold will be eliminated from the game.</p>
                            </div>

                            <div className="flex gap-4">
                                <button
                                    onClick={() => navigate('/')}
                                    className="flex-1 py-5 border-[3px] border-black rounded-3xl font-black text-lg hover:bg-gray-50 transition-all active:scale-95"
                                >
                                    LEAVE
                                </button>
                                {players[0]?.isMe && (
                                    <button
                                        onClick={handleStartGame}
                                        disabled={players.length < 2}
                                        className={`flex-[2] py-5 bg-uno-green border-[3px] border-black rounded-3xl font-black text-lg text-white shadow-[0_4px_0_0_#0f7642] hover:shadow-none hover:translate-y-[2px] transition-all flex items-center justify-center gap-3 active:scale-95 ${players.length < 2 ? 'opacity-50 grayscale cursor-not-allowed' : ''}`}
                                    >
                                        <Play fill="white" size={20} />
                                        START GAME
                                    </button>
                                )}
                            </div>
                        </section>

                        <div className="px-6 flex items-center gap-4 text-gray-400">
                            <div className="flex -space-x-3 overflow-hidden">
                                {players.slice(0, 3).map((p, i) => (
                                    <div key={i} className="inline-block h-8 w-8 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-[10px] font-black text-gray-400 uppercase">
                                        {p.name[0]}
                                    </div>
                                ))}
                                {players.length > 3 && (
                                    <div className="inline-block h-8 w-8 rounded-full border-2 border-white bg-black flex items-center justify-center text-[10px] font-black text-white">
                                        +{players.length - 3}
                                    </div>
                                )}
                            </div>
                            <p className="text-sm font-bold">{players.length} players connected</p>
                        </div>
                    </div>

                    {/* Right Column: Player List */}
                    <div className="lg:col-span-7">
                        <section className="bg-white border-[3px] border-black rounded-[40px] p-8 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] min-h-[500px]">
                            <div className="flex items-center justify-between mb-8 px-4">
                                <h2 className="text-2xl font-black flex items-center gap-3">
                                    <Users size={28} />
                                    Players
                                </h2>
                                <span className="px-4 py-1 bg-black text-white rounded-full text-xs font-black uppercase tracking-widest">{players.length}/8</span>
                            </div>

                            <div className="space-y-4">
                                <AnimatePresence mode="popLayout">
                                    {players.map((p, i) => (
                                        <motion.div
                                            key={p.id}
                                            layout
                                            initial={{ opacity: 0, x: 20 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            exit={{ opacity: 0, scale: 0.95 }}
                                            transition={{ delay: i * 0.05 }}
                                            className={`p-6 border-[3px] rounded-[28px] flex items-center justify-between transition-all ${p.isMe ? 'bg-uno-red/5 border-uno-red' : 'bg-gray-50/50 border-black'
                                                }`}
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl border-2 border-black ${p.isMe ? 'bg-uno-red text-white' : 'bg-white text-black'
                                                    }`}>
                                                    {p.name[0].toUpperCase()}
                                                </div>
                                                <div>
                                                    <p className="text-xl font-black text-black">{p.name} {p.isMe && <span className="text-gray-400 font-bold text-sm ml-1">(You)</span>}</p>
                                                    <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">{p.id.slice(0, 8)}</p>
                                                </div>
                                            </div>
                                            {i === 0 && (
                                                <div className="px-4 py-2 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-widest">
                                                    Host
                                                </div>
                                            )}
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                                {players.length < 2 && (
                                    <div className="py-12 flex flex-col items-center justify-center text-gray-300 border-2 border-dashed border-gray-200 rounded-[30px]">
                                        <p className="font-bold text-lg text-gray-400">Waiting for more players...</p>
                                        <p className="text-sm">At least 2 players needed to start</p>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

export default Lobby;
