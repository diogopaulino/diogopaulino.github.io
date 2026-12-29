/** Travessia na neve. A face de pedra fica a leste. As rochas soltas
 * cruzam a trilha até caírem na encosta oeste, uma vez por trecho. */
import * as THREE from 'three';
import { fbm2, ridged2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { createTerrain } from '../../shared/gfx/terrain.js';
import { ChapterWorld, own, makePage, addAmbient, addFire, lightShaft } from './world.js?v=43';
import { Batch, trs, turned, mat, addBrazier } from './build.js?v=41';
import { Extra, makeHuman } from './actors.js?v=43';

const SLOPE = 0.115;
const bends = [15, 34, 54, 73];

function rockfall(world) {
    // As cinco pedras de cada queda compartilham as mesmas malhas. O
    // aviso é inclinado como o piso e cobre a largura total da queda.
    const warning = new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 } },
        transparent: true, depthWrite: false,
        vertexShader: `
            varying vec2 v;
            void main() {
                v = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
            }`,
        fragmentShader: `
            varying vec2 v;
            uniform float time;
            void main() {
                float y = abs(v.y - 0.5);
                float stripe = fract(v.x * 9.0 + time * 1.9 - y * 1.4);
                float edge = smoothstep(0.45, 0.48, y);
                float mark = 1.0 - smoothstep(0.06, 0.1, abs(stripe - 0.5));
                gl_FragColor = vec4(mix(vec3(0.7,0.035,0.01), vec3(1.0,0.38,0.025), mark),
                                    0.32 + 0.54 * max(edge,mark));
            }`
    });
    const strip = own(new THREE.Mesh(new THREE.PlaneGeometry(14, 5.5 * Math.hypot(1, SLOPE)), warning));
    strip.rotation.x = -Math.PI / 2 - Math.atan(SLOPE);
    strip.visible = false;
    world.group.add(strip);
    world.disposers.push(() => warning.dispose());

    const rocks = [-1.75, -0.78, 0, 0.95, 1.72].map((offset, i) => {
        const r = [0.64, 0.87, 1.03, 0.58, 0.82][i];
        const mesh = own(new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat('rock')));
        // O material do lote lê a cor por vértice.
        const colors = new Float32Array(mesh.geometry.attributes.position.count * 3).fill(0.8);
        mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        mesh.scale.set(1, 0.9, 1.08);
        mesh.castShadow = true;
        mesh.visible = false;
        world.group.add(mesh);
        return { mesh, r, offset, delay: i * 0.06 };
    });
    const flash = world.addLight(0, 9, 0, 0xd0eaff, 0, 34);
    const powder = addAmbient(world, {
        count: 74, life: 1.65, size: [0.55, 3.65], spread: new THREE.Vector3(0.75, 0.55, 2.5),
        velocity: new THREE.Vector3(-6.6, 1.2, 0.1), velocitySpread: new THREE.Vector3(1.9, 1.2, 0.66),
        opacity: 0.16, color: 0xc1d4e4, turbulence: 1.5
    }, { follow: false });
    powder.mesh.visible = false;
    const target = new THREE.Vector3();
    let index = 0, time = 0, hit = false;
    world.play = (dt, p) => {
        const z = bends[index];
        if (z === undefined || (!time && p.z < z - 8.3)) return;
        const event = {};
        if (!time) {
            strip.position.set(0, SLOPE * z + 0.05, z);
            strip.visible = true;
            flash.position.set(4, SLOPE * z + 5, z);
            hit = false;
            event.message = 'Avalanche! Corra ou espere fora da faixa.';
            event.thunder = true;
        }
        time += dt;
        target.set(p.x, p.y + 0.55, p.z);
        // Um único clarão local, sem alternar a exposição da tela inteira.
        flash.intensity = 175 * Math.exp(-time * 5);
        warning.uniforms.time.value = time;
        const snowX = 11.3 - (time - 1.55) * 9.5;
        powder.mesh.visible = time > 1.55 && snowX > -8;
        powder.uniforms.uOrigin.value.set(snowX, world.ground(snowX, z) + 0.73, z);
        powder.uniforms.uOpacity.value = 0.18 * smoothstep(1.52, 1.86, time) * (1 - smoothstep(3, 3.55, time));
        for (const { mesh, r, offset, delay } of rocks) {
            // Aos 1,5 s começam a rolar. O centro da trilha é atingido em
            // 2,45–2,69 s. O trote cobre os 11 m em ~2,5 s, a corrida sobra.
            const t = time - 1.5 - delay;
            let x = 11.4 - 12 * t;
            // Aceleração na encosta, depois de sair da área percorrível.
            x -= 0.8 * Math.max(0, -7 - x) ** 2;
            mesh.visible = t >= 0 && x > -16;
            if (!mesh.visible) continue;
            const lift = 0.37 * Math.abs(Math.sin(t * 8 + offset));
            mesh.position.set(x, world.ground(x, z + offset) + r + lift, z + offset);
            mesh.rotation.set(t * offset * 2, offset, 12 * t / r);
            // Uma pancada por avalanche, mesmo se duas pedras se sobrepõem.
            if (!hit && mesh.position.distanceToSquared(target) < (r + 0.42) ** 2) {
                hit = event.damage = true;
            }
        }
        // Uma queda termina antes de um corredor alcançar o aviso seguinte.
        if (time >= 3.55) {
            strip.visible = false;
            flash.intensity = 0;
            time = 0;
            index++;
        }
        return event;
    };
}

/**
 * Gelo entre as avalanches: quem pisa desliza 45 % mais rápido. As setas
 * claras correm no sentido da subida.
 */
const ICE = [[21, 28], [40, 48], [60, 67]];
function iceRuns(world) {
    const material = new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false,
        vertexShader: `
            varying vec2 v;
            void main() {
                v = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
            }`,
        fragmentShader: `
            varying vec2 v;
            uniform float time;
            void main() {
                float side = abs(v.x - 0.5) * 2.0;
                float arrow = fract(v.y * 4.0 + side * 0.45 - time * 1.1);
                float mark = smoothstep(0.7, 0.78, arrow) * (1.0 - smoothstep(0.9, 0.98, arrow)) * (1.0 - smoothstep(0.55, 0.7, side));
                float fade = (1.0 - smoothstep(0.78, 1.0, side)) * smoothstep(0.0, 0.08, v.y) * (1.0 - smoothstep(0.92, 1.0, v.y));
                gl_FragColor = vec4(mix(vec3(0.16,0.5,0.78), vec3(0.95,1.0,1.0), mark), fade * (0.5 + 0.45 * mark));
            }`
    });
    for (const [a, b] of ICE) {
        const plane = own(new THREE.Mesh(new THREE.PlaneGeometry(5, (b - a) * Math.hypot(1, SLOPE)), material));
        // O V da textura aponta para +Z, o sentido da travessia.
        plane.rotation.set(-Math.PI / 2 - Math.atan(SLOPE), 0, 0);
        plane.scale.y = -1;
        plane.position.set(0, SLOPE * (a + b) / 2 + 0.06, (a + b) / 2);
        world.group.add(plane);
    }
    material.side = THREE.DoubleSide;
    world.disposers.push(() => material.dispose());
    world.updateFns.push(t => { material.uniforms.time.value = t; });
    world.pace = (x, z) => Math.abs(x) < 2.4 && ICE.some(([a, b]) => z > a && z < b) ? 1.45 : 1;
}

export function buildPass(ctx) {
    const world = new ChapterWorld(ctx);
    world.bounds = { minX: -6.6, maxX: 6.6, minZ: -4, maxZ: 90 };
    world.spawn = { x: 0, z: 0, yaw: 0 };
    world.overview.set(-10, 8, -31);
    world.overviewLook.set(0, 4, 21);

    // O piso regular termina além do limite de jogo. A partir dali,
    // cristas de ruído fractal formam o vale e o paredão de onde cai neve.
    const terrain = createTerrain({
        size: 256, center: [0, 43], segments: world.low ? 176 : 288, tier: ctx.tier,
        layers: [
            { set: 'snow_02', scale: 4 }, { set: 'snow_02', scale: 2.4, tint: 0x9caebe },
            { set: 'cliff_side', scale: 8, tint: 0x8a9cba }, { set: 'aerial_rocks_02', scale: 6 }
        ],
        heightFn(x, z) {
            const floor = SLOPE * z;
            if (Math.abs(x) <= 8.6 && z < 97 && z > -20) return floor;
            const ridges = ridged2(x * 0.032, z * 0.037, 5);
            const sky = smoothstep(34, 92, Math.max(Math.abs(x), Math.abs(z - 43)));
            return floor + (15 + 34 * ridges) * smoothstep(8.6, 21, x)
                - 18 * smoothstep(8.6, 23, -x) + (20 + 62 * ridges) * sky * smoothstep(8, 36, Math.max(Math.abs(x), z - 89, -z - 10));
        },
        splatFn(x, z, h, slope, out) {
            const path = Math.abs(x - Math.sin(z * 0.17) * 1.35);
            out[0] = 1 - smoothstep(1.3, 2.8, path + fbm2(x, z, 2));
            out[1] = smoothstep(0.13, 0.42, slope);
            out[2] = out[3] = 0;
            return out;
        }
    });
    world.terrain = terrain;
    world.ground = terrain.heightAt;
    world.group.add(terrain.object);
    const batch = new Batch();
    const random = seeded(221);
    for (let i = 0; i < 48; i++) {
        const x = random.sign() * random.range(8.4, 10.5), z = random.range(-9, 96);
        if (bends.some(b => Math.abs(z - b) < 3.8)) continue;
        const scale = random.range(0.4, 1.45);
        batch.add('rock', new THREE.DodecahedronGeometry(1, 1), trs(x, world.ground(x, z), z, i, [scale, scale * 1.3, scale * 1.6]), 0xabc2d6);
    }
    // Marcos de pedra na borda da trilha. A fita vermelha destaca o lado do precipício.
    for (let z = 4; z < 86; z += 10) {
        const pos = trs(-7.1, SLOPE * z, z);
        batch.add('rock', turned([[0.42,-0.2],[0.35,0.26],[0.23,0.48],[0,0.57]], 7), pos);
        batch.add('woodDark', turned([[0.065,0.32],[0.055,1.8],[0,1.9]], 7), pos);
        batch.add('cloth', new THREE.PlaneGeometry(0.72, 0.24).translate(-0.36, 1.56, 0), pos, 0xc72e1c);
    }
    rockfall(world);
    iceRuns(world);
    for (const x of [-2.5, 2.5]) {
        const y = world.ground(x, 86);
        addBrazier(batch, trs(x, y, 86));
        addFire(world, x, y + 1.32, 86, { size: 1.7, intensity: 26 });
        world.addCollider(x, 86, 0.5, { top: 1.4 });
    }
    world.group.add(own(batch.build({ name: 'passagem' })));
    addAmbient(world, {
        count: 1100, life: 4.2, size: [0.11, 0.055], spread: new THREE.Vector3(19, 7, 16),
        velocity: new THREE.Vector3(-3.4, -2.5, -0.5), velocitySpread: new THREE.Vector3(1, 0.63, 0.5),
        color: 0xf1faff, opacity: 1, turbulence: 1.2
    }, { y: 6 });
    addAmbient(world, {
        count: 42, life: 4, size: [3, 7], spread: new THREE.Vector3(10, 0.5, 13),
        velocity: new THREE.Vector3(-3, 0.41, 0), opacity: 0.17, color: 0xcddeef
    }, { y: 0.8 });
    const beacon = lightShaft(12, 0.77);
    beacon.position.set(0, world.ground(0, 86), 86);
    world.group.add(beacon);
    world.disposers.push(() => beacon.material.dispose());
    const boromir = makeHuman(0, world.q.npc);
    const at = { x: -3.7, z: 81.5, yaw: 2.5 };
    world.group.add(boromir.object);
    world.extras.push(new Extra(boromir, { ...at, heightAt: world.heightAt, lookRange: 7 }));
    world.disposers.push(() => boromir.dispose());
    world.addInteract({ ...at, r: 2.25, id: 'boromir', kind: 'talk', speaker: 'Boromir', label: 'Falar com Boromir', done: false,
        lines: ['A trilha adiante sumiu. Os hobbits mal conseguem andar com a neve até o peito.',
            'Gandalf acha que Saruman está por trás da tempestade. Temos de descer enquanto ainda há luz.'] });
    world.goal = 'passage';
    world.goalItem = world.addInteract({ x: 0, z: 86, r: 2, id: world.goal, kind: 'goal', label: 'Recuar para Moria', done: false });
    world.route = [[0, 2], [2.6, 12], [-2, 22], [0, 30], [3, 38], [-1, 46], [-3, 54], [1, 63], [3, 72], [0, 85]];
    makePage(world, 4.3, 42, 'pass-page');
    return world;
}
