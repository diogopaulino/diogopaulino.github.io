/** Lago noturno. A água invade a calçada de ardósia. Os três selos
 * funcionam por pressão, em qualquer ordem, e mantêm as portas abertas. */
import * as THREE from 'three';
import { ridged2, smoothstep, seeded } from '../../shared/gfx/core.js';
import { createTerrain, createWater } from '../../shared/gfx/terrain.js';
import { ChapterWorld, own, makePage, halo, addAmbient, lightShaft } from './world.js?v=45';
import { Batch, trs, block, column, arch, turned, TAU } from './build.js?v=41';

const FLOOR = 0.12;
const SPEED = 8.4;

function gate(world, batch) {
    // A abertura da ogiva enquadra as duas folhas de ferro. As folhas
    // recolhem para dentro da alvenaria à medida que a luz aumenta.
    const frame = trs(0, -0.65, 44.6);
    batch.add('stoneBlock', arch({ span: 5.2, pier: 4.9, rise: 5.8, thick: 2.2, crown: 1.4, ogival: 1.7 }), frame);
    batch.add('mossStone', arch({ span: 5.4, pier: 0.8, rise: 5.85, thick: 2.6, crown: 0.9, ogival: 1.6, flat: false }), frame);
    const doors = [];
    for (const s of [-1, 1]) {
        batch.add('stoneBlock', column({ height: 11, radius: 0.63, flutes: 9 }), trs(s * 4.8, -0.8, 43.6));
        batch.add('brass', turned([[0.38, 0], [0.55, 0.3], [0.08, 1.3], [0, 1.9]], 8), trs(s * 4.8, 10.2, 43.6));
        batch.add('crystal', new THREE.OctahedronGeometry(0.48), trs(s * 4.8, 4.3, 42.85, 0, [1, 2.4, 1]));
        batch.add('rock', block(5, 8, 6, 0.6), trs(s * 9.6, -1, 46.7, s * 0.16));
        const leaf = new Batch();
        leaf.add('iron', block(2.65, 9.3, 0.3), trs(s * 1.325, -0.1));
        for (const x of [0.1, 2.48]) leaf.add('brass', block(0.09, 9.1, 0.06), trs(s * x, 0, -0.18));
        for (const y of [0.35, 3.5, 6.65]) {
            leaf.add('brass', block(2.65, 0.1, 0.08), trs(s * 1.325, y, -0.18));
            leaf.add('brass', new THREE.TorusGeometry(0.89, 0.035, 5, 20), trs(s * 1.3, y + 1.56, -0.17, 0, [1, 1.5, 1]));
            leaf.add('crystal', new THREE.OctahedronGeometry(0.25), trs(s * 1.3, y + 1.56, -0.21, 0, [1, 3, 0.7]));
        }
        const door = own(leaf.build({ name: 'folha' }));
        door.position.z = 44.15;
        doors.push(door);
        world.group.add(door);
    }
    batch.add('glow', block(5.3, 9.3, 0.2), trs(0, -0.1, 45.3));
    const warmth = world.addLight(0, 3.5, 43, 0xffb653, 0, 16);
    let opening = 0;
    return dt => {
        opening = Math.min(1, opening + dt / 1.35);
        const distance = 2.68 * smoothstep(0, 1, opening);
        doors[0].position.x = -distance;
        doors[1].position.x = distance;
        warmth.intensity = 13 * distance;
    };
}

/** A crista é uma lâmina curva. O centro visual acompanha exatamente
 * o plano z usado para o teste de salto, mesmo com poucos quadros por segundo. */
function swell(world) {
    const geo = new THREE.PlaneGeometry(29, 2.4, 72, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), d = pos.getY(i);
        const height = (0.43 + 0.046 * Math.cos(5 * x) + 0.03 * Math.sin(9 * x)) * Math.exp(-d * d * 5);
        pos.setXYZ(i, x, height - 0.03, -d);
    }
    const material = new THREE.ShaderMaterial({
        uniforms: { clock: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `
            varying vec2 coord;
            void main() {
                coord = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
            }`,
        fragmentShader: `
            uniform float clock;
            varying vec2 coord;
            void main() {
                float x = coord.x;
                float foam = 0.019 * sin(179.0*x + clock*8.0) + 0.018 * cos(302.0*x - clock*11.0);
                float d = abs(coord.y - 0.5 + foam);
                float white = 1.0 - smoothstep(0.01, 0.064, d);
                float mask = smoothstep(0.0, 0.14, min(x,1.0-x)) * (1.0 - smoothstep(0.18, 0.44, d));
                gl_FragColor = vec4(mix(vec3(0.024,0.29,0.53),vec3(0.7,1.0,1.25),white),mask*0.9);
            }`
    });
    const crest = own(new THREE.Mesh(geo, material));
    crest.visible = false;
    crest.renderOrder = 6;
    world.group.add(crest);
    world.disposers.push(() => material.dispose());
    // Os braços do Vigia só emergem fora da calçada. A única área de dano
    // continua sendo a crista, com o mesmo instante de salto do jogo.
    const skin = new THREE.MeshStandardMaterial({ color: 0x364d40, roughness: 0.3, metalness: 0.09, emissive: 0x0e2016 });
    const arms = [];
    for (const side of [-1, 1]) {
        for (let i = 0; i < (world.low ? 1 : 2); i++) {
            const points = [[0, 0, 0], [side * 0.6, 1.4, 0.2], [side * 0.25, 3.4, -0.5],
                [-side * 0.8, 4.5, -0.8], [-side * 1.8, 4.17, -1.3]].map(point => new THREE.Vector3(...point));
            const spine = new THREE.CatmullRomCurve3(points);
            const geo = new THREE.TubeGeometry(spine, 22, 0.32, 8, false);
            const pos = geo.attributes.position;
            const radial = 9;
            const center = new THREE.Vector3();
            const vertex = new THREE.Vector3();
            for (let j = 0; j < pos.count; j++) {
                const at = Math.floor(j / radial) / 22;
                spine.getPointAt(at, center);
                vertex.fromBufferAttribute(pos, j).sub(center).multiplyScalar(1 - 0.9 * at).add(center);
                pos.setXYZ(j, vertex.x, vertex.y, vertex.z);
            }
            geo.computeVertexNormals();
            const arm = own(new THREE.Mesh(geo, skin));
            arm.position.set(side * (11.2 + i * 2), -4.8, 32 + i * 7 + side * 2.4);
            arm.visible = false;
            world.group.add(arm);
            arms.push({ arm, side, phase: i * 0.83 + side * 0.4 });
        }
    }
    world.disposers.push(() => skin.dispose());
    world.updateFns.push((t, dt, p) => {
        for (const { arm, side, phase } of arms) {
            const raise = p && Math.abs(arm.position.z - p.z) < 15 && (crest.visible || p.z > 38);
            arm.position.y = THREE.MathUtils.lerp(arm.position.y, raise ? -0.6 : -4.8, 1 - Math.exp(-2.5 * dt));
            arm.visible = arm.position.y > -4.55;
            arm.rotation.z = side * (0.17 + 0.21 * Math.sin(t * 2.1 + phase));
            arm.rotation.x = 0.19 * Math.sin(t * 1.8 + phase);
        }
    });
    let warned = false, passed = false, airborne = 0;
    function advance(dt, p, event) {
        // Um salto dado até 0,5 s antes do encontro ainda conta.
        airborne = p.y - FLOOR > 0.12 ? 0.5 : airborne - dt;
        if (!crest.visible) {
            if (p.z < 1 || p.z > 37) return;
            crest.position.z = 43;
            crest.visible = true;
            warned = passed = false;
        }
        crest.position.z -= SPEED * dt;
        material.uniforms.clock.value += dt;
        const gap = crest.position.z - p.z;
        // Tempo até o encontro dado pela velocidade relativa. No trote,
        // o aviso aparece a ~9 m, com 0,7 s para reagir.
        if (!warned && gap <= Math.max(1, SPEED + p.vz) * 0.7) {
            warned = true;
            event.message = 'Salte a onda!';
        }
        if (!passed && gap <= 0) {
            passed = true;
            if (airborne <= 0) event.damage = true;
        }
        if (crest.position.z < -8) crest.visible = false;
    }
    return { advance, hide() { crest.visible = false; } };
}

export function buildLake(ctx) {
    const world = new ChapterWorld(ctx);
    world.bounds = { minX: -9.2, maxX: 9.2, minZ: -3, maxZ: 42.5 };
    world.spawn = { x: 0, z: 0, yaw: 0 };
    world.overview.set(15, 12, -29);
    world.overviewLook.set(0, 2.8, 26);
    const terrain = createTerrain({
        size: 188, center: [0, 20], tier: ctx.tier, segments: world.low ? 144 : 224,
        layers: [{ set: 'mossy_rock', scale: 5 }, { set: 'aerial_rocks_02', scale: 5 },
            { set: 'cliff_side', scale: 8 }, { set: 'mossy_cobblestone', scale: 3 }],
        heightFn(x, z) {
            const ridge = ridged2(x * 0.044, z * 0.036, 4);
            const wall = smoothstep(48, 54, z + 2 * ridge);
            const side = smoothstep(29, 57, Math.hypot(x, z - 19) + ridge * 4);
            return -1.4 + Math.max(wall, side) * (16 + 38 * ridge);
        }
    });
    world.terrain = terrain;
    world.ground = terrain.heightAt;
    world.group.add(terrain.object);
    const lake = createWater({ terrain, lake: { x: 0, z: 20, level: 0, radius: 42 },
        shallow: 0x4897a8, deep: 0x0a2645, bank: 0x0e1f34, ripple: 0.32 });
    world.group.add(lake.object);
    world.waters.push(lake);
    const batch = new Batch();
    batch.add('slateDark', block(19.5, 1.7, 51), trs(0, FLOOR - 1.7, 19.5));
    world.decks.push((x, z) => Math.abs(x) <= 9.75 && z >= -6 && z <= 45 ? FLOOR : -Infinity);
    for (const x of [-9.32, 9.32]) {
        batch.add('brass', block(0.12, 0.045, 49), trs(x, FLOOR - 0.02, 19));
        for (let z = 1; z < 42; z += 7) {
            const point = trs(x * 1.1, -1.8, z);
            batch.add('mossStone', turned([[0.7, 0], [0.5, 2.1], [0.39, 2.5], [0.54, 2.68], [0, 2.7]], 8), point);
            batch.add('glow', turned([[0.2, 2.7], [0.33, 2.94], [0, 3.3]], 8), point);
        }
    }
    const random = seeded(651);
    for (let i = 0; i < 88; i++) {
        const x = random.sign() * random.range(13, 35), z = random.range(-8, 48);
        const r = random.range(0.52, 3.7);
        batch.add('mossRock', new THREE.DodecahedronGeometry(1, 1), trs(x, world.ground(x, z), z, i, [r, r * 1.6, r]));
    }
    const open = gate(world, batch);
    const wave = swell(world);
    const doors = world.addInteract({ id: 'doors', x: 0, z: 42, r: 2.6, name: 'Portas de Durin', kind: 'goal', label: 'Entrar em Moria', done: true });
    world.goal = doors.id;

    const seals = [[-4, 10], [4, 21], [-3, 32]].map(([x, z], i) => {
        const center = trs(x, FLOOR, z);
        batch.add('stoneBlock', turned([[1.58, -0.04], [1.54, 0.045], [0, 0.05]], 36), center);
        const glow = new THREE.MeshBasicMaterial({ color: 0x80f7ff, vertexColors: true });
        const mark = new Batch();
        for (const radius of [1.46, 1.26, 0.42]) {
            mark.add(glow, new THREE.TorusGeometry(radius, 0.033, 5, 48).rotateX(Math.PI / 2));
        }
        for (let j = 0; j < 8; j++) {
            const a = TAU * j / 8;
            mark.add(glow, new THREE.OctahedronGeometry(0.14), trs(Math.sin(a) * 0.85, 0, Math.cos(a) * 0.85, a, [1, 0.22, 2.65]));
        }
        const disc = own(mark.build({ name: 'selo', castShadow: false }));
        disc.position.set(x, FLOOR + 0.09, z);
        const shaft = lightShaft(5, 1.35, 0x69edff);
        shaft.position.copy(disc.position);
        const mist = halo(0x59d7ff, 2.8, 0.38);
        mist.position.set(x, FLOOR + 0.52, z);
        world.group.add(disc, shaft, mist);
        world.disposers.push(() => { glow.dispose(); shaft.material.dispose(); mist.material.dispose(); });
        world.updateFns.push(t => {
            if (!shaft.visible) return;
            disc.rotation.y = t * 0.29;
            shaft.material.uniforms.uOpacity.value = 0.24 + Math.sin(t * 2.6 + i) * 0.09;
        });
        return { x, z, r: 1.55, name: 'Selo', activate() {
            shaft.visible = mist.visible = false;
            glow.color.set(0xffba43);
        } };
    });
    world.group.add(own(batch.build({ name: 'calçada' })));
    world.addLight(0, 6.5, 42, 0x63d9ff, 58, 21);
    const light = world.addLight(0, 0.85, 0, 0xffc07a, 4.3, 9);
    world.updateFns.push((t, dt, p) => {
        if (p) light.position.set(p.x - 0.32, p.y + 1, p.z + 0.25);
        if (!doors.done) open(dt);
    });
    addAmbient(world, {
        count: 34, life: 8, size: [2, 8], spread: new THREE.Vector3(20, 0.28, 18),
        velocity: new THREE.Vector3(0.55, 0.02, 0.12), opacity: 0.16, color: 0x729ab0, floor: FLOOR
    }, { y: 0.35 });
    world.goalItem = seals[0];
    world.play = (dt, p) => {
        if (!doors.done) return;
        const event = {};
        wave.advance(dt, p, event);
        const distance = seal => Math.hypot(seal.x - p.x, seal.z - p.z);
        const index = seals.findIndex(seal => p.grounded && distance(seal) <= seal.r);
        if (index >= 0) {
            seals.splice(index, 1)[0].activate();
            event.reward = 50;
            if (seals.length) event.objective = 'Pise nos selos luminosos · ' + (3 - seals.length) + '/3';
            else {
                doors.done = false;
                wave.hide();
                world.goalItem = doors;
                event.objective = 'Atravesse as portas iluminadas.';
                event.message = 'Mellon. As Portas de Durin estão abertas.';
            }
        }
        if (seals.length) world.goalItem = seals.reduce((a, b) => distance(a) <= distance(b) ? a : b);
        return event;
    };
    world.route = [[0, 1], [-4, 10], [4, 21], [-3, 32], [0, 41]];
    world.routeOptions = { step: 3.4, sway: 0.4 };
    makePage(world, 7.5, 16, 'lake-page');
    return world;
}
