/** Corredeiras. A canoa avança para +Z até o ancoradouro no fim da garganta. */
import * as THREE from 'three';
import { fbm2, ridged2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { createCourse, createTerrain, createWater, createForest, scatter } from '../../shared/gfx/terrain.js';
import { createHero, poseHero } from '../../shared/gfx/hero.js';
import { ChapterWorld, addAmbient, lightShaft, makePage, own } from './world.js?v=43';
import { Batch, block, trs, turned } from './build.js?v=41';

const END = 210;
const LIMIT = 5.5;
const clamp = THREE.MathUtils.clamp;
// Duas descidas mais íngremes. A lâmina é gerada sobre o mesmo perfil
// e water.levelAt fornece a altura suavizada usada pela canoa e pelas pedras.
const surface = z => -.024 * z - 2.8 * smoothstep(43, 64, z) - 3.1 * smoothstep(127, 151, z);

/** Congela os ossos na postura de guarda. O lote aplica o mesmo material
 * mineral e a mesma escala de textura das rochas em toda a estátua. */
function sentinel(batch, x, y, z, detail) {
    const side = Math.sign(x);
    const hero = createHero({ preset: 'king', detail, top: 'robe', cape: 'long', beard: 'long',
        hat: 'crown', proportions: { shoulders: 1.27, hands: 1.19, depth: 1.15 } });
    const { mesh } = hero;
    poseHero(hero, 'wave', 0.23, 1);
    hero.object.updateMatrixWorld(true);
    const stone = mesh.geometry.clone();
    const positions = stone.attributes.position;
    const vertex = new THREE.Vector3();
    for (let i = 0; i < positions.count; i++) {
        mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
        positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
    stone.computeVertexNormals();
    batch.add('rock', stone, trs(x, y, z, Math.PI + side * 0.21, [9.4, 10.5, 9.4]), 0xb9b4a4, 2.8);
    batch.add('mossRock', block(6.6, 4.9, 6.15, 0.53), trs(x, y - 4.9, z, side * 0.17), 0xa3a18e, 2.7);
    batch.add('mossRock', block(7.1, 0.67, 6.6, 0.25), trs(x, y - 0.67, z, side * 0.17), 0xa7a28d, 2.7);
    hero.dispose();
}

function canoe(world) {
    const batch = new Batch();
    // Curva da quilha e abertura das cavernas. A boca fecha nas duas
    // pontas e a borda sobe para cortar as ondas.
    const profile = (t, s) => new THREE.Vector3(
        s * (.022 + .54 * (1 - t * t)), .44 + .38 * t ** 4, 1.98 * t
    );
    for (const side of [-1, 1]) {
        const edge = [];
        for (let i = 0; i <= 16; i++) edge.push(profile(i / 8 - 1, side));
        batch.add('brass', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge), 22, .032, 7));
        for (let i = 0; i < 3; i++) {
            const strip = new THREE.PlaneGeometry(1, 1, 16, 1);
            const pos = strip.attributes.position;
            for (let j = 0; j < pos.count; j++) {
                const t = pos.getX(j) * 2;
                const h = (i + pos.getY(j) + .5) / 3;
                const point = profile(t, side);
                pos.setXYZ(j, point.x * (.12 + .88 * Math.sqrt(h)), point.y * h + (1 - h) * (-.21 + .44 * t * t), point.z);
            }
            strip.computeVertexNormals();
            // Duas faces de madeira, lado de fora e interior.
            const reverse = strip.clone();
            const indices = reverse.index.array;
            for (let k = 0; k < indices.length; k += 3) {
                const a = indices[k];
                indices[k] = indices[k + 1];
                indices[k + 1] = a;
            }
            reverse.computeVertexNormals();
            for (const geometry of [strip, reverse]) batch.add(i === 1 ? 'woodDark' : 'wood', geometry, null, i === 1 ? 0x92aaa2 : 0xf1c896, 1.1);
        }
    }
    // Estrado acima da água e três travessas de apoio.
    for (let i = -7; i <= 7; i++) {
        batch.add('woodDark', new THREE.BoxGeometry(.83 * (1 - (i / 8.3) ** 2), .065, .22), trs(0, .1 + .12 * (i / 8) ** 4, .224 * i));
    }
    for (const z of [-1.1, 0, 1.1]) batch.add('wood', new THREE.BoxGeometry(z ? .75 : 1.03, .07, .28), trs(0, .32, z));
    const hull = own(batch.build({ name: 'canoa' }));
    world.group.add(hull);
    const paddle = new Batch();
    paddle.add('wood', turned([[.034, -.065], [.022, .13], [.023, 1.25]], 8));
    paddle.add('brass', new THREE.CylinderGeometry(.036, .035, .11, 8), trs(0, 1.21, 0));
    paddle.add('woodDark', turned([[.03, 1.23], [.128, 1.4], [.105, 1.88], [.001, 1.93]], 8), trs(0, 0, 0, 0, [1, 1, .24]));
    const left = own(paddle.build({ name: 'remo' }));
    const right = left.clone();
    // A cópia compartilha os buffers com o primeiro remo.
    right.traverse(o => { o.userData.own = false; });
    world.group.add(left, right);
    const direction = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    function placeOar(oar, socket, sign, phase) {
        socket.getWorldPosition(oar.position);
        direction.set(sign, -.32 + .21 * Math.sin(phase), -.49 * Math.cos(phase)).normalize();
        direction.applyAxisAngle(up, hull.rotation.y);
        oar.quaternion.setFromUnitVectors(up, direction);
    }
    const wake = addAmbient(world, {
        count: 115, life: .72, spread: new THREE.Vector3(.41, .044, .16), velocity: new THREE.Vector3(0, .7, -5.4),
        velocitySpread: new THREE.Vector3(1.4, .45, .75), accel: new THREE.Vector3(0, -2.25, 0), turbulence: .3,
        color: 0xd9faff, opacity: .84, size: [.27, .055], stretch: .14
    }, { follow: false });
    return p => {
        hull.position.set(p.x, p.y - .21, p.z);
        hull.rotation.set(.02, p.yaw, -.14 * p.yaw, 'YXZ');
        placeOar(left, p.hero.sockets.handL, 1, p.hero.phase);
        placeOar(right, p.hero.sockets.handR, -1, p.hero.phase);
        wake.uniforms.uOrigin.value.copy(hull.position);
        wake.uniforms.uOrigin.value.z -= 1.58;
        wake.uniforms.uOrigin.value.y += .11;
    };
}

export function buildRiver(ctx) {
    const world = new ChapterWorld(ctx);
    const { tier, stage } = ctx;
    const rnd = seeded(669);
    world.spawn = { x: 0, z: 0, yaw: 0 };
    world.bounds = { minX: -LIMIT, maxX: LIMIT, minZ: 0, maxZ: END };
    world.overview.set(4, 8, -24);
    world.overviewLook.set(0, 1, 19);

    const river = createCourse([[0, -36], [0, 20], [0, 138], [0, 260]], { width: 20 });
    const terrain = createTerrain({
        tier, size: [146, 312], center: [0, 112], segments: world.low ? 106 : 178,
        layers: [{ set: 'mossy_rock', scale: 5 }, { set: 'dirt_floor', scale: 4 },
            { set: 'cliff_side', scale: 8 }, { set: 'brown_mud_leaves_01', scale: 4 }],
        heightFn: (x, z) => {
            const d = Math.abs(x);
            const ridge = ridged2(x * .055, z * .026, 4);
            const shore = d + 3 * fbm2(x * .06, z * .09, 3);
            return surface(z) - 1.5 + 3.2 * smoothstep(8.8, 13.4, shore)
                + (7 + 30 * ridge) * smoothstep(13.5, 29, shore + 4 * Math.sin(.065 * z + .3 * x));
        }
    });
    world.terrain = terrain;
    const water = createWater({
        terrain, river, depth: 1.5, shallow: 0x74afa2, deep: 0x08455c, ripple: .36,
        flow: 3.4, bank: 0x24302f, bankHeight: .53, foam: .54
    });
    world.waters.push(water);
    world.ground = (x, z) => Math.max(terrain.heightAt(x, z), water.levelAt(x, z) + .21);
    const trees = scatter({
        terrain, count: Math.round(420 * world.q.trees), minDist: 4, seed: 52, slopeMax: 1.3,
        maskFn: x => Math.abs(x) > 11 ? 1 : 0
    });
    world.forest = createForest({
        terrain, renderer: stage.renderer, tier, placements: trees, seed: 881, variants: 2, maxDistance: 112,
        species: [{ kind: 'pinheiro', scale: [.6, 1.3] }, { kind: 'betula', weight: .32, params: { leafColor: 0xff9738 } }]
    });
    world.group.add(terrain.object, water.object, world.forest.object);

    const stones = new Batch();
    const foam = new THREE.MeshBasicMaterial({ color: 0xc5f7ff, transparent: true, opacity: .68, depthWrite: false });
    world.disposers.push(() => foam.dispose());
    // Agulhas irregulares de basalto nas duas margens e os dois reis do Argonath.
    const kings = [[-13.3, 187], [13.3, 180]];
    for (const [x, z] of kings) {
        sentinel(stones, x, Math.max(surface(z) + 3, terrain.heightAt(x, z)), z, world.low ? 0 : 1);
    }
    for (let z = -5; z < END + 15; z += 3.6) {
        for (const s of [-1, 1]) {
            if (kings.some(([x, at]) => Math.sign(x) === s && Math.abs(z - at) < 4.3)) continue;
            const x = s * rnd.range(11, 15);
            const h = rnd.range(3, 12) * (.4 + .6 * Math.abs(Math.cos(z * .04)));
            stones.add('rock', new THREE.DodecahedronGeometry(1), trs(x, surface(z), z, rnd() * 3, [rnd.range(2, 4), h, 4.3], .08, -.13 * s), 0xc9c1a7, 3);
        }
    }

    // Cada grupo deixa pelo menos uma passagem livre com mais de 3 m.
    // As pedras passam uma só vez. Após um impacto o barco raspa de lado
    // e volta a ganhar velocidade, sem ficar preso contra a corrente.
    const hazards = [];
    for (const [z, ...xs] of [[22, 0], [40, 4, -3], [59, 0, -4], [78, 4, .5],
        [91, -2], [114, 0, 4], [132, -4, 2], [151, -1, -5], [167, 3.7, 0], [185, -4, 0]]) {
        for (const x of xs) {
            const y = water.levelAt(x, z);
            const r = rnd.range(1.13, 1.42);
            stones.add('rockDark', new THREE.DodecahedronGeometry(1, 1), trs(x, y - .23, z, rnd(), [r, r * 1.35, r * .98], .27, -.24), 0xf3ead9, 1.9);
            stones.add('mossRock', new THREE.DodecahedronGeometry(.66), trs(x - .44, y + .12, z - .35, .76, [1.26, .9, 1.45]), 0xfff2d5);
            for (let j = 0; j < 3; j++) {
                stones.add(foam, new THREE.TorusGeometry(r + .03 + j * .115, .035 + j * .013, 4, 20, Math.PI * 1.1),
                    trs(x, y + .069, z + .16 * j, -.15, 1, -Math.PI / 2 - .05));
            }
            hazards.push({ x, z, r: r + .36, passed: false });
        }
    }
    const dockY = water.levelAt(0, END);
    for (const s of [-1, 1]) {
        stones.add('wood', new THREE.BoxGeometry(2.2, .4, 8), trs(s * 2.63, dockY + .21, END + 1));
        for (const dz of [-2.6, 0, 3.4]) {
            const pole = trs(s * 1.78, dockY, END + dz);
            stones.add('woodDark', turned([[.19, -3], [.16, 2.1], [.03, 2.35]], 10), pole);
            stones.add('glow', turned([[.06, 1.45], [.21, 1.55], [.21, 2.0], [.06, 2.1]], 10), pole);
        }
    }
    stones.add('wood', new THREE.BoxGeometry(7.5, .4, 2.5), trs(0, dockY + .21, END + 4));
    const marker = lightShaft(12, .82, 0xffca60);
    marker.position.set(0, dockY, END + 3);
    world.group.add(own(stones.build({ name: 'garganta' })), marker);
    world.disposers.push(() => marker.material.dispose());
    const berth = world.addInteract({ x: 0, z: END, id: 'harbor', r: 1.6, name: 'Amon Hen', kind: 'goal', label: 'Desembarcar em Amon Hen', done: true });
    world.goal = berth.id;
    world.goalItem = berth;
    // As centelhas desenham a passagem livre entre cada grupo de rochas.
    world.route = [[0, 6], [-3, 22], [.5, 40], [3, 59], [-3, 78], [2, 91], [-3, 114], [-1, 132], [3, 151], [-3, 167], [3, 185], [0, 198]].map(p => [...p, .75]);
    world.routeOptions = { step: 5, sway: 0, pull: 3 };
    makePage(world, 3.4, 100, 'river-page');
    world.page.r = 1.85;
    const syncBoat = canoe(world);
    world.updateFns.push((t, dt, p) => { if (p) syncBoat(p); });
    const row = { mode: 'row', speed: 1, blend: .1 };
    const info = {};
    let elapsed = 0, impact = 0;
    world.pilot = (dt, p, input) => {
        elapsed += dt;
        p.invuln = Math.max(0, p.invuln - dt);
        p.hurtT = Math.max(0, p.hurtT - dt);
        const move = input.move;
        const speed = move.z < 0 ? 8 + 4 * move.z : move.sprint ? 11 : 8 + 3 * move.z;
        const docking = smoothstep(189, 202, p.z);
        // Inércia exponencial com resposta de ~120 ms. No trecho final a
        // corrente centraliza gradualmente a proa na abertura entre os dois cais.
        p.vx += (-6.6 * move.x * (1 - docking) - p.vx) * (1 - Math.exp(-9 * dt));
        p.vz += (speed * (1 - .54 * impact) * (1 - .58 * docking) - p.vz) * (1 - Math.exp(-5 * dt));
        p.x = clamp(p.x + p.vx * dt, -LIMIT, LIMIT) * Math.exp(-docking * 3.6 * dt);
        p.z = Math.min(END, p.z + p.vz * dt);
        p.y = world.heightAt(p.x, p.z) + .044 * Math.sin(elapsed * 4.8);
        p.yaw = p.facing = Math.atan2(p.vx, 15);
        p.pose = 'row';
        row.speed = .5 + p.vz * .07;
        p.sync();
        p.hero.update(dt, row);
        syncBoat(p);
        impact = Math.max(0, impact - dt * 1.5);
        return info;
    };
    world.play = (dt, p) => {
        if (p.z >= END) {
            berth.done = false;
            return { finish: true };
        }
        for (const rock of hazards) {
            if (rock.passed) continue;
            const dz = rock.z - p.z, dx = p.x - rock.x;
            if (dz < -2.3) rock.passed = true;
            if (dz < 0 || Math.hypot(dx, dz * .65) >= rock.r) continue;
            rock.passed = true;
            impact = 1;
            const side = Math.sign(dx) || (rock.x > 0 ? -1 : 1);
            p.vx = side * 10;
            if (p.invuln <= 0) return { damage: true, message: 'Impacto na rocha!' };
        }
    };
    return world;
}
