/** Pátio da fortaleza. Três fogueiras independentes, em qualquer ordem. */
import * as THREE from 'three';
import { ChapterWorld, own, makePage, addAmbient, addFire, halo, lightShaft } from './world.js?v=44';
import { Batch, trs, block, turned, arch, column, addBrazier, TAU } from './build.js?v=41';
import { createCreature, Extra, makeDarkRider, makeElf, GoblinAI } from './actors.js?v=44';
import { highlands } from './ch-shire.js?v=44';

/** Torres circulares com ameias perdidas e cintas de alvenaria. */
function tower(batch, x, z, h, seed) {
    batch.add('stoneDark', turned([[2.9, -8], [2.9, 0.8], [2.35, 1.4], [2.2, h - 1],
        [2.52, h - 0.6], [2.52, h], [0.001, h]], 24), trs(x, 0, z), 0xc9c3bd, 2.2);
    for (let i = 0; i < 14; i++) {
        const a = TAU * i / 14;
        const k = 0.5 + 0.5 * Math.cos(a + seed);
        if (k < 0.16) continue;
        batch.add('stoneBlock', new THREE.BoxGeometry(0.64, 1.08 * k, 0.54),
            trs(x + 2.24 * Math.sin(a), h + k * 0.48, z + 2.24 * Math.cos(a), a), 0xaaa395);
    }
}

function court(world) {
    const batch = new Batch();
    // Os dois patamares têm apenas 12 cm de desnível. O piso externo cobre os quatro cantos.
    batch.add('stoneWall', block(34, 3, 48), trs(0, -3, 0), 0xb6b8b8, 2.8);
    batch.add('slate', turned([[14.5, -0.1], [14.5, 0.09], [14.46, 0.12], [0, 0.12]], 64), null, 0xd3c9b9, 2.2);
    world.decks.push((x, z) => Math.hypot(x, z) < 14.5 ? 0.12 : -Infinity);
    for (const r of [2, 2.3, 11.8, 12.1]) {
        batch.add('brass', new THREE.RingGeometry(r, r + 0.055, 80), trs(0, 0.13, 0, 0, 1, -Math.PI / 2));
    }
    for (let i = 0; i < 12; i++) {
        const a = TAU * i / 12;
        batch.add('brass', new THREE.OctahedronGeometry(1),
            trs(3.3 * Math.sin(a), 0.12, 3.3 * Math.cos(a), a, [0.24, 0.022, i % 2 ? 0.82 : 1.38]));
    }
    for (const side of [-1, 1]) {
        tower(batch, side * 7, 21, side < 0 ? 13 : 9, side * 2);
        tower(batch, side * 17, -14, side < 0 ? 7 : 11, side);
        for (let i = 0; i < 8; i++) {
            const z = -18 + 5.2 * i;
            const h = 1.9 + 1.45 * Math.sin(2.7 * i + side);
            batch.add('mossStone', block(1.25, h + 0.5, 5.24), trs(15 * side, -0.5, z), 0xb5beab, 1.8);
            if (i < 1 || i > 6) continue;
            const x = side * 12.5;
            const broken = i % 3 ? 0.8 : 0;
            batch.add('stoneBlock', column({ height: broken ? h + 1 : 6.8, radius: 0.5, broken, seed: i, flutes: 8 }),
                trs(x, -0.12, z), 0xc4c9ce, 1.8);
            world.addCollider(x, z, 0.8, { top: broken ? h + 1 : 6.8 });
        }
        for (let i = 0; i < 3; i++) {
            const x = side * (3.7 + 2.4 * i);
            batch.add('stoneWall', block(2.4, 3 + 1.25 * i, 1.5), trs(x, -0.3, 20.5), 0xc8c4b6);
        }
        world.addWall(2.65 * side, 20.1, 14 * side, 20.1, 0.6, { top: 4 });
        // Arcos em ruínas nas galerias laterais.
        for (const z of [-5, 5.4]) {
            batch.add('stoneDark', arch({ span: 4.35, pier: 0.78, rise: 3.8, crown: 0.62, flat: false }),
                trs(side * 13.4, -0.1, z, Math.PI / 2), 0xdfd5c2, 1.6);
            for (const k of [-1, 1]) world.addCollider(side * 13.4, z + k * 2.56, 0.48, { top: 5 });
        }
    }
    batch.add('stoneBlock', arch({ span: 4.8, rise: 4, pier: 1.4, thick: 2.1, crown: 0.86, ogival: 1.2 }),
        trs(0, -0.18, 20.6), 0xb9b4aa, 2.4);
    batch.add('stoneLight', arch({ span: 4.48, rise: 3.85, pier: 0.44, thick: 0.55, crown: 0.4, ogival: 1.2, flat: false }),
        trs(0, -0.18, 19.55), 0xe7cf9d, 1.3);
    for (const x of [-2.5, 2.5]) world.addCollider(x, 19.5, 0.43, { top: 6 });
    const bars = new Batch();
    for (let i = -4; i <= 4; i++) bars.add('iron', new THREE.CylinderGeometry(0.069, 0.035, 7, 8), trs(0.48 * i, 3.45, 0));
    for (const h of [0.5, 2.3, 4]) bars.add('iron', block(4.7, 0.15, 0.2), trs(0, h, 0));
    const gate = own(bars.build({ name: 'Grade' }));
    gate.position.z = 20.6;
    world.group.add(gate);
    world.updateFns.push((t, dt) => {
        if (world.lit === 3) gate.position.y = Math.min(5, gate.position.y + 3.4 * dt);
    });
    return batch;
}

export function buildRuins(ctx) {
    const world = new ChapterWorld(ctx);
    world.bounds = { minX: -13.9, maxX: 13.9, minZ: -21, maxZ: 20 };
    world.spawn = { x: 0, z: -18, yaw: 0 };
    world.overview.set(6, 10, -22);
    world.overviewLook.set(0, 1.3, 1);
    world.gear = { drawn: true, lantern: true };
    world.lit = 0;
    highlands(world);
    const batch = court(world);
    const exit = world.addInteract({
        x: 0, z: 19, r: 2.4, id: 'gate', kind: 'goal', name: 'Portão',
        label: 'Fugir rumo a Valfenda', done: true
    });
    world.goal = exit.id;
    const gateLight = lightShaft(9, 1.8, 0xffc572);
    gateLight.position.set(0, 0.1, 19);
    gateLight.visible = false;
    world.group.add(gateLight);
    world.disposers.push(() => gateLight.material.dispose());

    const fires = [[-7, -4], [7, -4], [0, 10]].map(([x, z], index) => {
        const f = { x, z, r: 2.2, name: 'Braseiro', burning: false, pulse: 0 };
        const y = world.heightAt(x, z);
        batch.add('stoneBlock', turned([[1.2, -0.15], [1.2, 0.1], [1.12, 0.16], [0, 0.16]], 20), trs(x, y, z));
        addBrazier(batch, trs(x, y + 0.16, z), { h: 1.05 });
        world.addCollider(x, z, 0.55, { top: 1.5 });
        const beam = lightShaft(7, 0.8, 0x69ceff);
        beam.position.set(x, y + 1.1, z);
        const glow = halo(0x73dfff, 2.2, 0.75);
        glow.position.set(x, y + 1.38, z);
        const rim = own(new THREE.Mesh(new THREE.RingGeometry(0.955, 1, 56), new THREE.MeshBasicMaterial({
            color: 0x67dfff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
        })));
        rim.rotation.x = -Math.PI / 2;
        rim.position.set(x, y + 0.028, z);
        rim.scale.setScalar(f.r);
        world.group.add(beam, glow, rim);
        const light = world.addLight(x, y + 1.7, z, 0x65caff, 10, 15);
        world.disposers.push(() => { beam.material.dispose(); glow.material.dispose(); rim.material.dispose(); });
        world.updateFns.push((t, dt) => {
            if (!f.burning) {
                const pulse = Math.sin(3 * t + index);
                beam.material.uniforms.uOpacity.value = 0.25 + 0.09 * pulse;
                rim.material.opacity = 0.57 + 0.22 * pulse;
                return;
            }
            f.pulse = Math.min(1, f.pulse + dt * 1.25);
            rim.scale.setScalar(f.r + 6 * f.pulse);
            rim.material.opacity = 1 - f.pulse;
            rim.visible = f.pulse < 1;
            if (light) light.intensity = 42 + Math.sin(12 * t + index) * 4 + 55 * (1 - f.pulse);
        });
        f.ignite = () => {
            f.burning = true;
            beam.visible = glow.visible = false;
            rim.material.color.setHex(0xffae55);
            light?.color.setHex(0xff9239);
            addFire(world, x, y + 1.2, z, { light: false, size: 1.75 });
        };
        return f;
    });
    world.group.add(own(batch.build({ name: 'Fortaleza' })));
    world.goalItem = fires[0];

    for (const [x, z] of [[-4, -7], [4, -7], [-3, 6], [4, 9]]) {
        const hero = makeDarkRider(world.q.npc);
        world.pending.push(hero.equip({ handR: 'sword' }));
        world.group.add(hero.object);
        world.disposers.push(() => hero.dispose());
        const guard = new GoblinAI(hero, x, z, { hp: 2, speed: 2.65, heightAt: world.heightAt });
        guard.aggro = 14;
        guard.yaw = guard.group.rotation.y = Math.PI;
        world.goblins.push(guard);
    }

    // Uma chama expulsa as sombras em um raio de 8 m. A terceira limpa o pátio inteiro.
    world.play = (dt, player) => {
        if (world.lit === fires.length) return;
        const fire = fires.find(f => !f.burning && Math.hypot(f.x - player.x, f.z - player.z) <= f.r);
        if (!fire) return;
        fire.ignite();
        world.lit++;
        const cleared = world.lit === fires.length;
        for (const guard of world.goblins) {
            if (guard.alive && (cleared || Math.hypot(guard.x - fire.x, guard.z - fire.z) <= 8)) {
                guard.hp = 1;
                guard.hit(fire.x, fire.z);
            }
        }
        if (cleared) {
            world.goalItem = exit;
            exit.done = false;
            gateLight.visible = true;
        } else world.goalItem = fires.find(f => !f.burning);
        return {
            reward: 50, heal: 1,
            message: cleared ? 'A grade se abre.' : 'O fogo afasta as sombras.',
            objective: cleared ? 'Cruze o portão iluminado.' : `Reacenda os três braseiros. ${world.lit}/3`
        };
    };

    const lamp = new THREE.PointLight(0xffba60, 5, 10, 1.6);
    world.group.add(lamp);
    world.updateFns.push((t, dt, p) => { if (p) lamp.position.set(p.x, p.y + 1, p.z); });
    const at = { x: 4.4, z: 17.25, yaw: -2.55 };
    const arwen = makeElf(4, world.q.npc);
    const scout = new Extra(arwen, { ...at, heightAt: world.heightAt, lookRange: 8 });
    const horse = createCreature('horse', { coat: 'grey', saddle: true, detail: world.q.npc });
    horse.object.position.set(7.55, world.heightAt(7.55, 16), 16);
    horse.object.rotation.y = -2.44;
    const horseIdle = { mode: 'idle', groundFn: world.heightAt };
    world.group.add(arwen.object, horse.object);
    world.extras.push(scout);
    world.disposers.push(() => { arwen.dispose(); horse.dispose(); });
    const rescue = world.addInteract({ ...at, r: 2.5, id: 'arwen', kind: 'talk', speaker: 'Arwen', label: 'Falar com Arwen', done: true,
        lines: ['Frodo, vim de Valfenda para buscá-lo. Os Nazgûl estão voltando.',
            'Meu cavalo pode nos levar até Elrond. Atravesse o portão assim que estiver pronto.'] });
    let arwenArrived = false;
    world.updateFns.push((t, dt) => {
        arwen.object.visible = horse.object.visible = world.lit === fires.length;
        if (!arwen.object.visible) return;
        if (!arwenArrived) { rescue.done = false; arwenArrived = true; }
        horse.update(dt, horseIdle);
    });
    addAmbient(world, {
        count: 40, life: 12, spread: new THREE.Vector3(18, 0.45, 18), velocity: new THREE.Vector3(0.6, 0.05, 0.1),
        velocitySpread: new THREE.Vector3(0.15, 0.1, 0.15), turbulence: 0.4, size: [3, 6], color: 0x95c0e7, opacity: 0.12
    }, { y: 0.4 });
    world.route = [[0, -17], [-7, -6.5], [0, -1], [7, -6.5], [5, 4], [0, 7]];
    world.routeOptions = { step: 3.2, sway: 0.3 };
    makePage(world, 10, 5, 'ruins-page');
    return world;
}
