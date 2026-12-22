import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { GameSession } from './gameLogic.js';
import { createHistory, hashPlayerKey, toGameRecord } from './history.js';

const EMPTY_ROOM_TTL_MS = 10 * 60 * 1000;
const MAX_ROOMS = 5000;
const RATE_WINDOW_MS = 5000;
const RATE_MAX_EVENTS = 40;

// Comma-separated list of allowed site addresses; everything is allowed if unset.
const allowedOrigins = process.env.CLIENT_ORIGIN?.split(',').map(o => o.trim()).filter(Boolean);
const corsOptions = { origin: allowedOrigins?.length ? allowedOrigins : '*', methods: ['GET', 'POST'] };

const app = express();
app.disable('x-powered-by');
app.set('query parser', false); // no route reads the query string
app.use(cors(corsOptions));

app.get('/health', (req, res) => {
    res.send('Server is up');
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: corsOptions,
    // Notice dead connections within about 10 seconds; a turn is only 30.
    pingInterval: 5000,
    pingTimeout: 5000,
    maxHttpBufferSize: 10_000
});

const sessions = new Map();
const history = createHistory();
console.log(`Win history is ${history.enabled ? 'on' : 'off (MONGODB_URI is not set)'}`);

const sendState = session => io.to(session.roomId).emit('gameStateUpdate', session.getState());

// Hands go out with every change, so no client can be left holding stale cards.
const syncRoom = session => {
    session.players.forEach(p => {
        if (p.isConnected) io.to(p.id).emit('playerHand', p.hand);
    });
    sendState(session);
};

// Sent only when it changes; the regular state goes out every second.
const sendHistory = session => io.to(session.roomId).emit('roundHistory', session.rounds);

const finishRound = session => {
    sendHistory(session);
    // Saved in the background: a slow database must never hold up the game.
    if (session.status === 'game_over') history.save(toGameRecord(session));
};

const announce = (session, message) => io.to(session.roomId).emit('gameMessage', message);

io.on('connection', (socket) => {
    const currentSession = () => sessions.get(socket.data.roomId);

    let windowStart = 0;
    let eventCount = 0;
    const isFlooding = () => {
        const now = Date.now();
        if (now - windowStart > RATE_WINDOW_MS) {
            windowStart = now;
            eventCount = 0;
        }
        return ++eventCount > RATE_MAX_EVENTS;
    };

    // A malformed message or a bug in one room must not take the server down.
    const on = (event, handler) => {
        socket.on(event, (payload) => {
            if (event !== 'disconnect' && isFlooding()) return;
            try {
                handler(payload && typeof payload === 'object' ? payload : {});
            } catch (error) {
                console.error(`Error handling ${event}:`, error);
            }
        });
    };

    const leaveRoom = () => {
        const session = currentSession();
        const roomId = socket.data.roomId;
        socket.data.roomId = null;
        if (!session) return;
        socket.leave(roomId);
        session.removePlayer(socket.id);
        syncRoom(session);
    };

    on('joinRoom', ({ roomId, playerName, scoreLimit, token, playerKey }) => {
        const id = String(roomId ?? '').trim().toUpperCase().slice(0, 12);
        const name = String(playerName ?? '').trim().slice(0, 16);
        if (!id || !name) return socket.emit('joinError', 'A name and room code are needed');

        if (socket.data.roomId && socket.data.roomId !== id) leaveRoom();

        // Only the "create" flow sends a score limit, so a mistyped code is
        // reported instead of quietly opening a new empty room.
        let session = sessions.get(id);
        if (!session) {
            if (scoreLimit === undefined || scoreLimit === null) {
                return socket.emit('joinError', 'Room not found. Check the code and try again.', 'not_found');
            }
            if (sessions.size >= MAX_ROOMS) {
                return socket.emit('joinError', 'The server is full right now. Try again later.');
            }
            session = new GameSession(id, scoreLimit);
            sessions.set(id, session);
        }

        const result = session.addPlayer(socket.id, name, typeof token === 'string' ? token : null, hashPlayerKey(playerKey));
        if (!result.success) return socket.emit('joinError', result.message, result.code);

        if (result.previousId && result.previousId !== socket.id) {
            io.to(result.previousId).emit('joinError', 'This game was opened in another tab', 'replaced');
            io.in(result.previousId).socketsLeave(id);
        }
        socket.join(id);
        socket.data.roomId = id;
        socket.emit('roundHistory', session.rounds);
        syncRoom(session);
    });

    socket.on('getHistory', async (payload, reply) => {
        if (typeof reply !== 'function' || isFlooding()) return;
        const playerId = hashPlayerKey(payload?.playerKey);
        if (!history.enabled) return reply({ status: 'off' });
        if (!playerId) return reply({ status: 'error' });
        try {
            reply({ status: 'ok', ...await history.forPlayer(playerId) });
        } catch (error) {
            console.error('Loading history failed:', error.message);
            reply({ status: 'error' });
        }
    });

    on('leaveRoom', leaveRoom);
    socket.on('disconnect', () => {
        const session = currentSession();
        if (!session) return;
        session.disconnectPlayer(socket.id);
        sendState(session);
    });

    on('startGame', () => {
        const session = currentSession();
        if (session?.isHost(socket.id) && session.startGame()) syncRoom(session);
    });

    on('startNextRound', () => {
        const session = currentSession();
        if (session?.isHost(socket.id) && session.resetRound()) syncRoom(session);
    });

    on('playAgain', () => {
        const session = currentSession();
        if (!session?.isHost(socket.id)) return;
        if (!session.playAgain()) return;
        sendHistory(session);
        syncRoom(session);
    });

    on('playCards', ({ cards }) => {
        const session = currentSession();
        const result = session?.playCards(socket.id, cards);
        if (!result) return;
        if (result.type === 'win') finishRound(session);
        syncRoom(session);
        if (result.type === 'skipDraw') {
            const player = session.players.find(p => p.id === socket.id);
            announce(session, `${player.name} matched, no draw needed`);
        }
    });

    on('drawCard', ({ fromDeck }) => {
        const session = currentSession();
        const result = session?.drawCard(socket.id, fromDeck !== false);
        if (!result) return;
        if (result.card) socket.emit('drawnCard', result.card);
        syncRoom(session);
    });

    on('knock', () => {
        const session = currentSession();
        if (!session?.knock(socket.id)) return;
        finishRound(session);
        syncRoom(session);
    });
});

// ───── Global Timer Loop ───────────────────────────────────────────────────
setInterval(() => {
    sessions.forEach((session, roomId) => {
        if (session.tickGrace()) syncRoom(session);
        if (!session.hasConnectedPlayers()) {
            session.emptySince ??= Date.now();
            if (Date.now() - session.emptySince > EMPTY_ROOM_TTL_MS) sessions.delete(roomId);
            return;
        }
        session.emptySince = null;
        if (session.status !== 'playing') return;

        const timeout = session.tick();
        if (!timeout) return sendState(session);
        if (timeout.card) io.to(timeout.player.id).emit('drawnCard', timeout.card);
        syncRoom(session);
        announce(session, `${timeout.player.name} ran out of time and drew a card`);
    });
}, 1000);

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => {
        io.close();
        history.close().catch(() => {}).finally(() => process.exit(0));
        setTimeout(() => process.exit(0), 8000).unref();
    });
}
