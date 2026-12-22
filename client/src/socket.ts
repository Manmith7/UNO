import { io } from 'socket.io-client';

const URL = import.meta.env.VITE_SERVER_URL
    || (import.meta.env.DEV ? `http://${window.location.hostname}:3001` : 'https://uno-b6a8.onrender.com');

const socket = io(URL);

export default socket;
