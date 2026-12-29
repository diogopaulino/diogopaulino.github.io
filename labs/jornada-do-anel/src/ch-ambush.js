/** Amon Hen. Legolas segura a primeira linha enquanto os hobbits se dispersam. */
import * as THREE from 'three';
import { createDetailedHero } from './cast-detail.js?v=43';
import { addAmbient, lightShaft, makePage, own } from './world.js?v=43';
import { makeHuman, makeDwarf, GoblinAI } from './actors.js?v=43';
import { addAlly } from './ally.js?v=43';
import { Arrows, makeBow, poseBow } from './archery.js?v=43';
import { createAmonHen } from './amon-hen.js?v=43';
import { makeBoromir, makeUruk } from './amon-cast.js?v=43';

const BOROMIR = { x: -8.9, z: 5.5 };
const CAPTAIN = { x: 6.4, z: 9.7 };
const FLIGHT = .32;
const SHOTS = [.65, 1.18, 1.72];
const Z = new THREE.Vector3(0, 0, 1);

function waves(world) {
    // Os corpos são montados na carga. Só a onda atual recebe ataques.
    const lines = [
        [[-3, -4], [4, -1]],
        [[-7, 5], [6, 4], [0, 10]]
    ].map((points, wave) => points.map(([x, z], i) => {
        const hero = makeUruk(world, i + wave * 2);
        world.pending.push(hero.equip({ handR: i === 1 ? 'sword' : 'axe' }));
        world.disposers.push(() => hero.dispose());
        const foe = new GoblinAI(hero, x, z, { hp: 2, speed: 3.05 + i * .14, heightAt: world.heightAt });
        foe.aggro = 60;
        foe.yaw = foe.group.rotation.y = Math.PI;
        foe.group.visible = wave === 0;
        world.group.add(foe.group);
        return foe;
    }));
    const target = { x: 0, z: -4, r: 1.4, name: 'Uruk-hai' };
    const beacon = lightShaft(5.5, .65, 0xffd575);
    beacon.position.set(BOROMIR.x, world.heightAt(BOROMIR.x, BOROMIR.z) + .04, BOROMIR.z);
    beacon.visible = false;
    world.group.add(beacon);
    world.disposers.push(() => beacon.material.dispose());
    world.goalItem = target;
    world.wave = 1;
    world.goblins.push(...lines[0]);

    world.play = (dt, player) => {
        if (world.lastStand >= 0) {
            world.lastStand += dt;
            if (world.goalItem === world.exit || world.lastStand < 3.1) return;
            world.goalItem = world.exit;
            world.exit.done = false;
            beacon.visible = true;
            return { reward: 120, heal: 1, message: 'Aragorn corre para a escadaria.', objective: 'Alcance Boromir na escadaria.' };
        }
        let nearest = Infinity;
        for (const foe of lines[world.wave - 1]) {
            if (!foe.alive) continue;
            foe.x = THREE.MathUtils.clamp(foe.x, -12, 12);
            foe.z = THREE.MathUtils.clamp(foe.z, -19, 18);
            const distance = Math.hypot(foe.x - player.x, foe.z - player.z);
            if (distance >= nearest) continue;
            nearest = distance;
            target.x = foe.x;
            target.z = foe.z;
        }
        if (nearest < Infinity) return;
        if (world.wave === lines.length) {
            world.lastStand = 0;
            world.goalItem = { x: BOROMIR.x, z: BOROMIR.z, r: 1.8, name: 'Boromir' };
            return { message: 'O chamado de Boromir ecoa entre as árvores.', objective: 'Boromir marcou a retirada pelo som da trompa.' };
        }
        const next = lines[world.wave++];
        for (const foe of next) {
            if (player.z > 1) foe.z = -foe.z;
            foe.group.position.set(foe.x, world.heightAt(foe.x, foe.z), foe.z);
            foe.group.visible = true;
            world.goblins.push(foe);
        }
        target.x = next[0].x;
        target.z = next[0].z;
        return { reward: 60, heal: 1, message: 'Mais Uruk-hai surgem no bosque.', objective: 'Detenha os reforços. Segunda onda.' };
    };
}

/** Lurtz surge do lado oposto. As últimas três flechas deixam Boromir caído,
 * enquanto Merry e Pippin se afastam pelas pedras. */
function lastStand(world) {
    world.lastStand = -1;
    const boromir = makeBoromir(world.low ? 1 : 2);
    const captain = makeUruk(world, 5, true);
    const bow = makeBow(captain);
    captain.object.visible = false;
    boromir.object.position.set(BOROMIR.x, world.heightAt(BOROMIR.x, BOROMIR.z), BOROMIR.z);
    boromir.object.rotation.y = 1.3;
    captain.object.position.set(CAPTAIN.x, world.heightAt(CAPTAIN.x, CAPTAIN.z), CAPTAIN.z);
    captain.object.rotation.y = Math.atan2(BOROMIR.x - CAPTAIN.x, BOROMIR.z - CAPTAIN.z);
    world.group.add(boromir.object, captain.object);
    world.pending.push(boromir.equip({ handR: 'sword', handL: 'shield' }));
    world.disposers.push(() => boromir.dispose(), () => captain.dispose(), () => bow.dispose());

    const hobbits = [
        createDetailedHero({ preset: 'hobbit', detail: 1, hairStyle: 'curly', hair: 0x69503b, vest: 0x516756, topColor: 0xb5aa86 }),
        createDetailedHero({ preset: 'hobbit', detail: 1, hairStyle: 'curly', hair: 0x9d724e, vest: 0x825c38, topColor: 0xc2b69c })
    ];
    const hobbitPose = { mode: 'idle', speed: 0 };
    for (const hobbit of hobbits) {
        world.group.add(hobbit.object);
        world.disposers.push(() => hobbit.dispose());
    }
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xa58c68, roughness: .62 });
    const shaftGeo = new THREE.CylinderGeometry(.007, .012, .84, 7).rotateX(Math.PI / 2);
    const arrows = SHOTS.map((_, i) => {
        const shaft = new THREE.Mesh(shaftGeo, shaftMat);
        shaft.visible = false;
        const from = captain.object.position.clone().add(new THREE.Vector3(0, 1.5, 0));
        const to = boromir.object.position.clone().add(new THREE.Vector3(.16, 1.17 - .14 * i, -.12 + .17 * i));
        shaft.quaternion.setFromUnitVectors(Z, to.clone().sub(from).normalize());
        world.group.add(shaft);
        return { shaft, from, to };
    });
    world.disposers.push(() => shaftMat.dispose(), () => shaftGeo.dispose());
    const stance = { mode: 'block', phase: 0 };
    const deathTime = SHOTS.at(-1) + FLIGHT;
    world.updateFns.push((time, dt) => {
        const t = world.lastStand;
        for (const [i, hobbit] of hobbits.entries()) {
            const progress = THREE.MathUtils.clamp((t - .16 * i) / 2.1, 0, 1);
            const x = -8.7 - progress * 3.8 + .36 * i;
            const z = 6.65 + i * .56 + 5.5 * progress;
            hobbit.object.position.set(x, world.heightAt(x, z), z);
            hobbit.object.rotation.y = t < 0 ? 1.7 : -.58;
            hobbit.object.visible = progress < 1;
            hobbitPose.mode = t < 0 ? 'idle' : 'run';
            hobbitPose.speed = t < 0 ? 0 : 3;
            if (hobbit.object.visible) hobbit.update(dt, hobbitPose);
        }
        if (t >= 0) {
            captain.object.visible = t < 4.6;
            const retreat = Math.max(0, t - deathTime - .18);
            if (captain.object.visible && retreat > 0) {
                const x = CAPTAIN.x - 3.45 * retreat;
                const z = CAPTAIN.z + 1.43 * retreat;
                captain.object.position.set(x, world.heightAt(x, z), z);
                captain.object.rotation.y = -1.18;
                captain.update(dt, { mode: 'run', speed: 3.73 });
                poseBow(captain, bow, 0, 0, -.7);
            } else if (captain.object.visible) {
                captain.update(dt, { mode: 'idle' });
                const next = SHOTS.find(s => s >= t);
                const draw = next == null ? 0 : THREE.MathUtils.clamp(1 - (next - t) * 2.7, 0, 1);
                poseBow(captain, bow, .8, draw, -.04);
            }
            for (const [i, arrow] of arrows.entries()) {
                const flight = t - SHOTS[i];
                const k = THREE.MathUtils.clamp(flight / FLIGHT, 0, 1);
                arrow.shaft.visible = flight >= 0 && (k < 1 || t < deathTime + .12);
                arrow.shaft.position.copy(arrow.from).lerp(arrow.to, k);
                arrow.shaft.position.y += .45 * k * (1 - k);
            }
        }
        stance.mode = t >= deathTime ? 'die' : t >= SHOTS[0] + FLIGHT ? 'hit' : 'block';
        stance.phase = stance.mode === 'die' ? Math.min(1, (t - deathTime) / .95)
            : stance.mode === 'hit' ? ((t - SHOTS[0] - FLIGHT) * 2.2) % 1 : time;
        boromir.update(dt, stance);
    });
}

export function buildAmbush(ctx) {
    const { world, batch } = createAmonHen(ctx);
    world.spawn = { x: 0, z: -18, yaw: 0 };
    world.overview.set(6.5, 5.5, -29);
    world.overviewLook.set(-1.4, 1, 6);
    world.look = 'legolas';
    world.gear = { bow: true };
    world.arrows = new Arrows(world);
    world.exit = world.addInteract({
        x: BOROMIR.x + 1.1, z: BOROMIR.z - .8, r: 2.1, id: 'last-stand', kind: 'goal',
        name: 'Boromir', label: 'Aproximar-se de Boromir', done: true
    });
    world.goal = world.exit.id;
    world.group.add(own(batch.build({ name: 'Ruínas de Amon Hen' })));
    waves(world);
    addAlly(world, makeHuman(1, world.low ? 1 : 2), -1);
    addAlly(world, makeDwarf(world.low ? 1 : 2), 1);
    lastStand(world);
    addAmbient(world, {
        count: 75, life: 6, spread: new THREE.Vector3(20, 6, 20), velocity: new THREE.Vector3(2.3, -.7, .7),
        velocitySpread: new THREE.Vector3(.9, .55, .7), turbulence: 1.2, size: [.08, .055], color: 0xe29c38, opacity: .7
    }, { y: 4 });
    world.route = [[0, -17], [-4, -8], [4, 0], [-4, 7], [BOROMIR.x + 1.1, BOROMIR.z - .8]];
    makePage(world, -9, 13, 'ambush-page');
    return world;
}
