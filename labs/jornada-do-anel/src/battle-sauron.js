/** Armadura articulada de Sauron e arena do duelo no fim do prólogo. */
import * as THREE from 'three';
import { Batch, block, trs, turned } from './build.js?v=41';
import { addAmbient, halo, makeRing, own } from './world.js?v=42';
import { turnTo } from './actors.js?v=42';

const clamp = THREE.MathUtils.clamp;
const ease = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const BOSS_Z = 26.3;
const WINDUP = 1.45;
const REACH = 3.2;
const OPEN = 3.6;
const FALL = 1.22;

function armor(world) {
    const iron = new THREE.MeshStandardMaterial({
        color: 0x897e77, roughness: .52, metalness: .72, vertexColors: true
    });
    const seam = new THREE.MeshStandardMaterial({
        color: 0xb9a995, roughness: .36, metalness: .85, vertexColors: true
    });
    const root = new THREE.Group();
    const plate = (batch, x, y, z, rx, ry, rz, turn = 0, tone = 0x4c4d54) =>
        batch.add(iron, new THREE.IcosahedronGeometry(1, 1), trs(x, y, z, 0, [rx, ry, rz], 0, turn), tone);
    const socket = (batch, x, y, z, rx, ry, rz, turn = 0) =>
        batch.add(seam, new THREE.IcosahedronGeometry(1, 0), trs(x, y, z, 0, [rx, ry, rz], 0, turn), 0x77767a);

    const body = new Batch();
    plate(body, 0, 2.12, .0, .46, .57, .37);
    plate(body, 0, 2.67, .0, .61, .52, .43);
    for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
            plate(body, side * (.36 - i * .046), 1.7 + i * .155, .13, .20, .14, .27, side * .25);
        }
        for (let i = 0; i < 5; i++) {
            socket(body, side * (.22 + i * .032), 2.21 + i * .147, .33, .19, .048, .057, side * .46);
        }
        plate(body, side * .30, 1.67, -.051, .28, .44, .29, side * -.24, 0x302f37);
    }
    root.add(own(body.build({ name: 'couraça' })));

    const legs = [-1, 1].map(side => {
        const thigh = new Batch();
        plate(thigh, side * .025, -.34, -.02, .22, .42, .23, side * .13);
        const thighMesh = own(thigh.build({ name: 'coxa blindada' }));
        thighMesh.position.set(.27 * side, 1.55, -.015);
        const calf = new Batch();
        plate(calf, side * .046, -.36, 0, .18, .45, .22, side * -.13);
        plate(calf, side * .084, -.64, .15, .19, .15, .35, 0, 0x33363d);
        socket(calf, side * .070, .018, .14, .17, .20, .14, side * .13);
        const calfMesh = own(calf.build({ name: 'greva' }));
        calfMesh.position.y = -.76;
        thighMesh.add(calfMesh);
        root.add(thighMesh);
        return { side, thighMesh, calfMesh };
    });

    const helmet = new Batch();
    plate(helmet, 0, 0, 0, .31, .39, .28, 0, 0x55545b);
    plate(helmet, 0, -.15, .142, .24, .33, .20, 0, 0x3c3b44);
    socket(helmet, 0, -.07, .274, .049, .34, .115);
    for (const side of [-1, 1]) {
        socket(helmet, side * .157, -.006, .245, .166, .037, .067, side * .14);
        socket(helmet, side * .164, -.235, .193, .059, .27, .085, side * .63);
        for (let i = 0; i < 3; i++) {
            const x = side * (.071 + .10 * i);
            const height = .61 - .10 * i;
            helmet.add(i === 0 ? seam : iron, new THREE.ConeGeometry(.076, height, 5),
                trs(x, .24 + height / 2, -.027 + i * .043, 0, [.83, 1, .75], -.08, side * -.12 * (i + 1)),
                0x5f5d63);
        }
    }
    const head = own(helmet.build({ name: 'elmo coroado' }));
    head.position.set(0, 3.17, -.01);
    root.add(head);

    const capeGeometry = new THREE.PlaneGeometry(1.1, 2.7, 12, 12);
    const capeMaterial = new THREE.MeshStandardMaterial({ color: 0x252028, roughness: .96, side: THREE.DoubleSide });
    const cape = own(new THREE.Mesh(capeGeometry, capeMaterial));
    cape.position.set(0, 1.51, -.31);
    cape.castShadow = !world.low;
    root.add(cape);
    const capePosition = capeGeometry.attributes.position;
    const capeUv = capeGeometry.attributes.uv;

    const arms = [-1, 1].map(side => {
        const mesh = new Batch();
        plate(mesh, side * .12, -.09, -.015, .33, .23, .32, side * -.18, 0x575760);
        for (let i = 0; i < 3; i++) {
            socket(mesh, side * (.18 + i * .05), -.04 - i * .13, .06, .23 - .032 * i, .12, .27, side * -.28);
        }
        plate(mesh, .046 * side, -.42, 0, .155, .30, .19);
        plate(mesh, .031 * side, -.72, .035, .145, .26, .16, side * -.06, 0x57545a);
        socket(mesh, .066 * side, -.72, .101, .116, .245, .123);
        plate(mesh, .011 * side, -.97, .067, .114, .145, .12);
        for (let i = 0; i < 4; i++) {
            socket(mesh, (i - 1.5) * .049, -1.04, .11, .034, .106, .051, -.1 + i * .07);
        }
        if (side === -1) {
            mesh.add(seam, new THREE.CylinderGeometry(.050, .062, 1.33, 8), trs(-.012, -1.05, .56, 0, 1, Math.PI / 2), 0x635c59);
            mesh.add(iron, turned([[.10, 0], [.24, .08], [.23, .40], [.12, .47], [0, .47]], 8),
                trs(-.012, -1.05, 1.17, 0, 1, Math.PI / 2), 0x78736e);
            for (let i = 0; i < 6; i++) {
                const angle = i * Math.PI / 3;
                mesh.add(seam, new THREE.ConeGeometry(.10, .29, 4),
                    trs(Math.sin(angle) * .23, -1.05 + Math.cos(angle) * .23, 1.40, 0, [.67,1,.83], 0, -angle), 0x68666e);
            }
        }
        const limb = own(mesh.build({ name: side === -1 ? 'braço da maça' : 'manopla do anel' }));
        limb.position.set(side * .61, 2.83, -.02);
        root.add(limb);
        return limb;
    });
    const ring = makeRing(.31);
    ring.position.set(.034, -1.075, .117);
    ring.userData.mesh.rotation.x = Math.PI / 2;
    ring.userData.halo.visible = false;
    arms[1].add(ring);
    const handGlow = halo(0xffbc59, .68, .6);
    handGlow.position.copy(ring.position);
    handGlow.visible = false;
    arms[1].add(handGlow);
    const hand = new THREE.Vector3();
    world.disposers.push(() => {
        iron.dispose();
        seam.dispose();
        capeMaterial.dispose();
        ring.userData.halo.material.dispose();
        handGlow.material.dispose();
    });
    world.group.add(root);
    return {
        root, head, ring, handGlow,
        pose(t, windup, strike, exposed, fall, yaw, z, x, gait, stride) {
            const breath = Math.sin(t * 1.8) * .023;
            root.position.set(x, world.heightAt(x, z) - exposed * .26 - .10 * fall + Math.abs(Math.cos(gait)) * .04 * stride, z);
            root.rotation.set(.04 + .34 * strike + .31 * exposed - 1.48 * fall, yaw, -.46 * fall, 'YXZ');
            head.rotation.x = .15 * windup - .25 * exposed + .08 * Math.sin(t * 2.2);
            arms[0].rotation.set(-.18 - 2.15 * windup + 1.12 * strike + breath, .24 * windup, -.19 - .58 * strike);
            arms[1].rotation.set(.06 - 1.06 * exposed + breath, .06, .19 + .11 * strike);
            handGlow.visible = exposed > .8 && fall === 0;
            for (const { side, thighMesh, calfMesh } of legs) {
                const phase = Math.sin(gait) * side;
                thighMesh.rotation.x = .44 * phase * stride - .4 * exposed;
                calfMesh.rotation.x = .32 * Math.max(0, -phase) * stride + .62 * exposed;
            }
        },
        cloth(t, strike) {
            for (let i = 0; i < capePosition.count; i++) {
                const u = capeUv.getX(i);
                const k = 1 - capeUv.getY(i);
                const x = (u - .5) * (1.06 + k * .76);
                const ripple = Math.sin(t * 3.3 + 9 * u - 2 * k) * .18 + Math.cos(t * 2.4 + 11 * k) * .13;
                capePosition.setXYZ(i, x, 1.36 - 2.69 * k + .14 * k * Math.abs(x),
                    -.05 - k * (.28 + .58 * strike + ripple) - .11 * Math.sin(u * 23));
            }
            capePosition.needsUpdate = true;
            capeGeometry.computeVertexNormals();
        },
        hand() { return ring.getWorldPosition(hand); }
    };
}

function shockwave(world) {
    const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uAge: { value: 0 }, uImpact: { value: 0 } },
        vertexShader: `
            varying vec2 vUv;
            void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
            varying vec2 vUv;
            uniform float uAge, uImpact;
            void main() {
                vec2 p = 2.0 * vUv - 1.0;
                float d = length(p);
                float rim = 1.0 - smoothstep(.011,.028,abs(d - .971));
                float sweep = (1.0 - smoothstep(.012,.09,abs(d - uAge))) * (.94 - uAge * .52);
                float marks = smoothstep(.86, .91, d) * (1.0 - smoothstep(.94, .98, d))
                    * smoothstep(.86,.91,sin(atan(p.y,p.x) * 24.0));
                float warning = .095 + .69 * rim + .24 * sweep + .42 * marks;
                float impact = (1.0 - smoothstep(.035,.14,abs(d - uAge))) * (1.0 - uAge) * 2.7;
                vec3 color = mix(vec3(1.0,.19,.024), vec3(1.4,.56,.12), uImpact);
                gl_FragColor = vec4(color, mix(warning, impact, uImpact) * (1.0 - step(1.0,d)));
            }
        `
    });
    const geo = new THREE.CircleGeometry(REACH, 60).rotateX(-Math.PI / 2);
    const positions = geo.attributes.position;
    const mesh = own(new THREE.Mesh(geo, material));
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 8;
    world.group.add(mesh);
    world.disposers.push(() => material.dispose());
    return {
        hide() { mesh.visible = false; },
        show(x, z, age, impact) {
            mesh.visible = true;
            mesh.position.set(x, .08, z);
            material.uniforms.uAge.value = age;
            material.uniforms.uImpact.value = impact ? 1 : 0;
            for (let i = 0; i < positions.count; i++) {
                positions.setY(i, world.heightAt(x + positions.getX(i), z + positions.getZ(i)));
            }
            positions.needsUpdate = true;
        }
    };
}

export function createSauron(world) {
    const suit = armor(world);
    const wave = shockwave(world);
    const cinders = addAmbient(world, {
        count: 86, life: 1.4, spread: new THREE.Vector3(.88, .68, .47),
        velocity: new THREE.Vector3(.3, 2.3, -.4), velocitySpread: new THREE.Vector3(1.3, 2, 1.3),
        turbulence: .4, size: [.083, .023], color: 0xff9c41, opacity: .99, additive: true
    }, { follow: false });
    cinders.mesh.visible = false;
    const ring = makeRing(2.15);
    ring.visible = false;
    world.group.add(ring);
    world.disposers.push(() => ring.userData.halo.material.dispose());
    const pickup = world.addInteract({
        id: 'saurons-ring', kind: 'ring', x: 0, z: BOSS_Z - 2, name: 'Um Anel',
        r: 1.7, label: 'Tomar o Anel', done: true, mesh: ring
    });

    const weak = {
        alive: false, solo: true, hp: 3, x: 0, z: 0, group: new THREE.Group(), hero: { height: 0.12 },
        update() { return null; },
        hit() {
            if (!this.alive || --this.hp > 0) return false;
            this.alive = false;
            return true;
        }
    };
    world.goblins.push(weak);
    world.addCollider(0, BOSS_Z, .8, { top: 2.75 });
    const collider = world.colliders.at(-1);
    let x = 0, z = BOSS_Z, yaw = Math.PI;
    let action = 'wait', timer = 0, time = 0, aimX = x, aimZ = z - REACH;
    let windup = 0, swing = 0, exposed = 0, collapse = 0, gait = 0, stride = 0;

    function phase(name) {
        action = name;
        timer = 0;
    }

    const target = { x, z, name: 'Sauron', r: 3.45, kind: 'boss' };
    function place() {
        suit.pose(time, windup, swing, exposed, collapse, yaw, z, x, gait, stride);
        collider.x = x;
        collider.z = z;
        collider.r = .8 * (1 - collapse);
        if (action === 'open' || action === 'fallen') {
            const at = suit.hand();
            weak.x = at.x;
            weak.z = at.z;
            weak.group.position.copy(at);
            if (action === 'open') {
                target.x = at.x;
                target.z = at.z;
            }
        }
    }
    place();

    world.updateFns.push((t) => {
        time = t;
        suit.cloth(t, swing);
        place();
        if (ring.visible) {
            ring.position.y = world.heightAt(pickup.x, pickup.z) + .63 + .108 * Math.sin(t * 2.9);
            ring.rotation.y = t * 1.75;
            ring.rotation.x = .21 * Math.cos(t * 1.45);
        }
    });

    return {
        begin() {
            phase('advance');
            world.goalItem = target;
            return { thunder: true, message: 'Sauron entrou no campo de batalha.', objective: 'Enfrente Sauron. Saia do círculo quando a maça subir.' };
        },
        play(dt, player) {
            timer += dt;
            let event;
            stride *= Math.exp(-7 * dt);
            if (action === 'advance') {
                const dx = player.x - x;
                const dz = player.z - z;
                const d = Math.hypot(dx, dz);
                const step = Math.min(dt * 1.85, Math.max(0, d - 3.15));
                yaw = turnTo(yaw, Math.atan2(dx, dz), Math.min(1, dt * 5));
                if (step && d < 14) {
                    const nextX = clamp(x + Math.sin(yaw) * step, -9.5, 9.5);
                    const nextZ = clamp(z + Math.cos(yaw) * step, 5, BOSS_Z);
                    const blocked = world.colliders.some(c => c !== collider && Math.hypot(c.x - nextX, c.z - nextZ) < c.r + .85);
                    if (!blocked && Math.hypot(nextX - x, nextZ - z) > .001) {
                        x = nextX;
                        z = nextZ;
                        gait += dt * 5;
                        stride = Math.min(1, stride + dt * 12);
                    }
                }
                swing *= Math.exp(-5 * dt);
                exposed *= Math.exp(-7 * dt);
                target.x = x;
                target.z = z;
                target.name = 'Sauron';
                target.r = 3.5;
                if (d < 4.1) phase('swing');
            } else if (action === 'swing') {
                if (timer < .66) {
                    yaw = turnTo(yaw, Math.atan2(player.x - x, player.z - z), Math.min(1, dt * 5));
                    aimX = x + 2.3 * Math.sin(yaw) - .49 * Math.cos(yaw);
                    aimZ = z + 2.3 * Math.cos(yaw) + .49 * Math.sin(yaw);
                }
                windup = ease(timer / .68) * (1 - ease((timer - 1.10) / .35));
                swing = ease((timer - 1.12) / .33);
                wave.show(aimX, aimZ, Math.min(1, timer / WINDUP), false);
                if (timer >= WINDUP) {
                    const safe = Math.hypot(player.x - aimX, player.z - aimZ) > REACH
                        || player.y - world.heightAt(player.x, player.z) > .42;
                    weak.alive = true;
                    target.name = 'Manopla do Anel';
                    target.r = 1.7;
                    phase('open');
                    event = { quake: .11, damage: !safe, objective: 'Ataque a mão do Anel enquanto Sauron se recupera.' };
                }
            } else if (action === 'open') {
                if (timer < .52) wave.show(aimX, aimZ, timer / .52, true);
                else wave.hide();
                swing *= Math.exp(-3 * dt);
                exposed = ease(timer / .26);
                if (!weak.alive && !weak.hp) {
                    const at = suit.hand();
                    suit.ring.visible = false;
                    pickup.x = at.x;
                    pickup.z = at.z;
                    cinders.uniforms.uOrigin.value.copy(at);
                    cinders.mesh.visible = true;
                    world.goalItem = { ...pickup, name: 'Um Anel', kind: 'boss' };
                    wave.hide();
                    phase('fallen');
                    event = { reward: 240, quake: .16, thunder: true, message: 'O Anel se soltou da mão de Sauron.' };
                } else if (timer >= OPEN) {
                    weak.alive = false;
                    weak.group.position.set(0, -100, 0);
                    phase('advance');
                    event = { objective: 'Enfrente Sauron. Saia do círculo quando a maça subir.' };
                }
            } else if (action === 'fallen') {
                collapse = ease(timer / FALL);
                if (timer - dt <= FALL && timer > FALL) {
                    ring.position.set(pickup.x, world.heightAt(pickup.x, pickup.z) + .63, pickup.z);
                    pickup.done = false;
                    ring.visible = true;
                    world.goalItem = pickup;
                    event = { objective: 'Tome o Anel.' };
                }
                if (timer > 1.65) {
                    cinders.mesh.visible = false;
                    phase('ended');
                }
            }
            place();
            return event;
        }
    };
}
