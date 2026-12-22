import { createHash } from 'node:crypto';
import { MongoClient } from 'mongodb';

const RECENT_GAMES = 20;
const SAVE_ATTEMPTS = 4;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// There are no accounts: each browser holds a random secret. Only its hash is
// stored, so reading the database does not let anyone open a player's history.
export function hashPlayerKey(key) {
    if (typeof key !== 'string' || key.length < 16 || key.length > 100) return null;
    return createHash('sha256').update(key).digest('hex');
}

// Copies what is worth keeping out of a finished game. This has to happen
// straight away, because a rematch reuses the same session.
export function toGameRecord(session) {
    return {
        _id: session.gameId,
        roomId: session.roomId,
        finishedAt: new Date(),
        scoreLimit: session.scoreLimit,
        winner: session.gameResults.winner,
        players: session.players.map(p => ({
            name: p.name,
            playerId: p.playerId,
            total: p.totalScore,
            won: p.name === session.gameResults.winner
        })),
        rounds: session.rounds.map(({ knocker, reason, scores }) => ({
            knocker,
            reason,
            scores: Object.entries(scores).map(([name, score]) => ({ name, score }))
        }))
    };
}

// Without a database address the game still works, just with no history.
export function createHistory(uri = process.env.MONGODB_URI, { retryMs = 2000 } = {}) {
    if (!uri) return { enabled: false, save: async () => false, forPlayer: async () => null, close: async () => {} };

    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5, ignoreUndefined: true });
    const games = client.db(process.env.MONGODB_DB || 'uno').collection('games');
    const pending = new Set();
    let indexed = null;

    const ensureIndex = () => {
        indexed ??= games.createIndex({ 'players.playerId': 1, finishedAt: -1 }).catch(error => {
            indexed = null; // try again next time
            throw error;
        });
        return indexed;
    };

    const write = async (record) => {
        for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt++) {
            try {
                await ensureIndex();
                // Keyed by game, so a retry can never store it twice.
                await games.replaceOne({ _id: record._id }, record, { upsert: true });
                return true;
            } catch (error) {
                console.error(`Saving game ${record._id} failed (attempt ${attempt}):`, error.message);
                if (attempt < SAVE_ATTEMPTS) await wait(retryMs * attempt);
            }
        }
        return false;
    };

    return {
        enabled: true,

        save(record) {
            const job = write(record).finally(() => pending.delete(job));
            pending.add(job);
            return job;
        },

        async forPlayer(playerId) {
            const mine = { 'players.playerId': playerId };
            const [recent, played, won] = await Promise.all([
                games.find(mine).sort({ finishedAt: -1 }).limit(RECENT_GAMES).toArray(),
                games.countDocuments(mine),
                games.countDocuments({ players: { $elemMatch: { playerId, won: true } } })
            ]);
            return {
                played,
                won,
                games: recent.map(({ _id, players, ...game }) => ({
                    ...game,
                    id: _id,
                    // Other players' ids stay on the server.
                    players: players.map(p => ({ name: p.name, total: p.total, won: p.won, isMe: p.playerId === playerId }))
                }))
            };
        },

        async close() {
            await Promise.race([Promise.allSettled(pending), wait(4000)]);
            await client.close();
        }
    };
}
