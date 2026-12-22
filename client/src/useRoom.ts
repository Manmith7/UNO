import { useCallback, useEffect, useMemo, useState } from 'react';
import socket from './socket';
import { getPlayerName, getPlayerToken } from './identity';
import type { GameCard, GameState } from './types';

// Joins a room and keeps its state live, re-joining after every reconnect.
export function useRoom(roomId: string, scoreLimit?: number) {
    const [state, setState] = useState<GameState | null>(null);
    const [hand, setHand] = useState<GameCard[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [connected, setConnected] = useState(socket.connected);
    const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
    const [drawnCardId, setDrawnCardId] = useState<number | null>(null);

    const join = useCallback(() => {
        socket.emit('joinRoom', {
            roomId,
            playerName: getPlayerName(),
            token: getPlayerToken(),
            scoreLimit,
        });
    }, [roomId, scoreLimit]);

    useEffect(() => {
        let toastTimer = 0;
        let drawnTimer = 0;
        let toastId = 0;

        const listeners = {
            connect: () => { setConnected(true); join(); },
            disconnect: (reason: string) => {
                setConnected(false);
                // socket.io does not retry by itself when the server hung up.
                if (reason === 'io server disconnect') socket.connect();
            },
            gameStateUpdate: (next: GameState) => { setState(next); setError(null); },
            playerHand: (next: GameCard[]) => setHand(next),
            joinError: (message: string) => setError(message),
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

        return () => {
            Object.entries(listeners).forEach(([event, fn]) => socket.off(event, fn));
            window.clearTimeout(toastTimer);
            window.clearTimeout(drawnTimer);
        };
    }, [join]);

    const retry = useCallback(() => { setError(null); join(); }, [join]);
    const me = useMemo(() => {
        const name = getPlayerName().toLowerCase();
        return state?.players.find(p => p.name.toLowerCase() === name);
    }, [state]);

    return { state, hand, me, error, connected, toast, drawnCardId, retry };
}
