/**
 * Falas da rua: balões curtos sobre a cabeça de quem está falando.
 *
 *   ambiente   a cada 5 a 9 s, alguém a 3–13 m, à frente da câmera; dupla que caminha junta conversa
 *   reação     esbarrão, briga, assalto, tiro e abordagem falam na hora e passam na frente do ambiente
 *   conversa   "Trocar ideia" com quem está a até 1,9 m: cumprimento e resposta com dica de missão ou
 *              curiosidade do ponto mais próximo do catálogo, sem repetir até a lista acabar
 *   corrida    o passageiro do táxi ou do aplicativo puxa assunto e reclama da direção
 *
 * Os textos estão em conversas.js e saem de um baralho: nada se repete antes de a lista acabar.
 *
 * Duração na tela = 1,3 s + 0,055 s por letra. No máximo três balões. A voz é a do próprio aparelho, só
 * na conversa e nas reações, e desliga em Ajustes.
 */
import { SPOTS, spotDistance } from './catalogo.js';
import { CORRIDA, DICAS, DUETOS, FALAS, SABIDAS, SEM_ASSUNTO } from './conversas.js';
import { BEACHES, CANALS } from './config.js';
import { beachAt } from './utils.js';
import { canReach } from './space.js';

/**
 * Baralho: cada lista sai inteira, embaralhada, antes de repetir, e a última carta nunca abre a
 * rodada seguinte. O que já saiu fica no aparelho, para a próxima visita não começar pelo mesmo.
 */
export class Baralho {
    constructor(saved = {}) {
        this.seen = saved && typeof saved === 'object' ? saved : {};
    }

    draw(key, list) {
        let used = (Array.isArray(this.seen[key]) ? this.seen[key] : []).filter((i) => i < list.length);
        if (used.length >= list.length) used = list.length > 2 ? used.slice(-Math.ceil(list.length / 3)) : used.slice(-1);
        if (list.length === 1) used = [];
        const left = list.map((_, i) => i).filter((i) => !used.includes(i));
        const i = left[Math.floor(Math.random() * left.length)];
        used.push(i);
        this.seen[key] = used;
        return list[i];
    }
}
const STORE = 'santos-orla-falas';
const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
// Só vozes que soam como gente. As sintéticas antigas ficam para quem ligar a opção em Ajustes.
const NATURAL = /natural|neural|premium|enhanced|aprimorad|online|siri/i;
const SHOW = 3;

export class Falas {
    constructor(app) {
        this.app = app;
        this.host = document.getElementById('falas');
        this.free = Array.from({ length: SHOW }, () => {
            const el = document.createElement('p');
            el.className = 'fala';
            el.hidden = true;
            this.host.append(el);
            return { el, p: null, t: 0, urgent: false };
        });
        this.queue = [];
        this.next = 6;
        this.told = new Set();
        this.deck = new Baralho(load());
        this.cop = 0;
        this.synth = window.speechSynthesis;
        const box = document.getElementById('voicesEnabled');
        box.checked = app.settings.voices === true;
        box.onchange = () => {
            app.settings.voices = box.checked;
            if (!box.checked) this.synth?.cancel?.();
            app.saveSettings();
        };
    }

    get voices() { return this.app.settings.voices !== false; }

    /** Uma fala da lista, com o canal e a praia de quem fala. */
    line(kind, p) {
        const at = p?.h?.object?.position ?? p ?? this.app.player;
        const canal = CANALS.reduce((a, b) => (Math.abs(a.x - at.x) < Math.abs(b.x - at.x) ? a : b));
        return this.deck.draw(kind, FALAS[kind]).replace('{canal}', canal.name).replace('{praia}', beachAt(at.x, BEACHES).name);
    }

    save() {
        try { localStorage.setItem(STORE, JSON.stringify(this.deck.seen)); } catch { /* sem armazenamento, o baralho vale só nesta visita */ }
    }

    reset() {
        this.queue.length = 0;
        for (const b of this.free) this.drop(b);
        this.synth?.cancel?.();
    }

    drop(b) {
        b.p = null;
        b.el.hidden = true;
    }

    /** `p`: pessoa com `h.object`, ou um ponto fixo { x, y, z }. */
    say(p, text, { urgent = false, voice = urgent } = {}) {
        if (!p || !text) return false;
        let b = this.free.find((o) => o.p === p) ?? this.free.find((o) => !o.p);
        if (!b && urgent) b = this.free.find((o) => !o.urgent) ?? this.free[0];
        if (!b) return false;
        Object.assign(b, { p, urgent, t: 1.3 + text.length * 0.055, id: p.who });
        b.el.textContent = text;
        b.el.classList.toggle('is-loud', urgent);
        if (voice) this.speak(p, text, urgent);
        return true;
    }

    speak(p, text, urgent) {
        const s = this.synth;
        if (!s || !this.voices || !this.app.audio.live || (s.speaking && !urgent)) return;
        const any = s.getVoices().filter((v) => /^pt([-_]BR)?$/i.test(v.lang)), good = any.filter((v) => NATURAL.test(v.name + v.voiceURI));
        const voice = good.length || this.app.settings.voices !== true ? good : any;
        if (!voice.length) return;
        const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g, '')), r = ((p.who || 0) * 0.618) % 1;
        u.lang = 'pt-BR';
        u.voice = voice[Math.floor(r * voice.length)];
        u.pitch = p.child ? 1.45 : p.sex === 'f' ? 1 + r * 0.16 : 0.86 + r * 0.18;
        u.rate = urgent ? 1.2 : 1 + r * 0.1;
        u.volume = 0.85;
        s.cancel();
        s.speak(u);
    }

    react(kind, p) { return this.say(p, this.line(kind, p), { urgent: true }); }

    /** Depois do tiro: até duas pessoas por perto gritam. */
    scare(people) {
        if (this.scared > 0 || !people.length) return;
        this.scared = 2.4;
        this.queue.length = 0;
        const list = people.slice().sort(() => Math.random() - 0.5);
        this.react('fuga', list[0]);
        if (list[1]) this.queue.push({ in: 0.7, p: list[1], text: this.line('fuga', list[1]), urgent: true });
    }

    // ---------- trocar ideia ----------
    partner() {
        const a = this.app, p = a.player;
        if (a.missions.id || a.actionKit.armed || a.patrol.state.level || this.queue.length || p.seat || p.riding || p.vehicle || a.driver.fare) return null;
        const s = Math.sin(p.look), c = Math.cos(p.look);
        let best = null, score = 1.9;
        a.world.parts.life.forEachTarget((o, type) => {
            if (type !== 'person' || o.water || o.threat || o.fall || o.flee || o.run || o.panic > 0) return;
            const q = o.h.object.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
            if (d >= score || Math.abs(q.y - p.y) > 0.9 || (dx * s + dz * c) / Math.max(d, 0.01) < 0.6 || !canReach(p.space, p.x, p.z, q.x, q.z, 0.08)) return;
            best = o;
            score = d;
        });
        return best;
    }

    get action() { return this.partner() ? 'Trocar ideia' : ''; }

    act() {
        const o = this.partner();
        if (!o) return false;
        this.reset();
        const p = this.app.player;
        this.say({ h: p.mesh?.h ?? { object: p.root }, who: 7, sex: 'm', me: true }, this.line('ola', p), { voice: true });
        const said = o.child ? [this.line('crianca', o)] : this.advice(p);
        let at = 1.5;
        for (const text of [...said, o.child ? '' : this.line('tchau', o)].filter(Boolean)) {
            this.queue.push({ in: at, p: o, text, voice: true });
            at += 1.1 + text.length * 0.058;
        }
        // para, vira para você e só segue caminho quando a conversa acaba
        o.talk = at + 0.6;
        if (o.mate) o.mate.talk = o.talk;
        this.app.world.parts.life.forEachTarget((m) => { if (m.mate === o) m.talk = o.talk; });
        this.next = at + 5;
        return true;
    }

    /** Dica de missão e curiosidade em rodízio; cada uma sai uma vez antes de repetir. */
    advice(player) {
        const open = this.app.missions.list.filter((m) => !m.done && DICAS[m.id] && !this.told.has(m.id));
        let spot = null, near = 140;
        for (const s of SPOTS) {
            const d = spotDistance(s, player.x, player.z);
            if (d < near && s.fact && !this.told.has(s.id)) { near = d; spot = s; }
        }
        const known = SABIDAS.filter((k) => !this.told.has(k));
        if (spot && (this.turn = !this.turn)) {
            this.told.add(spot.id);
            return [`Tá vendo ali? ${spot.name}.`, spot.fact];
        }
        if (open.length && (this.job = !this.job || !known.length)) {
            this.told.add(open[0].id);
            return DICAS[open[0].id];
        }
        if (known.length) {
            this.told.add(known[0]);
            return [known[0]];
        }
        this.told.clear();
        return [this.deck.draw('sem', SEM_ASSUNTO)];
    }

    // ---------- conversa solta na rua ----------
    ambient() {
        const a = this.app, cam = a.camera.position, look = a.camera.getWorldDirection(this.dir ||= cam.clone()), list = [];
        a.world.parts.life.forEachTarget((o, type) => {
            if (type !== 'person' || o.fall || o.threat || o.flee || o.water || o.panic > 0) return;
            const q = o.h.object.position, dx = q.x - cam.x, dz = q.z - cam.z, d = Math.hypot(dx, dz);
            if (d > 3 && d < 13 && dx * look.x + dz * look.z > d * 0.72) list.push(o);
        });
        // o pregão do ambulante passa na frente da conversa comum
        const o = list.find((p) => p.hawk && Math.random() < 0.6) ?? list[Math.floor(Math.random() * list.length)];
        if (!o) return;
        const mate = o.mate && !o.mate.child && list.includes(o.mate) ? o.mate : null;
        if (mate && !o.child) {
            const lines = this.deck.draw('duetos', DUETOS);
            let at = 0;
            lines.forEach((text, i) => {
                this.queue.push({ in: at, p: i % 2 ? mate : o, text });
                at += 1.5 + text.length * 0.055;
            });
            this.next += at;
            return;
        }
        const kind = o.hawk || this.topic(o);
        this.say(o, this.line(kind, o), { voice: !!o.hawk });
    }

    /** O assunto de cada um: primeiro o que o jogador está aprontando, depois o tempo, o lugar e a idade. */
    topic(o) {
        const a = this.app, { climate, sky } = a.world, r = Math.random();
        if (o.child) return 'crianca';
        if (a.actionKit.armed && r < 0.85) return 'armado';
        if (a.patrol.state.level && r < 0.7) return 'procurado';
        if (a.brawl.hp < 45 && r < 0.6) return 'ferido';
        if (o.item === 'celular') return 'celular';
        if (o.run) return 'corrida';
        if (climate.rain > 0.3 && r < 0.75) return 'chuva';
        if (o.body?.old && r < 0.65) return 'velho';
        if (sky.night > 0.6 && r < 0.6) return 'noite';
        if (climate.rain < 0.05 && sky.night < 0.3 && r < 0.12) return 'noroeste';
        return FALAS[o.place] ? o.place : 'calcada';
    }

    /** Alguém por perto comenta o que acabou de acontecer em (x, z). No máximo um a cada 3,5 s. */
    comment(kind, x, z) {
        if (this.remark > 0) return;
        let who = null, near = 15;
        this.app.world.parts.life.forEachTarget((o, type) => {
            if (type !== 'person' || o.child || o.fall || o.threat || o.water) return;
            const q = o.h.object.position, d = Math.hypot(q.x - x, q.z - z);
            if (d > 1.5 && d < near) { near = d; who = o; }
        });
        if (!who) return;
        this.remark = 3.5;
        this.say(who, this.line(kind, who), { urgent: true });
    }

    /** Quem está dentro do carro grita. */
    shout(kind, car) {
        if (!car.crew || this.remark > 0) return;
        this.remark = 1.6;
        const spot = { get x() { return car.x; }, get y() { return (car.y ?? 0) - 0.15; }, get z() { return car.z; } };
        this.say({ who: car.plateId, h: { object: { position: spot, visible: true } } }, this.line(kind, car), { urgent: true });
    }

    /** O passageiro conversa com o motorista. `event`: pickup, red, impact ou paid. */
    ride(car, service, event, seed) {
        if (!car) return;
        const spot = { get x() { return car.x; }, get y() { return (car.y ?? 0) - 0.15; }, get z() { return car.z; } };
        const p = this.rider = event === 'pickup' || !this.rider ? { who: seed * 7 + 3, sex: seed % 2 ? 'f' : 'm', h: { object: { position: spot, visible: true } } } : this.rider;
        if (event !== 'pickup') return this.say(p, this.deck.draw(event, CORRIDA[event]), { urgent: true });
        const kind = service === 'Táxi' ? 'taxi' : 'app';
        let at = 0.5;
        for (const text of this.deck.draw(kind, CORRIDA[kind])) {
            this.queue.push({ in: at, p, text, voice: true });
            at += 3.2 + text.length * 0.06;
        }
        this.queue.sort((a, b) => a.in - b.in);
    }

    update(dt) {
        const a = this.app, on = a.rig.phase === 'walk' && !a.race.active && a.mode !== 'map';
        this.scared = Math.max(0, (this.scared || 0) - dt);
        this.remark = Math.max(0, (this.remark || 0) - dt);
        if ((this.keep = (this.keep ?? 20) - dt) < 0) { this.keep = 20; this.save(); }
        this.host.hidden = !on;
        if (!on) return;
        for (const q of this.queue) q.in -= dt;
        while (this.queue.length && this.queue[0].in <= 0) {
            const q = this.queue.shift();
            if (!q.p.fall && (!q.p.flee || q.urgent)) this.say(q.p, q.text, q);
        }
        if ((this.next -= dt) <= 0) {
            this.next = 5 + Math.random() * 4;
            if (!this.queue.length && !a.driver.car && !a.brawl.foes?.size) this.ambient();
        }
        if (a.patrol.state.level && (this.cop -= dt) <= 0) {
            const { player } = a, o = a.patrol.state.officers.find((u) => u.ready && !u.fall && Math.hypot(u.x - player.x, u.z - player.z) < 16);
            this.cop = o ? 6 : 0.5;
            if (o) this.react('policia', o);
        }
        const w = innerWidth, h = innerHeight, v = this.at ||= a.camera.position.clone();
        for (const b of this.free) {
            if (!b.p) continue;
            const o = b.p.h?.object;
            if ((b.t -= dt) <= 0 || b.p.who !== b.id || b.p.gone || (o && o.visible === false)) { this.drop(b); continue; }
            v.copy(o ? o.position : b.p);
            v.y += o ? (b.p.seated ? 1.45 : b.p.child ? 1.35 : 1.98 * (o.scale?.y || 1)) : 0;
            const far = v.distanceTo(a.camera.position);
            v.project(a.camera);
            const seen = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1 && far < 32;
            b.el.hidden = !seen;
            if (!seen) continue;
            const half = Math.min(120, w * 0.3), x = Math.max(half + 8, Math.min(w - half - 8, (v.x * 0.5 + 0.5) * w)), y = Math.max(96, (0.5 - v.y * 0.5) * h);
            b.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.max(0.78, Math.min(1, 7 / far)).toFixed(3)})`;
            b.el.style.opacity = Math.min(1, b.t * 4).toFixed(2);
        }
    }
}
