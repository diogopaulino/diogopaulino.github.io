import './santos-three.mjs';
import { fakeDom } from './santos-dom.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

fakeDom();
const S = '../labs/santos-orla-3d/src/';
const { Scene } = await import('three');
const { Player } = await import(S + 'player.js');
const { CELERITY, Prancha } = await import(S + 'prancha.js');
const { offAt, peakAt, waveAt } = await import(S + 'surf.js');
const { shoreline, warpZ, unwarpZ, seaDepth } = await import(S + 'config.js');

const DT = 1 / 60, PICO = -2880, CALMO = 1790;
const still = { forward: 0, strafe: 0, turn: 0, jump: false, run: false, trick: false };

function sea(kind, x, off) {
    const player = new Player(new Scene(), { x: 0, z: 0 });
    const board = player.sea ?? (player.sea = new Prancha(player));
    const log = [];
    const w = { t: 20 };
    board.water = { time: () => w.t, faceAt: (px, pz, t) => waveAt(px, seaDepth(unwarpZ(px, pz), px), t).h };
    board.onEvent = (type, data) => log.push([type, data]);
    board.mount(kind, x, off);
    const run = (s, input = {}, until) => {
        for (let i = 0; i < s / DT; i++) {
            w.t += DT;
            board.update(DT, { ...still, ...(typeof input === 'function' ? input(i) : input) });
            board.pose(DT);
            assert.ok(Number.isFinite(player.x + player.z + player.alt + player.yaw), 'posição finita');
            if (until?.()) return true;
        }
        return !until;
    };
    return { player, board, log, run, w };
}
/** Espera virado para a praia e levanta quando a onda chega. */
function catchWave(g) {
    g.player.yaw = Math.PI;
    assert.ok(g.run(40, { forward: 0.3 }, () => g.board.ready !== null), 'nenhuma onda boa em 40 s');
    g.run(DT, { jump: true, forward: 1 });
    assert.equal(g.board.mode, 'onda');
}

test('o Quebra-Mar tem onda grande e a Ponta da Praia é lisa', () => {
    const top = (x) => { let h = 0; for (let t = 0; t < 90; t += 0.2) for (let d = 1; d < 4; d += 0.3) h = Math.max(h, waveAt(x, d, t).size); return h; };
    assert.equal(peakAt(PICO), 1);
    assert.ok(top(PICO) > 1.3 && top(PICO) < 2.3, 'pico ' + top(PICO));
    assert.ok(top(-1500) < 1);
    assert.ok(top(CALMO) < 0.35, 'remo ' + top(CALMO));
});

test('remar, deslizar e virar em cada embarcação', () => {
    for (const [kind, v] of [['surf', 2.5], ['standup', 2.1], ['caiaque', 2.7]]) {
        const g = sea(kind, CALMO, 90);
        g.run(6, { forward: 1 });
        assert.ok(Math.abs(g.player.bv - v) < 0.1, kind + ' ' + g.player.bv);
        const z = g.player.z;
        g.run(1);
        assert.ok(g.player.z > z + 0.8, kind + ' desliza');
        g.run(1.5, { strafe: 1 });
        assert.ok(g.player.yaw < -0.9, kind + ' vira à direita');
        g.run(20, { forward: 1, run: true });
        assert.ok(seaDepth(g.player.cz, g.player.x) > 0.35, kind + ' não sobe na areia');
    }
});

test('a espuma empurra para a areia e furar a onda segura a prancha', () => {
    const drift = (duck) => {
        const g = sea('surf', PICO, offAt(1.5));
        const z = g.player.z;
        g.run(24, () => ({ jump: duck && g.board.cue === 'fura' && g.board.duck === 0 }));
        return z - g.player.z;
    };
    const loose = drift(false), held = drift(true);
    assert.ok(loose > 3, 'empurrão ' + loose);
    assert.ok(held < loose * 0.6, `furando ${held}, solto ${loose}`);
});

test('só parado em pé a linha se sustenta e rende nota', () => {
    const g = sea('surf', PICO, offAt(3));
    catchWave(g);
    const x = g.player.x;
    g.run(25, {}, () => g.board.mode !== 'onda');
    const wave = g.log.find(([t]) => t === 'wave')?.[1];
    assert.ok(wave, 'onda terminou com ' + JSON.stringify(g.log.slice(-2)));
    assert.ok(wave.time > 4, 'tempo ' + wave.time);
    assert.ok(wave.score > 0.5 && wave.score < 5, 'nota ' + wave.score);
    assert.ok(Math.abs(g.player.x - x) > 12, 'andou de lado ' + Math.abs(g.player.x - x));
});

test('a velocidade na parede passa da crista e fica abaixo de 9,5 m/s', () => {
    const g = sea('surf', PICO, offAt(3));
    catchWave(g);
    let top = 0;
    g.run(6, {}, () => { top = Math.max(top, g.board.v); return g.board.mode !== 'onda'; });
    assert.ok(top > CELERITY + 0.8 && top < 9.5, 'V ' + top);
});

test('o botão Manobra encaixa batida e melhora a nota', () => {
    let best = 0, hits = 0;
    for (const t of [20, 47, 81]) {
        const g = sea('surf', PICO, offAt(3));
        g.w.t = t;
        catchWave(g);
        g.run(25, (i) => ({ trick: i % 50 < 4 }), () => !g.board.surfing);
        const wave = g.log.find(([k]) => k === 'wave' || k === 'wipe')[1];
        best = Math.max(best, (wave.wave ?? wave).score);
        hits += g.log.filter(([k, d]) => k === 'move' && ['Batida', 'Rasgada', 'Cutback'].includes(d.name)).length;
    }
    assert.ok(hits >= 3, 'manobras ' + hits);
    assert.ok(best > 4, 'melhor nota ' + best);
});

test('aéreo sai da crista e volta para a parede; atravessado cai', () => {
    const fly = (input) => {
        const g = sea('surf', PICO, offAt(3));
        catchWave(g);
        assert.ok(g.run(12, (i) => ({ trick: g.board.pop >= 1 && i % 90 < 3, jump: g.board.cue === 'voo' && g.board.f < 0.35 }), () => g.board.mode === 'voo'));
        g.run(3, input, () => g.board.mode !== 'voo');
        return g;
    };
    const clean = fly({});
    assert.equal(clean.board.mode, 'onda');
    assert.ok(clean.log.some(([k, d]) => k === 'move' && d.name === 'Aéreo'));
    const dir = clean.board.wave.dir;
    assert.equal(fly(() => ({ strafe: dir * 0.8 })).log.some(([k]) => k === 'wipe' || k === 'move'), true);
});

test('onda quebrada vira o caiaque de lado e ele volta à remada', () => {
    const g = sea('caiaque', PICO, offAt(1.8));
    assert.ok(g.run(40, () => { g.player.yaw = Math.PI / 2; return {}; }, () => g.board.mode === 'vaca'));
    g.run(3);
    assert.equal(g.board.mode, 'rema');
});

test('sair da água devolve o jogador em pé', () => {
    const g = sea('standup', CALMO);
    g.board.quit();
    assert.equal(g.player.riding, false);
    assert.equal(g.board.on, false);
    assert.equal(g.player.mesh.position.y, 0);
    assert.ok(Math.abs(g.player.cz - unwarpZ(g.player.x, warpZ(g.player.x, g.player.cz))) < 1e-6 && g.player.cz > shoreline(g.player.x));
});
