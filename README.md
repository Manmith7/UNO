# UNO — Real-Time Multiplayer Card Game

A real-time multiplayer UNO game you play in the browser with friends. Create a room, share the room code, and play live rounds together — the server keeps everyone's game in sync over Socket.io, so every card played, drawn or knocked shows up instantly for all players.

## Features

- **Rooms for 2–8 players** — create a room or join one with a room code; disconnected players can re-join by name and get their hand back
- **Full round gameplay** — 7-card hands, play by matching colour or value, drop multiple same-value cards at once, draw a card or skip drawing when you can't play
- **Special cards** — skip, reverse and wild cards in the deck, with automatic reshuffling when the draw pile runs out
- **Turn timer** — 30 seconds per turn (15 seconds for the draw phase), with automatic draw/skip handling on timeout so games never stall
- **Knock mechanic** — call knock when your hand scores 5 or less; a wrong knock adds a 40-point penalty
- **Multi-round scoring & elimination** — round scores add up across rounds, and players are eliminated at the 100-point limit until one winner remains
- **Host controls** — the host starts the game and the next round; if the host disconnects, host passes to the next player automatically
- **Live sync** — all state changes (plays, draws, timers, round results) are broadcast in real time with Socket.io

## Tech stack

- **Client** (`client/`): React + TypeScript + Vite, Socket.io client (`src/socket.ts`), components and pages in `src/`
- **Server** (`server/`): Node.js + Express + Socket.io — `index.js` wires up the socket events and room handling, `gameLogic.js` contains the deck, turn, scoring and elimination logic

## Running locally

### Server

```bash
cd server
npm install
npm run dev     # runs the game server with nodemon on port 3001 (npm start also works)
```

### Client

```bash
cd client
npm install
npm run dev     # starts the Vite dev server
```

Then open the client in your browser, create a room, and share the room code with your friends.

## Project structure

```text
UNO/
├── client/              # React + TypeScript frontend (Vite)
│   └── src/             # socket.ts, components, pages
└── server/              # Express + Socket.io game server
    ├── index.js         # Socket events, rooms, timers
    └── gameLogic.js     # Deck, plays, scoring, elimination
```
