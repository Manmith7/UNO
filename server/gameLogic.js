const ALL_COLORS = ['red', 'blue', 'green', 'yellow'];
const ALL_VALUES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse'];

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
    return deck.sort(() => Math.random() - 0.5);
}

export function cardScore(value) {
    if (value === 'skip' || value === 'reverse') return 10;
    if (value === 'wild') return 0;
    return parseInt(value, 10) || 0;
}

export function validateMove(card, topCard) {
    // If top card is wild, any color matches? 
    // Wait, existing Game.tsx logic says: 
    // const allSame = selectedCards.every(c => cardScore(c.value) === baseScore);
    // It seems the game is multiple cards of SAME VALUE drop.
    // And it doesn't strictly check color match with top card for dropping, 
    // but it does have a skip-draw check if value matches.

    // Actually, looking at handlePlayCards in Game.tsx:
    // "All dropped cards must share the same score value!"
    // It doesn't seem to check color/value against topCard for *dropping*.
    // But it check matches for *skipping* the draw.
    return true;
}

export class GameSession {
    constructor(roomId, scoreLimit = 100) {
        this.roomId = roomId;
        this.scoreLimit = scoreLimit;
        this.players = [];
        this.deck = buildDeck();
        this.discardPile = [];
        this.turnIndex = 0;
        this.phase = 'drop'; // 'drop' or 'draw'
        this.droppedValue = 0;
        this.droppedCount = 0;
        this.timeLeft = 30;
        this.status = 'waiting'; // 'waiting', 'playing', 'finished'
        this.startingPlayerIndex = 0;
        this.totalScores = new Map(); // id -> totalScore
        this.eliminatedIds = new Set();
    }

    addPlayer(id, name) {
        // Find if player with this name already exists (re-join)
        const existing = this.players.find(p => p.name === name);
        if (existing) {
            existing.id = id;
            existing.isConnected = true;
            return { success: true, message: 'Re-joined' };
        }

        if (this.players.length >= 8) return { success: false, message: 'Room is full' };
        if (this.status !== 'waiting') return { success: false, message: 'Game already in progress' };

        const newPlayer = {
            id,
            name,
            hand: [],
            score: 0,
            isTurn: false,
            isEliminated: false,
            isConnected: true
        };
        this.players.push(newPlayer);
        this.totalScores.set(id, 0);
        return { success: true, message: 'Joined' };
    }

    removePlayer(id) {
        const player = this.players.find(p => p.id === id);
        if (player) {
            player.isConnected = false;
        }

        if (this.status === 'waiting') {
            this.players = this.players.filter(p => p.id !== id);
        } else {
            // If host (index 0) is disconnected, find first connected and swap to front
            if (this.players.length > 0 && !this.players[0].isConnected) {
                const firstConnectedIdx = this.players.findIndex(p => p.isConnected);
                if (firstConnectedIdx !== -1 && firstConnectedIdx !== 0) {
                    const disconnectedHost = this.players[0];
                    const newHost = this.players[firstConnectedIdx];
                    this.players[0] = newHost;
                    this.players[firstConnectedIdx] = disconnectedHost;
                    if (this.turnIndex === 0) this.turnIndex = firstConnectedIdx;
                    else if (this.turnIndex === firstConnectedIdx) this.turnIndex = 0;
                }
            }
        }

        if (player && player.isTurn && this.status === 'playing') {
            this.nextTurn();
        }
    }

    startGame() {
        const activePlayers = this.players.filter(p => !p.isEliminated);
        if (activePlayers.length < 2) return false;

        this.deck = buildDeck();
        this.players.forEach(p => {
            if (!p.isEliminated) {
                p.hand = this.deck.splice(0, 7);
                p.score = p.hand.reduce((a, c) => a + cardScore(c.value), 0);
            } else {
                p.hand = [];
                p.score = 0;
            }
            p.isTurn = false;
        });

        this.discardPile = [this.deck.pop()];
        this.status = 'playing';

        // Find first connected, non-eliminated player for turn
        this.turnIndex = this.players.findIndex(p => p.isConnected && !p.isEliminated);
        if (this.turnIndex !== -1) {
            this.players[this.turnIndex].isTurn = true;
        }

        this.phase = 'drop';
        this.droppedCount = 0;
        this.timeLeft = 30;
        return true;
    }

    resetRound() {
        if (this.status !== 'finished') return false;

        const activePlayers = this.players.filter(p => !p.isEliminated);
        if (activePlayers.length < 2) {
            this.status = 'game_over';
            return false;
        }

        this.deck = buildDeck();
        this.players.forEach(p => {
            if (!p.isEliminated) {
                p.hand = this.deck.splice(0, 7);
                p.score = p.hand.reduce((a, c) => a + cardScore(c.value), 0);
            } else {
                p.hand = [];
                p.score = 0;
            }
            p.isTurn = false;
        });

        this.discardPile = [this.deck.pop()];
        this.status = 'playing';

        this.startingPlayerIndex++;
        this.turnIndex = this.startingPlayerIndex % this.players.length;

        let attempts = 0;
        while ((this.players[this.turnIndex].isEliminated || !this.players[this.turnIndex].isConnected) && attempts < this.players.length) {
            this.turnIndex = (this.turnIndex + 1) % this.players.length;
            attempts++;
        }

        if (this.turnIndex !== -1) {
            this.players[this.turnIndex].isTurn = true;
        }

        this.phase = 'drop';
        this.droppedCount = 0;
        this.timeLeft = 30;
        return true;
    }

    playCards(playerId, cards) {
        const player = this.players.find(p => p.id === playerId);
        if (!player || !player.isTurn || this.phase !== 'drop') return false;

        // Validate all same value
        const baseScore = cardScore(cards[0].value);
        if (!cards.every(c => cardScore(c.value) === baseScore)) return false;

        // Remove from hand
        const cardIds = new Set(cards.map(c => c.id));
        player.hand = player.hand.filter(c => !cardIds.has(c.id));

        // Add to discard
        const prevTop = this.discardPile[this.discardPile.length - 1];
        this.discardPile.push(...cards);

        this.droppedValue = baseScore;
        this.droppedCount = cards.length;

        // Update score
        player.score = player.hand.reduce((a, c) => a + cardScore(c.value), 0);

        // Skip draw check
        const topScore = cardScore(prevTop.value);
        if (this.droppedValue === topScore) {
            if (player.hand.length === 0) {
                this.endRound(player.id, false);
                return { type: 'win' };
            }
            this.nextTurn();
            return { type: 'skipDraw' };
        } else {
            this.phase = 'draw';
            this.timeLeft = 15;
            return { type: 'mustDraw' };
        }
    }

    drawCard(playerId, fromDeck = true) {
        const player = this.players.find(p => p.id === playerId);
        if (!player || !player.isTurn || this.phase !== 'draw') return false;

        let drawnCard;
        if (fromDeck) {
            if (this.deck.length === 0) return false;
            drawnCard = this.deck.shift();
        } else {
            // Draw from discard (peekCard logic)
            const idx = this.discardPile.length - this.droppedCount - 1;
            if (idx < 0) return false;
            drawnCard = this.discardPile.splice(idx, 1)[0];
        }

        player.hand.push(drawnCard);
        player.score = player.hand.reduce((a, c) => a + cardScore(c.value), 0);
        this.nextTurn();
        return drawnCard;
    }

    nextTurn(skip = false) {
        this.players[this.turnIndex].isTurn = false;

        let attempts = 0;
        do {
            this.turnIndex = (this.turnIndex + 1) % this.players.length;
            attempts++;
        } while ((this.players[this.turnIndex].isEliminated || !this.players[this.turnIndex].isConnected) && attempts < this.players.length);

        if (skip) {
            this.players[this.turnIndex].isTurn = false;
            attempts = 0;
            do {
                this.turnIndex = (this.turnIndex + 1) % this.players.length;
                attempts++;
            } while ((this.players[this.turnIndex].isEliminated || !this.players[this.turnIndex].isConnected) && attempts < this.players.length);
        }

        this.players[this.turnIndex].isTurn = true;
        this.phase = 'drop';
        this.droppedCount = 0;
        this.droppedValue = 0;
        this.timeLeft = 30;
    }

    tick() {
        if (this.status !== 'playing') return false;
        if (this.timeLeft > 0) {
            this.timeLeft--;
            return true;
        } else {
            // Handle timeout
            const currentPlayer = this.players[this.turnIndex];
            if (currentPlayer && currentPlayer.hand.length > 0) {
                if (this.phase === 'drop') {
                    // Auto draw one card and move turn
                    const drawn = this.deck.shift() || buildDeck().pop();
                    currentPlayer.hand.push(drawn);
                    currentPlayer.score = currentPlayer.hand.reduce((a, c) => a + cardScore(c.value), 0);
                    this.nextTurn();
                } else if (this.phase === 'draw') {
                    // Already dropped cards, must draw. Auto draw and move turn.
                    const drawn = this.deck.shift() || buildDeck().pop();
                    currentPlayer.hand.push(drawn);
                    currentPlayer.score = currentPlayer.hand.reduce((a, c) => a + cardScore(c.value), 0);
                    this.nextTurn();
                }
            }
            return true;
        }
    }

    endRound(winnerId, isWrongKnock, challengers = []) {
        const roundScores = {};
        this.players.forEach(p => {
            if (isWrongKnock) {
                if (p.id === winnerId) {
                    roundScores[p.id] = 40;
                } else if (challengers.some(c => c.id === p.id)) {
                    roundScores[p.id] = 0;
                } else {
                    roundScores[p.id] = p.score;
                }
            } else {
                if (p.id === winnerId) {
                    roundScores[p.id] = 0;
                } else {
                    roundScores[p.id] = p.score;
                }
            }
        });

        this.players.forEach(p => {
            const currentTotal = this.totalScores.get(p.id) || 0;
            const newTotal = currentTotal + roundScores[p.id];
            this.totalScores.set(p.id, newTotal);
            if (newTotal >= this.scoreLimit) {
                p.isEliminated = true;
            }
        });

        this.status = 'finished';
        const winner = this.players.find(p => p.id === winnerId);
        this.gameResults = {
            knocker: winner ? winner.name : 'Unknown',
            isWrongKnock,
            roundScores: this.players.map(p => ({ name: p.name, score: roundScores[p.id] })),
            totalScores: this.players.map(p => ({
                name: p.name,
                total: this.totalScores.get(p.id),
                isEliminated: p.isEliminated
            })),
            winner: this.players.reduce((min, p) => (this.totalScores.get(p.id) < this.totalScores.get(min.id) ? p : min), this.players[0])
        };
    }

    knock(playerId) {
        const knocker = this.players[this.turnIndex];
        if (!knocker || knocker.id !== playerId) return false; // Must be knocker's turn
        if (this.phase !== 'drop' || this.droppedCount > 0) return false; // Must be START of turn
        if (knocker.score > 5 || this.status !== 'playing') return false; // Must have <= 5 points

        // Check for Wrong Knock
        // If any other player has score <= knocker's score
        const challengers = this.players.filter(p => !p.isEliminated && p.id !== playerId && p.score <= knocker.score);
        const isWrongKnock = challengers.length > 0;

        this.endRound(playerId, isWrongKnock, challengers);
        return true;
    }

    getState() {
        return {
            roomId: this.roomId,
            scoreLimit: this.scoreLimit,
            players: this.players.map(p => ({
                id: p.id,
                name: p.name,
                score: p.score,
                totalScore: this.totalScores.get(p.id) || 0,
                isTurn: p.isTurn,
                cards: p.hand.length,
                isEliminated: p.isEliminated,
                isConnected: p.isConnected
            })),
            discardPile: this.discardPile.slice(-10),
            phase: this.phase,
            droppedCount: this.droppedCount,
            deckCount: this.deck.length,
            status: this.status,
            timeLeft: this.timeLeft,
            gameResults: this.gameResults || null
        };
    }

    getPlayerHand(playerId) {
        const player = this.players.find(p => p.id === playerId);
        return player ? player.hand : [];
    }
}
