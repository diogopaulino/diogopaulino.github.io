/**
 * Capítulos de ação da história. Cada um é uma lista de passos; se o jogador falha, volta ao
 * começo do passo em que estava. Trama e personagens são fictícios.
 *
 *   ir       chegar perto de alguém e conversar
 *   pegar    alcançar a pé quem foge (fuga.js)
 *   briga    derrubar todos de cada leva. Longe 90 m, a briga está perdida
 *   seguir   andar atrás de alguém sem ser visto: de 10 a 30 m. Ele olha para trás a cada 6 a 9 s,
 *            com 0,9 s de aviso. Mexer-se a menos de 20 m nessa hora, ou chegar a 7 m, enche a
 *            suspeita; cheia, acabou. Mais de 34 m por 6 s, ele some.
 *   flagra   fotografar de 7 a 24 m, com os dois no quadro e à vista
 *   caca     três batidas acima de 1,5 m/s no carro que foge. A mais de 170 m por 5 s, ele escapa
 */
import { spotById } from './catalogo.js';
import { DEBT } from './campanha.js';
import { WALK_EAST, warpZ, worldGroundY } from './config.js';
import { Fuga } from './fuga.js';
import { openSight } from './ocorrencia.js';

const at = (name, x, cz, who) => { const z = warpZ(x, cz); return { name, x, z, y: worldGroundY(x, z), who }; };
const DANI = at('Dani · calçadão do Gonzaga', -1288, 41, 'Dani');
const TONHO = at('Tonho · calçadão do Boqueirão', -706, 41, 'Tonho');
const JO = at('Jô · jardim do Embaré', 92, 31, 'Jô');
const KIOSK = at('Quiosque do Vô', -912, 41, 'Brandão');
const START = at('Saída do Gonzaga', -1335, -4.15);
const MEET = 192;

export const SCENES = [
    { ...DANI, id: 'chegada', name: 'Cem contos no bolso', prize: 80 },
    { ...TONHO, id: 'cobranca', name: 'Cobrança', prize: 150 },
    { ...JO, id: 'cola', name: 'Na cola', prize: 200 },
    { ...START, id: 'perseguicao', name: 'Carro preto', prize: 260 },
    { ...KIOSK, id: 'acerto', name: 'Acerto de contas', prize: 0 }
];

const talk = (place, photo, speaker, text, choice, more) => ({ kind: 'ir', place, photo, speaker, text, choice, ...more });
const PLOT = {
    chegada: [
        talk(DANI, 'fonte9', 'Dani · rádio do Gonzaga',
            'Você é a cara do seu avô! Ele ajudou meio mundo nesta praia. O Brandão comprou a dívida do quiosque e quer R$ 2.500. Com cem contos no bolso não dá, mas trabalho aqui não falta. Deixa eu gravar seu nome pra apresentar na rád… Ei! Meu gravador!',
            'Correr atrás do ladrão'),
        { kind: 'pegar', who: 'Ladrão', name: 'Ladrão do gravador', dir: 1, ahead: 11, goal: 'Alcance o ladrão', lost: 'O ladrão sumiu com o gravador.' },
        { kind: 'briga', waves: [{ n: 2, hp: 62 }], goal: 'Derrube os comparsas', call: 'Os comparsas dele chegaram. Ataque com J ou com o botão do punho.' },
        talk(DANI, 'fonte9', 'Dani · rádio do Gonzaga',
            'Você tá inteiro? Aqueles dois trabalham pro Brandão. Toma, é pouco, mas é seu. Vou falar de você no ar. Quem te ajudar a juntar os R$ 2.500 vai aparecer no mapa.',
            'Receber R$ 80')
    ],
    cobranca: [
        talk(TONHO, 'calcadao', 'Tonho · pastel e caldo de cana',
            'Seu avô me emprestou o primeiro tacho. Agora vem essa turma toda semana levar metade do que eu vendo. Olha eles ali. Se você virar as costas eu entendo, viu?',
            'Ficar e enfrentar', { crew: { n: 3, hp: 82, x: -692, cz: 40 } }),
        { kind: 'briga', place: TONHO, waves: [{ n: 3, hp: 82 }, { n: 2, hp: 100, line: 'Chegou reforço! Um deles vai tentar segurar você.' }], goal: 'Derrube os cobradores' },
        talk(TONHO, 'calcadao', 'Tonho · pastel e caldo de cana',
            'Nunca vi eles correrem assim. O pessoal da praia juntou uma vaquinha pra você. E escuta: o dinheiro das cobranças não fica com o Brandão. Alguém leva pro Embaré toda tarde.',
            'Receber R$ 150')
    ],
    cola: [
        talk(JO, 'basilica', 'Jô · molduraria do Boqueirão',
            'É aquele ali, de costas. Passa todo dia com um envelope. Vai devagar, mantém distância e para quando ele olhar. Quando os dois se encontrarem, tira a foto. Leva minha câmera.',
            'Seguir o homem'),
        { kind: 'seguir', who: 'Capanga', name: 'Homem do envelope', from: 122, to: MEET, dir: 1 },
        { kind: 'flagra', goal: 'Fotografe a entrega', crew: { n: 2, hp: 95, x: MEET + 5, cz: 41 } },
        { kind: 'briga', waves: [{ n: 2, hp: 95 }], goal: 'Proteja a câmera', call: 'Eles viram o flash!' },
        talk(JO, 'basilica', 'Jô · molduraria do Boqueirão',
            'Nítida! Esse de boné é o contador do Brandão, o mesmo que jura que nunca viu ele na vida. Guardo uma cópia e a Dani guarda outra. A gente tem ele na mão.',
            'Entregar a câmera · R$ 200')
    ],
    perseguicao: [
        { kind: 'caca', goal: 'Bata no carro preto' },
        { kind: 'briga', waves: [{ n: 2, hp: 100 }], goal: 'Derrube os dois', call: 'Eles desceram. Saia do carro e pegue a pasta!', car: true },
        { kind: 'ir', spot: 'pasta', goal: 'Pegue a pasta', choice: '', photo: 'bandeiras', speaker: 'Dani · pelo rádio',
            text: 'Achou? Tem nota de trinta quiosques aí! A do seu avô está assinada com data de dois anos depois de ele parar de assinar. É falsa. O Brandão vai atrás de você agora. Ainda assim, no papel a dívida vale até um juiz dizer que não.',
            end: 'Guardar as provas · R$ 260', reach: 3 }
    ],
    acerto: [
        { ...talk(KIOSK, 'concha', 'Brandão', '', ''), crew: { n: 4, hp: 92, x: -904, cz: 39 }, deal: true },
        { kind: 'briga', place: KIOSK, waves: [{ n: 4, hp: 92 }, { n: 2, hp: 130, line: 'Os dois seguranças dele entraram na briga!' }], goal: 'Derrube o bando de Brandão' },
        { kind: 'pegar', who: 'Brandão', name: 'Brandão', dir: 1, ahead: 12, goal: 'Não deixe Brandão fugir', lost: 'Brandão fugiu com a escritura.' },
        { kind: 'ir', spot: 'here', choice: '', photo: 'concha', speaker: 'Brandão', reach: 9,
            text: 'Chega! Para de correr atrás de mim! Toma a escritura, toma a chave. Aquele quiosque só me deu dor de cabeça mesmo. Seu avô também não sabia perder.',
            end: 'Abrir o quiosque do Vô' }
    ]
};
export const stepsOf = (id) => PLOT[id]?.length ?? 0;

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const up = (p) => p.active && !p.fall?.dead && !p.gone;

export class Enredo {
    constructor(m) {
        this.m = m;
        this.app = m.app;
        this.crew = [];
        this.target = null;
        this.action = '';
    }

    get life() { return this.app.world.parts.life; }

    start(id, step = 0) {
        this.plot = PLOT[id];
        this.scene = SCENES.find((s) => s.id === id);
        this.crew = [];
        this.here = null;
        const a = this.app, first = this.plot[step];
        const from = first.place || (id === 'chegada' ? DANI : first.kind === 'seguir' || first.kind === 'flagra' ? at('', first.from ?? MEET - 24, 33) : this.scene);
        // O primeiro capítulo começa de onde o jogador está, se ele já estiver no Gonzaga.
        if (!(id === 'chegada' && !step && dist(a.player, from) < 140)) a.goTo(from.x - (first.kind === 'flagra' ? 0 : 14), from.z, Math.PI / 2);
        this.seed = Math.round(Math.abs(from.x)) % 50;
    }

    go(i) {
        const a = this.app, s = this.step = this.plot[i];
        if (!s) return this.end();
        this.m.stage = i;
        this.m.alert(false);
        this.t = this.hits = this.wave = this.doubt = this.away = this.cool = 0;
        this.action = '';
        this.chase = null;
        this.placed = false;
        this.target = a.player.pickup = null;
        a.actionT = 0;
        if (s.crew && !this.crew.length) this.crew = this.line(s.crew);
        this['enter_' + s.kind](s);
    }

    /** Gente parada, esperando, a partir de (x, cz). */
    line({ n, hp, x, cz }) {
        const out = [];
        for (let i = 0; i < n; i++) {
            const px = x + i * 1.5, z = warpZ(px, cz + (i % 2) * 1.3);
            const [sx, sz] = this.app.player.space.nearest(px, z, 0.45, 6) || [px, z];
            const p = this.life.rally(this.seed + i, sx, sz, -Math.PI / 2 + (i % 2 ? 0.5 : -0.4), hp);
            if (p) out.push(p);
        }
        return out;
    }

    /** Uma leva chega correndo, por trás da câmera ou dos lados. */
    rush({ n, hp }, from = null) {
        const { player } = this.app, out = [];
        for (let i = 0; i < n; i++) {
            const a = from ? i * 2.4 : player.look + Math.PI + (i - (n - 1) / 2) * 0.55;
            const r = from ? 2.4 : 15 + i * 1.5;
            const o = from || player;
            const x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r;
            const [sx, sz] = player.space.nearest(x, z, 0.45, 9) || [x, z];
            const p = this.life.rally(this.seed + 11 * (this.wave + 1) + i, sx, sz, Math.atan2(player.x - sx, player.z - sz), hp);
            if (p) out.push(p);
        }
        return out;
    }

    next() { this.go(this.m.stage + 1); }

    title() { return this.scene.name + ' · ' + (this.m.stage + 1) + '/' + this.plot.length; }

    show(goal, detail) { this.m.display(this.title(), goal, detail); }

    get foot() { const p = this.app.player; return !p.vehicle && !p.riding && !p.air && !p.down; }

    update(dt) {
        const s = this.step;
        if (!s || dt <= 0) return;
        this.t += dt;
        this['tick_' + s.kind](s, dt);
    }

    act() {
        const s = this.step;
        if (!this.action) return;
        if (s.kind === 'flagra') return this.snap();
        if (s.deal) return this.deal();
        const last = this.m.stage === this.plot.length - 1;
        this.say(s, s.text, [[s.end || s.choice, () => { this.m.tape.close(); last ? this.end() : this.next(); }]]);
    }

    say(s, text, options) {
        const { photo, short } = spotById(s.photo);
        this.m.tape.say(s.speaker, text, options, { name: short, photo, story: this.scene.name });
    }

    // ---------- conversar ----------
    enter_ir(s) {
        const p = this.app.player;
        if (s.spot) this.target = { name: s.goal || s.speaker, ...(this.here ?? { x: p.x, z: p.z }) };
        else this.target = p.pickup = { ...s.place };
    }

    tick_ir(s) {
        const p = this.app.player, t = this.target, d = dist(p, t);
        if (!s.spot && !this.placed && d < 70) {
            [t.x, t.z] = p.space.nearest(t.x, t.z, 0.6, 8) || [t.x, t.z];
            t.y = worldGroundY(t.x, t.z);
            this.placed = true;
        }
        t.ry = Math.atan2(p.x - t.x, p.z - t.z);
        t.waving = d > 4 && d < 35;
        // Quem bate antes de conversar pula a conversa.
        if (this.crew.some((o) => o.fall || o.flee?.foe) && this.plot[this.m.stage + 1]?.kind === 'briga') return this.next();
        const close = d < (s.reach || 6);
        const busy = this.app.patrol.active;
        this.action = close && this.foot && !busy ? s.goal || 'Falar com ' + (t.who || s.speaker.split(' ·')[0]) : '';
        this.show(busy ? 'Despiste a patrulha primeiro' : this.action || (close ? 'Desça para falar' : s.goal || 'Encontre ' + (t.who || t.name)), Math.ceil(d) + ' m');
    }

    /** Brandão dá a escolha: pagar ou brigar. */
    deal() {
        const a = this.app, s = this.step, rich = a.driver.cash >= DEBT;
        this.say(s, 'O neto do velho! Olha, eu gosto de você. São R$ 2.500 e o quiosque é seu, sem ressentimento. Ou meus rapazes te explicam o contrato. Você tem R$ ' + a.driver.cash.toLocaleString('pt-BR') + ', não é?',
            [...(a.settings.completed?.acerto ? [] : [[rich ? 'Pagar R$ 2.500 e encerrar' : 'Pagar R$ 2.500 · faltam R$ ' + (DEBT - a.driver.cash).toLocaleString('pt-BR'), () => {
                if (!rich) return a.ui.toast('Faça bicos ou capítulos para juntar o resto', 2600);
                this.m.tape.close();
                this.end('pago');
            }]]), ['Ninguém assinou esse contrato. Brigar!', () => { this.m.tape.close(); this.next(); }]]);
    }

    // ---------- alcançar ----------
    enter_pegar(s) {
        const p = this.app.player;
        this.chase = new Fuga(this.app, { who: s.who, name: s.name }, s.dir, s.ahead);
        this.target = this.chase.actor;
    }

    tick_pegar(s, dt) {
        const end = this.chase.update(dt), p = this.app.player;
        if (end === 'sumiu') return this.m.failed(this.m.checkpoint(), s.lost);
        if (end) {
            this.here = { x: this.target.x, z: this.target.z };
            this.app.audio.chime();
            return this.next();
        }
        this.show(this.foot ? s.goal : 'Desça e ' + s.goal[0].toLowerCase() + s.goal.slice(1), Math.ceil(dist(p, this.target)) + ' m');
    }

    // ---------- brigar ----------
    enter_briga(s) {
        const a = this.app;
        if (!this.crew.some(up)) this.crew = this.rush(s.waves[0], s.car ? this.here : null);
        this.home = { x: a.player.x, z: a.player.z };
        this.total = s.waves.reduce((n, w) => n + w.n, 0);
        this.won = 0;
        this.engage();
        if (s.call) a.ui.toast(s.call, 4200);
    }

    engage() {
        const { brawl } = this.app;
        this.crew.forEach((p, i) => { if (up(p) && !p.fall && p.flee && !p.flee.foe) brawl.enlist(p, i === 2 || this.wave && i === 1 ? 'segura' : 'briga', 0.2 + i * 0.35); });
    }

    /** Quem fica 4 s parado atrás de uma cerca ou de um muro dá a volta e chega por trás da câmera. */
    unstick(o, dt) {
        const f = o.flee, p = this.app.player;
        if (!f || o.fall || dist(f, p) < 1.9 || Math.hypot(f.x - (o.wasX ?? 0), f.z - (o.wasZ ?? 0)) > 0.4) {
            if (f) [o.wasX, o.wasZ] = [f.x, f.z];
            o.stall = 0;
            return;
        }
        if ((o.stall = (o.stall || 0) + dt) < 4) return;
        o.stall = 0;
        const spot = p.space.nearest(p.x - Math.sin(p.look) * 3.4, p.z - Math.cos(p.look) * 3.4, 0.45, 5);
        if (spot) [f.x, f.z] = spot;
    }

    tick_briga(s, dt) {
        const a = this.app, p = a.player;
        const left = this.crew.filter(up);
        if (!left.length) {
            this.won += this.crew.length;
            if (++this.wave < s.waves.length) {
                const w = s.waves[this.wave];
                this.crew = this.rush(w);
                this.engage();
                if (w.line) a.ui.toast(w.line, 3600);
                return;
            }
            this.crew = [];
            a.audio.chime();
            return this.next();
        }
        this.engage();
        for (const o of left) this.unstick(o, dt);
        const near = left.reduce((m, o) => (dist(o.flee, p) < dist(m.flee, p) ? o : m));
        this.target ??= { name: 'Capanga' };
        this.target.x = near.flee.x;
        this.target.z = near.flee.z;
        this.away = dist(p, this.home) > 90 ? this.away + dt : 0;
        if (this.away > 4) return this.m.failed(this.m.checkpoint(), 'Você deixou a briga para trás.');
        this.m.alert(this.away > 0);
        this.show(this.away ? 'Volte para a briga!' : p.vehicle ? 'Desça do carro' : p.riding ? 'Desça para lutar' : s.goal,
            this.away ? Math.ceil(4 - this.away) + ' s' : (this.won + this.crew.length - left.length) + '/' + this.total);
    }

    // ---------- seguir ----------
    enter_seguir(s) {
        this.chase = new Fuga(this.app, { who: s.who, name: s.name }, s.dir, 17);
        this.target = this.chase.actor;
        this.target.speed = 1.5;
        this.look = 7;
    }

    tick_seguir(s, dt) {
        const a = this.app, p = a.player, o = this.target, d = dist(p, o);
        if (o.body?.fall) return this.m.failed(this.m.checkpoint(), 'Ele precisava chegar ao encontro.');
        this.look -= dt;
        // 0,9 s de aviso, 1,8 s olhando para trás.
        const turning = this.look < 0 && this.look > -0.9, staring = this.look <= -0.9;
        if (this.look < -2.7) { this.look = 6 + 3 * Math.random(); }
        o.speed = this.look < 0 ? 0 : 1.5;
        if (staring) {
            const want = Math.atan2(p.x - o.x, p.z - o.z) - o.ry;
            o.ry += Math.atan2(Math.sin(want), Math.cos(want)) * (1 - Math.exp(-8 * dt));
        } else if (o.speed) this.chase.advance(dt);
        const moving = p.speed > 0.6 || !!p.vehicle;
        const risky = d < 7 || a.actionKit.armed && d < 25 || staring && d < 20 && moving;
        this.doubt = Math.max(0, Math.min(1, this.doubt + dt * (risky ? 0.75 : -0.12)));
        this.away = d > 34 ? this.away + dt : 0;
        if (this.doubt >= 1) return this.m.failed(this.m.checkpoint(), 'Ele percebeu você. Pare quando ele olhar para trás.');
        if (this.away > 6) return this.m.failed(this.m.checkpoint(), 'Ele sumiu na multidão.');
        if (o.x * s.dir >= s.to * s.dir) return this.next();
        this.m.alert(staring || turning || risky || this.away > 0);
        if (this.away) return this.show('Não o perca de vista!', Math.ceil(6 - this.away) + ' s');
        const instruction = a.actionKit.armed ? 'Guarde a arma' : staring ? 'Ele está olhando! Parado' : turning ? 'Vai olhar. Pare!' :
            d > 30 ? 'Chegue mais perto' : d < 10 ? 'Perto demais' : 'Siga sem ser visto';
        this.show(instruction, this.doubt > 0.05 ? 'Suspeita ' + Math.round(this.doubt * 100) + '%' : Math.ceil(d) + ' m');
    }

    // ---------- fotografar ----------
    enter_flagra() {
        const o = this.crew[0];
        this.target = o ? { x: o.flee.x, z: o.flee.z, name: 'A entrega' } : at('A entrega', MEET + 5, 41);
    }

    tick_flagra(s) {
        const p = this.app.player, t = this.target, d = dist(p, t);
        if (this.crew.length < s.crew.n || this.crew.some(o => !up(o) || o.fall || o.flee?.foe)) {
            return this.m.failed(this.m.checkpoint(), 'A entrega foi interrompida antes da foto. Fique a pé e fotografe os dois antes de intervir.');
        }
        // Projete o rosto na câmera real: em retrato, o campo de visão horizontal
        // é mais estreito. Em terceira pessoa, a câmera fica atrás do jogador.
        const camera = this.app.camera, eye = camera.position;
        const point = this.photoPoint ??= eye.clone();
        let goal = !this.foot ? 'Fique a pé para fotografar' : d > 24 ? 'Chegue a 24 m da entrega' : d < 7 ? 'Recue um pouco' : '';
        if (!goal) for (const { flee: q } of this.crew) {
            point.set(q.x, worldGroundY(q.x, q.z) + 1.5, q.z).project(camera);
            if (Math.abs(point.x) > .94 || Math.abs(point.y) > .94 || Math.abs(point.z) > 1) goal = 'Enquadre os dois';
            else if (!openSight(eye, q, p.space, dist(eye, q))) goal = 'Procure uma vista livre';
            if (goal) break;
        }
        this.action = goal ? '' : 'Fotografar';
        this.show(goal || 'Agora! Tire a foto', Math.ceil(d) + ' m');
    }

    snap() {
        const { ui, rig, audio } = this.app;
        if (!rig.reducedMotion) {
            const flash = document.createElement('div');
            flash.className = 'photo-flash';
            ui.els.hud.append(flash);
            flash.animate([{ opacity: 0.5 }, { opacity: 0 }], 260).onfinish = () => flash.remove();
        }
        audio.chime(false);
        this.next();
    }

    // ---------- caçar o carro ----------
    enter_caca() {
        const { driver, world } = this.app;
        if (!driver.car) {
            world.arrive(START.x);
            driver.enter(driver.traffic.startCar(START.x));
        }
        driver.clock = 0;
        this.runner = driver.car && world.parts.traffic.runaway(driver.car.x + 42, 1, 13.5);
    }

    tick_caca(s, dt) {
        const a = this.app, c = a.driver.car, { runner } = this;
        if (!runner) return this.m.failed(this.m.checkpoint(), 'O carro preto já tinha passado.');
        const o = runner.body, p = a.player, d = dist(p, o);
        this.target ??= { name: 'Carro preto' };
        this.target.x = o.x;
        this.target.z = o.z;
        this.cool -= dt;
        // Uma batida num poste ou em outro veículo ao lado do alvo não conta.
        if (c?.hitVehicle === o && c.hitSpeed > 1.5 && this.cool <= 0 && this.hits < 3) {
            this.cool = 1.1;
            this.hits++;
            a.ui.toast(this.hits < 3 ? 'Pegou! ' + this.hits + ' de 3' : 'Ele perdeu o controle!', 1500);
        }
        if (this.hits >= 3) runner.pace(0.4);
        if (runner.wrecked || this.hits >= 3 && Math.abs(o.v || 0) < 1.2 && !o.loose) {
            runner.pace(0.02);
            this.here = { x: o.x, z: o.z };
            return this.next();
        }
        // Espera quem ficou para trás no começo e aperta quando é alcançado.
        if (this.hits < 3) runner.pace(d > 110 ? 9.5 : d > 60 ? 12 : 14.5);
        this.away = d > 170 || o.x > WALK_EAST - 120 ? this.away + dt : 0;
        if (this.away > 5) return this.m.failed(this.m.checkpoint(), 'O carro preto escapou. H ou a buzina abre caminho.');
        this.m.alert(this.away > 0);
        this.show(this.away ? 'Alcance o carro preto!' : this.hits === 3 ? 'Aguarde o carro parar' : c ? s.goal : 'Pegue um carro',
            this.away ? Math.ceil(5 - this.away) + ' s' : this.hits ? this.hits + '/3' : Math.ceil(d) + ' m');
    }

    // ---------- fim ----------
    end(how = 'briga') {
        const { id, prize } = this.scene, { settings } = this.app;
        if (this.m.id !== id) return;
        if (id === 'acerto') {
            settings.acerto = { ...settings.acerto, [how]: true };
            return this.m.finish(how === 'pago' ? -DEBT : 0);
        }
        this.m.finish(prize);
    }

    stop() {
        this.m.tape.close();
        this.m.alert(false);
        this.runner?.release();
        this.life?.disband?.();
        this.crew = [];
        this.step = this.chase = this.runner = this.target = this.app.player.pickup = null;
        this.action = '';
    }
}
