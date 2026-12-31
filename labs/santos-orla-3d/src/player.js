/**
 * Visitante: personagem com esqueleto (kit gfx/human) caminhando, correndo ou pedalando
 * uma bicicleta compartilhada pela orla. Unidades SI (m, s); fórmulas em config.js (WALK, BIKE).
 *
 * Olhar — `look` é o rumo da vista (mouse, dedo, setas). A pé o passo segue esse rumo; na bike e
 *   sentado o olhar é solto. Em terceira pessoa (`outside`) o corpo só vira quando anda: parado,
 *   a câmera dá a volta nele.
 *
 * A pé — atrito e aceleração do Counter-Strike (fórmulas em WALK); Shift dispara, C caminha.
 *   Cadência pela distância (fase += dist · 2π / ciclo) → o pé não "patina".
 *   Na água o passo perde até 55 % conforme a profundidade (0 → 0,9 m).
 * Altura — `alt` é a sola do pé. No chão acompanha o terreno (λ = 22); se ele cai mais que
 *   STEP ou no pulo, vale a queda livre. Degrau maior que STEP à frente barra o corpo, então
 *   mureta, borda da pista e palco só se vencem pulando.
 * Mureta — espaço (ou insistir contra ela por 0,3 s) passa por cima com a mão apoiada: arco de
 *   0,42 s até o outro lado, se houver lugar livre lá.
 *
 * De bike — força longitudinal (potência constante − rolamento − arrasto − rampa) e direção
 *   cinemática ω = v·tan δ / L; inclinação φ = atan(v·ω/g). Areia fofa: c_rr 0,2.
 *   Rumo: guidão (A/D, stick) ou, pedalando, para onde se olha. O câmbio mantém 65 a 100 rpm.
 *   Não entra no mar (> 0,25 m de água). Parada: dá para empurrar para trás.
 *
 * Colisão (círculo de raio r no plano XZ), legível e sem prender:
 *   - fachadas (z ≥ −30 + r) fora das ruas transversais (malha.js), limites leste/oeste,
 *     profundidade máxima no mar;
 *   - tudo que tem corpo no cenário e os canteiros: mapa de ocupação (space.js);
 *   - carros (retângulos) e pessoas (círculos), que se mexem;
 *   - canais abertos (jardim e areia): atravessa-se pela calçada, passarela ou passeio;
 *   - mureta da praia: só passa pelos acessos (rampas), canais e plataformas;
 *   - desliza: tenta o rumo pedido e desvios de ±25°, ±50° e ±75° (passo · cos); se já estiver dentro de algo (teleporte), o passo é liberado
 *     para ele sair — nunca trava. A velocidade vira o deslocamento real (bater zera).
 *
 * Dirigindo: `car` é o veículo solto de traffic.js; quem move é a física dele (veiculo.js) e o
 *   visitante só acompanha. `drive(car)` entra, `leave(x, z)` sai pela porta.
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
import { person, stride, pose } from './people.js';
import { clipOf, locomotion, motionReady, play, strideLength } from './motion.js';
import { loadAvatar, createAvatarHuman } from './avatars.js';
import { poseHuman } from '../../shared/gfx/human.js';
import { clamp, damp, smoothstep, lerp } from '../../shared/gfx/core.js';
import {
    WALK_WEST, WALK_EAST, LAND_Y, CANALS, WALK, BIKE, ZONES, FOOTBRIDGE_Z, beachBridgeAt, PLATFORMS, platformAt, groundY, seaDepth, shoreline, canalEnd,
    warpZ, unwarpZ, hasSand, fitsPlatform, MONUMENTS
} from './config.js';
import { isOpening } from './terrain.js';
import { inlandBlocked, trunkAt } from './malha.js';
import { SharedBike, WHEEL_R, ride } from './bike.js';

const G = 9.81;

/** Há passagem na mureta em x? (acesso/rampa, plataforma ou canal) — sem closures. */
function wallGap(x) {
    if (isOpening(x)) return true;
    for (let i = 0; i < PLATFORMS.length; i++) if (x > PLATFORMS[i].x0 + 0.6 && x < PLATFORMS[i].x1 - 0.6) return true;
    for (let i = 0; i < CANALS.length; i++) if (Math.abs(x - CANALS[i].x) < CANALS[i].width / 2 + 1) return true;
    return false;
}
/**
 * A fonte de Santo Antônio ocupa a ciclovia inteira. No contra-relógio a faixa contorna pelo
 * jardim, entre os dois postes, como os ciclistas da cena: devolve o desvio em z (m) no ponto x.
 */
const FOUNTAIN_X = MONUMENTS.find((m) => m.id === 'santoAntonio').x;
const courseShift = (x) => 4.5 * smoothstep(-15.3, -0.8, x - FOUNTAIN_X) * (1 - smoothstep(5.7, 25, x - FOUNTAIN_X));
const TAU = Math.PI * 2;
const SLIDE = [0.44, -0.44, 0.87, -0.87, 1.31, -1.31];
/** Degrau que se sobe andando (m) e o que a roda vence. */
const STEP = 0.5;
const CURB = 0.32;
const VAULT = 0.42; // s

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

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
        this.look = this.yaw;
        this.turning = 0;         // giro do teclado, suavizado (−1 … 1)
        this.outside = false;     // a câmera está fora do corpo
        this.side = 1; // último lado usado para contornar um obstáculo
        this.alt = groundY(this.x, this.cz);
        this.vy = 0;
        this.air = false;
        this.airK = 0;            // 0 no chão … 1 no ar (pose)
        this.dip = 0;             // m que a vista afunda ao aterrissar
        this.vault = null;        // passagem por cima da mureta em curso
        this.pushT = 0;
        this.speed = 0;           // m/s medido (deslocamento real / dt)
        this.vx = 0;
        this.vz = 0;
        this.phase = 0;
        this.idleT = 0;
        this.riding = false;
        this.bv = 0;              // velocidade da bike ao longo do yaw (m/s, + = frente)
        this.steer = 0;           // guidão (rad, + = esquerda)
        this.steerBy = 'look';    // quem deu o último rumo: 'look' (olhar) ou 'hand' (guidão)
        this.lean = 0;
        this.pitch = 0;           // bike na rampa (rad, + = frente para cima)
        this.pedal = 0;
        this.effort = 0;          // 0 sentado … 1 de pé nos pedais
        this.foot = 0;            // 0 rodando … 1 parado com o pé no chão
        this.roll = 0;
        this.spawn = spawn;
        this.blockers = [];       // carros
        this.people = [];         // quem está por perto { x, z, r }
        this.space = null;        // mapa de ocupação do cenário
        this.car = null;          // veículo que está dirigindo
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
        this.bike = new SharedBike(BIKE.color, BIKE.accent);
        this.tilt.add(this.bike.object);
        scene?.add(this.root);
        this.sync(0);
    }

    reset(x = this.spawn.x, z = this.spawn.z, yaw = Math.PI * 0.5) {
        this.car = null;
        this.seat = null;
        this.seated = 0;
        this.x = x;
        this.z = z;
        this.cz = unwarpZ(x, z);
        this.yaw = this.look = yaw;
        this.speed = 0;
        this.vx = this.vz = this.vy = this.turning = 0;
        this.air = false;
        this.vault = null;
        this.alt = this.ground;
        this.mesh.rotation.y = 0;
        this.bv = 0;
        this.steer = this.lean = this.pitch = 0;
        this.steerBy = 'look';
        this.sync(0);
    }

    /** Altura da sola do pé. */
    get y() {
        return this.alt;
    }

    get ground() {
        const depth = platformAt(this.x, this.cz) ? 0 : Math.max(0, seaDepth(this.cz, this.x));
        return groundY(this.x, this.cz) - Math.min(depth, 0.05);
    }

    /** Gira a vista `a` rad (+ = esquerda). */
    turnLook(a) {
        if (Math.abs(a) < 1e-5) return; // o resto da suavização não tira a bike do guidão
        this.look += a;
        if (this.riding) {
            if (!this.byHand) this.steerBy = 'look';
        } else if (!this.seat) {
            this.yaw = this.look;
            if (this.outside) this.mesh.rotation.y = wrap(this.mesh.rotation.y - a);
        }
    }

    /** Onde dá para pegar a bike: calçadão/jardim/passeio ou plataformas (não na areia). */
    canRide() {
        return this.cz <= ZONES.wall || !!platformAt(this.x, this.cz);
    }

    /** Assume o volante. */
    drive(car) {
        this.stand();
        this.seated = 0;
        if (this.riding) this.toggleBike();
        this.car = car;
        this.vault = null;
        this.air = false;
        this.follow();
    }

    /** Desce do carro em (x, z), levando parte do embalo. */
    leave(x, z) {
        const { v } = this.car;
        this.car = null;
        this.x = x;
        this.z = z;
        this.cz = unwarpZ(x, z);
        this.alt = this.ground;
        this.vx = v.vx * 0.4;
        this.vz = v.vz * 0.4;
        this.yaw = this.look;
        this.sync(0);
    }

    follow() {
        const { v } = this.car;
        this.x = v.x;
        this.z = v.z;
        this.cz = unwarpZ(v.x, v.z);
        this.alt = v.y ?? this.ground;
        this.yaw = v.yaw;
        this.vx = v.vx;
        this.vz = v.vz;
        this.speed = v.speed;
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
        this.alt = this.ground;
        this.yaw = this.look;
        this.mesh.rotation.y = wrap(s.ry - this.look);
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
            this.lean = this.pitch = 0;
            this.bv = this.steer = 0;
            // desce andando: o embalo vira passo
            const v = Math.hypot(this.vx, this.vz);
            const k = v > WALK.speed ? WALK.speed / v : 1;
            this.vx *= k;
            this.vz *= k;
            this.mesh.rotation.y = wrap(this.yaw - this.look);
            this.yaw = this.look;
            this.sync(0);
            return 'Bike devolvida, seguindo a pé';
        }
        if (this.vault || this.air) return '';
        if (!this.canRide()) return 'Na areia não dá para pegar a bike, volte ao calçadão';
        this.stand();
        this.seated = 0;
        this.riding = true;
        this.steerBy = 'look';
        this.foot = this.effort = 0;
        this.bv = Math.max(0, Math.min(3, this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw)));
        this.sync(0);
        return 'Bike · ↑ pedala · ↓ freia · ← → viram';
    }

    /** Rótulo do andar atual (HUD). */
    get gait() {
        if (this.car) return this.speed < 0.3 ? 'Parado' : 'Dirigindo';
        if (this.seat) return 'Sentado';
        if (this.riding) return this.speed < 0.2 ? 'Bike parada' : 'Pedalando';
        if (this.air || this.vault) return 'Pulando';
        if (this.speed < 0.15) return 'Parado';
        const depth = platformAt(this.x, this.cz) ? 0 : seaDepth(this.cz, this.x);
        if (depth > 0.2) return 'Na água';
        return this.speed > 7.6 ? 'Disparando' : this.speed > 2.2 ? 'Correndo' : 'Caminhando';
    }

    sync(dt) {
        this.root.visible = !this.car;
        this.root.position.set(this.x, this.alt, this.z);
        this.root.rotation.y = this.yaw;
        this.tilt.rotation.z = -this.lean;
        this.tilt.rotation.x = -this.pitch;
        this.bike.object.visible = this.riding;
        if (this.riding) {
            this.mesh.rotation.set(0, 0, 0);
            this.bike.pose(this.roll, this.steer, this.pedal);
            this.gaze = damp(this.gaze, clamp(wrap(this.look - this.yaw), -1.1, 1.1), 8, dt);
            ride(this.human, this.pedal, { steer: this.steer, up: this.effort, foot: this.foot, lean: this.lean, gaze: this.gaze });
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
            this.root.position.set(lerp(a.x, b.x, k), lerp(s ? groundY(a.x, unwarpZ(a.x, a.z)) : this.alt, b.y, k), lerp(a.z, b.z, k));
            if (s) {
                this.x = this.root.position.x;
                this.z = this.root.position.z;
                this.cz = unwarpZ(this.x, this.z);
                const turn = wrap(s.ry - this.yaw) * (1 - Math.exp(-7 * dt));
                this.yaw += turn;
                // a vista vai junto enquanto senta; depois fica solta
                if (this.seated < 1) this.look += wrap(s.ry - this.look) * (1 - Math.exp(-7 * dt));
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
        // mirando (`square`), o corpo fica de frente para o alvo e anda de lado
        const angle = this.square ? 0 : this.speed > 0.15 ? Math.atan2(this.vx, this.vz) - this.yaw : this.outside ? this.mesh.rotation.y : 0;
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
            // o rosto procura para onde a câmera olha, até onde o pescoço alcança
            const away = wrap(-this.mesh.rotation.y);
            const look = clamp(away, -0.7, 0.7) * (1 - smoothstep(1.6, 2.4, Math.abs(away)));
            this.gaze = damp(this.gaze, look, 5, dt);
            this.human.bones.neck.rotation.y += this.gaze * 0.4;
            this.human.bones.head.rotation.y += this.gaze * 0.5;
        } else if (this.speed > 0.15) {
            stride(this.human, this.phase, this.speed);
        } else {
            this.idleT += dt;
            poseHuman(this.human, 'idle', this.idleT);
        }
        this.airK = damp(this.airK, this.air || this.vault ? 1 : 0, 14, dt);
        if (this.airK > 0.01) this.leap(this.airK);
        this.arms?.pose();
        this.fallK = damp(this.fallK || 0, this.fallen ? 1 : 0, 6, dt);
        this.tilt.rotation.x = -this.pitch - 1.5 * this.fallK;
        this.tilt.position.y = 0.12 * this.fallK;
    }

    /** No ar: joelhos recolhidos e braços abertos, misturados à pose do passo. */
    leap(k) {
        const b = this.human.bones;
        const lead = Math.sin(this.phase) > 0 ? 1 : -1;
        const bend = (bone, x, z = 0) => {
            bone.rotation.x = lerp(bone.rotation.x, x, k);
            bone.rotation.z = lerp(bone.rotation.z, z, k);
        };
        for (const s of [-1, 1]) {
            const front = s === lead;
            bend(s > 0 ? b.thighL : b.thighR, front ? -1.05 : -0.35, s * 0.05);
            bend(s > 0 ? b.shinL : b.shinR, front ? 1.15 : 1.35);
            bend(s > 0 ? b.armL : b.armR, front ? 0.35 : -0.7, s * 0.55);
            bend(s > 0 ? b.foreL : b.foreR, -0.8);
        }
    }

    /** A vista está dentro da cabeça: o corpo some da tela, mas continua fazendo sombra. */
    cloak(hidden) {
        if (this.cloaked === hidden && this.cloakedMesh === this.mesh) return;
        this.cloaked = hidden;
        this.cloakedMesh = this.mesh;
        this.mesh.traverse((o) => {
            for (const m of o.isMesh ? [o.material].flat() : []) m.colorWrite = m.depthWrite = !hidden;
        });
    }

    /** (nx, nz) no corte canônico; os obstáculos são testados na posição real correspondente. */
    blocked(nx, nz, r) {
        const rz = warpZ(nx, nz);
        if (this.space?.solid(nx, rz, r) || inlandBlocked(nx, rz, r, true) || (nz < ZONES.buildFront && trunkAt(nx, rz, r))) return true;
        // degrau alto logo à frente do corpo
        const dx = nx - this.x;
        const dz = nz - this.cz;
        const d = Math.hypot(dx, dz);
        if (d > 1e-5 && groundY(nx + (dx / d) * r * 0.8, nz + (dz / d) * r * 0.8) > this.alt + (this.riding ? CURB : STEP)) return true;
        for (let i = 0; i < this.people.length; i++) {
            const p = this.people[i];
            if ((nx - p.x) ** 2 + (rz - p.z) ** 2 < (p.r + r) ** 2) return true;
        }
        for (let i = 0; i < this.blockers.length; i++) {
            const b = this.blockers[i];
            if (b.r) {
                if ((nx - b.x) ** 2 + (rz - b.z) ** 2 < (b.r + r) ** 2) return true;
                continue;
            }
            if (nx < b.x0 - r || nx > b.x1 + r || rz < b.z0 - r || rz > b.z1 + r) continue;
            // carro solto: a caixa gira com ele
            const o = b.box;
            if (!o) return true;
            const px = nx - o.x;
            const pz = rz - o.z;
            if (Math.abs(px * o.s + pz * o.c) < o.hl + r && Math.abs(px * o.c - pz * o.s) < o.hw + r) return true;
        }
        // plataformas: só se entra/sai pelo passeio; laterais e ponta têm guarda-corpo
        const here = platformAt(this.x, this.cz);
        if (nz > ZONES.wall) {
            let there = null;
            if (here?.area) {
                if (!fitsPlatform(here, nx, nz, r + 0.12)) return true;
            } else for (let i = 0; i < PLATFORMS.length; i++) {
                const p = PLATFORMS[i];
                if (p.area ? !hasSand(nx) && platformAt(nx, nz) === p : nx > p.x0 && nx < p.x1 && nz < p.z1 + 0.5) { there = p; break; }
            }
            if (here && !here.area) {
                if (nx < here.x0 + 0.6 || nx > here.x1 - 0.6 || nz > here.z1 - 0.6) return true;
            } else if (!here && there && this.cz > ZONES.wall) return true;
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
            const shift = courseShift(nx);
            nz = clamp(nz, ZONES.bike[0] + 0.53 + shift, ZONES.bike[1] - 0.53 + shift);
        }
        const onDeck = platformAt(this.x, this.cz);
        const inStreet = this.cz < ZONES.buildFront + r + 0.3 || !inlandBlocked(nx, warpZ(nx, nz), r, true);
        nz = clamp(nz, inStreet && !this.onCourse ? -Infinity : ZONES.buildFront + r + 0.3, onDeck ? (onDeck.area ? Infinity : onDeck.z1) : ZONES.walkMax + shoreline(nx) - ZONES.waterline);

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
            // de frente para um poste ou banco: contorna pelo lado que está livre 0,8 m adiante.
            // Parede comprida não tem lado livre, então nela o corpo para.
            const step = Math.hypot(dx, dz);
            if (nx === this.x && nz === this.cz && step > 1e-4) {
                const ux = dx / step;
                const uz = dz / step;
                for (const s of [this.side, -this.side]) {
                    const sx = -uz * s;
                    const sz = ux * s;
                    if (this.blocked(this.x + sx * 0.8 + ux * 0.5, this.cz + sz * 0.8 + uz * 0.5, r)) continue;
                    const tx = this.x + sx * step * 0.7;
                    const tz = this.cz + sz * step * 0.7;
                    if (this.blocked(tx, tz, r) || (tz - ZONES.wall) * (this.cz - ZONES.wall) < 0) continue;
                    nx = tx;
                    nz = tz;
                    this.side = s;
                    break;
                }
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
        if (this.car) {
            this.follow();
            this.sync(dt);
            return;
        }
        if (locked) {
            // câmera em mapa/drone/intro: o visitante para com a desaceleração normal
            const v = Math.hypot(this.vx, this.vz);
            const k = v > 0 ? Math.max(0, v - Math.max(v, WALK.stopSpeed) * WALK.friction * dt) / v : 0;
            this.vx *= k;
            this.vz *= k;
            this.vault = null;
            this.air = false;
            this.alt = this.ground;
            this.bv = Math.sign(this.bv) * Math.max(0, Math.abs(this.bv) - BIKE.brake * dt);
            this.speed = this.riding ? Math.abs(this.bv) : v * k;
            this.lean = damp(this.lean, 0, 6, dt);
            this.sync(dt);
            return;
        }
        this.turning = damp(this.turning, input.turn, 8, dt);
        this.turnLook(this.turning * WALK.turnSpeed * dt);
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

    /** Pé no terreno, pulo e queda. */
    _fall(dt, jump) {
        const ground = this.ground;
        this.dip = damp(this.dip, 0, 9, dt);
        if (jump && !this.air) {
            this.air = true;
            this.vy = WALK.jump;
        }
        if (!this.air && ground < this.alt - STEP) {
            this.air = true;
            this.vy = 0;
        }
        if (!this.air) {
            // degrau e rampa são amaciados, sem o pé entrar mais que 6 cm no piso
            this.alt = Math.max(ground - 0.06, damp(this.alt, ground, 22, dt));
            return;
        }
        this.vy -= WALK.gravity * dt;
        this.alt += this.vy * dt;
        if (this.alt <= ground && this.vy <= 0) {
            this.dip = Math.min(0.16, -this.vy * 0.018);
            this.alt = ground;
            this.vy = 0;
            this.air = false;
        }
    }

    /** Passa por cima da mureta no rumo (dx, dz), se ela estiver logo ali e o outro lado livre. */
    _vault(dx, dz) {
        const gap = ZONES.wall - this.cz;
        const side = Math.sign(gap);
        if (Math.abs(gap) > 1.15 || dz * side < 0.4 || !hasSand(this.x) || platformAt(this.x, this.cz) || wallGap(this.x)) return false;
        const cz = ZONES.wall + side * 0.95;
        const x = this.x + clamp((dx / Math.abs(dz)) * Math.abs(cz - this.cz), -1.4, 1.4);
        const z = warpZ(x, cz);
        if (this.space?.solid(x, z, WALK.radius)) return false;
        this.vault = { t: 0, x0: this.x, z0: this.cz, y0: this.alt, x1: x, z1: cz, y1: groundY(x, cz), dx, dz };
        this.pushT = 0;
        return true;
    }

    _updateVault(dt) {
        const v = this.vault;
        v.t = Math.min(1, v.t + dt / VAULT);
        const k = v.t;
        this.x = lerp(v.x0, v.x1, k);
        this.cz = lerp(v.z0, v.z1, k);
        this.z = warpZ(this.x, this.cz);
        // parábola que passa 12 cm acima da mureta (0,7 m) no meio do caminho
        const lift = LAND_Y + 0.82 - (v.y0 + v.y1) / 2;
        this.alt = lerp(v.y0, v.y1, k) + 4 * lift * k * (1 - k);
        this.travelled += Math.hypot(v.x1 - v.x0, v.z1 - v.z0) * (dt / VAULT);
        if (k < 1) return;
        this.vault = null;
        this.vx = v.dx * 4;
        this.vz = v.dz * 4;
        this.vy = 0;
        this.dip = 0.07;
    }

    _updateWalk(dt, input) {
        const W = WALK;
        this.lean = damp(this.lean, 0, 8, dt);
        if (this.vault) {
            this._updateVault(dt);
            return;
        }

        const depth = platformAt(this.x, this.cz) ? 0 : Math.max(0, seaDepth(this.cz, this.x));
        const wade = 1 - clamp(depth / 0.9, 0, 1) * 0.55;
        const vmax = (input.run ? W.runSpeed : input.walk ? W.strollSpeed : W.speed) * wade;
        const len = Math.hypot(input.forward, input.strafe);
        const fx = Math.sin(this.yaw);
        const fz = Math.cos(this.yaw);
        const dx = len > 1e-3 ? (fx * input.forward - fz * input.strafe) / len : 0;
        const dz = len > 1e-3 ? (fz * input.forward + fx * input.strafe) / len : 0;
        const wish = Math.min(1, len) * vmax;

        const jump = input.jump && !this.air && !this._vault(dx || fx, dz || fz);
        if (this.vault) return;
        if (!this.air && !jump) {
            const v = Math.hypot(this.vx, this.vz);
            const k = v > 0 ? Math.max(0, v - Math.max(v, W.stopSpeed) * W.friction * dt) / v : 0;
            this.vx *= k;
            this.vz *= k;
        }
        const add = wish - (this.vx * dx + this.vz * dz);
        if (wish > 0 && add > 0) {
            const a = Math.min(add, W.accel * Math.max(wish, W.stopSpeed) * dt * (this.air ? W.air : 1));
            this.vx += dx * a;
            this.vz += dz * a;
        }

        const x0 = this.x;
        const z0 = this.z;
        const dist = this._move(this.x + this.vx * dt, this.z + this.vz * dt, W.radius);
        // a velocidade passa a ser o deslocamento real: bater numa parede zera a componente
        this.vx = (this.x - x0) / dt;
        this.vz = (this.z - z0) / dt;
        this.speed = dist / dt;
        this._fall(dt, jump);
        // insistiu contra a mureta: passa por cima
        const pushing = wish > 1 && Math.abs(this.cz - ZONES.wall) < 0.95 && dz * Math.sign(ZONES.wall - this.cz) > 0.75;
        this.pushT = pushing ? this.pushT + dt : 0;
        if (this.pushT > 0.3) this._vault(dx, dz);
        if (this.air) return;
        const cycle = motionReady() ? strideLength('m', this.speed / this.mesh.scale.y) * this.mesh.scale.y : this.speed < W.speed
            ? lerp(W.cycleWalk, W.cycleRun, smoothstep(W.strollSpeed, W.speed, this.speed))
            : lerp(W.cycleRun, W.cycleSprint, smoothstep(W.speed, W.runSpeed, this.speed));
        this.phase = (this.phase + (dist * TAU) / cycle) % (TAU * 1000);
    }

    _updateBike(dt, input) {
        const B = BIKE;
        const throttle = Math.max(0, input.forward);
        const braking = input.forward < -0.1;
        const sand = this.cz > ZONES.wall && !platformAt(this.x, this.cz);
        let v = this.bv;

        // rampa: diferença de altura entre os dois eixos
        const sx = Math.sin(this.yaw) * 0.53;
        const sz = Math.cos(this.yaw) * 0.53;
        const front = groundY(this.x + sx, unwarpZ(this.x + sx, this.z + sz));
        const rear = groundY(this.x - sx, unwarpZ(this.x - sx, this.z - sz));
        const slope = clamp(Math.atan2(front - rear, B.wheelbase), -0.7, 0.7);
        this.pitch = damp(this.pitch, slope, 12, dt);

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
        // parado, o pé no chão segura a bike na rampa
        if (v > 0.3 || throttle > 0) a -= G * Math.sin(slope) * 0.8;

        // rumo: guidão na mão ou, pedalando, para onde se olha
        const hand = clamp(-input.strafe, -1, 1);
        this.byHand = Math.abs(hand) > 0.02;
        if (this.byHand) this.steerBy = 'hand';
        const aim = wrap(this.look - this.yaw);
        const dMax = Math.min(B.steerMax, Math.atan((B.wheelbase * B.grip) / Math.max(0.01, v * v)));
        let steer = 0;
        if (this.byHand) steer = hand * dMax;
        else if (this.steerBy === 'look' && throttle > 0) {
            steer = clamp(2.6 * aim, -dMax, dMax);
            // curva fechada: tira velocidade para caber
            if (Math.abs(aim) > 1 && v > 4) a -= 6;
        }
        this.steer = damp(this.steer, steer, 9, dt);

        v += a * dt;
        if (v >= 0) {
            // resistência sempre contra o movimento, sem inverter o sentido
            const dragDv = (resist / B.mass) * dt;
            v = v <= dragDv ? (F > 0 ? v : 0) : v - dragDv;
        } else if (!braking) {
            v = damp(v, 0, 4, dt); // soltou a ré: a bike para na mão
        }
        if ((braking || !throttle) && vPrev > 0.05 && v < 0) v = 0;

        // direção cinemática; em baixa velocidade gira-se a bike "na mão"
        let omega = (v * Math.tan(this.steer)) / B.wheelbase;
        if (Math.abs(v) < 1.2) omega += (this.steer / B.steerMax) * 2.6 * (1 - Math.abs(v) / 1.2);
        this.yaw += omega * dt;
        // Assistência só no contra-relógio. Sem comando, a direção se alinha
        // de novo ao eixo da ciclovia. A inclinação continua vindo de v·ω/g.
        if (this.onCourse) {
            const want = this.steerBy === 'hand' ? hand : clamp(wrap(this.look - Math.PI / 2) / 0.4, -1, 1);
            const axis = Math.PI / 2 - Math.atan(courseShift(this.x + 0.5) - courseShift(this.x - 0.5));
            this.yaw = damp(this.yaw, axis + want * 0.19, 8, dt);
            this.yaw = clamp(this.yaw, axis - 0.26, axis + 0.26);
        }
        // no guidão a vista vem atrás da bike
        if (this.steerBy === 'hand') this.look += wrap(this.yaw - this.look) * (1 - Math.exp(-4.5 * dt));

        const x0 = this.x;
        const z0 = this.z;
        const want = Math.abs(v) * dt;
        const dist = this._move(this.x + Math.sin(this.yaw) * v * dt, this.z + Math.cos(this.yaw) * v * dt, B.radius);
        this.vx = (this.x - x0) / dt;
        this.vz = (this.z - z0) / dt;
        this.speed = dist / dt;
        // raspou: a bike segue a parede; de frente, para
        if (want > 1e-4 && dist < want * 0.98) {
            if (v > 0 && dist > want * 0.25 && !this.onCourse) this.yaw += clamp(wrap(Math.atan2(this.vx, this.vz) - this.yaw), -1, 1) * (1 - Math.exp(-9 * dt));
            v = Math.sign(v) * (dist / dt);
        }
        this.bv = v;
        const ground = this.ground;
        this.alt = Math.max(ground - 0.05, damp(this.alt, ground, ground < this.alt - 0.4 ? 9 : 20, dt));

        const pushing = throttle > 0 && v > 0.1;
        this.foot = damp(this.foot, Math.abs(v) < 0.25 && !throttle ? 1 : 0, 9, dt);
        this.effort = damp(this.effort, pushing && (input.run ? v > 1 : slope > 0.1 || v < 3.5) ? 1 : 0, 5, dt);
        const leanT = clamp(Math.atan((v * omega) / G), -0.66, 0.66);
        this.lean = damp(this.lean, (Math.abs(v) > 1 ? leanT : 0) + 0.13 * this.foot + 0.055 * this.effort * Math.sin(this.pedal), 9, dt);
        // Rolamento sem deslize: Δθ = distância real / raio externo. O câmbio escolhe a relação
        // que deixa o pedivela entre 7 e 10,5 rad/s (67 a 100 rpm).
        // A catraca desacopla o pedivela ao embalar. Em ré, só a roda gira.
        const spin = (Math.sign(v) * dist) / WHEEL_R;
        this.roll = (this.roll + spin) % TAU;
        if (pushing) {
            const ratio = Math.max(1.9, v / WHEEL_R / (7 + 3.5 * clamp(v / B.sprintCruise, 0, 1)));
            this.pedal = (this.pedal + spin / ratio) % (TAU * 1000);
        } else {
            // embalando, os pedais descansam na horizontal; parado, o direito fica pronto no alto
            const rest = this.foot > 0.5 ? Math.PI : Math.PI / 2 + Math.PI * Math.round((this.pedal - Math.PI / 2) / Math.PI);
            this.pedal += wrap(rest - this.pedal) * (1 - Math.exp(-5 * dt));
        }
    }
}
