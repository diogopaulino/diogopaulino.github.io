/**
 * Briga de rua: quem bate, quem revida, quem segura, quem filma e quem corre. Tempo, dano e pose de
 * cada golpe estão em `golpes.js`.
 *
 * O JOGADOR
 *   Um botão só. Ele encadeia uma das três sequências de `SERIES`, com socos e um chute; quem chega
 *   correndo entra com o chute frontal, e quem está no chão leva chute e pisão. O toque dado durante um golpe fica guardado. Entre 0,05 s antes e 0,16 s depois do contato ele sai no
 *   ritmo e vale ×1,25. Acertar quem está armando o soco é contragolpe, ×1,4.
 *   Cada golpe anda até a distância certa do alvo, no máximo a 4,5 m/s.
 *   Recuar sem bater defende os ataques pela frente: o dano cai para 30%.
 *
 * VIDA DO JOGADOR (0 a 100)
 *   golpe levado    42% do dano da tabela; cruzado, gancho e chute frontal podem derrubar
 *   carro           (v − 3)·6      bike contra parede  (v − 5)·4      queda  (v − 9,8)·14
 *   tiro da polícia 11, só com três estrelas ou mais
 *   Seis segundos sem apanhar e ela volta 5 por segundo, até 50. O resto vem de comida e bebida.
 *   No zero ele apaga e acorda no posto de salvamento mais próximo. O atendimento é do SUS, de
 *   graça, mas somem até R$ 60 da carteira.
 *
 * TEMPERAMENTO: coragem = sorteio fixo da pessoa + 0,18 se forte − 0,28 se idosa.
 *   Quem apanha      > 0,45 revida; os outros correm. Com menos de 30 de vida quase todos correm,
 *                    mancando.
 *   Quem está junto  > 0,38 entra na briga (até 3,2 m de quem apanhou, ou o par dela).
 *   Quem vê          > 0,72 entra; de 0,55 a 0,72 para e filma; o resto se afasta.
 *   No máximo cinco brigam. Só dois batem ao mesmo tempo: os outros cercam. Quem chega em terceiro
 *   tenta segurar o jogador por trás.
 *   Arma na mão do jogador ou 25 m de distância encerram a briga.
 *   Crianças e personagens da história nunca brigam nem apanham.
 *
 * SEGURADO: sem andar nem bater. Cada toque em Soltar, E, espaço ou no ataque soma
 *   0,15·(1 + 0,5·força) e o esforço escapa 0,28 por segundo; em 1 o jogador se livra. Quem segura
 *   chama a polícia na hora, e o agente que chega prende sem perseguição.
 *
 * Quem começou importa: revidar não rende estrela. Agredir na frente de alguém rende uma, 4 s
 * depois, o tempo de a pessoa ligar. Deixar alguém sem acordar rende duas, 2,5 s depois.
 */
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../shared/gfx/core.js';
import { canReach, covers } from './space.js';
import { openSight } from './ocorrencia.js';
import { clipOf, locomotion, motionReady, strideLength } from './motion.js';
import { ZONES, warpZ, worldGroundY } from './config.js';
import { nearestPost } from './props.js';
import { transact } from './caderno.js';
import { letreiro } from './letreiro.js';
import { BUS, twoWheels } from './frota.js';
import { carSpecs } from './cars.js';
import { places } from './tiros.js';
import { GOLPES, bodyAt, caught, contactHeight, damage, fight, film, grab, height, outcome, pick, recoil, unclench } from './golpes.js';

const FIGHTERS = 5;
const SLOW = 1.3;             // quem não é o jogador bate mais devagar: dá tempo de defender
const LINK = 0.75;            // s para emendar o próximo golpe da sequência
// Distâncias entre os pés. O punho ou pé visa a superfície do corpo, antes do eixo.
const stepTo = (kind, scale) => GOLPES[kind].reach * scale * (kind === 'frontal' ? 0.87 : 0.82);
const LIMIT = 0.9;            // limite de contato, igual para quem ataca e para quem revida
const inGuard = (yaw, dx, dz) => dx * Math.sin(yaw) + dz * Math.cos(yaw) < -0.2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const roll = (who, salt) => { const s = Math.sin((who % 9973) * 12.9898 + salt * 78.233) * 43758.5453; return s - Math.floor(s); };

export const courage = (p) => roll(p.who, 61) + (p.body?.muscle > 0.4 ? 0.18 : 0) - (p.body?.old ? 0.28 : 0);

/** Mesmo alcance para a pose e para o dano. Subir ou descer o braço consome parte
 * da extensão. O cruzado e os chutes laterais precisam de espaço também pelo lado. */
function aim(w, from, yaw, scale, d, high, space) {
    const g = GOLPES[w.kind], range = g.reach * LIMIT * scale;
    const rise = high - height(w.kind) * scale;
    w.limit = Math.sqrt(Math.max(0, range * range - rise * rise));
    w.high = clamp(high, 0.15, 1.9);
    // Na frontal a sola projeta-se à frente do tornozelo.
    const offset = g.zone === 'body' ? 0.05 : w.kind === 'frontal' ? 0.18 : 0.12;
    w.reach = clamp(d - offset, 0.35, w.limit);
    if (!space) return;
    // A linha até o alvo (inclusive veículos) continua sendo verificada no contato.
    // A sonda aqui também encurta a pose quando se golpeia uma parede sem alvo.
    const arc = w.kind === 'cruzado' ? 0.3 : w.kind === 'rodado' || w.kind === 'baixo' ? -0.34 : 0;
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    for (let i = 1; i <= 10; i++) {
        const t = i / 10, z = w.reach * t, x = arc && arc * scale * Math.sin(t * Math.PI);
        if (!space.solid(from.x + sn * z + cs * x, from.z + cs * z - sn * x, 0.085)) continue;
        w.reach = Math.max(0.16, z - 0.12);
        w.limit = 0;
        break;
    }
}

export class Luta {
    constructor(app) {
        this.app = app;
        this.life = app.world.parts.life;
        this.life.setBrawl(this);
        this.foes = new Set();
        this.turns = new Set();
        this.hud = document.createElement('div');
        this.hud.className = 'vital';
        this.hud.setAttribute('role', 'meter');
        this.hud.setAttribute('aria-label', 'Saúde');
        this.hud.setAttribute('aria-valuemin', 0);
        this.hud.setAttribute('aria-valuemax', 100);
        this.hud.innerHTML = '<i></i>';
        app.ui.els.hud.append(this.hud);
        this.veil = document.createElement('div');
        this.veil.className = 'hurt-veil';
        this.veil.setAttribute('aria-hidden', 'true');
        app.ui.els.hud.before(this.veil);
        // Preso: o aviso é o próprio botão, grande o bastante para tocar várias vezes.
        this.grip = document.createElement('button');
        this.grip.type = 'button';
        this.grip.className = 'grip';
        this.grip.hidden = true;
        this.grip.innerHTML = '<b>Soltar-se</b><small></small><i aria-hidden="true"></i>';
        this.grip.querySelector('small').textContent = matchMedia('(pointer: coarse)').matches ? 'Toque várias vezes' : 'Aperte E várias vezes';
        this.grip.addEventListener('pointerdown', (e) => { e.preventDefault(); this.struggle(); });
        this.grip.addEventListener('click', (e) => { if (e.detail === 0) this.struggle(); });
        app.ui.els.hud.append(this.grip);
        window.addEventListener('keydown', (e) => {
            if (this.held && !e.repeat && !app.paused && (e.code === 'KeyE' || e.code === 'Space')) this.struggle();
        });
        this.tracer = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.004, 1, 5),
            new THREE.MeshBasicMaterial({ color: 0xffdf8c, transparent: true, opacity: 0.8, depthWrite: false }));
        this.tracer.visible = false;
        app.scene.add(this.tracer);
        this.line = new THREE.Vector3();
        app.player.onHurt = (v) => this.hurt((v - 9.8) * 14, 0, 0);
        this.rank = 0;
        this.hp = this.max;
        this.calm = 9;
        this.combo = this.comboT = this.call = this.quiet = this.pain = this.flash = 0;
        this.freeze = this.busy = this.facing = this.stance = 0;
        this.blow = this.next = this.held = this.struck = null;
        this.out = null;
        this.show();
    }

    /** A fama na orla aumenta a vida: 100, 120, 140 e 160 (campanha.js). */
    get max() { return 100 + 20 * Math.min(3, this.rank); }

    reset() {
        for (const p of this.foes) if (p.flee) p.flee.foe = null;
        this.letGo(false);
        this.foes.clear();
        this.turns.clear();
        this.combo = this.comboT = this.freeze = this.call = this.pain = this.busy = this.stars = this.stance = 0;
        this.blow = this.next = this.struck = this.out = this.last = null;
    }

    show() {
        const n = Math.round(100 * this.hp / this.max);
        if (n === this.shown) return;
        this.shown = n;
        this.hud.style.setProperty('--hp', n / 100);
        this.hud.dataset.state = n < 26 ? 'low' : n < 60 ? 'mid' : 'ok';
        this.hud.setAttribute('aria-valuenow', n);
    }

    heal(n) {
        this.hp = Math.min(this.max, this.hp + n);
        this.show();
    }

    say(kind, p) {
        if (this.quiet > 0) return;
        this.quiet = 2.6;
        this.app.talk?.react(kind, p);
    }

    // ---------- o jogador apanha ----------
    /** `dx, dz`: para onde o golpe empurra. */
    hurt(amount, dx, dz, down = false) {
        const { player, rig, audio } = this.app;
        if (!(amount > 0) || this.out || this.app.state !== 'playing') return;
        this.hp = Math.max(0, this.hp - amount);
        this.calm = 0;
        this.pain = 0.42;
        this.painSide = Math.random() < 0.5 ? -1 : 1;
        this.veil.style.setProperty('--hurt', clamp(0.35 + amount / 40, 0, 1));
        this.flash = 0.5;
        this.show();
        if (!rig.reducedMotion) {
            rig.tilt((Math.random() - 0.35) * 0.05);
            player.turnLook(this.painSide * 0.035);
        }
        if (!this.struck) audio.bump(3 + amount * 0.3);
        if (this.hp <= 0) return this.collapse(dx, dz);
        if (down && !player.vehicle) player.tumble(dx * 2.6, dz * 2.6);
        else if (!player.vehicle && !this.held) {
            player.vx += dx * 1.4;
            player.vz += dz * 1.4;
        }
    }

    collapse(dx, dz) {
        const { player } = this.app;
        this.out = { t: 0 };
        this.blow = this.next = null;
        this.app.actionKit.reset();
        letreiro.show('Apagado', 'O SAMU já foi chamado', 'out');
        if (player.vehicle) return;
        player.tumble(dx * 2 || 0.01, dz * 2);
        if (player.down) Object.assign(player.down.body.fall, { duration: 1e9, dead: true });
    }

    /** Acorda no posto de salvamento mais próximo. */
    wake() {
        const { app } = this;
        const { player, driver } = app;
        letreiro.hide();
        const x = player.x;
        const posto = nearestPost(x);
        const failed = app.missions.checkpoint();
        const lost = Math.min(60, Math.floor(driver.cash * 0.1));
        app.cancelTask();
        app.patrol.clear();
        app.patrol.units.reset();
        this.reset();
        app.goTo(posto.x + 14, warpZ(posto.x + 14, (ZONES.promenade[0] + ZONES.promenade[1]) / 2), -Math.PI / 2);
        // O setor está montado agora. Evite acordar dentro de um carrinho ou banco.
        const clear = player.space.nearest(player.x, player.z, .55, 6);
        if (clear && (clear[0] !== player.x || clear[1] !== player.z)) {
            player.reset(clear[0], clear[1], player.yaw);
            app.rig.snap(player);
        }
        this.hp = this.max;
        this.show();
        if (failed) app.missions.failed(failed, 'Você apagou na briga. Recue para defender e coma algo antes de voltar.');
        if (lost) transact(app, 'Sumiu da carteira enquanto você estava apagado', -lost);
        app.ui.toast(`Você acordou no Posto ${posto.id}. O atendimento é do SUS, de graça${lost ? ', mas sumiram R$ ' + lost : ''}.`, 5200);
    }

    // ---------- o jogador bate ----------
    /** Botão de ataque. Guarda o toque se um golpe ainda está no ar. `fresh`: foi um toque, não o botão preso. */
    attack(fresh = true) {
        if (this.held) return fresh && this.struggle();
        if (this.out || this.app.player.down) return;
        const now = this.blow;
        if (now) {
            const g = GOLPES[now.kind];
            if (!fresh && now.t < g.dur * 0.25) return;
            const late = now.t - g.at * g.dur;
            // Segurar o botão repete o ataque a cada quadro. Não apaga um toque no ritmo,
            // mesmo que ele tenha vindo até 50 ms antes de sabermos se houve contato.
            this.next ??= { perfect: false };
            if (fresh && late >= -0.05 && late <= 0.16) this.next.perfect = true;
            return;
        }
        this.launch(false);
    }

    launch(perfect) {
        const { player } = this.app;
        const near = this.app.actionKit.cast.close(this.life);
        const low = near?.entity.fall;
        const going = this.comboT > 0;
        this.combo = going ? this.combo + 1 : 0;
        if (this.combo % 4 === 0) this.serie = Math.floor(Math.random() * 3);
        const name = pick(this.combo, this.serie, { low, rush: Math.hypot(player.vx, player.vz) > 4 });
        this.blow = { kind: name, t: 0, mark: near?.entity ?? null, type: near?.type, perfect, hit: false, done: false, reach: 0.8 };
        this.comboT = GOLPES[name].dur + LINK;
        this.busy = 6;
        if (near) this.facing = this.angleTo(near.entity);
        else this.facing = player.look;
        if (!this.taught) {
            this.taught = true;
            if (!matchMedia('(pointer: coarse)').matches) this.app.ui.setHint('J ataca: socos e chutes saem em sequência · S recua e defende', 6000);
        }
    }

    angleTo(o) {
        const q = bodyAt(o), { player } = this.app;
        return Math.atan2(q.x - player.x, q.z - player.z);
    }

    /** Anda o golpe do jogador: aproxima, acerta no instante do contato e emenda o próximo. */
    swingOn(dt) {
        const w = this.blow;
        if (!w) return;
        const { player, actionKit, patrol, audio } = this.app;
        const g = GOLPES[w.kind];
        if (player.down || player.vehicle || player.riding || player.seat || this.held) {
            this.blow = this.next = null;
            this.freeze = this.comboT = 0;
            return;
        }
        // No contato o golpe trava por um instante: é o peso dele.
        if (this.freeze > 0) { this.freeze -= dt; return; }
        const last = w.t;
        w.t += dt;
        const hitAt = g.at * g.dur;
        // Depois do contato o braço recolhe do ponto atingido, sem perseguir quem recuou ou caiu.
        if (!w.done) {
            const scale = player.mesh?.scale.y || 1;
            const q = w.mark && !w.mark.gone && bodyAt(w.mark);
            const d = q ? Math.hypot(q.x - player.x, q.z - player.z) : g.reach * scale;
            const high = q ? contactHeight(w.kind, w.mark) + q.y - player.y : height(w.kind) * scale;
            const angle = q ? Math.atan2(q.x - player.x, q.z - player.z) : this.facing;
            if (q) this.facing += clamp(wrap(angle - this.facing), -8 * dt, 8 * dt);
            aim(w, player, this.facing, scale, d, high, w.mark?.seated && !w.mark.flee ? null : player.space);
            if (q && Math.abs(wrap(angle - this.facing)) > 0.32) w.limit = 0;
            if (q && w.limit && w.t < hitAt) {
                const v = clamp((d - stepTo(w.kind, scale)) / Math.max(0.06, hitAt - w.t), -1.5, 4.5);
                player.vx = Math.sin(this.facing) * v;
                player.vz = Math.cos(this.facing) * v;
            }
        }
        if (last < hitAt && w.t >= hitAt && !w.done) {
            w.done = true;
            w.t = hitAt;
            const hit = w.limit && actionKit.cast.close(this.life, w.limit, w.mark, w.kind);
            if (hit && (w.mark || !hit.entity || Math.abs(wrap(this.angleTo(hit.entity) - this.facing)) < 0.32)) {
                w.hit = true;
                this.freeze = w.perfect ? 0.085 : 0.05;
                actionKit.react(hit, w);
                patrol.punch(hit);
                if (!this.app.rig.reducedMotion) this.app.rig.tilt((w.perfect ? 0.014 : 0.008) * (Math.random() < 0.5 ? -1 : 1));
            } else audio.whiff?.(!!g.foot);
        }
        if (w.t > (g.foot ? 0.91 : 0.82) * g.dur && this.next) {
            const { perfect } = this.next;
            this.blow = this.next = null;
            this.launch(perfect && w.hit);
        } else if (w.t >= g.dur) this.blow = null;
    }

    /** O golpe `w` do jogador pegou em `p`. Devolve o desfecho, ou '' se não valeu. */
    strike(p, type, dx, dz, w) {
        const { life } = this;
        const { player, effects, audio, actionKit } = this.app;
        if (life.spared(p)) return '';
        this.last = p;
        const g = GOLPES[w.kind];
        const officer = type === 'officer';
        if (type === 'bike') {
            life.hit(p, type, dx, dz, 4, 'punch');
            return 'down';
        }
        const foe = p.flee?.foe;
        const first = !foe && !p.fall;
        const incoming = officer ? p.blow : foe?.swing;
        const counter = !!incoming && !incoming.done;
        const block = !p.fall && !counter && foe?.role === 'briga' && foe.t > 0 && g.zone === 'head'
            && inGuard(p.flee.yaw, dx, dz) && Math.random() < 0.14 + 0.24 * courage(p);
        const dmg = damage(w.kind, p, { power: (player.power || 0) + 0.15 * Math.min(3, this.rank), counter, perfect: w.perfect, block });
        const was = p.fall?.out ? 'out' : p.fall?.dead ? 'dead' : '';
        const end = was === 'dead' ? 'dead' : outcome(p, w.kind, dmg, { block });
        const pos = bodyAt(p), y = pos.y + contactHeight(w.kind, p);
        audio.blow?.(clamp(dmg / 34, 0.2, 1), !!g.foot, block);
        if (!block && (g.zone !== 'leg') && Math.random() < 0.25 + dmg / 40) effects.blood(pos.x - dx * 0.12, y, pos.z - dz * 0.12, dx, dz, clamp(dmg / 30, 0.3, 1.2));
        if (incoming && !block) {
            if (officer) { p.blow = null; p.cool = 0.5; }
            else foe.swing = null;
        }
        if (this.held) this.letGo(true);

        if (p.fall) {
            // No chão o corpo encolhe com o chute e demora mais para levantar.
            p.fall.jolt = { at: p.fall.age, dx, dz };
            if (end !== 'down') this.floor(p, end);
            else p.fall.duration = Math.max(p.fall.duration, p.fall.age + 2.4 + (100 - p.hp) * 0.02);
        } else if (end === 'stand') {
            p.stagger = { t: 0, dur: block ? 0.28 : 0.4 + dmg * 0.009, zone: block ? 'block' : g.zone, side: (g.hand || -1) * -1, dx, dz, amp: clamp(0.45 + dmg / 40, 0.5, 1.15) };
            // O passo de recuo passa por settle e pelas mesmas colisões de quem anda.
            if (foe) foe.vx = foe.vz = 0;
        } else {
            const speed = 3 + dmg * 0.12;
            if (officer) this.app.patrol.hitOfficer(p, dx, dz, speed, 'punch');
            else {
                life.engage(p);
                life.hit(p, type, dx, dz, speed, 'punch');
            }
            if (p.fall) {
                if (end === 'down') p.fall.duration = 3 + (100 - p.hp) * 0.028 + Math.random() * 1.2;
                else this.floor(p, end);
            }
        }
        if (officer) return end;
        if ((end === 'out' || end === 'dead') && end !== was) {
            this.foes.delete(p);
            if (p.flee) p.flee.foe = null;
            if (was !== 'out') {
                if (!p.thug) this.tell(pos, 2);
                life.panic(pos.x, pos.z, 12);
                this.app.talk?.comment('corpo', pos.x, pos.z);
            }
        } else if (!was && life.engage(p)) {
            const brave = p.thug ? 1 : courage(p);
            if (p.thug || brave > 0.45 && p.hp > 30 && !actionKit.armed) this.enlist(p, 'briga', 0.25);
            else if (!foe || p.hp <= 30 && brave < 0.85) this.drop(p, 'foge');
            if (first && p.flee?.foe) this.say('revida', p);
        }
        // Cada golpe novo pode trazer mais alguém, no máximo a cada 2,5 s.
        if (!p.thug && (first || this.app.time > (this.nextAlert || 0))) {
            this.nextAlert = this.app.time + 2.5;
            this.alert(p, pos.x, pos.z);
        }
        return end;
    }

    /** Não levanta mais: apagado, ainda respira; morto, não. */
    floor(p, end) {
        Object.assign(p.fall, { dead: true, out: end === 'out', duration: 1e9 });
    }

    /** Alguém viu e liga: `stars` estrelas quando a ligação termina. */
    tell(at, stars) {
        const { patrol, player, missions } = this.app;
        if (missions?.truce && !patrol.active) return;
        if (!this.seen(at) && !patrol.state.seen) return;
        this.stars = Math.max(stars, this.call ? this.stars || 0 : 0);
        this.reason = stars > 1 ? 'Pessoa desacordada' : 'Agressão';
        this.call = this.call ? Math.min(this.call, 2.5) : 2.5;
        if (patrol.active) {
            patrol.state.report(player, this.reason, stars, 'Testemunha');
            this.call = 0;
        }
    }

    seen({ x, z }) {
        let some = false;
        this.life.forEachTarget((o, type) => {
            if (some || type !== 'person' || o.child) return;
            const at = o.h.object.position, d = Math.hypot(at.x - x, at.z - z);
            some = d > 0.3 && d < 24 && openSight(at, { x, z }, this.app.player.space, d);
        });
        return some;
    }

    enlist(p, role, delay) {
        const f = p.flee;
        if (!f) return;
        // O elenco da missão espera com relógio negativo. Ao correr, já segue a altura do piso.
        if (p.thug && f.t < 0) f.t = 0;
        f.foe ??= { orbit: roll(p.who, 63) < 0.5 ? -1 : 1, swing: null, wait: 0.4 + 0.7 * roll(p.who, 64), far: 0, t: -delay };
        f.foe.role = role;
        this.foes.add(p);
    }

    /** Larga a briga: corre ou só vai embora andando. Muito machucado, vai mancando. */
    drop(p, how) {
        const f = p.flee;
        this.foes.delete(p);
        if (this.held?.by.delete(p) && !this.held.by.size) this.letGo(false);
        if (!f) return;
        const { player } = this.app;
        f.foe = null;
        f.t = 0.2;
        f.dx = player.x;
        f.dz = player.z;
        f.speed = how === 'foge' ? 2.3 + 2.3 * clamp((p.hp ?? 100) / 70, 0, 1) : 1.25;
    }

    /** A vizinhança reage a uma agressão em (x, z). */
    alert(victim, x, z) {
        const { player, patrol } = this.app;
        const count = (role) => [...this.foes].filter((o) => o.flee?.foe?.role === role).length;
        let seen = 0, films = count('filma'), fight = count('briga'), grabs = count('segura');
        this.life.forEachTarget((o, type) => {
            if (o === victim || type !== 'person' || o.water || o.fall || o.threat || this.life.spared(o)) return;
            const at = o.h.object.position;
            const d = Math.hypot(at.x - x, at.z - z);
            if (d > 17 || !openSight(at, { x, z }, player.space, d)) return;
            seen++;
            if (o.flee?.foe) return;
            const near = d < 3.2 || o.mate === victim || victim.mate === o;
            const c = courage(o);
            const late = 0.3 + d * 0.05 + 0.5 * o.caution;
            if (!this.app.actionKit.armed && c > (near ? 0.38 : 0.72) && fight + grabs < FIGHTERS && this.life.engage(o)) {
                // O terceiro a chegar segura; antes disso, só se o jogador estiver levando a melhor.
                const hold = !grabs && (fight >= 2 || fight >= 1 && this.hp > 60) && !o.body?.old;
                if (hold) grabs++;
                else fight++;
                this.enlist(o, hold ? 'segura' : 'briga', late);
                this.say(hold ? 'segura' : 'junta', o);
            } else if (c > 0.55 && films < 3 && !o.dog && this.life.engage(o)) {
                films++;
                this.enlist(o, 'filma', late);
                this.say('filma', o);
            } else if (d < 9) this.life.scare(o, x, z, late);
        });
        if (seen && !this.call && !patrol.active) {
            this.call = 4;
            this.stars = 1;
            this.reason = 'Agressão';
        }
    }

    /** O jogador sacou, morreu ou sumiu: a roda se desfaz. */
    disperse(how) {
        for (const p of [...this.foes]) this.drop(p, how);
    }

    // ---------- seguram o jogador ----------
    seize(p) {
        const { player, ui } = this.app;
        if (!this.held) {
            this.held = { by: new Set(), effort: 0, t: 0 };
            this.blow = this.next = null;
            this.grip.hidden = false;
            this.app.canvas.closest('.game-shell').classList.add('is-held');
            ui.setHint('');
            this.call = this.call ? Math.min(this.call, 1.5) : this.app.patrol.active ? 0 : 1.5;
            this.stars ||= 1;
            this.reason ||= 'Agressão';
        }
        this.held.by.add(p);
        player.vx = player.vz = 0;
        this.say('segura', p);
    }

    /** O agente agarra por trás: mesma força para se soltar, contra o relógio da algema (prisao.js). */
    arrest(o) {
        if (this.held) this.letGo(false);
        this.held = { by: new Set([o]), effort: 0, t: 0, police: true, cuff: 0 };
        this.blow = this.next = null;
        o.holding = true;
        o.blow = null;
        this.grip.hidden = false;
        this.grip.classList.add('is-police');
        this.app.canvas.closest('.game-shell').classList.add('is-held');
        this.app.ui.setHint('');
        this.app.player.vx = this.app.player.vz = 0;
        this.app.audio.bump(5);
        this.app.talk?.react('algema', o);
    }

    /** Algemado: acabou a disputa e ninguém mais bate. */
    cuffed() {
        this.disperse('anda');
        this.letGo(false);
        this.blow = this.next = this.struck = null;
        this.busy = this.call = 0;
    }

    struggle() {
        const h = this.held;
        if (!h || h.t < 0.25) return;
        h.effort += 0.15 * (1 + 0.5 * (this.app.player.power || 0)) / Math.sqrt(h.by.size);
        h.jerk = 1;
        if (!this.app.rig.reducedMotion) this.app.rig.tilt((Math.random() - 0.5) * 0.012);
        this.app.audio.effort?.(0.5);
        if (h.effort >= 1) this.letGo(true);
    }

    /** `free`: o jogador se soltou à força e quem segurava cambaleia. */
    letGo(free) {
        const h = this.held;
        if (!h) return;
        this.held = null;
        this.grip.hidden = true;
        this.grip.classList.remove('is-police');
        this.app.canvas.closest('.game-shell').classList.remove('is-held');
        this.loose = this.app.time + 6;
        for (const p of h.by) {
            if (h.police) {
                const dx = p.x - this.app.player.x, dz = p.z - this.app.player.z, d = Math.hypot(dx, dz) || 1;
                const { prison } = this.app.patrol;
                if (free) prison.escaped(p, dx / d, dz / d);
                else prison.drop(p);
                continue;
            }
            const a = p.flee?.foe;
            if (!a) continue;
            a.wait = 5 + 2 * Math.random();
            if (!free) continue;
            const dx = p.flee.x - this.app.player.x, dz = p.flee.z - this.app.player.z, d = Math.hypot(dx, dz) || 1;
            p.stagger = { t: 0, dur: 0.8, zone: 'gut', side: 1, dx: dx / d, dz: dz / d, amp: 1 };
            a.vx = dx / d * 3;
            a.vz = dz / d * 3;
            if (Math.random() < 0.3) this.life.hit(p, p.targetType, dx / d, dz / d, 4, 'punch');
        }
        h.by.clear();
    }

    /** Comandos que chegam ao corpo: preso ou no meio de um golpe não se anda. */
    drive(input) {
        return this.held || this.blow || this.out || this.app.patrol.prison.active ? { ...input, forward: 0, strafe: 0, turn: input.turn, jump: false } : input;
    }

    // ---------- cada pessoa na briga ----------
    /** Passo de quem está na roda; `open(x, z)` diz se o piso está livre. */
    move(p, dt, open) {
        const f = p.flee, a = f.foe;
        const { player } = this.app;
        const dx = player.x - f.x, dz = player.z - f.z;
        const d = Math.hypot(dx, dz) || 1;
        const ux = dx / d, uz = dz / d;
        a.t += dt;
        if (!a.swing?.done) f.yaw += wrap(Math.atan2(dx, dz) - f.yaw) * (1 - Math.exp(-9 * dt));
        if (p.stagger) {
            const s = p.stagger, v = (s.zone === 'block' ? 0.45 : 1.5 * s.amp) * (1 - smoothstep(0, 0.4, s.t));
            return this.settle(f, a, s.dx * v, s.dz * v, dt, open);
        }
        if (a.t < 0) return this.settle(f, a, 0, 0, dt, open);
        const holding = this.held?.by.has(p);
        const fighter = a.role !== 'filma';
        if (!p.thug && this.app.actionKit.armed || player.vehicle && fighter && !p.thug && Math.abs(player.vehicle.v) > 3) return this.drop(p, this.app.actionKit.armed ? 'foge' : 'anda');
        a.far = d > 25 ? a.far + dt : 0;
        if (a.far > 2 && !p.thug || this.out && this.out.t > 1.2 || (!fighter && a.t > 16)) return this.drop(p, 'anda');
        if (fighter && !holding && !p.thug && p.hp < 30 && courage(p) < 0.85) return this.drop(p, 'foge');
        if (holding) {
            // Cola nas costas e acompanha os puxões.
            const back = player.yaw + player.mesh.rotation.y, side = [...this.held.by].indexOf(p) ? 0.3 : 0;
            const k = 1 - Math.exp(-14 * dt);
            f.x += (player.x - Math.sin(back) * 0.4 + Math.cos(back) * side - f.x) * k;
            f.z += (player.z - Math.cos(back) * 0.4 - Math.sin(back) * side - f.z) * k;
            f.yaw += wrap(back - f.yaw) * k;
            f.v = a.vx = a.vz = 0;
            return;
        }
        let fwd = 0, strafe = 0;
        if (!fighter) {
            fwd = d < 4.6 ? -1.5 : d > 9 ? 1.6 : 0;
        } else if (a.role === 'segura' && (a.wait -= dt) < 0 && !player.down && !player.vehicle && !player.riding) {
            // Dá a volta para chegar por trás.
            const back = player.yaw + player.mesh.rotation.y;
            const gx = player.x - Math.sin(back) * 0.45 - f.x, gz = player.z - Math.cos(back) * 0.45 - f.z, l = Math.max(0.001, Math.hypot(gx, gz));
            if (l < 0.5 && !player.air && this.app.time > (this.loose || 0)) {
                if (this.app.actionKit.cast.meleeLine(f)) return this.seize(p);
                a.wait = 0.4;
            }
            const round = d < 1 && l > 0.6 ? a.orbit * 2.4 : 0;
            const v = Math.min(4.6, 1.2 + l * 2.5);
            return this.settle(f, a, gx / l * v + uz * round, gz / l * v - ux * round, dt, open);
        } else {
            const turn = a.role === 'briga' && this.turns?.has(p);
            const blow = a.swing && GOLPES[a.swing.kind];
            const reach = turn ? (player.down ? 0.78 : 0.95) * p.scale : 2.2 + 0.5 * roll(p.who, 66);
            fwd = clamp((d - reach) * 3, -1.4, 4.9);
            if (Math.abs(d - reach) < 0.5) strafe = a.orbit * (turn ? 0.35 : 0.8);
            if (blow) {
                fwd = a.swing.done ? 0 : clamp((d - stepTo(a.swing.kind, p.scale)) * 8, -1.2, 1.9);
                strafe = 0;
                this.incoming(p, a.swing, f, f.yaw, d, dt);
                if (a.swing.t > blow.dur) {
                    // Às vezes emenda um segundo golpe.
                    a.chain = !a.chain && !player.down && !player.vehicle && d < 1.2 * p.scale && Math.random() < 0.45;
                    a.swing = a.chain ? { kind: a.swing.kind === 'jab' ? 'direto' : d < 0.9 ? 'gancho' : 'cruzado', t: 0, done: false } : null;
                    a.wait = 0.5 + 1.1 * Math.random();
                }
            } else if (turn && !player.vehicle && d < 1.25 * p.scale && (a.wait -= dt) < 0) {
                const r = Math.random();
                const kind = player.down ? (r < 0.6 ? 'chao' : 'pisao')
                    : d > 1.08 * p.scale ? (r < 0.5 ? 'baixo' : 'frontal')
                    : r < 0.35 ? 'jab' : r < 0.6 ? 'direto' : r < 0.78 ? 'cruzado'
                    : r < 0.9 ? 'baixo' : d < 0.9 * p.scale ? 'gancho' : 'rodado';
                if (this.contact(f, kind)) a.swing = { t: 0, done: false, kind };
                else a.wait = 0.24;
            }
        }
        // quem cerca não se amontoa
        let px = 0, pz = 0;
        for (const o of this.foes) {
            if (o === p || !o.flee) continue;
            const ox = f.x - o.flee.x, oz = f.z - o.flee.z, l = Math.hypot(ox, oz);
            if (l < 1.1 && l > 0.01) {
                px += ox / l * (1.1 - l) * 3;
                pz += oz / l * (1.1 - l) * 3;
            }
        }
        this.settle(f, a, ux * fwd + uz * strafe + px, uz * fwd - ux * strafe + pz, dt, open);
    }

    /** Adversários e agentes miram até o contato. Se houve esquiva, terminam o
     * movimento na direção original, sem girar o braço ou a perna atrás do jogador. */
    incoming(p, w, from, yaw, d, dt, fits = true) {
        w.t += dt / SLOW;
        if (w.done) return;
        const { player, audio } = this.app, g = GOLPES[w.kind];
        const chin = this.stance > 0.5 && g.zone === 'head' ? 0.08 : 0;
        const high = (height(w.kind) - chin) * (player.mesh?.scale.y || 1);
        aim(w, from, yaw, p.scale || p.h.object.scale.y, d, high + player.y - from.y, player.space);
        if (w.t < g.at * g.dur) return;
        w.t = g.at * g.dur;
        w.done = true;
        w.yaw = yaw;
        const ux = (player.x - from.x) / d, uz = (player.z - from.z) / d;
        const facing = Math.sin(yaw) * ux + Math.cos(yaw) * uz;
        if (fits && d < w.limit && facing > 0.95 && this.contact(from, w.kind, high)) this.land(p, w.kind, ux, uz);
        else audio.whiff?.(!!g.foot);
    }

    /** Vale o estado no contato: o jogador pode ter levantado, caído ou entrado num carro. */
    contact(from, kind, high = height(kind)) {
        const { player, actionKit } = this.app;
        return !this.out && !player.air && !player.vehicle && !!player.down === (GOLPES[kind].zone === 'body')
            && actionKit.cast.meleeLine(from, high);
    }

    /** O golpe de alguém da roda chegou no jogador. */
    land(p, kind, ux, uz) {
        const { player, effects, audio } = this.app;
        const g = GOLPES[kind];
        const guard = this.guarding && g.zone !== 'body' && inGuard(this.facing, ux, uz);
        const dmg = damage(kind, { body: {} }, { power: (p.body?.muscle ?? 0) * 0.4 }) * 0.42 * (p.body?.old ? 0.6 : 1) * (guard ? 0.3 : 1);
        this.struck = { zone: guard ? 'block' : g.zone, side: (g.hand || -1) * -1, amp: clamp(0.5 + dmg / 18, 0.5, 1.1) };
        audio.blow?.(clamp(dmg / 14, 0.2, 1), !!g.foot, guard);
        if (!guard && g.zone === 'head' && Math.random() < 0.3) effects.blood(player.x - ux * 0.1, player.y + 1.6, player.z - uz * 0.1, ux, uz, 0.4);
        const fall = !guard && !player.down && !this.held && Math.random() < g.down * 0.4 * (1 + (100 - this.hp) / 60);
        this.hurt(dmg, ux, uz, fall);
    }

    /** A grade estática não inclui os carros. Se um veículo avançou sobre o
     * lutador, permita que ele saia de dentro do contorno. */
    canStep(f, x, z, open) {
        if (!open(x, z)) return false;
        const cars = this.app.player.blockers;
        if (cars) for (const b of cars) {
            if (covers(b, x, z, 0.28) && !covers(b, f.x, f.z, 0.28)) return false;
        }
        return true;
    }

    settle(f, a, vx, vz, dt, open) {
        const k = 1 - Math.exp(-8 * dt);
        a.vx = (a.vx || 0) + (vx - (a.vx || 0)) * k;
        a.vz = (a.vz || 0) + (vz - (a.vz || 0)) * k;
        const x = f.x + a.vx * dt, z = f.z + a.vz * dt;
        if (this.canStep(f, x, z, open)) { f.x = x; f.z = z; }
        else if (x !== f.x && this.canStep(f, x, f.z, open)) { f.x = x; a.vz = 0; }
        else if (z !== f.z && this.canStep(f, f.x, z, open)) { f.z = z; a.vx = 0; }
        else { a.vx = a.vz = 0; a.orbit *= -1; }
        f.v = Math.hypot(a.vx, a.vz);
    }

    pose(p, dt, t) {
        const f = p.flee, a = f.foe;
        const { player } = this.app;
        const rest = clipOf(p.sex, 'idle1');
        const back = a.vx * Math.sin(f.yaw) + a.vz * Math.cos(f.yaw) < -0.1 ? -1 : 1;
        if (rest && motionReady()) {
            const v = f.v / p.scale;
            f.phase = (f.phase + back * f.v * dt / (strideLength(p.sex, Math.max(0.4, v)) * p.scale) + 1000) % 1000;
            locomotion(p.h, p.sex, f.phase, v, { clip: rest, u: (t + p.who % 7) / rest.dur });
        }
        if (a.t < 0) return;
        const k = smoothstep(0, 0.3, a.t) * (f.exit ? 0 : 1);
        if (a.role === 'filma') return film(p.h, k, t + p.who);
        if (this.held?.by.has(p)) return grab(p.h, smoothstep(0, 0.2, this.held.t), this.held.jerk || 0);
        const d = Math.hypot(f.x - player.x, f.z - player.z);
        const blow = a.swing && GOLPES[a.swing.kind];
        fight(p.h, {
            k: k * smoothstep(9, 4, d), t: t * 5 + p.who, plant: 1 - smoothstep(0.3, 1, f.v), block: p.stagger?.zone === 'block' ? 1 : 0,
            blow: a.swing?.kind, u: blow ? Math.min(1, a.swing.t / blow.dur) : 0, reach: a.swing?.reach, high: a.swing?.high
        });
    }

    /** Movimento de quem levou um golpe e continuou em pé. Vale para qualquer pose. */
    flinch(p, dt) {
        const s = p.stagger;
        s.t += dt;
        if (s.t > s.dur) { p.stagger = null; return; }
        recoil(p.h.bones, s.zone, s.t / s.dur, s.side, s.amp);
    }

    // ---------- por quadro ----------
    /** Depois de o jogador ser posado: guarda, golpe, agarrão e reação à dor. */
    body(dt) {
        const { player, actionKit, time } = this.app;
        if (this.app.patrol.prison.active) { this.stance = 0; return this.app.patrol.prison.pose(player.human); }
        if (player.vehicle || player.down || player.riding || player.seat) { this.stance = 0; return; }
        let near = null, best = 5;
        for (const p of this.foes) {
            if (!p.flee?.foe || p.flee.foe.role === 'filma' || p.flee.foe.t <= 0 || p.fall) continue;
            // Quem vem segurar chega sem ser encarado, a menos que esteja sozinho.
            const d = Math.hypot(p.flee.x - player.x, p.flee.z - player.z) + (p.flee.foe.role === 'segura' ? 3.5 : 0);
            if (d < best) { best = d; near = p; }
        }
        const w = this.blow;
        const ready = (w || near && player.speed < 4.4) && !actionKit.armed && !this.held;
        this.stance = damp(this.stance || 0, ready ? 1 : 0, w ? 30 : 9, dt);
        // O corpo encara o adversário; a câmera continua livre.
        if (this.stance > 0.02) {
            if (!w && near) this.facing = this.angleTo(near);
            const g = w && GOLPES[w.kind];
            // Ao recuar, a passada tenta virar o corpo de costas. Até o contato, o golpe
            // assume o giro completo e aponta para a altura real do oponente, mesmo em desnível.
            const turn = this.stance * (1 - Math.exp(-(w ? 28 : 12) * dt));
            // A pose do visitante precede swingOn no quadro. Exibir o instante
            // exato do contato junto do som, mesmo se o passo atravessa esse ponto.
            const u = w ? w.done ? w.t / g.dur : Math.min(g.at, (w.t + dt) / g.dur) : 0;
            const lock = w ? smoothstep(0.3, 0.95, u / g.at) : 0;
            player.mesh.rotation.y += wrap(this.facing - player.yaw - player.mesh.rotation.y) * Math.max(turn, lock);
            fight(player.human, {
                k: this.stance, t: time * 5, plant: w ? 1 : 1 - smoothstep(0.3, 1, player.speed), block: this.guarding ? 1 : 0,
                blow: w?.kind, u, reach: w?.reach, high: w?.high ?? height(w?.kind)
            });
        }
        if (this.held) {
            this.held.t += dt;
            this.held.jerk = Math.max(0, (this.held.jerk || 0) - 4 * dt);
            caught(player.human, smoothstep(0, 0.2, this.held.t), time, this.held.jerk);
        }
        if (this.pain > 0) {
            this.pain = Math.max(0, this.pain - dt);
            const s = this.struck;
            recoil(player.human.bones, s?.zone ?? 'head', 1 - this.pain / 0.42, s?.side ?? this.painSide, s?.amp ?? 0.8);
        } else this.struck = null;
    }

    /** Só dois batem. Quem já armou um golpe mantém a vez até terminar, mesmo que outro
     * se aproxime mais. Uma passagem, sem criar listas e ordenar a roda a cada quadro. */
    chooseTurns() {
        const { player } = this.app;
        if (this.turns.size) this.turns.clear();
        let first, second, d1 = Infinity, d2 = Infinity;
        for (const p of this.foes) {
            const a = p.flee?.foe;
            if (p.gone || !a) { this.foes.delete(p); continue; }
            if (p.fall || a.role !== 'briga') {
                a.swing = null;
                continue;
            }
            const d = a.swing ? -1 : dist2(p.flee, player);
            if (d < d1) {
                second = first;
                d2 = d1;
                first = p;
                d1 = d;
            } else if (d < d2) {
                second = p;
                d2 = d;
            }
        }
        if (first) this.turns.add(first);
        if (second) this.turns.add(second);
    }

    update(dt) {
        if (dt <= 0) return;
        const { app } = this;
        const { player, patrol } = app;
        unclench();
        this.comboT -= dt;
        this.quiet -= dt;
        this.busy = Math.max(0, (this.busy || 0) - dt);
        this.flash = Math.max(0, this.flash - dt);
        this.veil.classList.toggle('on', this.flash > 0 || (this.hp < 26 && !this.out));
        app.ui.els.hud.classList.toggle('fighting', !app.actionKit.armed && (this.busy > 0 || this.foes.size > 0));
        this.pools();
        if (this.out) {
            if (this.held) this.letGo(false);
            this.out.t += dt;
            app.canvas.closest('.game-shell').classList.toggle('is-out', this.out.t > 0.8);
            if (this.out.t > 3.4 && !this.out.gone) {
                this.out.gone = true;
                app.cut(() => {
                    app.canvas.closest('.game-shell').classList.remove('is-out');
                    this.wake();
                });
            }
            return;
        }
        this.swingOn(dt);
        if (this.held) {
            const h = this.held;
            h.effort = Math.max(0, h.effort - 0.28 * dt);
            this.grip.style.setProperty('--effort', Math.min(1, h.effort));
            this.grip.style.setProperty('--cuff', h.cuff || 0);
            for (const p of h.by) if (p.fall || p.gone || !(p.holding || p.flee?.foe)) h.by.delete(p);
            if (!h.by.size || player.down || player.vehicle) this.letGo(false);
        }
        this.calm += dt;
        if (this.calm > 6 && this.hp < this.max / 2) this.heal(Math.min(5 * dt, this.max / 2 - this.hp));
        // Recuar sem bater é defender: o golpe pega nos braços.
        this.guarding = this.stance > 0.5 && !this.blow && !this.held && player.vx * Math.sin(this.facing) + player.vz * Math.cos(this.facing) < -0.4;
        this.chooseTurns();
        if (this.call > 0 && (this.call -= dt) <= 0) {
            this.call = 0;
            if (!patrol.active) patrol.state.report(player, this.reason, this.stars || 1, 'Testemunha');
            this.stars = 0;
        }
        this.police(dt);
        if (this.tracer.visible && (this.tracerT -= dt) < 0) this.tracer.visible = false;
    }

    /** Poça sob quem não levanta mais, uma por corpo, quando ele para de escorregar. */
    pools() {
        const mark = (p) => {
            const f = p.fall;
            if (!f?.dead || f.pooled || f.age < 0.9) return;
            f.pooled = true;
            const at = p.h.object.position;
            this.app.effects.pool(at.x + f.dx * 0.25, at.z + f.dz * 0.25, f.shot ? 0.62 : f.out ? 0.16 : f.fly || f.strength > 0.5 ? 0.5 : 0.3);
        };
        this.life.forEachBody(mark);
        for (const o of this.app.patrol.units.pool) if (o.active) mark(o);
    }

    /** Quem bateu num agente leva de volta: de perto ele revida em vez de só algemar. */
    baton(o, dt) {
        const { player, patrol } = this.app;
        const d = Math.hypot(player.x - o.x, player.z - o.z) || 1;
        const fits = o.ready && !o.returning && !this.held && !this.out && !patrol.prison.active && !player.vehicle && !player.down;
        const w = o.blow;
        if (!w) {
            if (!fits || this.busy < 3 || d > 1.35 || (o.cool = (o.cool ?? 0.5) - dt) > 0) return;
            const r = Math.random();
            o.blow = { kind: r < 0.45 ? 'direto' : r < 0.75 ? 'cruzado' : 'frontal', t: 0, done: false };
            return;
        }
        const g = GOLPES[w.kind];
        this.incoming(o, w, o.h.object.position, o.yaw, d, dt, fits);
        // A patrulha já girou a malha para perseguir. Só retoma esse rumo
        // enquanto termina de baixar a guarda.
        if (w.done) o.h.object.rotation.y = w.yaw + wrap(o.yaw - w.yaw) * smoothstep(0.75, 1, w.t / g.dur);
        fight(o.h, { k: smoothstep(0, 0.1, w.t), t: this.app.time * 5, blow: w.kind, u: Math.min(1, w.t / g.dur), reach: w.reach, high: w.high });
        if (w.t > g.dur) {
            o.blow = null;
            o.cool = 0.7 + Math.random();
        }
    }

    /** Tiro em quem dirige: o vidro quebra de verdade e a porta segura parte do dano. Na moto não há lataria. */
    struckCar(car, from, dir, hit, ux, uz) {
        const { world, effects, audio, boarding } = this.app;
        const bike = twoWheels(car);
        const r = world.parts.traffic.hit(car, ux, uz, from, dir);
        if (r.glass) {
            effects.glass(r.at.x, r.at.y, r.at.z, r.glass === 'estoura' ? 30 : 9, ux * .46, uz * .46, car);
            if (r.exit) effects.glass(r.exit.x, r.exit.y, r.exit.z, 21, ux * .92, uz * .92, car);
            audio.glass(r.glass, r.at.y - (car.y ?? 0));
        } else if (r.material === 2) audio.tyre(r.deflated);
        else if (!r.open) audio.clank();
        if (r.victim === 1 && car.passenger) {
            this.app.driver.cancelFare();
            this.app.ui.toast('Passageiro atingido · corrida interrompida', 2600);
            return;
        }
        if (!hit || r.victim !== 0) return;
        if (!bike && Math.abs(car.v) > 1) {
            const side = Math.sign(ux * Math.cos(car.yaw) - uz * Math.sin(car.yaw)) || 1;
            car.stun = Math.max(car.stun || 0, .45);
            car.spin = (car.spin || 0) + side * Math.min(.38, Math.abs(car.v) * .024);
        }
        this.hurt(bike ? 11 : r.hurt === 'dead' ? 10 : 5, ux * 0.4, uz * 0.4);
        if (bike && !this.out && this.hp < 55 && Math.random() < 0.5 && boarding.bail(car.vx * 0.9 + ux * 2, car.vz * 0.9 + uz * 2)) this.app.driver.left();
    }

    /** Com três estrelas a polícia atira de 4 a 30 m, com linha livre. Correr atrapalha a mira. */
    police(dt) {
        const { player, patrol, effects, audio } = this.app;
        const { state } = patrol;
        for (const o of state.officers) {
            const d = Math.hypot(o.x - player.x, o.z - player.z);
            const free = state.level >= 3 && state.seen && o.ready && d > 4 && d < 30 && !player.down && !this.held?.police && !patrol.prison.active;
            o.aim = damp(o.aim || 0, free ? 1 : 0, 7, dt);
            if (!free) { o.trigger = 1.2 + Math.random(); continue; }
            if ((o.trigger -= dt) > 0) continue;
            o.trigger = 0.9 + Math.random() * 1.5;
            if (!canReach(player.space, o.x, o.z, player.x, player.z, 0.08)) continue;
            const speed = player.vehicle ? Math.abs(player.vehicle.v) * 0.6 : player.speed;
            const hit = Math.random() < clamp(0.72 - d * 0.017 - speed * 0.05, 0.08, 0.7);
            const ux = (player.x - o.x) / d, uz = (player.z - o.z) / d;
            const y = worldGroundY(o.x, o.z) + 1.42;
            const miss = hit ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random());
            const car = player.vehicle;
            let tx = player.x + uz * miss, tz = player.z - ux * miss, ty = player.y + 1.15;
            // Traçante e impacto usam a mesma reta desde o cano até o banco. No
            // ônibus o motorista fica quase cinco metros à frente do centro.
            if (car && !twoWheels(car)) {
                const [w, h, u] = places(carSpecs(car.kind), car.kind === BUS ? 'bus' : '')[0];
                const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw);
                const off = hit ? (Math.random() - .5) * .35 : miss;
                tx = car.x + sn * u + cs * w + uz * off;
                tz = car.z + cs * u - sn * w - ux * off;
                ty = (car.y ?? player.y) + h - .07 + .45 * Math.random();
            }
            audio.shot();
            effects.muzzle(o.x + ux * 0.7, y, o.z + uz * 0.7, ux, 0, uz);
            this.line.set(tx - o.x - ux * 0.7, ty - y, tz - o.z - uz * 0.7);
            const len = this.line.length();
            this.tracer.position.set(o.x + ux * 0.7, y, o.z + uz * 0.7).addScaledVector(this.line, 0.5);
            this.tracer.scale.set(1, len, 1);
            this.tracer.quaternion.setFromUnitVectors(UP, this.line.normalize());
            this.tracer.visible = true;
            this.tracerT = 0.045;
            if (car) this.struckCar(car, { x: o.x + ux * .7, y, z: o.z + uz * .7 }, this.line, hit, ux, uz);
            else if (hit) this.hurt(11, ux * 0.4, uz * 0.4);
        }
    }
}

const UP = new THREE.Vector3(0, 1, 0);
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
