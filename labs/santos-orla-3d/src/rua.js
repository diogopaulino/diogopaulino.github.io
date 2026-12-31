/**
 * O que acontece na orla fora das missões.
 *
 * Celular levado: a cada 2 a 3,5 min a pé ou de bike pelo jardim, alguém é
 *   roubado ali perto e o ladrão corre (fuga.js). Alcançar devolve o aparelho
 *   e rende R$ 60. Se ele abre 85 m, acabou. Nada disso aciona a patrulha.
 * Por um triz: a mais de 50 km/h, passar a menos de 75 cm de um carro em
 *   movimento, com diferença de 5 m/s e sem encostar por 0,7 s. A sequência
 *   sobe até ×5 enquanto houver outra em 5 s e paga R$ 5 × (1 + 2 + … + n) no
 *   fim. Qualquer batida zera.
 */
import { transact } from './caderno.js';
import { Fuga, openRun } from './fuga.js';
import { unwarpZ } from './config.js';

const REWARD = 60;
const CRY = ['Pega ladrão! Levaram meu celular!', 'Meu celular! Segura ele!', 'Ei! Alguém para esse cara!'];
const THANKS = ['Tinha a foto da minha neta aí. Obrigada!', 'Valeu demais! Santos ainda tem jeito.', 'Você corre, hein? Muito obrigado!'];
const pick = list => list[Math.floor(Math.random() * list.length)];

export class Rua {
    constructor(app) {
        this.app = app;
        this.wait = 75;
        this.passing = new Map();
        this.chain = this.pot = this.hold = 0;
    }

    /** Missão, viagem ou partida aberta desmontam a cena sem prêmio nem culpa. */
    reset() {
        if (this.chase?.active) this.app.player.pickup = null;
        this.chase = null;
        this.linger = this.chain = this.pot = this.hold = 0;
        this.passing.clear();
        this.wait = Math.max(this.wait, 40);
    }

    get target() { return this.chase && !this.linger ? this.chase.actor : null; }

    get free() {
        const a = this.app;
        return a.mode === 'tourist' && a.rig.phase === 'walk' && a.coachT < 0 && !a.missions.id && !a.driver.fare &&
            !a.race.active && !a.patrol.active && !a.player.vehicle?.boat;
    }

    start() {
        const a = this.app, p = a.player;
        const cz = unwarpZ(p.x, p.z);
        if (p.pickup || p.vehicle || p.seat || a.robbery.scene || cz < 20 || cz > 52) return false;
        const dir = openRun(p.x, Math.sin(p.look) < 0 ? -1 : 1);
        if (!dir) return false;
        this.chase = new Fuga(a, { who: 'Ladrão', name: 'Ladrão de celular' }, dir, 15);
        this.linger = 0;
        a.world.parts.life.startle(this.chase.actor.x, this.chase.actor.z);
        a.ui.toast(pick(CRY), 3200);
        a.audio.chime();
        return true;
    }

    robbery(dt) {
        const a = this.app;
        if (!this.chase) {
            if ((this.wait -= dt) <= 0) this.wait = this.start() ? 120 + 90 * Math.random() : 8;
            return;
        }
        if (this.linger) {
            this.linger -= dt;
            if (this.linger <= 0) this.reset();
            return;
        }
        const end = this.chase.update(dt);
        if (!end) return;
        if (end === 'sumiu') {
            this.reset();
            a.ui.toast('O ladrão sumiu no calçadão', 2200);
            return;
        }
        this.linger = 9;
        transact(a, 'Celular devolvido', REWARD);
        a.audio.chime(true);
        a.ui.toast(`+ R$ ${REWARD} · ${pick(THANKS)}`, 3800);
    }

    settle() {
        if (this.pot) transact(this.app, 'Por um triz', this.pot);
        if (this.pot) this.app.ui.toast(`Por um triz ×${this.chain} · + R$ ${this.pot}`, 2000);
        this.chain = this.pot = 0;
    }

    close(dt) {
        const c = this.app.driver.car;
        if (!c || c.impact > 1.5 || c.victimImpact) {
            if (!c) this.settle();
            this.chain = this.pot = this.hold = 0;
            this.passing.clear();
            return;
        }
        if (this.hold > 0 && (this.hold -= dt) <= 0) this.settle();
        const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
        for (const o of this.app.driver.traffic.cars) {
            if (o === c || o.off) continue;
            const dx = o.x - c.x, dz = o.z - c.z;
            const near = Math.abs(dx * s + dz * k) < ((o.len || 4.4) + (c.len || 4.4)) / 2;
            const gap = Math.abs(dx * k - dz * s) - ((o.wid || 1.82) + (c.wid || 1.82)) / 2;
            const seen = this.passing.has(o);
            if (!seen && near && gap < 0.75 && Math.abs(c.v) > 13.9 && Math.abs(o.v) > 1 && Math.abs(c.vx - o.v * o.dir) > 5) this.passing.set(o, 0.7);
            else if (seen) {
                const left = this.passing.get(o) - dt;
                this.passing.set(o, left);
                if (left <= 0 && left + dt > 0) {
                    this.chain = Math.min(5, this.chain + 1);
                    this.pot += 5 * this.chain;
                    this.hold = 5;
                    this.app.audio.chime();
                    if (this.chain > 1) this.app.ui.toast(`Por um triz ×${this.chain}`, 1100);
                } else if (left < -4) this.passing.delete(o);
            }
        }
    }

    update(dt) {
        if (dt <= 0) return;
        if (!this.free) {
            if (this.chase || this.chain) this.reset();
            return;
        }
        this.robbery(dt);
        this.close(dt);
    }
}
