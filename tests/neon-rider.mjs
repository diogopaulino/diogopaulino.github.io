// node --test tests/neon-rider.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

const src = '../labs/neon-rider/src/';
const { DIFFICULTY, ROAD } = await import(src + 'config.js?v=30');
const { BikePhysics, BIKES } = await import(src + 'physics.js?v=30');
const { BACK, COUNTDOWN, REWIND, Run, SLIDE } = await import(src + 'run.js?v=30');
const { mulberry32 } = await import(src + 'utils.js?v=30');

const H = 1 / 120;
const idle = { steer: 0, throttle: 0, brake: 0, nitro: false };
const full = { ...idle, throttle: 1 };

function begin(id = 'cruise', seed = 7) {
    const run = new Run(mulberry32(seed));
    run.start(DIFFICULTY[id]);
    for (let t = 0; t < COUNTDOWN + H; t += H) run.step(H, idle);
    assert.equal(run.phase, 'pista');
    return run;
}

const clear = run => { for (const car of run.traffic.cars) car.live = false; };

/** Para um carro na frente da moto, fora do alcance de qualquer desvio. */
function crash(run, speed = 30) {
    clear(run);
    run.bike.reset(speed);
    run.bike.s = 400;
    for (let t = 0; t < 2.5; t += H) {
        clear(run);
        run.step(H, full);
    }
    const car = run.traffic.cars[0];
    Object.assign(car, { live: true, dir: 1, v: 0, cruise: 0, x: run.bike.x, px: run.bike.x, s: run.bike.s + 6, ps: run.bike.s + 6, w: 1.76, l: 4.6, turn: 0, shiftT: -1 });
    for (let t = 0; t < 1 && run.phase === 'pista'; t += H) run.step(H, full);
    assert.equal(run.phase, 'queda');
}

test('o traçado é contínuo e nunca cruza por cima de si mesmo', () => {
    for (const diff of Object.values(DIFFICULTY)) {
        const run = new Run(mulberry32(1));
        run.start(diff);
        const { course } = run, points = [];
        for (let s = -200; s < course.goal + 400; s += 10) points.push(course.point(s, 0));
        for (let i = 1; i < points.length; i++) {
            const gap = Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
            assert.ok(Math.abs(gap - 10) < 0.05, `${diff.id}: salto de ${gap} m`);
            for (let j = i + 30; j < points.length; j++) {
                assert.ok(Math.hypot(points[i].x - points[j].x, points[i].z - points[j].z) > 60, `${diff.id}: a avenida se cruza`);
            }
        }
        assert.equal(course.sectors.at(-1).end, course.goal);
    }
});

test('a moto alcança a velocidade anunciada e não sai da pista', () => {
    for (const [id, kmh] of [['cruise', 192], ['night', 233], ['turbo', 308]]) {
        const bike = new BikePhysics(BIKES[DIFFICULTY[id].bike]);
        bike.reset(0);
        for (let t = 0; t < 90; t += H) bike.step(H, full, ROAD.half - 0.4, 0);
        assert.ok(Math.abs(bike.v * 3.6 - kmh) < 4, `${id}: ${(bike.v * 3.6).toFixed(0)} km/h`);
        assert.ok(DIFFICULTY[id].blurb.includes(`${kmh} km/h`));
        for (let t = 0; t < 5; t += H) bike.step(H, { ...full, steer: 1 }, ROAD.half - 0.4, 0);
        assert.ok(bike.x <= ROAD.half - 0.4 + 1e-6 && Number.isFinite(bike.lean));
    }
});

test('bater com fita volta moto e trânsito, mas não o relógio', () => {
    const run = begin();
    crash(run);
    const { tapes, clock } = run, hit = run.bike.s;
    for (let t = 0; t < SLIDE + REWIND + 0.1; t += H) run.step(H, full);
    assert.equal(run.phase, 'pista');
    assert.equal(run.tapes, tapes - 1);
    assert.ok(run.bike.s < hit - 10 * BACK, 'voltou antes da batida');
    assert.ok(run.ghost > 0, 'sai intocável');
    assert.equal(run.traffic.hit(run.bike), null);
    assert.ok(Math.abs(clock - run.clock - SLIDE - 0.1) < 0.1, 'o relógio correu na queda');
});

test('sem fita, a batida encerra; com o relógio zerado, também', () => {
    const run = begin();
    run.tapes = 0;
    crash(run);
    for (let t = 0; t < SLIDE + 0.1; t += H) run.step(H, full);
    assert.deepEqual([run.phase, run.result], ['fim', 'fitas']);

    const late = begin();
    late.clock = 0.05;
    for (let t = 0; t < 0.1; t += H) { clear(late); late.step(H, idle); }
    assert.deepEqual([late.phase, late.result], ['fim', 'tempo']);
});

test('o tempo que sobra passa para o setor seguinte e a chegada encerra', () => {
    const run = begin();
    const [first, second, last] = run.course.sectors;
    run.bike.reset(30);
    run.bike.s = first.end - 1;
    run.clock = 9;
    for (let t = 0; t < 0.2; t += H) { clear(run); run.step(H, full); }
    assert.equal(run.sector, 1);
    assert.ok(Math.abs(run.clock - (9 + second.limit)) < 0.3);
    run.sector = 2;
    run.bike.s = last.end - 1;
    for (let t = 0; t < 0.2; t += H) { clear(run); run.step(H, full); }
    assert.deepEqual([run.phase, run.result], ['fim', 'chegada']);
});

test('na contramão cada metro vale dois', () => {
    const run = begin();
    const ride = x => {
        run.bike.reset(30);
        run.bike.s = 300;
        const from = run.score;
        for (let t = 0; t < 1; t += H) { clear(run); run.bike.x = x; run.step(H, full); }
        return (run.score - from) / (run.bike.s - 300);
    };
    assert.ok(Math.abs(ride(1.75) - 1) < 0.02);
    assert.ok(Math.abs(ride(-1.75) - 2) < 0.02);
});

test('dirigindo bem, as três dificuldades têm chegada', () => {
    for (const [id, kmh] of [['cruise', 150], ['night', 150], ['turbo', 190]]) {
        let wins = 0;
        for (let seed = 1; seed <= 6 && !wins; seed++) {
            const run = begin(id, seed * 31), c = { ...full };
            for (let t = 0; t < 300 && run.phase !== 'fim'; t += H) {
                const { bike } = run;
                run.traffic.autoPilot(bike, c);
                const limit = Math.min(kmh / 3.6, run.course.warning(bike.s, Math.max(50, bike.v * 2), 9.2).speed);
                if (bike.v > limit + 2) c.brake = Math.max(c.brake, 0.6);
                c.throttle = c.brake || bike.v > limit ? 0 : 1;
                run.step(H, c);
                run.events.length = 0;
            }
            if (run.result === 'chegada') wins++;
        }
        assert.ok(wins, `${id}: ninguém chegou`);
    }
});
