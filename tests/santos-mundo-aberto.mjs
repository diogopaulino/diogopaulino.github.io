// Node 22.15+. Física dos carros e malha viária do Santos Orla 3D, sem navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const vendor = new URL('../labs/shared/vendor/three-0.185.1/', import.meta.url);
registerHooks({
    resolve(specifier, context, next) {
        if (specifier === 'three') return next(new URL('build/three.module.min.js', vendor).href, context);
        if (specifier.startsWith('three/addons/')) {
            return next(new URL(specifier.replace('three/addons/', 'examples/jsm/'), vendor).href, context);
        }
        return next(specifier, context);
    }
});

const { Vehicle, SPECS, crash, chase } = await import('../labs/santos-orla-3d/src/veiculo.js');
const { route, routeLength, offLimits } = await import('../labs/santos-orla-3d/src/malha.js');

const DT = 1 / 60;
const open = { surface: () => 'road', ground: () => 0, solid: () => false };
const run = (v, seconds, input, world = open) => {
    let hit = 0;
    for (let i = 0; i < seconds / DT; i++) hit = Math.max(hit, v.update(DT, { throttle: 0, steer: 0, ...input }, world) || 0);
    return hit;
};

test('todo veículo acelera, freia até parar e vira para o lado pedido', () => {
    SPECS.forEach((spec, kind) => {
        const v = new Vehicle(kind);
        run(v, 12, { throttle: 1 });
        assert.ok(v.u > 12 && v.u < 70, `${spec.name}: ${v.u.toFixed(1)} m/s`);
        while (v.u > 0.3) run(v, DT, { throttle: -1 });
        const left = new Vehicle(kind);
        const right = new Vehicle(kind);
        run(left, 3, { throttle: 0.4, steer: 1 });
        run(right, 3, { throttle: 0.4, steer: -1 });
        assert.ok(left.yaw * right.yaw < 0, `${spec.name}: volante sem efeito`);
    });
});

test('nenhuma velocidade atravessa parede, e a batida amassa', () => {
    const wall = { ...open, solid: (x, z, r) => z + r > 20 && z - r < 20.6 };
    for (const u of [5, 20, 45]) {
        const v = new Vehicle(1);
        v.u = u;
        const hit = run(v, 3, { throttle: 1 }, wall);
        assert.ok(v.z < 20, `a ${u} m/s parou em z ${v.z.toFixed(1)}`);
        assert.ok(hit > 0);
        if (u > 15) assert.ok(v.damage > 0);
    }
});

test('carro contra carro troca impulso e não fica sobreposto', () => {
    const a = new Vehicle(0).reset(0, 0, 0, 0);
    const b = new Vehicle(1).reset(0, 0, 8, 0);
    a.u = 15;
    let hit = 0;
    for (let i = 0; i < 120; i++) {
        run(a, DT, {});
        run(b, DT, {});
        hit = Math.max(hit, crash(a, b));
    }
    assert.ok(hit > 3);
    assert.ok(b.z > 8.5 && b.z - a.z > 3, `distância final ${(b.z - a.z).toFixed(1)}`);
});

test('o piloto automático chega ao alvo', () => {
    const v = new Vehicle(1);
    const input = {};
    let t = 0;
    while (Math.hypot(v.x + 30, v.z - 60) > 4 && t < 30) {
        chase(v, -30, 60, 20, DT, input);
        run(v, DT, input);
        t += DT;
    }
    assert.ok(t < 15, `levou ${t.toFixed(1)} s`);
});

test('as rotas ligam a orla inteira e os prédios da frente barram o carro', () => {
    for (const [from, to] of [[-2600, 1500], [1500, -2600], [-600, -500]]) {
        const path = route(from, -9, to, -9);
        const end = path.at(-1);
        assert.deepEqual(path[0], [from, -9]);
        assert.deepEqual(end, [to, -9]);
        assert.ok(routeLength(path) >= Math.abs(to - from) - 1);
        assert.ok(routeLength(path) < Math.abs(to - from) + 1600);
        assert.ok(path.every((p) => p.every(Number.isFinite)));
    }
    assert.equal(offLimits(-600, -9, 1), false);
    let blocked = 0;
    let total = 0;
    for (let x = -2400; x <= 2400; x += 10, total++) if (offLimits(x, -45, 1)) blocked++;
    assert.ok(blocked / total > 0.7 && blocked < total, `quadra fechada em ${blocked} de ${total} pontos, com ruas abertas`);
});
