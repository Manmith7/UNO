import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { GameSession } from './gameLogic.js';
import { createHistory, hashPlayerKey, toGameRecord } from './history.js';

const keys = { 'A.$x': 'a'.repeat(32), B: 'b'.repeat(32) };

function finishedGame(winner = 0) {
    const s = new GameSession('ROOM', 20);
    Object.entries(keys).forEach(([n, key]) => s.addPlayer(`id-${n}`, n, `tok-${n}`, hashPlayerKey(key)));
    s.startGame();
    while (s.turnIndex !== winner) s.nextTurn();
    s.players.forEach((p, i) => { p.score = i === winner ? 0 : 30; });
    s.knock(s.players[winner].id);
    return s;
}

test('player keys are hashed and bad ones refused', () => {
    assert.match(hashPlayerKey(keys.B), /^[0-9a-f]{64}$/);
    for (const bad of [undefined, null, 5, {}, '', 'short', 'x'.repeat(101)]) assert.equal(hashPlayerKey(bad), null);
});

test('a record is a snapshot that a rematch does not change', () => {
    const s = finishedGame();
    const record = toGameRecord(s);
    s.playAgain();
    assert.notEqual(s.gameId, record._id);
    assert.equal(record.winner, 'A.$x');
    assert.deepEqual(record.players.map(p => [p.name, p.total, p.won]), [['A.$x', 0, true], ['B', 30, false]]);
    assert.deepEqual(record.rounds[0].scores, [{ name: 'A.$x', score: 0 }, { name: 'B', score: 30 }]);
});

test('public state never contains player ids', () => {
    assert.equal(JSON.stringify(finishedGame().getState()).includes(hashPlayerKey(keys.B)), false);
});

test('history is off without a database address', async () => {
    const history = createHistory('');
    assert.equal(history.enabled, false);
    assert.equal(await history.save({}), false);
});

test('an unreachable database never throws', async () => {
    const history = createHistory('mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=50', { retryMs: 1 });
    const log = console.error;
    console.error = () => {};
    assert.equal(await history.save({ _id: 'x' }), false);
    console.error = log;
    await history.close();
});

const testUri = process.env.MONGODB_TEST_URI;
test('games are saved once and read back per player', { skip: !testUri && 'MONGODB_TEST_URI not set' }, async () => {
    process.env.MONGODB_DB = `uno_test_${randomUUID().slice(0, 8)}`;
    const history = createHistory(testUri);
    const client = new MongoClient(testUri);
    try {
        const first = toGameRecord(finishedGame(0));
        assert.equal(await history.save(first), true);
        assert.equal(await history.save(first), true);
        await history.save({ ...toGameRecord(finishedGame(1)), finishedAt: new Date(Date.now() + 1000) });

        const mine = await history.forPlayer(hashPlayerKey(keys.B));
        assert.equal(mine.played, 2);
        assert.equal(mine.won, 1);
        assert.deepEqual(mine.games.map(g => g.winner), ['B', 'A.$x']);
        assert.deepEqual(mine.games[0].players.map(p => p.isMe), [false, true]);
        assert.equal(JSON.stringify(mine).includes('playerId'), false);
        assert.equal((await history.forPlayer(hashPlayerKey('c'.repeat(32)))).played, 0);
    } finally {
        await client.db(process.env.MONGODB_DB).dropDatabase();
        await client.close();
        await history.close();
    }
});
