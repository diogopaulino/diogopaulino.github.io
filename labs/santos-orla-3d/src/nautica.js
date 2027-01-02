/**
 * Esportes no mar: onde se pega cada embarcação, os avisos de quem está aprendendo, o placar e três bicos.
 *
 * Lugares  pranchas no José Menino, a leste do Emissário, onde a onda quebra (Quebra-Mar). Stand up
 *          e caiaque na areia do Canal 6, no começo da Ponta da Praia, de mar abrigado.
 * Sair     no raso, ou parado em qualquer lugar, o botão leva de volta ao cavalete.
 * Onda     livre, cada onda acima de nota 3 rende R$ 4 por ponto. A melhor fica salva.
 *
 * Bateria      4 min; somam as duas melhores ondas. Prêmio: 6 pontos R$ 60, 9 R$ 100, 12 R$ 160.
 * Mar limpo    8 lixos boiando em 3 min, R$ 12 cada; todos, + R$ 34.
 * Volta        7 portões de boias em 3 min: R$ 70; até 2 min 10 s, R$ 130. Portão só conta por dentro.
 */
import * as THREE from 'three';
import { P, signTexture } from './props.js';
import { transact } from './caderno.js';
import { mask } from './icones.js';
import { Espuma } from './espuma.js';
import { craftGeometry, craftMaterial } from './prancha.js';
import { groundY, shoreline, unwarpZ, warpZ } from './config.js';

const at = (x, off) => ({ x, z: warpZ(x, shoreline(x) + off) });
/** Cavaletes na areia seca. */
export const RACKS = [
    { kind: 'surf', ...at(-2860, -19), label: 'Pegar a prancha de surfe' },
    { kind: 'standup', ...at(1778, -15), label: 'Pegar o stand up' },
    { kind: 'caiaque', ...at(1792, -15), label: 'Pegar o caiaque' }
];
const rackOf = (kind) => RACKS.find((r) => r.kind === kind);

export const HEAT = { time: 240, tiers: [[12, 160], [9, 100], [6, 60]] };
export const SWEEP = { time: 180, each: 12, full: 34, reach: 2.3 };
export const LAP = { time: 180, fast: 130, prize: 70, best: 130, half: 4.6 };
const TRASH = [[1792, 74], [1812, 96], [1788, 118], [1758, 104], [1730, 124], [1706, 98], [1728, 74], [1756, 66]].map(([x, off]) => at(x, off));
const GATES = [[1792, 78], [1830, 108], [1800, 146], [1742, 152], [1690, 128], [1712, 88], [1770, 68]].map(([x, off]) => at(x, off));
GATES.forEach((g, i) => {
    const a = GATES[i - 1] ?? at(1792, 44), b = GATES[i + 1] ?? at(1792, 60);
    g.yaw = Math.atan2(b.x - a.x, b.z - a.z);
});

const spot = (id, kind, name, description) => ({ ...rackOf(kind), id, name, description });
export const SEA_JOBS = [
    spot('bateria', 'surf', 'Bateria no Quebra-Mar', 'Quatro minutos de mar e as duas melhores ondas somadas. Até R$ 160.'),
    spot('marlimpo', 'standup', 'Mar limpo', 'Recolha oito lixos que boiam na Ponta da Praia antes que a maré leve. Até R$ 130.'),
    spot('remada', 'caiaque', 'Volta da Ponta', 'Sete portões de boias contra o relógio, de caiaque. Até R$ 130.')
];
const KIND = { bateria: 'surf', marlimpo: 'standup', remada: 'caiaque' };
const CUES = {
    fura: ['Furar onda', 'dive'], pe: ['Ficar em pé', 'stand'], voo: ['Aéreo', 'air'], ar: ['Aéreo', 'air'], turn: ['Virar', 'turn']
};
const coarse = () => matchMedia('(pointer: coarse)').matches;
const real = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

function rack(kind) {
    const wood = 0x9a6b3f, out = [];
    const wide = kind === 'surf' ? 4.4 : 5.2;
    for (const s of [-1, 1]) out.push(P.box(0.09, 1.25, 0.09, (s * wide) / 2, 0.62, 0, wood), P.box(0.09, 0.09, 1, (s * wide) / 2, 0.05, 0, wood));
    out.push(P.box(wide, 0.08, 0.08, 0, 1.15, 0, wood), P.box(wide, 0.08, 0.08, 0, 0.35, 0.12, wood));
    for (const s of [-1, 1]) out.push(P.cyl(0.035, 0.035, 2.9, (s * wide) / 2, 1.45, -0.35, 0xdfe5e6, 8));
    return P.merge(out);
}

function trash() {
    return [
        P.merge([P.cyl(0.07, 0.07, 0.3, 0, 0.03, 0, 0x59b56c, 10, 0, 1.45), P.cyl(0.025, 0.05, 0.1, 0.2, 0.05, 0, 0x59b56c, 8, 0, 1.45), P.cyl(0.03, 0.03, 0.03, 0.26, 0.055, 0, 0xd8322a, 8, 0, 1.45)]),
        P.merge([P.sphere(0.2, 0, 0.03, 0, 0xf1f1ec, 1.2, 0.55, 1), P.sphere(0.12, 0.17, 0.08, 0.06, 0xe4e4de, 1, 0.9, 1)]),
        P.merge([P.box(0.42, 0.16, 0.3, 0, 0.05, 0, 0xf7f7f3), P.box(0.1, 0.12, 0.1, 0.12, 0.17, 0.05, 0xf7f7f3)])
    ];
}

export class Nautica {
    constructor(app) {
        this.app = app;
        const { player, world } = app;
        this.sea = player.sea;
        this.sea.water = {
            time: () => app.time,
            faceAt: (x, z, t) => (world.ocean.faceAt ? world.ocean.faceAt(x, z, t) : world.ocean.surfaceAt(x, z, t, 9))
        };
        this.sea.onEvent = (type, data) => this[type]?.(data);
        this.foam = new Espuma(app.scene, this.sea.water);
        this.cue = this.hinted = '';
        this.icons = {};
        this.t = 0;
        this.wait = 0;
        this.build();
    }

    build() {
        const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
        this.root = new THREE.Group();
        this.root.name = 'esportes no mar';
        const names = { surf: ['ESCOLA DE SURFE', 'QUEBRA-MAR'], standup: ['STAND UP', 'PONTA DA PRAIA'], caiaque: ['CAIAQUE', 'PONTA DA PRAIA'] };
        for (const r of RACKS) {
            const g = new THREE.Group();
            g.position.set(r.x, groundY(r.x, unwarpZ(r.x, r.z)), r.z);
            g.add(new THREE.Mesh(rack(r.kind), wood));
            const n = r.kind === 'surf' ? 6 : 3;
            for (let i = 0; i < n; i++) {
                const m = new THREE.Mesh(craftGeometry(r.kind), craftMaterial());
                if (r.kind === 'surf') {
                    m.position.set(-1.8 + i * 0.72, 1, 0.16);
                    m.rotation.set(-Math.PI / 2 - 0.16, 0, 0);
                } else {
                    m.position.set(0, 0.14 + i * 0.44, 1.1 + (i === 2 ? -0.12 : 0) - 0.5 * (i > 0));
                    m.rotation.set(0, Math.PI / 2, i ? 0.02 : 0);
                }
                g.add(m);
            }
            const w = r.kind === 'surf' ? 4.4 : 5.2;
            const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.72), new THREE.MeshStandardMaterial({
                map: signTexture(names[r.kind], { w: 768, h: 128, bg: r.kind === 'surf' ? '#0f5f8f' : '#0d7a6c', font: '800 50px Arial' }), roughness: 0.8, side: THREE.DoubleSide
            }));
            sign.position.set(0, 2.5, -0.32);
            sign.rotation.y = Math.PI;
            g.add(sign);
            g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
            this.root.add(g);
        }
        this.app.scene.add(this.root);
    }

    get on() { return this.sea.on; }
    get job() { return KIND[this.app.missions.id] ? this.app.missions.id : null; }

    /** Cavalete ao alcance de quem está a pé. */
    near() {
        const p = this.app.player;
        if (p.riding || p.vehicle || p.air || p.seat || p.down || this.app.patrol.active) return null;
        return RACKS.find((r) => Math.hypot(r.x - p.x, r.z - p.z) < 4.2) ?? null;
    }

    get action() {
        if (this.on) {
            const { sea } = this, p = this.app.player;
            return sea.mode === 'rema' && !this.job && (p.speed < 0.9 && sea.idle > 1 || sea.depth < 0.85) ? 'Voltar para a areia' : '';
        }
        return this.app.missions.id ? '' : this.near()?.label || '';
    }

    act() {
        if (this.on) {
            if (this.action) this.ashore();
            else if (!this.job) this.app.ui.setHint('Pare de remar para voltar à areia', 2200);
            return true;
        }
        const r = !this.app.missions.id && this.near();
        if (!r) return false;
        this.embark(r.kind);
        return true;
    }

    /** Entra na água já na embarcação, de roupa de banho. */
    embark(kind, x = rackOf(kind).x) {
        const a = this.app, p = a.player;
        a.actionKit?.reset?.();
        a.input.clear();
        p.workout?.abort();
        this.dress();
        this.sea.mount(kind, x);
        a.rig.pitch = 0.2;
        a.rig.zoom = kind === 'surf' ? 1.25 : 1.35;
        a.rig.snap(p);
        a.syncBikeUi();
        a.ui.setAction('');
        a.audio.water?.('enter');
        this.hinted = '';
        this.wait = 0.2;
        const keys = {
            surf: ['Empurre para remar até onde a onda quebra. O botão grande fura a espuma e fica em pé', 'W rema · A e D viram · Espaço fura a onda e fica em pé · C faz manobra'],
            standup: ['Empurre para remar. Mantenha o bico virado para a onda', 'W rema · S freia · A e D viram · Shift rema forte'],
            caiaque: ['Empurre para remar, puxe para frear', 'W rema · S freia · A e D viram · Shift rema forte']
        }[kind];
        if (!a.missions.id) a.ui.setHint(keys[coarse() ? 0 : 1], 5200);
    }

    dress() {
        const a = this.app, p = a.player;
        if (p.bather) return;
        if (a.bather?.avatar) p.wear(a.bather.avatar, true);
        else a.loadSwimwear?.();
    }

    /** Larga a embarcação e põe o jogador junto do cavalete. */
    ashore() {
        const a = this.app, p = a.player;
        const r = rackOf(this.sea.kind);
        this.sea.quit();
        this.foam.hide();
        this.labels('');
        const z = r.z + 3.4;
        a.world.arrive(r.x, z);
        p.reset(r.x + 1.5, z, Math.PI);
        a.rig.zoom = 1;
        a.rig.snap(p);
        a.syncBikeUi();
        a.ui.setAction('');
        a.actionT = 0.4;
    }

    // ---------- avisos da prancha ----------
    rise({ clean }) {
        this.app.audio.board('catch');
        this.app.ui.setHint('');
        this.hinted = '';
        this.show(clean ? 'No tempo certo' : 'Em pé', coarse() ? 'Solte para seguir a linha · Manobra bate na crista' : 'A e D viram · C bate na crista · Espaço no alto voa', 2.6);
    }

    move({ name, points, score }) {
        this.app.audio.water?.('hit');
        this.show(name, `+ ${real(points)} · nota ${real(score)}`, 1.9);
    }

    pocket({ time }) { this.show('No bolso da onda', `${real(time)} s`, 0.5); }
    splash(data) { this.foam.splash(data); }
    duck(data) { this.app.audio.water?.('enter'); this.foam.splash({ ...data, y: this.app.player.alt + 0.1, n: 16, up: 1.6 }); }
    land(data) { this.app.audio.water?.('hit'); this.foam.splash({ ...data, n: 24, up: 2.2 }); }
    stroke() {
        const p = this.app.player, s = Math.random() < 0.5 ? 1 : -1;
        this.app.audio.water?.('stroke');
        this.foam.splash({ x: p.x + Math.cos(p.yaw) * 0.5 * s, y: p.alt + 0.05, z: p.z - Math.sin(p.yaw) * 0.5 * s, n: 4, up: 0.9 });
    }

    wave({ score, moves, size }) {
        const a = this.app;
        const best = score > (a.settings.surfBest || 0);
        if (best) a.settings.surfBest = score;
        const pay = !this.job && score >= 3 ? Math.round(score * 4) : 0;
        this.show(`Nota ${real(score)}${best && score >= 3 ? ' · sua melhor onda' : ''}`, [moves.slice(-3).join(' + ') || `Onda de ${real(size)} m`, pay ? `+ R$ ${pay}` : ''].filter(Boolean).join(' · '), 3.4, 'done');
        if (pay) transact(a, 'Onda no Quebra-Mar', pay);
        else if (best) a.saveSettings();
        if (score >= 5) a.audio.chime(false);
        if (this.job === 'bateria') this.scoreWave(score);
    }

    wipe({ reason, wave }) {
        this.app.audio.water?.('wipe');
        this.app.audio.bump(4);
        if (wave && this.job === 'bateria') this.scoreWave(wave.score);
        this.show('Caldo', wave && wave.score >= 0.5 ? `${reason} · nota ${real(wave.score)}` : reason, 2.4, 'bail');
    }

    show(title, detail, seconds, state = 'run') {
        const el = (this.board ??= document.getElementById('combo'));
        el.children[0].textContent = title;
        el.children[1].textContent = detail;
        el.dataset.state = state;
        el.hidden = false;
        this.t = seconds;
    }

    // ---------- botões ----------
    labels(cue) {
        if (this.cue === cue) return;
        this.cue = cue;
        const jump = document.getElementById('jumpButton'), trick = document.getElementById('trickButton');
        const [text, icon] = CUES[cue] ?? ['Pular', 'jump'];
        jump.textContent = text;
        jump.setAttribute('aria-label', text);
        jump.classList.toggle('is-hot', cue === 'pe' || cue === 'fura');
        if (jump.classList.contains('pad-icon')) jump.style.setProperty('--pad-icon', mask(icon));
        if (trick.classList.contains('pad-icon')) trick.style.setProperty('--pad-icon', mask(cue ? 'carve' : 'trick'));
        const run = document.getElementById('runButton');
        if (run.classList.contains('pad-icon')) run.style.setProperty('--pad-icon', mask(cue ? 'paddle' : 'run'));
        run.hidden = !!cue && this.sea.surfing;
        trick.hidden = cue ? !this.sea.surfing : !this.app.player.skate.on;
        jump.hidden = cue ? this.sea.kind !== 'surf' : this.app.player.riding && !this.app.player.skate.on;
    }

    /** O que fazer agora, em uma frase. */
    get advice() {
        const { sea } = this, p = this.app.player;
        if (sea.mode === 'vaca') return 'Segure o ar: a prancha volta sozinha';
        if (sea.surfing) return sea.cue === 'voo' ? 'Manobra para bater na crista ou Aéreo para voar' : 'Siga a parede, longe da espuma';
        if (sea.cue === 'pe') return 'Agora: fique em pé!';
        if (sea.cue === 'rema') return 'Onda chegando: reme para a praia';
        if (sea.cue === 'fura') return 'Espuma chegando: fure a onda';
        if (sea.depth < 2.5) return 'Reme para fora, até onde a onda começa a quebrar';
        return Math.cos(p.yaw) > 0 ? 'Vire para a praia e espere a próxima onda' : 'Espere a onda e reme quando ela chegar';
    }

    update(dt) {
        const { sea, app } = this;
        if (this.t > 0 && (this.t -= dt) <= 0 && this.board) this.board.hidden = true;
        if (!sea.on) {
            if (this.was) {
                this.was = false;
                this.foam.hide();
                this.labels('');
                app.syncBikeUi();
                if (this.board) this.board.hidden = true;
            }
            return;
        }
        this.was = true;
        if (!app.player.bather) this.dress();
        this.foam.update(dt, app.player);
        const cue = sea.surfing ? (sea.cue === 'linha' ? 'voo' : sea.cue || 'voo') : CUES[sea.cue] ? sea.cue : 'turn';
        this.labels(cue + '');
        const trick = document.getElementById('trickButton');
        if (trick.hidden === sea.surfing) trick.hidden = !sea.surfing;
        if (app.missions.id || sea.kind !== 'surf') return;
        // fora da bateria, a dica aparece quando a situação muda
        const tip = this.advice;
        if ((this.wait -= dt) > -5 || tip === this.hinted || sea.surfing) return;
        this.hinted = tip;
        app.ui.setHint(tip, 2600);
    }

    // ---------- bicos ----------
    get target() {
        if (this.job === 'bateria') return null;
        const o = (this.job === 'marlimpo' ? this.nearest() : GATES[this.count]) ?? null;
        return o && { x: o.x, z: o.z, name: this.job === 'remada' ? `Portão ${this.count + 1}` : 'Lixo no mar', water: true };
    }

    start(id) {
        const a = this.app;
        const kind = KIND[id], r = rackOf(kind);
        a.goTo(r.x, r.z + 3, 0);
        this.embark(kind);
        if (id === 'bateria') this.sea.place(r.x, shoreline(r.x) + 86);
        this.left = { bateria: HEAT, marlimpo: SWEEP, remada: LAP }[id].time;
        this.count = 0;
        this.first = this.second = 0;
        this.along = null;
        if (id === 'marlimpo') this.litter();
        if (id === 'remada') this.buoys();
    }

    stop() {
        if (this.props) {
            this.app.scene.remove(this.props);
            this.props = null;
        }
    }

    litter() {
        const mat = craftMaterial(), shapes = (this.shapes ??= trash());
        this.props = new THREE.Group();
        this.items = TRASH.map((o, i) => {
            const mesh = new THREE.Mesh(shapes[i % shapes.length], mat);
            mesh.scale.setScalar(1.35);
            this.props.add(mesh);
            return { ...o, mesh, phase: i * 1.7, taken: false };
        });
        this.app.scene.add(this.props);
    }

    buoys() {
        // Ao repetir o percurso, recoloque as mesmas instâncias e seus buffers.
        if (!this.gates) {
            const geo = P.merge([P.cyl(0.24, 0.42, 1, 0, 0.35, 0, 0xffffff, 16), P.cyl(0.4, 0.43, 0.14, 0, -0.02, 0, 0xdddddd, 16), P.sphere(0.14, 0, 0.92, 0, 0xffffff)]);
            this.gates = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), GATES.length * 2);
            this.gates.frustumCulled = false;
        }
        this.colored = -1;
        this.props = this.gates;
        this.app.scene.add(this.props);
    }

    nearest() {
        const p = this.app.player;
        let best = null, d = Infinity;
        for (const o of this.items) {
            const q = Math.hypot(o.x - p.x, o.z - p.z);
            if (!o.taken && q < d) { d = q; best = o; }
        }
        return best;
    }

    /** O placar só muda ao fechar uma onda. Guarde as duas maiores inclusive em empate. */
    scoreWave(score) {
        if (score > this.first) {
            this.second = this.first;
            this.first = score;
        } else if (score > this.second) this.second = score;
    }

    get total() { return Math.round((this.first + this.second) * 10) / 10; }

    task(dt) {
        const m = this.app.missions;
        this.left -= dt;
        if (!this.on) return m.failed({ id: this.job, step: 0 }, 'Você saiu da água antes do fim.');
        this[m.id](m, dt);
    }

    bateria(m) {
        const wave = this.sea.surfing ? ` · onda ${real(this.sea.score)}` : '';
        m.display(`Soma ${real(this.total)} de ${real(HEAT.tiers.at(-1)[0])}${wave}`, this.advice, clock(this.left));
        m.alert(this.left < 30);
        // a onda surfada antes do apito ainda vale
        if (this.left > 0 || this.sea.surfing) return;
        const prize = HEAT.tiers.find(([min]) => this.total >= min)?.[1];
        if (prize) return this.win(m, prize);
        m.failed({ id: 'bateria', step: 0 }, `Suas duas melhores ondas somaram ${real(this.total)}. A bateria pede 6,0. Curva e batida valem mais do que andar reto.`);
    }

    marlimpo(m) {
        const p = this.app.player, t = this.app.time;
        for (const o of this.items) {
            if (o.taken) continue;
            o.mesh.position.set(o.x, this.sea.water.faceAt(o.x, o.z, t), o.z);
            o.mesh.rotation.set(0.14 * Math.sin(t * 1.4 + o.phase), o.phase + t * 0.15, 0.14 * Math.cos(t * 1.1 + o.phase));
            if (Math.hypot(o.x - p.x, o.z - p.z) > SWEEP.reach) continue;
            o.taken = true;
            o.mesh.visible = false;
            this.count++;
            this.app.audio.coin();
            this.show(`${this.count} de ${TRASH.length}`, `+ R$ ${SWEEP.each}`, 1.4);
        }
        if (this.count === TRASH.length) return this.win(m, this.count * SWEEP.each + SWEEP.full);
        m.display(`Recolhidos ${this.count} de ${TRASH.length}`, 'Reme até o lixo que a seta mostra', clock(this.left));
        m.alert(this.left < 25);
        if (this.left > 0) return;
        if (this.count >= 4) return this.win(m, this.count * SWEEP.each);
        m.failed({ id: 'marlimpo', step: 0 }, `A maré levou o resto. Foram ${this.count} de ${TRASH.length}; com 4 já há pagamento.`);
    }

    remada(m) {
        const p = this.app.player, t = this.app.time;
        const o = (this.dummy ??= new THREE.Object3D()), c = (this.tint ??= new THREE.Color());
        const recolor = this.colored !== this.count;
        GATES.forEach((g, i) => {
            for (let s = 0; s < 2; s++) {
                const k = s ? LAP.half : -LAP.half;
                const x = g.x + Math.cos(g.yaw) * k, z = g.z - Math.sin(g.yaw) * k;
                o.position.set(x, this.sea.water.faceAt(x, z, t), z);
                o.rotation.set(0.1 * Math.sin(t * 1.3 + i + s), 0, 0.1 * Math.cos(t * 1.1 + i));
                o.updateMatrix();
                this.props.setMatrixAt(i * 2 + s, o.matrix);
                if (recolor) this.props.setColorAt(i * 2 + s, c.set(i < this.count ? 0x6f8a90 : i === this.count ? 0x35e0a1 : 0xff6a2b));
            }
        });
        this.props.instanceMatrix.needsUpdate = true;
        if (recolor) {
            this.props.instanceColor.needsUpdate = true;
            this.colored = this.count;
        }
        const g = GATES[this.count];
        const dx = p.x - g.x, dz = p.z - g.z;
        const along = dx * Math.sin(g.yaw) + dz * Math.cos(g.yaw), side = dx * Math.cos(g.yaw) - dz * Math.sin(g.yaw);
        // Interpole a posição lateral no instante em que cruza a linha. Testar o
        // fim do quadro apenas erra nas diagonais que passam rente à boia.
        const crossing = this.along < 0 && along >= 0;
        if (crossing && Math.abs(this.side + (side - this.side) * (-this.along / (along - this.along))) < LAP.half) {
            this.count++;
            this.along = null;
            this.app.audio.chime(false);
            if (this.count === GATES.length) return this.win(m, LAP.time - this.left <= LAP.fast ? LAP.best : LAP.prize);
            this.show(`Portão ${this.count} de ${GATES.length}`, clock(LAP.time - this.left), 1.4);
            return;
        }
        this.along = along;
        this.side = side;
        m.display(`Portão ${this.count + 1} de ${GATES.length}`, along > 1.5 && Math.hypot(dx, dz) < 20 ? 'Passou por fora: volte e cruze entre as boias' : 'Cruze entre as boias verdes', clock(this.left));
        m.alert(this.left < 25);
        if (this.left <= 0) m.failed({ id: 'remada', step: 0 }, `O tempo acabou no portão ${this.count + 1} de ${GATES.length}. Rema forte nas retas e solta antes de virar.`);
    }

    win(m, prize) {
        m.finish(prize);
        m.alert(false);
    }

    /** Onde salvar quem está no mar: ao lado do cavalete. */
    get shore() {
        const r = rackOf(this.sea.kind);
        return { x: r.x + 1.5, z: r.z + 3.4 };
    }

    /** O cavalete é sólido para quem anda. */
    static blocks(x, z, r) {
        for (const o of RACKS) if (Math.abs(x - o.x) < 2.6 + r && Math.abs(z - o.z - 0.2) < 0.75 + r) return true;
        return false;
    }
}

