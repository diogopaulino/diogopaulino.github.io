// Node 22+, sem dependências: node tests/helios-physics.mjs
// Confere as efemérides do Helios com eventos reais e o integrador com as leis de conservação.
import assert from 'node:assert/strict';
import { PLANETS, SUN } from '../labs/helios/src/data.js';
import { AU_KM, daysFromMs, equator, moonOffset, msFromDays, orbitalPeriod, planetPosition, planetVelocity, spinAngle } from '../labs/helios/src/orbits.js';
import { Gravity, KMS_PER_AU_DAY, SUN_KG } from '../labs/helios/src/gravity.js';

const day = (...utc) => daysFromMs(Date.UTC(...utc));
const at = (id, d) => planetPosition(PLANETS.find((p) => p.id === id), d, {});
const minus = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (a) => Math.hypot(a.x, a.y, a.z);
const angle = (a, b) => Math.acos((a.x * b.x + a.y * b.y + a.z * b.z) / len(a) / len(b)) * 180 / Math.PI;

assert.equal(msFromDays(daysFromMs(1234567890)), 1234567890);

// Grande conjunção de 21/12/2020: Júpiter e Saturno a 0,1° no céu.
let d = day(2020, 11, 21, 18);
let earth = at('terra', d);
assert.ok(angle(minus(at('jupiter', d), earth), minus(at('saturno', d), earth)) < 0.25, 'conjunção de 2020');
// Trânsito de Vênus de 06/06/2012, 01:29 UTC: planeta sobre o disco do Sol (raio 0,26°).
d = day(2012, 5, 6, 1, 29);
earth = at('terra', d);
assert.ok(angle(minus(at('venus', d), earth), minus({ x: 0, y: 0, z: 0 }, earth)) < 0.24, 'trânsito de 2012');
// Oposição de Marte de 16/01/2025.
d = day(2025, 0, 16, 2);
assert.ok(angle(at('terra', d), at('marte', d)) < 4.5, 'oposição de 2025');

// Eclipses solares: a sombra da Lua passa a menos de 1 raio da Terra do centro dela.
const moon = PLANETS[2].moons[0];
for (const [name, ...utc] of [['2017', 2017, 7, 21, 18, 26], ['2024', 2024, 3, 8, 18, 17], ['2027', 2027, 7, 2, 10, 7]]) {
    d = day(...utc);
    earth = at('terra', d);
    const m = moonOffset(moon, null, d, {}), sun = minus({ x: 0, y: 0, z: 0 }, earth);
    const along = (m.x * sun.x + m.y * sun.y + m.z * sun.z) / len(sun);
    assert.ok(along > 0, 'Lua entre a Terra e o Sol em ' + name);
    assert.ok(Math.sqrt(len(m) ** 2 - along ** 2) < 6378, 'eclipse de ' + name);
}
// Sem eclipse na lua nova de 29/01/2025.
d = day(2025, 0, 29, 12, 36);
earth = at('terra', d);
const m = moonOffset(moon, null, d, {}), along = -(m.x * earth.x + m.y * earth.y + m.z * earth.z) / len(earth);
assert.ok(Math.sqrt(len(m) ** 2 - along ** 2) > 6378 * 1.3, 'lua nova sem eclipse');

// Meio-dia solar em Greenwich: o meridiano principal aponta para o Sol.
d = day(2026, 3, 15, 12);
earth = at('terra', d);
const axes = equator(PLANETS[2].spin), W = spinAngle(PLANETS[2].spin, d);
const prime = Object.fromEntries(['x', 'y', 'z'].map((k) => [k, Math.cos(W) * axes.node[k] + Math.sin(W) * axes.side[k]]));
const noon = angle(prime, minus({ x: 0, y: 0, z: 0 }, earth));
assert.ok(Math.abs(noon - 9.7) < 1.5, 'Sol a pino em Greenwich: ' + noon);
// Inclinação axial: Terra 23,4°, Urano 97,8° (o polo IAU fica do outro lado, 82,2°).
const tilt = (p) => {
    const a = planetPosition(p, 0, {}), b = planetPosition(p, orbitalPeriod(p) / 5, {});
    return angle(equator(p.spin).pole, { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
};
assert.ok(Math.abs(tilt(PLANETS[2]) - 23.44) < 0.1);
assert.ok(Math.abs(tilt(PLANETS[6]) - 82.2) < 0.3);
assert.ok(Math.abs(len(planetVelocity(PLANETS[2], day(2026, 0, 3), {})) * KMS_PER_AU_DAY - 30.29) < 0.05, 'Terra no periélio');

function solarSystem(d0) {
    const world = new Gravity();
    world.add({ id: 'sol', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, m: SUN.mass / SUN_KG });
    for (const p of PLANETS) {
        const r = planetPosition(p, d0, {}), v = planetVelocity(p, d0, {});
        world.add({ id: p.id, x: r.x, y: r.y, z: r.z, vx: v.x, vy: v.y, vz: v.z, m: p.mass / SUN_KG });
    }
    world.settle();
    return world;
}
// Dez anos de N corpos contra as efemérides e as leis de conservação.
const d0 = day(2026, 0, 1), world = solarSystem(d0), e0 = world.energy();
let left = 3652.5;
while (left > 1e-6) left -= world.advance(left, 1500);
assert.ok(Math.abs(world.energy() / e0 - 1) < 1e-6, 'energia: ' + (world.energy() / e0 - 1));
assert.ok(Math.abs(world.bodies.reduce((s, b) => s + b.m * b.vx, 0)) < 1e-12, 'momento');
const sun = world.bodies[0];
for (const id of ['terra', 'marte', 'jupiter', 'saturno', 'netuno']) {
    const off = angle(minus(world.bodies.find((b) => b.id === id), sun), at(id, d0 + 3652.5));
    assert.ok(off < 1.2, id + ' a ' + off + '° da efeméride depois de 10 anos');
}
// Fusão conserva massa e momento.
const pair = new Gravity();
pair.add({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, m: 1, reach: 0.05 });
pair.add({ x: 0.2, y: 0, z: 0, vx: -0.01, vy: 0, vz: 0, m: 0.5, reach: 0.02 });
let merged = 0;
pair.onMerge = () => merged++;
pair.advance(60);
assert.equal(merged, 1);
assert.equal(pair.bodies[0].m, 1.5);
assert.ok(Math.abs(pair.bodies[0].vx * 1.5 + 0.005) < 1e-12);
// Previsão: queda, órbita e fuga.
const lone = new Gravity();
lone.add({ id: 'sol', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, m: 1, reach: 0.05 });
const path = new Float32Array(900), v1 = Math.sqrt(0.01720209895 ** 2);
const launch = (f) => lone.predict({ x: 1, y: 0, z: 0, vx: 0, vy: v1 * f, vz: 0, m: 1e-10, reach: 0.01 }, 300, path);
assert.equal(launch(0.05).end, 'fall');
assert.equal(launch(1).end, 'orbit');
assert.equal(launch(1.5).end, 'escape');
assert.ok(Math.hypot(path[897], path[898]) > 2);
launch(1);
assert.ok(Math.hypot(path[0] - path[897], path[1] - path[898]) < 0.2, 'a órbita prevista fecha');
console.log('Helios: efemérides, eclipses e gravidade conferidos (AU = ' + AU_KM + ' km).');
