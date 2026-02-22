import { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, ArrowLeft, Layers, Zap, X, ListOrdered } from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';
import socket from '../socket';


// ───── Types ────────────────────────────────────────────────────────────────
type CardColor = 'red' | 'blue' | 'green' | 'yellow' | 'wild';
type CardValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'reverse' | 'wild';

interface GameCard {
    id: number;
    color: CardColor;
    value: CardValue;
}

interface Player {
    id: string;
    name: string;
    score: number;
    isTurn: boolean;
    cards: number;
    totalScore: number;
    isEliminated: boolean;
    isMe: boolean;
}

interface ColorConfig {
    bg: string;
    dark: string;
    glow: string;
}

// ───── Constants ───────────────────────────────────────────────────────────
const COLOR_MAP: Record<string, ColorConfig> = {
    red: { bg: '#ef4444', dark: '#991b1b', glow: 'rgba(239,68,68,0.5)' },
    blue: { bg: '#3b82f6', dark: '#1d4ed8', glow: 'rgba(59,130,246,0.5)' },
    green: { bg: '#22c55e', dark: '#15803d', glow: 'rgba(34,197,94,0.5)' },
    yellow: { bg: '#eab308', dark: '#a16207', glow: 'rgba(234,179,8,0.5)' },
    wild: {
        bg: 'linear-gradient(135deg,#ef4444,#3b82f6,#22c55e,#eab308)',
        dark: '#374151', glow: 'rgba(255,255,255,0.3)'
    },
};

const VALUE_ICONS: Record<string, string> = {
    skip: '⊘', reverse: '⇄', wild: '★',
};

const TURN_SECONDS = 30;

const cardScore = (v: CardValue): number => {
    if (v === 'skip' || v === 'reverse') return 10;
    if (v === 'wild') return 0;
    return parseInt(v, 10) || 0;
};

const opponentAngles = (count: number): number[] => {
    const start = 205, end = 335;
    const step = count > 1 ? (end - start) / (count - 1) : 0;
    return Array.from({ length: count }, (_, i) => start + i * step);
};

// ───── Card Component ───────────────────────────────────────────────────────
interface UnoCardProps {
    color: CardColor;
    value: CardValue;
    isFaceDown?: boolean;
    isSmall?: boolean;
    onClick?: () => void;
    disabled?: boolean;
    isSelected?: boolean;
    isNew?: boolean;
}

function UnoCard({ color, value, isFaceDown = false, isSmall = false, onClick, disabled, isSelected }: UnoCardProps) {
    const c = COLOR_MAP[color] ?? COLOR_MAP['red'];
    const displayVal = VALUE_ICONS[value] || value;
    const w = isSmall ? 32 : 72;
    const h = isSmall ? 48 : 108;

    if (isFaceDown) {
        return (
            <div style={{
                width: w, height: h,
                borderRadius: 6,
                background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
                border: '2px solid rgba(255,255,255,0.12)',
                boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: isSmall ? 8 : 14, fontWeight: 900, color: 'rgba(255,255,255,0.15)',
                letterSpacing: 1, fontStyle: 'italic',
                flexShrink: 0,
            }}>
                {!isSmall && 'UNO'}
            </div>
        );
    }

    return (
        <motion.div
            whileHover={!disabled && onClick ? { y: -8, scale: 1.04 } : {}}
            whileTap={!disabled && onClick ? { scale: 0.96 } : {}}
            onClick={!disabled ? onClick : undefined}
            style={{
                width: w, height: h, borderRadius: 10, position: 'relative',
                background: color === 'wild'
                    ? 'linear-gradient(135deg,#ef4444 0%,#3b82f6 40%,#22c55e 70%,#eab308 100%)'
                    : c.bg,
                border: isSelected ? '2.5px solid #fde047' : '2px solid rgba(255,255,255,0.25)',
                boxShadow: isSelected
                    ? `0 0 18px #fde04788, 0 4px 16px rgba(0,0,0,0.5)`
                    : `0 4px 14px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.2)`,
                cursor: onClick && !disabled ? 'pointer' : 'default',
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                userSelect: 'none', flexShrink: 0, overflow: 'hidden',
                opacity: disabled ? 0.45 : 1,
            }}
        >
            {/* Inner oval */}
            <div style={{
                width: '78%', height: '72%', borderRadius: '50%',
                background: 'rgba(255,255,255,0.18)',
                border: '2px solid rgba(255,255,255,0.25)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: value.length > 1 ? 16 : 26, fontWeight: 900, color: '#fff',
                textShadow: '0 2px 6px rgba(0,0,0,0.5)',
                letterSpacing: -0.5,
            }}>
                {displayVal}
            </div>
            {/* Corner labels */}
            <span style={{
                position: 'absolute', top: 4, left: 5,
                fontSize: 9, fontWeight: 900, color: 'rgba(255,255,255,0.85)',
            }}>{displayVal}</span>
            <span style={{
                position: 'absolute', bottom: 4, right: 5,
                fontSize: 9, fontWeight: 900, color: 'rgba(255,255,255,0.85)',
                transform: 'rotate(180deg)',
            }}>{displayVal}</span>
        </motion.div>
    );
}

// ───── Main Game ────────────────────────────────────────────────────────────
const Game = () => {
    const { roomId } = useParams();
    const navigate = useNavigate();
    const playerName = useMemo(() => localStorage.getItem('uno_player_name') || 'Guest', []);
    const socketRef = useRef<any>(null);

    const [deckCount, setDeckCount] = useState(0);
    const [hand, setHand] = useState<GameCard[]>([]);
    const [discardPile, setDiscardPile] = useState<GameCard[]>([]);
    const [players, setPlayers] = useState<Player[]>([]);
    const [gameStatus, setGameStatus] = useState<'waiting' | 'playing' | 'finished'>('waiting');
    const [timeLeft, setTimeLeft] = useState(TURN_SECONDS);
    const [gameResults, setGameResults] = useState<any>(null);
    const [scoreLimit, setScoreLimit] = useState(100);

    const [phase, setPhase] = useState('drop');
    const [message, setMessage] = useState('Connecting...');
    const [selectedCards, setSelectedCards] = useState<GameCard[]>([]);
    const [drawnCardId, setDrawnCardId] = useState<number | null>(null);
    const [droppedCount, setDroppedCount] = useState(0);
    const [showLeaderboard, setShowLeaderboard] = useState(false);

    useEffect(() => {
        if (!playerName) {
            navigate('/');
            return;
        }

        socketRef.current = socket;

        if (socket.connected) {
            socket.emit('joinRoom', { roomId, playerName });
            setMessage('Joined room');
        } else {
            socket.on('connect', () => {
                socket.emit('joinRoom', { roomId, playerName });
                setMessage('Connected and joined');
            });
        }

        socket.on('gameStateUpdate', (state: any) => {
            const updatedPlayers = state.players.map((p: any) => ({
                ...p,
                isMe: p.id === socket.id
            }));
            setPlayers(updatedPlayers);
            setDiscardPile(state.discardPile);
            setPhase(state.phase);
            setDroppedCount(state.droppedCount);
            setDeckCount(state.deckCount);
            setGameStatus(state.status);
            setTimeLeft(state.timeLeft);
            if (state.gameResults) {
                setGameResults(state.gameResults);
            }
            if (state.scoreLimit) setScoreLimit(state.scoreLimit);

            if (state.status === 'playing') {
                const me = updatedPlayers.find((p: any) => p.isMe);
                const isMyTurn = me?.isTurn && !me?.isEliminated;
                if (!isMyTurn) {
                    setMessage(`${state.players.find((p: any) => p.isTurn)?.name?.toUpperCase()}'S TURN`);
                } else {
                    setMessage(state.phase === 'drop' ? "SELECT CARDS TO DROP" : "DRAW A CARD");
                }
            }
        });

        socket.on('playerHand', (hand: GameCard[]) => {
            setHand(hand);
        });

        socket.on('gameMessage', (msg: string) => {
            setMessage(msg);
            setTimeout(() => {
                // Restore turn message if still playing
                setMessage(prev => prev === msg ? '' : prev);
            }, 3000);
        });

        socket.on('drawnCard', (card: GameCard) => {
            setDrawnCardId(card.id);
            setTimeout(() => setDrawnCardId(null), 1800);
        });

        return () => {
            socket.off('gameStateUpdate');
            socket.off('playerHand');
            socket.off('gameMessage');
            socket.off('drawnCard');
        };
    }, [roomId, playerName, navigate]);

    const handleStartGame = () => {
        socket.emit('startGame', { roomId });
    };


    // ── Derived ───────────────────────────────────────────────────────────────
    const peekCard = phase === 'draw' && (discardPile.length - droppedCount - 1) >= 0 && discardPile.length > 1
        ? discardPile[discardPile.length - droppedCount - 1]
        : null;

    const me = useMemo(() => players.find(p => p.isMe), [players]);
    const turnOwner = players.find(p => p.isTurn);
    const isEliminated = me?.isEliminated ?? false;
    const isMyTurn = (me?.isTurn ?? false) && !isEliminated;
    const opponents = players.filter(p => !p.isMe);
    const myScore = me?.score || 0;
    const angles = opponentAngles(opponents.length);


    // ── Drop Cards ────────────────────────────────────────────────────────────
    const handlePlayCards = () => {
        if (!isMyTurn || phase !== 'drop') return;
        if (selectedCards.length === 0) return;
        socketRef.current?.emit('playCards', { roomId, cards: selectedCards });
        setSelectedCards([]);
    };

    // ── Draw from Deck ────────────────────────────────────────────────────────
    const handleDrawFromDeck = () => {
        if (!isMyTurn || phase !== 'draw') return;
        socketRef.current?.emit('drawCard', { roomId, fromDeck: true });
    };

    // ── Draw Top Discard ──────────────────────────────────────────────────────
    const handleDrawTopDiscard = () => {
        if (!isMyTurn || phase !== 'draw') return;
        socketRef.current?.emit('drawCard', { roomId, fromDeck: false });
    };

    const handleKnock = () => {
        if (myScore > 5) return;
        socketRef.current?.emit('knock', { roomId });
    };

    const handleStartNextRound = () => {
        socketRef.current?.emit('startNextRound', { roomId });
    };

    // ── Card click selection (drop phase only) ────────────────────────────────
    const handleCardClick = (card: GameCard) => {
        if (!isMyTurn || phase !== 'drop') return;
        const alreadySelected = selectedCards.some(c => c.id === card.id);
        if (alreadySelected) { setSelectedCards(prev => prev.filter(c => c.id !== card.id)); return; }
        if (selectedCards.length === 0) { setSelectedCards([card]); return; }
        const prevScore = cardScore(selectedCards[0].value);
        if (cardScore(card.value) === prevScore) {
            setSelectedCards(prev => [...prev, card]);
        } else {
            setSelectedCards([card]);
        }
    };

    const [windowSize, setWindowSize] = useState({ width: window.innerWidth, height: window.innerHeight });

    useEffect(() => {
        const handleResize = () => setWindowSize({ width: window.innerWidth, height: window.innerHeight });
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const tableScale = useMemo(() => {
        const baseWidth = 750;
        const baseHeight = 450;
        const scaleW = windowSize.width / baseWidth;
        const scaleH = (windowSize.height * 0.5) / (baseHeight * 0.5); // Table takes about 50% of height
        return Math.min(scaleW, scaleH, 1) * 0.95;
    }, [windowSize]);

    const uiScale = useMemo(() => {
        return windowSize.width < 500 ? 0.8 : 1;
    }, [windowSize]);

    return (
        <div style={{
            minHeight: '100vh', width: '100vw', height: '100vh',
            background: 'radial-gradient(ellipse at 50% 0%, #0d1f16 0%, #080e0b 60%, #060809 100%)',
            color: '#fff', fontFamily: "'Outfit', sans-serif",
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
            position: 'relative',
        }}>
            {/* Subtle noise texture overlay */}
            <div style={{
                position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0,
                backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.03'/%3E%3C/svg%3E")`,
            }} />

            {/* ── Top Bar ─────────────────────────────────────────────────────── */}
            <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '14px 28px', zIndex: 10, flexShrink: 0,
                borderBottom: '1px solid rgba(255,255,255,0.06)',
            }}>
                <button
                    onClick={() => navigate('/')}
                    style={{
                        display: 'flex', alignItems: 'center', gap: 6,
                        color: 'rgba(255,255,255,0.4)', background: 'none', border: 'none',
                        cursor: 'pointer', fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
                        transition: 'color 0.2s',
                    }}
                    onMouseEnter={e => (e.currentTarget as any).style.color = '#fff'}
                    onMouseLeave={e => (e.currentTarget as any).style.color = 'rgba(255,255,255,0.4)'}
                >
                    <ArrowLeft size={16} /> {windowSize.width > 600 && 'Quit'}
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: windowSize.width < 500 ? 6 : 12 }}>
                    <button
                        onClick={() => setShowLeaderboard(true)}
                        style={{
                            display: 'flex', alignItems: 'center', gap: 8,
                            background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                            borderRadius: 99, padding: windowSize.width < 500 ? '5px 12px' : '5px 16px',
                            color: '#fff', fontSize: windowSize.width < 500 ? 10 : 11, fontWeight: 800, cursor: 'pointer',
                            textTransform: 'uppercase', letterSpacing: 1.5,
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={e => (e.currentTarget as any).style.background = 'rgba(255,255,255,0.1)'}
                        onMouseLeave={e => (e.currentTarget as any).style.background = 'rgba(255,255,255,0.05)'}
                    >
                        <ListOrdered size={windowSize.width < 500 ? 12 : 14} /> {windowSize.width > 500 && 'Leaderboard'}
                    </button>

                    <div style={{
                        display: 'flex', alignItems: 'center', gap: 6,
                        background: 'rgba(234,179,8,0.1)', border: '1px solid rgba(234,179,8,0.3)',
                        borderRadius: 99, padding: windowSize.width < 500 ? '5px 10px' : '5px 14px',
                        color: '#fde047', fontSize: windowSize.width < 500 ? 10 : 12, fontWeight: 800, letterSpacing: 1.5,
                        textTransform: 'uppercase',
                    }}>
                        <Trophy size={14} /> {windowSize.width > 500 && 'Limit:'} {scoreLimit}
                    </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                    {windowSize.width > 600 && <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 2 }}>Room</div>}
                    <div style={{ fontSize: windowSize.width < 500 ? 11 : 13, fontWeight: 900, color: 'rgba(255,255,255,0.55)' }}>#{roomId}</div>
                </div>
            </div>

            {/* ── Active Player & Status ────────────────────────────────────── */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 0', zIndex: 10, flexShrink: 0 }}>
                {gameStatus === 'playing' && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        style={{
                            background: isMyTurn ? 'rgba(34,197,94,0.1)' : 'rgba(255,255,255,0.03)',
                            padding: '6px 20px', borderRadius: 99, border: '1px solid',
                            borderColor: isMyTurn ? '#22c55e' : 'rgba(255,255,255,0.1)',
                            display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8
                        }}
                    >
                        <div style={{
                            width: 8, height: 8, borderRadius: '50%',
                            background: isMyTurn ? '#22c55e' : '#fff',
                            boxShadow: isMyTurn ? '0 0 10px #22c55e' : 'none'
                        }} />
                        <span style={{ fontSize: 14, fontWeight: 900, color: isMyTurn ? '#fff' : 'rgba(255,255,255,0.6)' }}>
                            {isMyTurn ? "IT'S YOUR TURN!" : `${turnOwner?.name?.toUpperCase() || 'PLAYER'}'S TURN`}
                        </span>
                    </motion.div>
                )}

                {isEliminated && gameStatus === 'playing' && (
                    <div style={{
                        background: 'rgba(239,68,68,0.1)', border: '1px solid #ef4444',
                        padding: '4px 16px', borderRadius: 99, color: '#ef4444',
                        fontSize: 10, fontWeight: 900, letterSpacing: 1.5, textTransform: 'uppercase',
                        marginBottom: 10
                    }}>
                        Spectator Mode (Eliminated)
                    </div>
                )}

                <AnimatePresence mode="wait">
                    <motion.div
                        key={message}
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 6 }}
                        transition={{ duration: 0.18 }}
                        style={{
                            display: 'flex', alignItems: 'center', gap: 8,
                            fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.4)',
                            textTransform: 'uppercase', letterSpacing: 1.5
                        }}
                    >
                        <span style={{
                            width: 7, height: 7, borderRadius: '50%',
                            background: phase === 'draw' ? '#f97316' : '#22c55e',
                            boxShadow: `0 0 8px ${phase === 'draw' ? '#f97316' : '#22c55e'}`,
                            animation: 'pulse 1.5s infinite',
                            display: 'inline-block',
                        }} />
                        {message}
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* ── Table Area ──────────────────────────────────────────────────── */}
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
                <div style={{
                    position: 'relative',
                    width: 720,
                    height: 390,
                    transform: `scale(${tableScale})`,
                    transformOrigin: 'center center'
                }}>

                    {/* Table surface */}
                    <div style={{
                        position: 'absolute', inset: 0, borderRadius: '50%',
                        background: 'radial-gradient(ellipse at 45% 40%, #1a4d30 0%, #0f2e1c 55%, #081910 100%)',
                        border: '3px solid #1e4d2d',
                        boxShadow: '0 0 100px rgba(0,200,80,0.07), inset 0 0 80px rgba(0,0,0,0.5)',
                    }} />
                    <div style={{
                        position: 'absolute', inset: 10, borderRadius: '50%',
                        border: '1px solid rgba(34,197,94,0.15)', pointerEvents: 'none',
                    }} />

                    {/* ── Center: Deck + Discard + Peek ───────────────────────────── */}
                    <div style={{
                        position: 'absolute', inset: 0, display: 'flex',
                        alignItems: 'center', justifyContent: 'center', gap: 28,
                    }}>

                        {/* Draw pile */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                            <motion.div
                                whileHover={{ y: -5, scale: 1.06 }}
                                whileTap={{ scale: 0.94 }}
                                onClick={handleDrawFromDeck}
                                style={{
                                    position: 'relative', cursor: phase === 'draw' ? 'pointer' : 'default',
                                    opacity: phase === 'draw' ? 1 : 0.5,
                                }}
                            >
                                <div style={{
                                    width: 72, height: 108, background: 'linear-gradient(160deg,#1e293b,#0f172a)',
                                    border: '2px solid rgba(255,255,255,0.15)', borderRadius: 12,
                                    boxShadow: `0 8px 32px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08)`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: 16, fontWeight: 900, fontStyle: 'italic',
                                    color: 'rgba(255,255,255,0.18)', letterSpacing: 1,
                                    overflow: 'hidden', position: 'relative',
                                }}>
                                    <div style={{
                                        position: 'absolute', inset: 0, opacity: 0.06,
                                        backgroundImage: 'repeating-linear-gradient(45deg,white 0,white 1px,transparent 0,transparent 50%)',
                                        backgroundSize: '8px 8px',
                                    }} />
                                    <span style={{ position: 'relative', zIndex: 1 }}>UNO</span>
                                </div>
                                {/* Stack depth */}
                                <div style={{ position: 'absolute', top: 3, left: 3, width: 72, height: 108, background: '#1a2435', borderRadius: 12, border: '1px solid rgba(255,255,255,0.08)', zIndex: -1 }} />
                                <div style={{ position: 'absolute', top: 6, left: 6, width: 72, height: 108, background: '#161e2e', borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)', zIndex: -2 }} />
                                {phase === 'draw' && (
                                    <motion.div
                                        animate={{ scale: [1, 1.2, 1], opacity: [1, 0.7, 1] }}
                                        transition={{ repeat: Infinity, duration: 1.2 }}
                                        style={{
                                            position: 'absolute', top: -8, right: -8, width: 22, height: 22,
                                            background: '#22c55e', borderRadius: '50%',
                                            border: '2px solid #0f2419', display: 'flex', alignItems: 'center',
                                            justifyContent: 'center', fontSize: 13, fontWeight: 900, color: '#fff',
                                            zIndex: 5, boxShadow: '0 0 12px #22c55e88',
                                        }}>+</motion.div>
                                )}
                            </motion.div>
                            <div style={{
                                display: 'flex', alignItems: 'center', gap: 4,
                                color: 'rgba(255,255,255,0.3)', fontSize: 10, fontWeight: 700,
                                textTransform: 'uppercase', letterSpacing: 1.5,
                            }}>
                                <Layers size={10} /> {deckCount} left
                            </div>
                            <div style={{
                                fontSize: 9, color: 'rgba(255,255,255,0.25)', fontWeight: 700,
                                textTransform: 'uppercase', letterSpacing: 1,
                            }}>Draw Deck</div>
                        </div>

                        {/* Discard pile */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                            <div style={{ position: 'relative', width: 72, height: 108 }}>
                                <AnimatePresence mode="popLayout">
                                    {discardPile.slice(-4).map((card, idx, arr) => {
                                        const isTop = idx === arr.length - 1;
                                        const rot = isTop ? 0 : (idx % 2 === 0 ? 7 : -8);
                                        return (
                                            <motion.div
                                                key={card.id}
                                                layout
                                                initial={{ scale: 0.5, opacity: 0, rotate: -40, x: -100, y: -50 }}
                                                animate={{ scale: 1, opacity: 1, rotate: rot, x: 0, y: 0 }}
                                                transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                                                style={{ position: 'absolute', inset: 0 }}
                                            >
                                                <UnoCard color={card.color} value={card.value} />
                                            </motion.div>
                                        );
                                    })}
                                </AnimatePresence>
                            </div>
                            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>Discard</div>
                        </div>

                        {/* Peek / Pick-up card */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                            <div style={{ position: 'relative' }}>
                                <motion.div
                                    whileHover={phase === 'draw' && !!peekCard ? { y: -6, scale: 1.06 } : {}}
                                    whileTap={phase === 'draw' && !!peekCard ? { scale: 0.94 } : {}}
                                    onClick={phase === 'draw' && !!peekCard ? handleDrawTopDiscard : undefined}
                                    style={{
                                        cursor: phase === 'draw' && !!peekCard ? 'pointer' : 'default',
                                        opacity: phase !== 'draw' || !peekCard ? 0.4 : 1,
                                    }}
                                >
                                    {peekCard
                                        ? <UnoCard color={peekCard.color} value={peekCard.value} />
                                        : <div style={{
                                            width: 72, height: 108, borderRadius: 12,
                                            border: '2px dashed rgba(255,255,255,0.1)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            color: 'rgba(255,255,255,0.15)', fontSize: 22,
                                        }}>?</div>
                                    }
                                </motion.div>
                                {phase === 'draw' && !!peekCard && (
                                    <motion.div
                                        animate={{ scale: [1, 1.15, 1], opacity: [1, 0.6, 1] }}
                                        transition={{ repeat: Infinity, duration: 1.4 }}
                                        style={{
                                            position: 'absolute', top: -8, right: -8, width: 22, height: 22,
                                            background: '#f97316', borderRadius: '50%',
                                            border: '2px solid #0f2419',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            fontSize: 10, fontWeight: 900, color: '#fff',
                                            zIndex: 5, boxShadow: '0 0 12px #f9731688',
                                        }}>↑</motion.div>
                                )}
                            </div>
                            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>Top Card</div>

                        </div>
                    </div>

                    {/* ── Opponents ───────────────────────────────────────────────── */}
                    {opponents.map((player, i) => {
                        const angleDeg = angles[i];
                        const angleRad = (angleDeg * Math.PI) / 180;
                        const rx = 395, ry = 225, cx = 360, cy = 195;
                        const x = cx + rx * Math.cos(angleRad);
                        const y = cy + ry * Math.sin(angleRad);
                        return (
                            <div key={player.id} style={{
                                position: 'absolute', left: x, top: y,
                                transform: 'translate(-50%,-50%)',
                                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                            }}>
                                <div style={{ display: 'flex', marginLeft: player.cards > 1 ? (Math.min(player.cards, 5) - 1) * 6 : 0 }}>
                                    {Array.from({ length: Math.min(player.cards, 5) }).map((_, ci) => (
                                        <div key={ci} style={{ transform: `rotate(${(ci - 2) * 6}deg)`, marginLeft: ci > 0 ? -12 : 0 }}>
                                            <UnoCard color="blue" value="0" isFaceDown isSmall />
                                        </div>
                                    ))}
                                </div>
                                <div style={{
                                    padding: '2px 8px', borderRadius: 99, fontSize: 9, fontWeight: 800,
                                    textTransform: 'uppercase', letterSpacing: 1,
                                    background: player.isTurn ? 'rgba(34,197,94,0.15)' : 'rgba(0,0,0,0.4)',
                                    border: `1px solid ${player.isTurn ? '#22c55e' : 'rgba(255,255,255,0.08)'}`,
                                    color: player.isTurn ? '#4ade80' : 'rgba(255,255,255,0.4)',
                                    whiteSpace: 'nowrap',
                                }}>
                                    {player.name}{player.isTurn ? ' ▶' : ''}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* ── My Hand Area ────────────────────────────────────────────────── */}
            <div style={{
                flexShrink: 0,
                paddingBottom: windowSize.width < 500 ? 8 : 16,
                zIndex: 10,
                transform: `scale(${uiScale})`,
                transformOrigin: 'bottom center'
            }}>

                {/* Action bar */}
                <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    gap: windowSize.width < 500 ? 12 : 28,
                    padding: '0 28px', marginBottom: 10,
                    flexWrap: 'wrap'
                }}>
                    {/* Score */}
                    <div style={{
                        background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: 14, padding: windowSize.width < 500 ? '6px 12px' : '8px 18px',
                        display: 'flex', alignItems: 'center', gap: 8,
                    }}>
                        <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5 }}>Score</span>
                        <span style={{ fontSize: windowSize.width < 500 ? 18 : 24, fontWeight: 900 }}>{myScore}</span>
                    </div>

                    {/* Timer ring */}
                    <div style={{ position: 'relative', width: windowSize.width < 500 ? 44 : 56, height: windowSize.width < 500 ? 44 : 56, flexShrink: 0 }}>
                        <svg width={windowSize.width < 500 ? 44 : 56} height={windowSize.width < 500 ? 44 : 56} style={{ transform: 'rotate(-90deg)' }}>
                            <circle cx={windowSize.width < 500 ? 22 : 28} cy={windowSize.width < 500 ? 22 : 28} r={windowSize.width < 500 ? 18 : 22} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
                            <circle
                                cx={windowSize.width < 500 ? 22 : 28} cy={windowSize.width < 500 ? 22 : 28} r={windowSize.width < 500 ? 18 : 22} fill="none"
                                stroke={timeLeft <= 10 ? '#ef4444' : timeLeft <= 15 ? '#f97316' : '#22c55e'}
                                strokeWidth="4"
                                strokeDasharray={windowSize.width < 500 ? `${2 * Math.PI * 18}` : `${2 * Math.PI * 22}`}
                                strokeDashoffset={windowSize.width < 500 ? `${2 * Math.PI * 18 * (1 - timeLeft / (phase === 'draw' ? 15 : 30))}` : `${2 * Math.PI * 22 * (1 - timeLeft / (phase === 'draw' ? 15 : 30))}`}
                                strokeLinecap="round"
                                style={{ transition: 'stroke-dashoffset 0.9s linear, stroke 0.3s' }}
                            />
                        </svg>
                        <div style={{
                            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: windowSize.width < 500 ? 12 : 14, fontWeight: 900,
                            color: timeLeft <= 10 ? '#ef4444' : timeLeft <= 15 ? '#f97316' : '#fff',
                        }}>{timeLeft}</div>
                    </div>

                    {/* Action buttons */}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        {isEliminated && (
                            <ActionBtn label="Quit" color="#ef4444" onClick={() => navigate('/')} />
                        )}

                        {gameStatus === 'waiting' && players.length > 0 && players[0].isMe && (
                            <ActionBtn label="Start Game" color="#22c55e" glow onClick={handleStartGame} />
                        )}

                        {gameStatus === 'playing' && !isEliminated && isMyTurn && phase === 'drop' && selectedCards.length > 0 && (
                            <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220 }}>
                                <ActionBtn label={`Drop ${selectedCards.length}`} color="#22c55e" glow onClick={handlePlayCards} />
                            </motion.div>
                        )}
                        {gameStatus === 'playing' && !isEliminated && isMyTurn && phase === 'draw' && (
                            <div style={{ display: 'flex', gap: 6 }}>
                                <ActionBtn label="Deck" color="#f97316" onClick={handleDrawFromDeck} />
                                {peekCard && <ActionBtn label="Top" color="#f97316" onClick={handleDrawTopDiscard} />}
                            </div>
                        )}
                        {/* Knock */}
                        {isMyTurn && phase === 'drop' && droppedCount === 0 && (
                            <button
                                disabled={myScore > 5 || gameStatus !== 'playing'}
                                onClick={handleKnock}
                                style={{
                                    padding: windowSize.width < 500 ? '6px 14px' : '8px 20px', borderRadius: 99, fontWeight: 900, fontSize: windowSize.width < 500 ? 10 : 12,
                                    fontFamily: 'inherit', cursor: (myScore <= 5 && gameStatus === 'playing') ? 'pointer' : 'not-allowed',
                                    border: 'none',
                                    background: (myScore <= 5 && gameStatus === 'playing')
                                        ? 'linear-gradient(135deg,#ec4899,#f43f5e)'
                                        : 'rgba(75,85,99,0.5)',
                                    color: (myScore <= 5 && gameStatus === 'playing') ? '#fff' : 'rgba(255,255,255,0.3)',
                                    boxShadow: (myScore <= 5 && gameStatus === 'playing') ? '0 0 20px rgba(236,72,153,0.4)' : 'none',
                                    textTransform: 'uppercase', letterSpacing: 1.5,
                                    transition: 'all 0.2s',
                                }}
                            >
                                <Zap size={12} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                                Knock
                            </button>
                        )}
                    </div>
                </div>

                {/* Cards */}
                <div style={{ display: 'flex', justifyContent: 'center', overflowX: 'auto', padding: '0 16px' }}>
                    <div style={{ display: 'flex', paddingLeft: 48, paddingRight: 48, paddingBottom: 8, paddingTop: 16 }}>
                        <AnimatePresence>
                            {hand.map((card, idx) => {
                                const isSelected = selectedCards.some(c => c.id === card.id);
                                const isNew = drawnCardId === card.id;
                                return (
                                    <motion.div
                                        key={card.id}
                                        initial={isNew ? { y: 60, scale: 0.5, opacity: 0 } : { y: 80, opacity: 0, scale: 0.5 }}
                                        animate={{ y: isSelected ? -22 : 0, scale: isSelected ? 1.08 : 1, opacity: 1 }}
                                        exit={{ y: -60, opacity: 0, scale: 0.5, transition: { duration: 0.3 } }}
                                        transition={{ delay: isNew ? 0 : idx * 0.03, type: 'spring', stiffness: 130 }}
                                        style={{ marginLeft: idx > 0 ? -28 : 0, zIndex: isSelected ? 50 + idx : idx, position: 'relative' }}
                                    >
                                        <UnoCard
                                            color={card.color}
                                            value={card.value}
                                            isSelected={isSelected}
                                            isNew={isNew}
                                            onClick={() => handleCardClick(card)}
                                            disabled={!isMyTurn || (phase !== 'drop' && !isNew)}
                                        />
                                        {isNew && (
                                            <motion.div
                                                initial={{ opacity: 1, y: 0 }}
                                                animate={{ opacity: 0, y: -12 }}
                                                transition={{ delay: 1.2, duration: 0.5 }}
                                                style={{
                                                    position: 'absolute', top: -20, left: '50%',
                                                    transform: 'translateX(-50%)',
                                                    fontSize: 9, fontWeight: 900, color: '#4ade80',
                                                    textTransform: 'uppercase', whiteSpace: 'nowrap',
                                                    background: 'rgba(0,0,0,0.6)', padding: '2px 6px', borderRadius: 99,
                                                }}
                                            >NEW</motion.div>
                                        )}
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                    </div>
                </div>
            </div>

            <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;700;800;900&display=swap');
        @keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:0.5 } }
      `}</style>

            {/* ── Leaderboard Modal Overlay ────────────────────────────────────── */}
            <AnimatePresence>
                {showLeaderboard && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        style={{
                            position: 'absolute', inset: 0, zIndex: 1100,
                            background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(12px)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20
                        }}
                    >
                        <motion.div
                            initial={{ scale: 0.9, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.9, y: 20 }}
                            style={{
                                width: '100%', maxWidth: 480, background: '#111', border: '3px solid #333',
                                borderRadius: 32, padding: 32, position: 'relative',
                                boxShadow: '0 20px 60px rgba(0,0,0,0.6)'
                            }}
                        >
                            <button
                                onClick={() => setShowLeaderboard(false)}
                                style={{
                                    position: 'absolute', top: 20, right: 20, background: 'rgba(255,255,255,0.05)',
                                    border: 'none', borderRadius: '50%', padding: 8, color: '#fff', cursor: 'pointer'
                                }}
                            >
                                <X size={20} />
                            </button>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
                                <div style={{ background: 'rgba(234,179,8,0.2)', padding: 10, borderRadius: 16 }}>
                                    <Trophy size={24} className="text-uno-yellow" />
                                </div>
                                <div>
                                    <h2 style={{ fontSize: 24, fontWeight: 900, color: '#fff' }}>Leaderboard</h2>
                                    <p style={{ fontSize: 11, fontWeight: 700, opacity: 0.4, textTransform: 'uppercase', letterSpacing: 1.5 }}>Session Rankings</p>
                                </div>
                            </div>

                            <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 24, border: '1px solid rgba(255,255,255,0.05)', overflow: 'hidden' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead>
                                        <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                                            <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 10, fontWeight: 900, opacity: 0.4, textTransform: 'uppercase' }}>Pos</th>
                                            <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 10, fontWeight: 900, opacity: 0.4, textTransform: 'uppercase' }}>Player</th>
                                            <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: 10, fontWeight: 900, opacity: 0.4, textTransform: 'uppercase' }}>Round</th>
                                            <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: 10, fontWeight: 900, opacity: 0.4, textTransform: 'uppercase' }}>Total</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {[...players].sort((a, b) => (a.totalScore || a.score) - (b.totalScore || b.score)).map((p, i) => (
                                            <tr key={p.id} style={{ borderBottom: i === players.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.03)', background: p.isMe ? 'rgba(255,255,255,0.03)' : 'transparent' }}>
                                                <td style={{ padding: '14px 16px', fontSize: 14, fontWeight: 900, color: i === 0 ? '#fde047' : 'rgba(255,255,255,0.4)' }}>#{i + 1}</td>
                                                <td style={{ padding: '14px 16px' }}>
                                                    <div style={{ fontWeight: 800, fontSize: 14, color: p.isEliminated ? '#ef4444' : '#fff', textDecoration: p.isEliminated ? 'line-through' : 'none' }}>
                                                        {p.name} {p.isMe && <span style={{ fontSize: 10, opacity: 0.5 }}>(You)</span>}
                                                    </div>
                                                    {p.isEliminated && <div style={{ fontSize: 8, fontWeight: 900, color: '#ef4444', textTransform: 'uppercase' }}>Eliminated</div>}
                                                </td>
                                                <td style={{ padding: '14px 16px', textAlign: 'right', fontSize: 14, fontWeight: 700, color: 'rgba(255,255,255,0.6)' }}>+{p.score}</td>
                                                <td style={{ padding: '14px 16px', textAlign: 'right', fontSize: 16, fontWeight: 900, color: '#fde047' }}>{p.totalScore}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <button
                                onClick={() => setShowLeaderboard(false)}
                                style={{
                                    width: '100%', marginTop: 24, padding: '16px 0', borderRadius: 99,
                                    background: '#333', color: '#fff', fontWeight: 900, border: 'none',
                                    cursor: 'pointer', textTransform: 'uppercase', letterSpacing: 2
                                }}
                            >Return to Game</button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Game Results Overlay ────────────────────────────────────────── */}
            <AnimatePresence>
                {gameStatus === 'finished' && gameResults && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        style={{
                            position: 'absolute', inset: 0, zIndex: 1000,
                            background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20
                        }}
                    >
                        <motion.div
                            initial={{ scale: 0.9, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            style={{
                                width: '100%', maxWidth: 420, background: '#111', border: '3px solid #333',
                                borderRadius: 32, padding: 40, textAlign: 'center', boxShadow: '0 20px 50px rgba(0,0,0,0.5)'
                            }}
                        >
                            <div style={{ color: gameResults.isWrongKnock ? '#ef4444' : '#fde047', fontSize: 14, fontWeight: 900, textTransform: 'uppercase', letterSpacing: 4, marginBottom: 10 }}>
                                {gameResults.isWrongKnock ? 'Wrong Knock!' : 'Round Over!'}
                            </div>
                            <h2 style={{ fontSize: 32, fontWeight: 900, marginBottom: 30, color: '#fff' }}>
                                {gameResults.isWrongKnock ? `${gameResults.knocker} penalized` : `${gameResults.knocker} won`}
                            </h2>

                            <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 24, padding: 20, marginBottom: 30 }}>
                                <div style={{ fontSize: 10, fontWeight: 900, opacity: 0.4, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 15, textAlign: 'left' }}>Leaderboard (Limit: {scoreLimit})</div>
                                {gameResults.totalScores.sort((a: any, b: any) => a.total - b.total).map((s: any, i: number) => {
                                    const roundScoreObj = gameResults.roundScores.find((rs: any) => rs.name === s.name);
                                    const roundScore = roundScoreObj ? roundScoreObj.score : 0;
                                    return (
                                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: i === gameResults.totalScores.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.05)' }}>
                                            <div style={{ textAlign: 'left' }}>
                                                <div style={{ fontWeight: 800, fontSize: 14, color: s.isEliminated ? '#ef4444' : '#fff', textDecoration: s.isEliminated ? 'line-through' : 'none' }}>{s.name} {s.isEliminated ? '(ELIMINATED)' : ''}</div>
                                                <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.5 }}>+{roundScore} this round</div>
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{ fontWeight: 900, color: '#fde047', fontSize: 18 }}>{s.total}</div>
                                                {s.isEliminated && <div style={{ fontSize: 9, fontWeight: 900, color: '#ef4444' }}>ELIMINATED</div>}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div style={{ display: 'flex', gap: 12 }}>
                                <button
                                    onClick={() => navigate('/')}
                                    style={{
                                        flex: 1, padding: '16px 0', borderRadius: 99, background: 'rgba(255,255,255,0.05)',
                                        color: '#fff', fontWeight: 900, border: '2px solid #333', cursor: 'pointer',
                                        textTransform: 'uppercase', letterSpacing: 2
                                    }}
                                >Quit Game</button>

                                {players[0]?.isMe && !players.every(p => p.isEliminated) && (
                                    <button
                                        onClick={handleStartNextRound}
                                        style={{
                                            flex: 2, padding: '16px 0', borderRadius: 99, background: '#22c55e',
                                            color: '#fff', fontWeight: 900, border: 'none', cursor: 'pointer',
                                            textTransform: 'uppercase', letterSpacing: 2,
                                            boxShadow: '0 0 20px rgba(34,197,94,0.3)'
                                        }}
                                    >Next Round</button>
                                )}
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

interface ActionBtnProps {
    label: string;
    color: string;
    glow?: boolean;
    onClick: () => void;
}

function ActionBtn({ label, color, glow, onClick }: ActionBtnProps) {
    return (
        <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            onClick={onClick}
            style={{
                padding: '8px 20px', borderRadius: 99, fontWeight: 900, fontSize: 12,
                fontFamily: 'inherit', cursor: 'pointer', border: 'none',
                background: color, color: '#fff',
                boxShadow: glow ? `0 0 24px ${color}99` : '0 4px 14px rgba(0,0,0,0.3)',
                textTransform: 'uppercase', letterSpacing: 1.2,
            }}
        >{label}</motion.button>
    );
}

export default Game;