/** Encontro de rua no modo livre. Só a multidão local participa, nunca os contatos das missões. */
import { transact } from './caderno.js';
import { canReach } from './space.js';

export class Assalto {
    constructor(app) {
        this.app = app;
        this.life = app.world.parts.life;
        this.used = new Set();
        this.scene = null;
        this.wait = 0;
    }

    reset() {
        const s = this.scene;
        if (s && s.person.threat === s) s.person.threat = null;
        this.scene = null;
        // Voltar do menu ou da delegacia não repõe o dinheiro de um pedestre.
    }

    get free() {
        const a = this.app, p = a.player, kit = a.actionKit;
        return a.mode === 'tourist' && kit.armed && kit.available && !kit.loading && !kit.recoil &&
            !a.missions.id && !a.driver.fare && !a.driver.car && !a.race.active &&
            !p.vehicle && !p.riding && !p.air && !p.seat;
    }

    candidate() {
        if (this.scene || this.wait > 0 || !this.free) return null;
        const p = this.app.player;
        const ux = Math.sin(p.look), uz = Math.cos(p.look);
        let best = null, score = Infinity;
        this.life.forEachTarget((o, type) => {
            if (type !== 'person' || !o.pedestrian || o.child || o.fall || o.threat || o.flee || o.panic > 0 || this.used.has(o.pedestrian)) return;
            const pos = o.h.object.position;
            const dx = pos.x - p.x, dz = pos.z - p.z;
            if (dx * dx + dz * dz > 9 || Math.abs(pos.y - p.y) > 0.9) return;
            const d = Math.hypot(dx, dz);
            const facing = (dx * ux + dz * uz) / Math.max(0.01, d);
            const cost = d + 2.4 * (1 - facing);
            if (facing < 0.52 || cost >= score || !canReach(p.space, p.x, p.z, pos.x, pos.z, .08)) return;
            best = o;
            score = cost;
        });
        return best;
    }

    get action() { return this.candidate() ? 'Assaltar' : ''; }

    witness(person) {
        const { player, patrol, world } = this.app;
        const s = patrol.state;
        if (s.seen || s.sight(player, world.sky.night)) return 'Patrulha';
        let witness = false;
        this.life.forEachTarget(o => {
            if (witness || o === person || o.water) return;
            const pos = o.h.object.position;
            const d = Math.hypot(pos.x - player.x, pos.z - player.z);
            if (d < 17 && canReach(player.space, player.x, player.z, pos.x, pos.z, .08)) witness = true;
        });
        return witness ? 'Testemunha' : 'Vítima';
    }

    act() {
        // O toque repetido não deve sentar o visitante nem abrir um carro durante a cena.
        if (this.scene && !this.scene.done) return true;
        const o = this.candidate();
        if (!o) return false;
        const a = this.app, p = a.player;
        const source = this.witness(o);
        this.used.add(o.pedestrian);
        this.wait = 7;
        this.life.startle(p.x, p.z);
        // A reação já foi sorteada para aquela pessoa, independentemente do modelo/roupa.
        const flees = !!o.lane && o.caution < 0.27;
        this.scene = o.threat = {
            person: o, age: 0, done: false, flees,
            x: p.x, z: p.z, time: flees ? 0.58 : 1.36 + 0.42 * o.caution,
            amount: flees || o.caution < 0.12 ? 0 : 9 + Math.floor(31 * ((o.caution * 17) % 1))
        };
        o.alarm = o.aimFear = null;
        a.talk?.react('assalto', o);
        a.patrol.state.report(p, 'Assalto', source === 'Vítima' ? 2 : 3, source);
        a.actionT = 0;
        return true;
    }

    update(dt) {
        const a = this.app;
        if (dt <= 0 || a.paused) return;
        this.wait = Math.max(0, this.wait - dt);
        const s = this.scene;
        if (!s) return;
        const o = s.person;
        if (o.threat !== s || o.fall) return this.reset();
        s.age += dt;
        if (s.done) {
            if (s.age > s.time + 4) this.reset();
            return;
        }
        const p = a.player, pos = o.h.object.position;
        s.x = p.x;
        s.z = p.z;
        const d = Math.hypot(pos.x - p.x, pos.z - p.z);
        if (!this.free || d > 3.85 || !this.life.hasTarget(o) || !canReach(p.space, p.x, p.z, pos.x, pos.z, .08)) {
            s.time = s.age;
            s.amount = 0;
            s.done = true;
            a.ui.toast('Assalto interrompido', 1700);
        } else if (s.age >= s.time) {
            s.done = true;
            if (s.amount && transact(a, 'Assalto', s.amount)) a.ui.toast('Assalto · + R$ ' + s.amount, 2300);
            else a.ui.toast(s.flees ? 'A pessoa fugiu' : 'A pessoa estava sem dinheiro', 1900);
        }
    }
}
