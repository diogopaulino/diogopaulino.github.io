import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Group, MeshBasicMaterial } = await import('three');
const { driver, driveCar } = await import('../labs/santos-orla-3d/src/direcao.js');
const { warpZ, sectorOf, LAND_Y } = await import('../labs/santos-orla-3d/src/config.js');
const { StaticBatch } = await import('../labs/santos-orla-3d/src/batch.js');
const { HUES, drinkCart } = await import('../labs/santos-orla-3d/src/areia.js');
const { P, quads, twoSided } = await import('../labs/santos-orla-3d/src/props.js');
const { createSpace, SolidMap } = await import('../labs/santos-orla-3d/src/space.js');
const { furniture } = await import('../labs/santos-orla-3d/src/quebra.js');
const { Barracas } = await import('../labs/santos-orla-3d/src/lona.js');

function setup(broken, damage, onHit) {
    const batch = Object.assign(Object.create(StaticBatch.prototype), { slices: new Map(), map: {}, material: new MeshBasicMaterial() });
    const bench = { x: 0, y: LAND_Y, z: -2.3 };
    const bin = { x: 4, y: LAND_Y, z: -2.3 };
    const props = { benches: [bench], bins: [bin] };
    batch.add([P.box(1.86, 0.05, 0.4, 0, 0.42, 0, 0x794428), P.box(1.86, 0.3, 0.04, 0, 0.66, -0.2, 0x735240)], props.benches, { removable: true });
    batch.add(P.cyl(0.24, 0.2, 0.66, 0, 0.56, 0, 0x2b6a48), props.bins, { removable: true });
    batch.add(P.box(0.35, 2.3, 0.33, 0, 1.15, 0, 0x333333), [{ x: 10, y: LAND_Y, z: -2.3 }]);
    const { root } = batch.build();
    const map = new SolidMap(-22);
    const fixed = [...root.children];
    const fx = furniture(root, props, map, broken, damage, onHit);
    for (const mesh of fixed) [...map.scan(mesh)];
    const space = createSpace(new Map([[sectorOf(0), { space: map }]]));
    const car = Object.assign(driver(-5, 1, 4.2, 1.8), { v: 13, onPath: true, cz: -2.3, z: warpZ(-5, -2.3), pullingOut: false });
    return { root, props, bench, bin, space, map, fx, car };
}

test('quebra só a peça atingida, solta destroços e respeita a parede adiante', () => {
    const { root, props, bench, bin, space, car, fx } = setup();
    assert.equal(root.children.length, 1);
    for (let i = 0; i < 30 && !bench.broken; i++) driveCar(car, 1 / 60, { forward: 1 }, [], space);
    assert.ok(car.v > 5 && car.v < 13 && car.damage > 0 && car.faultImpact > 5);
    assert.equal(props.benches.length, 0);
    assert.equal(space.solid(0, warpZ(0, bench.z), 0.1), false);
    const hidden = r => r.index.array.subarray(r.start, r.end).every(i => i === 0);
    assert.ok(hidden(bench.range) && !hidden(bin.range));
    fx.update(0, 1 / 60);
    const bits = root.getObjectByName('destroços');
    assert.ok(bits.visible && bits.count > 3 && bits.instanceMatrix.array.every(Number.isFinite));
    for (let i = 0; i < 120; i++) driveCar(car, 1 / 60, { forward: 1 }, [], space);
    assert.ok(bin.broken && hidden(bin.range));
    assert.ok(car.x > 6 && car.x < 8 && car.v === 0);
    for (let i = 0; i < 310; i++) fx.update(0, 1 / 30);
    assert.equal(bits.visible, false);
    fx.dispose();
});

test('a placa tomba inteira para o lado da batida, e a partida lembra que ela caiu', () => {
    const batch = Object.assign(Object.create(StaticBatch.prototype), { slices: new Map(), map: {}, material: new MeshBasicMaterial() });
    const sign = { x: 0, y: LAND_Y, z: -2.45, ry: 0 };
    const broken = new Set();
    batch.add(P.cyl(0.03, 0.03, 2.7, 0, 1.35, 0, 0x888888), [sign], { removable: true });
    const { root } = batch.build();
    const map = new SolidMap(-22);
    const fx = furniture(root, { benches: [], bins: [], signs: [sign] }, map, broken);
    const space = createSpace(new Map([[sectorOf(0), { space: map }]]));
    const z = warpZ(0, sign.z);
    assert.equal(space.breakAt(-0.1, z, 0.3, 3, 1), 0);
    assert.ok(space.solid(0, z, 0.1));
    assert.ok(space.breakAt(-0.1, z, 0.3, 12, -1) > 0);
    assert.equal(space.solid(0, z, 0.1), false);
    const down = root.getObjectByName('placa caída');
    assert.ok(down.geometry.attributes.position.count > 8);
    for (let i = 0; i < 240; i++) fx.update(0, 1 / 60);
    assert.ok(Math.abs(down.rotation.z - 1.53) < 0.01 && down.position.x < -0.3);
    assert.equal(broken.size, 1);
    broken.clear();
    fx.restore();
    assert.ok(space.solid(0, z, 0.1) && !root.getObjectByName('placa caída'));
    fx.dispose();
});

test('encostar devagar preserva o banco e uma quebra não apaga células de estrutura fixa', () => {
    const { map, bench, space, car } = setup();
    car.v = 2.7;
    for (let i = 0; i < 80; i++) driveCar(car, 1 / 60, {}, [], space);
    assert.ok(!bench.broken && car.v === 0 && car.x < -2.9);
    const z = warpZ(0, bench.z);
    space.night = true;
    assert.ok(space.solid(0, z, 0.14));
    map.fill({ x: 0.7, z, r: 0.1 });
    assert.ok(space.breakAt(0, z, 0.5, 11, 1));
    assert.ok(!space.breakAt(0, z, 0.5, 11, 1));
    assert.ok(space.solid(0.7, z, 0.14));
});

test('barracas de Maré respeitam a missão, carregamento de setores e proximidade', () => {
    const app = { missions: { id: null }, scene: new Group(), player: { x: -1260, blockers: [] } };
    const stalls = new Barracas(app);
    stalls.update();
    assert.equal(stalls.sites.length, 0);
    app.missions.id = 'mare';
    stalls.update();
    assert.equal(app.scene.children.length, 1);
    assert.equal(app.scene.children[0].position.z, warpZ(-1260, 81));
    app.player.blockers.length = 0;
    app.player.x = -1140;
    stalls.update();
    stalls.update();
    assert.equal(app.scene.children.length, 2);
    assert.equal(app.player.blockers.length, 10);
    app.missions.id = null;
    stalls.update();
    assert.equal(app.scene.children.length + app.player.blockers.length, 0);
});

test('saindo da pista com o volante esterçado o carro alcança bancos e para nos postes da ciclovia', () => {
    const { space, bench, map } = setup();
    const x = -8.7;
    const car = Object.assign(driver(x, 1, 4.5, 1.78), { pullingOut: false, v: 10 });
    assert.ok(!car.onPath);
    const keys = { forward: 1, strafe: 1 };
    for (let i = 0; i < 42 && !bench.broken; i++) driveCar(car, 0.025, keys, [], space);
    assert.ok(bench.broken && car.onPath);
    const pole = 27;
    map.fill({ x: pole, z: warpZ(pole, 6.8), r: 0.14 });
    for (let i = 0; i < 180 && car.v > 0; i++) driveCar(car, 0.025, keys, [], space);
    assert.ok(car.x > 23.5 && car.x < pole - 1.8);
    assert.equal(car.v, 0);
    assert.ok(car.damage > 0.3 && car.impact > 6);
});

test('o mesmo banco pode estar quebrado em uma partida e intacto na outra', () => {
    const broken = new Set();
    const { space, fx, bench, props } = setup(broken);
    const z = warpZ(0, bench.z);
    const r = bench.range;
    const data = () => r.index.array.slice(r.start, r.end);
    const before = data();
    space.breakAt(0, z, .2, 10, 1);
    assert.equal(broken.size, 1);
    const reload = setup(broken);
    assert.equal(reload.props.benches.length, 0);
    assert.equal(reload.space.solid(0, z, .1), false);
    const [id] = broken;
    broken.clear();
    fx.restore();
    assert.equal(space.solid(0, z, .1), true);
    assert.deepEqual(props.benches, [bench]);
    assert.deepEqual(data(), before);
    broken.add(id);
    fx.restore();
    assert.equal(props.benches.length, 0);
    assert.equal(space.solid(0, z, .1), false);
    assert.ok(data().every(i => i === 0));
    fx.dispose();
});

test('raspão, afastamento e contato fraco não quebram banco nem anunciam colisão', () => {
    const hits = [], broken = new Set(), damage = new Map();
    const { bench, space, fx } = setup(broken, damage, (...args) => hits.push(args));
    const z = warpZ(0, bench.z);
    const touch = (speed, dx, dz) => space.breakAt(-1.15, z, .3, speed, dx, dz);
    assert.ok(space.solid(-1.15, z, .3));
    for (const v of [[24, 0, 1], [20, -1, 0], [24, .1, 1], [5, 1, 0], [12, 0, 0], [NaN, 1, 0]]) {
        assert.equal(touch(...v), 0);
    }
    assert.equal(broken.size + damage.size + hits.length, 0);
    // A velocidade normal de uma aproximação 3:4 a 12 m/s é 7,2 m/s.
    assert.ok(touch(12, 3, 4) > 0);
    assert.equal(touch(12, 3, 4), 0);
    const [hit] = damage.values();
    assert.ok(Math.abs(hit.speed - 7.2) < 1e-6);
    assert.deepEqual([hit.dx, hit.dz], [.6, .8]);
    assert.deepEqual(hits, [['banco', 0, z, hit.speed]]);
    fx.restore();
    assert.equal(hits.length, 1);
});

function reboque(broken = new Set(), damage = new Map()) {
    const batch = Object.assign(Object.create(StaticBatch.prototype), {
        slices: new Map(), map: {}, material: new MeshBasicMaterial(),
        // Só o desenho do atlas depende de canvas. Manter rodas, carga e toldo reais.
        sign: (_, __, w, h) => P.box(w, h, .001, 0, 0, 0, 0xcccccc)
    });
    const cart = { x: 0, y: LAND_Y, z: -2.3, sells: 'bebida' };
    const neighbor = { ...cart, x: -6 };
    const props = { benches: [], bins: [], carts: [neighbor, cart] };
    batch.add(drinkCart(P, batch, quads, twoSided, 'Orla', HUES[0]), props.carts, { removable: true, day: true });
    const { root } = batch.build();
    const map = new SolidMap(-22);
    const fx = furniture(root, props, map, broken, damage);
    const space = createSpace(new Map([[sectorOf(0), { space: map }]]));
    const z = warpZ(0, cart.z);
    const strike = (v = 20) => space.breakAt(-.8, z + .3, .3, v, 1);
    const wreck = () => root.getObjectByName('reboque · avaria');
    return { cart, neighbor, z, root, space, map, fx, strike, wreck, broken, damage };
}

test('o reboque mantém a pintura e todas as peças no mesmo lote, sem alterar o vizinho', () => {
    const { cart, neighbor, strike, fx, wreck } = reboque();
    const indices = ({ range: r }) => r.index.array.slice(r.start, r.end);
    const before = indices(cart), other = indices(neighbor);
    assert.equal(strike(6), 0);
    assert.ok(strike() > 0);
    const r = cart.range, g = wreck().geometry;
    assert.ok(r.vertex > 0);
    assert.deepEqual(indices(neighbor), other);
    assert.ok(indices(cart).every(k => k === 0));
    assert.deepEqual(g.index.array, before.map(k => k - r.vertex));
    for (const key of ['color', 'aSurf', 'uv']) {
        const a = r.geometry.attributes[key];
        assert.deepEqual(g.attributes[key].array, a.array.slice(r.vertex * a.itemSize, (r.vertex + r.count) * a.itemSize));
    }
    const p = g.attributes.position;
    const centerX = name => {
        const { start, end } = r.joints.find(j => j.part === name);
        let x = 0;
        for (let i = start; i < end; i++) x += p.getX(i);
        return x / (end - start);
    };
    const original = p.array.slice();
    fx.update(0, .25);
    assert.notDeepEqual(p.array, original);
    fx.update(.25, 5);
    assert.equal(p.count, r.count);
    assert.ok(p.array.every(Number.isFinite) && g.attributes.normal.array.every(Number.isFinite));
    assert.ok(centerX('roda1') > centerX('roda-1') + .5);
    assert.ok(centerX('roda1') > centerX('toldo') + 1);
    const version = p.version;
    fx.update(6, 10);
    assert.equal(p.version, version);
    assert.ok(wreck().visible);
});

test('recarregar no meio do choque ou depois do repouso preserva posição e obstáculo', () => {
    const { strike, fx, z, map, wreck, broken, damage } = reboque();
    map.fill({ x0: 1.2, x1: 1.5, z0: z - 5, z1: z + 5 });
    assert.ok(strike() > 0);
    const [hit] = damage.values();
    assert.ok(Object.values(hit.stops).some(s => s < 1.5));
    const reload = () => reboque(new Set(broken), new Map(JSON.parse(JSON.stringify([...damage]))));
    fx.update(0, .2);
    const during = reload();
    for (let i = 0; i < 300; i++) fx.update(i / 60, 1 / 60);
    const resting = wreck().geometry.attributes.position.array;
    // A parede segura a carcaça alta na área que ela já ocupava.
    assert.ok(map.hit(0, z, .1));
    for (const copy of [during, reload()]) {
        assert.ok(copy.space.solid(0, z, .1));
        assert.deepEqual(copy.wreck().geometry.attributes.position.array, resting);
    }
    fx.restore();
    assert.deepEqual(wreck().geometry.attributes.position.array, resting);
});

test('o recolhimento noturno inclui o carrinho avariado e a troca de partida desfaz a quebra', () => {
    const { strike, fx, space, z, root, broken, damage, wreck } = reboque();
    space.night = true;
    fx.setNight(1);
    assert.equal(space.solid(0, z, .1), false);
    assert.equal(strike(), 0);
    space.night = false;
    fx.setNight(0);
    assert.ok(strike() > 0);
    fx.setNight(1);
    assert.equal(wreck().visible, false);
    fx.restore();
    assert.equal(wreck().visible, false);
    fx.setNight(0);
    assert.ok(wreck().visible);
    fx.restore();
    assert.equal(root.children.filter(m => m.name === wreck().name).length, 1);
    broken.clear();
    damage.clear();
    fx.restore();
    assert.equal(wreck(), undefined);
    assert.ok(space.solid(0, z, .1));
});

test('segundo choque empurra apenas a caixa e preserva as posições ao carregar', () => {
    const { strike, fx, z, map, space, cart, wreck, broken, damage } = reboque();
    strike();
    fx.update(0, 5);
    const positions = () => wreck().geometry.attributes.position.array;
    const before = positions().slice(), count = map.furniture.length;
    const x = 3;
    assert.ok(space.solid(x, z, .1));
    assert.ok(space.breakAt(x, z, .2, 9, 1));
    for (let i = 0; i < 80; i++) fx.update(0, 1 / 60);
    const [hit] = damage.values();
    assert.ok(hit.sx > 1.3 && hit.sx < 1.5 && hit.sz === 0);
    assert.equal(broken.size, 1);
    assert.equal(map.furniture.length, count);
    assert.ok(space.solid(x + hit.sx, z, .1));
    const after = positions().slice();
    assert.notDeepEqual(after, before);
    const { start, end } = cart.range.joints.find(j => j.part === 'fruta11');
    assert.deepEqual(after.slice(start * 3, end * 3), before.slice(start * 3, end * 3));
    fx.restore();
    assert.equal(map.furniture.length, count);
    assert.ok(positions().every((v, i) => Math.abs(v - after[i]) < .0001));
    broken.clear();
    damage.clear();
    fx.restore();
    assert.equal(map.furniture.length, count - 1);
    assert.equal(space.solid(x + hit.sx, z, .1), false);
});

test('o para-choque empurra a caixa que perde velocidade sem gravar o veículo na partida', () => {
    const { fx, space, z, damage, wreck } = reboque();
    const car = { x: -3.1, z, yaw: Math.PI / 2, wid: 1.75, len: 4.5 };
    assert.ok(space.breakAt(-1.4, z, .6, 13, 1, 0, car));
    for (let i = 0; i < 300; i++) {
        car.x = Math.min(.8, car.x + .13);
        fx.update(0, 1 / 60);
    }
    const [hit] = damage.values();
    assert.ok(hit.sx > 1);
    assert.ok(!Object.values(hit).includes(car));
    const pos = wreck().geometry.attributes.position.array;
    fx.restore();
    assert.deepEqual(wreck().geometry.attributes.position.array, pos);
});

test('o para-choque solta a carcaça na mesma posição em 30, 60, 120 e 240 Hz', () => {
    const at = hz => {
        const { fx, space, z, damage } = reboque();
        const car = { x: -3.1, z, yaw: Math.PI / 2, wid: 1.75, len: 4.5 };
        assert.ok(space.breakAt(-1.4, z, .6, 22.5, 1, 0, car));
        for (let i = 0; i < hz; i++) {
            car.x += 15 / hz;
            fx.update(0, 1 / hz);
        }
        const [hit] = damage.values();
        return [hit.sx, hit.sz];
    };
    const first = at(30);
    for (const hz of [60, 120, 240]) {
        const [x, z] = at(hz);
        assert.ok(Math.hypot(x - first[0], z - first[1]) < .001, hz + ' Hz');
    }
});

test('a borda da caixa para antes da parede mesmo quando o centro passaria livre', () => {
    for (const wall of [2, 3]) {
        const { strike, map, z, fx, cart, damage, wreck } = reboque();
        map.fill({ x0: wall, x1: wall + .25, z0: z - 5, z1: z + 5 });
        strike();
        fx.update(0, 5);
        const [hit] = damage.values();
        assert.ok(hit.stops.base < wall);
        const p = wreck().geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
            if (cart.range.joints.some(j => i >= j.start && i < j.end)) continue;
            assert.ok(p.getX(i) < wall, p.getX(i) + ' atravessou parede em ' + wall);
        }
    }
});

test('o balcão quebra só as garrafas perto da chapa atingida em um golpe forte', () => {
    function gap(speed, k) {
        const { fx, z, cart, space, wreck } = reboque();
        assert.ok(space.breakAt(-.9, z - .62, .2, speed, 0, 1));
        fx.update(0, 5);
        const p = wreck().geometry.attributes.position;
        const positions = ['0','1','2'].map(s => {
            const { start, end } = cart.range.joints.find(j => j.part === 'vidro' + k + '/' + s);
            let x = 0, z = 0;
            for (let i = start; i < end; i++) { x += p.getX(i); z += p.getZ(i); }
            return [x / (end - start), z / (end - start)];
        });
        const [[a,b],[c,d]] = positions;
        return Math.hypot(c - a, d - b);
    }
    assert.ok(gap(13, 0) < .09);
    assert.ok(gap(19, 0) > .1);
    assert.ok(gap(19, 10) < .09);
});

test('descartar a avaria mais antiga remove a caixa da grade e libera a geometria', () => {
    const { strike, fx, z, wreck, space, damage } = reboque();
    strike();
    fx.update(0, 5);
    let removed = 0;
    wreck().geometry.addEventListener('dispose', () => removed++);
    assert.ok(space.solid(3, z, .2));
    damage.delete(damage.keys().next().value);
    fx.update(0, 1 / 60);
    assert.equal(wreck(), undefined);
    assert.equal(space.solid(3, z, .2), false);
    assert.equal(removed, 1);
    fx.restore();
    assert.equal(removed, 1);
});

test('repetidos empurrões na emenda do setor não levam a caixa para fora da grade', () => {
    const map = new SolidMap(-175.75);
    assert.equal(map.hard(map.x1 - .5, 0, .2), false);
    assert.equal(map.hard(map.x1 - .5, 0, .75), true);
    assert.equal(map.hard(map.x0 + .4, 0, .6), true);
});

test('o corte dos lotes pequenos preserva a malha única e peças inteiras em cada direção', () => {
    const batch = Object.assign(Object.create(StaticBatch.prototype), {
        slices: new Map(), map: {}, material: new MeshBasicMaterial()
    });
    const bins = Array.from({ length: 80 }, (_, i) => ({ x: ((37 * i) % 80) * 2, y: 0, z: -3 }));
    batch.add([P.box(.5, .5, .5, 0, .3, 0, 0xff0000), P.box(.6, .1, .6, 0, .6, 0, 0xeeeeee)], bins,
        { real: true, removable: true, small: true });
    const lot = batch.build();
    assert.equal(lot.root.children.length, 1);
    const mesh = lot.root.children[0], g = mesh.geometry, original = g.index.array.slice();
    function view(x, y = 2) {
        lot.update(0, 1 / 60, { camera: { position: { x, y, z: -3 } }, focus: { x }, shadow: 0 });
        const { start, count } = g.drawRange;
        for (const b of bins) {
            assert.equal(b.range.end - b.range.start, 72);
            if (Math.abs(b.x - x) < 105) assert.ok(b.range.start >= start && b.range.end <= start + count);
            else assert.ok(b.range.start >= start + count || b.range.end <= start ||
                (b.range.start >= start && b.range.end <= start + count));
        }
        return [start, count];
    }
    assert.ok(view(0)[1] < original.length);
    assert.ok(view(158)[0] > 0);
    assert.deepEqual(view(80), [0, original.length]);
    assert.deepEqual(view(0, 35), [0, original.length]);
    assert.deepEqual(g.index.array, original);
});
