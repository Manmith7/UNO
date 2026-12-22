import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import socket from './socket';
import { getPlayerKey, getPlayerName, getSeatToken } from './identity';
import type { GameCard, GameState, RoundRecord } from './types';

// The server sends state every second during play, so silence means trouble.
const SILENCE_MS = 5000;
const REJOIN_MS = 3000;
const REJOIN_TRIES = 10;

export interface RoomError {
    message: string;
    code?: 'name_taken' | 'not_found' | 'started' | 'full' | 'replaced';
}

// Joins a room and keeps its state live, re-joining after every reconnect.
export function useRoom(roomId: string, scoreLimit?: number) {
    const [state, setState] = useState<GameState | null>(null);
    const [hand, setHand] = useState<GameCard[]>([]);
    const [rounds, setRounds] = useState<RoundRecord[]>([]);
    const [error, setError] = useState<RoomError | null>(null);
    const [connected, setConnected] = useState(socket.connected);
    const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
    const [drawnCardId, setDrawnCardId] = useState<number | null>(null);

    const lastStatus = useRef<GameState['status'] | null>(null);
    const replaced = useRef(false);

    const join = useCallback(() => {
        socket.emit('joinRoom', {
            roomId,
            playerName: getPlayerName(),
            token: getSeatToken(roomId, getPlayerName()),
            playerKey: getPlayerKey(),
            scoreLimit,
        });
    }, [roomId, scoreLimit]);

    useEffect(() => {
        let toastTimer = 0;
        let drawnTimer = 0;
        let toastId = 0;
        let rejoinTimer = 0;
        let rejoinTries = 0;
        let lastHeard = Date.now();

        const listeners = {
            connect: () => {
                lastHeard = Date.now();
                setConnected(true);
                // Another tab has this seat now; do not fight over it.
                if (!replaced.current) join();
            },
            disconnect: (reason: string) => {
                setConnected(false);
                // socket.io does not retry by itself when the server hung up.
                if (reason === 'io server disconnect') socket.connect();
            },
            gameStateUpdate: (next: GameState) => {
                lastHeard = Date.now();
                lastStatus.current = next.status;
                rejoinTries = 0;
                window.clearTimeout(rejoinTimer);
                setState(next);
                setError(null);
            },
            roundHistory: (next: RoundRecord[]) => setRounds(next),
            playerHand: (next: GameCard[]) => setHand(next),
            joinError: (message: string, code?: RoomError['code']) => {
                replaced.current = code === 'replaced';
                const wasHere = lastStatus.current !== null;
                if (code === 'not_found' && wasHere) {
                    message = 'This room has closed. The game server may have restarted.';
                    // The host's browser reopens a lobby after a restart, so keep looking.
                    if (lastStatus.current === 'waiting' && rejoinTries++ < REJOIN_TRIES) {
                        window.clearTimeout(rejoinTimer);
                        rejoinTimer = window.setTimeout(join, REJOIN_MS);
                    }
                }
                setError({ message, code });
            },
            gameMessage: (text: string) => {
                window.clearTimeout(toastTimer);
                setToast({ id: ++toastId, text });
                toastTimer = window.setTimeout(() => setToast(null), 3000);
            },
            drawnCard: (card: GameCard) => {
                window.clearTimeout(drawnTimer);
                setDrawnCardId(card.id);
                drawnTimer = window.setTimeout(() => setDrawnCardId(null), 2500);
            },
        };

        Object.entries(listeners).forEach(([event, fn]) => socket.on(event, fn));
        if (socket.connected) join();

        const watchdog = window.setInterval(() => {
            if (!socket.connected || replaced.current || lastStatus.current !== 'playing') return;
            if (Date.now() - lastHeard > SILENCE_MS) socket.io.engine.close();
        }, 1000);

        return () => {
            Object.entries(listeners).forEach(([event, fn]) => socket.off(event, fn));
            window.clearInterval(watchdog);
            window.clearTimeout(rejoinTimer);
            window.clearTimeout(toastTimer);
            window.clearTimeout(drawnTimer);
        };
    }, [join]);

    const retry = useCallback(() => {
        replaced.current = false;
        setError(null);
        join();
    }, [join]);
    const me = useMemo(() => {
        const name = getPlayerName().toLowerCase();
        return state?.players.find(p => p.name.toLowerCase() === name);
    }, [state]);

    return { state, hand, rounds, me, error, connected, toast, drawnCardId, retry };
}
