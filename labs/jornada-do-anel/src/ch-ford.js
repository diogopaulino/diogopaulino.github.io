/** Vau do Bruinen: cavalgada com obstáculos, perseguição e travessia. */
import * as THREE from 'three';
import { fbm2, ridged2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { createCourse, createForest, createPath, createTerrain, createWater, scatter, scatterModel } from '../../shared/gfx/terrain.js';
import { ChapterWorld, addAmbient, lightShaft, makePage, own } from './world.js?v=44';
import { loadGLTF } from '../../rastro-vermelho/src/assets.js?v=14';
import { makeBearer, makeDarkRider, mount, turnTo } from './actors.js?v=44';
import { fordHorse } from './horse-detail.js?v=44';

const END = 147;
const BANK = 128;
const WIDTH = 6.2;
const clamp = THREE.MathUtils.clamp;
const tracks = [[-12, -2], [0, 0], [21, -2.4], [43, 2.7], [66, -4.1], [87, 3.35], [109, -1.8], [130, 0.6], [155, 2]];

function center(z) {
    for (let i = 1; i < tracks.length; i++) {
        const [nextZ, nextX] = tracks[i];
        if (z <= nextZ) {
            const [prevZ, prevX] = tracks[i - 1];
            return THREE.MathUtils.lerp(prevX, nextX, smoothstep(prevZ, nextZ, z));
        }
    }
    return tracks.at(-1)[1];
}

function bruinensFlood(world) {
    // A frente enrola para o lado do leito, com espuma mais opaca na crista.
    const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { time: { value: 0 }, life: { value: 0 } },
        vertexShader: /* glsl */ `
            uniform float time;
            varying vec2 coord;
            void main() {
                coord = uv;
                vec3 point = position;
                point.z += 2.3 * pow(coord.y, 2.7)
                    + 0.57 * sin(coord.x * 22.0 + time * 3.4);
                point.y *= 0.82 + 0.18 * sin(coord.x * 12.0 + time * 2.7);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float time;
            uniform float life;
            varying vec2 coord;
            float hash(vec2 p) { return fract(sin(dot(p, vec2(17.2, 51.9))) * 19539.38); }
            float grain(vec2 p) {
                vec2 i = floor(p), f = fract(p);
                f *= f * (3.0 - 2.0 * f);
                return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                    mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
            }
            void main() {
                float foam = grain(coord * vec2(36.0, 15.0) + vec2(time * 1.9, time * 4.1))
                    + 0.42 * grain(coord * vec2(100.0, 28.0) - time);
                float top = 0.79 + 0.19 * grain(vec2(coord.x * 15.0, time * 2.2));
                float edge = smoothstep(0.0, 0.17, coord.x) * (1.0 - smoothstep(0.83, 1.0, coord.x));
                float density = edge * (1.0 - smoothstep(top - 0.09, top, coord.y));
                float white = smoothstep(0.72, 1.12, foam + 0.72 * coord.y);
                vec3 water = mix(vec3(0.10, 0.29, 0.35), vec3(0.86, 1.01, 1.12), white);
                gl_FragColor = vec4(water, density * life * (0.62 + 0.37 * white));
                #include <colorspace_fragment>
            }
        `
    });
    const surge = new THREE.Group();
    for (let i = 0; i < 3; i++) {
        const face = own(new THREE.Mesh(new THREE.PlaneGeometry(21 - i * 2, 5.3 - i * 0.6, 30, 15), material));
        face.rotation.y = Math.PI * 0.5;
        face.position.set(-i * 1.5, 1.98 - i * 0.24, (i - 1) * 0.65);
        surge.add(face);
    }
    surge.visible = false;
    world.group.add(surge);
    world.disposers.push(() => material.dispose());
    return (elapsed) => {
        surge.visible = elapsed > 0 && elapsed < 2.55;
        if (!surge.visible) return;
        const x = -37 + 22 * elapsed;
        surge.position.set(x, -0.76, 112 + 0.0019 * x * x);
        material.uniforms.time.value = elapsed;
        material.uniforms.life.value = 1 - smoothstep(2.15, 2.55, elapsed);
    };
}

export function buildFord(ctx) {
    const world = new ChapterWorld(ctx);
    const { stage, tier } = ctx;
    world.look = 'arwen';
    world.gear = { unarmed: true };
    world.pilotPose = 'ride';
    world.spawnPitch = 0.22;
    world.pilotDistance = 6.2;
    world.spawn = { x: center(0), z: 0, yaw: 0 };
    world.bounds = { minX: -13, maxX: 13, minZ: -10, maxZ: END };
    world.overview.set(-12, 8, -24);
    world.overviewLook.set(-1, 2.4, 16);

    const pathSamples = Array.from({ length: 44 }, (_, i) => {
        const z = i * 4 - 14;
        return [center(z), z];
    });
    const path = createCourse(pathSamples, { width: 6.3 });
    const crossing = createCourse([[-78, 124], [-42, 119], [-16, 113], [0, 112], [25, 114], [49, 118], [79, 126]], { width: 11 });
    const terrain = createTerrain({
        tier, size: [158, 208], center: [0, 74], segments: world.low ? 120 : 168,
        layers: [{ set: 'brown_mud_leaves_01', scale: 3.5 }, { set: 'forest_leaves_02', scale: 3.5 },
            { set: 'mossy_rock', scale: 5.4 }, { set: 'aerial_rocks_02', scale: 5 }],
        heightFn(x, z) {
            const distance = Math.abs(x - center(z));
            const humps = (fbm2(3 + x * 0.054, z * 0.044, 4) - 0.35) * 5.7;
            const bluff = 21 * ridged2(x * 0.027, z * 0.034, 4) * smoothstep(13, 42, Math.abs(x));
            const rise = 2.7 * smoothstep(121, 145, z);
            const meadow = humps * smoothstep(4, 13, distance) + bluff + rise;
            const riverBed = crossing.dist(x, z, 26);
            const floor = THREE.MathUtils.lerp(meadow, -0.88, 1 - smoothstep(7.8, 16.2, riverBed));
            return floor + 0.18 * Math.sin(z * 0.12);
        }
    });
    world.terrain = terrain;
    world.ground = terrain.heightAt;
    world.group.add(terrain.object);
    createPath({ terrain, course: path, ruts: true, width: 5.3 });
    const water = createWater({ terrain, river: crossing, depth: 0.64, flow: 2.65, foam: 0.67,
        shallow: 0x5b9597, deep: 0x193c51, bank: 0x393e35, ripple: 0.45 });
    world.group.add(water.object);
    world.waters.push(water);

    const vegetation = scatter({
        terrain, count: Math.round(230 * world.q.trees), minDist: 4.25, seed: 23,
        area: { minX: -54, maxX: 54, minZ: -10, maxZ: 157 },
        keepOff: [path, crossing], margin: 1.7, slopeMax: 0.85
    });
    world.forest = createForest({
        terrain, renderer: stage.renderer, tier, placements: vegetation, seed: 29, variants: world.low ? 1 : 2,
        species: [{ kind: 'pinheiro', scale: [0.83, 1.38], weight: 3 },
            { kind: 'betula', weight: 2 }, { kind: 'salgueiro', weight: 1 }]
    });
    world.group.add(world.forest.object);
    const random = seeded(328);
    const banks = Array.from({ length: 32 }, () => {
        const z = random.range(7, 145);
        const x = center(z) + random.sign() * random.range(7.4, 18);
        return { x, z, s: random.range(0.65, 2.5), ry: random() * Math.PI * 2 };
    });
    world.pending.push(scatterModel({
        terrain, tier, model: 'rock_moss_set_01', placements: banks, height: .85, sink: .20,
        maxTriangles: world.low ? 950 : 2360, lodDistance: 28, range: 88
    }).then(group => {
        if (!group) return;
        group.traverse(mesh => {
            if (!mesh.isInstancedMesh) return;
            if (world.disposed) mesh.dispose();
            else world.disposers.push(() => mesh.dispose());
        });
        if (!world.disposed) world.group.add(group);
    }));

    // Cada tronco deixa uma faixa livre. Altura e largura do modelo são
    // as mesmas usadas pelo teste de impacto no eixo da cavalgada.
    const hazards = [
        { z: 24, offset: -3.55, half: 2.5, height: 0.56 },
        { z: 42, offset: 2.3, half: 1.8, height: 1.58 },
        { z: 59, offset: 3.15, half: 3.4, height: 0.61 },
        { z: 79, offset: -2.75, half: 1.72, height: 1.5 },
        { z: 97, offset: -3.4, half: 3.04, height: 0.63 },
        { z: 117, offset: 3.15, half: 1.69, height: 1.37 }
    ].map(hazard => ({ ...hazard, x: center(hazard.z) + hazard.offset, passed: false }));
    for (const { x, z, half, height } of hazards.filter(item => item.height > 1)) {
        world.prop('rock_09', x, z, { height, ry: .12 }).then(model => {
            if (model) model.scale.x *= 2 * half / model.userData.size.x;
        });
    }
    const trunkURL = new URL('../../rastro-vermelho/assets/dead-trunk.glb', import.meta.url);
    world.pending.push(loadGLTF(trunkURL.href).then(({ scene }) => {
        if (world.disposed) return;
        const box = new THREE.Box3().setFromObject(scene);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        for (const { x, z, half, height } of hazards.filter(item => item.height <= 1)) {
            const model = scene.clone(true);
            model.position.set(-center.x, -box.min.y, -center.z);
            model.traverse(part => { if (part.isMesh) part.castShadow = part.receiveShadow = true; });
            const fallen = new THREE.Group();
            fallen.add(model);
            fallen.position.set(x, world.ground(x, z) - .05, z);
            fallen.rotation.y = .13;
            fallen.scale.set(half * 2 / size.x, (height + .05) / size.y, .95 / size.z);
            world.group.add(fallen);
        }
    }));
    for (const sign of [-1, 1]) {
        world.prop('rock_09', sign * 9 + center(108), 108 + sign * 2.2, { height: 2.8, ry: sign * 0.76 });
        world.prop('tree_stump_01', sign * 7.8 + center(72), 72, { height: 0.95, ry: sign * 1.7 });
    }

    const white = fordHorse(world, { white: true, seed: 14, scale: 1.14 });
    const passenger = mount(white, makeBearer(world.q.npc), { forward: -0.59, lift: -0.035 });
    world.group.add(white.object);
    world.disposers.push(() => { passenger.dispose(); white.dispose(); });
    const horseState = { mode: 'idle', speed: 0 };
    const passengerState = { mode: 'ride', speed: 0, blend: 0.12 };
    const arwenState = { mode: 'ride', speed: 0, blend: 0.12 };
    const seat = new THREE.Vector3();
    const runners = Array.from({ length: world.low ? 3 : 5 }, (_, index) => {
        const horse = fordHorse(world, { seed: index + 1, scale: 1.06 + (index % 3) * 0.02 });
        const wraith = mount(horse, makeDarkRider(world.low ? 0 : 1));
        const z = -8 - (index % 3) * 3.4 - Math.floor(index / 3) * 4.9;
        const offset = (index % 3 - 1) * 3.2 + (index > 2 ? 0.9 : 0);
        horse.object.position.set(center(z) + offset, world.ground(center(z) + offset, z), z);
        world.group.add(horse.object);
        world.disposers.push(() => { wraith.dispose(); horse.dispose(); });
        return { horse, wraith, z, offset, lane: offset, speed: 8.3 + 0.26 * index, yaw: 0,
            gait: { mode: 'run' }, ride: { mode: 'ride', speed: 1 }, swept: false };
    });
    const spray = addAmbient(world, {
        count: 86, life: 0.57, spread: new THREE.Vector3(0.46, 0.08, 1.2), velocity: new THREE.Vector3(0.01, 1.6, -3.6),
        velocitySpread: new THREE.Vector3(2.3, 0.85, 1.1), accel: new THREE.Vector3(0, -3.7, 0),
        color: 0xe2f4f8, opacity: 0.72, size: [0.19, 0.057], stretch: 0.22
    }, { follow: false });
    const flood = bruinensFlood(world);
    const guide = lightShaft(8.5, 0.64, 0xe6d5a9);
    guide.position.set(center(END), world.ground(center(END), END), END);
    world.group.add(guide);
    world.disposers.push(() => guide.material.dispose());
    world.goal = 'far-bank';
    world.goalItem = world.addInteract({ id: world.goal, kind: 'goal', name: 'Margem de Valfenda',
        label: 'Alcançar Valfenda', x: center(END), z: END, r: 2.3, done: true });
    world.route = pathSamples.filter(([, z]) => z > 4 && z < END - 3).map(([x, z]) => [x, z, 0.96]);
    world.routeOptions = { step: 5.85, sway: 0.2, pull: 2.2 };
    makePage(world, center(91) + 3.2, 91, 'ford-page');
    world.page.r = 2.4;
    let jumpAge = 0, jumpHeight = 0, impact = 0, floodAge = 0, calledFlood = false, pendingCatch = false;

    function placeMount(p, dt, moving) {
        white.object.position.set(p.x, world.ground(p.x, p.z) + jumpHeight, p.z);
        white.object.rotation.set(0, p.yaw, -p.vx * 0.013, 'YXZ');
        horseState.mode = moving ? p.vz > 6 ? 'run' : 'trot' : 'idle';
        horseState.speed = moving ? p.vz : 0;
        horseState.air = jumpAge > 0;
        horseState.airProgress = jumpAge / (2 * 5.9 / 16.7);
        white.update(dt, horseState);
        passengerState.speed = p.vz * 0.18;
        passengerState.phase = white.state.phase;
        passenger.update(dt, passengerState);
        white.sockets.back.getWorldPosition(seat);
        p.y = seat.y - p.hero.seatHeight;
        p.sync();
        p.root.position.set(seat.x + Math.sin(p.yaw) * 0.1, p.y, seat.z + Math.cos(p.yaw) * 0.1);
        if (moving) {
            arwenState.speed = p.vz * 0.18;
            arwenState.phase = white.state.phase;
            p.hero.update(dt, arwenState);
        }
        const wet = p.z > 103 && p.z < 123;
        spray.mesh.visible = moving && wet;
        spray.uniforms.uOrigin.value.set(p.x, world.ground(p.x, p.z) + 0.34, p.z - 1.23);
    }

    world.updateFns.push((t, dt, p) => {
        if (!p) return;
        // Nas cenas o controlador de cavalgada não roda. O cavalo e os dois
        // corpos ainda assentam na sela, inclusive antes de sair do lugar.
        if (!p.vz) placeMount(p, Math.min(dt, 1 / 30), false);
    });

    world.pilot = (dt, p, input) => {
        const move = input.move;
        p.invuln = Math.max(0, p.invuln - dt);
        p.hurtT = Math.max(0, p.hurtT - dt);
        if (input.consumeJump() && !jumpAge && p.z < BANK) jumpAge = dt;
        if (jumpAge) {
            jumpHeight = Math.max(0, 5.9 * jumpAge - 8.35 * jumpAge ** 2);
            jumpAge = jumpHeight > 0 ? jumpAge + dt : 0;
        }
        const oldZ = p.z;
        const slow = smoothstep(136, END, p.z);
        const clearsFord = smoothstep(0.24, 0.92, floodAge);
        const desired = (8.8 + Math.max(0, move.z) * 1.9 + Number(move.sprint) * 1.45
            + Math.min(0, move.z) * 4.05) * (1 - 0.5 * impact) * (1 - 0.77 * slow);
        p.vx += (-move.x * 6.5 * (1 - slow) * (1 - clearsFord) - p.vx) * (1 - Math.exp(-9.5 * dt));
        p.vz += (desired - p.vz) * (1 - Math.exp(-6.5 * dt));
        p.z = Math.min(END, p.z + p.vz * dt);
        const offset = clamp(p.x - center(oldZ) + p.vx * dt, -WIDTH, WIDTH) * Math.exp(-(slow + clearsFord) * 2.2 * dt);
        p.x = center(p.z) + offset;
        const turn = Math.atan2(p.x - (center(oldZ) + offset - p.vx * dt), Math.max(0.3, (p.z - oldZ) * 5.2));
        p.yaw = p.facing = turnTo(p.yaw, turn, 1 - Math.exp(-7.3 * dt));
        // Já na margem protegida, a câmera contorna a montaria até enquadrar
        // a onda atrás de Arwen. O cavalo se realinha à trilha de Valfenda.
        p.camYaw = Math.PI + p.yaw * 0.28 - smoothstep(0.2, 1.35, floodAge) * 2.12;
        p.pose = 'ride';
        p.grounded = !jumpHeight;
        p.moving = true;
        placeMount(p, dt, true);
        impact = Math.max(0, impact - dt * 1.65);
        floodAge = p.z >= BANK ? floodAge + dt : 0;
        flood(floodAge);
        for (const runner of runners) {
            const previousX = center(runner.z) + runner.offset;
            runner.z = Math.min(p.z + 0.25, runner.z + runner.speed * dt);
            const gap = p.z - runner.z;
            runner.offset += (clamp(offset * 0.68 + runner.lane * (gap < 4 ? 0.23 : 0.78), -WIDTH, WIDTH)
                - runner.offset) * (1 - Math.exp(-1.4 * dt));
            if (floodAge && gap < 32 && runner.z > 101) {
                runner.swept = true;
                runner.offset += 13.9 * dt;
                runner.z = Math.min(runner.z, 121.8);
            }
            const x = center(runner.z) + runner.offset;
            const y = world.ground(x, runner.z) - (runner.swept ? smoothstep(0.3, 1.45, floodAge) * 1.58 : 0);
            const yaw = runner.swept ? Math.PI * 0.58 : Math.atan2((x - previousX) / dt, runner.speed);
            runner.yaw = turnTo(runner.yaw, yaw, 1 - Math.exp(-7 * dt));
            runner.horse.object.position.set(x, y, runner.z);
            runner.horse.object.rotation.set(0, runner.yaw, runner.swept ? -smoothstep(0.2, 1.3, floodAge) * 1.05 : 0);
            runner.horse.object.visible = !runner.swept || floodAge < 1.84;
            if (runner.horse.object.visible) {
                runner.gait.speed = runner.speed;
                runner.horse.update(dt, runner.gait);
                runner.ride.phase = runner.horse.state.phase;
                runner.wraith.update(dt, runner.ride);
            }
            if (!runner.swept && gap < 1.18 && Math.abs(x - p.x) < 1.05 && p.invuln <= 0) {
                runner.z -= 7.5;
                pendingCatch = true;
            }
        }
    };

    world.play = (dt, p) => {
        if (p.z >= END && floodAge > 1.75) {
            world.goalItem.done = false;
            return { finish: true };
        }
        if (floodAge && !calledFlood) {
            calledFlood = true;
            return { thunder: true, message: 'O Bruinen se ergue!', objective: 'Alcance a margem de Valfenda.' };
        }
        if (pendingCatch) {
            pendingCatch = false;
            return { damage: true, message: 'Um Nazgûl alcançou a sela.' };
        }
        for (const hazard of hazards) {
            if (hazard.passed) continue;
            const dz = hazard.z - p.z;
            if (dz < -1.72) hazard.passed = true;
            if (Math.abs(dz) > 1.1 || Math.abs(hazard.x - p.x) >= hazard.half + 0.35 || jumpHeight > hazard.height) continue;
            hazard.passed = true;
            impact = 1;
            if (p.invuln <= 0) return { damage: true, message: 'A montaria tropeçou. Desvie ou salte o próximo tronco.' };
        }
    };
    return world;
}
