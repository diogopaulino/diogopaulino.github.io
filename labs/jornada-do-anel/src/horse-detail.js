/** Montarias de Bruinen: malha Quaternius CC0 suavizada no Rastro Vermelho. */
import * as THREE from 'three';
import { createHorse } from '../../rastro-vermelho/src/actors.js?v=44';
import { createCreature } from '../../shared/gfx/creature.js';
import { damp, smoothstep } from '../../shared/gfx/core.js';
import { pbrMaterial } from '../../shared/gfx/assets.js';

const TAU = Math.PI * 2;
const { clamp, lerp } = THREE.MathUtils;
let rigLoading;

function loadRig(coat) {
    // O primeiro acesso suaviza a malha de origem uma vez. As demais
    // montarias clonam só o esqueleto, mantendo os buffers compartilhados.
    if (rigLoading) return rigLoading.then(ready => ready && createHorse(coat));
    const first = createHorse(coat);
    rigLoading = first.then(() => true, () => { rigLoading = null; return false; });
    return first;
}

function fur(horse, white, seed) {
    const variation = (seed % 3) * .025;
    const coat = new THREE.Color(white ? 0xd9d4c9 : 0x191416).multiplyScalar(1 - variation);
    const points = new THREE.Color(white ? 0x66636a : 0x0d0d0f);
    const mane = new THREE.Color(white ? 0x9a8e7d : 0x160f14);
    const materials = new Set(horse.meshes.map(mesh => mesh.material));
    for (const material of materials) {
        if (material.name.startsWith('Main')) {
            material.color.copy(coat).multiplyScalar(material.name === 'Main_Dark' ? .72 : material.name === 'Main_Light' ? 1.19 : 1);
            material.sheenColor.copy(coat).lerp(new THREE.Color(0xf0e0d2), white ? .28 : .13);
            const shaderSetup = material.onBeforeCompile;
            material.onBeforeCompile = shader => {
                shaderSetup(shader);
                shader.uniforms.uPoints.value.copy(points);
                shader.uniforms.uSock.value = white ? .58 : .24;
            };
        } else if (material.name === 'Hair') {
            material.color.copy(mane);
            material.sheenColor.copy(mane).multiplyScalar(1.2);
            material.roughness = .59;
        } else if (material.name === 'Muzzle') material.color.copy(points);
    }
    return materials;
}

/** Faixas de lã e couro se ajustam à seção do dorso medida na malha. */
function drape(width, depth, half, angle, offset) {
    const geometry = new THREE.PlaneGeometry(1, 1, 18, 10);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
        const theta = (uv.getX(i) * 2 - 1) * angle;
        const z = (uv.getY(i) * 2 - 1) * half;
        const folds = (.012 * Math.cos(z * 22) + .008 * Math.sin(z * 37)) * Math.sin(theta) ** 2;
        const rim = offset ? .061 * Math.pow(Math.abs(z) / half, 5) : .002;
        position.setXYZ(i, Math.sin(theta) * width, -(1 - Math.cos(theta)) * depth + folds + rim + offset, z);
    }
    geometry.computeVertexNormals();
    return geometry;
}

function tack(horse, white) {
    const { backY, bellyY, halfW, seatZ, muzzle } = horse.info;
    const wool = pbrMaterial('fabric_pattern_07', {
        color: white ? 0x32483e : 0x26272a, roughness: .98, side: THREE.DoubleSide,
        repeat: [3.7, 4.6], normalScale: .5
    });
    const leather = pbrMaterial('brown_leather', {
        color: white ? 0x6e4630 : 0x35242a, roughness: .75, normalScale: .66, side: THREE.DoubleSide
    });
    const buckle = new THREE.MeshStandardMaterial({ color: 0x727477, metalness: .81, roughness: .47 });
    const width = halfW + .019, depth = (backY - bellyY) * .61;
    const assembly = new THREE.Group();
    const bridle = new THREE.Group();
    const seat = new THREE.Group();
    const mesh = (group, geo, material, shadow = true) => {
        const part = new THREE.Mesh(geo, material);
        part.castShadow = shadow;
        part.receiveShadow = true;
        group.add(part);
        return part;
    };
    mesh(assembly, drape(width, depth, .49, 1.32, 0), wool);
    mesh(assembly, drape(width + .009, depth, .327, .86, .038), leather);
    const harness = mesh(assembly, drape(width + .012, depth * 1.10, .044, Math.PI * .92, 0), leather);
    harness.position.z = .14;
    for (const side of white ? [-1, 1] : []) {
        const strap = mesh(assembly, new THREE.BoxGeometry(.025,.62,.046), leather);
        strap.position.set(side * (width + .024), -.445, .17);
        strap.rotation.z = side * .10;
        const stirrup = mesh(assembly, new THREE.TorusGeometry(.064,.009,6,17), buckle, false);
        stirrup.position.set(side * (width + .064), -.758, .16);
        stirrup.rotation.y = Math.PI * .43;
    }
    const center = muzzle.getCenter(new THREE.Vector3());
    const size = muzzle.getSize(new THREE.Vector3());
    const noseband = mesh(bridle, new THREE.TorusGeometry(1, .075, 6, 26), leather, false);
    noseband.position.set(center.x, center.y + .019, muzzle.min.z - .085);
    noseband.rotation.x = .42;
    noseband.scale.set(size.x * .59,size.y * .63,size.x * .55);
    const bits = [];
    for (const side of [-1, 1]) {
        const bit = mesh(bridle, new THREE.TorusGeometry(.046,.009,6,14), buckle, false);
        bit.rotation.y = Math.PI / 2;
        bit.position.set(side * size.x * .52, center.y - .043, muzzle.min.z - .085);
        bits.push(bit);
    }
    assembly.position.set(0, backY + .002, seatZ);
    seat.position.set(0, backY + .060, seatZ - .028);
    horse.root.add(assembly, bridle, seat);
    horse.root.updateMatrixWorld(true);
    (horse.bones.Torso || horse.bones.Body).attach(assembly);
    (horse.bones.Torso || horse.bones.Body).attach(seat);
    (horse.bones.Head || horse.bones.Neck3).attach(bridle);

    function releaseTack() {
        for (const group of [assembly,bridle]) group.traverse(part => { if (part.isMesh) part.geometry.dispose(); });
        for (const m of [wool,leather,buckle]) m.dispose();
    }
    if (!white) return { seat, update() {}, dispose: releaseTack };

    // Rédeas curvas entre o freio animado e o centro das mãos, no espaço da montaria.
    const geometry = new THREE.BufferGeometry();
    const positions = new THREE.BufferAttribute(new Float32Array(2 * 11 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const links = [];
    for (let side = 0; side < 2; side++) for (let j = 0; j < 10; j++) links.push(11 * side + j, 11 * side + j + 1);
    geometry.setAttribute('position', positions);
    geometry.setIndex(links);
    const material = new THREE.LineBasicMaterial({ color: white ? 0x231716 : 0x161418 });
    const reins = new THREE.LineSegments(geometry, material);
    reins.frustumCulled = false;
    horse.root.add(reins);
    const bitPoint = new THREE.Vector3();
    const handPoint = new THREE.Vector3();
    const inverse = new THREE.Matrix4();
    return {
        seat,
        update(phase) {
            horse.root.updateWorldMatrix(true, false);
            inverse.copy(horse.root.matrixWorld).invert();
            for (const [i, bit] of bits.entries()) {
                bit.getWorldPosition(bitPoint).applyMatrix4(inverse);
                seat.localToWorld(handPoint.set(i ? .16 : -.16,.245,.285)).applyMatrix4(inverse);
                for (let node = 0; node <= 10; node++) {
                    const k = node / 10;
                    const sag = Math.sin(k * Math.PI) * (.055 + .012 * Math.sin(phase));
                    positions.setXYZ(i * 11 + node, lerp(bitPoint.x, handPoint.x,k),
                        lerp(bitPoint.y, handPoint.y,k) - sag, lerp(bitPoint.z, handPoint.z,k));
                }
            }
            positions.needsUpdate = true;
        },
        dispose() {
            releaseTack();
            material.dispose();
            geometry.dispose();
        }
    };
}

/** A sela externa mantém os dois cavaleiros na escala do mundo, sem herdar a do glTF. */
export function fordHorse(world, { white = false, scale = 1.1, seed = 1 } = {}) {
    const object = new THREE.Group();
    const back = new THREE.Group();
    back.name = 'socket:back';
    const state = { phase: (seed % 9) * .4 };
    const fallback = createCreature('horse', { coat: white ? 'grey' : 'black', saddle: true, detail: white ? 1 : 0, seed, scale });
    object.add(fallback.object, back);

    const inverseQ = new THREE.Quaternion();
    let rig, gear, palette, closed = false, fallbackReleased = false;
    let idleWeight = 1, gallopWeight = 0, jumpWeight = 0;
    function poseAnchor(anchor) {
        anchor.getWorldPosition(back.position);
        object.worldToLocal(back.position);
        anchor.getWorldQuaternion(back.quaternion);
        back.quaternion.premultiply(object.getWorldQuaternion(inverseQ).invert());
    }
    function releaseFallback() {
        if (fallbackReleased) return;
        fallbackReleased = true;
        fallback.object.removeFromParent();
        fallback.dispose();
    }
    function releaseRig(horse, materials) {
        horse.mixer.stopAllAction();
        horse.mixer.uncacheRoot(horse.model);
        const skeletons = new Set(horse.meshes.map(mesh => mesh.skeleton));
        for (const skeleton of skeletons) skeleton.dispose();
        for (const material of materials) material.dispose();
    }
    poseAnchor(fallback.sockets.back);
    world.pending.push(loadRig(white ? 'grey' : 'bay').then(horse => {
        if (!horse) return;
        const materials = fur(horse, white, seed);
        if (closed || world.disposed) { releaseRig(horse, materials); return; }
        const { Idle, Walk, Gallop, Gallop_Jump } = horse.actions;
        for (const action of [Idle,Walk,Gallop,Gallop_Jump]) {
            action.play();
            action.setEffectiveWeight(action === Idle ? 1 : 0);
        }
        Idle.time = (seed % 8) * .13;
        Gallop.time = (seed % 7) * .072;
        Gallop_Jump.setEffectiveTimeScale(0);
        gear = tack(horse, white);
        poseAnchor(fallback.sockets.back);
        // Ajuste pelo assento de referência, mantendo as alturas usadas em jogo.
        horse.root.scale.setScalar(back.position.y / Math.max(1, horse.info.backY + .060));
        horse.root.name = white ? 'Asfaloth' : 'Montaria do Nazgûl';
        for (const mesh of horse.meshes) mesh.castShadow = white || !world.low;
        object.add(horse.root);
        rig = horse;
        palette = materials;
        releaseFallback();
        poseAnchor(gear.seat);
    }));
    return {
        object, sockets: { back }, state,
        update(dt, motion) {
            if (!rig) {
                fallback.update(dt, motion);
                state.phase = fallback.state.phase;
                poseAnchor(fallback.sockets.back);
                return;
            }
            const { Idle, Walk, Gallop, Gallop_Jump } = rig.actions;
            const speed = Math.max(0, motion.speed || 0);
            const groundStride = rig.root.scale.y;
            idleWeight = damp(idleWeight, 1 - smoothstep(.05,.6,speed), 10, dt);
            gallopWeight = damp(gallopWeight, smoothstep(3.6,6.6,speed), 8, dt);
            jumpWeight = damp(jumpWeight, motion.air ? 1 : 0, motion.air ? 24 : 10, dt);
            // Cadência = velocidade / distância real coberta por uma passada.
            const walkRate = clamp(speed / (1.9 * groundStride), .14, 2.1);
            const gallopRate = clamp(speed / (6.6 * groundStride), .72, 2.55);
            const ground = 1 - jumpWeight;
            const moving = 1 - idleWeight;
            Idle.setEffectiveWeight(ground * idleWeight);
            Walk.setEffectiveWeight(ground * moving * (1 - gallopWeight));
            Gallop.setEffectiveWeight(ground * moving * gallopWeight);
            Walk.setEffectiveTimeScale(walkRate * Walk.getClip().duration);
            Gallop.setEffectiveTimeScale(gallopRate * Gallop.getClip().duration);
            Gallop_Jump.setEffectiveWeight(jumpWeight);
            if (motion.air) Gallop_Jump.time = .38 + .8 * clamp(motion.airProgress || 0, 0, 1);
            rig.mixer.update(dt);
            state.phase += dt * TAU * lerp(walkRate,gallopRate,gallopWeight) * moving * ground;
            poseAnchor(gear.seat);
            gear.update(state.phase);
        },
        dispose() {
            closed = true;
            releaseFallback();
            if (!rig) return;
            gear.dispose();
            releaseRig(rig, palette);
        }
    };
}
