/** Aragorn enfrenta Lurtz entre a escadaria e o cais do Anduin. */
import * as THREE from 'three';
import { poseHero } from '../../shared/gfx/hero.js';
import { addAmbient, addFire, lightShaft, makePage, own } from './world.js?v=45';
import { addBrazier, block, column, trs } from './build.js?v=41';
import { GoblinAI, turnTo } from './actors.js?v=45';
import { addAnduinPier, createAmonHen } from './amon-hen.js?v=45';
import { armCaptain, makeBoromir, makeUruk } from './amon-cast.js?v=45';

const ATTACKS = [
    { name: 'Corte diagonal', windup: .91, reach: 2.58, arc: .15, recovery: 1.46, lunge: .36 },
    { name: 'Estocada', windup: 1.17, reach: 2.85, arc: .65, recovery: 1.68, lunge: .9 },
    { name: 'Varrida', windup: 1.42, reach: 2.78, arc: -.55, recovery: 2.02, lunge: .22, unblockable: true }
];
const ARENA = { minX: -10.4, maxX: 8.8, minZ: -.8, maxZ: 12.5 };
const LAST_STAND = { x: -8.9, z: 5.5 };
const FACING_THRESHOLD = -.12;
const PARRY_WINDOW = .36;
const PARRY_RECOVERY = 2.56;

function bladeSignal(world) {
    const material = new THREE.MeshBasicMaterial({
        color: 0xf5b36b, transparent: true, opacity: .25, depthWrite: false, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.visible = false;
    mesh.rotation.x = -Math.PI * .5;
    mesh.userData.own = true;
    world.group.add(mesh);
    world.disposers.push(() => material.dispose());
    return mesh;
}

class Lurtz extends GoblinAI {
    constructor(hero, x, z, world) {
        super(hero, x, z, { big: true, hp: 9, speed: 2.75, heightAt: world.heightAt });
        this.name = 'Lurtz';
        this.active = false;
        this.alive = true;
        this.solo = true;
        this.maxHp = this.hp;
        this.mode = 'chase';
        this.sequence = 0;
        this.feedback = null;
        this.lastDeflect = 0;
        this.attackName = '';
        this.unblockable = false;
        this.parried = false;
        this.windupSignal = bladeSignal(world);
        this.yaw = this.group.rotation.y = -2.53;
    }

    enter(mode, duration = 0) {
        this.mode = mode;
        this.t = 0;
        this.duration = duration;
        this.windupSignal.visible = mode === 'windup';
        if (mode === 'windup') {
            this.windupSignal.geometry.dispose();
            const arc = Math.acos(this.attack.arc);
            this.windupSignal.geometry = new THREE.RingGeometry(this.attack.reach - .055, this.attack.reach, 32, 1,
                -Math.PI / 2 - arc, 2 * arc);
            this.windupSignal.material.color.setHex(this.unblockable ? 0xf25c3d : 0xf5b36b);
        }
    }

    get cue() {
        if (this.mode === 'windup') return this.unblockable ? 'Varrida · esquive' : `${this.attackName} · defenda`;
        if (this.mode === 'recover') return 'Guarda aberta · contra-ataque';
        return 'Espere a abertura';
    }

    /** Acertar a guarda avisa por que o golpe ricocheteou. A janela após
     * defender, desviar ou aparar é o único momento em que a lâmina entra. */
    hit() {
        if (!this.alive) return false;
        if (this.mode !== 'recover') {
            if (this.lastDeflect <= 0) {
                this.feedback = { hit: true, message: 'A lâmina bateu no escudo. Espere o contra-ataque.' };
                this.lastDeflect = 1.4;
            }
            return false;
        }
        this.hp = Math.max(0, this.hp - 1);
        if (this.hp > 0) return false;
        this.alive = this.active = false;
        this.enter('dead');
        return true;
    }

    update(dt, player, world) {
        if (!this.alive) return super.update(dt, player, world);
        this.t += dt;
        this.lastDeflect -= dt;
        this.active = player.alive;
        const dx = player.x - this.x;
        const dz = player.z - this.z;
        const distance = Math.hypot(dx, dz);
        const toward = Math.atan2(dx, dz);
        const state = this.state;
        state.mode = 'block';
        state.speed = 0;
        state.phase = undefined;

        if (this.mode === 'recover' && this.t >= this.duration) this.enter('chase');
        if (this.mode === 'chase') {
            this.attack = ATTACKS[this.sequence % ATTACKS.length];
            const reach = this.attack.reach + this.attack.lunge;
            this.yaw = turnTo(this.yaw, toward, 1 - Math.exp(-9 * dt));
            if (distance < reach - .55 && this.t > .28) {
                this.attackName = this.attack.name;
                this.unblockable = Boolean(this.attack.unblockable);
                this.parried = false;
                this.lungeRemaining = this.attack.lunge;
                this.enter('windup', this.attack.windup);
            } else if (distance > 1.65) {
                const advance = Math.min(this.speed * dt, Math.max(0, distance - 1.65));
                if (this.move(world, advance)) {
                    state.mode = 'run';
                    state.speed = this.speed;
                }
            }
        }

        if (this.mode === 'windup') {
            const p = Math.min(1, this.t / this.duration);
            if (p < .64) this.yaw = turnTo(this.yaw, toward, 1 - Math.exp(-7 * dt));
            const travel = p < .72 ? 0 : Math.min(this.lungeRemaining, dt * this.attack.lunge / (.27 * this.duration));
            this.move(world, travel);
            this.lungeRemaining -= travel;
            state.mode = 'attack';
            state.phase = p < .77 ? .31 * p / .77 : .31 + .24 * (p - .77) / .23;
            this.windupSignal.material.opacity = .22 + .45 * p;
            this.windupSignal.rotation.z = this.yaw;
            this.windupSignal.position.set(this.x, world.heightAt(this.x, this.z) + .043, this.z);
            if (p === 1) {
                const recovery = this.connect(player, world);
                this.sequence++;
                this.enter('recover', recovery);
            }
        } else if (this.mode === 'recover') {
            const recoil = this.parried && this.t < .48;
            state.mode = recoil ? 'hit' : 'attack';
            state.phase = recoil ? this.t / .48 : .55 + .45 * Math.min(1, this.t / this.duration);
        }

        this.group.position.set(this.x, world.heightAt(this.x, this.z), this.z);
        this.group.rotation.y = this.yaw;
        this.hero.lookAt(this.look.set(player.x, player.y + 1.45, player.z));
        this.hero.update(dt, state);
        return null;
    }

    move(world, travel) {
        if (travel <= 0) return false;
        const x = THREE.MathUtils.clamp(this.x + Math.sin(this.yaw) * travel, ARENA.minX, ARENA.maxX);
        const z = THREE.MathUtils.clamp(this.z + Math.cos(this.yaw) * travel, ARENA.minZ, ARENA.maxZ);
        if (world.blockedAt(x, z, .36)) return false;
        this.x = x;
        this.z = z;
        return true;
    }

    /** Produto escalar entre o eixo do ataque e o vetor ao alvo testa o arco
     * da espada. Para aparar, o personagem precisa encarar a origem do golpe
     * e ter levantado o escudo nos últimos 360 ms. A varrida exige esquiva. */
    connect(player, world) {
        const dx = player.x - this.x;
        const dz = player.z - this.z;
        const distance = Math.hypot(dx, dz);
        const forward = Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz;
        const clearance = player.y - world.heightAt(player.x, player.z);
        const recovery = this.attack.recovery;
        if (distance > this.attack.reach || forward < distance * this.attack.arc || player.dodgeT > 0
            || (this.unblockable && clearance > .25)) return recovery;
        const shield = -(Math.sin(player.yaw) * dx + Math.cos(player.yaw) * dz) > distance * FACING_THRESHOLD;
        if (!this.unblockable && player.guarding && shield) {
            this.parried = player.guardAge <= PARRY_WINDOW;
            this.feedback = this.parried
                ? { reward: 35, hit: true, message: 'Defesa perfeita. A guarda de Lurtz abriu.' }
                : { hit: true, message: 'Golpe bloqueado. Contra-ataque agora.' };
            return this.parried ? PARRY_RECOVERY : recovery;
        }
        this.feedback = { damage: true };
        return recovery;
    }
}

function ringOfStones(world, batch) {
    for (let i = 0; i < 15; i++) {
        const theta = i * Math.PI * 2 / 15;
        const x = -1.9 + 6.8 * Math.cos(theta);
        const z = 6.3 + 6.3 * Math.sin(theta);
        const y = world.ground(x, z);
        batch.add(i % 2 ? 'slateDark' : 'mossStone', block(2.12, .15, .77, .06),
            trs(x, y - .08, z, -theta - Math.PI / 2), i % 3 ? 0xa8a394 : 0x827e6f);
        if (i % 4 === 0 && i !== 12) {
            batch.add('mossStone', column({ height: 1.18 + .19 * i, radius: .43, broken: .7, seed: i + 3 }),
                trs(x, y - .11, z), 0xc4ba9d);
            world.addCollider(x, z, .58, { top: 1.35 + .19 * i });
        }
    }
    for (const [x, z, yaw, height] of [[-8.1, 9.4, .4, 1.25], [7, 6.7, .7, 1.38], [2.5, 10.2, -.6, .8]]) {
        world.prop('rock_moss_set_01', x, z, { ry: yaw, height, collider: height * .46, top: height, block: true });
    }
    world.prop('tree_stump_01', -5.8, 10.8, { ry: 1.2, height: 1.1, collider: .54, top: 1.1 });
    world.prop('marble_bust_01', 5.5, 11.8, { ry: -1.9, height: 1.44, collider: .40, top: 1.44 });
    world.prop('fern_02', -6.8, 7.5, { ry: .83, height: .61, shadow: false });
    world.prop('fern_02', 6.8, 5.6, { ry: -.42, height: .7, shadow: false });
    for (const [x, z] of [[5.85, 12.6], [-7.15, 9.55]]) {
        const y = world.heightAt(x, z);
        addBrazier(batch, trs(x, y, z), { h: 1.07 });
        addFire(world, x, y + 1.07, z, { size: .88, intensity: 13 });
    }
}

export function buildLurtz(ctx) {
    const { world, batch, water } = createAmonHen(ctx);
    world.look = 'aragorn';
    world.gear = { drawn: true, shield: true };
    world.spawn = { x: -7.25, z: -.15, yaw: .58 };
    world.spawnPitch = .10;
    world.overview.set(-4.7, 2.9, -8.4);
    world.overviewLook.set(-3.1, 1.15, 6.25);

    const captain = makeUruk(world, 5, true);
    armCaptain(captain, world);
    world.disposers.push(() => captain.dispose());
    const duel = new Lurtz(captain, -3.55, 5.35, world);
    world.duel = duel;
    world.goblins.push(duel);
    world.group.add(duel.group);
    const duelGoal = { name: 'Lurtz', x: duel.x, z: duel.z, r: 2 };
    world.goalItem = duelGoal;

    const boromir = makeBoromir(world.low ? 1 : 2);
    boromir.object.position.set(LAST_STAND.x, world.heightAt(LAST_STAND.x, LAST_STAND.z), LAST_STAND.z);
    boromir.object.rotation.y = 1.3;
    poseHero(boromir, 'die', 1);
    world.group.add(boromir.object);
    world.disposers.push(() => boromir.dispose());
    world.pending.push(boromir.equip({ handR: 'sword' }));
    const conversation = world.addInteract({
        x: LAST_STAND.x + .8, z: LAST_STAND.z, id: 'boromir', r: 2.5, kind: 'talk',
        name: 'Boromir', speaker: 'Boromir', label: 'Falar com Boromir', done: true,
        lines: [
            'Frodo se foi para a margem. Merry e Pippin chamaram os Uruk-hai para cima deles.',
            'Eu pensei que o Anel pudesse proteger Gondor. Agora vejo o que ele fez comigo.',
            'Quando voltar à nossa cidade, diga que lutei por ela até o fim.'
        ]
    });

    world.exit = world.addInteract({
        x: 0, z: 23.9, r: 2.2, id: 'boats', kind: 'goal', name: 'Embarcadouro',
        label: 'Ver a partida de Frodo e Sam', done: true
    });
    world.goal = world.exit.id;
    const signal = lightShaft(7.2, .78, 0xf6cc7a);
    signal.position.set(0, .21, 23.9);
    signal.visible = false;
    world.group.add(signal);
    world.disposers.push(() => signal.material.dispose());
    let freed = false;
    world.play = () => {
        if (duel.alive) {
            duelGoal.x = duel.x;
            duelGoal.z = duel.z;
            const feedback = duel.feedback;
            duel.feedback = null;
            return feedback;
        }
        if (!freed) {
            freed = true;
            conversation.done = false;
            world.goalItem = conversation;
            return { reward: 120, heal: 1, message: 'Lurtz caiu. Boromir ainda respira.', objective: 'Fale com Boromir junto à escadaria.' };
        }
        if (conversation.done && world.exit.done && !world.departure.started) {
            world.exit.done = false;
            world.goalItem = world.exit;
            signal.visible = true;
            return { message: 'Frodo e Sam estão no cais.', objective: 'Vá ao Anduin para ver a partida.' };
        }
    };
    ringOfStones(world, batch);
    addAnduinPier(world, batch, water);
    world.group.add(own(batch.build({ name: 'Círculo de pedra do duelo' })));
    addAmbient(world, {
        count: 70, life: 5.6, spread: new THREE.Vector3(13, 4.5, 14), velocity: new THREE.Vector3(.83, -.48, .24),
        velocitySpread: new THREE.Vector3(.65, .18, .52), turbulence: .9, size: [.075, .042], color: 0xcfab72, opacity: .52
    }, { y: 3.8 });
    world.route = [[-7.25, 0], [-5.1, 3.8], [-4.2, 7.4], [-1.5, 11.8], [0, 18.5], [0, 22]];
    makePage(world, 5.4, 13.3, 'lurtz-page');
    return world;
}
