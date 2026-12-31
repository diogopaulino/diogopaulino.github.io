/**
 * Missões: o motor. A história está em historia.js.
 *
 * Uma missão é uma lista de `stages`, cada um um gerador `function* (s)`. O gerador entrega passos
 * (`yield s.go(…)`) e só continua quando o passo termina; o valor do passo volta no `yield`.
 * Falhou → "Tentar de novo" recomeça no início do estágio em que se estava, com o visitante e o
 * carro onde estavam nesse momento. Passo = { update(dt) → valor ou undefined, mark?, text?, end? }.
 *
 * Seguir sem ser visto: a suspeita sobe quando se está a menos de `min` m (0,55/s, dobro na contramão
 *   da visão do motorista) e desce 0,2/s; em 1 a missão falha. Perder de vista: além de `max` m por 6 s.
 * Corrida: a posição sai do que falta até o fim da rota; rivais têm elástico de ±12 % (pilotos.js).
 */
import { Pilot, rubber } from './pilotos.js';
import { route, routeLength, driveY, LANE_S, LANE_N } from './malha.js';
import { Gang } from './pontos.js';
import { warpZ, ZONES } from './config.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
class Failed extends Error {}

/** Beira do calçadão, onde se para o carro. */
export const kerb = (x, side = 1) => ({ x, z: warpZ(x, side > 0 ? ZONES.roadS[1] - 1.3 : ZONES.roadN[0] + 1.3) });

export class Missions {
    constructor(game, list) {
        this.game = game;
        this.list = list;
        this.done = new Set();
        this.flags = {};
        this.active = null;
        this.givers = new Map();
        this.cooldown = 0;
    }

    /** Próxima da história e os bicos liberados. */
    open() {
        const next = this.list.find((m) => m.chapter && !this.done.has(m.id));
        return this.list.filter((m) => m === next || (!m.chapter && !(m.once && this.done.has(m.id)) && (!m.after || this.done.has(m.after))));
    }

    /** `data`: o que a missão guardava, quando volta de um jogo salvo. */
    start(m, stage = 0, data = {}) {
        const { game } = this;
        game.panel.clear();
        for (const [id, a] of this.givers) if (m.giver?.id !== id) game.life?.actors.release(a);
        this.active = { m, stage: stage - 1, gen: null, step: null, owned: [], cast: {}, limit: null, mark: null, text: '', data: { ...data }, save: null };
        // o carro da missão é o que voltou com o visitante
        if (stage && game.car) this.active.data.car ||= game.car;
        if (!stage && (m.chapter || m.line)) game.panel.splash(m.title, m.line || `Capítulo ${m.chapter}`, 'plain', 4200);
        else if (!stage) game.panel.splash(m.title, 'Bico', 'plain', 2600);
        this.next();
    }

    next() {
        const { active, game } = this;
        active.stage++;
        const stage = active.m.stages[active.stage];
        if (!stage) return this.win();
        const { player } = game;
        active.save = { x: player.x, z: player.z, look: player.look, car: player.car && { kind: player.car.kind, tint: player.car.tint.getHex(), yaw: player.car.v.yaw } };
        active.gen = stage(this.stageKit(active));
        this.advance();
    }

    advance(value) {
        const { active } = this;
        const { value: step, done } = active.gen.next(value);
        if (this.active !== active) return;
        active.step = null;
        if (done) return this.next();
        active.step = step;
        active.mark = step.mark || null;
        active.text = step.text ?? '';
        this.game.panel.goal(active.text);
        this.game.radar.pathT = 0;
    }

    update(dt) {
        const { active, game } = this;
        this.cooldown -= dt;
        if (!active) return this.idle();
        try {
            if (active.limit) {
                active.limit.left -= dt;
                game.panel.timer(clock(Math.max(0, active.limit.left)), active.limit.left < 15);
                if (active.limit.left <= 0) throw new Failed(active.limit.why);
            }
            for (const o of active.owned) o.tick?.(dt);
            const out = active.step?.update(dt);
            if (out !== undefined && this.active === active) {
                active.step.end?.();
                this.advance(out);
            }
        } catch (err) {
            if (!(err instanceof Failed)) throw err;
            this.fail(err.message);
        }
    }

    /** Quem dá a missão espera no lugar quando o visitante está por perto. */
    idle() {
        const { game } = this;
        const { player, life } = game;
        if (!life) return;
        this.offer = null;
        for (const m of this.open()) {
            const g = m.giver;
            const d = Math.hypot(g.x - player.x, g.z - player.z);
            let a = this.givers.get(g.id);
            if (d < 130 && !a?.on) {
                a = this.person(g, g.x, g.z, g.yaw ?? 0);
                if (a) this.givers.set(g.id, a);
            } else if (d > 170 && a?.on) life.actors.release(a);
            if (a?.on && a.state === 'stand') a.face = d < 12 ? player : { x: g.x + Math.sin(g.yaw ?? 0), z: g.z + Math.cos(g.yaw ?? 0) };
            if (d < 3 && !player.car && this.cooldown <= 0 && !game.police.level) this.offer = m;
        }
        for (const [id, a] of this.givers) if (a.on && !this.open().some((m) => m.giver.id === id)) {
            life.actors.release(a);
            this.givers.delete(id);
        }
    }

    person({ kinds, who = 7 }, x, z, yaw = 0, state = 'stand') {
        const { life } = this.game;
        const a = life.actors.cast({ roster: life.casting(kinds), who }, x, z, yaw, state, {}, true);
        if (!a) return null;
        a.keep = true;
        a.role = 'cast';
        return a;
    }

    /** Desmonta tudo o que a missão criou. */
    clean(keep = false) {
        const { active, game } = this;
        if (!active) return;
        active.step?.end?.();
        for (const o of active.owned) {
            o.gang?.release(keep);
            if (o.actor) {
                o.actor.keep = false;
                o.actor.role = '';
                if (keep) game.life.actors.set(o.actor, 'leave');
                else game.life.actors.release(o.actor);
            }
            if (o.car && o.car !== game.player.car && o.car.on) {
                if (keep) {
                    o.car.role = o.car.crew > 0.1 ? 'wreck' : 'idle';
                    o.car.input.throttle = 0;
                    o.car.input.handbrake = true;
                } else game.traffic.release(o.car);
            }
        }
        this.active = null;
        this.cooldown = 1.5;
        game.panel.clear();
        game.scene = null;
    }

    win() {
        const { m } = this.active;
        const { game } = this;
        const first = !this.done.has(m.id);
        this.clean(true);
        if (m.chapter || m.once) this.done.add(m.id);
        const pay = m.pay || 0;
        if (pay) game.earn(pay);
        game.panel.splash(m.chapter || m.line ? 'Missão cumprida' : 'Bico feito', `${m.title}${pay ? ` · R$ ${pay}` : ''}`, 'won');
        game.sound.sting(true);
        if ((m.chapter || m.once) && first) game.save();
    }

    fail(why) {
        const { active, game } = this;
        if (!active) return;
        const { m, stage, save } = active;
        this.clean();
        game.panel.splash('Missão fracassada', why, 'lost', 60000);
        game.sound.sting(false);
        this.lost = { m, stage, save };
        game.panel.choose(why, ['Tentar de novo', 'Desistir'], (i) => {
            game.panel.el.splash.hidden = true;
            this.lost = null;
            if (i) return;
            game.restore(save);
            this.start(m, m.fresh ? 0 : stage);
        });
    }

    quit() {
        if (!this.active) return;
        this.clean();
        this.game.panel.splash('Missão cancelada', 'Ela espera por você no mapa.', 'plain', 2600);
    }

    /** As ferramentas de quem escreve a missão. */
    stageKit(active) {
        const { game } = this;
        const { panel, player, traffic } = game;
        const missions = this;
        const own = (o) => {
            active.owned.push(o);
            return o;
        };
        const near = (p, r) => Math.hypot(p.x - player.x, p.z - player.z) < r;
        const lost = (why) => { throw new Failed(why); };
        const kit = {
            flags: missions.flags, game, player, data: active.data, kerb,
            fail: lost,
            /** Personagem em (x, z). Volta o ator. */
            actor(person, x, z, yaw, state) {
                const old = missions.givers.get(person.id);
                if (old?.on && Math.hypot(old.x - x, old.z - z) < 6) {
                    missions.givers.delete(person.id);
                    own({ actor: old });
                    active.cast[person.id] = old;
                    return old;
                }
                const actor = missions.person(person, x, z, yaw, state);
                if (!actor) return null;
                own({ actor });
                active.cast[person.id] = actor;
                return actor;
            },
            dismiss(actor, state = 'leave') {
                if (!actor?.on) return;
                actor.keep = false;
                actor.role = '';
                game.life.actors.set(actor, state);
            },
            /** Carro da missão. `heading` +1 leste, −1 oeste. */
            car(kind, x, z, heading, { tint = 0x15181c, crew = 0, role = 'story' } = {}) {
                const f = traffic.spawn(kind, x, z, (heading * Math.PI) / 2, { role, tint, crew, must: true });
                if (!f) lost('A rua estava cheia demais. Tente de novo.');
                f.v.off = !crew;
                f.input.handbrake = !crew;
                own({ car: f });
                return f;
            },
            lane: (x, heading) => ({ x, z: warpZ(x, heading > 0 ? LANE_S : LANE_N) }),
            timer(s, why = 'O tempo acabou.') {
                active.limit = s ? { left: s, why } : null;
                if (!s) panel.timer('');
            },
            /** Falas por cima do que vier depois (rádio, telefone). */
            voice(lines) { for (const [who, text] of lines) panel.say(who, text); },
            wait(s) {
                let left = s;
                return { update: (dt) => ((left -= dt) <= 0 ? true : undefined) };
            },
            until(test, text, mark) { return { text, mark, update: () => test() || undefined }; },
            /** Cena de conversa: barras, câmera nos dois e passo travado. `partner` é o ator. */
            talk(partner, lines) {
                let begun = false;
                return {
                    text: '',
                    end() {
                        game.scene = null;
                        panel.letterbox(false);
                    },
                    update() {
                        if (!begun) {
                            begun = true;
                            panel.hush();
                            kit.voice(lines);
                            if (partner && !player.car) {
                                partner.face = player;
                                game.frameTwo(partner);
                                panel.letterbox(true);
                            }
                        }
                        return panel.speaking ? undefined : true;
                    }
                };
            },
            choose(question, options) {
                let picked;
                let begun = false;
                return {
                    text: '',
                    update() {
                        if (!begun) {
                            begun = true;
                            panel.choose(question, options, (i) => { picked = i; });
                        }
                        return picked;
                    }
                };
            },
            /** Entrar num carro: `f` ou qualquer um. */
            enter(f, text) {
                return {
                    text, mark: f && { x: 0, z: 0, kind: 'amigo', near: 1, car: f },
                    update() {
                        if (f && !f.on) lost('O carro ficou para trás.');
                        if (f) Object.assign(this.mark, { x: f.v.x, z: f.v.z });
                        return (f ? player.car === f : player.car) ? true : undefined;
                    }
                };
            },
            /** Ir até o ponto. `car`: tem de chegar dirigindo (este carro, se for um); `foot`: a pé. */
            go(at, text, { r = 5, car = null, foot = false, stop = !!car } = {}) {
                return {
                    text, mark: { ...at, kind: 'alvo', ring: r },
                    update() {
                        if (car?.v?.damage >= 1) lost('O carro não aguentou.');
                        const wrong = car ? (car.v ? player.car !== car : !player.car) : foot && player.car;
                        panel.goal(wrong ? (car ? 'Volte para o *carro*.' : 'Desça do carro.') : text);
                        if (wrong || !near(at, r) || (stop && player.speed > 2)) return undefined;
                        return true;
                    }
                };
            },
            /** Procurar algo a pé dentro de um círculo. As dicas abrem com o tempo. */
            search(at, text, { area = 110, hints = [], label = 'Examinar', reach = 5 } = {}) {
                let t = 0;
                let shown = 0;
                let hit = false;
                const drift = { x: at.x + Math.sin(at.z) * area * 0.4, z: at.z };
                return {
                    text, mark: { ...drift, r: area, kind: 'busca' },
                    end() { game.prompt = null; },
                    update(dt) {
                        if (near(at, area * 1.2)) t += dt;
                        if (shown < hints.length && t > 30 * (shown + 1)) panel.help(`Pista: ${hints[shown++]}`, 11000);
                        if (t > 30 * (hints.length + 1) && this.mark.r) {
                            this.mark = active.mark = { ...(at.view || at), kind: 'alvo', ring: 3 };
                            game.radar.pathT = 0;
                        }
                        game.prompt = (near(at, reach) || (at.view && near(at.view, 4))) && !player.car ? { label, act: () => { hit = true; } } : null;
                        return hit || undefined;
                    }
                };
            },
            /** Bando em volta de `at` (pontos.js). */
            gang(n, at, options) {
                const gang = new Gang(game, n, at, options);
                own({ gang, tick: (dt) => gang.update(dt) });
                return gang;
            },
            /** Derrubar todos. */
            fight(gang, text) {
                return {
                    text, mark: { x: 0, z: 0, kind: 'inimigo', moving: true },
                    end() { panel.timer(''); },
                    update() {
                        if (gang.down) return true;
                        Object.assign(this.mark, { x: gang.front.x, z: gang.front.z });
                        panel.timer(gang.left > 1 ? `Faltam ${gang.left}` : 'Falta 1');
                        return undefined;
                    }
                };
            },
            /** Zerar as estrelas. */
            shake(text = 'Despiste a *polícia*.') {
                return { text, update: () => (game.police.level ? undefined : true) };
            },
            /** Fugir de perseguidores até ficar a `far` m de todos por 4 s. */
            evade(cars, text, far = 130) {
                let t = 0;
                return {
                    text,
                    update(dt) {
                        const close = cars.some((c) => c.car.on && c.car.v.damage < 1 && Math.hypot(c.car.v.x - player.x, c.car.v.z - player.z) < far);
                        t = close ? 0 : t + dt;
                        return t > 4 || undefined;
                    }
                };
            },
            /** Carro com piloto: { car, pilot }. `hunt` persegue o visitante. */
            drive(car, { speed = 14, to = null, hunt = false, polite = false, ram = false } = {}) {
                const pilot = new Pilot(car, { speed, polite });
                if (to) pilot.to(to.x, to.z);
                let think = 0;
                const o = own({
                    car: null, pilot,
                    tick(dt) {
                        if (!car.on || player.car === car) return;
                        if (car.v.damage >= 1) pilot.done = true;
                        else if (hunt) {
                            pilot.prey = player.car;
                            pilot.through = true;
                            if ((think -= dt) <= 0) {
                                const d = Math.hypot(car.v.x - player.x, car.v.z - player.z);
                                think = d < 45 ? 0.15 : 1.3;
                                if (d < 45) pilot.aim(player.x + player.vx * 0.5, player.z + player.vz * 0.5 + (ram ? 0 : 2.8));
                                else pilot.to(player.x, player.z, true);
                            }
                            const d = Math.hypot(car.v.x - player.x, car.v.z - player.z);
                            pilot.speed = Math.min(speed, player.speed + (ram ? 9 : 3) + Math.max(0, d - 20) * 0.5);
                        }
                        pilot.update(dt, traffic);
                    }
                });
                return { car, pilot, o };
            },
            /** Seguir sem ser visto até o piloto chegar. */
            tail({ car, pilot }, text, { min = 22, max = 130 } = {}) {
                let sus = 0;
                let away = 0;
                return {
                    text, mark: { x: 0, z: 0, kind: 'inimigo', moving: true },
                    end() { panel.timer(''); },
                    update(dt) {
                        const { v } = car;
                        Object.assign(this.mark, { x: v.x, z: v.z });
                        const dx = player.x - v.x;
                        const dz = player.z - v.z;
                        const d = Math.hypot(dx, dz);
                        const ahead = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw) > 0;
                        sus = Math.max(0, sus + (d < min ? (ahead ? 1.1 : 0.55) * (1.3 - d / min) : -0.2) * dt);
                        away = d > max ? away + dt : 0;
                        if (v.damage > 0.05 && d < 12) sus = 1;
                        if (sus >= 1) lost('Perceberam você.');
                        if (away > 6) lost('Você perdeu o carro de vista.');
                        panel.timer(d > max ? 'Longe demais' : sus > 0.05 ? `Suspeita ${Math.round(sus * 100)} %` : 'Boa distância', sus > 0.5 || d > max);
                        return pilot.done || undefined;
                    }
                };
            },
            /** Bater até o carro parar. */
            ram({ car, pilot }, text, { hits = 0.5, max = 260, far = 'O carro escapou.' } = {}) {
                let away = 0;
                const base = car.v.damage;
                return {
                    text, mark: { x: 0, z: 0, kind: 'inimigo', moving: true },
                    end() { panel.timer(''); },
                    update(dt) {
                        const { v } = car;
                        Object.assign(this.mark, { x: v.x, z: v.z });
                        away = Math.hypot(v.x - player.x, v.z - player.z) > max ? away + dt : 0;
                        if (away > 5 || pilot.done) lost(far);
                        const left = 1 - (v.damage - base) / hits;
                        panel.timer(`Lataria ${Math.max(0, Math.round(left * 100))} %`, left < 0.35);
                        if (left > 0) return undefined;
                        v.damage = 1;
                        pilot.done = true;
                        return true;
                    }
                };
            },
            /** Corrida até o ponto. `rivals`: { car, speed, name }. Só o primeiro lugar serve se `win`. */
            race(points, rivals, text, { win = true } = {}) {
                const total = (x, z, i) => Math.hypot(points[i].x - x, points[i].z - z) + points.slice(i).reduce((n, p, k, a) => (k ? n + Math.hypot(p.x - a[k - 1].x, p.z - a[k - 1].z) : 0), 0);
                const field = rivals.map((r) => {
                    const pilot = new Pilot(r.car, { speed: r.speed });
                    pilot.through = true;
                    const path = [[r.car.v.x, r.car.v.z]];
                    for (const p of points) path.push(...route(...path.at(-1), p.x, p.z).slice(1));
                    pilot.follow(path);
                    own({ car: null, pilot });
                    r.car.input.handbrake = false;
                    return { ...r, pilot };
                });
                let i = 0;
                let count = 3.99;
                return {
                    text, mark: { ...points[0], kind: 'alvo', ring: 9 },
                    end() { panel.timer(''); },
                    update(dt) {
                        if (count > 0) {
                            const was = Math.ceil(count);
                            count -= dt;
                            if (Math.ceil(count) !== was) panel.splash(count > 0 ? String(Math.ceil(count)) : 'Vai!', '', 'plain', 900);
                            if (player.car) {
                                player.car.v.u = player.car.v.w = 0;
                            }
                            return undefined;
                        }
                        if (!player.car) panel.goal('Volte para o *carro*.');
                        else panel.goal(text);
                        if (player.car?.v.damage >= 1) lost('O carro não aguentou.');
                        const mine = total(player.x, player.z, i);
                        let place = 1;
                        for (const r of field) {
                            r.pilot.speed = r.speed * rubber(r.pilot.left - mine);
                            r.pilot.update(dt, traffic);
                            if (r.pilot.left < mine) place++;
                            if (win && r.pilot.done) lost(`${r.name} chegou primeiro.`);
                        }
                        panel.timer(`${place}º de ${field.length + 1} · ${mine > 950 ? `${(mine / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(mine / 10) * 10} m`}`, place > 1);
                        if (!near(points[i], 13)) return undefined;
                        i++;
                        if (i === points.length) return place;
                        this.mark = active.mark = { ...points[i], kind: 'alvo', ring: 9 };
                        game.radar.pathT = 0;
                        game.sound.cash();
                        return undefined;
                    }
                };
            },
            distance: (a, b) => routeLength(route(a.x, a.z, b.x, b.z)),
            ground: driveY
        };
        return kit;
    }
}
