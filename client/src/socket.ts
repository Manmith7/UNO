import { io } from 'socket.io-client';

const URL = 'https://uno-b6a8.onrender.com';
const socket = io(URL, {
    autoConnect: true
});

export default socket;
