import { randomUUID } from 'node:crypto';

const ALL_COLORS = ['red', 'blue', 'green', 'yellow'];
const ALL_VALUES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse'];

export const MAX_PLAYERS = 8;
export const DROP_SECONDS = 30;
export const DRAW_SECONDS = 15;
export const KNOCK_LIMIT = 5;
export const WRONG_KNOCK_PENALTY = 40;
export const RECONNECT_GRACE_SECONDS = 15;

function shuffle(cards) {
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}

export function buildDeck() {
    const deck = [];
    let id = 1000;
    ALL_COLORS.forEach(color => {
        ALL_VALUES.forEach(value => {
            deck.push({ id: id++, color, value });
            deck.push({ id: id++, color, value });
        });
    });
    for (let i = 0; i < 8; i++) {
        deck.push({ id: id++, color: 'wild', value: 'wild' });
    }
    return shuffle(deck);
}

export function cardScore(value) {
    if (value === 'skip' || value === 'reverse') return 10;
    if (value === 'wild') return 0;
    return parseInt(value, 10) || 0;
}

export function normalizeScoreLimit(value) {
    const limit = Math.round(Number(value));
    if (!Number.isFinite(limit) || limit <= 0) return 100;
    return Math.min(1000, Math.max(20, limit));
}

const handScore = hand => hand.reduce((sum, card) => sum + cardScore(card.value), 0);

export class GameSession {
    constructor(roomId, scoreLimit = 100) {
        this.roomId = roomId;
        this.scoreLimit = normalizeScoreLimit(scoreLimit);
        this.players = [];
        this.hostName = null;
        this.deck = [];
        this.discardPile = [];
        this.turnIndex = 0;
        this.phase = 'drop'; // 'drop' or 'draw'
        this.droppedCount = 0;
        this.timeLeft = DROP_SECONDS;
        this.status = 'waiting'; // 'waiting', 'playing', 'finished', 'game_over'
        this.startingPlayerIndex = -1;
        this.gameResults = null;
        this.gameId = randomUUID(); // changes with every rematch
        this.rounds = []; // one record per finished round of this game
    }

    // ── Players ──────────────────────────────────────────────────────────────

    // `token` is a secret the player's browser keeps for this seat. Names are
    // public, so a name alone must never be enough to take a seat over.
    // `playerId` only links finished games to a browser's history.
    addPlayer(id, name, token = null, playerId = null) {
        const existing = this.players.find(p => p.name.toLowerCase() === name.toLowerCase());
        if (existing) {
            if (existing.id !== id && existing.token !== token) {
                return { success: false, code: 'name_taken', message: 'That name is already taken in this room' };
            }
            const previousId = existing.id;
            existing.id = id;
            existing.isConnected = true;
            existing.graceLeft = 0;
            this.ensureHost();
            // Everyone had left: hand the turn to somebody who is actually here.
            if (this.status === 'playing' && !this.canTakeTurn(this.players[this.turnIndex])) this.nextTurn();
            return { success: true, message: 'Re-joined', previousId };
        }

        if (this.status !== 'waiting') return { success: false, code: 'started', message: 'This game has already started' };
        if (this.players.length >= MAX_PLAYERS) return { success: false, code: 'full', message: 'This room is full' };

        this.players.push({
            id,
            token,
            playerId,
            name,
            hand: [],
            score: 0,
            totalScore: 0,
            isTurn: false,
            isEliminated: false,
            isConnected: true,
            graceLeft: 0
        });
        this.ensureHost();
        return { success: true, message: 'Joined' };
    }

    // The connection dropped. Hold the seat, turn and host role for a moment,
    // because most drops are a refresh or a short network blip.
    disconnectPlayer(id) {
        const player = this.players.find(p => p.id === id);
        if (!player) return;
        player.isConnected = false;
        player.graceLeft = RECONNECT_GRACE_SECONDS;
    }

    // Counts down held seats once a second. Returns true if anyone ran out.
    tickGrace() {
        const expired = this.players.filter(p => p.graceLeft > 0 && --p.graceLeft === 0);
        expired.forEach(p => this.removePlayer(p.id));
        return expired.length > 0;
    }

    // The player is really gone: they left, or did not come back in time.
    removePlayer(id) {
        const player = this.players.find(p => p.id === id);
        if (!player) return;
        player.isConnected = false;
        player.graceLeft = 0;

        if (this.status === 'waiting') {
            this.players = this.players.filter(p => p !== player);
        } else if (this.status === 'playing' && player.isTurn) {
            // Leaving costs the same card as running out of time.
            if (this.phase === 'draw' || this.presentContenders().length > 0) this.giveCard(player);
            this.nextTurn();
        }
        this.ensureHost();
    }

    // The host is tracked by name so that seats (and turn order) never move.
    ensureHost() {
        const host = this.players.find(p => p.name === this.hostName);
        if (host && this.isPresent(host)) return;
        const next = this.players.find(p => p.isConnected);
        if (next) this.hostName = next.name;
    }

    isHost(id) {
        return this.players.some(p => p.id === id && p.name === this.hostName);
    }

    hasConnectedPlayers() {
        return this.players.some(p => p.isConnected);
    }

    isPresent(player) {
        return player.isConnected || player.graceLeft > 0;
    }

    canTakeTurn(player) {
        return this.isPresent(player) && !player.isEliminated;
    }

    presentContenders() {
        return this.players.filter(p => p.isConnected && !p.isEliminated);
    }

    // ── Rounds ───────────────────────────────────────────────────────────────

    startGame() {
        if (this.status !== 'waiting' || this.presentContenders().length < 2) return false;
        return this.deal();
    }

    resetRound() {
        if (this.status !== 'finished' || this.presentContenders().length < 2) return false;
        return this.deal();
    }

    // Same room, fresh scores. Anyone who has left loses their seat.
    playAgain() {
        if (this.status !== 'game_over') return false;
        if (this.players.filter(p => p.isConnected).length < 2) return false;
        this.players = this.players.filter(p => this.isPresent(p));
        this.players.forEach(p => {
            p.totalScore = 0;
            p.isEliminated = false;
        });
        this.startingPlayerIndex = -1;
        this.gameId = randomUUID();
        this.rounds = [];
        return this.deal();
    }

    deal() {
        this.deck = buildDeck();
        this.players.forEach(p => {
            p.hand = p.isEliminated ? [] : this.deck.splice(0, 7);
            p.score = handScore(p.hand);
            p.isTurn = false;
        });
        this.discardPile = [this.deck.pop()];
        this.gameResults = null;
        this.status = 'playing';

        do {
            this.startingPlayerIndex = (this.startingPlayerIndex + 1) % this.players.length;
        } while (!this.canTakeTurn(this.players[this.startingPlayerIndex]));
        this.beginTurn(this.startingPlayerIndex);
        return true;
    }

    beginTurn(index) {
        this.players.forEach((p, i) => { p.isTurn = i === index; });
        this.turnIndex = index;
        this.phase = 'drop';
        this.droppedCount = 0;
        this.timeLeft = DROP_SECONDS;
    }

    nextTurn() {
        const count = this.players.length;
        for (let step = 1; step <= count; step++) {
            const index = (this.turnIndex + step) % count;
            if (this.canTakeTurn(this.players[index])) return this.beginTurn(index);
        }
        this.beginTurn(this.turnIndex); // nobody is here; hold until someone returns
    }

    // ── Moves ────────────────────────────────────────────────────────────────

    playCards(playerId, cards) {
        const player = this.players.find(p => p.id === playerId);
        if (this.status !== 'playing' || !player?.isTurn || this.phase !== 'drop') return false;
        if (!Array.isArray(cards) || cards.length === 0) return false;

        // Only trust the ids; look the real cards up in the player's hand.
        const ids = new Set(cards.map(c => c?.id));
        const played = player.hand.filter(c => ids.has(c.id));
        if (played.length !== cards.length) return false;

        const value = cardScore(played[0].value);
        if (!played.every(c => cardScore(c.value) === value)) return false;

        const previousTop = this.discardPile[this.discardPile.length - 1];
        player.hand = player.hand.filter(c => !ids.has(c.id));
        player.score = handScore(player.hand);
        this.discardPile.push(...played);
        this.droppedCount = played.length;

        if (value !== cardScore(previousTop.value)) {
            this.phase = 'draw';
            this.timeLeft = DRAW_SECONDS;
            return { type: 'mustDraw' };
        }
        if (player.hand.length === 0) {
            this.endRound(player, 'empty');
            return { type: 'win' };
        }
        this.nextTurn();
        return { type: 'skipDraw' };
    }

    drawCard(playerId, fromDeck = true) {
        const player = this.players.find(p => p.id === playerId);
        if (this.status !== 'playing' || !player?.isTurn || this.phase !== 'draw') return false;

        let card;
        if (fromDeck) {
            card = this.giveCard(player);
        } else {
            // The card that was on top before this player's drop.
            const index = this.discardPile.length - this.droppedCount - 1;
            if (index < 0) return false;
            card = this.discardPile.splice(index, 1)[0];
            player.hand.push(card);
            player.score = handScore(player.hand);
        }
        this.nextTurn();
        return { card };
    }

    // Moves one card from the deck to the player, reshuffling the discard pile
    // when the deck runs out. Returns null if every card is already in a hand.
    giveCard(player) {
        if (this.deck.length === 0) {
            const keep = this.droppedCount + 1; // the last drop and the card under it
            const reusable = this.discardPile.splice(0, Math.max(0, this.discardPile.length - keep));
            this.deck = shuffle(reusable);
        }
        const card = this.deck.shift() ?? null;
        if (card) {
            player.hand.push(card);
            player.score = handScore(player.hand);
        }
        return card;
    }

    // Advances the clock. Returns details when a turn ran out, otherwise null.
    // Pauses while nobody who is still in the game is connected.
    tick() {
        if (this.status !== 'playing' || this.presentContenders().length === 0) return null;
        if (this.timeLeft > 0) this.timeLeft--;
        if (this.timeLeft > 0) return null;

        const player = this.players[this.turnIndex];
        const card = this.giveCard(player);
        this.nextTurn();
        return { player, card };
    }

    knock(playerId) {
        const knocker = this.players.find(p => p.id === playerId);
        if (this.status !== 'playing' || !knocker?.isTurn || this.phase !== 'drop') return false;
        if (knocker.score > KNOCK_LIMIT) return false;

        const challengers = this.players.filter(
            p => !p.isEliminated && p !== knocker && p.score <= knocker.score
        );
        this.endRound(knocker, challengers.length > 0 ? 'wrong_knock' : 'knock', challengers);
        return true;
    }

    // reason: 'knock' | 'wrong_knock' | 'empty'
    endRound(player, reason, challengers = []) {
        const isWrongKnock = reason === 'wrong_knock';
        const contenders = this.players.filter(p => !p.isEliminated);

        const roundScores = contenders.map(p => {
            let score = p.score;
            if (p === player) score = isWrongKnock ? WRONG_KNOCK_PENALTY : 0;
            else if (challengers.includes(p)) score = 0;
            return { player: p, score };
        });
        roundScores.forEach(({ player: p, score }) => {
            p.totalScore += score;
            if (p.totalScore >= this.scoreLimit) p.isEliminated = true;
        });
        this.players.forEach(p => { p.isTurn = false; });
        this.rounds.push({
            knocker: player.name,
            reason,
            scores: Object.fromEntries(roundScores.map(({ player: p, score }) => [p.name, score]))
        });

        // Somebody always scores 0 in a round, so at least one player survives.
        const survivors = contenders.filter(p => !p.isEliminated);
        const isGameOver = survivors.length === 1;

        this.status = isGameOver ? 'game_over' : 'finished';
        this.gameResults = {
            knocker: player.name,
            reason,
            isWrongKnock,
            winner: isGameOver ? survivors[0].name : null,
            roundScores: roundScores.map(({ player: p, score }) => ({
                name: p.name,
                score,
                hand: p.hand
            })),
            totalScores: this.players.map(p => ({
                name: p.name,
                total: p.totalScore,
                isEliminated: p.isEliminated
            }))
        };
    }

    // ── Views ────────────────────────────────────────────────────────────────

    // Sent to everyone in the room, so it must not reveal anyone's hand.
    getState() {
        return {
            roomId: this.roomId,
            scoreLimit: this.scoreLimit,
            players: this.players.map(p => ({
                id: p.id,
                name: p.name,
                totalScore: p.totalScore,
                isTurn: p.isTurn,
                isHost: p.name === this.hostName,
                cards: p.hand.length,
                isEliminated: p.isEliminated,
                isConnected: p.isConnected
            })),
            discardPile: this.discardPile.slice(-Math.max(10, this.droppedCount + 2)),
            phase: this.phase,
            droppedCount: this.droppedCount,
            deckCount: this.deck.length,
            status: this.status,
            timeLeft: this.timeLeft,
            gameResults: this.gameResults
        };
    }

    getPlayerHand(playerId) {
        return this.players.find(p => p.id === playerId)?.hand ?? [];
    }
}
