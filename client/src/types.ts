export type CardColor = 'red' | 'blue' | 'green' | 'yellow' | 'wild';
export type CardValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'reverse' | 'wild';

export interface GameCard {
    id: number;
    color: CardColor;
    value: CardValue;
}

export interface Player {
    id: string;
    name: string;
    totalScore: number;
    isTurn: boolean;
    isHost: boolean;
    cards: number;
    isEliminated: boolean;
    isConnected: boolean;
}

export interface GameResults {
    knocker: string;
    reason: 'knock' | 'wrong_knock' | 'empty';
    winner: string | null;
    roundScores: { name: string; score: number; hand: GameCard[] }[];
    totalScores: { name: string; total: number; isEliminated: boolean }[];
}

export interface RoundRecord {
    knocker: string;
    reason: GameResults['reason'];
    scores: Record<string, number>; // by player name; players already out are missing
}

export type HistoryReply =
    | { status: 'off' | 'error' }
    | { status: 'ok'; played: number; won: number; games: PastGame[] };

export interface PastGame {
    id: string;
    finishedAt: string;
    scoreLimit: number;
    winner: string;
    players: { name: string; total: number; won: boolean; isMe: boolean }[];
    rounds: { scores: { name: string; score: number }[] }[];
}

export interface GameState {
    roomId: string;
    scoreLimit: number;
    players: Player[];
    discardPile: GameCard[];
    phase: 'drop' | 'draw';
    droppedCount: number;
    deckCount: number;
    status: 'waiting' | 'playing' | 'finished' | 'game_over';
    timeLeft: number;
    gameResults: GameResults | null;
}
