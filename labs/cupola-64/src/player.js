/**
 * Nico em terceira pessoa — movimento relativo à câmera e o kit de movimentos da
 * Cúpola 64: pulo simples, duplo, triplo, longo, para trás e de lado; quique na parede,
 * agarrar a beirada, pancada, soco, chute e mergulho. Regras e fórmulas em config.js.
 *
 * Animação procedural (sem clipes): cada junta recebe um ângulo-alvo por estado e
 * converge com amortecimento exponencial  θ ← θ + (alvo − θ)·(1 − e^(−18·dt)).
 * Ciclo de passada, fase φ (rad):
 *   coxa   = ∓A·sin φ                      A = 0,5 (andar) … 1,05 (correr)
 *   joelho = K·max(0, ±cos φ) + base       dobra na fase de balanço
 *   braço  = ±B·sin φ, cotovelo fecha até ~80° na corrida
 *   quadril sobe/desce |sin φ|, tronco inclina com a velocidade e rola nas curvas
 * Squash & stretch conserva volume: escala (1/√s, s, 1/√s).
 */

import * as THREE from 'three';
import { freeReach } from '../../shared/camera-collision.js';
import { PLAYER, CAMERA, ISLAND } from './config.js?v=16';
import { clamp, damp, wrapPi, lerpAngle } from './utils.js?v=13';
import { createNico } from './models.js?v=16';

/** Pulos que só sobem o quanto o botão ficar apertado; os demais sempre completam. */
const HELD_JUMPS = new Set(['single', 'double']);
const STAR_POSE = 2.6;
/** Todos os movimentos em andamento, zerados ao renascer, cair ou desmaiar. */
const STILL = {
    vx: 0, vy: 0, vz: 0, grounded: true, swimming: false, pounding: false, diving: false,
    inCannon: false, shot: false, jumpCombo: 0, landTimer: 0, jumpHeld: false, longJump: false,
    coyote: 0, jumpBuf: 0, airT: 0, flip: 0, slideT: 0, skidT: 0, punchT: 0, kickT: 0,
    poundHang: 0, wallT: 0, lockT: 0, grabCool: 0, onWall: false, keepFacing: false,
    ledge: null, lift: 0, hurtT: 0
};
const ease = (t) => t * t * (3 - 2 * t);
const blocksCamera = (world, x, y, z) => y < world.cameraFloor(x, z) + CAMERA.clearance;

export class Player {
    constructor(scene) {
        const { root, parts } = createNico();
        this.root = root;
        this.parts = parts;
        scene.add(root);
        scene.add(parts.shadow);
        this._up = new THREE.Vector3(0, 1, 0);
        this._n = new THREE.Vector3();
        this.animT = 0;
        this.flipDir = 1;
        this.flipTime = 0.82;
        this.bank = 0;
        this.blink = 2;
        this.camK = 1;
        this.stepFlag = false;

        this.x = 0;
        this.y = 1;
        this.z = 12;
        this.facing = 0;
        this.yaw = 0;
        Object.assign(this, STILL);
        this.wallNx = this.wallNz = 0;
        this.punchN = 0;
        this.invuln = 0;
        this.starPose = 0;
        this.walkPhase = 0;
        this.squash = 1;
        this.lives = 4;
        this.power = PLAYER.power;
        this.healT = 0;
        this.alive = true;
        /** Último chão firme (fora d'água), gravado a cada SAFE_EVERY s — é onde Nico volta ao cair. */
        this.safe = { x: 0, y: 1.6, z: 12 };
        this._safeT = 0;
        this.fell = false;

        this.camYaw = Math.PI;
        this.camPhi = CAMERA.phi;
        this.camDist = CAMERA.distance;
        this._dYaw = Math.PI;
        this._dPhi = CAMERA.phi;
        this._dDist = CAMERA.distance;
        this._camPos = new THREE.Vector3();
        this._look = new THREE.Vector3();
        this._lookY = 0;
        this.autoCam = true;
        this.camIdle = 0;
        this.airTilt = 0;
        this._fwd = new THREE.Vector3();
        this._right = new THREE.Vector3();

        this.spawn();
    }

    /** `target` {x, z}: Nico e a câmera nascem olhando para lá. */
    spawn(world, target) {
        Object.assign(this, STILL);
        this.x = ISLAND.spawn.x;
        this.z = ISLAND.spawn.z;
        this.y = world ? world.groundAt(this.x, this.z, 40) : 1.6;
        this.facing = this.yaw = target ? Math.atan2(target.x - this.x, target.z - this.z) : 0;
        this.squash = 1;
        this.invuln = 0;
        this.starPose = 0;
        this.power = PLAYER.power;
        this.alive = true;
        this.safe.x = this.x;
        this.safe.y = this.y;
        this.safe.z = this.z;
        this.fell = false;
        this.camYaw = this._dYaw = this.facing + Math.PI;
        this.camPhi = this._dPhi = CAMERA.phi;
        this._lookY = this.y + 1.15;
        this.root.visible = true;
        this.parts.tilt.rotation.set(0, 0, 0);
        this.sync();
    }

    get position() {
        return this.root.position;
    }

    /** Soco, chute, mergulho ou deslize: derruba cogumelos que estiverem na frente. */
    get striking() {
        return this.punchT > 0.04 || this.kickT > 0.04 || this.diving || this.slideT > 0;
    }

    /** Devolve fatias de energia. Verdadeiro se havia o que recuperar. */
    heal(slices) {
        if (this.power >= PLAYER.power || !this.alive) return false;
        this.power = Math.min(PLAYER.power, this.power + slices);
        return true;
    }

    /** Quica em cima de um inimigo. A pancada atravessa e segue até o chão. */
    bounce(vy) {
        if (this.pounding) return;
        this.vy = vy;
        this.diving = this.jumpHeld = this.longJump = false;
    }

    /** @param {number} slices fatias de energia perdidas; sem nenhuma, lá se vai uma vida */
    hurt(slices = 1) {
        if (this.invuln > 0 || this.starPose > 0 || !this.alive) return false;
        this.power = Math.max(0, this.power - slices);
        this.invuln = PLAYER.invuln;
        this.hurtT = 0.45;
        this.longJump = this.diving = this.pounding = this.jumpHeld = false;
        this.slideT = this.punchT = this.kickT = 0;
        this.ledge = null;
        this.vy = 8;
        this.grounded = false;
        if (this.power === 0) {
            this.lives = Math.max(0, this.lives - 1);
            this.alive = this.lives > 0;
        }
        return true;
    }

    /** Volta ao último chão firme com a energia cheia, invulnerável por 2,5 s. */
    revive() {
        this._toSafe();
        this.power = PLAYER.power;
        this.invuln = 2.5;
    }

    /**
     * `jumped` traz o tipo do pulo ('single', 'back', 'wall'…); as demais marcas são booleanas.
     */
    update(dt, input, world, camera) {
        const flags = {
            jumped: '', landed: false, pounded: false, dived: false, struck: false, grabbed: false,
            skidded: false, healed: false, cannon: false, swam: false, splash: false, step: false
        };
        this.invuln = Math.max(0, this.invuln - dt);
        this.hurtT = Math.max(0, this.hurtT - dt);
        this.landTimer = Math.max(0, this.landTimer - dt);
        this.starPose = Math.max(0, this.starPose - dt);
        this.root.visible = this.invuln <= 0 || Math.sin(this.invuln * 28) > 0;
        this._world = world;

        input.sample();
        this._camera(dt, input, world, camera);
        if (this.starPose > 0) {
            input.flush();
            this._settle(dt, world);
            this._animate(dt, 0, true);
            this.sync();
            return flags;
        }

        if (this.inCannon) {
            this._cannonUpdate(dt, input, world, flags);
            this._animate(dt, 0, true);
            this.sync();
            return flags;
        }

        if (world.nearCannon(this.x, this.z) && this.grounded && input.consumeJump()) {
            Object.assign(this, STILL, { inCannon: true });
            this.cannonT = 0;
            this._aim(world);
            flags.cannon = true;
            this.sync();
            return flags;
        }

        const ax = input.axisX;
        const az = input.axisY;
        const mag = Math.hypot(ax, az);
        const crouch = input.crouchHeld;

        const sin = Math.sin(this.camYaw);
        const cos = Math.cos(this.camYaw);
        const fx = -sin;
        const fz = -cos;
        const rx = cos;
        const rz = -sin;

        let wishX = (fx * az + rx * ax);
        let wishZ = (fz * az + rz * ax);
        const wlen = Math.hypot(wishX, wishZ);
        if (wlen > 1) {
            wishX /= wlen;
            wishZ /= wlen;
        }

        if (this.ledge) {
            this._hang(dt, wishX, wishZ, input, flags);
            this.yaw = lerpAngle(this.yaw, this.facing, 1 - Math.exp(-PLAYER.turn * dt));
            this._animate(dt, 0, false);
            this.sync();
            return flags;
        }

        const wasSwimming = this.swimming;
        // subindo (pulo para fora d'água) quem manda é o _move; volta a boiar na descida
        this.swimming = this.vy <= 0 && world.isWater(this.x, this.z, this.y);
        if (this.swimming && !wasSwimming) flags.splash = true;
        if (this.swimming && this.y <= ISLAND.waterY + 1.05) {
            flags.swam = true;
            this._swim(dt, wishX, wishZ, mag, input, world, flags);
        } else {
            this._move(dt, wishX, wishZ, mag, crouch, input, world, flags);
        }

        this.yaw = lerpAngle(this.yaw, this.facing, 1 - Math.exp(-PLAYER.turn * dt));
        this._animate(dt, mag, crouch);
        if (this.stepFlag) {
            flags.step = true;
            this.stepFlag = false;
        }
        if (this.fell) {
            flags.fell = true;
            this.fell = false;
        }
        // chão firme: parado ou andando no chão, fora d'água, longe do fundo do desfiladeiro
        this._safeT -= dt;
        if (this.grounded && !this.swimming && !this.inCannon && this._safeT <= 0 && this.y > ISLAND.waterY + 0.25) {
            this._safeT = 0.5;
            this.safe.x = this.x;
            this.safe.y = this.y;
            this.safe.z = this.z;
        }
        this.sync();
        return flags;
    }

    /** Correr: a velocidade gira para o stick e acelera ao longo dele. */
    _run(dt, wishX, wishZ, mag, crouch, flags) {
        const P = PLAYER;
        const speed = Math.hypot(this.vx, this.vz);
        if (this.slideT > 0) {
            // de barriga depois do mergulho
            this.slideT = speed > 1.5 ? this.slideT - dt : 0;
            this._setSpeed(speed, Math.max(0, speed - P.crouchBrake * dt));
            return;
        }
        if (mag <= 0.08) {
            this._setSpeed(speed, crouch ? Math.max(0, speed - P.crouchBrake * dt) : speed * Math.exp(-P.friction * dt));
            return;
        }
        const want = Math.atan2(wishX, wishZ);
        this.facing = want;
        const turn = speed > 0.4 ? wrapPi(want - Math.atan2(this.vx, this.vz)) : 0;
        if (!crouch && Math.abs(turn) > 2) {
            if (speed > 6) {
                // derrapagem: freia antes de virar, e abre a janela do salto de lado
                if (this.skidT <= 0) flags.skidded = true;
                this.skidT = 0.22;
                this._setSpeed(speed, speed - P.brake * dt);
                return;
            }
            this.vx = wishX * 2;
            this.vz = wishZ * 2;
            return;
        }
        const target = crouch ? P.walk * 0.45 : mag > 0.72 ? P.run : P.walk * (0.45 + mag * 0.55);
        // Deslize agachado: perde 14 m/s a cada segundo. Ao agachar a 11,5 m/s
        // há ~0,28 s para saltar antes de cruzar os 7,5 m/s do pulo longo.
        const next = speed < target
            ? Math.min(target, speed + P.accel * dt)
            : Math.max(target, speed - (crouch ? P.crouchBrake : P.accel) * dt);
        const steer = (crouch ? 4 : P.steer) * dt;
        const heading = want - turn + clamp(turn, -steer, steer);
        this.vx = Math.sin(heading) * next;
        this.vz = Math.cos(heading) * next;
    }

    /** No ar o stick define a velocidade desejada, até RUN; soltar o stick freia. */
    _drift(dt, wishX, wishZ, mag) {
        if (this.pounding) {
            const keep = Math.exp(-10 * dt);
            this.vx *= keep;
            this.vz *= keep;
            return;
        }
        if (this.shot || this.lockT > 0) return;
        const speed = Math.hypot(this.vx, this.vz);
        if (mag > 0.08) {
            // o stick pede uma velocidade; a do pulo longo só cai se ele puxar para trás
            const along = (this.vx * wishX + this.vz * wishZ) / mag;
            const want = Math.max(PLAYER.run * mag, speed > PLAYER.run && along > 0 ? along : 0) / mag;
            const ax = wishX * want - this.vx;
            const az = wishZ * want - this.vz;
            const k = Math.min(1, (this.diving ? 8 : PLAYER.airAccel) * dt / Math.max(1e-6, Math.hypot(ax, az)));
            this.vx += ax * k;
            this.vz += az * k;
            if (!this.keepFacing) this.facing = Math.atan2(wishX, wishZ);
        } else if (!this.longJump && !this.diving) {
            this._setSpeed(speed, speed * Math.exp(-PLAYER.airBrake * dt));
        }
    }

    _setSpeed(from, to) {
        const k = from > 1e-6 ? to / from : 0;
        this.vx *= k;
        this.vz *= k;
    }

    /** Escolhe e executa o pulo de chão conforme a pose do Nico. */
    _jump(wishX, wishZ, mag, crouch, flags) {
        const P = PLAYER;
        const speed = Math.hypot(this.vx, this.vz);
        const combo = this.landTimer > 0 ? this.jumpCombo : 0;
        let kind = 'single';
        let vy = P.jump;
        this.jumpCombo = 1;
        if (this.slideT > 0) {
            kind = 'roll';
            vy = 9.6;
            this.jumpCombo = 0;
        } else if (crouch && speed > 7.5) {
            kind = 'long';
            vy = P.jumpLong;
            this._setSpeed(speed, Math.min(speed * P.longBoost, P.run * 1.35));
            this.jumpCombo = 0;
        } else if (crouch && speed < 2.2) {
            kind = 'back';
            vy = P.jumpBack;
            this.vx = -Math.sin(this.facing) * 2.6;
            this.vz = -Math.cos(this.facing) * 2.6;
            this.jumpCombo = 0;
        } else if (this.skidT > 0 && mag > 0.3) {
            kind = 'side';
            vy = P.jumpSide;
            this.vx = wishX * 6;
            this.vz = wishZ * 6;
            this.jumpCombo = 0;
        } else if (combo >= 2 && speed > 6) {
            kind = 'triple';
            vy = P.jumpTri;
            this.jumpCombo = 0;
        } else if (combo === 1) {
            kind = 'double';
            vy = P.jumpDbl;
            this.jumpCombo = 2;
        }
        this._leap(kind, vy, flags);
    }

    _leap(kind, vy, flags) {
        this.vy = vy;
        this.jumpBuf = this.coyote = this.skidT = this.slideT = this.airT = this.punchT = 0;
        this.grounded = this.diving = false;
        this.longJump = kind === 'long';
        this.keepFacing = kind === 'back';
        this.jumpHeld = HELD_JUMPS.has(kind);
        this.squash = 1.22;
        if (kind === 'triple' || kind === 'side' || kind === 'back' || kind === 'roll') {
            this.flip = 1;
            this.flipDir = kind === 'back' ? -1 : 1;
            this.flipTime = kind === 'roll' ? 0.42 : kind === 'triple' ? 0.82 : 0.7;
        }
        flags.jumped = kind;
    }

    /** Botão B: soco parado, mergulho na corrida, chute no ar. */
    _attack(flags) {
        const speed = Math.hypot(this.vx, this.vz);
        const sin = Math.sin(this.facing);
        const cos = Math.cos(this.facing);
        this.jumpHeld = this.longJump = false;
        if (speed > (this.grounded ? 7 : 5)) {
            const to = Math.max(speed, PLAYER.diveSpeed);
            this.vx = sin * to;
            this.vz = cos * to;
            this.vy = this.grounded ? PLAYER.diveY : Math.max(this.vy, PLAYER.diveY * 0.7);
            this.grounded = false;
            this.diving = true;
            this.flip = this.coyote = 0;
            flags.dived = true;
        } else if (this.grounded) {
            this.punchN = (this.punchN + 1) % 3;
            this.punchT = 0.28;
            this.vx += sin * 2.5;
            this.vz += cos * 2.5;
        } else {
            this.kickT = 0.34;
            this.vy = Math.max(this.vy, 4);
        }
        flags.struck = true;
    }

    _move(dt, wishX, wishZ, mag, crouch, input, world, flags) {
        const P = PLAYER;
        for (const t of ['skidT', 'punchT', 'kickT', 'wallT', 'lockT', 'grabCool']) this[t] = Math.max(0, this[t] - dt);
        if (this.grounded) this._run(dt, wishX, wishZ, mag, crouch, flags);
        else this._drift(dt, wishX, wishZ, mag);

        /* Pulo com coyote time e buffer:
             · apertou → jumpBuf = JUMP_BUFFER (s); decai em tempo real
             · coyote = COYOTE enquanto pisa; decai ao sair do chão sem pular
             · pulo de chão quando há buffer e (chão OU coyote) — inclui o pouso logo depois
             · no ar, o mesmo buffer vale para quicar na parede. Fora isso A não faz nada:
               antes ele virava mergulho e jogava Nico para fora da plataforma */
        const pressed = input.consumeJump();
        const act = input.consumeAction();
        const duck = input.consumeCrouch();
        this.jumpBuf = pressed ? P.jumpBuffer : Math.max(0, this.jumpBuf - dt);
        this.coyote = this.grounded ? P.coyote : Math.max(0, this.coyote - dt);
        this.airT = this.grounded ? 0 : this.airT + dt;
        const free = !this.pounding && !this.diving && !this.shot;
        if (this.jumpBuf > 0 && (this.grounded || (this.coyote > 0 && this.vy <= 0 && free))) {
            this._jump(wishX, wishZ, mag, crouch, flags);
        } else if (this.jumpBuf > 0 && this.wallT > 0 && !this.pounding) {
            this._leap('wall', P.wallKick, flags);
            this.vx = this.wallNx * P.wallPush;
            this.vz = this.wallNz * P.wallPush;
            this.facing = Math.atan2(this.wallNx, this.wallNz);
            this.wallT = this.jumpCombo = 0;
            this.lockT = 0.22;
        } else if (act && free && this.slideT <= 0 && !crouch) {
            this._attack(flags);
        } else if (duck && free && !this.grounded && this.y - world.groundAt(this.x, this.z, this.y) > 0.9) {
            this.pounding = true;
            this.poundHang = P.poundHang;
            this.jumpHeld = this.longJump = false;
            this.flip = 1;
            this.flipDir = 1;
            this.flipTime = P.poundHang;
        }

        if (this.jumpHeld && this.vy > 0 && !input.jumpDown && this.airT > P.tapHold) {
            this.vy *= P.tapCut;
            this.jumpHeld = false;
        }
        if (this.grounded) this.jumpHeld = false;

        const g = this.vy < 0 ? P.fallGravity : P.gravity;
        this.vy -= g * dt;
        if (this.pounding) {
            this.poundHang -= dt;
            this.vy = this.poundHang > 0 ? 0 : Math.min(this.vy, P.poundVy);
        }
        // velocidade terminal: o arrasto do ar segura a queda (a pancada cai mais rápido)
        this.vy = Math.max(this.vy, this.pounding ? -P.maxFall * 1.35 : -P.maxFall);

        let dx = this.vx * dt;
        let dz = this.vz * dt;
        if (this.grounded) {
            /* Encosta: o passo é medido sobre a superfície, então o avanço no plano cai por
               1/√(1 + s²), s = inclinação. Sem isso Nico subia a montanha a 39 m/s. */
            const speed = Math.hypot(this.vx, this.vz);
            const base = world.groundAt(this.x, this.z, -1e3);
            if (speed > 0.5 && Math.abs(this.y - base) < 0.05) {
                const slope = (world.groundAt(this.x + this.vx / speed * 0.35, this.z + this.vz / speed * 0.35, -1e3) - base) / 0.35;
                const k = Math.max(0.32, 1 / Math.hypot(1, slope));
                dx *= k;
                dz *= k;
            }
        }

        let nx = this.x + dx;
        let nz = this.z + dz;
        const hit = world.collide(nx, nz, P.radius, this.y);
        this.onWall = false;
        if (hit.x !== nx || hit.z !== nz) {
            // A correção da posição segue a normal n da parede.
            // Conserve o movimento tangente em vez de frear os dois eixos.
            const ox = hit.x - nx;
            const oz = hit.z - nz;
            const d = Math.hypot(ox, oz);
            if (d > 1e-6) {
                const wx = ox / d;
                const wz = oz / d;
                const into = this.vx * wx + this.vz * wz;
                if (hit.wall && !this.grounded && into < -0.5) {
                    this.wallT = P.wallGrace;
                    this.wallNx = wx;
                    this.wallNz = wz;
                    if (this.diving) this.diving = false;
                }
                if (into < 0) {
                    this.vx -= wx * into;
                    this.vz -= wz * into;
                }
                // empurrando a parede na queda, Nico escorrega devagar e dá tempo de quicar
                this.onWall = this.wallT > 0 && !this.pounding && mag > 0.2 && wishX * wx + wishZ * wz < -0.3;
                if (this.onWall) {
                    this.wallT = P.wallGrace;
                    this.vy = Math.max(this.vy, -P.wallSlide);
                }
            }
        }
        nx = hit.x;
        nz = hit.z;

        // parede de rocha: no terreno (plataformas não contam), se a subida do passo tem
        // inclinação > 80° (razão 5,5:1) o movimento horizontal é barrado — ninguém escala
        // a gruta andando. A encosta mais íngreme da montanha fica em ~4,3:1 e continua livre.
        const terrainY = world.groundAt(nx, nz, -1e3);
        if (world.groundAt(nx, nz, this.y) === terrainY) {
            const rise = terrainY - this.y;
            const step = Math.hypot(nx - this.x, nz - this.z);
            if (step > 1e-5 && rise > 0.01 && rise > step * 5.5) {
                nx = this.x;
                nz = this.z;
                this.vx *= 0.2;
                this.vz *= 0.2;
            }
        }

        // beirada: só agarra se este pulo não alcançaria o tampo sozinho
        if (!this.grounded && !this.pounding && this.grabCool <= 0) {
            const edge = world.ledgeAt(nx, nz, this.y);
            if (edge && this.y + Math.max(0, this.vy) ** 2 / (2 * P.gravity) < edge.top) {
                const push = wishX * edge.nx + wishZ * edge.nz;
                if (push > 0.35 || (push > -0.1 && this.vx * edge.nx + this.vz * edge.nz > 1)) {
                    this._grab(edge, flags);
                    return;
                }
            }
        }

        // pouso varrido: plataformas contam a partir da altura do quadro anterior, assim
        // uma queda rápida não "pula" o tampo de uma plataforma fina entre dois quadros.
        // Quem já estava no chão acompanha degraus e descidas de até 0,55 m sem decolar.
        const prevY = this.y;
        this.y += this.vy * dt;
        const ground = world.groundAt(nx, nz, Math.max(prevY, this.y));
        if (this.vy <= 0 && (this.y <= ground || (this.grounded && prevY - ground < 0.55))) {
            const wasAir = !this.grounded;
            // subir um degrau troca a altura na hora; `lift` só suaviza o que se vê
            const step = ground - (wasAir ? this.y : prevY);
            if (step > 0.18 && ground > terrainY) this.lift = Math.max(-0.9, this.lift - step);
            this.y = ground;
            if (this.pounding) flags.pounded = true;
            if (this.diving && Math.hypot(this.vx, this.vz) > 4) this.slideT = P.slide;
            this.vy = 0;
            this.grounded = true;
            this.longJump = this.pounding = this.diving = this.shot = this.keepFacing = false;
            if (wasAir) {
                flags.landed = true;
                this.landTimer = this.jumpCombo >= 2 ? P.tripleWindow : P.comboWindow;
                this.squash = 0.78;
            }
        } else if (this.y > ground + 0.04) {
            this.grounded = false;
        }

        this.x = nx;
        this.z = nz;
        if (this.y < ISLAND.fallY) this._fall();
    }

    _grab(edge, flags) {
        Object.assign(this, STILL, { grounded: false });
        this.ledge = { ...edge, t: 0, climb: 0 };
        this.facing = Math.atan2(edge.nx, edge.nz);
        this._hangAt(0);
        flags.grabbed = true;
    }

    /** Posição pendurado (k = 0) até de pé no tampo (k = 1): primeiro sobe, depois entra. */
    _hangAt(k) {
        const l = this.ledge;
        const up = ease(Math.min(1, k / 0.6));
        const inward = -0.36 + 0.86 * ease(Math.max(0, (k - 0.4) / 0.6));
        this.x = l.x + l.nx * inward;
        this.y = l.top - PLAYER.hang * (1 - up);
        this.z = l.z + l.nz * inward;
    }

    /** Na beirada: frente ou A sobe; Z ou puxar para trás solta. */
    _hang(dt, wishX, wishZ, input, flags) {
        const l = this.ledge;
        const push = wishX * l.nx + wishZ * l.nz;
        const jump = input.consumeJump();
        const drop = input.consumeCrouch();
        input.flush();
        l.t += dt;
        if (l.climb > 0) {
            l.climb = Math.min(1, l.climb + dt / 0.32);
            this._hangAt(l.climb);
            if (l.climb < 1) return;
            this.ledge = null;
            this.grounded = true;
        } else if (drop || (l.t > 0.3 && push < -0.6)) {
            this.ledge = null;
            this.grabCool = 0.5;
        } else if (jump || (l.t > 0.12 && push > 0.35)) {
            l.climb = 1e-3;
            flags.climbed = true;
        }
    }

    /** Durante a pose da estrela Nico desce até o chão (ou boia) em vez de parar no ar. */
    _settle(dt, world) {
        const floor = Math.max(world.groundAt(this.x, this.z, this.y), ISLAND.waterY - 0.62);
        this.vy = Math.max(-PLAYER.maxFall, this.vy - PLAYER.fallGravity * dt);
        this.y = Math.max(floor, this.y + this.vy * dt);
        this.grounded = this.y === floor;
        if (this.grounded) this.vy = 0;
    }

    _swim(dt, wishX, wishZ, mag, input, world, flags) {
        this.pounding = this.longJump = this.diving = this.shot = this.onWall = false;
        this.slideT = this.punchT = this.kickT = this.wallT = this.flip = 0;
        input.consumeAction();
        input.consumeCrouch();
        // água limpa: uma fatia de energia a cada 0,8 s nadando
        this.healT += dt;
        if (this.healT > 0.8) {
            this.healT = 0;
            flags.healed = this.heal(1);
        }
        // boia com o peito na lâmina d'água (pés 0,62 m abaixo do nível)
        this.y = damp(this.y, ISLAND.waterY - 0.62, 6, dt);
        this.grounded = false;
        this.vy *= Math.exp(-4 * dt);
        if (mag > 0.08) {
            this.vx += wishX * 18 * dt;
            this.vz += wishZ * 18 * dt;
            this.facing = Math.atan2(wishX, wishZ);
        }
        this.vx *= Math.exp(-3.5 * dt);
        this.vz *= Math.exp(-3.5 * dt);
        const n = Math.hypot(this.vx, this.vz);
        if (n > PLAYER.swim) {
            this.vx *= PLAYER.swim / n;
            this.vz *= PLAYER.swim / n;
        }
        const hit = world.collide(this.x + this.vx * dt, this.z + this.vz * dt, PLAYER.radius, this.y);
        this.x = hit.x;
        this.z = hit.z;
        if (input.consumeJump()) {
            this.vy = PLAYER.jump * 0.72;
            this.grounded = false;
            this.swimming = false;
            flags.jumped = 'single';
        }
    }

    /** Vira o canhão e a câmera para a ilha no céu. */
    _aim(world) {
        const yaw = Math.atan2(world.cannonTarget.x - world.cannonPos.x, world.cannonTarget.z - world.cannonPos.z);
        if (world.cannon) world.cannon.rotation.y = yaw;
        this.facing = this.yaw = yaw;
        this._dYaw = this.camYaw + wrapPi(yaw + Math.PI - this.camYaw);
        this.camIdle = 0;
    }

    _cannonUpdate(dt, input, world, flags) {
        this.cannonT += dt;
        const c = world.cannonPos;
        this.x = c.x;
        this.z = c.z;
        this.y = c.y + 0.8;
        this.vx = this.vz = this.vy = 0;
        if (input.consumeJump() && this.cannonT > 0.2) {
            /* Tiro balístico que POUSA na ilha do céu. O tiro antigo (22 m/s na direção do
               alvo) subia no máximo ~4 m e caía a 13 m de distância: a ilha (y ≈ 15,9) era
               inalcançável pelo canhão. Agora:
                 ápice H = (topo do alvo + 2,5) − y0       vy0 = √(2·g_sobe·H)
                 T = vy0/g_sobe + √(2·2,5/g_desce)          v_xz = distância_xz / T          */
            const t = world.cannonTarget;
            const H = Math.max(1, t.y + 0.3 + 2.5 - this.y);
            const vy0 = Math.sqrt(2 * PLAYER.gravity * H);
            const T = vy0 / PLAYER.gravity + Math.sqrt((2 * 2.5) / PLAYER.fallGravity);
            const dx = t.x - this.x;
            const dz = t.z - this.z;
            this.vx = dx / T;
            this.vy = vy0;
            this.vz = dz / T;
            this.facing = Math.atan2(dx, dz);
            this.inCannon = false;
            this.grounded = false;
            this.shot = true;
            flags.cannon = true;
        }
    }

    /**
     * Caiu da ilha (y < ISLAND.fallY): modo família — não perde vida; volta ao último
     * chão firme gravado, piscando (invulnerável) por 1,5 s, com a câmera onde estava.
     */
    _fall() {
        this._toSafe();
        this.invuln = Math.max(this.invuln, 1.5);
        this.fell = true;
    }

    _toSafe() {
        Object.assign(this, STILL);
        this.x = this.safe.x;
        this.z = this.safe.z;
        this.y = this.safe.y + 0.05;
    }

    /**
     * Câmera orbital com colisão. A posição desejada é esférica em torno do Nico;
     * depois marchamos do alvo até a câmera em 18 passos e, se algum ponto cair abaixo
     * de (piso + folga), a distância é encurtada até ali. O encurtamento é imediato e o retorno é lento (λ = 2,5) para a câmera não "pipocar".
     *
     * Sem ninguém mexer nela por followDelay s, a câmera vai para trás de quem corre:
     *   dψ/dt = follow · (v / RUN) · sen(δ),  δ = ângulo entre as costas do Nico e a câmera
     * O seno zera o giro quando ele corre de frente para a lente, que assim não chicoteia.
     * A altura do olhar segue devagar durante o pulo e rápido na queda.
     */
    _camera(dt, input, world, camera) {
        const look = input.consumeLook();
        this._dYaw -= look.dx * 0.005 + input.camX * CAMERA.rotate * dt;
        this._dPhi = clamp(this._dPhi + look.dy * 0.0035, CAMERA.phiMin, CAMERA.phiMax);
        this._dDist = clamp(this._dDist + look.zoom * 0.012, CAMERA.minDistance, CAMERA.maxDistance);

        const posing = this.starPose > 0;
        const speed = Math.hypot(this.vx, this.vz);
        this.camIdle = look.dx || look.dy || input.camX ? 0 : this.camIdle + dt;
        if (input.consumeCenter()) {
            this._dYaw = this.camYaw + wrapPi(this.facing + Math.PI - this.camYaw);
            this._dPhi = CAMERA.phi;
        } else if (this.autoCam && !posing && !this.ledge && this.camIdle > CAMERA.followDelay && speed > 2) {
            const off = Math.atan2(this.vx, this.vz) + Math.PI - this._dYaw;
            this._dYaw += Math.sin(off) * CAMERA.follow * Math.min(1, speed / PLAYER.run) * (this.grounded ? 1 : 0.5) * dt;
        }

        this.camYaw = damp(this.camYaw, this._dYaw, CAMERA.lag, dt);
        this.camPhi = damp(this.camPhi, this._dPhi, CAMERA.lag, dt);
        this.camDist = damp(this.camDist, posing ? CAMERA.star : this._dDist, posing ? 3.5 : 6, dt);
        // no ar a lente sobe um pouco: dá para ver onde a sombra vai pousar
        this.airTilt = damp(this.airTilt, this.grounded || this.swimming || this.ledge || posing ? 0 : 0.14, 3, dt);

        const lx = this.x;
        const headY = this.y + 1.15 + (this.swimming ? 0.25 : 0);
        const settled = this.grounded || this.swimming || this.inCannon;
        this._lookY = damp(this._lookY, headY, settled ? 9 : headY < this._lookY ? 12 : 3.2, dt);
        // com a lente encostada em Nico a folga encolhe junto, senão ele sai do quadro
        const slack = clamp(this.camK * this.camDist / CAMERA.distance, 0.12, 1);
        this._lookY = clamp(this._lookY, headY - 2.2 * slack, headY + 1.2 * slack);
        const ly = this._lookY;
        const lz = this.z;
        const dist = this.camDist;
        const phi = this.camPhi - this.airTilt;
        const ox = Math.sin(this.camYaw) * Math.sin(phi) * dist;
        const oy = Math.cos(phi) * dist + CAMERA.height - 1.15;
        const oz = Math.cos(this.camYaw) * Math.sin(phi) * dist;

        const clr = CAMERA.clearance;
        this._look.set(lx, ly, lz);
        const free = Math.max(0.16, freeReach(this._look, ox, oy, oz, 1, 18, world, blocksCamera));
        this.camK = free < this.camK ? free : damp(this.camK, free, 2.5, dt);
        const k = this.camK;

        let cx = lx + ox * k;
        let cy = ly + oy * k;
        let cz = lz + oz * k;
        const floor = world.cameraFloor(cx, cz) + clr;
        if (cy < floor) cy = floor;
        this._camPos.set(cx, cy, cz);
        camera.position.copy(this._camPos);
        camera.lookAt(this._look);
    }

    /** Aproxima a rotação `axis` de `obj` do alvo (amortecimento exponencial). */
    _j(obj, axis, target, dt, rate = 18) {
        obj.rotation[axis] = damp(obj.rotation[axis], target, rate, dt);
    }

    _animate(dt, mag, crouch) {
        const P = this.parts;
        this.animT += dt;
        const t = this.animT;
        this.squash = damp(this.squash, 1, 10, dt);
        const sp = Math.hypot(this.vx, this.vz);
        const run = clamp((sp - 2) / (PLAYER.run - 2), 0, 1);
        const moving = this.grounded && sp > 0.6 && mag > 0.08;

        // fase da passada: frequência cresce com a velocidade (passos mais longos ao correr)
        const prev = this.walkPhase;
        if (moving) this.walkPhase += dt * (5.2 + sp * 0.82);
        const ph = this.walkPhase;
        // um pé toca o chão a cada meia volta → poeira ao correr
        if (moving && run > 0.55 && Math.floor(ph / Math.PI) !== Math.floor(prev / Math.PI)) this.stepFlag = true;
        const s = Math.sin(ph);
        const c = Math.cos(ph);

        // ---- alvos (pose neutra)
        let hipY = 0.47;
        let lean = 0;        // inclinação do corpo (root.x)
        let spine = 0;       // tronco (hips.x)
        let twist = 0;       // giro do tronco (hips.y)
        let headX = 0;
        let headY = 0;
        let thL = 0, thR = 0, knL = 0, knR = 0, ftL = 0, ftR = 0;
        let shLx = 0, shRx = 0, shLz = -0.14, shRz = 0.14, elL = -0.18, elR = -0.18;
        let tiltX = 0;
        let tiltY = 0.62;
        let rate = 18;

        if (this.starPose > 0) {
            // "peguei!": braço direito no alto, esquerdo na cintura, pernas abertas
            shRz = 2.75; shRx = -0.2; elR = -0.1;
            shLz = -0.75; elL = -1.5;
            thL = -0.12; thR = 0.12;
            headX = -0.25;
        } else if (this.inCannon) {
            hipY = 0.3; thL = thR = -1.5; knL = knR = 2.1; spine = 0.4; shLx = shRx = -0.6; elL = elR = -1.2;
        } else if (this.swimming) {
            // nado de peito: corpo deitado, braços varrem, pernas batem
            const k = Math.sin(t * 5.2);
            tiltX = 1.12;
            headX = -0.85;
            shLx = shRx = -2.5 + k * 0.5;
            shLz = -0.5 - k * 0.55; shRz = 0.5 + k * 0.55;
            elL = elR = -0.35 - Math.max(0, -k) * 0.7;
            thL = k * 0.5; thR = -k * 0.5; knL = 0.35 + Math.max(0, k) * 0.5; knR = 0.35 + Math.max(0, -k) * 0.5;
            rate = 10;
        } else if (this.ledge) {
            // pendurado pelas mãos; ao subir, joelhos ao peito e apoio nos braços
            const k = this.ledge.climb;
            const sway = Math.sin(t * 2.6) * 0.08;
            shLx = shRx = -2.95 + k * 2.4; elL = elR = -0.15 - k * 0.5;
            thL = 0.12 + sway - k * 1.4; thR = -0.05 - sway - k * 1.1; knL = 0.3 + k * 1.3; knR = 0.45 + k;
            headX = -0.45 * (1 - k);
        } else if (this.onWall) {
            // de frente para a parede, mãos espalmadas e joelhos dobrados
            shLx = shRx = -1.95; shLz = -0.35; shRz = 0.35; elL = elR = -0.5;
            thL = -0.9; thR = -0.55; knL = 1.35; knR = 1.15; headX = -0.2;
        } else if (this.slideT > 0) {
            tiltX = 1.5; tiltY = 0.2;
            shLx = shRx = -2.8; shLz = -0.3; shRz = 0.3; elL = elR = -0.1;
            thL = 0.1; thR = -0.05; knL = 0.5; knR = 0.35; headX = -0.95;
        } else if (this.punchT > 0 || this.kickT > 0) {
            rate = 34;
            if (this.kickT > 0 || this.punchN === 2) {
                thR = -1.65; knR = 0.08; ftR = -0.2; thL = 0.25; knL = 0.35;
                spine = -0.28; shLx = 0.7; shRx = 0.5; shLz = -0.7; shRz = 0.7;
            } else {
                const right = this.punchN === 1;
                shRx = right ? -1.6 : 0.6; elR = right ? -0.04 : -1.7;
                shLx = right ? 0.6 : -1.6; elL = right ? -1.7 : -0.04;
                twist = right ? 0.55 : -0.55; lean = 0.12;
                thL = right ? -0.5 : 0.35; thR = right ? 0.35 : -0.5; knL = knR = 0.3;
            }
        } else if (this.diving) {
            tiltX = 1.25;
            shLx = shRx = -2.9; shLz = -0.2; shRz = 0.2; elL = elR = -0.05;
            thL = 0.12; thR = -0.08; knL = knR = 0.15; headX = -0.7;
        } else if (this.pounding) {
            // sentada no ar: joelhos ao peito, braços abertos
            thL = thR = -1.55; knL = knR = 1.1; spine = -0.15;
            shLz = -1.9; shRz = 1.9; elL = elR = -0.3; headX = 0.2;
        } else if (this.longJump && !this.grounded) {
            // Passada em extensão: abre os braços e recolhe as pernas para o pouso.
            const tuck = clamp(-this.vy / 9, 0, 1);
            tiltX = 0.36 - 0.24 * tuck;
            thL = -1.35; thR = 0.45 - tuck;
            knL = 0.32 + tuck; knR = 0.62 + 0.5 * tuck;
            shLz = -1.08; shRz = 1.08; shLx = shRx = 0.58;
            headX = -0.25;
        } else if (!this.grounded) {
            if (this.vy > 1.5) {
                // subida: punho direito no alto, joelho esquerdo puxado
                shRz = 2.6; shRx = -0.25; elR = -0.25;
                shLz = -0.7; shLx = 0.5; elL = -0.9;
                thL = -1.15; knL = 1.55; thR = 0.28; knR = 0.25; ftR = 0.5;
                spine = -0.08;
            } else {
                // queda: braços abertos balançando, pernas soltas
                const w = Math.sin(t * 14) * 0.12;
                shLz = -2.0 + w; shRz = 2.0 + w; elL = elR = -0.35;
                thL = -0.45 + w; thR = 0.15 - w; knL = 0.75; knR = 0.5;
                headX = 0.12;
            }
        } else if (this.skidT > 0) {
            // derrapando: corpo para trás, calcanhares cravados
            spine = -0.3; thL = -0.75; thR = -0.35; knL = 0.35; knR = 0.5; ftL = ftR = -0.35;
            shLz = -1.2; shRz = 1.2; elL = elR = -0.6; headX = 0.15;
        } else if (crouch) {
            // agachado (anda de cócoras se houver stick)
            hipY = 0.3;
            spine = 0.42;
            thL = -1.35 - s * 0.25 * mag; thR = -1.35 + s * 0.25 * mag;
            knL = knR = 2.05;
            ftL = ftR = -0.7;
            shLx = shRx = -0.55; elL = elR = -1.25;
            headX = -0.3;
        } else if (moving) {
            const A = 0.5 + run * 0.55;
            const K = 0.75 + run * 0.95;
            const B = 0.45 + run * 0.6;
            thL = -s * A - run * 0.12;
            thR = s * A - run * 0.12;
            knL = K * Math.max(0, c) + 0.12 + run * 0.2;
            knR = K * Math.max(0, -c) + 0.12 + run * 0.2;
            ftL = -thL * 0.35;
            ftR = -thR * 0.35;
            shLx = s * B; shRx = -s * B;
            elL = -(0.3 + run * 1.05) - Math.max(0, -s) * 0.3;
            elR = -(0.3 + run * 1.05) - Math.max(0, s) * 0.3;
            shLz = -0.14 - run * 0.1; shRz = 0.14 + run * 0.1;
            hipY = 0.47 - Math.abs(s) * (0.018 + run * 0.03) + run * 0.01;
            twist = s * (0.1 + run * 0.14);
            lean = 0.05 + run * 0.2;
            headX = -run * 0.12;
            headY = -twist * 0.7;
        } else {
            // parado: respira, olha em volta, balança o peso
            const b = Math.sin(t * 1.9);
            hipY = 0.47 + b * 0.006;
            spine = b * 0.012;
            shLz = -0.16 - b * 0.02; shRz = 0.16 + b * 0.02;
            elL = elR = -0.22;
            headY = Math.sin(t * 0.47) * 0.32 * Math.max(0, Math.sin(t * 0.21));
            headX = Math.sin(t * 0.33) * 0.05;
            thL = 0.03; thR = -0.03;
            rate = 9;
        }

        // ---- aplica
        const j = (o, a, v) => this._j(o, a, v, dt, rate);
        j(P.legL.hip, 'x', thL); j(P.legR.hip, 'x', thR);
        j(P.legL.knee, 'x', knL); j(P.legR.knee, 'x', knR);
        j(P.legL.foot, 'x', ftL); j(P.legR.foot, 'x', ftR);
        j(P.armL.shoulder, 'x', shLx); j(P.armR.shoulder, 'x', shRx);
        j(P.armL.shoulder, 'z', shLz); j(P.armR.shoulder, 'z', shRz);
        j(P.armL.elbow, 'x', elL); j(P.armR.elbow, 'x', elR);
        j(P.hips, 'x', spine); j(P.hips, 'y', twist);
        j(P.head, 'x', headX); j(P.head, 'y', headY);
        P.hips.position.y = damp(P.hips.position.y, hipY, 16, dt);

        // cambalhota: uma volta completa em flipTime s (triplo, de lado, para trás, pancada)
        P.tilt.position.y = damp(P.tilt.position.y, tiltY, 14, dt);
        if (this.flip > 0) {
            this.flip = this.grounded ? 0 : Math.max(0, this.flip - dt / this.flipTime);
            tiltX = (1 - this.flip) * Math.PI * 2 * this.flipDir;
            P.tilt.rotation.x = this.flip > 0 ? tiltX : 0;
        } else {
            P.tilt.rotation.x = damp(P.tilt.rotation.x, tiltX, 12, dt);
        }
        const width = 1 / Math.sqrt(this.squash);
        P.tilt.scale.set(width, this.squash, width);

        // piscar: fecha por ~0,11 s a cada 2–5 s
        this.blink -= dt;
        if (this.blink < -0.11) this.blink = 2 + Math.random() * 3;
        P.eyes.scale.y = damp(P.eyes.scale.y, this.blink < 0 ? 0.08 : 1, 40, dt);

        // inclinação: para a frente com a velocidade, rolagem para dentro da curva
        const turn = wrapPi(this.facing - this.yaw);
        this.bank = damp(this.bank, this.grounded ? clamp(turn * sp * 0.045, -0.4, 0.4) : 0, 8, dt);
        if (this.starPose > 0) {
            // duas voltas e para de frente para a câmera
            const spin = 1 - ease(clamp((STAR_POSE - this.starPose) / 0.9, 0, 1));
            this.root.rotation.y = this.yaw - spin * Math.PI * 4;
            this.root.rotation.x = damp(this.root.rotation.x, 0, 12, dt);
            this.root.rotation.z = damp(this.root.rotation.z, 0, 12, dt);
        } else {
            this.root.rotation.y = this.yaw;
            this.root.rotation.x = damp(this.root.rotation.x, lean + (this.hurtT > 0 ? -0.5 : 0), 10, dt);
            this.root.rotation.z = -this.bank;
        }

        this.lift = damp(this.lift, 0, 16, dt);

        // sombra: marca o ponto de pouso. Encolhe pouco e continua escura no alto,
        // porque é ela que diz se o pulo vai cair dentro da plataforma
        const world = this._world;
        if (world) {
            const g = world.groundAt(this.x, this.z, this.y + 0.05);
            const h = Math.max(0, this.y - g);
            const sh = P.shadow;
            sh.visible = !this.swimming && !this.inCannon && h < 24;
            sh.position.set(this.x, g + 0.035, this.z);
            sh.scale.setScalar(clamp(0.82 - h * 0.03, 0.55, 0.82));
            sh.material.opacity = clamp(0.95 - h * 0.03, 0.6, 0.95);
            // deita a sombra na encosta (só no terreno; plataformas são planas)
            if (Math.abs(g - world.groundAt(this.x, this.z, -100)) < 0.02) {
                world.normalAt(this.x, this.z, this._n);
                sh.quaternion.setFromUnitVectors(this._up, this._n);
            } else {
                sh.quaternion.identity();
            }
        }
    }

    sync() {
        this.root.position.set(this.x, this.y + this.lift, this.z);
    }

    celebrate() {
        Object.assign(this, STILL, { grounded: false });
        this.starPose = STAR_POSE;
        this.power = PLAYER.power;
        this.facing = this.yaw = this.camYaw;
    }
}
