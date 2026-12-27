import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HORSE, JUMPS, LANDMARKS, angleDelta, freshPlayer, reins, roadX, stepRiding, trailHeading } from '../labs/rastro-vermelho/src/simulation.js';

const dt = 1 / 60;
// Campo aberto, longe da estrada e dos povoados.
function horse(speed = 0) { return Object.assign(freshPlayer(), { x: 500, z: 500, speed }); }
function ride(p, seconds, input, colliders = []) {
    const seen = { jumps: 0, cleared: 0, obstacle: 0, impact: 0 };
    for (let i = 0; i < Math.round(seconds / dt); i++) {
        const r = stepRiding(p, typeof input === 'function' ? input(p) : input, dt, colliders);
        seen.jumps += r.jumped; seen.cleared += r.cleared; seen.obstacle += r.obstacle; seen.impact = Math.max(seen.impact, r.impact);
    }
    return seen;
}
const log = z => [-2, -1.2, -0.4, 0.4, 1.2, 2].map(x => ({ x: 500 + x, z, radius: 0.4, height: 0.95 }));

test('a rédea responde na hora: galope em menos de 2 s e parada em menos de 1,2 s', () => {
    const p = horse();
    ride(p, 2, { heading: 0, drive: 1 });
    assert.ok(p.speed > 10, `galope: ${p.speed}`);
    ride(p, 1.2, { heading: null, brake: 1 });
    assert.ok(p.speed < 0.3, `freio: ${p.speed}`);
});

test('apontar para o lado vira pela câmera; para trás freia; reto mantém o rumo do cavalo', () => {
    assert.ok(Math.abs(reins(1, 0, 0, 0).heading - Math.PI / 2) < 1e-9);
    assert.ok(Math.abs(reins(1, 0, 0.4, 0.4).heading - Math.PI / 2 - 0.4) < 1e-9);
    assert.deepEqual(reins(0, -1, 0, 0), { heading: null, drive: 0, brake: 1 });
    assert.equal(reins(0, 1, 0.8, 0.2).heading, 0.8);
    assert.ok(Math.abs(reins(0, 1, 0.8, 0.2, true).heading - 0.2) < 1e-9, 'arrastando a câmera, o cavalo segue o olhar');
    assert.equal(reins(0.05, 0.05, 0, 0).drive, 0);
    assert.ok(Math.abs(reins(0.1, 1, 0, 0).heading) < 0.02, 'o polegar trêmulo não faz zigue-zague');
});

test('meia-volta a galope leva menos de 2 s', () => {
    const p = horse(HORSE.gallop);
    ride(p, 1.9, { heading: Math.PI, drive: 1 });
    assert.ok(Math.abs(angleDelta(p.yaw, Math.PI)) < 0.1, `rumo: ${p.yaw}`);
});

test('o cavalo salta sozinho o tronco à frente em qualquer andadura', () => {
    for (const speed of [1, 4, 8, HORSE.gallop, HORSE.sprint]) {
        const p = Object.assign(horse(speed), { z: 507 });
        const seen = ride(p, 6, { heading: 0, drive: Math.max(0.35, Math.min(1, speed / HORSE.gallop)), sprint: speed === HORSE.sprint }, log(520));
        assert.equal(seen.cleared, 1, `velocidade ${speed}`);
        assert.equal(seen.impact, 0, `velocidade ${speed}`);
        assert.ok(p.z > 522);
    }
});

test('sem apontar adiante o salto só sai com o comando', () => {
    const p = horse();
    assert.equal(ride(p, 1, { heading: null, drive: 0 }, log(501.5)).jumps, 0);
    assert.equal(ride(p, dt, { heading: null, drive: 0, jump: true }).jumps, 1);
    ride(p, 0.4, { heading: null, drive: 0 });
    assert.ok(p.air && p.hop > 1.2, `vão livre: ${p.hop}`);
    ride(p, 0.6, { heading: null, drive: 0 });
    assert.ok(!p.air && p.hop === 0);
});

test('árvores e pedras altas são contornadas sem batida', () => {
    for (const side of [0, 0.4, -0.9]) {
        const p = horse(HORSE.gallop);
        const seen = ride(p, 4, { heading: 0, drive: 1 }, [{ x: 500 + side, z: 525, radius: 0.55 }]);
        assert.ok(p.z > 535, `desvio ${side}: ${p.z}`);
        assert.ok(seen.impact < 0.2, `desvio ${side}: ${seen.impact}`);
        assert.equal(seen.jumps, 0);
    }
});

test('a marcha automática leva a todos os destinos saltando os obstáculos da trilha', () => {
    const colliders = JUMPS.flatMap(j => [-2, -1.2, -0.4, 0.4, 1.2, 2].map(u => ({ x: j.x + Math.cos(j.yaw) * u, z: j.z - Math.sin(j.yaw) * u, radius: 0.4, height: j.height })));
    const p = freshPlayer();
    let cleared = 0;
    for (const target of LANDMARKS) {
        let left = 60 / dt;
        while (left-- > 0) {
            const heading = trailHeading(p, target);
            if (heading === null) break;
            cleared += stepRiding(p, { heading, drive: HORSE.cruise / HORSE.gallop }, dt, colliders).cleared;
        }
        assert.ok(left > 0, target.name);
    }
    assert.equal(cleared, JUMPS.length);
});

test('os obstáculos ficam longe dos povoados e das emboscadas', () => {
    for (const j of JUMPS) for (const l of LANDMARKS) assert.ok(Math.hypot(j.x - l.x, j.z - l.z) > 34, `${j.z} × ${l.name}`);
    for (const j of JUMPS) assert.equal(j.x, roadX(j.z));
});

test('fôlego: a disparada cansa, o galope recupera e a exaustão tem histerese', () => {
    const p = horse();
    ride(p, 9, { heading: 0, drive: 1, sprint: true });
    assert.ok(p.stamina < 30);
    ride(p, 1, { heading: 0, drive: 1 });
    const before = p.stamina;
    ride(p, 2, { heading: 0, drive: 1 });
    assert.ok(p.stamina > before);
});

test('o percurso não depende da taxa de quadros', () => {
    const a = horse(), b = horse();
    const steer = i => ({ heading: i < 90 ? 0.6 : -0.5, drive: 1, sprint: i > 60 });
    for (let i = 0; i < 180; i++) stepRiding(a, steer(i), dt);
    for (let i = 0; i < 180; i += 3) stepRiding(b, steer(i), dt * 3);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.6);
});
