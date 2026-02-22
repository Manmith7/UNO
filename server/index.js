import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { GameSession } from './gameLogic.js';

const app = express();
app.use(cors());
app.use((req, res, next) => {
    console.log(`${req.method} ${req.url}`);
    next();
});

app.get('/health', (req, res) => {
    res.send('Server is up');
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST'],
        credentials: true
    },
    allowEIO3: true
});

const sessions = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('joinRoom', ({ roomId, playerName, scoreLimit }) => {
        if (!roomId || !playerName) return;

        if (!sessions.has(roomId)) {
            sessions.set(roomId, new GameSession(roomId, scoreLimit));
        }

        const session = sessions.get(roomId);
        const joinResult = session.addPlayer(socket.id, playerName);

        if (joinResult.success) {
            socket.join(roomId);
            socket.data.roomId = roomId; // Store roomId on socket for disconnect cleanup
            console.log(`Player ${playerName} (${socket.id}) ${joinResult.message} room ${roomId}`);

            const state = session.getState();
            io.to(roomId).emit('gameStateUpdate', state);
            socket.emit('playerHand', session.getPlayerHand(socket.id));
        } else {
            console.log(`Join failed for ${socket.id} in room ${roomId}: ${joinResult.message}`);
            socket.emit('gameMessage', joinResult.message);
        }
    });

    socket.on('startGame', ({ roomId }) => {
        console.log(`Request to start game in room ${roomId}`);
        const session = sessions.get(roomId);
        if (session) {
            session.startGame();
            console.log(`Game started in ${roomId}. Deck: ${session.deck.length} cards. Players: ${session.players.length}`);
            io.to(roomId).emit('gameStateUpdate', session.getState());

            // Send hands to each player privately
            session.players.forEach(p => {
                const hand = session.getPlayerHand(p.id);
                console.log(`  -> Sending ${hand.length} cards to ${p.name} (${p.id})`);
                io.to(p.id).emit('playerHand', hand);
            });
        } else {
            console.log(`Start failed: Room ${roomId} not found`);
        }
    });

    socket.on('playCards', ({ roomId, cards }) => {
        const session = sessions.get(roomId);
        if (session) {
            const result = session.playCards(socket.id, cards);
            if (result) {
                io.to(roomId).emit('gameStateUpdate', session.getState());
                socket.emit('playerHand', session.getPlayerHand(socket.id));

                if (result.type === 'skipDraw') {
                    io.to(roomId).emit('gameMessage', 'Draw skipped! Next turn.');
                }
            }
        }
    });

    socket.on('drawCard', ({ roomId, fromDeck }) => {
        const session = sessions.get(roomId);
        if (session) {
            const drawnCard = session.drawCard(socket.id, fromDeck);
            if (drawnCard) {
                io.to(roomId).emit('gameStateUpdate', session.getState());
                socket.emit('playerHand', session.getPlayerHand(socket.id));
                socket.emit('drawnCard', drawnCard);
            }
        }
    });

    socket.on('knock', ({ roomId }) => {
        const session = sessions.get(roomId);
        if (session) {
            const success = session.knock(socket.id);
            if (success) {
                io.to(roomId).emit('gameStateUpdate', session.getState());
                const msg = session.gameResults.isWrongKnock
                    ? `Wrong Knock! ${session.gameResults.knocker} penalized.`
                    : `Right Knock! ${session.gameResults.knocker} won the round.`;
                io.to(roomId).emit('gameMessage', msg);
            }
        }
    });

    socket.on('startNextRound', ({ roomId }) => {
        const session = sessions.get(roomId);
        if (session) {
            const success = session.resetRound();
            if (success) {
                io.to(roomId).emit('gameStateUpdate', session.getState());
                // Send hands
                session.players.forEach(p => {
                    io.to(p.id).emit('playerHand', session.getPlayerHand(p.id));
                });
            } else if (session.status === 'game_over') {
                io.to(roomId).emit('gameStateUpdate', session.getState());
                io.to(roomId).emit('gameMessage', 'Game Over! Final winner declared.');
            }
        }
    });

    socket.on('disconnect', () => {
        const roomId = socket.data.roomId;
        if (roomId && sessions.has(roomId)) {
            const session = sessions.get(roomId);
            session.removePlayer(socket.id);
            console.log(`Player ${socket.id} marked disconnected from room ${roomId}`);

            const connectedPlayers = session.players.filter(p => p.isConnected);
            if (connectedPlayers.length === 0) {
                // Keep session for a bit for reconnection? 
                // For now, let's keep it but maybe delete after timeout.
                //sessions.delete(roomId);
                console.log(`Room ${roomId} has no connected players`);
            } else {
                io.to(roomId).emit('gameStateUpdate', session.getState());
            }
        }
        console.log('User disconnected:', socket.id);
    });
});

// ───── Global Timer Loop ───────────────────────────────────────────────────
setInterval(() => {
    sessions.forEach((session, roomId) => {
        if (session.status === 'playing') {
            const changed = session.tick();
            if (changed) {
                io.to(roomId).emit('gameStateUpdate', session.getState());
            }
        }
    });
}, 1000);

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
