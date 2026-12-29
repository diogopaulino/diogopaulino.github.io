/** Lothlórien. Quatro fachos em sequência nas pontes suspensas. */
import * as THREE from 'three';
import { fbm2, lerp, seeded, smoothstep } from '../../shared/gfx/core.js';
import { createForest, createTerrain, createWater, scatter } from '../../shared/gfx/terrain.js';
import { ChapterWorld, addAmbient, halo, lightShaft, makePage, own } from './world.js?v=43';
import { Batch, trs, turned } from './build.js?v=41';
import { Extra, makeElf } from './actors.js?v=43';

const stops = [[0, 0], [-5, 17], [4, 34], [-5, 51], [3, 68], [0, 86]];
const HALF = 1.92;

// Os patamares são planos. Cada vão curva no plano horizontal e cede
// 48 cm no meio. Malha, colisão e corrimão usam o mesmo perfil.
function span(z) {
    return Math.max(0, Math.min(4, Math.floor(z / 17)));
}
function center(z) {
    const i = span(z), a = stops[i], b = stops[i + 1];
    return lerp(a[0], b[0], smoothstep(a[1] + 2, b[1] - 2, z));
}
function deck(z) {
    const i = span(z);
    const k = smoothstep(stops[i][1] + 3, stops[i + 1][1] - 3, z);
    return 4.9 - 1.92 * k * (1 - k) - 4.3 * smoothstep(71, 83, z);
}

function boardwalk(world, batch) {
    const rnd = seeded(834);
    // As tábuas seguem o vão por cisalhamento, sem fendas nas curvas.
    for (let z = -2.5; z < 89; z += .5) {
        const plank = new THREE.BoxGeometry(HALF * 2, .16, .49);
        const pos = plank.attributes.position;
        for (let j = 0; j < pos.count; j++) {
            const p = z + pos.getZ(j);
            pos.setXYZ(j, center(p) + pos.getX(j), deck(p) + pos.getY(j) - .08, p);
        }
        plank.computeVertexNormals();
        batch.add('wood', plank, null, rnd() < .5 ? 0xffdda0 : 0xe7be91, 2.5);
    }
    for (const [x, z] of stops) {
        const y = deck(z);
        batch.add('woodDark', turned([[.01, -.48], [2.9, -.42], [3.45, -.21], [3.45, .01], [.001, .01]], 36), trs(x, y, z));
        batch.add('brass', new THREE.TorusGeometry(3.2, .04, 5, 48), trs(x, y + .01, z, 0, 1, Math.PI / 2));
        for (const side of [-1, 1]) {
            const px = x + side * 2.45;
            batch.add('woodOld', turned([[.21, -10], [.19, 0], [.26, .28], [.18, .34]], 9), trs(px, y, z + 1.4));
            // Pingentes de cobre e vidro entre os galhos.
            if (z > 0 && z < 86) {
                const drop = rnd.range(2.3, 4.7);
                batch.add('brass', turned([[.01, -.64], [.31, -.12], [.31, .12], [.03, .45], [.018, 7]], 8), trs(px, y + drop, z));
                batch.add('glow', new THREE.OctahedronGeometry(.33), trs(px, y + drop, z, .4, [1.3, 2.4, 1.3]));
            }
        }
    }
    for (let i = 0; i < stops.length - 1; i++) {
        for (const side of [-1, 1]) {
            const points = [];
            const a = stops[i][1] + 2.6, b = stops[i + 1][1] - 2.6;
            for (let j = 0; j <= 16; j++) {
                const z = lerp(a, b, j / 16);
                const x = center(z) + side * HALF;
                const y = deck(z);
                points.push(new THREE.Vector3(x, y + .84 - .16 * Math.sin(j * Math.PI / 4) ** 2, z));
                if (j % 4) continue;
                batch.add('woodDark', turned([[.09, -.3], [.068, .82], [.1, .91], [.001, 1.03]], 8), trs(x, y, z));
                batch.add('glow', new THREE.SphereGeometry(.073, 6, 4), trs(x, y + 1.03, z));
            }
            const rope = new THREE.CatmullRomCurve3(points);
            batch.add('woodOld', new THREE.TubeGeometry(rope, 24, .035, 5), null, 0xffdca0);
            points.forEach(p => { p.y -= .88; });
            batch.add('woodDark', new THREE.TubeGeometry(rope, 24, .085, 5));
        }
    }
    // Trava nas laterais, com folga maior nos patamares. Não bloqueia a
    // câmera. O deslocamento lateral é resolvido no play para que o passo
    // reto deslize pelas curvas, também ao usar somente a seta para cima.
    world.decks.push((x, z) => Math.abs(x - center(z)) < 5 ? deck(z) : -Infinity);
}

export function buildGrove(ctx) {
    const world = new ChapterWorld(ctx);
    const { tier, stage } = ctx;
    world.bounds = { minX: -10, maxX: 10, minZ: -2.1, maxZ: 88.1 };
    world.spawn = { x: 0, z: 0, yaw: 0 };
    world.overview.set(3, 3.4, -18.5);
    world.overviewLook.set(-3, 5, 17);

    const terrain = createTerrain({
        tier, size: [152, 210], center: [0, 45], segments: world.low ? 90 : 144,
        heightFn: (x, z) => {
            const r = Math.hypot(x, z - 98);
            const hill = fbm2(x * .035 + 4, z * .026, 4);
            return lerp(-2.6, .48 + hill * (1.7 + 24 * smoothstep(14, 50, Math.abs(x))), smoothstep(18, 24, r));
        }
    });
    world.terrain = terrain;
    world.ground = terrain.heightAt;
    const lake = createWater({ terrain, lake: { x: 0, z: 98, radius: 23, level: 0 }, shallow: 0x669e90, deep: 0x133a42 });
    world.waters.push(lake);

    const trees = scatter({
        terrain, count: Math.round(360 * world.q.trees), minDist: 5.1, seed: 374, slopeMax: .73,
        maskFn: (x, z) => Math.abs(center(z) - x) > 10 && Math.hypot(x, z - 98) > 22 ? 1 : 0
    });
    for (const [x, z] of stops.slice(0, -1)) {
        for (const side of [-1, 1]) {
            trees.push({ x: x + side * 4.55, z, s: 1.65, species: 'carvalho' });
            trees.push({ x: center(z + 8) + side * 7, z: z + 8, s: 1.24, species: 'betula' });
        }
    }
    world.forest = createForest({
        terrain, renderer: stage.renderer, tier, placements: trees, variants: world.low ? 1 : 2, seed: 94,
        species: [
            { kind: 'carvalho', params: { height: 13, trunkR: .78, leafColor: 0xff9c21, barkColor: 0x9e7865 } },
            { kind: 'betula', weight: 2, params: { leafColor: 0xffcd47, height: 14 } }
        ]
    });
    const batch = new Batch();
    boardwalk(world, batch);
    // Os troncos atravessam balcões suspensos. Um aro de cobre em cada
    // varanda repete o desenho dos patamares mais abaixo.
    for (const [x, z] of stops.slice(0, -1)) {
        for (const side of [-1, 1]) {
            const X = x + 4.55 * side;
            const y = 8.6 + 1.7 * Math.sin(z + side);
            batch.add('woodDark', turned([[1, -1.3], [2.28, -.35], [2.58, -.28], [2.58, 0], [.02, 0]], 20), trs(X, y, z));
            batch.add('brass', new THREE.TorusGeometry(2.51, .074, 6, 32), trs(X, y + .58, z, 0, 1, Math.PI / 2));
            for (let i = 0; i < 12; i++) {
                const a = i * Math.PI / 6;
                batch.add('wood', new THREE.CylinderGeometry(.048, .083, .63, 5), trs(X + 2.51 * Math.cos(a), y + .3, z + 2.51 * Math.sin(a)));
            }
        }
    }
    const mirror = { x: 1.72, y: deck(34), z: 34.1 };
    const basin = [[0.04, 0], [0.4, 0], [0.31, 0.12], [0.19, 0.21], [0.17, 0.57],
        [0.54, 0.68], [0.58, 0.89], [0.54, 0.93], [0.49, 0.89], [0.4, 0.74], [0.02, 0.69]];
    batch.add('stoneLight', turned(basin, 28), trs(mirror.x, mirror.y, mirror.z), 0xe2e8da);
    world.addCollider(mirror.x, mirror.z, 0.46, { top: 0.95 });
    const surface = new THREE.MeshPhysicalMaterial({ color: 0x223c44, metalness: 0.62, roughness: 0.15, clearcoat: 1 });
    const water = own(new THREE.Mesh(new THREE.CircleGeometry(0.49, 32).rotateX(-Math.PI / 2), surface));
    water.position.set(mirror.x, mirror.y + 0.864, mirror.z);
    const lightOfEarendil = halo(0xaaf0ff, 0.85, 0.72);
    lightOfEarendil.position.set(mirror.x, mirror.y + 0.96, mirror.z);
    world.group.add(water, lightOfEarendil);
    world.disposers.push(() => { surface.dispose(); lightOfEarendil.material.dispose(); });
    const galadriel = makeElf(1, world.q.npc);
    const at = { x: 1.88, z: 35.1, yaw: 0.95 };
    world.group.add(galadriel.object);
    world.extras.push(new Extra(galadriel, { ...at, heightAt: world.heightAt, lookRange: 9 }));
    world.disposers.push(() => galadriel.dispose());
    world.addInteract({ ...at, r: 2.4, id: 'galadriel', kind: 'talk', speaker: 'Galadriel', label: 'Olhar no Espelho de Galadriel', done: false,
        lines: ['O espelho mostra o que já aconteceu e o que ainda pode acontecer. Nenhuma dessas visões decide por você.',
            'Leve a luz de Eärendil. Quando a escuridão fechar todos os caminhos, você ainda terá uma estrela.'] });
    world.group.add(terrain.object, lake.object, world.forest.object, own(batch.build({ name: 'passarelas' })));
    addAmbient(world, {
        count: 170, life: 6, spread: new THREE.Vector3(12, 3.2, 14), velocity: new THREE.Vector3(.4, -.74, .16),
        velocitySpread: new THREE.Vector3(.36, .35, .3), turbulence: 1.2, size: [.075, .023], opacity: .97, color: 0xffb929, additive: true
    }, { y: 3.4 });

    const goal = world.addInteract({ x: 0, z: 86, r: 2.6, kind: 'goal', id: 'dock', name: 'Cais', label: 'Embarcar no Anduin', done: true });
    world.goal = goal.id;
    const lights = stops.slice(1, 5).map(([x, z], i) => ({ x, z, r: 2.05, name: 'Luz ' + (i + 1) + '/4' }));
    let index = 0, elapsed = 0;
    world.goalItem = lights[0];
    const shaft = lightShaft(7, .72, 0xffde87);
    const star = halo(0xffcd57, 2.55, 1);
    const shape = new THREE.Mesh(new THREE.OctahedronGeometry(.22), new THREE.MeshBasicMaterial({ color: 0xfff5aa }));
    const light = world.addLight(0, 0, 0, 0xffbd49, 7, 6);
    world.group.add(shaft, star, own(shape));
    world.disposers.push(() => [shaft, star, shape].forEach(o => o.material.dispose()));
    world.updateFns.push(t => {
        const { x, z } = world.goalItem;
        shaft.position.set(x, deck(z), z);
        shape.position.set(x, deck(z) + 1.1 + .16 * Math.sin(t * 3), z);
        shape.rotation.y = t * 1.6;
        shape.scale.y = 1.6;
        star.position.copy(shape.position);
        light.position.copy(shape.position);
    });
    world.play = (dt, p) => {
        const x = center(p.z);
        const dz = Math.min(Math.abs(p.z - stops[span(p.z)][1]), Math.abs(p.z - stops[span(p.z) + 1][1]));
        const edge = Math.max(HALF - .31, Math.sqrt(Math.max(0, 3.18 ** 2 - dz ** 2)));
        p.x = THREE.MathUtils.clamp(p.x, x - edge, x + edge);
        p.sync();
        elapsed += dt;
        const target = lights[index];
        if (!target || Math.hypot(p.x - target.x, p.z - target.z) > target.r) return;
        // Sem cronômetro eliminatório. Cada trecho após o primeiro vale
        // mais 40 pontos se percorrido em seis segundos ou menos.
        const fast = index > 0 && elapsed <= 6;
        index++;
        elapsed = 0;
        world.goalItem = lights[index] || goal;
        goal.done = index < lights.length;
        return {
            reward: fast ? 90 : 50,
            message: (fast ? 'Luz em sequência' : 'Luz acesa') + ' · ' + index + '/4',
            objective: goal.done ? 'Siga a próxima luz · ' + index + '/4' : 'Embarque no cais iluminado.'
        };
    };
    world.route = [];
    for (let z = 1; z < 84; z += 3) world.route.push([center(z), z]);
    world.routeOptions = { sway: 0.6 };
    makePage(world, 6.55, 34, 'grove-page');
    return world;
}
