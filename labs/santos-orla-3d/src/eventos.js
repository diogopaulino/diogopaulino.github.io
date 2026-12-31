/**
 * O que acontece sozinho na rua, fora de missão.
 *
 * Fina: passar a menos de 0,9 m de um carro a mais de 14 m/s sem encostar por 0,6 s paga R$ 5 × a sequência.
 *   A sequência sobe a cada fina em até 6 s e para em ×5; batida zera.
 * Derrapagem: soma os metros com escorregamento > 0,35 a mais de 8 m/s; de 15 m para cima paga R$ 1 a cada 2 m.
 * Ladrão de celular: a cada 100 a 180 s a pé ou de carro, alguém é roubado a 30–55 m e o ladrão corre. Encostar,
 *   derrubar ou atropelar recupera o aparelho (R$ 60). Some em 45 s ou a mais de 130 m.
 */
import { footBlocked } from './malha.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const CRY = ['Pega ladrão! Levou meu celular!', 'Meu celular! Alguém segura ele!', 'Socorro, é aquele ali correndo!'];
const THANKS = ['Você é um anjo! Toma, por favor.', 'Obrigada! Tinha a foto da minha neta aí.', 'Valeu demais, de coração!'];

export class Street {
    constructor(game) {
        this.game = game;
        this.passing = new Map();   // carro → instante em que a fina se confirma
        this.chain = 0;
        this.chainAt = -9;
        this.hitAt = -9;
        this.slide = 0;
        this.wait = 45;
        this.theft = null;
    }

    /** Batida do visitante: a sequência acaba. */
    crash() {
        this.hitAt = this.game.time;
        this.chain = this.slide = 0;
        this.passing.clear();
    }

    stunts(dt) {
        const { game } = this;
        const { car, time, traffic } = game;
        if (!car) {
            this.passing.clear();
            this.slide = 0;
            return;
        }
        const { v } = car;
        if (v.speed > 14) {
            const near = traffic.nearest(v.x, v.z, v.spec.W / 2 + 0.9);
            if (near && near.type !== 'parked' && !this.passing.has(near.car)) this.passing.set(near.car, time + 0.6);
        }
        for (const [o, at] of this.passing) {
            if (at > time) continue;
            if (at > 0 && time - this.hitAt > 0.8) {
                this.chain = time - this.chainAt < 6 ? Math.min(5, this.chain + 1) : 1;
                this.chainAt = time;
                game.earn(5 * this.chain, this.chain > 1 ? `Por um triz ×${this.chain}` : 'Por um triz');
                this.passing.set(o, -time);
            } else if (at > 0 || time + at > 6) this.passing.delete(o);
        }
        if (v.slip > 0.35 && v.speed > 8 && (v.surface === 'road' || v.surface === 'paved')) this.slide += v.speed * dt;
        else if (this.slide) {
            this.slack = (this.slack || 0) + dt;
            if (this.slack < 0.35) return;
            if (this.slide > 15) game.earn(Math.min(80, Math.round(this.slide / 2)), `Derrapagem de ${Math.round(this.slide)} m`);
            this.slide = this.slack = 0;
        }
    }

    begin() {
        const { game } = this;
        const { player, life, space } = game;
        for (let k = 0; k < 14; k++) {
            const a = player.look + (Math.random() - 0.5) * 1.6;
            const d = 30 + Math.random() * 25;
            const x = player.x + Math.sin(a) * d;
            const z = player.z + Math.cos(a) * d;
            if (footBlocked(x, z, 0.8) || space.solid(x, z, 0.8) || !game.police.sees(player.x, player.z, x, z, 70)) continue;
            const { ROSTER, actors } = life;
            const victim = actors.cast({ roster: ROSTER.street, who: 6100 + Math.floor(Math.random() * 900) }, x, z, a, 'angry', { wait: 40, tx: x + Math.sin(a) * 9, tz: z + Math.cos(a) * 9 }, true);
            const thief = victim && actors.cast({ roster: life.casting(['h1', 'h3', 'h2']), who: 7100 + Math.floor(Math.random() * 900) }, x + Math.sin(a) * 1.4, z + Math.cos(a) * 1.4, a, 'flee', { tx: player.x, tz: player.z, temper: 'medroso' }, true);
            if (!thief) return;
            thief.keep = victim.keep = true;
            thief.role = 'thief';
            this.theft = { thief, victim, left: 45 };
            game.speech.say(victim, pick(CRY));
            game.panel.goal('Roubaram um celular. Pegue o *ladrão*.');
            return;
        }
        this.wait = 8;
    }

    finish(won) {
        const { game } = this;
        const { thief, victim } = this.theft;
        this.theft = null;
        this.wait = 100 + Math.random() * 80;
        game.panel.goal('');
        thief.keep = victim.keep = false;
        thief.role = '';
        if (!won) return game.life.actors.set(victim, 'leave');
        game.earn(60, 'Celular recuperado');
        if (thief.on && !thief.dead && thief.state !== 'down') game.life.actors.fell(thief, Math.sin(game.player.look) * 2, Math.cos(game.player.look) * 2, 3);
        if (victim.on) game.speech.say(victim, pick(THANKS));
    }

    update(dt) {
        const { game, theft } = this;
        const { player, missions, police } = game;
        this.stunts(dt);
        if (!game.life) return;
        if (theft) {
            const { thief } = theft;
            theft.left -= dt;
            const d = Math.hypot(thief.x - player.x, thief.z - player.z);
            if (missions.active || !thief.on || theft.left <= 0 || d > 130) return this.finish(false);
            if (thief.state === 'leave' || thief.state === 'angry') game.life.actors.set(thief, 'flee', { temper: 'medroso' });
            thief.tx = player.x;
            thief.tz = player.z;
            if (thief.dead || thief.state === 'down' || thief.state === 'reel' || thief.state === 'rob' || (d < 1.25 && !player.car)) this.finish(true);
            return;
        }
        if (missions.active || police.level || player.seat || game.heist || game.turf.raid || game.turf.points.some((p) => p.gang)) return;
        this.wait -= dt;
        if (this.wait <= 0 && game.life.actors.list.filter((a) => a.on).length < 6) this.begin();
    }
}
