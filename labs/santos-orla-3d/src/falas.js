/**
 * Falas da rua: balões curtos sobre a cabeça de quem está falando.
 *
 *   ambiente   a cada 5 a 9 s, alguém a 3–13 m, à frente da câmera; dupla que caminha junta conversa
 *   reação     esbarrão, briga, assalto, tiro e abordagem falam na hora e passam na frente do ambiente
 *   conversa   "Trocar ideia" com quem está a até 1,9 m: cumprimento e resposta com dica de missão ou
 *              curiosidade do ponto mais próximo do catálogo, sem repetir até a lista acabar
 *
 * Duração na tela = 1,3 s + 0,055 s por letra. No máximo três balões. A voz é a do próprio aparelho, só
 * na conversa e nas reações, e desliga em Ajustes.
 */
import { SPOTS, spotDistance } from './catalogo.js';
import { canReach } from './space.js';

const LINES = {
    calcada: ['Suave, mano?', 'Que calor é esse, meu!', 'Bora tomar um coco?', 'Tô indo no Canal 3, já volto.', 'Hoje a praia tá lotada, hein.', 'Mó lua, passa protetor aí.', 'Vou ali buscar uma média.', 'Domingo é orla, não tem jeito.', 'Desci a serra só pra isso.', 'Firmeza, parça?', 'Olha que dia, brother.', 'Marca lá no Canal 4, umas seis.'],
    corrida: ['Só mais um canal!', 'Bora, bora, ritmo!', 'Do 1 ao 6, sem parar!', 'Cinco e meia por quilômetro, tá bom demais.', 'Faltam dois canais!', 'Hoje o vento tá contra, mano.'],
    areia: ['Essa água tá uma delícia!', 'Quem quer raspadinha?', 'Cuidado que a areia tá pelando!', 'Alguém trouxe protetor?', 'Bora cair na água?', 'A maré tá enchendo, puxa a canga.', 'Vê se não entra areia no pastel.', 'Fica de olho nas coisas aí.', 'Mais uma e a gente vai embora.', 'Mó paz isso aqui.'],
    rua: ['Esse farol não abre nunca.', 'Você viu o preço do estacionamento?', 'É ali, passando o canal.', 'Tô atrasado, mano!', 'Hoje tem jogo, a Vila vai ferver.', 'Deixa que eu pego o pão.'],
    noite: ['Que ventinho bom.', 'A orla de noite é outra coisa.', 'Bora comer um lanche?', 'Ó a lua em cima do mar.'],
    crianca: ['Mãe, olha!', 'Quero sorvete!', 'Me espera!', 'Vamos no balanço?', 'Fiz um castelo!', 'De novo, de novo!'],
    celular: ['Alô? Tô na praia, mano.', 'Tô aqui no Gonzaga, cadê você?', 'Manda a localização.', 'Peraí que o sinal tá ruim.'],
    fuga: ['Corre, mano!', 'É tiro! É tiro!', 'Pro chão! Pro chão!', 'Sai daí, sai daí!', 'Meu Deus do céu!', 'Vaza, vaza!', 'Tá loco, mano!!'],
    esbarrao: ['Ô, olha por onde anda, meu!', 'Tá loco, mano!!', 'Que isso, brother?', 'Presta atenção, parça!', 'Pô, me derrubou!'],
    revida: ['Tá maluco, meu?', 'Agora você vai ver!', 'Folgado! Vem então!', 'Mexeu com o cara errado, truta!'],
    junta: ['Ô, larga ele!', 'Mexeu com um, mexeu com todos!', 'Covardia, não!', 'Chega junto, rapaziada!'],
    segura: ['Segura ele! Segura!', 'Peguei! Chama a polícia!', 'Daqui você não sai, não!', 'Fica quieto aí que a viatura tá vindo!'],
    filma: ['Grava, grava!', 'Vou chamar a polícia!', 'Que é isso, gente!', 'Carai, brother, olha isso!'],
    assalto: ['Calma, calma, leva!', 'Tá bom, mano, só não atira!', 'Leva tudo, por favor!'],
    policia: ['Parado! Polícia!', 'Mão na cabeça!', 'Encosta aí, cidadão!', 'Não corre que é pior!'],
    milho: ['Olha o milho! Milho verde quentinho!', 'Milho na espiga, milho no prato!'],
    sorvete: ['Olha o picolé! Olha o sorvete!', 'Sorvete pra refrescar, freguesia!'],
    mate: ['Olha o mate! Mate gelado, limão!', 'Suco de abacaxi, olha o mate!'],
    ola: ['E aí, suave?', 'Opa, firmeza?', 'Fala, brother! Beleza?', 'Salve! Tudo certo?'],
    tchau: ['Valeu, é nóis.', 'Tamo junto!', 'Pode crê. Falou!', 'Aproveita a praia aí!']
};
const DUETS = [
    ['Carai, brother, num sabe o que rolou.', 'Fala logo, mano!', 'Depois do coco eu conto.'],
    ['Bora tomar um coco?', 'Só se for no quiosque do canal.', 'Fechou!'],
    ['Você viu o jogo ontem?', 'Nem me fala, mano.'],
    ['Tô pensando em mudar pra Ponta da Praia.', 'E largar o Gonzaga? Tá loco!'],
    ['Quanto tempo você corre?', 'Do Canal 2 ao 5, tá ligado?', 'Mó disposição!'],
    ['Ontem deu pra ver navio até umas horas.', 'Da ponta é bonito demais.'],
    ['Pega duas médias na volta.', 'Média é pão, né? Desculpa, sou de São Paulo.', 'Relaxa, já te adoto!'],
    ['Aquele prédio ali é torto ou sou eu?', 'É torto mesmo. É o solo daqui.'],
    ['Amanhã tem pelada na areia, cola lá.', 'Que horas?', 'Quando a maré baixar.'],
    ['Meu, esqueci o protetor.', 'Vai virar camarão, então.']
];
/** Quem mora aqui sabe do serviço: uma dica por missão ainda não feita. */
const TIPS = {
    retreta: ['Tem uma moça atrás de uma partitura antiga, do tempo da banda no canal.', 'Abre o mapa em Missões e procura a Nair.'],
    fita: ['O pessoal da rádio perdeu uma fita de show. Tão pagando pra achar.', 'Fala com a Dani, tá no mapa.'],
    placa: ['Clonaram a placa de um carro aí. Um inocente levou a culpa.', 'A Dani tá juntando as pistas. Vê em Missões.'],
    resgate: ['Ó, perto do Posto 3 sempre tem banhista em apuro.', 'Se você nada bem, tem serviço lá.'],
    expresso: ['Precisam de alguém bom de roda pra levar uma câmera até a balsa.', 'Mas sem bater, hein!'],
    foto: ['O Jô tá montando exposição de surfe e precisa de foto.', 'Paga direitinho, viu?'],
    taxi: ['Tá sem grana? Pega um carro e faz corrida, turista não falta.', 'Só não fura o farol.'],
    pedal: ['Tem uma prova de bike na ciclovia, até o Canal 6.', 'Cada arco paga uma graninha.']
};
const KNOWN = [
    'Aqui ninguém fala o nome da rua. É “perto do Canal 3” e pronto.',
    'Pão francês aqui é média. Pede uma média na padaria, confia.',
    'O jardim da praia tá no livro dos recordes, sabia? Mais de cinco quilômetros.',
    'Os canais são de 1907 pra cá. Obra do Saturnino de Brito.',
    'Quem nasce aqui é santista, torcendo pro Santos ou não.'
];
const pick = (list, not) => {
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && list[i] === not) i = (i + 1) % list.length;
    return list[i];
};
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
        this.last = '';
        this.told = new Set();
        this.duet = Math.floor(Math.random() * DUETS.length);
        this.cop = 0;
        this.synth = window.speechSynthesis;
        const box = document.getElementById('voicesEnabled');
        box.checked = this.voices;
        box.onchange = () => {
            app.settings.voices = box.checked;
            if (!box.checked) this.synth?.cancel?.();
            app.saveSettings();
        };
    }

    get voices() { return this.app.settings.voices !== false; }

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
        this.last = text;
        if (voice) this.speak(p, text, urgent);
        return true;
    }

    speak(p, text, urgent) {
        const s = this.synth;
        if (!s || !this.voices || !this.app.audio.live || (s.speaking && !urgent)) return;
        const voice = s.getVoices().filter((v) => /^pt([-_]BR)?$/i.test(v.lang));
        if (!voice.length) return;
        const u = new SpeechSynthesisUtterance(text), r = ((p.who || 0) * 0.618) % 1;
        u.lang = 'pt-BR';
        u.voice = voice[Math.floor(r * voice.length)];
        u.pitch = p.child ? 1.7 : p.sex === 'f' ? 1.12 + r * 0.25 : 0.72 + r * 0.25;
        u.rate = urgent ? 1.3 : 1.08;
        u.volume = 0.85;
        s.cancel();
        s.speak(u);
    }

    react(kind, p) { return this.say(p, pick(LINES[kind], this.last), { urgent: true }); }

    /** Depois do tiro: até duas pessoas por perto gritam. */
    scare(people) {
        if (this.scared > 0 || !people.length) return;
        this.scared = 2.4;
        this.queue.length = 0;
        const list = people.slice().sort(() => Math.random() - 0.5);
        this.react('fuga', list[0]);
        if (list[1]) this.queue.push({ in: 0.7, p: list[1], text: pick(LINES.fuga, this.last), urgent: true });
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
        this.say({ h: p.mesh?.h ?? { object: p.root }, who: 7, sex: 'm', me: true }, pick(LINES.ola, this.last), { voice: true });
        const said = o.child ? [pick(LINES.crianca, '')] : this.advice(p);
        let at = 1.5;
        for (const text of [...said, o.child ? '' : pick(LINES.tchau, '')].filter(Boolean)) {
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
        const open = this.app.missions.list.filter((m) => !m.done && TIPS[m.id] && !this.told.has(m.id));
        let spot = null, near = 140;
        for (const s of SPOTS) {
            const d = spotDistance(s, player.x, player.z);
            if (d < near && s.fact && !this.told.has(s.id)) { near = d; spot = s; }
        }
        const known = KNOWN.filter((k) => !this.told.has(k));
        if (spot && (this.turn = !this.turn)) {
            this.told.add(spot.id);
            return [`Tá vendo ali? ${spot.name}.`, spot.fact];
        }
        if (open.length && (this.job = !this.job || !known.length)) {
            this.told.add(open[0].id);
            return TIPS[open[0].id];
        }
        if (known.length) {
            this.told.add(known[0]);
            return [known[0]];
        }
        this.told.clear();
        return ['Mó dia bonito, né? Aproveita.'];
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
            const lines = DUETS[this.duet++ % DUETS.length];
            let at = 0;
            lines.forEach((text, i) => {
                this.queue.push({ in: at, p: i % 2 ? mate : o, text });
                at += 1.5 + text.length * 0.055;
            });
            this.next += at;
            return;
        }
        const kind = o.hawk || (o.child ? 'crianca' : o.item === 'celular' ? 'celular' : o.run ? 'corrida' : a.world.sky.night > 0.6 ? 'noite' : LINES[o.place] ? o.place : 'calcada');
        this.say(o, pick(LINES[kind], this.last), { voice: !!o.hawk });
    }

    update(dt) {
        const a = this.app, on = a.rig.phase === 'walk' && !a.race.active && a.mode !== 'map';
        this.scared = Math.max(0, (this.scared || 0) - dt);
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
