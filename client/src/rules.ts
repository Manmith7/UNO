import type { CardValue, GameCard } from './types';

// Keep in step with server/gameLogic.js, which has the final say on every move.
export const MAX_PLAYERS = 8;
export const DROP_SECONDS = 30;
export const DRAW_SECONDS = 15;
export const KNOCK_LIMIT = 5;

export const cardScore = (value: CardValue): number => {
    if (value === 'skip' || value === 'reverse') return 10;
    if (value === 'wild') return 0;
    return parseInt(value, 10);
};

export const handScore = (hand: GameCard[]): number =>
    hand.reduce((sum, card) => sum + cardScore(card.value), 0);

export const sortHand = (hand: GameCard[]): GameCard[] =>
    [...hand].sort((a, b) =>
        cardScore(a.value) - cardScore(b.value)
        || a.value.localeCompare(b.value)
        || a.color.localeCompare(b.color));
