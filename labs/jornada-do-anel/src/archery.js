/** Arco, assistência de mira e flechas com trajetória balística. */
import * as THREE from 'three';
import { createDetailedHero } from './cast-detail.js?v=45';

const GRAVITY = 9.81;
const RANGE = 24;
const FORWARD = new THREE.Vector3(0, 0, 1);
const targetPoint = new THREE.Vector3();
const end = new THREE.Vector3();
const sample = new THREE.Vector3();
const shaft = new THREE.CylinderGeometry(0.004, 0.005, 0.72, 6).rotateX(Math.PI / 2).translate(0, 0, -0.4);
const head = new THREE.ConeGeometry(0.015, 0.073, 4).rotateX(Math.PI / 2).translate(0, 0, -0.037);
const vane = new THREE.BoxGeometry(0.004, 0.032, 0.12).translate(0, 0.013, -0.68);
const ash = new THREE.MeshStandardMaterial({ color: 0xa27643, roughness: 0.64 });
const steel = new THREE.MeshStandardMaterial({ color: 0xb2a796, metalness: 0.8, roughness: 0.34 });
const flight = new THREE.MeshStandardMaterial({ color: 0xe1debf, roughness: 0.93 });

export function makeLegolas(detail) {
    return createDetailedHero({
        preset: 'elf', detail, height: 1.85, build: -0.3, hair: 0xdcc691, hairStyle: 'long',
        skin: 0xe8cbb2, eyeColor: 0x6b8798, vest: 0x526145, topColor: 0x73846e, trimColor: 0xa4a98e,
        cape: 'short', capeColor: 0x445048, hood: 'none', gloves: 'leather', gloveColor: 0x554b3a,
        proportions: { earSize: 0.78, shoulders: 0.95 }
    });
}

function makeArrow() {
    const arrow = new THREE.Group();
    arrow.add(new THREE.Mesh(shaft, ash), new THREE.Mesh(head, steel));
    for (let i = 0; i < 3; i++) {
        const feather = new THREE.Mesh(vane, flight);
        feather.rotation.z = i * Math.PI * 2 / 3;
        arrow.add(feather);
    }
    return arrow;
}

export function makeBow(hero) {
    const bow = new THREE.Group();
    const points = [
        [0, -.65, -.19], [0, -.54, -.04], [0, -.33, .072], [0, 0, 0],
        [0, .33, .072], [0, .54, -.04], [0, .65, -.19]
    ].map(v => new THREE.Vector3(...v));
    const curve = new THREE.CatmullRomCurve3(points);
    const stave = new THREE.TubeGeometry(curve, 32, 0.015, 8, false);
    bow.add(new THREE.Mesh(stave, ash));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(.022, .023, .16, 8), steel);
    bow.add(grip);
    const string = new THREE.BufferGeometry();
    const knots = new THREE.BufferAttribute(new Float32Array(9), 3);
    knots.setXYZ(0, 0, -.65, -.19);
    knots.setXYZ(1, 0, 0, -.19);
    knots.setXYZ(2, 0, .65, -.19);
    string.setAttribute('position', knots);
    const cord = new THREE.Line(string, new THREE.LineBasicMaterial({ color: 0xcbc1a6 }));
    cord.frustumCulled = false;
    bow.add(cord);

    const quiver = new THREE.Group();
    const leather = new THREE.MeshStandardMaterial({ color: 0x483625, roughness: 0.88 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(.076, .059, .51, 10, 1, true), leather);
    quiver.add(tube);
    const shafts = new THREE.InstancedMesh(shaft, ash, 6);
    const heads = new THREE.InstancedMesh(head, steel, 6);
    const feathers = new THREE.InstancedMesh(vane, flight, 18);
    const rackPose = new THREE.Object3D();
    const featherPose = new THREE.Matrix4();
    rackPose.rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) {
        rackPose.position.set(.034 * Math.cos(i * 2.4), -.31 + (i % 3) * .024, .034 * Math.sin(i * 2.4));
        rackPose.updateMatrix();
        shafts.setMatrixAt(i, rackPose.matrix);
        heads.setMatrixAt(i, rackPose.matrix);
        for (let j = 0; j < 3; j++) {
            featherPose.makeRotationZ(j * Math.PI * 2 / 3).premultiply(rackPose.matrix);
            feathers.setMatrixAt(i * 3 + j, featherPose);
        }
    }
    quiver.add(shafts, heads, feathers);
    hero.attach('handL', bow);
    hero.attach('back', quiver, { position: [.13, -.11, .14], rotation: [.07, 0, -.43] });
    return {
        bow, knots,
        dispose() {
            bow.removeFromParent();
            quiver.removeFromParent();
            stave.dispose();
            grip.geometry.dispose();
            string.dispose();
            cord.material.dispose();
            tube.geometry.dispose();
            leather.dispose();
            shafts.dispose();
            heads.dispose();
            feathers.dispose();
        }
    };
}

/** Seleciona inimigos visíveis no cone da câmera. Perto do corpo, aceita
 * qualquer direção para manter o arco utilizável quando há um cerco. */
export function aimAtEnemy(world, player) {
    const x = player.x;
    const z = player.z;
    const y = player.y + player.hero.height * 0.74;
    const fx = -Math.sin(player.camYaw);
    const fz = -Math.cos(player.camYaw);
    let target = null;
    let score = Infinity;
    for (const foe of world.goblins) {
        if (!foe.alive) continue;
        const dx = foe.x - x;
        const dz = foe.z - z;
        const distance = Math.hypot(dx, dz);
        const facing = (dx * fx + dz * fz) / Math.max(.01, distance);
        if (distance > RANGE || (distance > 2.8 && facing < .71)) continue;
        const ty = world.heightAt(foe.x, foe.z) + foe.hero.height * .62;
        const candidate = distance * (1.5 - .5 * facing);
        if (candidate >= score) continue;
        let clear = true;
        for (let d = .45; d < distance - .15; d += .45) {
            const ratio = d / distance;
            if (world.solidAt(x + dx * ratio, y + (ty - y) * ratio, z + dz * ratio, .02)) {
                clear = false;
                break;
            }
        }
        if (clear) {
            target = foe;
            score = candidate;
        }
    }
    return target;
}

/**
 * O tempo de voo é distância / velocidade horizontal. No ponto de mira
 * y(t)=y(0)+vy*t−g*t²/2, assim vy=(alvo−origem)/t+g*t/2.
 * A flecha segue essa trajetória sem corrigir o rumo depois de disparada.
 * Subpassos de até 0,16 m evitam pular um tronco ou inimigo entre quadros.
 */
export class Arrows {
    constructor(world) {
        this.world = world;
        this.active = [];
        this.pool = [];
    }

    fire(player, target, heavy) {
        const arrow = this.pool.pop() || {
            mesh: makeArrow(), velocity: new THREE.Vector3(), origin: new THREE.Vector3()
        };
        const { mesh, velocity, origin } = arrow;
        this.world.group.add(mesh);
        player.hero.sockets.handL.getWorldPosition(mesh.position);
        mesh.position.y += .06;
        const fx = Math.sin(player.yaw);
        const fz = Math.cos(player.yaw);
        if (target?.alive) {
            targetPoint.set(target.x, this.world.heightAt(target.x, target.z) + target.hero.height * .64, target.z);
        } else {
            targetPoint.set(mesh.position.x + fx * RANGE, mesh.position.y, mesh.position.z + fz * RANGE);
        }
        velocity.subVectors(targetPoint, mesh.position);
        const travel = Math.max(.025, Math.hypot(velocity.x, velocity.z) / (heavy ? 44 : 34));
        velocity.multiplyScalar(1 / travel);
        velocity.y += GRAVITY * travel * .5;
        origin.set(player.x, player.y, player.z);
        mesh.quaternion.setFromUnitVectors(FORWARD, sample.copy(velocity).normalize());
        arrow.life = .9;
        arrow.damage = heavy ? 2 : 1;
        this.active.push(arrow);
    }

    update(dt, onHit) {
        const world = this.world;
        for (let i = this.active.length - 1; i >= 0; i--) {
            const arrow = this.active[i];
            const { mesh, velocity } = arrow;
            end.copy(mesh.position).addScaledVector(velocity, dt);
            end.y -= .5 * GRAVITY * dt * dt;
            velocity.y -= GRAVITY * dt;
            const steps = Math.max(1, Math.ceil(mesh.position.distanceTo(end) / .16));
            let stopped = false;
            for (let j = 1; j <= steps && !stopped; j++) {
                sample.copy(mesh.position).lerp(end, j / steps);
                if (world.solidAt(sample.x, sample.y, sample.z, .02)) {
                    stopped = true;
                    break;
                }
                for (const foe of world.goblins) {
                    if (!foe.alive || Math.hypot(foe.x - sample.x, foe.z - sample.z) > (foe.big ? .5 : .4)) continue;
                    const y = sample.y - world.heightAt(foe.x, foe.z);
                    if (y < .12 || y > foe.hero.height) continue;
                    onHit(foe, arrow.damage, arrow.origin);
                    stopped = true;
                    break;
                }
            }
            arrow.life -= dt;
            if (stopped || arrow.life <= 0) {
                mesh.removeFromParent();
                this.active.splice(i, 1);
                this.pool.push(arrow);
            } else {
                mesh.position.copy(end);
                mesh.quaternion.setFromUnitVectors(FORWARD, sample.copy(velocity).normalize());
            }
        }
    }
}

const wrist = new THREE.Vector3();
const elbow = new THREE.Vector3();
const axis = new THREE.Vector3();
const pole = new THREE.Vector3();
const childDirection = new THREE.Vector3();
const rotation = new THREE.Quaternion();
const basis = new THREE.Matrix4();
const up = new THREE.Vector3(0, 1, 0);

/** Restringe a mão aos comprimentos do úmero (a) e do antebraço (b).
 * Pela lei dos cossenos o cotovelo avança (a²−b²+d²)/(2d) até a
 * projeção no eixo do ombro à mão, depois dobra para o lado escolhido. */
function bendArm(hero, side, x, y, z) {
    const arm = hero.bones['arm' + side];
    const fore = hero.bones['fore' + side];
    const hand = hero.bones['hand' + side];
    hero.object.localToWorld(wrist.set(x, y, z));
    arm.parent.worldToLocal(wrist);
    axis.subVectors(wrist, arm.position);
    const a = fore.position.length();
    const b = hand.position.length();
    const distance = THREE.MathUtils.clamp(axis.length(), Math.abs(a - b) + .01, a + b - .005);
    axis.normalize();
    wrist.copy(arm.position).addScaledVector(axis, distance);
    pole.set(side === 'L' ? .08 : -.94, -.35, -.55);
    pole.addScaledVector(axis, -axis.dot(pole)).normalize();
    const along = (a * a - b * b + distance * distance) / (2 * distance);
    elbow.copy(axis).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    arm.quaternion.setFromUnitVectors(childDirection.copy(fore.position).normalize(), axis.copy(elbow).normalize());
    arm.updateMatrix();
    wrist.sub(arm.position).sub(elbow).applyQuaternion(rotation.copy(arm.quaternion).invert()).normalize();
    fore.quaternion.setFromUnitVectors(childDirection.copy(hand.position).normalize(), wrist);
    hand.rotation.set(0, 0, 0);
}

/** Empunhadura permanece na mão esquerda. A direita acompanha a corda
 * durante a puxada, e o arco volta à posição baixa na recuperação. */
export function poseBow(hero, gear, lift, draw, pitch) {
    const h = hero.height;
    if (lift > 0) {
        bendArm(hero, 'L', h * .12, h * (.52 + .2 * lift), h * (.14 + .19 * lift));
        bendArm(hero, 'R', h * (-.18 + .23 * lift - .08 * draw), h * (.54 + .23 * lift), h * (.09 + .19 * lift - .25 * draw));
    }
    const bow = gear.bow;
    axis.set(0, Math.sin(pitch), Math.cos(pitch));
    pole.crossVectors(up, axis).normalize();
    elbow.crossVectors(axis, pole).normalize();
    basis.makeBasis(pole, elbow, axis);
    rotation.setFromRotationMatrix(basis);
    hero.object.getWorldQuaternion(bow.quaternion);
    rotation.premultiply(bow.quaternion);
    bow.parent.getWorldQuaternion(bow.quaternion).invert().multiply(rotation);
    gear.knots.setXYZ(1, 0, 0, -.19 - .39 * draw);
    gear.knots.needsUpdate = true;
}
