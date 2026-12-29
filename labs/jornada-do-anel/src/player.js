/**
 * Controlador em terceira pessoa do portador (halfling de ~1,1 m): movimento
 * relativo à câmera, pulo, degraus, colisão cilíndrica e animação ligada ao
 * estado. Constantes e fórmulas em config.js (PLAYER).
 *
 * Resumo das regras (unidades SI):
 *   direção      resposta contínua do analógico e velocidade limitada na diagonal
 *   aceleração   v ← v + (alvo − v)·(1 − e^(−k·dt)), inclusive ao frear e inverter
 *   esquiva      impulso na direção pedida, livre de dano por 220 ms
 *   pulo         v₀ = √(2·g·h); g↓ = 1,55·g na descida; soltar cedo: vy × 0,45
 *                coyote 0,1 s · buffer 0,12 s · terminal 16 m/s
 *   degraus      anda para (x,z) só se chão_novo − pés ≤ 0,5 m (acima disso é parede:
 *                pulando, os pés sobem e a beirada passa a caber)
 *   golpe        dois cortes rápidos e um giro, ou golpe forte independente
 *   dano         invulnerável por 1,4 s depois de cada golpe sofrido
 */

import * as THREE from 'three';
import { PLAYER, CAMERA } from './config.js?v=43';
import { clamp, damp } from '../../shared/gfx/core.js';
import { makeAragorn, makeArwen, makeBearer, makeDwarf, makeIsildur, makeWizard, turnTo } from './actors.js?v=43';
import { aimAtEnemy, makeBow, makeLegolas, poseBow } from './archery.js?v=43';
import { makeStaff } from './ch-shire.js?v=43';

// Duração, instante de contato e alcance em metros. Um toque antecipa
// o próximo corte durante os últimos 180 ms. Segurar mantém a sequência.
const CUTS = [
    null,
    { time: .31, contact: .10, reach: 2.18 },
    { time: .32, contact: .11, reach: 2.28 },
    { time: .47, contact: .18, reach: 2.56 },
    { time: .52, contact: .23, reach: 2.4 },
    { time: .52, contact: .24 },
    { time: .86, contact: .48 }
];
/** tempo de "aterrissagem pesada" (s) depois de cair com |vy| > 7 m/s */
const LAND_TIME = 0.2;

export class Player {
    constructor(scene) {
        this.cast = { bearer: makeBearer(2) };
        this.hero = this.cast.bearer;
        this.root = this.hero.object;
        scene.add(this.root);

        this.x = 0;
        this.y = 0;
        this.z = 0;
        this.vx = 0;
        this.vz = 0;
        this.vy = 0;
        this.yaw = 0;
        this.facing = 0;
        this.speed = 0;
        this.grounded = true;
        this.health = 3;
        this.maxHealth = 3;
        this.invuln = 0;
        this.hasRing = false;
        this.attackT = this.attackBuffer = 0;
        this.struck = true;
        this.hurtT = 0;
        this.footTimer = 0;
        this.alive = true;
        this.moving = false;
        this.sprinting = false;
        /** pedindo movimento (para detectar "preso") */
        this.wantsMove = false;
        this.coyoteT = 0;
        this.bufferT = 0;
        this.jumping = false;
        this.airT = 0;
        this.landT = 0;
        this.pose = null; // 'sit' | 'die' | null — poses de cena
        this.poseT = 0;
        this.camYaw = 0;
        this.camPitch = CAMERA.defaultPitch;
        this.camDist = CAMERA.distance;
        this.state = { mode: 'idle', speed: 0, upper: undefined, upperPhase: 0, upperAmount: 1, phase: undefined, blend: 0.16 };
        this.info = { footstep: false, attacking: false, strike: false, moving: false, jump: false, land: false };
        this.trample = { x: 0, y: 0, z: 0, radius: 0.7 };
        this.armed = null;
        this.bow = null;
        this.shield = false;
        this.guardAge = Infinity;
        this.guarding = false;
        this.bowTarget = null;
        this.lookTarget = new THREE.Vector3();
    }

    get cameraHeight() {
        return Math.max(CAMERA.pivotY, this.hero.eyeHeight * .88);
    }

    /** Troca o corpo e o figurino preservando o mesmo controlador. */
    wear(name = 'bearer') {
        const create = { bearer: makeBearer, isildur: makeIsildur, legolas: makeLegolas,
            aragorn: makeAragorn, arwen: makeArwen, gimli: makeDwarf, gandalf: makeWizard };
        this.cast[name] ??= (create[name] || makeBearer)(2);
        if (this.hero === this.cast[name]) return;
        const scene = this.root.parent;
        this.root.removeFromParent();
        this.hero = this.cast[name];
        this.root = this.hero.object;
        scene.add(this.root);
        this.armed = null;
        this.bow = null;
    }

    /**
     * Itens por capítulo. `drawn`: espada na mão (capítulos de perigo) ou nas costas.
     * `lantern`: lanterna pendurada no cinto (a luz é do capítulo).
     */
    async equip({ drawn = false, lantern = false, bow = false, shield = false, weapon = 'sword',
        unarmed = false, staff = false, magicGuard = false } = {}) {
        const key = `${drawn}:${lantern}:${bow}:${shield}:${weapon}:${unarmed}:${staff}:${magicGuard}`;
        if (this.armed === key) return;
        this.armed = key;
        this.shield = shield;
        if (bow) {
            this.archerGear ??= makeBow(this.hero);
            this.bow = this.archerGear;
            return;
        }
        for (const socket of ['handR', 'handL', 'back', 'hipR']) this.hero.detach(socket);
        if (staff) {
            this.staff ??= makeStaff();
            this.staff.scale.setScalar(1);
            this.hero.attach('handR', this.staff, { position: [0, -.84, 0] });
            return;
        }
        const arm = weapon === 'sword' ? { item: 'sword',
            load: { height: this.hero === this.cast.bearer ? .66 : 1.13 } } : weapon;
        await this.hero.equip({
            ...(!unarmed ? { [drawn ? 'handR' : 'back']: arm } : {}),
            ...(shield && !magicGuard ? { handL: 'shield' } : {}),
            ...(lantern ? { hipR: 'lantern' } : {})
        });
    }

    spawn(x, z, yaw, heightAt) {
        this.x = x;
        this.z = z;
        this.y = heightAt(x, z);
        this.yaw = yaw;
        this.facing = yaw;
        this.camYaw = yaw + Math.PI;
        this.camPitch = CAMERA.defaultPitch;
        this.health = this.maxHealth;
        this.alive = true;
        this.pose = null;
        this.root.visible = true;
        this.hero.lookAt(null);
        this.stop();
        this.sync();
        this.hero.update(0.016, this.state);
    }

    /** Zera velocidades, pulo e golpe (respawn, cena, teleporte). */
    stop() {
        this.vx = this.vz = this.vy = 0;
        this.speed = 0;
        this.grounded = true;
        this.jumping = this.jumpAnim = false;
        this.coyoteT = this.bufferT = this.airT = this.landT = 0;
        this.invuln = 0;
        this.attackT = this.attackBuffer = this.footTimer = 0;
        this.step = this.linkT = this.dodgeT = this.dodgeCooldown = 0;
        this.heavy = this.inCombat = false;
        this.bowTarget = null;
        this.guardAge = Infinity;
        this.guarding = false;
        this.hurtT = 0;
        this.struck = true;
        this.moving = this.sprinting = this.wantsMove = false;
    }

    setHasRing(v) {
        this.hasRing = v;
    }

    hurt(amount = 1) {
        if (this.invuln > 0 || this.dodgeT > 0 || !this.alive) return false;
        this.health -= amount;
        this.invuln = PLAYER.invuln;
        this.hurtT = 0.4;
        if (this.health <= 0) {
            this.health = 0;
            this.alive = false;
            this.setPose('die');
        }
        return true;
    }

    setPose(p) {
        this.pose = p;
        this.poseT = 0;
    }

    /**
     * Pode ocupar (x, z)? Colisor cilíndrico + regra do degrau: o chão de lá não
     * pode estar mais de `stepUp` acima dos pés (`ref`).
     */
    _free(world, x, z, ref) {
        if (world.blockedAt(x, z, PLAYER.radius)) return false;
        return world.heightAt(x, z) - ref <= PLAYER.stepUp;
    }

    /**
     * @returns {{footstep: boolean, attacking: boolean, strike: boolean, moving: boolean, jump: boolean, land: boolean}}
     */
    update(dt, input, world) {
        this.terrainHeight = world.heightAt;
        const info = this.info;
        info.dodge = info.footstep = info.attacking = info.strike = info.jump = info.land = false;
        this.invuln = Math.max(0, this.invuln - dt);
        this.hurtT = Math.max(0, this.hurtT - dt);
        this.landT = Math.max(0, this.landT - dt);
        this.dodgeT = Math.max(0, this.dodgeT - dt);
        this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
        this.linkT = Math.max(0, this.linkT - dt);
        const defending = this.shield && input.guardHeld && this.alive && this.grounded
            && !this.pose && !this.attackT && !this.dodgeT;
        this.guardAge = defending ? (this.guarding ? this.guardAge + dt : 0) : Infinity;
        this.guarding = Boolean(defending);
        const heavy = input.consumeHeavy?.();
        const attack = input.consumeAttack();
        if (heavy || attack) {
            this.attackBuffer = .18;
            this.heavy = !!heavy;
        } else this.attackBuffer = Math.max(0, this.attackBuffer - dt);

        // ---- intenção (relativa à câmera) ----
        const move = input.move;
        let mx = move.x;
        let mz = move.z;
        let len = Math.hypot(mx, mz);
        if (len > 1) {
            mx /= len;
            mz /= len;
            len = 1;
        }
        const active = len > 0.12 && !this.pose && this.alive;
        this.wantsMove = active && len > 0.3;
        let top = 0;
        if (active) {
            if (move.sprint) top = PLAYER.sprint * Math.max(0.6, len);
            else top = PLAYER.jog * ((len - .12) / .88);
            if (world.pace) top *= world.pace(this.x, this.z); // gelo e outros pisos rápidos
            if (this.landT > 0) top *= 0.45; // recompõe a postura depois de uma queda alta
            if (this.guarding) top *= .49;
            if (this.attackT > 0 && this.grounded) top *= this.step === 4 || this.bow ? .62 : .84;
        }
        const sin = Math.sin(this.camYaw);
        const cos = Math.cos(this.camYaw);
        // frente da câmera no XZ (do portador para longe da câmera) e direita da tela
        const dx = active ? (-sin * mz + cos * mx) / len : 0;
        const dz = active ? (-cos * mz - sin * mx) / len : 0;
        // A esquiva cancela um ataque, mas nunca atravessa uma parede.
        // Parado, recua na direção oposta ao olhar. Recarga de 0,62 s.
        if (input.consumeDodge?.() && !this.pose && this.alive && this.grounded && !this.dodgeCooldown) {
            this.dodgeT = .22;
            this.dodgeCooldown = .62;
            this.vx = (active ? dx : -Math.sin(this.yaw)) * 10;
            this.vz = (active ? dz : -Math.cos(this.yaw)) * 10;
            this.attackT = this.attackBuffer = 0;
            this.guarding = false;
            this.guardAge = Infinity;
            info.dodge = true;
        }
        const tvx = dx * top;
        const tvz = dz * top;

        // ---- aceleração exponencial ----
        let k;
        if (!active) k = PLAYER.decel;
        else if (this.vx * tvx + this.vz * tvz < 0) k = PLAYER.reverse;
        else k = PLAYER.accel;
        if (!this.grounded) k *= PLAYER.airControl;
        if (this.dodgeT <= 0) {
            this.vx = damp(this.vx, tvx, k, dt);
            this.vz = damp(this.vz, tvz, k, dt);
        }
        const requested = Math.hypot(this.vx, this.vz);

        // giro do corpo: mais rápido parado, arco mais aberto em corrida
        if (active) this.facing = Math.atan2(dx, dz);
        // Assistência curta só durante o golpe. O corpo mira o inimigo
        // mais próximo sem alterar o deslocamento, inclusive no analógico.
        this.inCombat = world.goblins?.some(g => g.alive && Math.hypot(g.x - this.x, g.z - this.z) < 5);
        if (this.bow) {
            this.bowTarget = aimAtEnemy(world, this);
            if (this.attackT > 0 || this.attackBuffer || input.attackHeld) {
                this.facing = this.bowTarget
                    ? Math.atan2(this.bowTarget.x - this.x, this.bowTarget.z - this.z)
                    : this.camYaw + Math.PI;
            }
        } else if (this.inCombat && (this.guarding || this.attackT > 0 || this.attackBuffer || input.attackHeld)) {
            let reach = this.guarding ? 5 : 2.8;
            for (const enemy of world.goblins) {
                if (!enemy.alive) continue;
                const d = Math.hypot(enemy.x - this.x, enemy.z - this.z);
                if (d >= reach) continue;
                reach = d;
                this.facing = Math.atan2(enemy.x - this.x, enemy.z - this.z);
            }
        }
        const turn = PLAYER.turnSlow + (PLAYER.turnFast - PLAYER.turnSlow) * clamp(requested / PLAYER.sprint, 0, 1);
        this.yaw = turnTo(this.yaw, this.facing, 1 - Math.exp(-turn * (this.grounded ? 1 : .75) * dt));

        // ---- pulo: coyote + buffer + altura variável ----
        if (this.grounded) this.coyoteT = PLAYER.coyote;
        else this.coyoteT = Math.max(0, this.coyoteT - dt);
        if (input.consumeJump()) this.bufferT = PLAYER.jumpBuffer;
        else this.bufferT = Math.max(0, this.bufferT - dt);
        if (this.bufferT > 0 && this.coyoteT > 0 && !this.pose && this.alive && this.landT < 0.08) {
            this.vy = Math.sqrt(2 * PLAYER.gravity * PLAYER.jumpHeight);
            this.grounded = false;
            this.jumping = true;
            this.coyoteT = this.bufferT = 0;
            this.airT = 0;
            info.jump = true;
            this.jumpAnim = true;
        }
        if (this.jumping && this.vy > 0 && !input.jumpHeld) {
            this.vy *= PLAYER.jumpCut; // soltou cedo: pulo baixinho
            this.jumping = false;
        }
        if (this.vy <= 0) this.jumping = false;

        // ---- horizontal: eixo a eixo (desliza ao longo de paredes) ----
        const b = world.bounds;
        const px = this.x;
        const pz = this.z;
        const hereG = world.heightAt(this.x, this.z);
        const ref = this.grounded ? Math.max(this.y, hereG) : this.y;
        const nx = clamp(this.x + this.vx * dt, b.minX, b.maxX);
        const nz = clamp(this.z + this.vz * dt, b.minZ, b.maxZ);
        // Desliza pela tangente da árvore/coluna em vez de frear nos dois
        // eixos. O teste normal de terreno ainda protege degraus e paredes.
        let sx = nx, sz = nz;
        if (world.colliders && world.blockedAt(nx, nz, PLAYER.radius)) {
            for (const c of world.colliders) {
                const rx = sx - c.x, rz = sz - c.z, radius = PLAYER.radius + c.r;
                const d = Math.hypot(rx, rz);
                if (d >= radius || d < .001) continue;
                sx = clamp(c.x + rx * (radius + .001) / d, b.minX, b.maxX);
                sz = clamp(c.z + rz * (radius + .001) / d, b.minZ, b.maxZ);
            }
        }
        if ((sx !== nx || sz !== nz) && this._free(world, sx, sz, ref)) {
            this.x = sx;
            this.z = sz;
        } else {
            if (nx !== this.x) {
                if (this._free(world, nx, this.z, ref)) this.x = nx;
                else this.vx *= 0.2;
            }
            if (nz !== this.z) {
                if (this._free(world, this.x, nz, ref)) this.z = nz;
                else this.vz *= 0.2;
            }
        }

        // Passos, corrida e recentralização seguem o deslocamento efetivo.
        // Assim, segurar o direcional contra uma parede não produz passos.
        const moved = Math.hypot(this.x - px, this.z - pz);
        const speed = moved / Math.max(dt, 1e-4);
        this.speed = speed;
        this.moving = speed > 0.3;
        this.sprinting = this.moving && move.sprint && speed > PLAYER.jog + 0.4;

        // ---- vertical ----
        const wasGrounded = this.grounded;
        const ground = world.heightAt(this.x, this.z);
        const g = this.vy > 0 ? PLAYER.gravity : PLAYER.gravity * PLAYER.fallGravity;
        this.vy = Math.max(this.vy - g * dt, -PLAYER.terminal);
        this.y += this.vy * dt;
        if (this.y <= ground) {
            if (!wasGrounded) {
                // aterrissou: impacto alto = postura pesada curta + passo audível
                if (this.vy < -7) this.landT = LAND_TIME;
                if (this.vy < -3) info.land = true;
            }
            // degrau: sobe suave (pés não "teleportam" 0,5 m num quadro)
            this.y = ground - this.y > 0.03 && wasGrounded ? Math.min(ground, damp(this.y, ground, 28, dt)) : ground;
            this.vy = 0;
            this.grounded = true;
            this.airT = 0;
            this.jumpAnim = false;
        } else if (wasGrounded && this.vy <= 0 && this.y - ground <= PLAYER.snapDown) {
            // descida de rampa/degrau: cola no chão em vez de "quicar"
            this.y = ground;
            this.vy = 0;
            this.grounded = true;
        } else {
            this.grounded = false;
            this.airT += dt;
        }

        // O instante do impacto independe da taxa de quadros.
        if (this.attackT > 0) {
            this.attackT = Math.max(0, this.attackT - dt);
            const cut = CUTS[this.step];
            if (!this.struck && cut.time - this.attackT >= cut.contact) {
                this.struck = true;
                info.strike = true;
            }
        }
        if (!this.pose && this.alive && !this.dodgeT && !this.attackT && !this.guarding && (this.attackBuffer || input.attackHeld)) {
            const heavyCut = this.attackBuffer && this.heavy;
            if (this.bow) this.step = heavyCut ? 6 : 5;
            else this.step = heavyCut ? 4 : (this.linkT && this.step < 3 ? this.step + 1 : 1);
            this.attackBuffer = 0;
            this.attackT = CUTS[this.step].time;
            this.linkT = this.attackT + .35;
            this.struck = false;
            info.attacking = true;
        }

        if (this.moving && this.grounded) this.footTimer += moved;
        else if (!this.moving) this.footTimer = 0;

        this.animate(dt, speed);
        this.root.visible = this.invuln <= 0 || !this.alive || Math.sin(this.invuln * 28) > -0.2;
        this.sync();

        // passo a cada ~0,9 m (passada do halfling)
        info.footstep = this.footTimer > 0.9 && this.grounded;
        if (info.footstep) this.footTimer -= 0.9;
        info.moving = this.moving;
        return info;
    }

    /** Liga o estado de jogo ao herói (mistura de modos é do kit). */
    animate(dt, speed = 0) {
        const st = this.state;
        st.upper = undefined;
        st.phase = undefined;
        if (this.pose) {
            this.poseT += dt;
            st.mode = this.pose;
            st.speed = 0;
            if (this.pose === 'die') st.phase = Math.min(1, this.poseT / 1.2);
        } else {
            if (!this.grounded && this.jumpAnim && this.airT < 0.9) {
                // no ar depois de pular: 0,42 impulso → 0,78 pronto para aterrissar
                st.mode = 'jump';
                st.phase = this.vy > 0 ? 0.42 + 0.2 * clamp(this.airT / 0.25, 0, 1) : 0.62 + 0.16 * clamp(-this.vy / 6, 0, 1);
            } else if (!this.grounded && this.vy < -4) st.mode = 'fall';
            else if (this.landT > 0) {
                st.mode = 'jump';
                st.phase = 0.8 + 0.2 * (1 - this.landT / LAND_TIME);
            } else if (speed > PLAYER.jog + 0.3) st.mode = 'run';
            else if (speed > 0.25) st.mode = speed > PLAYER.walk + 0.5 ? 'run' : 'walk';
            else st.mode = 'idle';
            st.speed = Math.min(5.3, speed);
            if (this.dodgeT) {
                st.upper = 'block';
                st.upperAmount = .72;
            } else if (this.guarding) {
                st.upper = 'block';
                st.upperAmount = 1;
            } else if (this.attackT > 0 && !this.bow) {
                st.upper = 'attack';
                st.upperPhase = 1 - this.attackT / CUTS[this.step].time;
                st.upperAmount = 1;
            } else if (this.hurtT > 0) {
                st.upper = 'hit';
                st.upperPhase = 1 - this.hurtT / 0.4;
                st.upperAmount = 1;
            }
        }
        st.groundFn = this.grounded ? this.terrainHeight : null;
        if (this.shield) this.hero.guardL = this.guarding;
        this.hero.update(dt, st);
        if (this.bow) {
            const cut = CUTS[this.step];
            const elapsed = this.attackT > 0 ? cut.time - this.attackT : 0;
            const draw = clamp(elapsed / (cut?.contact || 1), 0, 1) * (this.struck ? 0 : 1);
            const recovery = !this.struck || !elapsed ? 1 : this.attackT / (cut.time - cut.contact);
            const lift = this.dodgeT ? 0 : Math.min(1, elapsed / .12) * recovery;
            poseBow(this.hero, this.bow, lift, draw, -.75 * (1 - lift));
        }
    }

    sync() {
        this.root.position.set(this.x, this.y, this.z);
        const spin = this.step === 3 && this.attackT ? 2 * Math.PI * (1 - this.attackT / CUTS[3].time) : 0;
        this.root.rotation.y = this.yaw + spin;
        this.trample.x = this.x;
        this.trample.y = this.y;
        this.trample.z = this.z;
    }

    /**
     * Posição desejada da câmera (antes da colisão) em órbita do pivô.
     * `pivot` (opcional) = ponto suavizado que a câmera segue; padrão = cabeça do portador.
     */
    cameraPosition(target, dist = this.camDist, pivot = null) {
        const cp = this.camPitch;
        const cy = this.camYaw;
        const px = pivot ? pivot.x : this.x;
        const py = pivot ? pivot.y : this.y + CAMERA.pivotY;
        const pz = pivot ? pivot.z : this.z;
        target.set(
            px + Math.sin(cy) * Math.cos(cp) * dist,
            py + Math.sin(cp) * dist,
            pz + Math.cos(cy) * Math.cos(cp) * dist
        );
        return target;
    }

    lookAt(target) {
        target.set(this.x, this.y + CAMERA.pivotY, this.z);
        return target;
    }

    attackHit(npcs, range = CUTS[this.step]?.reach || 2.18) {
        const hits = [];
        const fx = Math.sin(this.yaw);
        const fz = Math.cos(this.yaw);
        for (const n of npcs) {
            if (!n.alive) continue;
            const dx = n.x - this.x;
            const dz = n.z - this.z;
            const d = Math.hypot(dx, dz);
            if (d > range) continue;
            const dot = (dx * fx + dz * fz) / (d || 1);
            if (this.step === 3 || d < .45 || dot > .08) hits.push(n);
        }
        return hits;
    }
}
