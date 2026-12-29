/** Clareira à beira do rio. Três ondas de combate e o embarque no cais. */
import * as THREE from 'three';
import { fbm2, smoothstep, lerp } from '../../shared/gfx/core.js';
import { createCourse, createTerrain, createGrass, createForest, createWater, createPath, scatter } from '../../shared/gfx/terrain.js';
import { ChapterWorld, own, makePage, addAmbient, lightShaft, addFire } from './world.js?v=41';
import { Batch, trs, block, turned, column, arch, addBrazier } from './build.js?v=41';
import { makeGoblin, makeGardener, makeElf, makeDwarf, GoblinAI } from './actors.js?v=41';
import { addAlly } from './ally.js?v=41';
import { highlands } from './ch-shire.js?v=41';

/** Casco aberto com quilha, borda dourada e dois bancos. Proa em +Z, água em Y=0. */
function skiff() {
    const batch = new Batch();
    const hull = (profile) => {
        const g = turned(profile, 36);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const z = p.getZ(i);
            const end = (z / 0.7) ** 2;
            p.setXYZ(i, p.getX(i) * (1 - end * 0.58), p.getY(i) + 0.29 * end * end, z * 3.35);
        }
        g.computeVertexNormals();
        return g;
    };
    batch.add('wood', hull([[0, -0.24], [0.45, -0.18], [0.64, 0.04], [0.7, 0.33], [0.66, 0.33],
        [0.6, 0.05], [0.42, -0.12], [0, -0.12]]), null, 0xc88b5a, 1.2);
    batch.add('brass', hull([[0.693, 0.27], [0.71, 0.33], [0.66, 0.34], [0.65, 0.31]]));
    // A seção do estrado segue a mesma elipse afunilada do casco.
    // O piso sobe nas pontas e fica acima da água mesmo no balanço.
    for (let i = -10; i <= 10; i++) {
        const plank = new THREE.BoxGeometry(2, 0.045, 0.196);
        const pos = plank.attributes.position;
        for (let j = 0; j < pos.count; j++) {
            const z = i * 0.2 + pos.getZ(j);
            const end = (z / (0.7 * 3.35)) ** 2;
            const half = Math.sqrt(Math.max(0, 0.625 ** 2 - (z / 3.35) ** 2)) * (1 - end * 0.58);
            pos.setXYZ(j, pos.getX(j) * half, pos.getY(j) + 0.09 + 0.29 * end * end, z);
        }
        plank.computeVertexNormals();
        batch.add('wood', plank, null, i % 2 ? 0xeac499 : 0xd5ab83, 1.1);
    }
    for (const z of [-0.57, 0.57]) {
        batch.add('woodOld', block(1.22, 0.08, 0.32, 0.018), trs(0, 0.13, z), 0xfcd89f, 1.2);
    }
    return own(batch.build({ name: 'Batel' }));
}

/** Um remo por tripulante. A mão fixa o punho e a fase da remada conduz a pá. */
function oars(world) {
    const batch = new Batch();
    batch.add('wood', turned([[0.037, -0.12], [0.026, 0.04], [0.026, 1.52]], 10));
    batch.add('brass', new THREE.CylinderGeometry(0.034, 0.034, 0.09, 8), trs(0, 1.47, 0));
    batch.add('woodOld', turned([[0.03, 1.5], [0.148, 1.73], [0.115, 2.11], [0.001, 2.17]], 10),
        trs(0, 0, 0, 0, [1, 1, 0.25]), 0xf4bb74);
    const left = own(batch.build({ name: 'Remo' }));
    const right = left.clone();
    right.traverse(o => { o.userData.own = false; });
    left.visible = right.visible = false;
    world.group.add(left, right);
    const up = new THREE.Vector3(0, 1, 0);
    const direction = new THREE.Vector3();
    function stroke(paddle, hero, side) {
        hero.sockets[side > 0 ? 'handL' : 'handR'].getWorldPosition(paddle.position);
        direction.set(side, -0.27 - 0.19 * Math.sin(hero.phase), 0.51 * Math.cos(hero.phase)).normalize();
        paddle.quaternion.setFromUnitVectors(up, direction);
        paddle.visible = true;
    }
    return (player, friend) => {
        if (player.hero.mode !== 'row') return;
        if (!left.visible) player.equip({});
        stroke(left, player.hero, 1);
        stroke(right, friend, -1);
    };
}

function pier(world, batch, water) {
    for (let i = 0; i < 18; i++) {
        batch.add('woodOld', block(3.6, 0.14, 0.38, 0.022), trs(0, 0.03, 17.6 + i * 0.39), 0xe0bb93);
    }
    world.decks.push((x, z) => Math.abs(x) <= 1.8 && z >= 17.4 ? 0.17 : -Infinity);
    for (const side of [-1, 1]) {
        world.addWall(side * 2.05, 20.8, side * 13.5, 20.8, 0.37, { top: 0.2 });
        world.addWall(side * 2.05, 20.8, side * 2.05, 25, 0.37, { top: 0.2 });
        for (const z of [18, 21, 24]) {
            const x = 1.75 * side;
            batch.add('wood', new THREE.CylinderGeometry(0.13, 0.18, 3.35, 10), trs(x, -0.94, z));
            for (const y of [0.42, 0.49]) batch.add('brass', new THREE.CylinderGeometry(0.146, 0.146, 0.045, 10), trs(x, y, z));
            world.addCollider(x, z, 0.15, { top: 0.8 });
        }
        addBrazier(batch, trs(side * 2.6, 0, 17.6));
        world.addCollider(side * 2.6, 17.6, 0.48, { top: 1.5 });
        addFire(world, side * 2.6, 1.26, 17.6, { size: 1.2, intensity: 16 });
    }
    const boat = skiff();
    const other = boat.clone();
    // Compartilha as geometrias. Só o primeiro batel as descarta com o capítulo.
    other.traverse(o => { o.userData.own = false; });
    const y = water.levelAt(0, 27);
    boat.position.set(0, y, 27);
    other.position.set(-4.5, y, 26.7);
    other.rotation.y = -0.45;
    const friend = makeGardener(world.low ? 1 : 2);
    friend.object.position.set(-1.06, 0.17, 22.3);
    friend.object.rotation.y = Math.PI;
    world.group.add(boat, other, friend.object);
    world.disposers.push(() => friend.dispose());
    world.departure = { boat, friend, y, started: false };
    const pose = { mode: 'idle' };
    const row = oars(world);
    world.updateFns.push((t, dt, player) => {
        boat.rotation.x = Math.sin(t * 1.6) * 0.019;
        boat.rotation.z = Math.sin(t * 1.14) * 0.047;
        other.rotation.z = Math.cos(t * 1.5) * 0.055;
        if (!world.departure.started) {
            pose.mode = world.goalItem === world.exit ? 'wave' : 'idle';
            friend.update(dt, pose);
        } else row(player, friend);
    });
}

function waves(world) {
    // Criar os corpos antes de começar evita montar um esqueleto no meio da luta.
    // Só os inimigos da onda atual entram na lista que recebe ataques e atualizações.
    const parties = [
        [[-3, -4], [4, -1]],
        [[-7, 5], [6, 4], [0, 10]],
        [[0, 14, true]]
    ].map((spawns, wave) => spawns.map(([x, z, big = false], i) => {
        const hero = makeGoblin(i + wave * 2, big ? 2 : world.q.npc, big);
        world.pending.push(hero.equip({ handR: big ? 'hammer' : 'axe' }));
        world.disposers.push(() => hero.dispose());
        const g = new GoblinAI(hero, x, z, { big, hp: big ? 4 : 2, speed: big ? 2.4 : 2.9, heightAt: world.heightAt });
        g.aggro = 60;
        g.yaw = g.group.rotation.y = Math.PI;
        g.group.visible = wave === 0;
        world.group.add(g.group);
        return g;
    }));
    const beacon = lightShaft(10, 0.9, 0xffd575);
    beacon.position.set(0, 0.22, 24);
    beacon.visible = false;
    world.group.add(beacon);
    world.disposers.push(() => beacon.material.dispose());
    const target = { x: 0, z: -4, r: 1.4, name: 'Goblins' };
    world.goalItem = target;
    world.wave = 1;
    world.goblins.push(...parties[0]);

    world.play = (dt, player) => {
        if (world.goalItem === world.exit) return;
        let nearest = Infinity;
        for (const g of parties[world.wave - 1]) {
            if (!g.alive) continue;
            // Mantém o combate na clareira, mesmo após o recuo do golpe junto à margem.
            g.x = THREE.MathUtils.clamp(g.x, -12, 12);
            g.z = THREE.MathUtils.clamp(g.z, -19, 19);
            const d = Math.hypot(g.x - player.x, g.z - player.z);
            if (d < nearest) {
                nearest = d;
                target.x = g.x;
                target.z = g.z;
                target.name = g.big ? 'Orc' : 'Goblins';
            }
        }
        if (nearest < Infinity) return;
        if (world.wave === parties.length) {
            world.goalItem = world.exit;
            world.exit.done = false;
            beacon.visible = true;
            return { reward: 120, heal: 1, message: 'A margem está livre.', objective: 'Embarque no fim do cais.' };
        }
        const next = parties[world.wave++];
        for (const g of next) {
            // Se o jogador já tomou a margem, os reforços vêm da outra ponta da clareira.
            if (player.z > 1) g.z = -g.z;
            g.group.position.set(g.x, world.heightAt(g.x, g.z), g.z);
            g.group.visible = true;
            world.goblins.push(g);
        }
        target.x = next[0].x;
        target.z = next[0].z;
        const last = world.wave === parties.length;
        return {
            reward: 60, heal: 1,
            message: last ? 'O último orc avança.' : 'Mais inimigos na clareira.',
            objective: last ? 'Onda 3/3 · Derrube o orc do martelo.' : 'Onda 2/3 · Derrote os três goblins.'
        };
    };
}

export function buildAmbush(ctx) {
    const world = new ChapterWorld(ctx);
    const { stage, tier } = ctx;
    world.bounds = { minX: -13, maxX: 13, minZ: -21, maxZ: 24.25 };
    world.spawn = { x: 0, z: -18, yaw: 0 };
    world.overview.set(0, 5.2, -36);
    world.overviewLook.set(0, 0.9, 9);
    world.gear = { drawn: true };
    const river = createCourse([[-94, 34], [-38, 38], [0, 37], [50, 36], [94, 39]], { width: 32 });
    const trail = createCourse([[2, -66], [0, -19], [-1, -9], [1, 5], [0, 17], [0, 22]], { width: 3 });
    const heightFn = (x, z) => {
        const outer = smoothstep(13, 36, Math.max(Math.abs(x), -z - 8, z - 42));
        const h = outer * (3 + 15 * fbm2(x * 0.04 + 7, z * 0.045, 4)) + (1 - outer) * 0.18 * Math.sin(0.36 * x) * Math.sin(z * 0.45);
        return lerp(-2.1, h, smoothstep(12, 18, river.dist(x, z, 24)));
    };
    const terrain = createTerrain({ size: [196, 174], center: [0, 10], heightFn, tier });
    world.terrain = terrain;
    world.ground = terrain.heightAt;
    world.group.add(terrain.object);
    highlands(world);
    createPath({ terrain, course: trail, ruts: true });
    // Terra batida na área de combate deixa os pés e as armas à vista.
    terrain.paint({ minX: -11, maxX: 11, minZ: -14, maxZ: 14 }, (x, z, h, slope, w) => {
        w[0] = Math.max(w[0], 0.84 * (1 - smoothstep(4, 11, Math.hypot(x, z * 0.78))));
        return w;
    });
    const water = createWater({ terrain, river, depth: 1.75, shallow: 0x7eaa9d, deep: 0x124c58, flow: 1.15 });
    world.waters.push(water);
    world.group.add(water.object);
    world.grass = createGrass({
        terrain, tier, bladeHeight: 0.24, dryness: 0.55, flowers: { density: 0.4, colors: [0xffce71, 0xfff9df] }
    });
    world.group.add(world.grass.object);
    const trees = scatter({
        terrain, seed: 61, count: Math.round(300 * world.q.trees), minDist: 4, keepOff: [river], margin: 3,
        maskFn: (x, z) => smoothstep(16, 25, Math.max(Math.abs(x), -z - 11, z - 38))
    });
    // Silhuetas à altura da água na margem oposta, vistas da câmera de partida.
    const batch = new Batch();
    for (let i = -16; i <= 12; i++) {
        const x = i * 4.4;
        const z = 59.8 + 1.65 * Math.sin(4 * i);
        trees.push({ x, z, s: 0.96 + 0.36 * Math.sin(i * 1.7), species: i % 3 ? 'pinheiro' : 'carvalho' });
        if (i % 3) continue;
        for (let j = 0; j < 3; j++) {
            const px = x + j * 1.9;
            batch.add('mossStone', new THREE.DodecahedronGeometry(1, 1),
                trs(px, terrain.heightAt(px, 58) - 0.5, 58, i + j, [2.45, 1.65 + j * 0.63, 3.2], 0.4), 0xa49d82);
        }
    }
    for (const side of [-1, 1]) {
        for (const z of [-17, -6, 4, 15]) trees.push({ x: 14.9 * side, z, s: 1.42, species: 'carvalho' });
    }
    world.forest = createForest({
        terrain, renderer: stage.renderer, tier, placements: trees, seed: 26,
        species: [{ kind: 'carvalho', weight: 4 }, { kind: 'pinheiro', weight: 2 }, { kind: 'morta', weight: 0.5 }]
    });
    world.group.add(world.forest.object);

    for (const side of [-1, 1]) {
        for (const z of [-12, -1, 10]) {
            const x = 11.2 * side;
            const broken = z === 10 ? 0 : 0.68;
            batch.add('mossStone', column({ height: broken ? 3.4 : 6.8, radius: 0.52, broken, seed: side * z }),
                trs(x, terrain.heightAt(x, z) - 0.14, z), 0xe6e3d5);
            world.addCollider(x, z, 0.78, { top: broken ? 3 : 7 });
        }
        batch.add('stoneLight', arch({ span: 4.5, rise: 3.3, pier: 0.72, crown: 0.6, ogival: 0.75, flat: false }),
            trs(8.6 * side, -0.36, 16), 0xe5ddc8);
        for (const x of [6, 11.2]) world.addCollider(side * x, 16, 0.56, { top: 6 });
    }
    world.exit = world.addInteract({
        x: 0, z: 24, r: 2.25, id: 'boats', kind: 'goal', name: 'Barcos',
        label: 'Embarcar', done: true
    });
    world.goal = world.exit.id;
    pier(world, batch, water);
    world.group.add(own(batch.build({ name: 'Margem' })));
    waves(world);
    addAlly(world, makeElf(2, world.q.npc), -1);
    addAlly(world, makeDwarf(world.q.npc), 1);
    addAmbient(world, {
        count: 85, life: 6, spread: new THREE.Vector3(20, 6, 20), velocity: new THREE.Vector3(2.3, -0.7, 0.7),
        velocitySpread: new THREE.Vector3(0.9, 0.55, 0.7), turbulence: 1.2, size: [0.1, 0.08], color: 0xe29c38, opacity: 0.93
    }, { y: 4 });
    world.route = [[0, -17], [-4, -8], [4, 0], [-4, 7], [0, 14], [0, 22]];
    makePage(world, -9, 13, 'ambush-page');
    return world;
}
