// The name in use lives in sessionStorage so that two tabs can be two players.
// localStorage only remembers the last name to prefill the form.
const NAME_KEY = 'uno_player_name';
const SEATS_KEY = 'uno_seats';
const MAX_SEATS = 20;

function read(storage: () => Storage, key: string): string {
    try {
        return storage().getItem(key) ?? '';
    } catch {
        return '';
    }
}

function write(storage: () => Storage, key: string, value: string) {
    try {
        storage().setItem(key, value);
    } catch {
        // Storage can be blocked in private browsing; memory still works.
    }
}

const randomId = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

let currentName = read(() => sessionStorage, NAME_KEY);

// Each seat (room and name) has its own secret, kept in this browser so that
// closing the tab does not lose the seat.
type Seat = [key: string, token: string];
let seats: Seat[] = [];

function loadSeats(): Seat[] {
    try {
        const saved: unknown = JSON.parse(read(() => localStorage, SEATS_KEY) || '[]');
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

export function getSeatToken(roomId: string, name: string): string {
    const key = `${roomId}/${name.toLowerCase()}`;
    const known = [...loadSeats(), ...seats].find(seat => seat[0] === key);
    if (known) return known[1];
    const token = randomId();
    seats = [...loadSeats(), [key, token] satisfies Seat].slice(-MAX_SEATS);
    write(() => localStorage, SEATS_KEY, JSON.stringify(seats));
    return token;
}

export const getPlayerName = () => currentName;
export const getLastName = () => currentName || read(() => localStorage, NAME_KEY);

export function savePlayerName(name: string) {
    currentName = name;
    write(() => sessionStorage, NAME_KEY, name);
    write(() => localStorage, NAME_KEY, name);
}

// Links finished games to this browser. Treat it like a password: whoever has
// it can read this player's history.
const PLAYER_KEY = 'uno_player_key';
let playerKey = '';

export function getPlayerKey(): string {
    playerKey ||= read(() => localStorage, PLAYER_KEY);
    if (!playerKey) {
        playerKey = randomId();
        write(() => localStorage, PLAYER_KEY, playerKey);
    }
    return playerKey;
}

// No 0/O or 1/I, so codes survive being read out loud.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const generateRoomCode = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(6)), b => CODE_LETTERS[b % CODE_LETTERS.length]).join('');
