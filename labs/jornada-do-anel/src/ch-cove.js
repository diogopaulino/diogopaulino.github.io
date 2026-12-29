/**
 * Prólogo — A Noite do Farol. Sessenta anos antes da jornada, Ilda, a
 * faroleira, enfrenta Morvane: um gigante de recife e cinza que sobe do mar.
 * Ela prende a brasa dele no aro de latão da lanterna do farol. Esse aro é o
 * Anel que o portador encontra no capítulo seguinte. Enredo e figuras do lab.
 *
 * Luta em três atos:
 *   punho     sobe, mira por 0,8 s, trava o alvo e cai 0,7 s depois
 *             (raio de 2,6 m; pulo ou esquiva evitam)
 *   abertura  o punho fica preso na areia por 3,6 s. Três acertos abrem uma
 *             rachadura. Entre uma e outra chegam dois saqueadores
 *   brasa     na terceira rachadura ele tomba e o peito fica ao alcance
 */
import * as THREE from 'three';
import { fbm2, smoothstep } from '../../shared/gfx/core.js';
import { createTerrain, createWater } from '../../shared/gfx/terrain.js';
import { ChapterWorld, own, makePage, makeRing, addAmbient, addFire, emitter, halo } from './world.js?v=41';
import { Batch, trs, turned, block, addBrazier } from './build.js?v=41';
import { makeGoblin, makeHuman, GoblinAI } from './actors.js?v=41';
import { addAlly } from './ally.js?v=41';

const RADIUS = 2.6;
const WINDUP = 1.5;
const LOCK = 0.8;
const OPEN = 3.6;
const BASE_Z = 29;
const ARM = 19;

const clamp = THREE.MathUtils.clamp;
const ease = (k) => k * k * (3 - 2 * k);

function boulder(batch, x, y, z, sx, sy, sz, turn = 0, tint = 0xffffff) {
    batch.add('rockDark', new THREE.DodecahedronGeometry(1, 1), trs(x, y, z, turn, [sx, sy, sz], turn * 0.4), tint, 2.4);
}

function ember(batch, x, y, z, sx, sy, sz, rz = 0) {
    batch.add('glow', new THREE.OctahedronGeometry(1), trs(x, y, z, 0, [sx, sy, sz], 0, rz), 0xff7a3a);
}

/** Corpo sem pescoço, três chaminés de pedra nas costas e braços mais longos que o tronco. */
function colossus(world) {
    const root = new THREE.Group();
    root.position.set(0, -1.2, BASE_Z);
    world.group.add(root);

    const body = new Batch();
    boulder(body, 0, 1.2, 0, 4.2, 3.2, 3.2, 0.3);
    boulder(body, 0, 5, 0, 5, 3.4, 3.1, 0.12);
    boulder(body, -4.4, 6.9, 0, 2.5, 2.1, 2.3, 0.7);
    boulder(body, 4.4, 6.9, 0, 2.5, 2.1, 2.3, 2.1);
    for (const [x, h, r] of [[-2.3, 3.4, 0.75], [0.3, 4.9, 0.95], [2.7, 2.8, 0.7]]) {
        body.add('rockDark', turned([[r * 1.5, 0], [r, h * 0.5], [r * 0.8, h], [r * 0.5, h], [r * 0.4, h * 0.8]], 9),
            trs(x, 6.8, 1.6, x, 1, 0.24), 0x9a9088, 2);
        body.add('glow', new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.1, 9), trs(x, 6.7 + h * 0.93, 1.5 + h * 0.22, 0, 1, 0.24), 0xff6a2a);
    }
    // Rachaduras que descem do peito.
    for (const [x, y, h, tilt] of [[-1.9, 5.6, 1.5, 0.5], [2, 5.3, 1.3, -0.6], [-0.9, 3, 1.3, -0.3], [1.2, 2.8, 1.1, 0.35]]) {
        ember(body, x, y, -3.1, 0.13, h, 0.16, tilt);
    }
    root.add(own(body.build({ name: 'corpo' })));

    // Cabeça larga e baixa, com uma boca de fornalha no lugar do rosto.
    const skull = new Batch();
    boulder(skull, 0, 0.3, 0, 2, 1.25, 1.6, 0.5);
    boulder(skull, 0, 1.1, -0.3, 1.7, 0.55, 1.35, 1.4, 0xb8b0a8);
    boulder(skull, 0, -0.75, -0.55, 1.45, 0.45, 1.1, 0.2, 0xb8b0a8);
    for (let i = -2; i <= 2; i++) ember(skull, i * 0.48, -0.12, -1.42 + Math.abs(i) * 0.14, 0.2, 0.36 - Math.abs(i) * 0.05, 0.14);
    const head = own(skull.build({ name: 'cabeça' }));
    head.position.set(0, 7.6, -2.7);
    root.add(head);

    const core = new THREE.Group();
    const coal = new Batch();
    ember(coal, 0, 0, 0, 0.8, 1.05, 0.5);
    core.add(own(coal.build({ name: 'brasa' })));
    const heat = halo(0xff5a1e, 6, 0.75);
    core.add(heat);
    core.position.set(0, 4.6, -3.3);
    root.add(core);

    const arms = [-1, 1].map((side) => {
        const limb = new Batch();
        for (let i = 0; i < 8; i++) {
            const k = 1.45 - 0.5 * Math.abs(i - 4.4) / 4.4;
            boulder(limb, 0.16 * Math.sin(i * 2), 0.14 * Math.cos(i * 3), 1.2 + i * 2.5, k, k * 0.95, 1.95, (i % 3) * 0.35 + side * 0.2);
            if (i % 2) ember(limb, 0, k * 0.9, 1.2 + i * 2.5, 0.14, 0.14, 0.9);
        }
        const arm = own(limb.build({ name: 'braço' }));
        const knuckles = new Batch();
        boulder(knuckles, 0, 0.1, 0.1, 1.3, 0.95, 1.2, side * 0.2);
        for (let i = -1; i <= 1; i++) boulder(knuckles, i * 0.8, -0.25, -0.85, 0.46, 0.55, 0.6, i * 0.4, 0xb8b0a8);
        for (const i of [-0.4, 0.4]) ember(knuckles, i, 0.1, -1.12, 0.1, 0.55, 0.16, i * 0.5);
        ember(knuckles, 0, 0.95, 0.1, 0.45, 0.2, 0.6);
        const fist = own(knuckles.build({ name: 'punho' }));
        world.group.add(arm, fist);
        const rest = new THREE.Vector3(side * 8.4, 0.2, BASE_Z - 9);
        return { side, arm, fist, rest, hand: rest.clone(), shoulder: new THREE.Vector3() };
    });
    const smoke = emitter(world, {
        count: 46, life: 4.5, size: [2, 6], spread: new THREE.Vector3(3, 0.4, 0.6), velocity: new THREE.Vector3(0.8, 2.3, 0.4),
        turbulence: 0.5, color: 0x2a2523, opacity: 0.42, additive: false
    });
    smoke.position?.set(0, 10.5, BASE_Z + 2.6);
    return { root, head, core, heat, arms, smoke };
}

const AXIS = new THREE.Vector3(0, 0, 1);
const DIR = new THREE.Vector3();

/** O braço liga o ombro à mão. A pedra estica no máximo 30 % para alcançar a areia. */
function poseArm(a, giant) {
    a.shoulder.set(a.side * 4.8, 6.9, -0.6).applyEuler(giant.root.rotation).add(giant.root.position);
    DIR.subVectors(a.hand, a.shoulder);
    const length = DIR.length();
    a.arm.position.copy(a.shoulder);
    a.arm.quaternion.setFromUnitVectors(AXIS, DIR.divideScalar(length || 1));
    a.arm.scale.set(1, 1, length / ARM);
    a.fist.position.copy(a.hand);
}

/** Alvo parado (punho ou brasa) com o mesmo contrato de um inimigo comum. */
function weakSpot(world, hp) {
    return {
        alive: false, solo: true, hp, maxHp: hp, x: 0, z: 0, r: 0.4, mode: 'idle', struck: true, t: 0, big: true,
        group: new THREE.Group(), hero: { height: 1.6 }, state: { mode: 'idle' }, flash: 0,
        hit() {
            if (!this.alive) return false;
            this.flash = 0.2;
            if (--this.hp > 0) return false;
            this.alive = false;
            return true;
        },
        /** Fica na borda voltada para quem ataca, senão a pedra esconde o alcance. */
        place(at, p, edge) {
            const dx = p.x - at.x, dz = p.z - at.z;
            const k = edge / Math.max(edge, Math.hypot(dx, dz));
            this.x = at.x + dx * k;
            this.z = at.z + dz * k;
            this.group.position.set(this.x, at.y, this.z);
        },
        update(dt) {
            this.flash = Math.max(0, this.flash - dt);
            return null;
        }
    };
}

function strikeSignal(world) {
    const material = new THREE.ShaderMaterial({
        uniforms: { progress: { value: 0 }, locked: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `
            varying vec2 v;
            void main() {
                v = uv * 2.0 - 1.0;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
            }`,
        fragmentShader: `
            varying vec2 v;
            uniform float progress;
            uniform float locked;
            void main() {
                float r = length(v);
                float rim = 1.0 - smoothstep(0.0, 0.05, abs(r - 0.95));
                float fill = 1.0 - smoothstep(progress - 0.03, progress, r);
                vec3 glow = mix(vec3(1.0,0.5,0.1), vec3(1.6,0.1,0.02), locked) * (rim + 0.12 + 0.3 * fill);
                gl_FragColor = vec4(r > 1.0 ? vec3(0.0) : glow, 1.0);
            }`
    });
    const mesh = own(new THREE.Mesh(new THREE.CircleGeometry(RADIUS, 48), material));
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    mesh.renderOrder = 4;
    world.group.add(mesh);
    world.disposers.push(() => material.dispose());
    return mesh;
}

function lighthouse(world, batch) {
    const x = -12.5, z = 15, y = world.heightAt(x, z) - 0.6;
    batch.add('stoneLight', turned([[2.5, 0], [2.3, 0.7], [1.9, 1], [1.35, 9.4], [1.75, 9.8], [1.75, 10.1], [0, 10.1]], 28), trs(x, y, z), 0xffffff, 2);
    for (const h of [2.6, 5.6, 8.2]) {
        const r = 1.93 - (h - 1) * 0.065;
        batch.add('cloth', new THREE.CylinderGeometry(r - 0.06, r + 0.02, 1.2, 28, 1, true), trs(x, y + h, z), 0x2f6f8a);
    }
    batch.add('glow', new THREE.CylinderGeometry(0.62, 0.62, 1.5, 16), trs(x, y + 10.9, z), 0xffe0a0);
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        batch.add('iron', block(0.08, 1.7, 0.08, 0.01), trs(x + Math.cos(a) * 1.1, y + 10.1, z + Math.sin(a) * 1.1));
    }
    batch.add('brass', turned([[1.5, 0], [1.3, 0.3], [0.3, 1.2], [0.1, 1.7], [0, 1.75]], 20), trs(x, y + 11.8, z));
    world.addCollider(x, z, 2.7, { top: 12 });
    const lamp = new THREE.Vector3(x, y + 10.9, z);
    const glow = halo(0xffdf9a, 7, 0.8);
    glow.position.copy(lamp);
    world.group.add(glow);
    // Dois fachos opostos varrem o mar.
    const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `
            varying float k;
            varying float rim;
            void main() {
                k = uv.y;
                vec4 eye = modelViewMatrix * vec4(position,1.0);
                rim = abs(dot(normalize(normalMatrix * normal), normalize(-eye.xyz)));
                gl_Position = projectionMatrix * eye;
            }`,
        fragmentShader: `
            varying float k;
            varying float rim;
            void main() { gl_FragColor = vec4(vec3(1.0,0.84,0.52) * k * k * rim * rim * 0.11, 1.0); }`
    });
    const beam = new THREE.Group();
    for (const side of [-1, 1]) {
        const cone = own(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 3.6, 34, 20, 1, true), material));
        cone.rotation.z = side * Math.PI / 2;
        cone.position.x = side * 17;
        beam.add(cone);
    }
    beam.position.copy(lamp);
    world.group.add(beam);
    world.disposers.push(() => { material.dispose(); glow.material.dispose(); });
    world.updateFns.push((t) => { beam.rotation.y = t * 0.45; });
    return lamp;
}

export function buildCove(ctx) {
    const world = new ChapterWorld(ctx);
    const { tier } = ctx;
    world.bounds = { minX: -9.5, maxX: 9.5, minZ: -7, maxZ: 14.4 };
    world.spawn = { x: 0, z: -4, yaw: 0 };
    world.overview.set(9, 6, -15);
    world.overviewLook.set(-1, 4.5, 18);
    world.gear = { drawn: true };
    world.look = 'keeper';
    world.pitch = -0.05;
    world.fighting = true;

    const terrain = createTerrain({
        tier, size: [130, 130], center: [0, 12], segments: world.low ? 80 : 130,
        heightFn: (x, z) => {
            const beach = 0.35 - 3.4 * smoothstep(14, 27, z + 1.4 * Math.sin(x * 0.3));
            const cliff = smoothstep(11, 20, Math.max(Math.abs(x) - 0.25 * Math.max(0, z), -z + 1));
            return beach + 0.12 * fbm2(x * 0.3, z * 0.3, 3) + cliff * (5 + 5 * fbm2(x * 0.08 + 3, z * 0.08, 4)) * (1 - smoothstep(16, 34, z));
        },
        layers: [
            { set: 'dirt_floor', scale: 3, tint: 0xa9b4bc }, { set: 'dirt_floor', scale: 4, tint: 0x7f8c96 },
            { set: 'cliff_side', scale: 6, tint: 0x8d8780 }, { set: 'dirt_floor', scale: 2.4, tint: 0x98a4ac }
        ]
    });
    world.terrain = terrain;
    world.ground = terrain.heightAt;
    world.group.add(terrain.object);
    const sea = createWater({
        terrain, lake: { x: 0, z: 58, radius: 44, level: -0.35 }, shallow: 0x3a6f78, deep: 0x0a1c2a
    });
    world.group.add(sea.object);
    world.waters.push(sea);

    const batch = new Batch();
    const lamp = lighthouse(world, batch);
    // Recifes, cais partido e fogueiras de aviso fecham a arena sem cobrir a vista.
    for (const [x, z, s] of [[-8.6, 17, 1.6], [10.6, 16.5, 2.1], [11.4, 10, 1.7], [-10.8, 7, 1.5], [12, 21, 2.6], [-15, 24, 2.8]]) {
        boulder(batch, x, world.heightAt(x, z) + s * 0.2, z, s, s * 0.8, s * 1.1, x);
        world.addCollider(x, z, s, { top: 3 });
    }
    for (let i = 0; i < 6; i++) {
        const z = 8 + i * 1.7;
        batch.add('woodOld', block(1.9, 0.14, 1.3, 0.03), trs(8.9, 0.5 - i * 0.06, z, 0.06 * Math.sin(i * 9), 1, 0.04 * Math.sin(i * 5)));
        batch.add('woodDark', new THREE.CylinderGeometry(0.13, 0.17, 2.4, 9), trs(8 + (i % 2) * 1.8, 0, z));
    }
    world.addWall(8.9, 8, 8.9, 15, 0.9, { top: 0.7 });
    for (const [x, z] of [[-6.8, 0], [6.8, 0], [-7.6, 10.5]]) {
        const y = world.heightAt(x, z);
        addBrazier(batch, trs(x, y, z));
        world.addCollider(x, z, 0.55, { top: 1.4 });
        addFire(world, x, y + 1.25, z, { size: 1.5, intensity: 18, distance: 13 });
    }
    world.group.add(own(batch.build()));
    addAmbient(world, {
        count: 240, life: 4, spread: new THREE.Vector3(12, 4, 14), velocity: new THREE.Vector3(0.7, 0.8, -1.2),
        turbulence: 0.5, size: [0.06, 0.015], color: 0xff8436, opacity: 0.9, additive: true
    }, { y: 2 });

    const giant = colossus(world);
    const signal = strikeSignal(world);
    const glare = world.addLight(0, 5, BASE_Z - 6, 0xff5a20, 90, 26);
    addAlly(world, makeHuman(0, world.q.npc), -1);
    addAlly(world, makeHuman(1, world.q.npc), 1);

    const fist = weakSpot(world, 3);
    const heart = weakSpot(world, 5);
    world.goblins.push(fist, heart);
    // Os saqueadores já existem fora de cena: criar um herói no meio da luta trava o quadro.
    const raiders = [];
    for (let i = 0; i < 4; i++) {
        const hero = makeGoblin(i, world.q.npc);
        world.disposers.push(() => hero.dispose());
        world.pending.push(hero.equip({ handR: 'axe' }));
        hero.object.visible = false;
        world.group.add(hero.object);
        raiders.push(hero);
    }
    function raid(wave) {
        for (let i = 0; i < 2; i++) {
            const hero = raiders[wave * 2 + i];
            hero.object.visible = true;
            const foe = new GoblinAI(hero, i ? 5.6 : -5.6, 12.6, { hp: 2, speed: 2.8, heightAt: world.heightAt });
            foe.aggro = 30;
            world.goblins.push(foe);
        }
    }

    const seal = makeRing(1);
    seal.visible = false;
    world.group.add(seal);

    // A pedra é sólida: quem está em cima dela é empurrado para a borda.
    const shove = (p, at, r) => {
        const dx = p.x - at.x, dz = p.z - at.z;
        const d = Math.hypot(dx, dz);
        if (d >= r) return;
        const nx = d > 0.05 ? dx / d : 0, nz = d > 0.05 ? dz / d : -1;
        p.x = clamp(at.x + nx * r, world.bounds.minX, world.bounds.maxX);
        p.z = clamp(at.z + nz * r, world.bounds.minZ, world.bounds.maxZ);
    };

    const target = { x: 0, z: 9 };
    const aim = new THREE.Vector3();
    const raised = new THREE.Vector3();
    const chest = new THREE.Vector3();
    let mode = 'wait', t = 0, side = 1, cracks = 0, first = true, tilt = 0;
    const enter = (next) => { mode = next; t = 0; };
    world.goalItem = { id: 'morvane', x: 0, z: 9, r: 1.5, name: 'Morvane', done: false };
    world.route = [[0, -3], [-4, 2], [3, 6], [-2, 11]];
    world.routeOptions = { step: 3, sway: 0.3 };
    makePage(world, 6.4, 5, 'cove-page');

    world.play = (dt, p) => {
        t += dt;
        const event = {};
        const arm = giant.arms[side > 0 ? 1 : 0];
        const foes = world.goblins.some((g) => g.alive && g !== fist && g !== heart);
        for (const g of world.goblins) {
            if (g === fist || g === heart || !g.alive) continue;
            g.x = clamp(g.x, -9, 9);
            g.z = clamp(g.z, -6.5, 14);
        }
        raised.set(arm.side * 5 + target.x * 0.3, 13.5, BASE_Z - 13);

        if (mode === 'wait' && t > (first ? 2.2 : foes ? 4.5 : 1.1)) {
            side = p.x > 0 ? 1 : -1;
            signal.visible = true;
            signal.material.uniforms.locked.value = 0;
            if (first) event.message = 'Saia do círculo antes do punho cair!';
            event.thunder = first;
            first = false;
            enter('raise');
        } else if (mode === 'raise') {
            if (t < LOCK) {
                target.x = clamp(p.x, -7.5, 7.5);
                target.z = clamp(p.z, 4.5, 13);
            } else signal.material.uniforms.locked.value = 1;
            signal.material.uniforms.progress.value = t / WINDUP;
            signal.position.set(target.x, world.heightAt(target.x, target.z) + 0.07, target.z);
            const drop = clamp((t - WINDUP + 0.22) / 0.22, 0, 1);
            aim.set(target.x, world.heightAt(target.x, target.z) + 0.75, target.z);
            arm.hand.lerpVectors(arm.rest, raised, ease(clamp(t / 0.75, 0, 1))).lerp(aim, drop * drop);
            if (t >= WINDUP) {
                const near = Math.hypot(p.x - target.x, p.z - target.z) < RADIUS;
                if (near && p.y - world.heightAt(p.x, p.z) < 0.12) event.damage = true;
                event.quake = 0.09;
                signal.visible = false;
                fist.alive = true;
                fist.hp = fist.maxHp;
                if (!cracks) event.message = 'O punho prendeu na areia. Ataque!';
                enter('open');
            }
        } else if (mode === 'open') {
            shove(p, arm.hand, 1.75);
            fist.place(arm.hand, p, 0.9);
            arm.fist.rotation.z = fist.flash * Math.sin(t * 70) * 0.6;
            if (!fist.alive) {
                cracks++;
                event.reward = 60;
                event.quake = 0.07;
                event.thunder = true;
                arm.fist.rotation.z = 0;
                if (cracks < 3) {
                    event.message = `Rachadura ${cracks} de 3`;
                    event.objective = `Quebre os punhos de Morvane. Rachaduras: ${cracks}/3`;
                    raid(cracks - 1);
                    enter('lift');
                } else {
                    event.message = 'Morvane está caindo!';
                    event.objective = 'Acerte a brasa no peito de Morvane.';
                    enter('fall');
                }
            } else if (t > OPEN) {
                fist.alive = false;
                arm.fist.rotation.z = 0;
                enter('lift');
            }
        } else if (mode === 'lift') {
            arm.hand.lerp(arm.rest, 1 - Math.exp(-4 * dt));
            if (t > 1.1) enter('wait');
        } else if (mode === 'fall') {
            // Cai de joelhos na beira da água, com a brasa do peito ao alcance.
            const k = ease(clamp(t / 1.5, 0, 1));
            tilt = 0.3 * k;
            giant.root.position.set(0, -1.2 - 1.1 * k, BASE_Z - 11 * k);
            world.bounds.maxZ = 14.4 - 2 * k;
            for (const a of giant.arms) {
                aim.set(a.side * 7.4, 0.6, 11.4);
                a.hand.lerp(aim, 1 - Math.exp(-5 * dt));
            }
            if (t > 1.5) {
                event.quake = 0.12;
                heart.alive = true;
                enter('heart');
            }
        } else if (mode === 'heart') {
            giant.core.getWorldPosition(chest);
            chest.y = world.heightAt(0, 12);
            chest.z = Math.min(chest.z, 13.2);
            heart.place(chest, p, 0.6);
            if (!heart.alive) {
                event.reward = 300;
                event.quake = 0.1;
                event.message = 'O aro do farol prendeu a brasa!';
                event.objective = 'O Anel está selado.';
                world.goalItem.done = true;
                seal.visible = true;
                for (const g of world.goblins) if (g.alive) g.hit(p.x, p.z) || g.hit(p.x, p.z);
                world.fighting = false;
                enter('seal');
            }
        } else if (mode === 'seal') {
            // O aro desce da lanterna, passa pela brasa e chega à mão de Ilda.
            giant.core.getWorldPosition(chest);
            const go = ease(clamp(t / 1.1, 0, 1));
            const back = ease(clamp((t - 1.3) / 1, 0, 1));
            seal.position.lerpVectors(lamp, chest, go);
            aim.set(p.x, p.y + 1.5, p.z);
            seal.position.lerp(aim, back);
            seal.scale.setScalar(6 - 4.8 * back);
            seal.rotation.set(t * 3, t * 4, 0);
            const cold = clamp((t - 1) / 0.8, 0, 1);
            giant.core.scale.setScalar(Math.max(0.001, 1 - cold));
            if (glare) glare.intensity = 90 * (1 - cold);
            if (t > 2.9) event.finish = true;
        }

        world.goalItem.x = mode === 'open' ? arm.hand.x : mode === 'heart' ? heart.x : target.x;
        world.goalItem.z = mode === 'open' ? arm.hand.z : mode === 'heart' ? heart.z : target.z;
        return event;
    };

    world.updateFns.push((time, dt, p) => {
        const alive = mode !== 'seal';
        const breath = alive ? Math.sin(time * 1.1) : 0;
        giant.root.rotation.x = -tilt + 0.02 * breath;
        giant.root.rotation.z = 0.025 * (alive ? Math.sin(time * 0.6) : 0);
        giant.head.position.y = 7.6 + 0.1 * breath;
        if (p && alive) giant.head.rotation.y = clamp(-p.x * 0.05, -0.5, 0.5);
        const pulse = 1 + 0.12 * Math.sin(time * 5) + 2 * heart.flash;
        giant.heat.scale.setScalar((mode === 'heart' ? 5 : 6) * pulse);
        if (glare && alive) glare.intensity = 80 + 18 * Math.sin(time * 5);
        for (const a of giant.arms) {
            if (mode === 'wait' || a.side !== side) a.rest.y = 0.2 + 0.25 * Math.sin(time * 1.1 + a.side);
            if (mode === 'wait') a.hand.lerp(a.rest, 1 - Math.exp(-4 * dt));
            poseArm(a, giant);
        }
    });
    for (const a of giant.arms) poseArm(a, giant);
    return world;
}
