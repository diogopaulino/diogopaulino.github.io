/** Mordor: campo de cinzas, lava e tropas instanciadas fora da arena. */
import * as THREE from 'three';
import { fbm2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { createTerrain } from '../../shared/gfx/terrain.js';
import { addAmbient, addFire, emitter, own } from './world.js?v=42';
import { Batch, block, trs } from './build.js?v=41';

const CRATER_X = 15;
const CRATER_Z = 112;
const ASH = 0x706b6a;
const SUNSET = 0xff7133;

function relief(x, z) {
    const gust = fbm2(x * .13 + 7, z * .13, 4);
    const dx = x - CRATER_X;
    const dz = (z - CRATER_Z) * 1.11;
    const angle = Math.atan2(dz, dx);
    const distance = Math.hypot(dx, dz) * (1 + .13 * Math.sin(angle * 5) + .10 * Math.cos(angle * 3));
    // Cratera rebaixada no interior de um cone assimétrico de escória.
    const cone = 51 * Math.pow(Math.max(0, 1 - distance / 67), 1.34);
    const bowl = 22 * (1 - smoothstep(0, 12, distance));
    const spur = smoothstep(30, 49, z) * (4 + 6 * gust) * Math.sin(x * .15 + z * .08);
    const shelf = smoothstep(22, 57, Math.abs(x)) * (7 + 27 * fbm2(x * .057, z * .046, 4));
    return .034 * (z + 10) + .39 * gust + cone - bowl + spur + shelf;
}

function terrain(world) {
    const field = createTerrain({
        tier: world.tier, size: [211, 210], center: [0, 68],
        segments: world.low ? 122 : 192, chunks: 2, heightFn: relief,
        layers: [
            { set: 'aerial_rocks_02', tint: ASH, scale: 2.2 },
            { set: 'dirt_floor', tint: 0xa39f9d, scale: 3.8 },
            { set: 'cliff_side', tint: 0x716967, scale: 5.1 },
            { set: 'slate_floor_02', tint: 0x857775, scale: 3.9 }
        ],
        splatFn(x, z, height, slope, w) {
            const fractured = fbm2(x * .31 - 4, z * .19 + 2, 3);
            w[0] = (1 - smoothstep(.1, .47, slope)) * smoothstep(-.3, .51, fractured);
            w[1] = smoothstep(.05, .58, slope);
            w[2] = .34 * smoothstep(.2, .52, fbm2(x * .12, z * .12, 3));
            w[3] = .13 * (1 - smoothstep(-.2, .65, fractured));
            return w;
        }
    });
    world.terrain = field;
    world.ground = field.heightAt;
    world.group.add(field.object);
}

/** Faixas sobre o relevo: crostas pretas viajam sobre lava incandescente. */
function lava(world) {
    const material = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `
            varying vec2 vUv;
            void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
            varying vec2 vUv;
            uniform float uTime;
            float hash(vec2 p) {
                return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
            }
            float noise(vec2 p) {
                vec2 i = floor(p), f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                           mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
            }
            void main() {
                vec2 q = vUv * vec2(6.0,65.0) + vec2(0.0,-uTime * 1.1);
                float rough = noise(q) * .7 + noise(q * 3.8) * .3;
                float cool = smoothstep(.32, .5, abs(vUv.x - .5) + (rough - .5) * .23);
                float fissure = smoothstep(.49, .66, rough) * (1.0 - cool);
                vec3 rock = vec3(.056,.026,.019);
                vec3 lava = vec3(1.65,.12,.012) * (.55 + rough) + fissure * vec3(1.1,.72,.16);
                gl_FragColor = vec4(mix(lava, rock, cool), 1.0);
            }
        `
    });
    const channels = [
        [[16, 105, .9], [19, 99, .9], [17, 93, .65], [16, 86, .6], [12, 75, .48], [11, 69, .2]],
        [[10, 106, .85], [5, 100, .8], [1, 93, .5], [-7, 85, .46], [-12, 72, .25]],
        [[-18, 39, 1.1], [-21, 24, .65], [-19, 9, 1.3], [-22, -6, .7], [-17, -24, .4]],
        [[21, 17, .6], [18.5, 4, .7], [19, -5, 1.1], [16.5, -14, .5]]
    ];
    for (const channel of channels) {
        const course = new THREE.CatmullRomCurve3(channel.map(([x, z, width]) => new THREE.Vector3(x, width, z)));
        const samples = course.getSpacedPoints(110);
        const pos = [], uv = [], index = [];
        for (const [i, p] of samples.entries()) {
            const previous = samples[Math.max(0, i - 1)];
            const next = samples[Math.min(samples.length - 1, i + 1)];
            const dx = next.x - previous.x;
            const dz = next.z - previous.z;
            const length = Math.hypot(dx, dz);
            const taper = 1 - .5 * smoothstep(.83, 1, i / 110);
            for (let side = -1; side <= 1; side++) {
                const offset = side * p.y * taper * (1 + .22 * Math.sin(i * .31 + side));
                const x = p.x + dz / length * offset;
                const z = p.z - dx / length * offset;
                pos.push(x, world.heightAt(x, z) + .075, z);
                uv.push((side + 1) * .5, i / 110);
            }
            if (i > 0) {
                const a = (i - 1) * 3;
                index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(index);
        world.group.add(own(new THREE.Mesh(geo, material)));
    }
    world.updateFns.push(t => { material.uniforms.uTime.value = t; });
    world.disposers.push(() => material.dispose());
}

function banners(world, batch) {
    for (const [x, z, tint] of [[-7.8, -7.2, 0x495b73], [8.6, 5, 0x5b6250], [-9.3, 20, 0x6c4030], [14, 30, 0x5d251c]]) {
        const y = world.heightAt(x, z);
        batch.add('woodDark', new THREE.CylinderGeometry(.054, .078, 4.42, 8), trs(x, y + 2.21, z), 0xbcb1a6);
        batch.add('iron', new THREE.ConeGeometry(.11, .44, 6), trs(x, y + 4.63, z));
        const flag = new THREE.PlaneGeometry(1.90, 1.06, 16, 8);
        const p = flag.attributes.position;
        const base = p.array.slice();
        // A bainha no mastro fica presa. A extremidade rasgada carrega a onda.
        const material = new THREE.MeshStandardMaterial({
            color: tint, roughness: .94, side: THREE.DoubleSide,
            alphaMap: standardTexture(), alphaTest: .5
        });
        world.disposers.push(() => material.dispose());
        const mesh = own(new THREE.Mesh(flag, material));
        mesh.position.set(x + .93, y + 3.71, z);
        mesh.castShadow = !world.low;
        world.group.add(mesh);
        world.updateFns.push(t => {
            for (let i = 0; i < p.count; i++) {
                const u = flag.attributes.uv.getX(i);
                const v = flag.attributes.uv.getY(i);
                const phase = t * 4 - 7 * u + x;
                p.setXYZ(i, base[i * 3], base[i * 3 + 1] - .34 * u + .15 * u * Math.sin(phase),
                    u * (.26 * Math.sin(phase + v * 1.2) + .08 * Math.sin(phase * 2.3)));
            }
            p.needsUpdate = true;
            flag.computeVertexNormals();
        });
    }
}

let alphaMap;
function standardTexture() {
    if (alphaMap) return alphaMap;
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 96;
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(192, 0);
    g.lineTo(175, 26);
    g.lineTo(185, 33);
    g.lineTo(153, 42);
    g.lineTo(192, 84);
    g.lineTo(150, 93);
    g.lineTo(0, 96);
    g.closePath();
    g.fill();
    alphaMap = new THREE.CanvasTexture(canvas);
    return alphaMap;
}

function debris(world, random) {
    const batch = new Batch();
    const stones = world.low ? 115 : 230;
    for (let i = 0; i < stones; i++) {
        const x = (i % 2 ? 1 : -1) * (3 + random() * 40);
        const z = -21 + random() * 72;
        const s = (.08 + random() ** 2 * 1.4) * (Math.abs(x) > 13 ? 2.3 : 1);
        if (Math.abs(x) < 5 && s > .35) continue;
        const y = world.heightAt(x, z);
        batch.add('rockDark', new THREE.DodecahedronGeometry(1, s > .5 ? 1 : 0),
            trs(x, y + .12 * s, z, random() * 6, [s, s * (.5 + .5 * random()), s * 1.17], random()),
            i % 4 ? 0xbdb2a9 : 0x807776, Math.max(.25, s * .8));
        if (s > .82 && Math.abs(x) < 11.8) world.addCollider(x, z, .69 * s, { top: .86 * s });
    }
    for (const [x, z] of [[-5.9, -6.7], [7.6, 1.8], [-6.4, 10.5], [6.2, 22.5], [-16, 19], [16.5, 34], [-18, 40]]) {
        const y = world.heightAt(x, z);
        for (let j = 0; j < 4; j++) {
            batch.add('woodOld', block(1 + random() * 1.5, .11, .10), trs(x, y + .12, z, j * 1.8, 1, .16, .12));
        }
        addFire(world, x, y + .18, z, { size: 1.16 + .6 * random(), intensity: 40, distance: 18 });
    }
    for (let i = 0; i < 41; i++) {
        const z = -10 + 37 * random();
        const x = (i % 2 ? 1 : -1) * (4.3 + 9.1 * random());
        const y = world.heightAt(x, z);
        if (i % 4 === 0) {
            // Escudos abandonados, com rebordo de ferro e botão central.
            const tilt = .94 + .5 * random();
            const shield = new THREE.CylinderGeometry(.37, .41, .058, 10);
            batch.add('iron', shield, trs(x, y + .13, z, i, [1.04, 1, 1.31], tilt));
            batch.add('woodDark', new THREE.CylinderGeometry(.348, .34, .065, 10), trs(x, y + .15, z, i, [1.02, 1, 1.32], tilt));
            batch.add('iron', new THREE.SphereGeometry(.078, 8, 6), trs(x, y + .19, z + .05, i));
        } else {
            batch.add('woodOld', new THREE.CylinderGeometry(.013, .016, .67, 5), trs(x, y + .21, z, i, 1, .60 + random() * .6));
        }
    }
    banners(world, batch);
    world.group.add(own(batch.build({ name: 'estilhaços e estandartes' })));
}

/** Tropas em três instâncias por figura, sem esqueleto ou sombra dinâmica. */
function army(world, random) {
    const troops = [];
    const n = world.low ? 64 : world.tier === 'medium' ? 100 : 144;
    for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const invader = i % 4 >= 2;
        troops.push({
            side, invader, x: side * (13.8 + random() * 18.5), z: 5 + random() * 56 + Number(invader) * 6,
            phase: random() * Math.PI * 2, scale: .80 + random() * .35
        });
    }
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .86, vertexColors: true });
    const batch = new Batch();
    batch.add(material, new THREE.CylinderGeometry(.28, .18, .69, 6), trs(0, 1.23, 0), 0x32333a);
    batch.add(material, new THREE.IcosahedronGeometry(.171, 0), trs(0, 1.72, 0, .4, [1.08, 1.28, .96]), 0x65656a);
    batch.add(material, new THREE.CylinderGeometry(.24, .24, .08, 7), trs(-.33, 1.14, .16, -.18, [1, 1, 1.27], 1.52), 0x596068);
    batch.add(material, new THREE.CylinderGeometry(.07, .085, .45, 5), trs(-.27, 1.23, .02, 0, 1, -.39), 0x45434a);
    const rig = batch.build({ castShadow: false }).children[0].geometry;
    const limb = new Batch();
    limb.add(material, new THREE.CylinderGeometry(.092, .069, .78, 6), trs(0, -.37, 0), 0x353230);
    limb.add(material, block(.16, .15, .22), trs(0, -.70, .05), 0x292725);
    const boot = limb.build({ castShadow: false }).children[0].geometry;
    const weapon = new Batch();
    weapon.add(material, new THREE.CylinderGeometry(.081, .069, .56, 6), trs(0, -.21, 0, 0, 1, -.24), 0x474248);
    weapon.add(material, block(.053, 1.11, .035), trs(.07, .17, .24, 0, 1, .86, -.2), 0x939294);
    const blade = weapon.build({ castShadow: false }).children[0].geometry;
    const torsos = own(new THREE.InstancedMesh(rig, material, n));
    const legs = own(new THREE.InstancedMesh(boot, material, n * 2));
    const swords = own(new THREE.InstancedMesh(blade, material, n));
    for (const mesh of [torsos, legs, swords]) {
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        world.group.add(mesh);
    }
    world.disposers.push(() => {
        material.dispose();
        torsos.dispose();
        legs.dispose();
        swords.dispose();
    });
    const matrix = new THREE.Matrix4();
    const bodyTint = new THREE.Color();
    troops.forEach(({invader}, i) => torsos.setColorAt(i, bodyTint.set(invader ? 0xc18c7d : 0xcbdef2)));
    world.updateFns.push(t => {
        for (const [i, troop] of troops.entries()) {
            const stride = t * (troop.invader ? 4.1 : 4.8) + troop.phase;
            const shift = .78 * Math.sin(stride * .37) + .35 * Math.sin(stride * .68);
            const x = troop.x + troop.side * shift;
            const z = troop.z + 1.15 * Math.cos(stride * .5) * (troop.invader ? -1 : 1);
            const y = world.heightAt(x, z);
            const yaw = (troop.invader ? Math.PI : 0) + .42 * Math.cos(stride * .37) + troop.side * .32;
            const root = trs(x, y + .052 * Math.cos(stride * 2), z, yaw, troop.scale, .12);
            torsos.setMatrixAt(i, root);
            matrix.multiplyMatrices(root, trs(-.119, .83, 0, 0, 1, .57 * Math.sin(stride)));
            legs.setMatrixAt(2 * i, matrix);
            matrix.multiplyMatrices(root, trs(.119, .83, 0, 0, 1, -.57 * Math.sin(stride)));
            legs.setMatrixAt(2 * i + 1, matrix);
            matrix.multiplyMatrices(root, trs(.29, 1.47, 0, 0, 1, -.48 + .73 * Math.sin(stride * .62)));
            swords.setMatrixAt(i, matrix);
        }
        for (const mesh of [torsos, legs, swords]) mesh.instanceMatrix.needsUpdate = true;
    });
}

function smoke(world) {
    addAmbient(world, {
        count: 260, life: 5.1, spread: new THREE.Vector3(12, 5.4, 15),
        velocity: new THREE.Vector3(-1.4, -.23, .7), velocitySpread: new THREE.Vector3(.48, .45, .6),
        turbulence: .4, size: [.047, .014], color: 0xbbb0a3, opacity: .73
    }, { y: 2.1 });
    addAmbient(world, {
        count: 140, life: 4.5, spread: new THREE.Vector3(9.8, 2.4, 15),
        velocity: new THREE.Vector3(-2.4, 1.1, .75), velocitySpread: new THREE.Vector3(.4, .5, .5),
        turbulence: .7, size: [.071, .039], color: 0xff8835, opacity: .9, additive: true, stretch: .58
    }, { y: 1.1 });
    const sources = [
        [CRATER_X - 1, CRATER_Z - 3, 38, 35, 19, .41, 0x24212a],
        [-19, 20, 0, 17, 11, .30, 0x29242d],
        [23, 36, 0, 18, 15, .31, 0x3a292a],
        [-25, 49, 0, 15, 13, .25, 0x2e292e]
    ];
    for (const [x, z, elevation, n, size, opacity, color] of sources) {
        const y = elevation || world.heightAt(x, z);
        const p = emitter(world, {
            origin: new THREE.Vector3(x, y + 1, z), count: world.low ? Math.ceil(n / 2) : n,
            life: 9.5, size: [size * .26, size], spread: new THREE.Vector3(1.8, 1, 1.4),
            velocity: new THREE.Vector3(-1.55, elevation ? 4.0 : 1.18, .66),
            velocitySpread: new THREE.Vector3(.8, .66, .8), turbulence: 1.43, color, opacity
        });
        world.updateFns.push(t => p.update(t));
    }
    const plume = emitter(world, {
        origin: new THREE.Vector3(CRATER_X - 1, 40, CRATER_Z - 4), count: world.low ? 17 : 32, life: 4.5,
        spread: new THREE.Vector3(1.4, 2, 1.25), velocity: new THREE.Vector3(-.7,7.4,-.5),
        velocitySpread: new THREE.Vector3(2.8,2,2.1), accel: new THREE.Vector3(0,-3.4,0),
        turbulence: .75, size: [.38, .18], color: SUNSET, opacity: .93, additive: true
    });
    world.updateFns.push(t => plume.update(t));
}

function volleys(world) {
    const material = new THREE.MeshBasicMaterial({ color: 0xffb468 });
    const geo = new THREE.ConeGeometry(.033, 1.38, 5);
    const n = world.low ? 10 : 18;
    const arrows = own(new THREE.InstancedMesh(geo, material, n));
    arrows.frustumCulled = false;
    arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    world.group.add(arrows);
    world.disposers.push(() => { material.dispose(); arrows.dispose(); });
    const q = new THREE.Quaternion();
    const axis = new THREE.Vector3(0, 1, 0);
    const direction = new THREE.Vector3();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);
    const matrix = new THREE.Matrix4();
    world.updateFns.push(t => {
        for (let i = 0; i < n; i++) {
            const f = (t * (.30 + i % 3 * .027) + i * .593) % 1;
            const side = i % 2 ? -1 : 1;
            p.set(side * (f * 69 - 34.5), .35 + 74 * f * (1 - f), 16 + (i * 7.26) % 48 + f * 9);
            direction.set(side * 69, 74 * (1 - 2 * f), 9).normalize();
            q.setFromUnitVectors(axis, direction);
            arrows.setMatrixAt(i, matrix.compose(p, q, s));
        }
        arrows.instanceMatrix.needsUpdate = true;
    });
}

export function buildBattleScene(world) {
    const random = seeded(2841);
    terrain(world);
    lava(world);
    debris(world, random);
    army(world, random);
    smoke(world);
    volleys(world);
    // Contraluz vulcânica nas armaduras e recorte frio sobre as cinzas.
    const rim = new THREE.DirectionalLight(SUNSET, 1.08);
    rim.position.set(6, 11, 25);
    const fill = new THREE.DirectionalLight(0xc7d4ec, .37);
    fill.position.set(-8, 12, -10);
    world.group.add(rim, fill);
}
