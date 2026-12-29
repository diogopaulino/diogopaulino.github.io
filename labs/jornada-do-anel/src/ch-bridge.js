/** Khazad-dûm: Gandalf enfrenta o Balrog e sustenta a ponte com o cajado. */
import * as THREE from 'three';
import { seeded, smoothstep } from '../../shared/gfx/core.js';
import { ChapterWorld, addAmbient, addFire, halo, lightShaft, makePage, own } from './world.js?v=43';
import { Batch, addBrazier, arch, block, column, stoneBridge, trs } from './build.js?v=41';
import { createBalrog } from './bridge-balrog.js?v=43';

const BOSS_Z = 28.8;
const CANTILEVER = 22.3;
const SPAN = 17.2;
const CENTER = CANTILEVER - SPAN / 2;
const WIDTH = 4.43;
const RADIUS = 2.7;
const WINDUP = 1.42;
const WINDOW = 3.1;
const MARKS = 3;
const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;

function lightMesh(world, geometry, color, opacity) {
    const material = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(1.3), opacity, transparent: true,
        depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    const mesh = own(new THREE.Mesh(geometry, material));
    mesh.visible = false;
    world.group.add(mesh);
    world.disposers.push(() => material.dispose());
    return mesh;
}

function shockwave(world) {
    const ring = lightMesh(world, new THREE.RingGeometry(0.98, 1, 66).rotateX(-Math.PI / 2), 0xffa461, 0.7);
    const front = lightMesh(world, new THREE.RingGeometry(0.89, 1, 66).rotateX(-Math.PI / 2), 0xff7539, 0.77);
    const fill = lightMesh(world, new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), 0xff521a, 0.2);
    return (visible, at, progress, flare = false) => {
        ring.visible = front.visible = fill.visible = visible;
        if (!visible) return;
        ring.position.copy(at);
        front.position.copy(at);
        fill.position.copy(at);
        ring.scale.setScalar(RADIUS);
        front.scale.setScalar(Math.max(0.12, progress * RADIUS));
        fill.scale.setScalar(RADIUS * 0.99);
        fill.material.opacity = flare ? (1 - progress) * 0.37 : 0.11 + 0.16 * progress;
        front.material.opacity = flare ? (1 - progress) * 0.89 : 0.48 + 0.42 * progress;
        ring.material.opacity = flare ? (1 - progress) * 0.58 : 0.35 + 0.48 * progress;
    };
}

export function buildBridge(ctx) {
    const world = new ChapterWorld(ctx);
    world.look = 'gandalf';
    world.gear = { drawn: true, staff: true, magicGuard: true, shield: true };
    world.spawn = { x: 0, z: 0.5, yaw: 0 };
    world.bounds = { minX: -10.6, maxX: 10.6, minZ: -3, maxZ: 24.2 };
    world.camBounds = { minX: -14.3, maxX: 14.3, minZ: -7.8, maxZ: 36.3, maxY: 16 };
    world.overview.set(-9.9, 5.85, -12.3);
    world.overviewLook.set(0, 2.7, 14.3);
    world.pitch = -0.09;
    world.fallY = -7;
    world.fogBase = -16;
    world.applyAtmosphere = stage => {
        stage.fill.intensity = 0.66;
        stage.fill.color.setHex(0xb8c3d8);
    };
    const bridge = stoneBridge({ length: SPAN, width: WIDTH, rise: 0.21, arches: 1, depth: 5.2, rail: false });
    world.ground = (x, z) => {
        if (z < 5.45 || z > 31.0) return 0;
        if (Math.abs(x) > WIDTH / 2) return -28;
        return z <= CANTILEVER ? bridge.deck(z - CENTER) : 0.036;
    };
    for (const side of [-1, 1]) {
        world.addWall(side * 2.6, 5.1, side * 2.6, 24.71, 0.46, { top: 0.45 });
        world.addWall(side * 2.8, 5.13, side * 12.1, 5.13, 0.43, { top: 0.46 });
    }

    const chamber = new Batch();
    chamber.add('slateDark', block(29, 1.24, 15), trs(0, -1.24, -2), 0xb4aea9, 2.6);
    chamber.add('slateDark', block(29, 1.24, 10), trs(0, -1.24, 36), 0xc5bab1, 2.6);
    chamber.add('rockDark', block(31, 2.3, 60), trs(0, 16.5, 13), 0xb2aaa0, 3.6);
    chamber.add('rockDark', block(31, 39, 2.1), trs(0, -22, 43), 0x97928c, 3.2);
    chamber.add('stoneDark', arch({ span: 7.1, pier: 3, rise: 7.9, crown: 1.2, ogival: 1, thick: 2.6 }),
        trs(0, 0, -8.61), 0xab9f91, 2.35);
    chamber.add('stoneDark', arch({ span: 6.1, pier: 7, rise: 8.8, crown: 1.3, ogival: 2.1, thick: 2.1 }),
        trs(0, 0, 34.56), 0x9c8373, 2.35);
    for (const [, geometry] of bridge.parts) {
        chamber.add('stoneDark', geometry, trs(0, 0, CENTER), 0xc5beb4, 2.1);
    }
    const rng = seeded(686);
    for (const side of [-1, 1]) {
        chamber.add('rockDark', block(2.4, 52, 57), trs(side * 15, -35, 13.5), 0x948377, 3.8);
        for (const z of [-2, 7, 20, 32.2, 38]) {
            const columnX = side * rng.range(11, 12.73);
            chamber.add('stoneDark', column({ height: 17.4, radius: 1.42, flutes: 8, broken: 0.5, seed: side * 7 + z }),
                trs(columnX, -0.34, z, side * 0.17), 0xa99c92, 2.7);
            chamber.add('rockDark', new THREE.DodecahedronGeometry(1, 1),
                trs(side * 12.1, -6.5, z, rng(), [2.7, 5.4, 2.7], 0.19, side * 0.33), 0x807369, 2.55);
        }
        addBrazier(chamber, trs(side * 4.9, 0, 1.7), { h: 1.24 });
        addFire(world, side * 4.9, 1.22, 1.7, { size: 1.22, intensity: 22, distance: 16 });
        world.addCollider(side * 4.9, 1.7, 0.56, { top: 1.52 });
        world.prop('rock_face_01', side * 12, 13 + side * 3, { height: 13, y: -11, ry: side * Math.PI * 0.42 });
    }
    world.group.add(own(chamber.build({ name: 'abismo de Khazad-dûm' })));

    const fragments = [];
    for (let row = 0; row < 8; row++) {
        const z = CANTILEVER + 0.66 + row * 1.17;
        for (let side = -1; side <= 1; side += 2) {
            const x = side * rng.range(0.99, 1.11);
            const rocks = new Batch();
            rocks.add('stoneDark', block(2.19, 0.46, 1.21, 0.07), trs(0, -0.42, 0, side * rng.range(-0.033, 0.033)),
                0xc3b8ad, 1.69);
            rocks.add('rockDark', new THREE.DodecahedronGeometry(1, 0), trs(side * 0.92, -0.91, 0.12, rng(), [0.36, 0.79, 0.55]),
                0x9e8479, 1.5);
            const piece = own(rocks.build({ name: 'laje da ponte' }));
            piece.position.set(x, 0.016, z);
            world.group.add(piece);
            fragments.push({ piece, x, z, delay: rng.range(0.0, 0.32) + Math.abs(z - 26) * 0.065, drift: side * rng.range(0.12, 1.17) });
        }
    }
    const lowLight = new THREE.PointLight(0xe05d25, 97, 40, 1.18);
    lowLight.position.set(-1.3, -8.3, 22.83);
    const rim = new THREE.PointLight(0x9ab8d5, 77, 32, 1.3);
    rim.position.set(-4.9, 7.15, 12.3);
    const rear = new THREE.PointLight(0xf36d33, 124, 31, 1.36);
    rear.position.set(3.5, 4.3, 33.6);
    world.group.add(lowLight, rim, rear);
    for (const side of [-1, 1]) {
        const heatShaft = lightShaft(24, 5.2, 0xa5391f);
        heatShaft.position.set(side * 8.1, -15.7, 23.5 + side * 2.1);
        heatShaft.material.uniforms.uOpacity.value = 0.13;
        world.group.add(heatShaft);
        world.disposers.push(() => heatShaft.material.dispose());
        addAmbient(world, {
            count: 114, life: 6.5, origin: new THREE.Vector3(side * 5, -9, 22.3),
            spread: new THREE.Vector3(4.1, 0.6, 7.9), velocity: new THREE.Vector3(-side * 0.32, 3.15, 0.21),
            velocitySpread: new THREE.Vector3(0.52, 1.05, 0.53), turbulence: 1.33, size: [0.116, 0.027],
            color: 0xf16a2e, opacity: 0.88, additive: true, stretch: 0.3
        }, { follow: false });
    }
    const landslide = addAmbient(world, {
        count: 140, life: 1.58, spread: new THREE.Vector3(2.1, 0.6, 3.5), velocity: new THREE.Vector3(0.17, 2.25, 0.34),
        velocitySpread: new THREE.Vector3(3.5, 1.3, 2.52), turbulence: 1.43, size: [0.62, 2.14],
        color: 0x6e4f41, opacity: 0.4
    }, { follow: false });
    landslide.mesh.visible = false;
    const monster = createBalrog(world);
    monster.root.position.set(0.15, -5.95, BOSS_Z);
    monster.root.rotation.y = Math.PI;

    const warning = shockwave(world);
    const target = new THREE.Vector3(0, 0.08, 18.2);
    const ward = lightMesh(world, new THREE.RingGeometry(0.91, 1.03, 64), 0x9cdefc, 0.62);
    const wardHalo = halo(0xbcddff, 2.66, 0.78);
    wardHalo.visible = false;
    world.group.add(wardHalo);
    world.disposers.push(() => wardHalo.material.dispose());
    const flash = lightMesh(world, new THREE.CylinderGeometry(0.027, 0.063, 1, 10), 0xbbebff, 0.92);
    const flare = new THREE.PointLight(0xbadfff, 0, 30, 1.36);
    world.group.add(flare);
    const glyph = halo(0xffd19c, 2.8, 0.89);
    glyph.visible = false;
    world.group.add(glyph);
    world.disposers.push(() => glyph.material.dispose());
    const a = new THREE.Vector3(), b = new THREE.Vector3(), direction = new THREE.Vector3();
    const castFrom = new THREE.Vector3(), castTo = new THREE.Vector3();
    const fallFrom = new THREE.Vector3();

    world.goal = 'balrog';
    world.goalItem = { id: world.goal, kind: 'goal', name: 'Meio da ponte', x: 0, z: 13.5, r: 2.2, done: false };
    world.route = [[0, 2], [0, 5.8], [0, 8.4], [0, 11], [0, 13.1], [0, 16.6], [0, 19.2], [0, 21.4]];
    world.routeOptions = { step: 2.55, sway: 0.16 };
    makePage(world, 3.65, 0.5, 'bridge-page');
    let phase = 'approach', age = 0, shown = 0, seals = 0, cast = 0, guardFlash = 0;
    const instruction = () => 'Proteja-se da onda. Acerte o Balrog exposto · ' + seals + '/3';

    function enter(next) {
        phase = next;
        age = 0;
    }

    function castBolt(player) {
        const gem = player.staff?.userData.gem;
        if (gem) gem.getWorldPosition(castFrom);
        else player.hero.sockets.handR.getWorldPosition(castFrom);
        castTo.set(monster.root.position.x, monster.root.position.y + 4.9, BOSS_Z - 0.72);
        cast = 0.41;
    }

    world.updateFns.push((t, dt, player) => {
        if (!player) return;
        const collapse = phase === 'collapse';
        const falling = collapse ? smoothstep(0.46, 1.99, age) : 0;
        const down = collapse ? Math.max(0, age - 0.53) : 0;
        const heat = phase === 'windup' ? 0.9 + age * 0.54 : phase === 'open' ? 0.86 : 1.22;
        const attack = phase === 'windup' ? 0.05 + 0.25 * (age / WINDUP) : phase === 'open' ? 0.46 + 0.52 * age / WINDOW : undefined;
        monster.root.position.y = -5.95 + shown * 5.34 + 0.077 * Math.sin(t * 1.6) - 7 * down ** 2;
        monster.root.position.z = BOSS_Z + falling * 1.4;
        monster.root.rotation.z = -falling * 0.48;
        monster.root.rotation.x = falling * 0.62;
        monster.root.visible = falling < 0.97;
        monster.pose(t, dt, heat * (1 - falling * 0.62), attack, falling, player);
        warning(phase === 'windup' || (phase === 'open' && age < 0.34), target,
            phase === 'windup' ? Math.min(1, age / WINDUP) : clamp(age / 0.34, 0, 1), phase === 'open');
        glyph.visible = phase === 'open' && seals < MARKS;
        glyph.position.set(monster.root.position.x, monster.root.position.y + 4.85, BOSS_Z - 0.83);
        glyph.material.opacity = 0.34 + 0.28 * Math.sin(t * 8.5) ** 2;
        ward.visible = wardHalo.visible = player.guarding && !collapse;
        if (ward.visible) {
            ward.position.set(player.x + Math.sin(player.yaw) * 0.66, player.y + 1.0, player.z + Math.cos(player.yaw) * 0.66);
            ward.rotation.y = player.yaw;
            ward.scale.setScalar(0.9 + 0.08 * Math.sin(t * 5) + guardFlash * 0.37);
            ward.material.opacity = 0.43 + 0.5 * guardFlash;
            wardHalo.position.copy(ward.position);
            wardHalo.material.opacity = 0.24 + 0.47 * guardFlash;
        }
        guardFlash = Math.max(0, guardFlash - dt * 3.5);
        cast = Math.max(0, cast - dt);
        if (cast) {
            const amount = Math.min(1, cast * 4);
            a.copy(castFrom);
            b.copy(castTo);
            direction.subVectors(b, a);
            flash.position.copy(a).addScaledVector(direction, 0.5);
            flash.quaternion.setFromUnitVectors(UP, direction.normalize());
            flash.scale.set(0.47 + amount * 0.71, a.distanceTo(b), 0.47 + amount * 0.71);
            flash.material.opacity = amount * 0.93;
        }
        flash.visible = cast > 0;
        flare.position.copy(cast ? a : player.root.position).y += 0.73;
        flare.intensity = 11 + cast * 190 + guardFlash * 54;
        lowLight.intensity = 92 + heat * 10 + Math.sin(t * 5.7) * 8;
        if (!collapse) return;
        landslide.mesh.visible = age > 0.21 && age < 1.83;
        landslide.uniforms.uOrigin.value.set(0.16, -0.19 - down * 1.13, 26.5);
        for (const { piece, x, z, delay, drift } of fragments) {
            const d = Math.max(0, age - 0.16 - delay);
            piece.position.set(x + d * drift, 0.016 - 4.9 * d ** 2, z + d * 0.57);
            piece.rotation.set(d * 0.5, d * 0.38 * drift, d * drift);
        }
    });

    world.play = (dt, p, info) => {
        age += dt;
        shown += ((p.z >= 9.15 ? 1 : 0.36) - shown) * (1 - Math.exp(-3.35 * dt));
        if (phase === 'collapse') {
            const step = smoothstep(0.02, 0.85, age);
            p.x = fallFrom.x * (1 - step);
            p.z = THREE.MathUtils.lerp(fallFrom.z, CANTILEVER + 0.53, step);
            p.y = THREE.MathUtils.lerp(fallFrom.y, 0.12, step) - 5.8 * Math.max(0, age - 1.12) ** 2;
            p.yaw = p.facing = 0;
            p.sync();
            if (age > 1.12 && p.pose !== 'fall') p.setPose('fall');
            if (age > 2.35) return { finish: true };
            return;
        }
        if (phase === 'approach') {
            if (p.z < 12.2) return;
            world.goalItem.done = true;
            enter('between');
            return { thunder: true, message: 'O Balrog tomou a ponte.', objective: instruction() };
        }
        if (phase === 'between' && age >= 0.73) {
            target.set(clamp(p.x, -1.15, 1.15), world.heightAt(0, p.z) + 0.086, clamp(p.z, 8.2, 22.05));
            enter('windup');
            return { message: 'O Balrog ergue a espada.' };
        }
        if (phase === 'windup' && age >= WINDUP) {
            enter('open');
            const clearance = p.y - world.heightAt(p.x, p.z);
            const inWave = Math.hypot(target.x - p.x, target.z - p.z) < RADIUS;
            if (inWave && p.guarding) {
                guardFlash = 1;
                return { thunder: true, message: 'O escudo resistiu. Use o cajado!', objective: instruction() };
            }
            const damage = inWave && clearance < 0.22 && p.dodgeT <= 0;
            return { thunder: true, damage, message: 'O Balrog se expôs. Use o cajado!' };
        }
        if (phase === 'open') {
            if (age >= WINDOW) enter('between');
            else if (info?.strike) {
                castBolt(p);
                const dz = BOSS_Z - p.z;
                const heading = (Math.cos(p.facing) * dz - Math.sin(p.facing) * p.x) / Math.hypot(p.x, dz);
                if (dz > 13.35 || heading < 0.33) return { message: 'Aproxime-se e volte o cajado para o Balrog.' };
                seals++;
                if (seals < MARKS) {
                    enter('between');
                    return { reward: 65, heal: 1, message: 'O cajado deteve o Balrog.', objective: instruction() };
                }
                fallFrom.set(p.x, p.y, p.z);
                world.fallY = -Infinity;
                enter('collapse');
                return { thunder: true, reward: 240, message: 'A ponte cedeu!', objective: 'O Balrog caiu no abismo.' };
            }
        }
    };
    return world;
}
