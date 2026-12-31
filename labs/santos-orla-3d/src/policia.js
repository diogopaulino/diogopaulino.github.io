/**
 * Polícia: nível de procurado de 0 a 5 estrelas e as viaturas que ele traz.
 *
 * Pontos: cada infração soma (CRIMES) e o nível sai de LEVELS = 10, 40, 90, 160, 260 pontos. Só conta
 *   se alguém viu: uma pessoa a até 45 m ou uma viatura com linha de visada. O que é feito à vista
 *   da viatura vale o dobro.
 * Efetivo: 1, 2, 3, 4 e 5 viaturas (3 no nível leve). Nascem a 110–170 m, fora da vista, e chegam
 *   pela malha; a menos de 40 m vão direto, mirando onde o alvo estará em 0,5 s.
 *   Nível ≥ 3: tentam bater na traseira para rodar o carro. Nível ≥ 4: duas fecham a avenida à frente.
 * Visada: até 75 m sem prédio nem volume com mais de 4 m no caminho (quiosque, ônibus); árvore e poste não
 *   escondem ninguém. A central sabe onde você está até a primeira viatura chegar ou por 25 s. Depois, sem
 *   ninguém vendo, as estrelas piscam e somem em 6 + 4·nível s; enquanto isso as viaturas vasculham em volta do último lugar visto.
 * Tiro: do nível 3 em diante os guardas param a 11 m e atiram; de dentro da viatura também, a até 26 m.
 *   Acerto cai com a distância e com a pressa do alvo (armas.js). Guarda caído não volta, e a viatura fica.
 * Detido: a pé, um guarda encosta por 1,1 s; de carro, parado por 2,6 s com viatura a menos de 7 m.
 */
import { Pilot } from './pilotos.js';
import { PURSUIT } from './veiculo.js';
import { LANE_N, LANE_S, offLimits, inlandBlocked, driveY } from './malha.js';
import { warpZ, WALK_WEST, WALK_EAST } from './config.js';

const LEVELS = [10, 40, 90, 160, 260];
export const CRIMES = { batida: 4, furto: 8, roubo: 12, atropelo: 12, viatura: 26, fuga: 30, agressao: 6, tiro: 5, ameaca: 8, assalto: 40, homicidio: 30, guarda: 70, explosao: 45 };

export class Police {
    constructor(game) {
        this.game = game;
        this.points = 0;
        this.level = 0;
        this.units = [];
        this.hidden = 0;      // s sem ser visto
        this.tip = 0;         // s em que a central ainda passa a posição
        this.cuffs = 0;       // progresso da abordagem (s)
        this.last = { x: 0, z: 0 };
        this.wait = 0;
    }

    get max() { return Math.min(this.level, this.game.low ? 3 : 5); }

    crime(kind, x, z) {
        const { life } = this.game;
        const seenByCar = this.units.some((u) => this.sees(u.f.v.x, u.f.v.z, x, z, 60));
        const witness = seenByCar || !!life?.nearest(x, z, 45) || life?.actors.list.some((a) => a.on && Math.hypot(a.x - x, a.z - z) < 45);
        if (!witness) return;
        this.add(CRIMES[kind] * (seenByCar ? 2 : 1));
    }

    add(points) {
        const was = this.level;
        this.points = Math.min(300, this.points + points);
        this.level = LEVELS.filter((p) => this.points >= p).length;
        this.hidden = 0;
        this.last.x = this.game.player.x;
        this.last.z = this.game.player.z;
        if (this.level > was) {
            if (!was) this.tip = 25;
            this.game.onWanted(this.level, was);
        }
    }

    set(level) {
        this.points = level ? LEVELS[level - 1] : 0;
        if (level) this.add(0);
        else this.clear();
    }

    /** `drop`: some com as viaturas na hora (teleporte, reinício). */
    clear(drop = false) {
        this.points = this.level = this.hidden = this.cuffs = 0;
        for (const u of this.units) this.stand(u, drop);
        if (drop) this.units.length = 0;
    }

    /** Guardas voltam para o carro, que vai embora. */
    stand(u, drop) {
        const { traffic, life } = this.game;
        for (const a of u.crew) if (a.role === 'cop' && !a.dead) life.actors.release(a);
        u.crew.length = 0;
        u.f.siren = false;
        u.leaving = true;
        if (drop) traffic.release(u.f);
        else u.pilot.to(u.f.v.x + (u.f.v.x > this.game.player.x ? 260 : -260), warpZ(u.f.v.x, LANE_N));
    }

    sees(x0, z0, x1, z1, reach = 75) {
        const d = Math.hypot(x1 - x0, z1 - z0);
        if (d > reach) return false;
        const { space } = this.game;
        let run = 0;
        for (let t = 2; t < d - 1; t += 2) {
            const x = x0 + ((x1 - x0) * t) / d;
            const z = z0 + ((z1 - z0) * t) / d;
            if (inlandBlocked(x, z, -1.5, true)) return false;
            run = space.solid(x, z, 0.2) ? run + 1 : 0;
            if (run > 2) return false;
        }
        return true;
    }

    call(block = false) {
        const { game } = this;
        const { player, traffic, camera } = game;
        const heading = Math.sign(player.vx) || 1;
        for (let k = 0; k < 10; k++) {
            // quem corre dá de cara com reforço; parado, eles vêm por trás. Escondido, chegam onde foi visto
            const side = block ? heading : Math.random() < (player.speed > 12 ? 0.25 : 0.6) ? -heading : heading;
            const x = (this.hidden > 1.5 ? this.last.x : player.x) + side * (block ? 130 : 110 + Math.random() * 60);
            if (x < WALK_WEST + 20 || x > WALK_EAST - 20) continue;
            const lane = side > 0 ? LANE_N : LANE_S;
            const z = warpZ(x, lane);
            const p = game.project(x, driveY(x, z) + 1, z);
            if (p && Math.hypot(x - camera.position.x, z - camera.position.z) < 125 && !block) continue;
            if (offLimits(x, z, 2) || [...traffic.cars, ...traffic.free.filter((f) => f.on)].some((c) => {
                // precisa de pista livre à frente: chega embalado
                const ahead = (x - c.x) * side;
                return !c.off && ahead > -8 && ahead < (block ? 8 : 34) && Math.abs(c.z - z) < 3;
            })) continue;
            const yaw = block ? 0 : side > 0 ? -Math.PI / 2 : Math.PI / 2;
            const f = traffic.spawn(1, x, z, yaw, { role: 'cop', skin: 1, crew: 1, tint: 0xf4f5f6, must: true });
            if (!f) return;
            Object.assign(f.v, { power: PURSUIT.power, mu: PURSUIT.mu, top: PURSUIT.top });
            f.v.off = false;
            f.input.handbrake = false;
            f.siren = true;
            f.v.u = block ? 0 : 14;
            const pilot = new Pilot(f, { speed: 30 });
            pilot.prey = player.car;
            this.units.push({ f, pilot, crew: [], think: 0, block, leaving: false, slow: 0 });
            return;
        }
    }

    /** Guardas descem pelas duas portas. */
    disembark(u) {
        const { life, player } = this.game;
        const { v } = u.f;
        for (const side of this.level > 1 ? [1, -1] : [1]) {
            const x = v.x + Math.cos(v.yaw) * side * 1.5;
            const z = v.z - Math.sin(v.yaw) * side * 1.5;
            const a = life.actors.cast({ roster: life.casting(side > 0 ? ['h3', 'h1', 'm2'] : ['h2', 'h1', 'm1']), who: 40100 + Math.floor(Math.random() * 900) }, x, z, v.yaw, 'chase', { uniform: true, prey: player, pace: 4.9 + this.level * 0.15, role: 'cop' }, true);
            if (!a) continue;
            a.keep = true;
            a.role = 'cop';
            a.cuff = true;
            u.crew.push(a);
        }
        u.f.crew = 0.02;
    }

    board(u) {
        for (const a of u.crew) if (!a.dead) this.game.life.actors.release(a);
        u.crew.length = 0;
        u.f.crew = 1;
    }

    update(dt) {
        const { game } = this;
        const { player, traffic } = game;
        this.units = this.units.filter((u) => {
            const far = Math.hypot(u.f.v.x - player.x, u.f.v.z - player.z);
            if (!u.f.on || u.f.role !== 'cop') {
                for (const a of u.crew) if (!a.dead) game.life.actors.release(a);
                return false;
            }
            if (u.leaving ? far > 140 || u.pilot.done : far > (this.hidden > 1.5 ? 330 : 215)) {
                for (const a of u.crew) if (!a.dead) game.life.actors.release(a);
                traffic.release(u.f);
                return false;
            }
            return true;
        });
        for (const u of this.units) if (u.leaving) u.pilot.update(dt, traffic, 12);
        if (!this.level) return;

        const active = this.units.filter((u) => !u.leaving);
        this.wait -= dt;
        if (active.length < this.max && this.wait <= 0) {
            this.wait = this.units.length ? 2.6 : 1.2;
            this.call(this.level >= 4 && player.speed > 10 && active.filter((u) => u.block).length < 2);
        }

        let seen = false;
        let cuffing = false;
        for (const u of active) {
            const { v } = u.f;
            const d = Math.hypot(v.x - player.x, v.z - player.z);
            const eye = this.sees(v.x, v.z, player.x, player.z) || u.crew.some((a) => this.sees(a.x, a.z, player.x, player.z, 55));
            seen ||= eye;
            u.pilot.prey = player.car;
            u.think -= dt;
            if (v.damage >= 1) {
                u.pilot.done = true;
                u.f.siren = false;
            }
            const onFoot = !player.car;
            if (u.block && d > 22 && !this.hidden) {
                u.f.input.handbrake = true;
                u.f.input.throttle = 0;
                continue;
            }
            u.block = false;
            const hot = this.level >= 3 && !game.fallen;
            for (const a of u.crew) {
                if (!a.on || a.dead) continue;
                a.gun = hot;
                a.hold = hot ? 11 : 0;
                if (a.state === 'fight' || a.state === 'angry' || a.state === 'flee' || a.state === 'leave') game.life.actors.set(a, 'chase', { prey: player });
                a.shot = (a.shot ?? 0.8 + Math.random()) - dt;
                if (hot && a.state === 'chase' && a.shot <= 0 && a.far < 9e3 && this.sees(a.x, a.z, player.x, player.z, 34)) {
                    a.shot = 0.7 + Math.random() * 0.8;
                    game.arms.copShot(a.x + Math.sin(a.yaw) * 0.7, a.y + 1.42, a.z + Math.cos(a.yaw) * 0.7);
                }
            }
            if (u.crew.length && u.crew.every((a) => !a.on || a.dead)) {
                // os dois caíram: a viatura fica aberta na rua
                u.crew.length = 0;
                u.f.role = 'idle';
                u.f.siren = false;
                continue;
            }
            u.shot = (u.shot ?? 2) - dt;
            if (hot && !u.crew.length && eye && d < 26 && u.shot <= 0) {
                u.shot = 1.1 + Math.random();
                game.arms.copShot(v.x + Math.cos(v.yaw), (v.y ?? 2.6) + 1.15, v.z - Math.sin(v.yaw));
            }
            if (u.crew.length) {
                // a pé atrás do visitante; se ele fugiu de carro, voltam para a viatura
                const near = u.crew.some((a) => Math.hypot(a.x - player.x, a.z - player.z) < 1.35 && a.state === 'chase');
                cuffing ||= near && onFoot;
                u.f.input.throttle = 0;
                u.f.input.handbrake = true;
                if ((!onFoot && d > 14) || (onFoot && d > 60)) this.board(u);
                continue;
            }
            if (onFoot && d < 15 && eye) {
                u.f.input.throttle = v.u > 0.5 ? -1 : 0;
                u.f.input.steer = 0;
                u.f.input.handbrake = true;
                if (v.speed < 1) this.disembark(u);
                continue;
            }
            if (!onFoot && d < 7.5 && player.speed < 1.6) {
                cuffing = true;
                u.f.input.throttle = 0;
                u.f.input.handbrake = true;
                continue;
            }
            // sem sair do lugar por 3,5 s: perto, os guardas seguem a pé; longe da vista, outra viatura assume
            if (!u.at || Math.hypot(v.x - u.at.x, v.z - u.at.z) > 5) u.at = { x: v.x, z: v.z, t: 0 };
            else if ((u.at.t += dt) > 3.5) {
                if (onFoot && d < 45) {
                    this.disembark(u);
                    continue;
                }
                const p = game.project(v.x, driveY(v.x, v.z) + 1, v.z);
                if (!p || p.d > 90) {
                    traffic.release(u.f);
                    this.wait = Math.min(this.wait, 0.4);
                    continue;
                }
            }
            if (u.think <= 0) {
                u.think = d < 45 ? 0.12 : 1.4;
                const target = this.hidden > 1.5 ? { x: this.last.x + Math.sin(game.time * 0.4 + v.x) * 60, z: this.last.z } : player;
                if (d < 45 && eye) {
                    const lead = 0.5;
                    const ram = this.level >= 3 && player.speed > 7;
                    const off = ram ? 0 : 3.4;
                    const s = Math.sin(player.yaw);
                    const c = Math.cos(player.yaw);
                    u.pilot.aim(target.x + player.vx * lead - s * 2.4 + c * off, target.z + player.vz * lead - c * 2.4 - s * off);
                } else u.pilot.to(target.x, target.z, true);
            }
            const calm = d < 24 && this.level < 3;
            u.pilot.speed = calm ? Math.max(6, player.speed + (d - 7) * 0.7) : 24 + this.level * 3.4;
            u.pilot.through = true;
            u.pilot.update(dt, traffic);
        }

        this.cuffs = cuffing ? this.cuffs + dt : Math.max(0, this.cuffs - dt * 2);
        if (this.cuffs > (player.car ? 2.6 : 1.1)) {
            this.cuffs = 0;
            game.busted();
            return;
        }
        this.tip = seen ? 0 : Math.max(0, this.tip - dt);
        if (seen || this.tip) {
            this.hidden = 0;
            this.last.x = player.x;
            this.last.z = player.z;
        } else {
            this.hidden += dt;
            if (this.hidden > 6 + this.level * 4) {
                const was = this.level;
                this.clear();
                game.onWanted(0, was);
            }
        }
    }
}
