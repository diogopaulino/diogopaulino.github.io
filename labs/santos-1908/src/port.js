/**
 * port — cais do café (P01–P08): muralha de cantaria com limo até a maré alta, faixa de
 * paralelepípedo com desvios embutidos, armazéns de tijolo numerados (o 14 diante do Kasato,
 * D06), guindastes a vapor (P05), sacas de 60 kg, carga miúda, cabeços, lampiões a gás,
 * chatas, vagões, prancha de desembarque e amarras.
 */
import * as THREE from 'three';
import { fbm2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { LAYOUT } from './config.js';
import { Batch, box, rbox, lathe, bar, gableRoof, P } from './kit.js';
import { spread, prism, shade, archPath, wall } from './shapes.js';
import { DOOR, warehouseParts, doorLeaves } from './warehouse.js';
import { createCranes } from './crane.js';
import { stack, placeSacks, loadProps, placeProps } from './cargo.js';
import { placeWagons, dressYard, lighterParts, LIGHTER } from './yard.js';
import { createMoorings } from './mooring.js';

const Y = LAYOUT.quayY;
export const WAREHOUSES = [-3, -2, -1, 0, 1, 2, 3].map((i) => ({ z: i * (LAYOUT.whLen + LAYOUT.whGap), number: 14 + i }));
/** dir: lado (±z) da pilha no cais; shipHook: altura do gato ao arriar (porão da chata ou do vapor). */
const CRANES = [
    { z: -128, dir: -1, off: 12, shipHook: 2.6, barge: true },
    { z: -84, dir: 1, off: 47, shipHook: 2.6, barge: true },
    { z: 121, dir: -1, off: 70, shipHook: 5.4 },
    { z: 176, dir: 1, off: 30, shipHook: 5.4 },
    { z: 232, dir: 1, off: 3, shipHook: 2.6, barge: true }
];
const PILE = { x: 9.15, dz: 9.6 };

/** Calçamento: ondula poucos centímetros, escurece junto às paredes e nos trilhos de roda. */
function paving(z0, z1, tier) {
    const x0 = 1.4;
    const x1 = 48;
    const nx = { low: 12, medium: 24, high: 36 }[tier];
    const nz = Math.round((z1 - z0) / { low: 14, medium: 6, high: 4 }[tier]);
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, Y, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        if (x > x0 + 0.1 && x < 23) p.setY(i, Y - 0.05 * fbm2(x * 0.21, p.getZ(i) * 0.17, 3, 0, 5));
    }
    g.computeVertexNormals();
    return shade(g, 0xd9d2c4, (x, y, z) => {
        const wheels = Math.exp(-(((x - 16.4) / 0.35) ** 2)) + Math.exp(-(((x - 18) / 0.35) ** 2));
        const indoors = x > 24.3 && x < 45.7 ? 0.4 : 1;
        return indoors * (0.8 + 0.34 * fbm2(x * 0.06, z * 0.05, 4, 0, 9)) * (1 - 0.16 * wheels) * (1 - 0.28 * Math.exp(-Math.abs(x - 23.6) / 0.7));
    });
}

/** Armazém de Bagagem / guarda-moria (P07) na ponta SE: bloco baixo de alvenaria, telha de barro. */
function baggageHall(bt, x, z) {
    const w = 16;
    const l = 30;
    const h = 6.2;
    const holes = [];
    for (let i = 0; i < 6; i++) holes.push(archPath(i % 2 ? 1.5 : 2.2, i % 2 ? 2.4 : 3.6, 0.5, 8, -12.5 + i * 5, i % 2 ? 1.3 : 0));
    const outline = [[-l / 2, 0], [l / 2, 0], [l / 2, h], [-l / 2, h]];
    for (const s of [-1, 1]) {
        const g = wall(outline, holes, 0.45);
        bt.add('plaster', (s < 0 ? g.rotateY(-Math.PI / 2).translate(x - w / 2 + 0.45, Y, z) : g.rotateY(Math.PI / 2).translate(x + w / 2 - 0.45, Y, z)), 0xe2d2b0, 3);
        for (let i = 0; i < 6; i++) bt.add('woodDark', box(0.08, i % 2 ? 2.4 : 3.6, i % 2 ? 1.5 : 2.2, x + s * (w / 2 - 0.32), Y + (i % 2 ? 1.3 : 0), z - 12.5 + i * 5), 0x4d6a58, 2);
        bt.add('plaster', box(w, h, 0.45, x, Y, z + s * (l / 2 - 0.22)), 0xe2d2b0, 3);
        bt.add('plaster', box(w + 0.5, 0.4, 0.5, x, Y + h - 0.35, z + s * (l / 2)), 0xf0e6d0, 3);
        bt.add('plaster', box(0.5, 0.4, l + 0.5, x + s * (w / 2), Y + h - 0.35, z), 0xf0e6d0, 3);
        bt.add('ashlar', box(0.2, 0.9, l + 0.2, x + s * (w / 2), Y, z), 0xcfc8ba, 2);
    }
    const g = gableRoof(w, l, 3.4, 0.7);
    bt.add('roofOld', g.roof.translate(x, Y + h, z), 0xffffff, 2);
    bt.add('plaster', g.gables.translate(x, Y + h, z), 0xe2d2b0, 3);
}

/** Números dos armazéns num só atlas, uma malha para todas as placas. */
function numbers(scene) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    WAREHOUSES.forEach((w, i) => {
        const x = (i % 4) * 256;
        const y = Math.floor(i / 4) * 256;
        g.fillStyle = '#e6dfca';
        g.fillRect(x, y, 256, 256);
        g.strokeStyle = g.fillStyle = '#22201c';
        g.lineWidth = 7;
        g.strokeRect(x + 12, y + 12, 232, 232);
        g.font = '600 40px Georgia, serif';
        g.fillText('ARMAZÉM', x + 128, y + 62);
        g.font = 'bold 128px Georgia, serif';
        g.fillText(String(w.number), x + 128, y + 158);
    });
    const rnd = seeded(5);
    for (let i = 0; i < 700; i++) {
        g.fillStyle = `rgba(${rnd() < 0.5 ? '90,60,35' : '230,224,206'},${rnd() * 0.35})`;
        g.fillRect(rnd() * 1024, rnd() * 512, 1 + rnd() * 3, 2 + rnd() * 14);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const pos = [];
    const uv = [];
    const idx = [];
    const plate = (i, x, y, z, ry, s) => {
        const u = (i % 4) / 4;
        const v = 1 - Math.floor(i / 4) / 2;
        const cx = Math.cos(ry) * s;
        const cz = -Math.sin(ry) * s;
        const n = pos.length / 3;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            pos.push(x + a * cx, y + b * s, z + a * cz);
            uv.push(u + (a + 1) / 8, v - (1 - b) / 4);
        }
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    WAREHOUSES.forEach((w, i) => {
        plate(i, LAYOUT.whX0 - 0.16, Y + 6.75, w.z, -Math.PI / 2, 0.72);
        plate(i, LAYOUT.whX1 + 0.16, Y + 6.75, w.z, Math.PI / 2, 0.72);
        for (const s of [-1, 1]) plate(i, (LAYOUT.whX0 + LAYOUT.whX1) / 2, Y + 9.6, w.z + s * (LAYOUT.whLen / 2 + 0.42), s > 0 ? 0 : Math.PI, 1.05);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.75 }));
    m.name = 'placas';
    m.receiveShadow = true;
    scene.add(m);
}

export async function createPort(ctx, world, modules) {
    const { scene, mats, quality, tier, smoke } = ctx;
    const low = tier === 'low';
    const { quayZ0: z0, quayZ1: z1 } = LAYOUT;
    const len = z1 - z0;
    const zm = (z0 + z1) / 2;
    const rnd = seeded(14);
    const bt = new Batch(mats);

    // ---------- muralha, coroamento, pavimento ----------
    bt.add('quayWall', box(1.4, 9.4, len, 0.7, Y - 9.4, zm), 0xc9c1b1, 2.6);
    bt.add('quayWall', box(48, 9.4, 1.4, 24, Y - 9.4, z0 - 0.7), 0xc9c1b1, 2.6);
    // capeamento: pedras de 2,4 m com junta aberta e cota de cada uma um pouco diferente
    for (let z = z0; z < z1 - 0.1; z += 2.4) bt.add('ashlar', prism([[-0.04, -0.3], [1.48, -0.3], [1.48, 0.26], [1.44, 0.3], [0.02, 0.3], [-0.04, 0.24]], z + 0.015, z + 2.385).translate(0, Y + (rnd() - 0.5) * 0.018, 0), [0xe2dccf, 0xd3ccbd, 0xece6d8, 0xc8c1b3][Math.floor(rnd() * 4)], 2.6);
    bt.add('cobble', paving(z0, z1, tier), 0xffffff, 2.6);

    // trilhos embutidos (bitola larga de 1,60 m da SPR, P08) e caminho de rolamento dos guindastes
    const railProfile = [[-0.035, -0.06], [0.035, -0.06], [0.035, 0.018], [0.022, 0.03], [-0.022, 0.03], [-0.035, 0.018]];
    const line = (x, a, b, c) => {
        bt.add('iron', prism(railProfile, a, b).translate(x, Y, 0), c);
        bt.add('iron', box(0.07, 0.012, b - a, x + 0.075, Y - 0.004, (a + b) / 2), 0x17140f);
    };
    for (const cx of [5.1, 11.2]) for (const s of [-0.8, 0.8]) line(cx + s, z0 + 10, z1 - 10, 0x8d857a);
    for (const cx of [2.6, 7.6]) line(cx, z0 + 40, z1 - 40, 0x6d665d);

    // ---------- armazéns ----------
    spread(warehouseParts(mats, tier), WAREHOUSES.map((w) => ({ x: LAYOUT.whX0, y: Y, z: w.z })), scene, { name: 'armazem' });
    const GREEN = [0x5a7262, 0x546a5c, 0x647a68];
    for (const w of WAREHOUSES) {
        DOOR.z.forEach((dz, i) => {
            const open = w.number === 17 ? 0 : [1, 0.55, 1, 0.8][(i + w.number) % 4];
            doorLeaves(bt, LAYOUT.whX0, Y, w.z + dz, -1, open, GREEN[w.number % 3]);
            doorLeaves(bt, LAYOUT.whX0, Y, w.z + dz, 1, (i + w.number) % 3 === 0 ? 0.9 : 0, GREEN[w.number % 3]);
        });
    }
    baggageHall(bt, 34, -300);
    numbers(scene);

    // ---------- defensas, cabeços, lampiões ----------
    const one = (key, geo, color, uv) => { const b = new Batch(mats); b.add(key, geo, color, uv); return b; };
    const fend = [];
    const boll = [];
    for (let z = z0 + 4; z < z1; z += 7) fend.push({ x: -0.16, y: Y - 4.6, z, rz: (rnd() - 0.5) * 0.02 });
    for (let z = z0 + 9; z < z1; z += 18) boll.push({ x: 0.85, y: Y + 0.28, z });
    const f = one('woodDark', shade(rbox(0.34, 4.8, 0.36, 0, 0, 0, 0.05), 0xb09a80, (x, y) => 0.3 + 0.7 * smoothstep(2.6, 4.2, y)), 0xffffff, 1.8);
    f.add('iron', box(0.38, 0.09, 0.42, 0, 4.3, 0), 0x3a2c22);
    f.add('iron', box(0.38, 0.09, 0.42, 0, 3.1, 0), 0x32261e);
    spread(f, fend, scene, { name: 'defensa', cast: false });
    // cabeço de ferro fundido: topo polido pelas amarras
    spread(one('iron', shade(lathe([[0.42, 0], [0.42, 0.05], [0.3, 0.1], [0.24, 0.3], [0.24, 0.48], [0.34, 0.62], [0.37, 0.72], [0.31, 0.82], [0.14, 0.88], [0, 0.89]], low ? 10 : 20), 0x3a3834, (x, y) => 0.75 + 0.7 * smoothstep(0.35, 0.8, y))), boll, scene, { name: 'cabeco' });

    const lamps = [];
    for (let z = z0 + 30; z < z1; z += 37) lamps.push({ x: 22.4, y: Y, z });
    const post = one('iron', lathe([[0.24, 0], [0.24, 0.12], [0.17, 0.2], [0.15, 0.7], [0.1, 0.82], [0.075, 1], [0.06, 3], [0.1, 3.06], [0.05, 3.14], [0.05, 3.35], [0.13, 3.5]], 10), 0x2e4238);
    for (const s of [-1, 1]) post.add('iron', bar(P(0, 2.95, 0), P(s * 0.32, 2.95, 0), 0.018, 5), 0x2e4238);
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        post.add('iron', bar(P(Math.cos(a) * 0.13, 3.5, Math.sin(a) * 0.13), P(Math.cos(a) * 0.24, 4.02, Math.sin(a) * 0.24), 0.012, 4), 0x24332c);
    }
    post.add('iron', lathe([[0.26, 4.02], [0.27, 4.05], [0.12, 4.28], [0.05, 4.32], [0.05, 4.4], [0, 4.44]], 4).rotateY(0), 0x24332c);
    post.add('glass', lathe([[0.115, 3.51], [0.225, 4.01]], 4), 0xaeb4ae);
    post.add('glow', lathe([[0, 3.55], [0.03, 3.58], [0.035, 3.72], [0, 3.8]], 6), 0xffffff);
    spread(post, lamps, scene, { name: 'lampiao' });

    // ---------- carga ----------
    const sacks = [];
    const hero = (x, z) => x < 23 && z > -128 && z < 20;
    const room = () => sacks.length < quality.sacks;
    const pile = (cx, cz, nx, nz, layers, ry = 0, o) => { if (room()) sacks.push(...stack(rnd, cx, Y, cz, nx, nz, layers, ry, o)); };
    for (const c of CRANES) pile(PILE.x, c.z + c.dir * PILE.dz, 2, 4, 3, 0.05, { taper: 0 });
    pile(8.7, -66.5, 3, 5, 6, 0.06);
    pile(8.6, 5, 3, 4, 5, -0.05);
    pile(9.1, 149.4, 3, 5, 6, -0.08);
    for (const w of [WAREHOUSES[2], WAREHOUSES[3], WAREHOUSES[1], WAREHOUSES[4], WAREHOUSES[5], WAREHOUSES[0], WAREHOUSES[6]]) {
        DOOR.z.forEach((dz, i) => {
            if ((i + w.number) % 4 === 3) return;
            pile(20.9, w.z + dz + 4.4, 3, 4, 4 + Math.floor(rnd() * 3), Math.PI / 2 + (rnd() - 0.5) * 0.12);
        });
        // fundo dos armazéns: pilhas altas na penumbra
        for (const dz of DOOR.z) pile(30.5, w.z + dz + (rnd() - 0.5), 4, 4, 8, 0, { taper: 0, dark: () => 0.34 });
    }

    const barrels = [];
    const crates = [];
    const baskets = [];
    const buckets = [];
    const free = (x, z) => !sacks.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 1);
    for (let i = 0; i < (low ? 20 : 48); i++) {
        const z = z0 + 40 + rnd() * (len - 100);
        const x = 19.3 + rnd() * 2.6;
        const n = 1 + Math.floor(rnd() * 4);
        const kind = rnd();
        for (let k = 0; k < n; k++) {
            const zz = z + k * (kind < 0.45 ? 0.84 : 1.02);
            if (!free(x, zz)) continue;
            if (kind < 0.45) {
                barrels.push({ x: x + rnd() * 0.12, y: Y, z: zz, ry: rnd() * 6, s: 0.95 + rnd() * 0.12, c: [0xc8d0cc, 0xb4bcb6, 0xa2a8a0][k % 3] });
                if (k && rnd() < 0.3) barrels.push({ x: x + 0.05, y: Y + 0.86, z: zz - 0.42, ry: rnd() * 6 });
            } else if (kind < 0.85) {
                const s = 1.1 + rnd() * 0.35;
                const layers = 1 + Math.floor(rnd() * 3);
                for (let l = 0; l < layers; l++) crates.push({ x: x + (rnd() - 0.5) * 0.08, y: Y + l * 0.35 * s, z: zz, ry: Math.PI / 2 + (rnd() - 0.5) * 0.16, s, c: [0xd2dcd6, 0xbcc6be, 0xe0e6dc][l % 3] });
            } else {
                baskets.push({ x: x + rnd() * 0.3, y: Y, z: zz, ry: rnd() * 6, s: 1.5 + rnd() * 0.5 });
                if (rnd() < 0.5) buckets.push({ x: x - 0.7, y: Y, z: zz + 0.2, ry: rnd() * 6 });
            }
        }
    }

    // ---------- guindastes, chatas, vagões, miudezas ----------
    const cranes = createCranes(ctx, CRANES);
    const barges = CRANES.filter((c) => c.barge).map((c) => ({ x: -5.2, y: 0, z: c.z + c.dir * 1.2, ry: 0 }));
    const bargeMesh = spread(lighterParts(mats), barges, scene, { name: 'chata', dynamic: true });
    const flats = placeWagons(ctx).flat;
    for (const [i, w] of flats.entries()) if (i % 2 === 0 && room()) for (const s of stack(rnd, w.x, Y + 1.22, w.z, 2, 9, 3, 0, { taper: 0 })) sacks.push(s);
    dressYard(ctx, bt, rnd);

    // sacas dentro das chatas acompanham o balanço: malha própria, filha de um grupo por chata
    const bargeSacks = barges.map((b, i) => {
        const g = new THREE.Group();
        g.position.set(b.x, 0, b.z);
        scene.add(g);
        placeSacks({ ...ctx, scene: g }, stack(rnd, 0, LIGHTER.hold + 0.05, -1.4 + i, 4, 18, 2 + (i % 2), 0, { taper: 0 }), () => false);
        return g;
    });
    placeSacks(ctx, sacks, hero);
    const port = bt.build(null, { name: 'cais' });
    scene.add(port);

    if (!low) for (const i of [0, 1, 3]) {
        smoke.add({
            n: Math.round(quality.smoke * 0.14), life: 6, at: (tb, t, out) => { cranes.stackAt(i, tb, out); }, rise: 1.8, jet: [0, 2.4, 0],
            r0: 0.22, grow: 0.6, alpha: 0.3, tone: [0.7, 0.7, 0.7], thin: 0.8, seed: 21 + i,
            gate: (tb) => Math.max(0, Math.sin(tb * 0.7 + i * 2)) ** 2
        });
    }
    const operators = cranes.list.map((c, i) => {
        const who = ctx.crowd.add(i % 2 ? 'ba5' : 'ba3', ['drive']);
        return Object.assign(who, { x: 0.35, y: 0.36, z: 0.15, yaw: 0, parent: c.operator });
    });

    const moorings = createMoorings(ctx, modules.find((m) => m.name === 'kasato'));
    const props = await loadProps(ctx);
    placeProps(ctx, props.wine_barrel_01, barrels, { name: 'barris' });
    placeProps(ctx, props.wooden_crate_01, crates, { name: 'caixotes' });
    placeProps(ctx, props.wicker_basket_01, baskets, { name: 'cestos' });
    placeProps(ctx, props.wooden_bucket_01, buckets, { name: 'baldes' });

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const unit = new THREE.Vector3(1, 1, 1);
    return {
        cranes,
        update(t) {
            cranes.update(t);
            operators.forEach((who, i) => { who.time = t + i * 3; });
            barges.forEach((b, i) => {
                const y = world.ocean.heightAt(b.x, b.z, t, 0.25) * 0.7;
                q.setFromEuler(e.set(Math.sin(t * 0.5 + i) * 0.006, 0, Math.sin(t * 0.62 + i * 2) * 0.014));
                m.compose(v.set(b.x, y, b.z), q, unit);
                for (const im of bargeMesh) im.setMatrixAt(i, m);
                bargeSacks[i].position.y = y;
                bargeSacks[i].quaternion.copy(q);
            });
            for (const im of bargeMesh) im.instanceMatrix.needsUpdate = true;
            moorings.update(t);
        }
    };
}
