/**
 * Jardins da orla (os maiores jardins de praia do mundo, 5.335 m · Guinness):
 * palmeiras-imperiais em alameda no calçadão e no canteiro central, amendoeiras
 * (chapéu-de-sol) no gramado, oitis na calçada dos prédios, ipês amarelos e rosas,
 * coqueiros inclinados no alto da areia e canteiros ornamentais floridos dentro das
 * bordaduras brancas ao longo dos caminhos sinuosos.
 */
import * as THREE from 'three';
import { createPalmKit, createTreeKit, createShrubKit, instanceKit } from '../../shared/gfx/flora.js';
import { seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y, GARDEN_KEEPOUT, PLATFORMS, groundY } from './config.js';
import { gardenPathA, gardenPathB, X_WEST, X_EAST } from './terrain.js';
import { kioskSpots, postoSpots, KIOSK_Z } from './props.js';

export function createGarden(quality, terrain) {
    const root = new THREE.Group();
    root.name = 'garden';
    const rnd = seeded(0x6a2d);
    const cross = terrain?.crossPaths || [];
    const flowerBeds = terrain?.flowerBeds || [];

    const inCanal = (x, m = 2) => CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + m);
    const kiosks = kioskSpots(terrain?.openings || []);
    const keepout = (x, z, m) => GARDEN_KEEPOUT.some((k) => (k.r
        ? (x - k.x) ** 2 + (z - k.z) ** 2 < (k.r + m) ** 2
        : x > k.x0 - m && x < k.x1 + m && z > k.z0 - m && z < k.z1 + m));
    const postos = postoSpots();
    const inBed = (x, z, m = 0.6) => flowerBeds.some((b) => Math.hypot((x - b.x) / (b.rx + m), (z - b.z) / (b.rz + m)) < 1);
    const free = (x, z, m = 2.2) => !inCanal(x, m) && !keepout(x, z, m)
        && !postos.some((p) => Math.abs(x - p.x) < 5.5 + m && z > p.z - 4.5 - m)
        && !kiosks.some((kx) => Math.abs(x - kx) < 9 + m && z > KIOSK_Z - 9 - m)
        && Math.abs(z - gardenPathA(x)) > m && Math.abs(z - gardenPathB(x)) > m
        && !cross.some((cx) => Math.abs(x - cx) < m + 0.6);

    const facadeView = (x) => Math.abs(x - 86) < 7.5 || Math.abs(x + 18) < 6.5;
    const fronds = quality.id === 'high' ? 21 : quality.id === 'low' ? 13 : 16;
    const kits = {
        imperial: [createPalmKit({ kind: 'imperial', fronds, seed: 1 }), createPalmKit({ kind: 'imperial', fronds, seed: 2 })],
        coco: [createPalmKit({ kind: 'coco', seed: 3 }), createPalmKit({ kind: 'coco', seed: 4 })],
        amendoeira: [createTreeKit({ kind: 'amendoeira', seed: 1 }), createTreeKit({ kind: 'amendoeira', seed: 2 }), createTreeKit({ kind: 'amendoeira', seed: 5 })],
        round: [createTreeKit({ kind: 'round', seed: 3 }), createTreeKit({ kind: 'round', seed: 6 })],
        ipe: [createTreeKit({ kind: 'ipe', seed: 4 }), createTreeKit({ kind: 'ipe', seed: 7, flowerColor: '#eb6da8' })],
        shrub: [
            createShrubKit({ seed: 1, hue: 112 }),
            createShrubKit({ seed: 2, flowers: 42, flowerColor: '#e63956', hue: 108 }),
            createShrubKit({ seed: 3, flowers: 42, flowerColor: '#f6cf38', hue: 104 }),
            createShrubKit({ seed: 4, flowers: 36, flowerColor: '#faf6ee', hue: 118 })
        ]
    };
    const lists = {};
    const put = (kind, variant, pl) => {
        const key = `${kind}:${variant % kits[kind].length}`;
        (lists[key] ||= { kit: kits[kind][variant % kits[kind].length], items: [] }).items.push(pl);
    };
    const taken = [];
    const farFrom = (x, z, d) => taken.every((t) => (t.x - x) ** 2 + (t.z - z) ** 2 > d * d);

    const palmStep = quality.palms >= 240 ? 11 : quality.palms >= 160 ? 14 : 18;

    // Alameda de palmeiras-imperiais: borda do calçadão, passeio da praia e canteiro central
    let i = 0;
    for (let x = X_WEST + 8; x < X_EAST - 4; x += palmStep) {
        const jx = x + (rnd() - 0.5) * 1.4;
        if (!inCanal(jx, 3) && !facadeView(jx) && Math.abs(jx + 104) > 4.5 && !inBed(jx, ZONES.garden[0] + 1.6, 0.9)) {
            put('imperial', i, { x: jx, y: LAND_Y, z: ZONES.garden[0] + 1.6, rot: rnd() * 6.28, scale: 0.94 + rnd() * 0.2 });
            taken.push({ x: jx, z: ZONES.garden[0] + 1.6 });
        }
        const kx = x + palmStep * 0.5 + (rnd() - 0.5) * 1.8;
        if (!inCanal(kx, 3) && kx < X_EAST - 4 && !kiosks.some((q) => Math.abs(q - kx) < 8) && !keepout(kx, ZONES.garden[1] - 1.8, 1)
            && !postos.some((p) => Math.abs(p.x - kx) < 6) && !inBed(kx, ZONES.garden[1] - 1.8, 0.9)) {
            put('imperial', i + 1, { x: kx, y: LAND_Y, z: ZONES.garden[1] - 1.8, rot: rnd() * 6.28, scale: 0.86 + rnd() * 0.24 });
            taken.push({ x: kx, z: ZONES.garden[1] - 1.8 });
        }
        if (i % 2 === 0 && !inCanal(x, 10) && !facadeView(x + 4)) {
            put('imperial', i, { x: x + 4, y: LAND_Y + 0.05, z: (ZONES.median[0] + ZONES.median[1]) / 2, rot: rnd() * 6.28, scale: 0.82 + rnd() * 0.14 });
        }
        i++;
    }

    // Oitis na calçada dos prédios
    for (let x = X_WEST + 5; x < X_EAST - 3; x += 12.5) {
        if (inCanal(x, 13) || facadeView(x)) continue;
        put('round', i++, { x: x + (rnd() - 0.5) * 1.8, y: LAND_Y, z: ZONES.cityWalk[1] - 1.1, rot: rnd() * 6.28, scale: 0.64 + rnd() * 0.14 });
    }

    // Amendoeiras (chapéu-de-sol) e ipês no miolo do gramado (fora dos canteiros bordados)
    let tries = 0;
    let planted = 0;
    while (planted < quality.trees && tries < quality.trees * 30) {
        tries++;
        const x = X_WEST + 6 + rnd() * (X_EAST - X_WEST - 12);
        const z = ZONES.garden[0] + 5 + rnd() * (ZONES.garden[1] - ZONES.garden[0] - 10);
        if (!free(x, z, 3.2) || inBed(x, z, 1.8) || !farFrom(x, z, 8.2)) continue;
        taken.push({ x, z });
        const r = rnd();
        if (r < 0.7) put('amendoeira', planted, { x, y: LAND_Y, z, rot: rnd() * 6.28, scale: 1.05 + rnd() * 0.5 });
        else if (r < 0.86) put('round', planted, { x, y: LAND_Y, z, rot: rnd() * 6.28, scale: 0.9 + rnd() * 0.25 });
        else put('ipe', planted, { x, y: LAND_Y, z, rot: rnd() * 6.28, scale: 0.85 + rnd() * 0.25 });
        planted++;
    }

    // Coqueiros inclinados no alto da areia
    const cocoN = Math.round(quality.palms * 0.14);
    for (let k = 0; k < cocoN; k++) {
        const x = X_WEST + 10 + rnd() * (X_EAST - X_WEST - 20);
        if (x > 245 || inCanal(x, 5) || PLATFORMS.some((p) => x > p.x0 - 2 && x < p.x1 + 2)) continue;
        const z = ZONES.sandTop + 1.2 + rnd() * 6.5;
        put('coco', k, {
            x, y: groundY(x, z) - 0.06, z, rot: rnd() * 6.28,
            tiltX: 0.05 + rnd() * 0.07, scale: 0.88 + rnd() * 0.34
        });
    }

    // Preenchimento denso e preciso dentro dos canteiros bordados de branco
    for (const bed of flowerBeds) {
        const c = Math.cos(bed.rot);
        const sn = Math.sin(bed.rot);
        const rings = quality.id === 'low' ? 7 : 12;
        put('shrub', bed.variant, { x: bed.x, y: LAND_Y + 0.05, z: bed.z, rot: rnd() * 6.28, scale: 0.95 + rnd() * 0.25 });
        for (let k = 0; k < rings; k++) {
            const a = (k / rings) * Math.PI * 2 + rnd() * 0.25;
            const rr = 0.52 + (k % 2) * 0.3;
            const lx = Math.cos(a) * bed.rx * rr;
            const lz = Math.sin(a) * bed.rz * rr;
            const x = bed.x + lx * c - lz * sn;
            const z = bed.z + lx * sn + lz * c;
            put('shrub', k % 4 === 0 ? 0 : bed.variant, { x, y: LAND_Y + 0.045, z, rot: rnd() * 6.28, scale: 0.72 + rnd() * 0.36 });
        }
    }

    // Cercas vivas podadas nas bordas do jardim junto ao passeio da praia
    const hedgeStep = quality.shrubs > 700 ? 1.55 : 2.35;
    for (let x = X_WEST + 4; x < X_EAST - 2; x += hedgeStep) {
        if (inCanal(x, 1.5) || cross.some((cx) => Math.abs(x - cx) < 2.2) || kiosks.some((q) => Math.abs(q - x) < 8)
            || postos.some((p) => Math.abs(p.x - x) < 5)) continue;
        if (Math.floor((x + 500) / 22) % 3 === 0) continue;
        put('shrub', 0, { x, y: LAND_Y + 0.02, z: ZONES.garden[1] - 0.65, rot: rnd() * 6.28, scale: 0.76 + rnd() * 0.18 });
    }

    for (const { kit, items } of Object.values(lists)) {
        if (!items.length) continue;
        for (const part of kit.parts) {
            // Preserva o verde vivo tropical e as cores das flores sem achatar para oliva acinzentado
            if (part.material.alphaTest) part.material.color.set(0xe4e8cf);
        }
        root.add(instanceKit(kit, items, { castShadow: true, receiveShadow: true }));
    }

    return { root, trees: taken, update() {}, setNight() {} };
}
