# UNO — Real-Time Multiplayer Card Game

A real-time multiplayer UNO game you play in the browser with friends. Create a room, share the room code, and play live rounds together — the server keeps everyone's game in sync over Socket.io, so every card played, drawn or knocked shows up instantly for all players.

## Features

- **Rooms for 2–8 players** — create a room or join one with a room code; share an invite link; a dropped connection has 15 seconds to come back before the turn or host role moves on, and players can return to their seat from the same browser at any time
- **Full round gameplay** — 7-card hands, drop any card, or several worth the same points; colour never matters. Match the top card's points to skip the draw, otherwise draw one
- **Special cards** — skip and reverse (10 points each, no turn effect) and wild (0 points), with automatic reshuffling when the draw pile runs out
- **Turn timer** — 30 seconds per turn (15 seconds for the draw phase), with automatic draw/skip handling on timeout so games never stall
- **Knock mechanic** — call knock when your hand scores 5 or less; a wrong knock adds a 40-point penalty
- **Multi-round scoring & elimination** — round scores add up across rounds, and players are eliminated at the room's limit (50, 100 or 200 points) until one winner remains
- **Score sheet** — every round's scores, open any time during the game
- **Win history** — finished games are saved to MongoDB; "Your games" on the home page shows wins, scores and rounds for this browser (no account needed)
- **Host controls** — the host starts the game, the next round and a rematch; if the host disconnects, host passes to the next player automatically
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
npm test        # game rule tests
```

### Client

```bash
cd client
npm install
npm run dev     # starts the Vite dev server
```

Then open the client in your browser, create a room, and share the room code with your friends.

In development the client connects to port 3001 on the same machine.

## Deployment

| Where | Setting | Meaning |
| --- | --- | --- |
| Client | Root directory `client` | `client/vercel.json` sends every page to the app, so room links and refreshes work |
| Client | `VITE_SERVER_URL` (optional) | Game server address, defaults to the hosted server |
| Server | `PORT` (optional) | Defaults to 3001 |
| Server | `CLIENT_ORIGIN` (optional) | Comma-separated site addresses allowed to connect, defaults to any |
| Server | `MONGODB_URI` (optional) | MongoDB address for win history; history is off without it |
| Server | `MONGODB_DB` (optional) | Database name, defaults to `uno` |

Rooms live in the server's memory: restarting the server ends running games, and it must run as a single instance.

## Project structure

```text
UNO/
├── client/              # React + TypeScript frontend (Vite)
│   └── src/             # socket.ts, components, pages
└── server/              # Express + Socket.io game server
    ├── index.js         # Socket events, rooms, timers
    ├── history.js       # Saves finished games to MongoDB
    └── gameLogic.js     # Deck, plays, scoring, elimination
```
