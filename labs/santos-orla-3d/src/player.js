/**
 * Visitante: personagem com esqueleto (kit gfx/human) caminhando, correndo ou pedalando
 * uma bicicleta compartilhada pela orla. Unidades SI (m, s); fórmulas em config.js (WALK, BIKE).
 *
 * A pé — velocidade alvo v* = direção · |stick| · v_max (trote; Shift dispara, C caminha),
 *   aproximada com aceleração limitada:
 *   v ← v + clamp(|v* − v|, a·dt) · (v* − v)/|v* − v|
 *   a = WALK.accel / runAccel ao ganhar velocidade, WALK.decel ao perder (para em ~0,25 s).
 *   Cadência pela distância (fase += dist · 2π / ciclo) → o pé não "patina".
 *   Na água o passo perde até 55 % conforme a profundidade (0 → 0,9 m).
 *
 * De bike — força longitudinal (potência constante − rolamento − arrasto) e direção
 *   cinemática ω = v·tan δ / L; inclinação φ = atan(v·ω/g). Areia fofa: c_rr 0,25.
 *   Não entra no mar (> 0,25 m de água). Parada: dá para empurrar para trás.
 *
 * Colisão (círculo de raio r no plano XZ), legível e sem prender:
 *   - fachadas (z ≥ −30 + r), limites leste/oeste, profundidade máxima no mar;
 *   - tudo que tem corpo no cenário e os canteiros: mapa de ocupação (space.js);
 *   - carros (retângulos) e pessoas (círculos), que se mexem;
 *   - canais abertos (jardim e areia): atravessa-se pela calçada, passarela ou passeio;
 *   - mureta da praia: só passa pelos acessos (rampas), canais e plataformas;
 *   - desliza: tenta o rumo pedido e desvios de ±25°, ±50° e ±75° (passo · cos); se já estiver dentro de algo (teleporte), o passo é liberado
 *     para ele sair — nunca trava. A velocidade vira o deslocamento real (bater zera).
 *
 * Sentar: `sit(lugar)` leva o corpo até o assento em 0,6 s misturando a pose em pé com a
 *   sentada; qualquer comando de andar levanta para o lado livre mais próximo.
 * Mar: de roupa, só até molhar a canela (0,3 m). `wear` troca o avatar pelo de banho.
 *
 * Coordenadas: (x, z) é a posição real no mundo, em metros; a velocidade também é real.
 * `cz` é o mesmo ponto no corte canônico (config.unwarpZ): é nele que valem as regras de
 * faixa (mureta, jardim, canal, ciclovia), iguais em toda a orla. Os obstáculos chegam em
 * coordenadas reais.
 */
import * as THREE from 'three';
import { person, stride, ride, pose } from './people.js';
import { clipOf, locomotion, motionReady, play, strideLength } from './motion.js';
import { loadAvatar, createAvatarHuman } from './avatars.js';
import { P, propMaterial } from './props.js';
import { poseHuman } from '../../shared/gfx/human.js';
import { clamp, damp, smoothstep, lerp } from '../../shared/gfx/core.js';
import {
    WALK_WEST, WALK_EAST, CANALS, WALK, BIKE, ZONES, FOOTBRIDGE_Z, beachBridgeAt, PLATFORMS, platformAt, groundY, seaDepth, shoreline, canalEnd,
    warpZ, unwarpZ, hasSand
} from './config.js';
import { isOpening } from './terrain.js';
import { bikeGeometry, wheelGeometry } from './life.js';

const G = 9.81;

/** Há passagem na mureta em x? (acesso/rampa, plataforma ou canal) — sem closures. */
function wallGap(x) {
    if (isOpening(x)) return true;
    for (let i = 0; i < PLATFORMS.length; i++) if (x > PLATFORMS[i].x0 + 0.6 && x < PLATFORMS[i].x1 - 0.6) return true;
    for (let i = 0; i < CANALS.length; i++) if (Math.abs(x - CANALS[i].x) < CANALS[i].width / 2 + 1) return true;
    return false;
}
const TAU = Math.PI * 2;
const SLIDE = [0.44, -0.44, 0.87, -0.87, 1.31, -1.31];

const HERO_HEIGHT = 1.78;

/** Avatar do visitante em roupa de banho, para entrar no mar. */
export const loadBather = () => loadAvatar(new URL('../assets/gente/h5.bin', import.meta.url).href, { normalMap: false });

/** Busca o avatar do visitante (malha + cor + relevo, ~400 KB); `null` se não chegar. */
export function loadHero() {
    return loadAvatar(new URL('../assets/gente/visitante.bin', import.meta.url).href).catch((error) => {
        console.warn('Visitante: avatar indisponível, usando o boneco do kit.', error);
        return null;
    });
}

export class Player {
    constructor(scene, spawn = { x: 0, z: warpZ(0, WALK.spawnZ) }, avatar = null) {
        this.x = spawn.x;
        this.z = spawn.z;                  // real
        this.cz = unwarpZ(this.x, this.z); // canônico
        this.yaw = Math.PI * 0.5; // olhando para leste (Ponta da Praia)
        this.speed = 0;           // m/s medido (deslocamento real / dt)
        this.vx = 0;
        this.vz = 0;
        this.phase = 0;
        this.idleT = 0;
        this.riding = false;
        this.bv = 0;              // velocidade da bike ao longo do yaw (m/s, + = frente)
        this.steer = 0;
        this.lean = 0;
        this.pedal = 0;
        this.spawn = spawn;
        this.blockers = [];       // carros
        this.people = [];         // quem está por perto { x, z, r }
        this.space = null;        // mapa de ocupação do cenário
        this.seat = null;
        this.seated = 0;          // 0 em pé … 1 sentado
        this.bather = false;
        this.wantsSwim = false;
        this.travelled = 0;       // m percorridos (onboarding)
        this.pace = 0;            // velocidade do corpo (m/s ÷ escala), suavizada
        this.bank = this.gaze = 0;

        this.root = new THREE.Group();
        this.root.name = 'player';
        this.tilt = new THREE.Group();
        this.root.add(this.tilt);
        // O visitante é o avatar `visitante` (malha e textura reais, 1,78 m); o boneco do kit
        // só entra se o arquivo não chegar.
        this.human = avatar ? createAvatarHuman(avatar, { height: HERO_HEIGHT }) : person({
            detail: 2, skin: 0xc68e62, hair: 0x2a1c12, top: 'tee', topColor: 0x225368,
            bottom: 'shorts', bottomColor: 0x394453, shoes: 'sneaker', shoeColor: 0xd7d5ca,
            hat: 'cap', hatColor: 0x273341
        }, true);
        this.mesh = this.human.object;
        this.mesh.frustumCulled = false;
        this.tilt.add(this.mesh);
        const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5 });
        this.bike = new THREE.Mesh(bikeGeometry(true, BIKE.color), metal);
        this.bike.castShadow = true;
        this.bike.visible = false;
        this.tilt.add(this.bike);
        this.wheels = new THREE.InstancedMesh(wheelGeometry(true), propMaterial(), 2);
        this.wheels.castShadow = true;
        this.wheels.frustumCulled = false;
        this.wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.bike.add(this.wheels);
        this.wheelPose = new THREE.Matrix4();
        this.wheelRotation = new THREE.Euler(0, 0, 0, 'YXZ');
        this.wheelAngle = this.wheelSteer = 0;
        const crank = [];
        for (const side of [-1, 1]) {
            crank.push(P.box(0.015, 0.17, 0.02, side * 0.072, side * 0.08, 0, 0x666970),
                P.cyl(0.019, 0.019, 0.098, side * 0.118, side * 0.16, 0, 0x1a2024, 8, 0, Math.PI / 2));
        }
        this.crank = new THREE.Mesh(P.merge(crank), propMaterial());
        this.crank.position.set(0, 0.34, -0.06);
        this.tilt.add(this.crank);
        scene?.add(this.root);
        this.sync(0);
    }

    reset(x = this.spawn.x, z = this.spawn.z, yaw = Math.PI * 0.5) {
        this.seat = null;
        this.seated = 0;
        this.x = x;
        this.z = z;
        this.cz = unwarpZ(x, z);
        this.yaw = yaw;
        this.speed = 0;
        this.vx = this.vz = 0;
        this.mesh.rotation.y = 0;
        this.bv = 0;
        this.steer = this.wheelSteer = 0;
        this.lean = 0;
        this.sync(0);
    }

    get y() {
        return groundY(this.x, this.cz);
    }

    /** Onde dá para pegar a bike: calçadão/jardim/passeio ou plataformas (não na areia). */
    canRide() {
        return this.cz <= ZONES.wall || !!platformAt(this.x, this.cz);
    }

    /** Senta em { x, y, z, ry, lift, mode, name } (coordenadas reais). */
    sit(seat) {
        if (this.riding || this.seat) return;
        this.seat = seat;
        this.from = { x: this.x, z: this.z };
        this.idleT = 0;
        this.vx = this.vz = this.speed = 0;
    }

    /** Levanta para a frente do assento ou, se não couber, para o lado livre mais próximo. */
    stand() {
        const s = this.seat;
        if (!s) return;
        this.seat = null;
        let spot = [this.from.x, this.from.z];
        search: for (const d of [0.7, 0.95, 1.25]) {
            for (const a of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI]) {
                const x = s.x + Math.sin(s.ry + a) * d;
                const z = s.z + Math.cos(s.ry + a) * d;
                if (!this.space?.solid(x, z, WALK.radius)) {
                    spot = [x, z];
                    break search;
                }
            }
        }
        [this.x, this.z] = spot;
        this.cz = unwarpZ(this.x, this.z);
        this.rise = { x: s.x, y: s.y + s.lift - 0.52 * this.mesh.scale.y, z: s.z };
    }

    /** Troca o corpo do visitante (roupa de rua ou de banho). */
    wear(avatar, bather) {
        const next = createAvatarHuman(avatar, { height: HERO_HEIGHT });
        next.object.rotation.copy(this.mesh.rotation);
        next.object.visible = this.mesh.visible;
        next.object.frustumCulled = false;
        this.tilt.remove(this.mesh);
        this.human = next;
        this.mesh = next.object;
        this.tilt.add(this.mesh);
        this.bather = bather;
        this.wantsSwim = false;
    }

    /** Monta/desmonta. Retorna texto curto para o HUD. */
    toggleBike() {
        if (this.riding) {
            this.riding = false;
            this.speed = 0;
            this.lean = 0;
            this.bv = this.steer = this.wheelSteer = 0;
            this.vx = this.vz = 0;
            this.sync(0);
            return 'Bike devolvida — seguindo a pé';
        }
        if (!this.canRide()) return 'Na areia não dá para pedalar — volte ao calçadão';
        this.stand();
        this.seated = 0;
        this.riding = true;
        this.bv = Math.min(this.speed, 2);
        this.sync(0);
        return 'Bike compartilhada · W pedala, S freia';
    }

    /** Rótulo do andar atual (HUD). */
    get gait() {
        if (this.seat) return 'Sentado';
        if (this.riding) return this.speed < 0.2 ? 'Bike parada' : 'Pedalando';
        if (this.speed < 0.15) return 'Parado';
        const depth = platformAt(this.x, this.cz) ? 0 : seaDepth(this.cz, this.x);
        if (depth > 0.2) return 'Na água';
        return this.speed > 5 ? 'Disparando' : this.speed > 2.2 ? 'Correndo' : 'Caminhando';
    }

    sync(dt) {
        const depth = platformAt(this.x, this.cz) ? 0 : Math.max(0, seaDepth(this.cz, this.x));
        this.root.position.set(this.x, groundY(this.x, this.cz) - Math.min(depth, 0.05), this.z);
        this.root.rotation.y = this.yaw;
        this.tilt.rotation.z = -this.lean;
        this.bike.visible = this.crank.visible = this.riding;
        if (this.riding) {
            this.mesh.rotation.set(0, 0, 0);
            this.crank.rotation.x = this.pedal;
            const m = this.wheelPose;
            // Giro no eixo local e depois direção, em volta do próprio cubo.
            m.makeRotationX(this.wheelAngle);
            this.wheels.setMatrixAt(0, m.setPosition(0, 0.36, -0.53));
            m.makeRotationFromEuler(this.wheelRotation.set(this.wheelAngle, this.wheelSteer, 0));
            this.wheels.setMatrixAt(1, m.setPosition(0, 0.36, 0.53));
            this.wheels.instanceMatrix.needsUpdate = true;
            ride(this.human, this.pedal);
            return;
        }
        this.human.bones.hips.position.z = 0;
        this.seated = clamp(this.seated + (this.seat ? dt : -dt) / 0.6, 0, 1);
        const s = this.seat;
        if (s || this.seated > 0) {
            // a meio caminho entre o pé no chão e o assento
            const k = smoothstep(0, 1, this.seated);
            const a = s ? this.from : this;
            const b = s ? { x: s.x, y: s.y + s.lift - 0.52 * this.mesh.scale.y, z: s.z } : this.rise;
            this.root.position.set(lerp(a.x, b.x, k), lerp(groundY(a.x, unwarpZ(a.x, a.z)), b.y, k), lerp(a.z, b.z, k));
            if (s) {
                this.x = this.root.position.x;
                this.z = this.root.position.z;
                this.cz = unwarpZ(this.x, this.z);
                this.yaw += Math.atan2(Math.sin(s.ry - this.yaw), Math.cos(s.ry - this.yaw)) * (1 - Math.exp(-7 * dt));
                this.root.rotation.y = this.yaw;
            }
            this.mesh.rotation.y = damp(this.mesh.rotation.y, 0, 8, dt);
            this.mesh.rotation.z = 0;
            this.idleT += dt;
            const mode = s?.mode ?? 'sit';
            const rest = clipOf('m', 'idle1');
            const sit = clipOf('m', mode === 'drink' ? 'table1' : 'sit1');
            if (rest && sit && mode !== 'lounge') {
                play(this.human, rest, this.idleT / rest.dur);
                play(this.human, sit, this.idleT / sit.dur, k);
            } else pose(this.human, k > 0.5 ? mode : 'idle', this.idleT);
            return;
        }
        // A malha segue o deslocamento real. A câmera mantém a direção do olhar.
        const angle = this.speed > 0.15 ? Math.atan2(this.vx, this.vz) - this.yaw : 0;
        const delta = angle - this.mesh.rotation.y;
        this.mesh.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-13 * dt));
        if (motionReady()) {
            this.idleT += dt;
            // o corpo leva ~0,12 s para trocar de andadura; no salto da curva, inclina para dentro
            this.pace = damp(this.pace, this.speed / this.mesh.scale.y, 9, dt);
            const takes = ['idle1', 'idle3', 'idle2', 'idle5'];
            const turnAt = Math.floor(this.idleT / 11) % takes.length;
            const clip = clipOf('m', takes[turnAt]);
            locomotion(this.human, 'm', this.phase / TAU, this.pace, { clip, u: (this.idleT % 11) / clip.dur });
            const spin = dt > 0 ? Math.atan2(Math.sin(delta), Math.cos(delta)) : 0;
            this.bank = damp(this.bank, clamp(spin * this.pace * 0.09, -0.16, 0.16), 6, dt);
            this.mesh.rotation.z = -this.bank;
            // o rosto procura para onde a câmera olha
            const look = clamp(-this.mesh.rotation.y, -0.7, 0.7);
            this.gaze = damp(this.gaze, look, 5, dt);
            this.human.bones.neck.rotation.y += this.gaze * 0.4;
            this.human.bones.head.rotation.y += this.gaze * 0.5;
        } else if (this.speed > 0.15) {
            stride(this.human, this.phase, this.speed);
        } else {
            this.idleT += dt;
            poseHuman(this.human, 'idle', this.idleT);
        }
    }

    /** (nx, nz) no corte canônico; os obstáculos são testados na posição real correspondente. */
    blocked(nx, nz, r) {
        const rz = warpZ(nx, nz);
        if (this.space?.solid(nx, rz, r)) return true;
        for (let i = 0; i < this.people.length; i++) {
            const p = this.people[i];
            if ((nx - p.x) ** 2 + (rz - p.z) ** 2 < (p.r + r) ** 2) return true;
        }
        for (let i = 0; i < this.blockers.length; i++) {
            const b = this.blockers[i];
            if (b.r ? (nx - b.x) ** 2 + (rz - b.z) ** 2 < (b.r + r) ** 2
                : nx > b.x0 - r && nx < b.x1 + r && rz > b.z0 - r && rz < b.z1 + r) return true;
        }
        // plataformas: só se entra/sai pelo passeio; laterais e ponta têm guarda-corpo
        const here = platformAt(this.x, this.cz);
        if (nz > ZONES.wall) {
            let there = null;
            for (let i = 0; i < PLATFORMS.length; i++) {
                const p = PLATFORMS[i];
                if (nx > p.x0 && nx < p.x1 && nz < p.z1 + 0.5) { there = p; break; }
            }
            if (here) {
                if (nx < here.x0 + 0.6 || nx > here.x1 - 0.6 || nz > here.z1 - 0.6) return true;
            } else if (there && this.cz > ZONES.wall) return true;
        }
        // Onde não há areia (cais da Ponta da Praia) a mureta é contínua: só os píeres avançam.
        if (nz > ZONES.wall && !here && !platformAt(nx, nz) && !hasSand(nx)) return true;
        // de roupa, só até a canela
        if (!this.bather && !here && !platformAt(nx, nz) && seaDepth(nz, nx) > 0.3) {
            this.wantsSwim = true;
            return true;
        }
        // bike não entra no mar
        if (this.riding && !here && !platformAt(nx, nz) && seaDepth(nz, nx) > 0.25) return true;
        // canais
        for (let i = 0; i < CANALS.length; i++) {
            const c = CANALS[i];
            const half = c.width / 2 + r + 0.4;
            if (Math.abs(nx - c.x) < half) {
                const inGarden = nz > ZONES.garden[0] + 0.3 && nz < ZONES.promenade[0] - 0.3
                    && !(nz > FOOTBRIDGE_Z[0] + 0.3 && nz < FOOTBRIDGE_Z[1] - 0.3);
                const inSand = nz > ZONES.wall + 0.1 && nz < canalEnd(c) + r && !beachBridgeAt(nx, nz);
                if (inGarden || inSand) return true;
            }
        }
        return false;
    }

    /** Move de (x, z) até (nx, rz), em metros reais, respeitando limites, mureta e obstáculos; aplica o resultado. */
    _move(nx, rz, r) {
        nx = clamp(nx, WALK_WEST, WALK_EAST);
        let nz = unwarpZ(nx, rz);
        const z0 = this.z;
        if (this.onCourse) {
            nx = Math.max(CANALS[0].x, nx);
            nz = clamp(nz, ZONES.bike[0] + 0.53, ZONES.bike[1] - 0.53);
        }
        const onDeck = platformAt(this.x, this.cz);
        nz = clamp(nz, ZONES.buildFront + r + 0.3, onDeck ? onDeck.z1 : ZONES.walkMax + shoreline(nx) - ZONES.waterline);

        // mureta: só nos acessos
        const crossing = (this.cz - ZONES.wall) * (nz - ZONES.wall) < 0 || Math.abs(nz - ZONES.wall) < 0.45;
        if (crossing && !wallGap(nx)) {
            nz = this.cz < ZONES.wall ? Math.min(nz, ZONES.wall - 0.45) : Math.max(nz, ZONES.wall + 0.45);
        }
        // obstáculos: desliza pelo desvio que mais avança; se já estiver dentro, deixa sair
        if (this.blocked(nx, nz, r) && !this.blocked(this.x, this.cz, r)) {
            const dx = nx - this.x;
            const dz = nz - this.cz;
            nx = this.x;
            nz = this.cz;
            for (const a of SLIDE) {
                const c = Math.cos(a) * Math.cos(a);
                const s = Math.sin(a) * Math.cos(a);
                const tx = this.x + dx * c - dz * s;
                const tz = this.cz + dx * s + dz * c;
                if (this.blocked(tx, tz, r) || (tz - ZONES.wall) * (this.cz - ZONES.wall) < 0) continue;
                nx = tx;
                nz = tz;
                break;
            }
        }
        const z = warpZ(nx, nz);
        const dist = Math.hypot(nx - this.x, z - z0);
        this.x = nx;
        this.cz = nz;
        this.z = z;
        this.travelled += dist;
        return dist;
    }

    update(dt, input, locked = false) {
        if (dt <= 0) {
            this.sync(0);
            return;
        }
        if (locked) {
            // câmera em mapa/drone/intro: o visitante para com a desaceleração normal
            const v = Math.hypot(this.vx, this.vz);
            const k = v > 0 ? Math.max(0, v - WALK.decel * dt) / v : 0;
            this.vx *= k;
            this.vz *= k;
            this.bv = Math.sign(this.bv) * Math.max(0, Math.abs(this.bv) - BIKE.brake * dt);
            this.speed = this.riding ? Math.abs(this.bv) : v * k;
            this.lean = damp(this.lean, 0, 6, dt);
            this.sync(dt);
            return;
        }
        if (this.seat) {
            if (this.seated < 1 || Math.hypot(input.forward, input.strafe) < 0.4) {
                this.speed = 0;
                this.sync(dt);
                return;
            }
            this.stand();
        }
        if (this.riding) this._updateBike(dt, input);
        else this._updateWalk(dt, input);
        this.sync(dt);
    }

    _updateWalk(dt, input) {
        this.yaw += input.turn * WALK.turnSpeed * dt;
        this.lean = damp(this.lean, 0, 8, dt);

        const depth = platformAt(this.x, this.cz) ? 0 : Math.max(0, seaDepth(this.cz, this.x));
        const wade = 1 - clamp(depth / 0.9, 0, 1) * 0.55;
        const vmax = (input.run ? WALK.runSpeed : input.walk ? WALK.strollSpeed : WALK.speed) * wade;
        const len = Math.hypot(input.forward, input.strafe);
        const mag = Math.min(1, len);
        const k = len > 1e-3 ? mag / len : 0;
        const fx = Math.sin(this.yaw);
        const fz = Math.cos(this.yaw);
        const tvx = (fx * input.forward - fz * input.strafe) * k * vmax;
        const tvz = (fz * input.forward + fx * input.strafe) * k * vmax;

        // aceleração limitada (m/s²): arranca mais devagar do que para
        const dvx = tvx - this.vx;
        const dvz = tvz - this.vz;
        const dv = Math.hypot(dvx, dvz);
        if (dv > 1e-4) {
            const speeding = Math.hypot(tvx, tvz) > Math.hypot(this.vx, this.vz);
            const a = speeding ? (input.run ? WALK.runAccel : WALK.accel) : WALK.decel;
            const step = Math.min(dv, a * dt) / dv;
            this.vx += dvx * step;
            this.vz += dvz * step;
        }

        const x0 = this.x;
        const z0 = this.z;
        const dist = this._move(this.x + this.vx * dt, this.z + this.vz * dt, WALK.radius);
        // a velocidade passa a ser o deslocamento real: bater numa parede zera a componente
        this.vx = (this.x - x0) / dt;
        this.vz = (this.z - z0) / dt;
        this.speed = dist / dt;
        const cycle = motionReady() ? strideLength('m', this.speed / this.mesh.scale.y) * this.mesh.scale.y : this.speed < WALK.speed
            ? lerp(WALK.cycleWalk, WALK.cycleRun, smoothstep(WALK.strollSpeed, WALK.speed, this.speed))
            : lerp(WALK.cycleRun, WALK.cycleSprint, smoothstep(WALK.speed, WALK.runSpeed, this.speed));
        this.phase = (this.phase + (dist * TAU) / cycle) % (TAU * 1000);
    }

    _updateBike(dt, input) {
        const B = BIKE;
        const steerIn = clamp(input.turn - input.strafe, -1, 1);
        this.steer = damp(this.steer, steerIn, 7, dt);
        const throttle = Math.max(0, input.forward);
        const braking = input.forward < -0.1;
        const sand = this.cz > ZONES.wall && !platformAt(this.x, this.cz);
        let v = this.bv;

        // forças longitudinais (N) → aceleração
        let F = 0;
        // Retomar o pedal enquanto empurra de ré primeiro freia até zero.
        if (throttle > 0 && v < 0) v = Math.min(0, v + B.brake * throttle * dt);
        if (throttle > 0 && v >= 0) {
            const push = 1 + (B.burst - 1) * clamp(1 - v / (input.run ? B.sprintCruise : B.cruise), 0, 1);
            F += Math.min(((input.run ? B.sprintPower : B.power) * push * throttle) / Math.max(v, B.v0), B.mass * B.maxAccel);
        }
        const resist = (sand ? B.crrSand : B.crr) * B.mass * G + 0.5 * B.rho * B.cda * v * v;
        let a = F / B.mass;
        const vPrev = v;
        if (braking) {
            if (v > 0.05) a -= B.brake * Math.min(1, -input.forward);
            else {
                // parado: empurra a bike para trás devagar
                v = damp(v, -B.reverse * Math.min(1, -input.forward), 3, dt);
            }
        }
        // sem pedal nem freio, o ciclista segura de leve (coastBrake) em vez de embalar 40 s
        if (!throttle && !braking && v > 0) a -= B.coastBrake;
        v += a * dt;
        if (v >= 0) {
            // resistência sempre contra o movimento, sem inverter o sentido
            const dragDv = (resist / B.mass) * dt;
            v = v <= dragDv ? (F > 0 ? v : 0) : v - dragDv;
        } else if (!braking) {
            v = damp(v, 0, 4, dt); // soltou a ré: a bike para na mão
        }
        if (braking && vPrev > 0.05 && v < 0) v = 0;

        // direção cinemática; em baixa velocidade gira-se a bike "na mão"
        const delta = this.steer * lerp(B.steerMax, B.steerMin, clamp(Math.abs(v) / 12, 0, 1));
        let omega = (v * Math.tan(delta)) / B.wheelbase;
        if (Math.abs(v) < 1.2) omega += this.steer * 0.9 * (1 - Math.abs(v) / 1.2);
        this.yaw += omega * dt;
        // Assistência só no contra-relógio. Sem comando, a direção se alinha
        // de novo ao eixo da ciclovia. A inclinação continua vindo de v·ω/g.
        if (this.onCourse) {
            this.yaw = damp(this.yaw, Math.PI / 2 + steerIn * 0.19, 8, dt);
            this.yaw = clamp(this.yaw, Math.PI / 2 - 0.26, Math.PI / 2 + 0.26);
        }

        const x0 = this.x;
        const z0 = this.z;
        const want = Math.abs(v) * dt;
        const dist = this._move(this.x + Math.sin(this.yaw) * v * dt, this.z + Math.cos(this.yaw) * v * dt, B.radius);
        // colisão "come" a velocidade: segue só o que de fato deslizou
        if (want > 1e-4 && dist < want * 0.98) v = Math.sign(v) * (dist / dt) * 0.6;
        this.bv = v;
        this.vx = (this.x - x0) / dt;
        this.vz = (this.z - z0) / dt;
        this.speed = dist / dt;

        const leanT = clamp(Math.atan((v * omega) / G), -0.45, 0.45);
        this.lean = damp(this.lean, Math.abs(v) > 1 ? leanT : 0, 8, dt);
        // Rolamento sem deslize: Δθ = distância real / raio externo.
        // A catraca desacopla o pedivela ao embalar. Em ré, só a roda gira.
        const spin = Math.sign(v) * dist / 0.358;
        this.wheelAngle = (this.wheelAngle + spin) % TAU;
        this.wheelSteer = delta;
        if (throttle > 0 && v > 0) this.pedal = (this.pedal + spin / 2.5) % (TAU * 1000);
    }
}
