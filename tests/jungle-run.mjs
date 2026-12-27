import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOWN, Game, GROUND, JUMP, RIGHT, jawsOpen, pitOpening } from '../labs/jungle-run/src/game.js?v=1';
import { RING, ROOMS, TREASURES, nearestTreasure, next, previous } from '../labs/jungle-run/src/world.js?v=1';
import { plan } from './jungle-pilot.mjs';

const find = rule => RING.find(rule).index;

function place(room, x, mode = 'normal') {
    const game = new Game(mode);
    game.enter(room);
    Object.assign(game, { x, y: GROUND, pose: 'ground' });
    game.events.length = 0;
    game.snap();
    return game;
}

function follow(game, goal) {
    const inputs = plan(game, goal);
    assert.ok(inputs, `Sem caminho (${goal}) na tela ${game.room.index}`);
    for (const input of inputs) game.step(input);
}

test('o registrador percorre 255 telas distintas e volta pelo mesmo caminho', () => {
    assert.equal(ROOMS, 255);
    assert.equal(new Set(RING.map(room => room.byte)).size, ROOMS);
    for (const { byte } of RING) assert.equal(previous(next(byte)), byte);
    assert.equal(next(RING[ROOMS - 1].byte), RING[0].byte);
});

test('são oito tesouros de cada tipo e a bússola aponta o mais próximo', () => {
    const kinds = [0, 0, 0, 0];
    for (const room of RING) if (room.treasure >= 0) kinds[room.treasure]++;
    assert.deepEqual(kinds, [8, 8, 8, 8]);
    assert.equal(2000 + TREASURES.reduce((sum, { points }) => sum + points * 8, 0), 114000);
    const first = find(room => room.treasure >= 0);
    assert.equal(nearestTreasure(0, 0), first);
    assert.equal(nearestTreasure(first, 0), 0);
});

test('o pulo dura 32 passos, vence 64 unidades e volta ao chão', () => {
    const game = place(find(room => room.treasure >= 0 && !room.pit || room.ladder && !room.logs.length), 100);
    game.step(RIGHT | JUMP);
    const from = game.x;
    let steps = 0, top = GROUND;
    while (game.pose === 'air') {
        game.step(RIGHT);
        top = Math.min(top, game.y);
        steps++;
    }
    assert.equal(steps, 32);
    assert.equal(game.x - from, 64);
    assert.equal(GROUND - top, 40);
});

test('buraco tira 100 pontos e leva ao túnel, onde a tela vale três', () => {
    const game = place(find(room => room.holes === 1 && !room.logs.length && room.wall === -1), 296);
    const room = game.room.index;
    while (!(game.tunnel && game.pose === 'ground')) game.step(game.pose === 'ground' ? RIGHT : 0);
    assert.equal(game.score, 1900);
    assert.equal(game.lives, 3);
    while (game.room.index === room) game.step(RIGHT);
    assert.equal(game.room.index, room + 3);
});

test('tronco tira pontos sem matar; cair na água custa uma vida', () => {
    const log = place(find(room => room.logs.length && !room.rolling), 0);
    log.x = 512 + log.room.logs[0];
    if (log.x > 600) log.x -= 640;
    log.step(0);
    assert.equal(log.score, 1999);
    assert.equal(log.lives, 3);

    const water = place(find(room => room.pit === 'water' && !room.croc && !room.shifting), 320);
    for (let i = 0; i < 6; i++) water.step(0);
    assert.equal(water.cause, 'water');
    for (let i = 0; i < 96; i++) water.step(0);
    assert.equal(water.lives, 2);
    assert.equal(water.pose, 'air');
});

test('jacarés e poços seguem ciclos de 256 passos', () => {
    let open = 0;
    for (let t = 0; t < 256; t++) open += jawsOpen(t);
    assert.equal(open, 128);
    assert.deepEqual([0, 10, 20, 172, 182, 192, 255].map(pitOpening), [1, .5, 0, 0, .5, 1, 1]);
});

test('o cipó leva o explorador e ↓ solta', () => {
    const game = place(find(room => room.vine), 150);
    game.pose = 'vine';
    const x = game.vineX();
    for (let i = 0; i < 30; i++) game.step(0);
    assert.notEqual(Math.round(game.vineX()), Math.round(x));
    assert.ok(Math.abs(game.x - game.vineX()) < 1);
    game.step(DOWN);
    assert.equal(game.pose, 'air');
});

test('a expedição salva volta com placar, tempo, tesouros e telas vistas', () => {
    const game = place(6, 300, 'easy');
    Object.assign(game, { score: 5120, lives: 2, time: 4242, found: 0b1001, count: 2 });
    const copy = new Game('easy', JSON.parse(JSON.stringify(game.save())));
    assert.deepEqual([copy.score, copy.lives, copy.time, copy.count, copy.room.index], [5120, 2, 4242, 2, 6]);
    assert.deepEqual([...copy.visited], [...game.visited]);
});

test('o relógio encerra a partida', () => {
    const game = place(0, 100);
    game.time = 1;
    game.step(0);
    assert.equal(game.state, 'over');
    assert.equal(game.reason, 'time');
});

// Três atalhos pelo túnel bastam para achar os 32 tesouros nos 20 minutos do Clássico.
test('o Clássico pode ser vencido por inteiro, sem perder vida e dentro do tempo', () => {
    const tunnels = { 13: 2, 179: 2, 209: 5 };
    const game = new Game('normal');
    while (game.pose !== 'ground') game.step(0);
    while (game.state === 'playing') {
        const hops = tunnels[game.room.index];
        if (hops && !game.tunnel) {
            follow(game, 'down');
            for (let i = 0; i < hops; i++) follow(game, 'right');
            follow(game, 'up');
        }
        follow(game, 'right');
    }
    assert.equal(game.reason, 'complete');
    assert.equal(game.count, 32);
    assert.equal(game.lives, 3);
    assert.ok(game.score > 113500, `placar ${game.score}`);
});

test('as 255 telas também têm passagem para a esquerda', () => {
    const game = new Game('normal');
    game.time = Infinity;
    while (game.pose !== 'ground') game.step(0);
    for (let i = 0; i < ROOMS && game.state === 'playing'; i++) follow(game, 'left');
    assert.equal(game.count, 32);
    assert.equal(game.lives, 3);
});
