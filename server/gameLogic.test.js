import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession, RECONNECT_GRACE_SECONDS, buildDeck } from './gameLogic.js';

const card = (id, value, color = 'red') => ({ id, value, color });

function game(names = ['A', 'B', 'C'], limit = 100) {
    const s = new GameSession('ROOM', limit);
    names.forEach(n => s.addPlayer(`id-${n}`, n, `tok-${n}`));
    s.startGame();
    return s;
}

function setHand(s, index, cards) {
    s.players[index].hand = cards;
    s.players[index].score = cards.reduce((t, c) => t + (['skip', 'reverse'].includes(c.value) ? 10 : Number(c.value) || 0), 0);
}

test('deck has 104 unique cards', () => {
    assert.equal(new Set(buildDeck().map(c => c.id)).size, 104);
});

test('rejoining keeps hand, total score and seat', () => {
    const s = game();
    s.players[1].totalScore = 42;
    const hand = s.players[1].hand;
    s.removePlayer('id-B');
    assert.equal(s.addPlayer('new-B', 'b', 'tok-B').success, true);
    assert.equal(s.players[1].id, 'new-B');
    assert.equal(s.getState().players[1].totalScore, 42);
    assert.equal(s.getPlayerHand('new-B'), hand);
});

test('a name alone never takes a seat, but its own token does', () => {
    const s = game();
    s.removePlayer('id-B');
    assert.equal(s.addPlayer('x', 'B').success, false);
    assert.equal(s.addPlayer('x', 'B', 'other').success, false);
    assert.equal(s.addPlayer('x', 'B', 'tok-B').success, true);
    assert.equal(s.addPlayer('x', 'A', 'other').success, false);
    assert.equal(s.addPlayer('x', 'A', 'tok-A').success, true);
});

test('empty, forged and mixed plays are rejected', () => {
    const s = game();
    setHand(s, 0, [card(1, '3'), card(2, '4')]);
    assert.equal(s.playCards('id-A', []), false);
    assert.equal(s.playCards('id-A', undefined), false);
    assert.equal(s.playCards('id-A', [null]), false);
    assert.equal(s.playCards('id-A', [card(999, '3')]), false);
    assert.equal(s.playCards('id-A', [card(1, '3'), card(1, '3')]), false);
    assert.equal(s.playCards('id-A', [card(1, '3'), card(2, '3')]), false);
    assert.equal(s.players[0].hand.length, 2);
});

test('matching the top card skips the draw; otherwise a draw is required', () => {
    const s = game();
    s.discardPile = [card(50, '3')];
    setHand(s, 0, [card(1, '3'), card(2, '4')]);
    setHand(s, 1, [card(3, '9'), card(4, '4')]);
    assert.equal(s.playCards('id-A', [card(1, '3')]).type, 'skipDraw');
    assert.equal(s.playCards('id-B', [card(3, '9')]).type, 'mustDraw');
    assert.equal(s.drawCard('id-B', false).card.id, 1);
    assert.equal(s.turnIndex, 2);
});

test('timing out with an empty hand in the draw phase does not freeze the game', () => {
    const s = game();
    s.discardPile = [card(50, '3')];
    setHand(s, 0, [card(1, '9')]);
    s.playCards('id-A', [card(1, '9')]);
    s.timeLeft = 1;
    assert.equal(s.tick().player.name, 'A');
    assert.equal(s.players[0].hand.length, 1);
    assert.equal(s.turnIndex, 1);
});

test('the discard pile is reshuffled when the deck runs out', () => {
    const s = game();
    s.discardPile = [...s.deck, ...s.discardPile];
    s.deck = [];
    s.phase = 'draw';
    s.droppedCount = 1;
    assert.ok(s.drawCard('id-A', true).card);
    assert.equal(s.discardPile.length, 2);
    const all = [...s.deck, ...s.discardPile, ...s.players.flatMap(p => p.hand)];
    assert.equal(new Set(all.map(c => c.id)).size, 104);
});

test('leaving after a drop still draws, and seats do not move', () => {
    const s = game();
    s.discardPile = [card(50, '3')];
    setHand(s, 0, [card(1, '9'), card(2, '8')]);
    s.playCards('id-A', [card(1, '9')]);
    s.removePlayer('id-A');
    assert.equal(s.players[0].hand.length, 2);
    assert.deepEqual(s.players.map(p => p.name), ['A', 'B', 'C']);
    assert.equal(s.turnIndex, 1);
    assert.equal(s.isHost('id-B'), true);
});

test('wrong knock costs 40 and right knock costs nothing', () => {
    const s = game();
    setHand(s, 0, [card(1, '4')]);
    setHand(s, 1, [card(2, '4')]);
    setHand(s, 2, [card(3, '9')]);
    assert.equal(s.knock('id-A'), true);
    assert.deepEqual(s.players.map(p => p.totalScore), [40, 0, 9]);
    assert.equal(s.status, 'finished');

    s.resetRound();
    setHand(s, 0, [card(1, '9')]);
    setHand(s, 1, [card(2, '1')]);
    setHand(s, 2, [card(3, '9')]);
    s.knock('id-B');
    assert.deepEqual(s.players.map(p => p.totalScore), [49, 0, 18]);
});

test('the game ends when one player is left and can be replayed', () => {
    const s = game(['A', 'B'], 20);
    setHand(s, 0, [card(1, '1')]);
    setHand(s, 1, [card(2, 'skip'), card(3, 'reverse')]);
    s.knock('id-A');
    assert.equal(s.status, 'game_over');
    assert.equal(s.gameResults.winner, 'A');
    assert.equal(s.resetRound(), false);
    assert.equal(s.playAgain(), true);
    assert.deepEqual(s.players.map(p => p.totalScore), [0, 0]);
});

test('public state never contains hands or hand scores during play', () => {
    const state = game().getState();
    state.players.forEach(p => {
        assert.equal('hand' in p, false);
        assert.equal('score' in p, false);
    });
});

test('a returning player gets the turn when everyone had left', () => {
    const s = game(['A', 'B']);
    s.removePlayer('id-A');
    s.removePlayer('id-B');
    assert.equal(s.tick(), null);
    s.addPlayer('new-A', 'A', 'tok-A');
    assert.equal(s.players[s.turnIndex].name, 'A');
});

const expireGrace = s => { for (let i = 0; i < RECONNECT_GRACE_SECONDS; i++) s.tickGrace(); };

test('a short drop keeps the turn, phase, cards and host', () => {
    const s = game();
    s.discardPile = [card(50, '3')];
    setHand(s, 0, [card(1, '9'), card(2, '8')]);
    s.playCards('id-A', [card(1, '9')]);
    s.disconnectPlayer('id-A');
    s.tickGrace();
    s.addPlayer('new-A', 'A', 'tok-A');
    expireGrace(s);
    assert.equal(s.players[0].isTurn, true);
    assert.equal(s.phase, 'draw');
    assert.equal(s.players[0].hand.length, 1);
    assert.equal(s.isHost('new-A'), true);
});

test('not coming back costs a card and passes the turn and host on', () => {
    const s = game();
    s.disconnectPlayer('id-A');
    expireGrace(s);
    assert.equal(s.players[0].hand.length, 8);
    assert.equal(s.turnIndex, 1);
    assert.equal(s.isHost('id-B'), true);
    assert.equal(s.tickGrace(), false);
});

test('dropping in the lobby as the game starts keeps the seat', () => {
    const s = new GameSession('ROOM');
    ['A', 'B', 'C'].forEach(n => s.addPlayer(`id-${n}`, n, `tok-${n}`));
    s.disconnectPlayer('id-C');
    assert.equal(s.startGame(), true);
    assert.equal(s.addPlayer('new-C', 'C', 'tok-C').success, true);
    assert.equal(s.getPlayerHand('new-C').length, 7);
});

test('a held lobby seat is freed when time runs out', () => {
    const s = new GameSession('ROOM');
    ['A', 'B'].forEach(n => s.addPlayer(`id-${n}`, n, `tok-${n}`));
    s.disconnectPlayer('id-A');
    assert.equal(s.startGame(), false);
    expireGrace(s);
    assert.deepEqual(s.players.map(p => p.name), ['B']);
    assert.equal(s.isHost('id-B'), true);
});

test('the clock pauses while only an eliminated player is watching', () => {
    const s = game();
    s.players[2].isEliminated = true;
    s.removePlayer('id-A');
    s.removePlayer('id-B');
    const cards = s.players.map(p => p.hand.length);
    for (let i = 0; i < 100; i++) assert.equal(s.tick(), null);
    assert.deepEqual(s.players.map(p => p.hand.length), cards);
});

test('the next round needs two players who are still in and here', () => {
    const s = game();
    setHand(s, 0, [card(1, '1')]);
    s.knock('id-A');
    s.disconnectPlayer('id-B');
    s.disconnectPlayer('id-C');
    assert.equal(s.resetRound(), false);
    s.addPlayer('new-B', 'B', 'tok-B');
    assert.equal(s.resetRound(), true);
});

test('every round is recorded, and a rematch starts a new sheet', () => {
    const s = game(['A', 'B'], 50);
    for (const loser of ['skip', '9', 'skip']) {
        while (s.players[s.turnIndex].name !== 'A') s.nextTurn();
        setHand(s, 0, [card(1, '1')]);
        setHand(s, 1, [card(2, loser), card(3, 'reverse')]);
        s.knock('id-A');
        s.resetRound();
    }
    assert.deepEqual(s.rounds.map(r => r.scores), [{ A: 0, B: 20 }, { A: 0, B: 19 }, { A: 0, B: 20 }]);
    assert.equal(s.status, 'game_over');
    assert.equal(s.players[1].totalScore, 59);
    s.playAgain();
    assert.deepEqual(s.rounds, []);
});
