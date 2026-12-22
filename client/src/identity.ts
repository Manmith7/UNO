// The name in use lives in sessionStorage so that two tabs can be two players.
// localStorage only remembers the last name to prefill the form.
const NAME_KEY = 'uno_player_name';
const TOKEN_KEY = 'uno_player_token';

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
const token = read(() => sessionStorage, TOKEN_KEY) || randomId();
write(() => sessionStorage, TOKEN_KEY, token);

export const getPlayerToken = () => token;
export const getPlayerName = () => currentName;
export const getLastName = () => currentName || read(() => localStorage, NAME_KEY);

export function savePlayerName(name: string) {
    currentName = name;
    write(() => sessionStorage, NAME_KEY, name);
    write(() => localStorage, NAME_KEY, name);
}

// No 0/O or 1/I, so codes survive being read out loud.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const generateRoomCode = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(6)), b => CODE_LETTERS[b % CODE_LETTERS.length]).join('');
