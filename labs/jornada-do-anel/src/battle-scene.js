/** Mordor: campo de cinzas, lava e tropas instanciadas fora da arena. */
import * as THREE from 'three';
import { fbm2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { createTerrain, scatterModel } from '../../shared/gfx/terrain.js';
import { instanceModel, pbrMaterial } from '../../shared/gfx/assets.js';
import { addAmbient, addFire, emitter, own } from './world.js?v=44';
import { Batch, block, trs } from './build.js?v=42';
import { makeGoblin, makeHuman } from './actors.js?v=44';

const CRATER_X = 15;
const CRATER_Z = 112;
const ASH = 0x8b8987;
const SUNSET = 0xff7133;

function relief(x, z) {
    const ash = .13 * fbm2(x * .61, z * .52, 3) + .5 * fbm2(x * .13 + 7, z * .13, 4);
    const dx = x - CRATER_X;
    const dz = (z - CRATER_Z) * 1.14;
    const angle = Math.atan2(dz, dx);
    const distance = Math.hypot(dx, dz);
    const edge = 68 + 8 * Math.sin(angle * 3 + .2) + 6 * Math.sin(angle * 5 - .63) + 2 * Math.sin(angle * 11);
    const uplift = 33 * Math.pow(Math.max(0, 1 - distance / edge), 1.26);
    const caldera = 15 * (1 - smoothstep(2, 13, distance + 2 * Math.sin(angle * 6)));
    // Ravinas radiais e estratos rompidos pela erosão das encostas.
    const slope = smoothstep(9, 21, distance) * (1 - smoothstep(43, 69, distance));
    const ravines = slope * (4.4 * Math.abs(Math.sin(angle * 12 + distance * .05))
        - 13 * Math.pow(.5 + .5 * Math.sin(angle * 7 + distance * .025), 8));
    const terraces = slope * (2.9 * fbm2(x * .37, z * .22, 4) + 5.8 * fbm2(x * .054, z * .066, 5));
    const west = smoothstep(23, 51, -x + 4 * Math.sin(z * .052)) * (6 + 17 * fbm2(x * .067 + 12, z * .057, 4));
    const east = smoothstep(25, 52, x + 2.9 * Math.sin(z * .038)) * (4.2 + 13 * fbm2(x * .06 - 4, z * .051 + 2, 4));
    const south = smoothstep(22, 69, -z) * (7.8 + 13 * fbm2(x * .040 - 2, z * .061, 4)
        + 4.4 * fbm2(x * .14 + .29*z, z * .072, 4));
    return .027 * (Math.max(z, -24) + 10) + ash + uplift - caldera + ravines + terraces + west + east + south;
}

function terrain(world) {
    const field = createTerrain({
        tier: world.tier, size: [244, 316], center: [0, 19],
        segments: world.low ? 136 : 216, chunks: 2, heightFn: relief,
        layers: [
            { set: 'aerial_rocks_02', tint: ASH, scale: 2.2 },
            { set: 'dirt_floor', tint: 0xa5a09d, scale: 3.8 },
            { set: 'cliff_side', tint: 0x8d8580, scale: 5.1 },
            { set: 'slate_floor_02', tint: 0x857775, scale: 3.9 }
        ],
        splatFn(x, z, height, slope, w) {
            const fractured = fbm2(x * .31 - 4, z * .19 + 2, 3);
            w[0] = (1 - smoothstep(.1, .47, slope)) * smoothstep(-.3, .51, fractured);
            w[1] = smoothstep(.05, .58, slope);
            w[2] = .34 * smoothstep(.2, .52, fbm2(x * .12, z * .12, 3));
            w[3] = .032 * (1 - smoothstep(-.2, .65, fractured));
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
        const material = pbrMaterial('fabric_pattern_07', {
            color: tint, roughness: .95, side: THREE.DoubleSide, repeat: [3.4, 2.1], normalScale: .62,
            alphaMap: standardTexture(), alphaTest: .5
        });
        // O recorte usa o UV da bandeira inteira, independente das tramas.
        material.alphaMap.repeat.set(1, 1);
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

function addScans(world, model, placements, options) {
    world.pending.push(scatterModel({ model, placements, terrain: world.terrain, tier: world.tier, ...options }).then(group => {
        if (!group) return;
        const materials = new Map();
        group.traverse(mesh => {
            if (!mesh.isInstancedMesh) return;
            if (world.disposed) { mesh.dispose(); return; }
            if (!materials.has(mesh.material)) {
                const surface = mesh.material.clone();
                surface.color.set(options.tint);
                surface.roughness = Math.max(.79, surface.roughness);
                materials.set(mesh.material, surface);
                world.disposers.push(() => surface.dispose());
            }
            mesh.material = materials.get(mesh.material);
            world.disposers.push(() => mesh.dispose());
        });
        if (!world.disposed) world.group.add(group);
    }));
}

function debris(world, random) {
    const batch = new Batch();
    const positions = { lunar: [], shale: [], faces: [] };
    const stones = world.low ? 130 : 220;
    for (let i = 0; i < stones; i++) {
        const x = (i % 2 ? 1 : -1) * (3.6 + random() * 37);
        const z = -23 + random() * 82;
        const s = .07 + random() ** 2.1 * (Math.abs(x) > 13 ? 1.45 : .65);
        if (Math.abs(x) < 5.6 && s > .30) continue;
        positions[i % 3 === 0 ? 'lunar' : 'shale'].push({ x, z, s, ry: random() * Math.PI * 2 });
        if (s > .62 && Math.abs(x) < 11.8) world.addCollider(x, z, .72 * s, { top: .77 * s });
    }
    // Grandes placas expostas em degraus dos dois lados da linha de combate.
    for (const [x, z, height, yaw] of [
        [-11.7,-6.8,1.9,.52], [11.8,1.3,2.3,2.7], [-13.7,11.4,2.5,.8], [15.1,17.5,2.7,2.17],
        [-18.6,24.7,2.7,.4], [19.8,31.8,4.6,1.9], [-21.1,39.7,4.1,.8],
        [26.2,46.5,7.0,2.5], [-25.2,65.1,8.4,.6], [38.6,73.6,9.3,2.9], [-34.8,78.4,10.7,.66],
        [-16.3,-23.8,4.1,2.44], [13.9,-31.2,4.4,.52], [-24.7,-47.2,5.7,.7],
        [30.7,-60.3,7.8,3.3], [-29.5,-69.6,8.1,1.36], [7.6,-72,6.2,2.16]
    ]) {
        positions.faces.push({ x, z, s: height, ry: yaw });
        if (Math.abs(x) <= 12.2 && z >= world.bounds.minZ) world.addCollider(x, z, .72 * height, { top: .91 * height });
    }
    addScans(world, 'moon_rock_01', positions.lunar, {
        height: 1.1, maxTriangles: world.low ? 650 : 1680, lodDistance: 23, range: 107, sink: .16, tint: 0x8c8280, shadow: false
    });
    addScans(world, 'rock_09', positions.shale, {
        height: .91, maxTriangles: world.low ? 660 : 1560, lodDistance: 23, range: 103, sink: .20, tint: 0x777575, shadow: false
    });
    addScans(world, 'rock_face_01', positions.faces, {
        height: 1, maxTriangles: world.low ? 2650 : 5750, lodDistance: 107, range: 155, sink: .20, tint: 0x847571
    });
    const wreckage = [];
    for (const [x, z, size] of [[-7.9,-8,.83], [8.5,2,1.08], [-8.7,10.5,.82], [8.3,22.5,1.1], [-17,23,1.5], [16.8,34,1.14], [-18,40,1.6]]) {
        const y = world.heightAt(x, z);
        for (let j = 0; j < 6; j++) {
            const a = j * 1.85;
            const px = x + .35 * size * Math.sin(a);
            const pz = z + .38 * size * Math.cos(a);
            batch.add('woodOld', block(size * (.9 + random()), .09, .14, .019),
                trs(px, y + .10 + .047 * j, pz, a, 1, .13 * Math.sin(j), .10 * j), j % 3 ? 0x5f4c3f : 0xa78066, .6);
        }
        addFire(world, x, y + .15, z, { size, intensity: 23 * size, distance: 12 + size * 3.5, light: true });
    }
    for (let i = 0; i < 52; i++) {
        const z = -11 + 42 * random();
        const x = (i % 2 ? 1 : -1) * (4.5 + 9.6 * random());
        const y = world.heightAt(x, z);
        if (i % 8 === 0) {
            wreckage.push({ x, y: y - .03, z, ry: i + random(), s: .92 + random() * .22, sy: .13 });
        } else {
            batch.add('woodOld', new THREE.CylinderGeometry(.0135, .0186, .6 + random() * .37, 7),
                trs(x, y + .13, z, i, 1, .80 + random() * .54), 0x6c5140, .48);
        }
    }
    world.pending.push(instanceModel('kite_shield', wreckage, { fit: .84, castShadow: false }).then(group => {
        if (!group) return;
        if (!world.disposed) world.group.add(group);
        group.traverse(mesh => {
            if (!mesh.isInstancedMesh) return;
            if (world.disposed) mesh.dispose();
            else world.disposers.push(() => mesh.dispose());
        });
    }));
    banners(world, batch);
    world.group.add(own(batch.build({ name: 'restos da linha de frente' })));
}

/**
 * Planos de detalhe montados numa textura de recortes: cada quadro é uma
 * pose renderizada pelo mesmo rig dos combatentes. A distância permite
 * preservar a silhueta da armadura sem desenhar dezenas de rigs completos.
 */
function army(world, random) {
    const n = world.low ? 65 : world.tier === 'medium' ? 104 : 155;
    const atlasSize = 768;
    const columns = 12, rows = 2;
    const frameHeight = atlasSize / (rows * 2);
    const frameWidth = atlasSize / columns;
    const sentry = [makeHuman(0, 0), makeGoblin(3, 0, true)];
    const stage = world.stage;
    const renderer = stage.renderer;
    const atlas = new THREE.WebGLRenderTarget(atlasSize, frameHeight * rows, {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
    });
    world.disposers.push(() => atlas.dispose());

    const base = new THREE.PlaneGeometry(1.30, 2.62);
    const geometry = new THREE.InstancedBufferGeometry().copy(base);
    base.dispose();
    const bases = new Float32Array(n * 3), traits = new Float32Array(n * 4);
    const place = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const invader = Number(i % 4 >= 2);
        const x = side * (13.8 + random() * 19);
        const z = 7 + random() * 54 + invader * 6;
        place.set(x, world.heightAt(x, z), z);
        place.toArray(bases, i * 3);
        traits.set([invader, random(), .81 + random() * .32, invader ? .46 : -.50], i * 4);
    }
    geometry.setAttribute('soldierOrigin', new THREE.InstancedBufferAttribute(bases, 3));
    geometry.setAttribute('soldier', new THREE.InstancedBufferAttribute(traits, 4));
    geometry.instanceCount = n;
    const material = new THREE.ShaderMaterial({
        uniforms: { uAtlas: { value: atlas.texture }, uTime: { value: 0 } },
        vertexShader: `
            uniform float uTime;
            attribute vec3 soldierOrigin;
            attribute vec4 soldier;
            varying vec2 vUv;
            varying vec2 vPose;
            void main() {
                vec3 c = soldierOrigin;
                float f = uTime * .58 + soldier.y * 6.283185;
                c.x += .55 * sin(f);
                c.z += .72 * cos(f);
                vec3 axis = normalize(vec3(cameraPosition.x - c.x, 0.0, cameraPosition.z - c.z));
                vec3 right = vec3(axis.z, 0.0, -axis.x);
                vec3 p = c + right * position.x * soldier.z + vec3(0.0, (position.y + 1.31) * soldier.z, 0.0);
                float angle = atan(axis.x, axis.z) + soldier.w + soldier.x * 3.1415927;
                float view = mod(floor(angle * .63661977 + .5) + 4.0, 4.0);
                float motion = floor(fract(uTime * 1.45 + soldier.y) * 3.0);
                vUv = uv;
                vPose = vec2(view * 3.0 + motion, soldier.x);
                gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
            }
        `,
        fragmentShader: `
            uniform sampler2D uAtlas;
            varying vec2 vUv;
            varying vec2 vPose;
            void main() {
                vec2 uv = (vPose + mix(vec2(.012), vec2(.988), vUv)) / vec2(12.0, 2.0);
                vec4 soldier = texture2D(uAtlas, uv);
                if (soldier.a < .48) discard;
                gl_FragColor = vec4(soldier.rgb * vec3(.39,.37,.39), 1.0);
            }
        `
    });
    const crowd = own(new THREE.Mesh(geometry, material));
    crowd.frustumCulled = false;
    crowd.visible = false;
    world.group.add(crowd);
    world.disposers.push(() => material.dispose());
    world.updateFns.push(t => { material.uniforms.uTime.value = t; });

    const equips = sentry.map((actor, i) => actor.equip({ handR: i ? 'axe' : 'sword', ...(!i ? { handL: 'shield' } : {}) }));
    world.pending.push(Promise.allSettled(equips).then(() => {
        if (world.disposed) return;
        const scene = new THREE.Scene();
        const ortho = new THREE.OrthographicCamera(-.65,.65,1.31,-1.31,.1,8);
        ortho.position.set(0,1.36,3.4);
        ortho.lookAt(0,1.31,0);
        const sky = new THREE.HemisphereLight(0xe1dce3, 0x34241e, 2.10);
        const light = new THREE.DirectionalLight(0xffc1a1, 2.3);
        light.position.set(2,3,4);
        scene.add(sky, light);
        const target = renderer.getRenderTarget();
        const viewport = renderer.getViewport(new THREE.Vector4());
        const scissor = renderer.getScissor(new THREE.Vector4());
        const checkScissor = renderer.getScissorTest();
        const alpha = renderer.getClearAlpha();
        const clear = renderer.getClearColor(new THREE.Color());
        const previousClear = renderer.autoClear;
        try {
            renderer.setRenderTarget(atlas);
            renderer.setScissorTest(false);
            renderer.setClearColor(0x000000, 0);
            renderer.clear();
            renderer.autoClear = false;
            for (const [row, actor] of sentry.entries()) {
                scene.add(actor.object);
                for (let direction = 0; direction < 4; direction++) {
                    actor.object.rotation.y = -direction * Math.PI / 2;
                    for (let i = 0; i < 3; i++) {
                        actor.update(.16, {
                            mode: 'attack', speed: 0, phase: [.11,.42,.64][i], duration: .80, blend: 0
                        });
                        const left = (direction * 3 + i) * frameWidth;
                        atlas.viewport.set(left,row * frameHeight,frameWidth,frameHeight);
                        atlas.scissor.copy(atlas.viewport);
                        atlas.scissorTest = true;
                        renderer.setRenderTarget(atlas);
                        renderer.render(scene, ortho);
                    }
                }
                actor.object.removeFromParent();
            }
            crowd.visible = true;
        } finally {
            renderer.setRenderTarget(target);
            renderer.setViewport(viewport);
            renderer.setScissor(scissor);
            renderer.setScissorTest(checkScissor);
            renderer.setClearColor(clear, alpha);
            renderer.autoClear = previousClear;
        }
    }).finally(() => sentry.forEach(actor => actor.dispose())));
}

/**
 * Fumaça turbulenta em camadas ao longo da linha de fogo. A
 * densidade mistura quatro escalas de ruído, e a luz se espalha no contorno.
 */
function smokeVolumes(world, columns) {
    const random = seeded(6134);
    const origins = [], traits = [], counts = [];
    for (const { x, z, scale, count, lift } of columns) {
        for (let i = 0; i < count; i++) {
            origins.push(x + (random() - .5) * scale, world.heightAt(x,z) + .4 * scale,
                z + (random() - .5) * scale);
            traits.push(random(), random(), .87 + random() * .28, .73 + random() * .54);
            counts.push(scale, lift);
        }
    }
    const plane = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry().copy(plane);
    plane.dispose();
    geo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(new Float32Array(origins), 3));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(traits), 4));
    geo.setAttribute('aColumn', new THREE.InstancedBufferAttribute(new Float32Array(counts), 2));
    geo.instanceCount = origins.length / 3;
    const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `
            uniform float uTime;
            attribute vec3 aOrigin;
            attribute vec4 aSeed;
            attribute vec2 aColumn;
            varying vec2 vP;
            varying vec4 vTraits;
            void main() {
                float life = (7.7 + aSeed.y * 4.5) * aColumn.y;
                float age = fract(uTime / life + aSeed.x);
                float tau = age * life;
                vec3 p = aOrigin + vec3(-1.04, .84 * aColumn.y, .24) * tau;
                p.x += sin(tau * 1.49 + aSeed.y * 36.0) * age * .78;
                p.z += cos(tau * .77 + aSeed.x * 27.0) * age * .64;
                p.y += sin(tau * 1.18 + aSeed.x * 42.0) * .44 * age;
                vec4 mv = viewMatrix * vec4(p, 1.0);
                float size = (.47 + 4.25 * pow(age, .68)) * aColumn.x * aSeed.z;
                float a = aSeed.y * 6.283185 - .67 * age;
                vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
                mv.xy += q * size;
                gl_Position = projectionMatrix * mv;
                vP = q * 2.0;
                vTraits = vec4(age, aSeed.y, smoothstep(2.2,6.3,-mv.z), aSeed.w);
            }
        `,
        fragmentShader: `
            varying vec2 vP;
            varying vec4 vTraits;
            float hash(vec2 p) {
                vec3 q = fract(vec3(p.xyx) * .1031);
                q += dot(q, q.yzx + 33.33);
                return fract((q.x + q.y) * q.z);
            }
            float noise(vec2 p) {
                vec2 i = floor(p), f = fract(p);
                f = f*f*(3.0 - 2.0*f);
                return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                    mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
            }
            float detail(vec2 p) {
                return .52*noise(p)+.25*noise(p*2.09)+.14*noise(p*4.13)+.09*noise(p*8.87);
            }
            void main() {
                float age = vTraits.x;
                vec2 p = vP*.98 + vec2(.08*age,-.14*age);
                float r = length(p);
                vec2 uv = p*2.9+vec2(vTraits.y * 51.0, -age*.94);
                float shape = detail(uv + vec2(noise(uv*.94 + 8.0)-.5, noise(uv*.89-7.0)-.5));
                float shift = detail(uv + vec2(.18,-.12));
                float density = smoothstep(.21,.55,shape) * (1.0-smoothstep(.21,1.07,r + (1.0-shape)*.27));
                float a = .66*density*smoothstep(.015,.19,age)*pow(1.0-age,.97)*vTraits.z*vTraits.w;
                if (a < .006) discard;
                vec3 cool = vec3(.025,.025,.033);
                vec3 rim = vec3(.34,.183,.121);
                float scatter = clamp(.15+(shape-shift)*3.7 + .42*max(0.0,p.x)*density,0.0,1.0);
                gl_FragColor = vec4(mix(cool,rim,scatter)*(.68+.32*density), a);
            }
        `
    });
    const mesh = own(new THREE.Mesh(geo, material));
    mesh.frustumCulled = false;
    mesh.renderOrder = 12;
    world.group.add(mesh);
    world.disposers.push(() => material.dispose());
    world.updateFns.push(t => { material.uniforms.uTime.value = t; });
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
    const count = world.low ? 8 : 14;
    smokeVolumes(world, [
        { x: -13.2, z: 10.2, scale: 1.8, count, lift: .84 },
        { x: 20.3, z: 24.8, scale: 2.2, count, lift: 1.10 },
        { x: -20.7, z: 32, scale: 3.4, count, lift: 1.08 },
        { x: 23.3, z: 52.3, scale: 4.2, count, lift: 1.26 },
        { x: -30, z: 49.1, scale: 5.2, count, lift: .98 }
    ]);
    const plume = emitter(world, {
        origin: new THREE.Vector3(CRATER_X - 1, world.heightAt(CRATER_X - 1, CRATER_Z - 4) + 7, CRATER_Z - 4), count: world.low ? 17 : 32, life: 4.5,
        spread: new THREE.Vector3(1.4, 2, 1.25), velocity: new THREE.Vector3(-.7,7.4,-.5),
        velocitySpread: new THREE.Vector3(2.8,2,2.1), accel: new THREE.Vector3(0,-3.4,0),
        turbulence: .75, size: [.38, .18], color: SUNSET, opacity: .93, additive: true
    });
    world.updateFns.push(t => plume.update(t));
}

function volleys(world) {
    const material = new THREE.MeshBasicMaterial({ color: 0xffb468 });
    const geo = new THREE.CylinderGeometry(.010,.016,.79,7);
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

/** Matte atmosférico distante. A malha física abaixo ainda recebe luz e sombras. */
function skyline(world) {
    const material = new THREE.ShaderMaterial({
        name: 'horizonte de Mordor', side: THREE.BackSide, transparent: true,
        depthWrite: false, depthFunc: THREE.LessEqualDepth,
        uniforms: { uPlate: { value: null }, uTime: { value: 0 } },
        vertexShader: `
            varying vec3 vDir;
            void main() {
                vDir = position;
                vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 110.0, 1.0);
                gl_Position = p.xyww;
            }
        `,
        fragmentShader: `
            uniform sampler2D uPlate;
            uniform float uTime;
            varying vec3 vDir;
            void main() {
                vec3 d = normalize(vDir);
                float azimuth = atan(d.x, d.z);
                float elevation = asin(d.y);
                float u = .50 + azimuth * .56;
                float v = .185 + elevation * .97;
                float horizontal = smoothstep(.008,.135,u) * (1.0 - smoothstep(.865,.992,u));
                float vertical = smoothstep(-.014,.13,v) * (1.0 - smoothstep(.89,1.05,v));
                float drift = .008 * sin(uTime * .035 + v * 3.2) * smoothstep(.27,.76,v);
                vec3 north = texture2D(uPlate, vec2(u + drift, v)).rgb;
                // Recorte das nuvens altas nas direções sem a cratera. A
                // névoa de cinzas fecha o horizonte até atrás da arena.
                vec2 cloudUV = vec2(.5 + .40 * cos(azimuth + .59) + drift,
                    clamp(.67 + elevation * .46, .58, .994));
                vec3 overcast = texture2D(uPlate, cloudUV).rgb * vec3(.61,.66,.79);
                float low = 1.0 - smoothstep(-.23,.25,elevation);
                vec3 distant = mix(overcast, vec3(.087,.054,.049), low);
                vec3 col = mix(distant, north * vec3(.66,.68,.76), horizontal * vertical);
                gl_FragColor = vec4(col,1.0);
            }
        `
    });
    const mesh = own(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), material));
    mesh.frustumCulled = false;
    // Depois do céu do palco e antes dos demais transparentes da cena.
    mesh.renderOrder = -16;
    mesh.visible = false;
    world.group.add(mesh);
    world.disposers.push(() => {
        material.uniforms.uPlate.value?.dispose();
        material.dispose();
    });
    world.updateFns.push(t => { material.uniforms.uTime.value = t; });
    world.pending.push(new THREE.TextureLoader()
        .loadAsync(new URL('../assets/mordor-sky.webp', import.meta.url).href).then(texture => {
            if (world.disposed) { texture.dispose(); return; }
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 2;
            material.uniforms.uPlate.value = texture;
            mesh.visible = true;
        }));
}

export function buildBattleScene(world) {
    const random = seeded(2841);
    terrain(world);
    skyline(world);
    lava(world);
    debris(world, random);
    army(world, random);
    smoke(world);
    volleys(world);
    // Contraluz vulcânica nas armaduras e recorte frio sobre as cinzas.
    const rim = new THREE.DirectionalLight(0xff723c, 1.19);
    rim.position.set(6, 11, 25);
    const fill = new THREE.DirectionalLight(0xc0d1f6, .88);
    fill.position.set(-8, 12, -10);
    world.group.add(rim, fill);
}
