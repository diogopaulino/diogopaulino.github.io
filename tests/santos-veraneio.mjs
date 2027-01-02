import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { MeshBasicMaterial, OrthographicCamera } = await import('three');
const { beachAttendance, summerCamps } = await import('../labs/santos-orla-3d/src/veraneio.js');
const { familyTent, coolerBox, HUES } = await import('../labs/santos-orla-3d/src/areia.js');
const { CANALS, PLATFORMS, SECTOR, SECTOR_COUNT, SECTOR_ORIGIN, WORLD_EAST, ZONES, groundY, hasSand, sectorOf, warpZ, worldShore } = await import('../labs/santos-orla-3d/src/config.js');
const { StaticBatch } = await import('../labs/santos-orla-3d/src/batch.js');
const { P, quads, twoSided } = await import('../labs/santos-orla-3d/src/props.js');
const { furniture } = await import('../labs/santos-orla-3d/src/quebra.js');
const { DAY, SolidMap, createSpace } = await import('../labs/santos-orla-3d/src/space.js');

test('lotação da areia acompanha manhã, crepúsculo e chuva, inclusive na virada do relógio', () => {
    const dry = h => beachAttendance(h, 0, 0);
    assert.equal(dry(14), 1);
    assert.equal(dry(14 + 24), 1);
    assert.equal(dry(14 - 24), 1);
    assert.ok(0 < dry(7) && dry(7) < dry(9) && dry(9) < dry(11));
    assert.ok(1 > dry(17) && dry(17) > dry(18) && dry(18) > dry(19));
    assert.equal(dry(22), 0);
    assert.equal(beachAttendance(13, 1, 0), 0);
    assert.ok(beachAttendance(13, .25, 0) > beachAttendance(13, .5, 0));
    assert.ok(beachAttendance(13, 0, .35) > beachAttendance(13, 0, 1));
    assert.ok(beachAttendance(13, 0, 1) < .2);
});

const x0 = -1408, x1 = -1232, open = () => true;
const camps = quality => summerCamps(x0, x1, open, [], [], quality);
const apart = (a, b) => Math.hypot(a.x - b.x, warpZ(a.x, a.z) - warpZ(b.x, b.z));

test('as famílias conservam o lugar ao recarregar o trecho e ao aumentar a qualidade', () => {
    const low = camps('low'), high = camps('high');
    assert.ok(low.length >= 75 && high.length > low.length);
    assert.ok(low.filter(c => c.tent).length >= 7);
    assert.deepEqual(low, camps('low'));
    assert.deepEqual(low, high.slice(0, low.length));
    for (const [i, c] of high.entries()) {
        assert.ok(c.x - c.radius > x0 && c.x + c.radius < x1);
        assert.equal(c.chairs.filter(p => p.lead).length, 1);
        if (c.tent) assert.equal(c.chairs.length, 3);
        for (const item of [c, ...c.chairs, ...(c.box ? [c.box] : [])]) {
            assert.equal(item.y, groundY(item.x, item.z));
            assert.ok(worldShore(item.x) - warpZ(item.x, item.z) > 8);
        }
        for (let j = 0; j < i; j++) assert.ok(apart(c, high[j]) >= c.radius + high[j].radius);
    }
});

test('espaço livre para carrinhos, grupos preexistentes, canais e jogos', () => {
    const [group, cart] = camps('low');
    const list = summerCamps(x0, x1, x => x < -1300, [{ ...group, r: 3 }], [cart], 'low');
    assert.ok(list.length > 10);
    for (const camp of list) {
        assert.ok(camp.x + camp.radius < -1300);
        assert.ok(apart(camp, group) >= 3 + camp.radius);
        assert.ok(apart(camp, cart) >= 2.5 + camp.radius);
    }
    assert.equal(summerCamps(x0, x1, () => false, [], [], 'low').length, 0);
});

test('os grupos cabem na faixa seca, inclusive nas curvas e nos trechos estreitos da orla', () => {
    const dry = (x, z) => hasSand(x) && z > ZONES.sandTop && worldShore(x) - warpZ(x, z) > 9
        && !CANALS.some(c => Math.abs(x - c.x) < c.width / 2 + 4)
        && !PLATFORMS.some(p => x > p.x0 - 3 && x < p.x1 + 3);
    let populated = 0;
    for (let i = 0; i < SECTOR_COUNT; i++) {
        const x = SECTOR_ORIGIN + SECTOR * i;
        const list = summerCamps(x, Math.min(x + SECTOR, WORLD_EAST), dry, [], [], 'high');
        if (list.length) populated++;
        for (const c of list) {
            for (const p of c.chairs) assert.ok(dry(p.x, p.z) && Number.isFinite(p.y));
            if (c.box) assert.ok(dry(c.box.x, c.box.z) && Number.isFinite(c.box.y));
        }
    }
    assert.ok(populated > 20 && populated < SECTOR_COUNT);
});

function mockBatch() {
    return Object.assign(Object.create(StaticBatch.prototype), { slices: new Map(), map: {}, material: new MeshBasicMaterial() });
}

test('gazebo dá passagem no meio, bloqueia nos pés e libera a areia quando recolhido', () => {
    const batch = mockBatch();
    const tent = camps('low').find(c => c.tent);
    const { x, y } = tent, z = warpZ(x, tent.z);
    batch.add(familyTent(P, quads, twoSided, HUES.length - 1), [{ x, y, z }], { day: true, real: true });
    const fixed = batch.build(), map = new SolidMap(x0);
    for (const mesh of fixed.root.children) {
        assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
        assert.equal(mesh.userData.day, true);
        map.on(DAY, () => [...map.scan(mesh)]);
    }
    const space = createSpace(new Map([[sectorOf(x), { space: map }]]));
    for (const dx of [-1.45, 1.45]) for (const dz of [-1.45, 1.45]) {
        assert.ok(space.solid(x + dx, z + dz, .2));
    }
    assert.ok(!space.solid(x, z, .3));
    space.night = true;
    fixed.setNight(1);
    assert.ok(fixed.root.children.every(m => !m.visible));
    assert.ok(!space.solid(x - 1.45, z - 1.45, .2));
});

test('luz e câmera recortam faixas diferentes sem perder colisões nem dividir uma cadeira', () => {
    const batch = mockBatch();
    const chairs = Array.from({ length: 90 }, (_, i) => ({ x: 2 * i, y: 0, z: 0 }));
    batch.add([P.box(.48, .5, .5, 0, .3, 0, 0xff0000), P.box(.6, .1, .6, 0, .6, 0, 0xeeeeee)], chairs,
        { day: true, real: true, removable: true, small: true });
    const fixed = batch.build(), mesh = fixed.root.children[0], g = mesh.geometry;
    const view = x => {
        const c = new OrthographicCamera(-10, 10, 3, -3, .1, 20);
        c.position.set(x, 0, 10);
        c.updateMatrixWorld();
        return c;
    };
    const camera = view(35), sun = view(106);
    fixed.update(0, 1 / 60, { camera, focus: { x: 50 }, shadow: 45 });
    const before = { ...g.drawRange };
    const covers = i => chairs[i].range.start >= g.drawRange.start && chairs[i].range.end <= g.drawRange.start + g.drawRange.count;
    assert.ok(covers(18) && covers(52));
    mesh.onBeforeRender(null, null, camera);
    assert.ok(covers(18) && !covers(52));
    mesh.onAfterRender();
    assert.deepEqual(g.drawRange, before);
    mesh.onBeforeShadow(null, null, camera, sun);
    assert.ok(!covers(18) && covers(52));
    mesh.onAfterShadow();
    assert.deepEqual(g.drawRange, before);
    mesh.onBeforeRender(null, null, view(-30));
    assert.equal(g.drawRange.count, 0);
    mesh.onAfterRender();
    assert.deepEqual(g.drawRange, before);
});

test('atingir a tampa desloca a caixa junto, sem atravessar o chão, e a restauração repõe as duas', () => {
    const batch = mockBatch();
    const { body, lid } = coolerBox(P, quads);
    const item = camps('low').find(c => c.box).box;
    const cover = { ...item }, cooler = { ...item, color: 0x142896, extra: [cover] };
    const opts = { day: true, removable: true, small: true };
    batch.add(body, [cooler], opts);
    batch.add(lid, [cover], opts);
    const fixed = batch.build(), map = new SolidMap(x0);
    const broken = new Set();
    const props = { benches: [], bins: [], coolers: [cooler] };
    const fx = furniture(fixed.root, props, map, broken);
    const { x, z } = cooler;
    assert.ok(cover.range.strike(x, warpZ(x, z), 0, 1));
    assert.equal(props.coolers.length, 0);
    assert.equal(broken.size, 1);
    for (let i = 0; i < 75; i++) fx.update(i / 60, 1 / 60);
    const parts = fixed.root.children.filter(m => m.userData.fallen);
    assert.equal(parts.length, 2);
    assert.ok(parts[0].position.equals(parts[1].position));
    assert.ok(parts[0].quaternion.equals(parts[1].quaternion));
    assert.ok(parts[0].position.y >= cooler.y - .02);
    broken.clear();
    fx.restore();
    assert.equal(props.coolers[0], cooler);
    assert.ok(parts.every(m => m.parent === null));
    fx.dispose();
});
