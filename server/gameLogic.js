const ALL_COLORS = ['red', 'blue', 'green', 'yellow'];
const ALL_VALUES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse'];

export const MAX_PLAYERS = 8;
export const DROP_SECONDS = 30;
export const DRAW_SECONDS = 15;
export const KNOCK_LIMIT = 5;
export const WRONG_KNOCK_PENALTY = 40;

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
    }

    // ── Players ──────────────────────────────────────────────────────────────

    // `token` identifies a browser tab, so a player can reclaim their seat even
    // before the server has noticed that their old connection died.
    addPlayer(id, name, token = null) {
        const existing = this.players.find(p => p.name.toLowerCase() === name.toLowerCase());
        if (existing) {
            const sameTab = existing.id === id || (token !== null && existing.token === token);
            if (existing.isConnected && !sameTab) {
                return { success: false, message: 'That name is already taken in this room' };
            }
            const previousId = existing.id;
            existing.id = id;
            existing.token = token;
            existing.isConnected = true;
            this.ensureHost();
            // Everyone had left: hand the turn to somebody who is actually here.
            if (this.status === 'playing' && !this.players[this.turnIndex].isConnected) this.nextTurn();
            return { success: true, message: 'Re-joined', previousId };
        }

        if (this.status !== 'waiting') return { success: false, message: 'This game has already started' };
        if (this.players.length >= MAX_PLAYERS) return { success: false, message: 'This room is full' };

        this.players.push({
            id,
            token,
            name,
            hand: [],
            score: 0,
            totalScore: 0,
            isTurn: false,
            isEliminated: false,
            isConnected: true
        });
        this.ensureHost();
        return { success: true, message: 'Joined' };
    }

    removePlayer(id) {
        const player = this.players.find(p => p.id === id);
        if (!player) return;
        player.isConnected = false;

        if (this.status === 'waiting') {
            this.players = this.players.filter(p => p !== player);
        } else if (this.status === 'playing' && player.isTurn) {
            // Leaving after dropping must not dodge the draw.
            if (this.phase === 'draw') this.giveCard(player);
            this.nextTurn();
        }
        this.ensureHost();
    }

    // The host is tracked by name so that seats (and turn order) never move.
    ensureHost() {
        const host = this.players.find(p => p.name === this.hostName);
        if (host && host.isConnected) return;
        const next = this.players.find(p => p.isConnected);
        if (next) this.hostName = next.name;
    }

    isHost(id) {
        return this.players.some(p => p.id === id && p.name === this.hostName);
    }

    hasConnectedPlayers() {
        return this.players.some(p => p.isConnected);
    }

    canTakeTurn(player) {
        return player.isConnected && !player.isEliminated;
    }

    // ── Rounds ───────────────────────────────────────────────────────────────

    startGame() {
        if (this.status !== 'waiting' || this.players.length < 2) return false;
        return this.deal();
    }

    resetRound() {
        if (this.status !== 'finished') return false;
        return this.deal();
    }

    // Same room, fresh scores. Anyone who has left loses their seat.
    playAgain() {
        if (this.status !== 'game_over') return false;
        const present = this.players.filter(p => p.isConnected);
        if (present.length < 2) return false;
        this.players = present;
        this.players.forEach(p => {
            p.totalScore = 0;
            p.isEliminated = false;
        });
        this.startingPlayerIndex = -1;
        return this.deal();
    }

    deal() {
        if (!this.players.some(p => this.canTakeTurn(p))) return false;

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
    tick() {
        if (this.status !== 'playing' || !this.hasConnectedPlayers()) return null;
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

        // One player left, or everyone crossed the limit together: lowest total wins.
        const survivors = contenders.filter(p => !p.isEliminated);
        const isGameOver = survivors.length <= 1;
        const pool = survivors.length > 0 ? survivors : contenders;
        const leader = pool.reduce((best, p) => (p.totalScore < best.totalScore ? p : best));

        this.status = isGameOver ? 'game_over' : 'finished';
        this.gameResults = {
            knocker: player.name,
            reason,
            isWrongKnock,
            winner: isGameOver ? leader.name : null,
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
