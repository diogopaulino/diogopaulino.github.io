/** Câmara de Mazarbul: defesa do túmulo, duelo contra o troll e saída leste. */
import * as THREE from 'three';
import { seeded, smoothstep } from '../../shared/gfx/core.js';
import { createDetailedHero } from './cast-detail.js?v=44';
import { ChapterWorld, addAmbient, addFire, lightShaft, makePage, own } from './world.js?v=44';
import { Batch, addBrazier, arch, block, column, trs } from './build.js?v=41';
import { Extra, GoblinAI, makeGoblin, makeWizard } from './actors.js?v=44';
import { makeStaff } from './ch-shire.js?v=44';
import { Duel } from './duel.js?v=44';

const TOMB_Z = 12.6;
const DOOR_Z = 33.4;
const TROLL_ARENA = { minX: -11.7, maxX: 11.7, minZ: 17.4, maxZ: 32.8,
    chaseX: 8.3, chaseMinZ: 19.2, chaseMaxZ: 30.6 };

function inscription(world) {
    const surface = document.createElement('canvas');
    surface.width = 768;
    surface.height = 256;
    const brush = surface.getContext('2d');
    const depth = brush.createLinearGradient(0, 0, surface.width, surface.height);
    depth.addColorStop(0, '#aba395');
    depth.addColorStop(0.41, '#918a7e');
    depth.addColorStop(1, '#756d62');
    brush.fillStyle = depth;
    brush.fillRect(0, 0, surface.width, surface.height);
    const rng = seeded(859);
    for (let i = 0; i < 5250; i++) {
        const light = rng() > 0.43;
        brush.fillStyle = light ? '#ede1ca35' : '#211d1a44';
        brush.fillRect(rng() * 768, rng() * 256, rng.range(0.6, 3.2), rng.range(0.5, 1.6));
    }
    brush.textAlign = 'center';
    brush.strokeStyle = '#645b4d';
    brush.lineWidth = 3;
    brush.strokeRect(13, 13, 742, 230);
    brush.strokeRect(23, 23, 722, 210);
    for (const [line, y, size] of [['B A L I N', 116, 61], ['F I L H O   D E   F U N D I N', 167, 28],
        ['S E N H O R   D E   M O R I A', 205, 23]]) {
        brush.font = 'bold ' + size + 'px Georgia, serif';
        brush.fillStyle = '#d0c6b3';
        brush.fillText(line, 384, y + 2.2);
        brush.fillStyle = '#4d4539';
        brush.fillText(line, 384, y);
    }
    const map = new THREE.CanvasTexture(surface);
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.93 });
    const slab = own(new THREE.Mesh(new THREE.PlaneGeometry(3.04, 1.01).rotateX(-Math.PI / 2), material));
    slab.position.set(0, 1.125, TOMB_Z);
    world.group.add(slab);
    world.disposers.push(() => { map.dispose(); material.dispose(); });
}

function gate(world) {
    const batch = new Batch();
    for (let i = -4; i <= 4; i++) {
        batch.add('iron', new THREE.CylinderGeometry(0.064, 0.047, 5.85, 9), trs(i * 0.515, 2.9, 0));
    }
    for (const y of [0.46, 1.68, 3.12, 4.5]) {
        batch.add('iron', block(4.8, 0.18, 0.16), trs(0, y, 0), 0xb1a598);
    }
    const frame = own(batch.build({ name: 'grade de Mazarbul' }));
    frame.position.z = DOOR_Z + 0.38;
    world.group.add(frame);
    return frame;
}

export function buildBalin(ctx) {
    const world = new ChapterWorld(ctx);
    world.look = 'gimli';
    world.gear = { drawn: true, lantern: false, weapon: 'axe' };
    world.spawn = { x: 0, z: 2.5, yaw: 0 };
    world.bounds = { minX: -11.6, maxX: 11.6, minZ: -2, maxZ: 35.3 };
    world.camBounds = { minX: -11.8, maxX: 11.8, minZ: -3.5, maxZ: 36.1, maxY: 12.9 };
    world.fogBase = -1.2;
    world.overview.set(-8.3, 7.7, -12.6);
    world.overviewLook.set(0, 1.2, 14.2);
    world.applyAtmosphere = stage => {
        stage.fill.intensity = 0.77;
        stage.fill.color.setHex(0xafbbc4);
    };

    const room = new Batch();
    room.add('slateDark', block(25, 1.25, 50, 0.065), trs(0, -1.25, 16), 0xf0e9db, 2.1);
    room.add('rockDark', block(28, 2, 50, 0.08), trs(0, 13.3, 16), 0xb4afa4, 3.7);
    room.add('stoneDark', arch({ span: 5.2, pier: 3.2, rise: 6.8, thick: 2.3, crown: 1.25, ogival: 0.85 }),
        trs(0, 0, -4.9), 0xb7afa1, 2.2);
    room.add('stoneDark', arch({ span: 4.65, pier: 9.8, rise: 4.65, thick: 2.1, crown: 1.2, ogival: 1.0 }),
        trs(0, 0, DOOR_Z + 1.23), 0xbab4ab, 2.2);
    room.add('stoneDark', block(25, 7.5, 2.1), trs(0, 6.8, DOOR_Z + 1.2), 0xaca59a, 2.6);
    room.add('stoneDark', block(25, 14, 1.6), trs(0, -0.2, -6.9), 0xa6a196, 2.6);
    for (const side of [-1, 1]) {
        room.add('stoneDark', block(2, 14.2, 44.6), trs(side * 12.9, -0.27, 15), 0xb4afa8, 2.6);
        room.add('stoneBlock', block(0.42, 0.63, 42), trs(side * 11.92, 0, 15), 0xa59b8d, 2.3);
        world.addWall(side * 2.6, DOOR_Z, side * 12.3, DOOR_Z, 0.5, { top: 5, block: true });
        for (const z of [5.1, 15.8, 27.6]) {
            const x = side * 9.6;
            room.add('stoneDark', column({ height: 12.25, radius: 0.72, flutes: 9, depth: 0.12, capital: 0.93, base: 1.12 }),
                trs(x, 0, z), 0xcac2b3, 2.2);
            room.add('stoneBlock', arch({ span: 4.12, pier: 0.75, rise: 4.7, thick: 0.76, crown: 0.61, ogival: 1.02 }),
                trs(side * 11.32, 0.1, z, Math.PI / 2), 0xb9ac9b, 2.12);
            world.addCollider(x, z, 1.08, { top: 13, block: true });
        }
        for (const z of [7.7, 21.4, 29.9]) {
            const x = side * 8.4;
            addBrazier(room, trs(x, 0, z), { h: 1.22, r: 0.38 });
            addFire(world, x, 1.22, z, { size: 0.98, distance: 19, intensity: 24, light: !world.low || z !== 21.4 });
            world.addCollider(x, z, 0.55, { top: 1.45 });
        }
    }
    for (const z of [5.1, 15.8, 27.6]) {
        room.add('stoneDark', arch({ span: 18.45, pier: 0.6, rise: 9.35, thick: 1.5, crown: 0.76, ogival: 1.75 }),
            trs(0, 0, z), 0xbcb8ad, 2.6);
    }

    // Lápide e plataforma baixa mantêm espaço para os trajetos nos dois lados.
    room.add('stoneBlock', block(4.7, 0.24, 2.55, 0.075), trs(0, 0, TOMB_Z), 0xbcb5a4);
    room.add('stoneDark', block(3.35, 0.62, 1.38, 0.09), trs(0, 0.24, TOMB_Z), 0xc3b8a8);
    room.add('stoneLight', block(3.54, 0.26, 1.56, 0.085), trs(0, 0.86, TOMB_Z), 0xbbae9c);
    for (const x of [-0.93, 0.93]) {
        room.add('stoneBlock', block(0.21, 0.47, 1.42, 0.045), trs(x, 0.34, TOMB_Z), 0xc7baaa);
    }
    world.decks.push((x, z) => Math.abs(x) < 2.35 && Math.abs(z - TOMB_Z) < 1.28 ? 0.24 : -Infinity);
    world.addWall(-1.27, TOMB_Z, 1.27, TOMB_Z, 0.69, { top: 1.16, block: true });
    inscription(world);
    const debrisRng = seeded(23);
    for (let i = 0; i < (world.low ? 32 : 65); i++) {
        const side = debrisRng.sign();
        const x = side * debrisRng.range(5.55, 11.6);
        const z = debrisRng.range(-2.1, 32.8);
        const size = debrisRng.range(0.08, 0.46);
        const color = i % 3 ? 0xb0a798 : 0x85837a;
        room.add('rockDark', new THREE.DodecahedronGeometry(1, 0),
            trs(x, size * 0.27, z, debrisRng(), [size * 1.7, size * 0.77, size], debrisRng() * 0.8), color, 0.75);
    }
    world.group.add(own(room.build({ name: 'Câmara de Mazarbul' })));
    world.prop('large_castle_door', -10.3, 1.6, { height: 4.65, ry: 1.3 });
    world.prop('rock_09', 10.4, 9.3, { height: 0.88, ry: 1.78 });
    world.prop('wooden_crate_01', -10.13, 20.42, { height: 0.67, ry: 0.72 });
    world.prop('wine_barrel_01', 10.6, 26.4, { height: 0.91, ry: 0.62 });
    const grate = gate(world);
    const moon = lightShaft(12.85, 2.1, 0xb7d7e5);
    moon.position.set(0, 0.24, TOMB_Z);
    moon.rotation.z = 0.19;
    moon.material.uniforms.uOpacity.value = 0.09;
    world.group.add(moon);
    const tombLight = new THREE.SpotLight(0xd1e0f6, 310, 25, 0.29, 0.82, 1.55);
    tombLight.position.set(-2.8, 12.2, TOMB_Z + 0.35);
    tombLight.target.position.set(0, 0, TOMB_Z);
    const entranceBounce = new THREE.PointLight(0xb9c9df, 25, 13, 1.55);
    entranceBounce.position.set(-2.72, 3.52, 1.13);
    world.group.add(tombLight, tombLight.target, entranceBounce);
    const exitLight = lightShaft(6.8, 1.0, 0xf1c88d);
    exitLight.position.set(0, 0, DOOR_Z - 0.37);
    exitLight.visible = false;
    world.group.add(exitLight);
    world.disposers.push(() => { moon.material.dispose(); exitLight.material.dispose(); });
    addAmbient(world, {
        count: 59, life: 7.4, origin: new THREE.Vector3(0, 3.8, TOMB_Z),
        spread: new THREE.Vector3(2.5, 3.7, 2.4), velocity: new THREE.Vector3(0.19, -0.2, 0.1),
        velocitySpread: new THREE.Vector3(0.13, 0.19, 0.1), size: [0.047, 0.037],
        color: 0xc4cee1, opacity: 0.61, additive: true
    }, { follow: false });

    const gandalf = makeWizard(world.q.npc);
    const witness = { x: -4.1, z: 11.1, yaw: 1.4 };
    gandalf.attach('handR', makeStaff(), { position: [0, -0.86, 0], upright: true });
    world.group.add(gandalf.object);
    const wizard = new Extra(gandalf, { ...witness, heightAt: world.heightAt, lookRange: 7 });
    world.extras.push(wizard);
    world.disposers.push(() => gandalf.dispose());
    world.addInteract({ ...witness, r: 2.12, id: 'mazarbul', kind: 'talk', speaker: 'Gandalf',
        label: 'Ouvir a leitura do Livro de Mazarbul', done: false,
        lines: ['Balin tomou Moria por um tempo. O diário descreve a queda das portas e o fim da colônia.',
            'As batidas continuam. Deixe o corredor leste livre, Gimli.'] });
    makePage(world, 3.47, 12.7, 'balin-page');

    const enemies = [[-6.2, 19.2], [5.6, 20.5], [-4.2, 26], [6.55, 27.1], [0.45, 27.6]].map(([x, z], i) => {
        const hero = makeGoblin(i, world.q.npc, i === 2);
        world.pending.push(hero.equip({ handR: i === 2 ? 'sword' : 'axe' }));
        hero.object.visible = false;
        world.group.add(hero.object);
        world.disposers.push(() => hero.dispose());
        const orc = new GoblinAI(hero, x, z, { hp: i === 2 ? 3 : 2, speed: i === 2 ? 2.25 : 2.68, heightAt: world.heightAt });
        orc.aggro = 38;
        orc.group.rotation.y = orc.yaw = Math.PI;
        return orc;
    });
    const troll = createDetailedHero({ preset: 'giant', detail: world.low ? 1 : 2, height: 2.84, build: 1, fat: 0.44,
        skin: 0x79796d, eyeColor: 0x8a693b, top: 'none', hairStyle: 'bald', beard: 'none',
        bottom: 'loincloth', bottomColor: 0x4c4032, shoes: 'barefoot',
        proportions: { shoulders: 1.47, arms: 1.24, hands: 1.42, hunch: 0.48 },
        face: { brow: 1.83, jaw: 1.4, lips: 0.78, earOut: 1.08, tusks: 0.56 } });
    world.pending.push(troll.equip({ handR: { item: 'hammer', load: { height: 1.27 } } }));
    troll.object.visible = false;
    world.group.add(troll.object);
    world.disposers.push(() => troll.dispose());
    const boss = new Duel(troll, 0, 30, world, { arena: TROLL_ARENA, name: 'Troll das Cavernas', hp: 8, speed: 2.32 });

    const exit = world.addInteract({ kind: 'goal', id: 'east-gate', name: 'Portão leste', label: 'Cruzar o portão leste',
        x: 0, z: DOOR_Z + 0.43, r: 2.1, done: true });
    const tomb = { name: 'Túmulo de Balin', x: 0, z: TOMB_Z - 2.4, r: 1.9 };
    const center = { name: 'Salão do troll', x: 0, z: 21.1, r: 2.4 };
    world.goal = exit.id;
    world.goalItem = tomb;
    world.duelObjective = 'Cruze o portão leste da Câmara de Mazarbul.';
    world.route = [[0, 4], [0, 7], [-3.1, 10], [-3.5, 14.6], [0, 18], [0, 22.3], [1.7, 27], [0, 32.5]];
    world.routeOptions = { step: 3.35, sway: 0.25 };
    let phase = 0, open = 0;
    world.updateFns.push((t, dt) => {
        if (phase < 3) return;
        open = Math.min(1, open + dt * 0.85);
        grate.position.y = smoothstep(0, 1, open) * 5;
        exitLight.material.uniforms.uOpacity.value = 0.13 + 0.05 * Math.sin(t * 2.2);
    });
    world.play = (dt, p) => {
        if (phase === 0 && p.z >= 7) {
            phase = 1;
            for (const enemy of enemies) {
                enemy.group.visible = true;
                world.goblins.push(enemy);
            }
            world.goalItem = center;
            return { thunder: true, message: 'Orcs na Câmara de Mazarbul!',
                objective: 'Defenda o túmulo de Balin. Derrote os orcs.' };
        }
        if (phase === 1 && enemies.every(enemy => !enemy.alive)) {
            phase = 2;
            boss.group.visible = true;
            world.duel = boss;
            world.goblins.push(boss);
            return { thunder: true, heal: 1, message: 'O troll atravessou a porta.',
                objective: 'Pule a onda do martelo e contra-ataque durante a recuperação.' };
        }
        if (phase === 2 && !boss.alive) {
            phase = 3;
            exit.done = false;
            exitLight.visible = true;
            world.goalItem = exit;
            return { reward: 160, heal: 1, message: 'O caminho leste está livre.', objective: world.duelObjective };
        }
    };
    return world;
}
