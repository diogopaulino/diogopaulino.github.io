/** Missões da orla. O mapa e o radar compartilham os endereços e o progresso. */
import { transact } from './caderno.js';
import * as THREE from 'three';
import { PLACES, S0, ZONES, warpZ, unwarpZ, worldGroundY, shoreline, seaDepth } from './config.js';
import { startX } from './pedal.js';
import { Baia, BAIA } from './baia.js';
import { Mare, MARE } from './mare.js';
import { Placa, PLATE } from './placa.js';
import { Tape, TAPE } from './fita.js';
import { PESCA, Pescaria } from './pescaria.js';
import { FOTO, Foto } from './foto.js';
import { RETRETA, Retreta } from './retreta.js';
import { CHAPTERS, FERRY, FERRY_TIME, JOBS, RENT, isOpen, nextChapter, rankOf } from './campanha.js';
import { Cartao } from './cartao.js';
import { SEA_JOBS } from './nautica.js';
import { Enredo, SCENES } from './enredo.js';

const point = (name, x, cz) => ({ name, x, z: warpZ(x, cz) });
const post = 2240 - S0; // Posto 3, Gonzaga
const START = point('Resgate no Gonzaga', post + 11, 66);
const RELEASE = point('Última balsa', PLACES.aquario.x, -7.75);
const DROPS = [
    point('Museu de Pesca', PLACES.museuPesca.x, -7.75),
    point('Ponte dos Práticos', PLACES.perdigao.x, -7.75),
    point('Terminal de balsas', PLACES.balsa.x, -7.75)
];
const order = (id) => [...CHAPTERS, ...JOBS].indexOf(id);
const TASKS = [
    ...SCENES, RETRETA, TAPE, PLATE, MARE,
    { ...START, id: 'resgate', description: 'Dani avistou dois banhistas pedindo ajuda em frente ao Posto 3. Lance a boia e traga um por vez à areia. R$ 120.' },
    { ...RELEASE, id: 'expresso', description: 'A equipe de Dani vai filmar a travessia. Busque câmera e lentes e pare na balsa em ' + FERRY_TIME + '. Batidas custam tempo. R$ 180.' },
    { ...FOTO, description: 'Jô quer montar uma exposição sobre o surfe. ' + FOTO.description + ' R$ 90.' },
    { ...point('Táxi do Gonzaga', PLACES.bandeiras.x, -4.15), id: 'taxi', description: 'Busque um passageiro e leve-o ao destino. Dirija sem bater nem passar no vermelho para ganhar o bônus.' },
    { ...point('Pedal dos canais', startX, 5.78), id: 'pedal', description: 'Cruze os cinco arcos na ciclovia até o Canal 6. Cada acerto rende R$ 15 na chegada.' },
    BAIA, ...SEA_JOBS, PESCA
].sort((a, b) => order(a.id) - order(b.id));
/** Resgate: fôlego de cada banhista e distância do segundo ao longo da praia. */
const BREATH = 75, SECOND = 46;
const STOP_TIME = 0.75;
const DELIVERY = ['Buscar a câmera', 'Buscar as lentes', 'Entregar na balsa'];

function buoy() {
    const ring = new THREE.TorusGeometry(0.41, 0.098, 10, 48);
    const colors = [];
    const orange = new THREE.Color(0xff4714);
    const white = new THREE.Color(0xfff9d7);
    const pos = ring.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const angle = Math.atan2(pos.getY(i), pos.getX(i));
        const c = Math.cos(4 * angle) > 0.7 ? white : orange;
        colors.push(c.r, c.g, c.b);
    }
    ring.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return new THREE.Mesh(ring, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
}

/** Uma corda de 12 segmentos, reaproveitada nos dois resgates. */
function towline() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(13 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const rope = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffad49 }));
    rope.frustumCulled = false;
    return rope;
}

function stretch(rope, hand, ring) {
    const dx = ring.x - hand.x, dz = ring.z - hand.z;
    const d = Math.hypot(dx, dz);
    // O nó está na borda da boia. Mais folga quanto mais corda saiu.
    const k = 1 - 0.41 / Math.max(0.41, d);
    const sag = Math.min(.24, d * .025);
    const pos = rope.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const t = i / (pos.count - 1);
        pos.setXYZ(i, hand.x + dx * k * t, hand.y + (ring.y - hand.y) * t - 4 * sag * t * (1 - t), hand.z + dz * k * t);
    }
    pos.needsUpdate = true;
}

const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Missions {
    constructor(app) {
        this.app = app;
        this.hud = app.ui.els.hud;
        this.panel = document.getElementById('taskPanel');
        this.step = document.getElementById('taskStep');
        this.text = document.getElementById('taskGoal');
        this.clock = document.getElementById('taskTime');
        this.arrow = document.getElementById('taskArrow');
        this.tape = new Tape(this);
        this.placa = new Placa(this);
        this.mare = new Mare(this);
        this.baia = new Baia(this);
        this.retreta = new Retreta(this);
        this.pesca = new Pescaria(this);
        this.foto = new Foto(app, () => this.finish(90));
        this.enredo = new Enredo(this);
        this.card = new Cartao(this);
        this.rent = 0;
        this.refresh();
    }

    refresh() {
        const { app } = this;
        this.tape.endings = new Set(['pinacoteca', 'farois'].filter(id => app.settings.tape?.[id]));
        const { completed = {} } = app.settings;
        const next = nextChapter(completed);
        this.list = TASKS.map((m) => ({
            ...m, job: JOBS.includes(m.id), next: m.id === next, locked: !JOBS.includes(m.id) && !isOpen(m.id, completed),
            done: m.id === 'pedal' ? !!app.settings.pedalBest : m.id === 'taxi' ? !!app.settings.rides : !!completed[m.id]
        }));
        if (app.brawl) app.brawl.rank = rankOf(completed);
    }

    /** Próximo capítulo no formato de destino: um ponto de chão firme junto ao começo dele. */
    get next() {
        const m = this.list.find((o) => o.next);
        if (!m) return null;
        if (this.door?.mission !== m.id) {
            const z = warpZ(m.x, Math.min(44, Math.max(26, unwarpZ(m.x, m.z))));
            this.door = { x: m.x, z, name: m.name, mission: m.id };
        }
        return this.door;
    }

    /** O jogador está no começo do próximo capítulo? */
    here() {
        const p = this.app.player, t = !this.id && this.next;
        return !!t && dist(p, t) < 9 && !this.app.patrol.active && !p.vehicle;
    }

    /** Seta do painel: para onde fica o objetivo em relação à câmera. */
    point(camera) {
        const t = this.id && !this.panel.hidden && this.target;
        this.arrow.hidden = !t;
        if (!t) return;
        const e = camera.matrixWorld.elements, dx = t.x - camera.position.x, dz = t.z - camera.position.z;
        const turn = Math.atan2(dx * e[0] + dz * e[2], -dx * e[8] - dz * e[10]);
        this.arrow.style.transform = 'rotate(' + turn.toFixed(2) + 'rad)';
    }

    get busy() { return this.card.open || !!this.tape.el.open; }
    get aquatic() { return SEA_JOBS.some((s) => s.id === this.id); }
    get scripted() { return SCENES.some((s) => s.id === this.id); }

    /** Mostra o que fazer; a missão só começa no botão. */
    brief(id) {
        if (this.list.find((m) => m.id === id)?.locked) return;
        this.card.brief(id, () => this.start(id));
    }

    /** Briga ou batida que a própria missão pede: ninguém chama a polícia por ela. */
    get truce() { return this.scripted && ['briga', 'caca'].includes(this.enredo.step?.kind); }

    /** O alvo é alguém no meio de gente: o farol no chão só atrapalharia. */
    get crowded() { return this.scripted && ['briga', 'seguir', 'flagra'].includes(this.enredo.step?.kind); }

    /** De onde tentar de novo. Null fora de uma missão. */
    checkpoint() {
        return this.id && { id: this.id, step: this.scripted ? this.stage : this.id === 'resgate' ? this.saved : 0 };
    }

    failed(from, reason) {
        const mission = this.list.find((m) => m.id === from.id);
        this.stop();
        this.card.fail(mission, reason, () => this.start(from.id, null, from.step));
    }

    /** Pisca o painel da etapa quando é preciso reagir já. */
    alert(on) {
        if (this.warned === on) return;
        this.warned = on;
        this.panel.classList.toggle('is-alert', on);
    }

    display(step, goal, clock) {
        set(this.step, step);
        set(this.text, goal);
        set(this.clock, clock);
    }

    get allowDriving() {
        return !this.id || this.scripted || this.id === 'fita' || this.id === 'placa' || this.id === 'retreta';
    }

    get target() {
        if (this.scripted) return this.enredo.target;
        if (this.aquatic) return this.app.nautica.target;
        if (this.id === 'baia') return this.baia.target;
        if (this.id === 'mare') return this.mare.target;
        if (this.id === 'retreta') return this.retreta.target;
        if (this.id === 'placa') return this.placa.target;
        if (this.id === 'fita') return this.tape.target;
        if (this.id === 'foto') return this.foto.target;
        if (this.id === 'pesca') return this.pesca.target;
        if (this.id === 'expresso') return DROPS[this.stage];
        if (this.id === 'resgate') return this.stage < 2 ? this.swimmer : this.shore;
        return null;
    }

    start(id, save = null, step = 0) {
        const a = this.app;
        if (a.patrol?.locked) return;
        a.robbery?.reset();
        a.street?.reset();
        a.effects?.reset();
        a.actionKit?.reset();
        a.caderno?.hide();
        this.stop();
        if (id === 'pedal') return a.startRace();
        a.city.dropTour();
        if (a.state === 'menu') a.start({ skipIntro: true });
        a.race.stop(a.player);
        a.driver.exit(true);
        if (a.player.riding) a.player.toggleBike();
        a.syncBikeUi();
        a._landedOnce = true;
        a.rig.phase = 'walk';
        a.applyMode('tourist');
        a.input.clear();
        a.aim.clear();
        a.pinned = a.target = null;
        if (id === 'taxi') {
            a.driver.start();
            a.driver.taxi();
            return;
        }
        if (id === 'placa' && !this.placa.start()) return;
        if (id === 'mare') this.mare.start();
        if (SEA_JOBS.some((s) => s.id === id)) a.nautica.start(id);
        if (SCENES.some((s) => s.id === id)) this.enredo.start(id, step);
        if (id === 'retreta') this.retreta.arrive();
        if (id === 'fita') this.tape.start();
        if (id === 'foto') this.foto.start();
        if (id === 'pesca') this.pesca.start();
        if (id === 'expresso') {
            a.world.arrive(RELEASE.x);
            a.driver.enter(a.driver.traffic.startCar(RELEASE.x));
            if (!a.driver.car) return;
        }
        if (id === 'resgate') {
            // Se o segundo perder o fôlego, recomece da areia onde o primeiro foi salvo.
            const x = post + 35;
            const start = step === 1 ? point('', x, shoreline(x) - 9) : START;
            a.goTo(start.x, start.z, 0);
            this.placeSwimmer(step === 1 ? 1 : 0);
            if (!this.ring) {
                this.ring = buoy();
                this.rope = towline();
                this.hand = new THREE.Vector3();
                this.from = new THREE.Vector3();
                a.scene.add(new THREE.Group().add(this.ring, this.rope));
            }
            this.rope.visible = this.ring.visible = false;
        }
        this.id = id;
        if (id === 'expresso') a.driver.clock = 0;
        this.stage = this.wait = this.elapsed = this.penalty = 0;
        this.hud.dataset.mission = id;
        this.panel.hidden = id === 'foto';
        if (id === 'baia') this.baia.start(save);
        if (id === 'retreta') this.retreta.start();
        if (this.scripted) this.enredo.go(step);
        a.ui.setHint('');
        a.ui.els.toast.hidden = true;
        a.actionT = 0;
    }

    stop() {
        if (this.id === 'baia') this.baia.stop();
        if (this.id === 'mare') this.mare.stop();
        if (this.id === 'retreta') this.retreta.stop();
        if (this.scripted) this.enredo.stop();
        if (this.aquatic) this.app.nautica.stop();
        if (this.id === 'placa') this.placa.stop();
        if (!this.id) return;
        if (this.id === 'fita') this.tape.stop();
        if (this.id === 'foto') this.foto.stop();
        if (this.id === 'pesca') this.pesca.stop();
        if (this.id === 'resgate') {
            this.rope.visible = this.ring.visible = false;
            this.app.player.pickup = null;
        }
        this.id = null;
        this.alert(false);
        delete this.hud.dataset.mission;
        this.panel.hidden = true;
        this.app.ui.setAction('');
        this.app.actionT = 0;
    }

    finish(reward) {
        const a = this.app;
        const mission = this.list.find((m) => m.id === this.id);
        const before = rankOf(a.settings.completed);
        this.stop();
        a.settings.completed = { ...a.settings.completed, [mission.id]: true };
        if (!transact(a, mission.name, reward)) a.saveSettings();
        this.refresh();
        if (a.brawl && rankOf(a.settings.completed) > before) a.brawl.heal(200);
        a.audio.chime(true);
        this.card.done(mission, reward, before);
    }

    get action() {
        if (this.scripted) return this.enredo.action;
        if (this.id === 'mare') return this.mare.action;
        if (this.id === 'retreta') return this.retreta.action;
        if (this.id === 'placa') return this.placa.action;
        if (this.id === 'fita') return this.tape.action;
        if (this.id === 'foto') return this.foto.action;
        if (this.id === 'pesca') return this.pesca.action;
        if (this.id === 'resgate' && !this.stage && this.aimed()) return 'Lançar boia';
        return '';
    }

    aimed() {
        const p = this.app.player;
        const d = dist(p, this.swimmer);
        const front = Math.sin(p.look) * (this.swimmer.x - p.x) + Math.cos(p.look) * (this.swimmer.z - p.z);
        return d < 27 && (d < 3 || front > 0.9 * d);
    }

    act() {
        if (this.id === 'baia') return this.baia.radio();
        if (this.id === 'mare') return this.mare.act();
        if (this.id === 'retreta') return this.retreta.act();
        if (this.id === 'placa') return this.placa.act();
        if (this.id === 'fita') return this.tape.act();
        if (this.id === 'foto') return this.foto.act();
        if (this.id === 'pesca') return this.pesca.act();
        if (this.scripted) return this.enredo.act();
        if (this.id !== 'resgate' || this.stage || !this.aimed()) return;
        this.from.copy(this.ring.position);
        // Tempo pelo alcance a 20 m/s, com mínimo para enxergar o arco curto.
        this.flight = Math.max(.36, dist(this.app.player, this.swimmer) / 20);
        this.stage = 1;
        this.wait = 0;
        this.app.actionT = 0;
    }

    update(dt) {
        if (this.id === 'baia') return this.baia.update(dt);
        if (this.id === 'mare') return this.mare.update(dt);
        if (this.id === 'retreta') return this.retreta.update(dt);
        if (this.id === 'placa') return this.placa.update();
        if (!this.id) return this.collect(dt);
        if (this.scripted) return this.enredo.update(dt);
        if (this.aquatic) return this.app.nautica.task(dt);
        if (this.id === 'fita') return this.tape.update();
        if (this.id === 'foto') return this.foto.update(dt);
        if (this.id === 'pesca') return this.pesca.update(dt);
        if (this.id === 'expresso') this.express(dt);
        else this.rescue(dt);
    }

    /** Aluguel do quiosque recuperado, só com o jogo livre. */
    collect(dt) {
        if (!this.app.settings.completed?.acerto || (this.rent += dt) < RENT.every) return;
        this.rent = 0;
        transact(this.app, 'Quiosque do Vô', RENT.value);
        this.app.ui.toast('Quiosque do Vô · + R$ ' + RENT.value, 2200);
    }

    /** Mesma orientação no painel da missão e no do carro. Só a pista da praia
     * no sentido da balsa conta, mesmo com a direção livre fora da avenida. */
    ferryZone(c) {
        if (c.street || !(c.cz >= ZONES.roadS[0] && c.cz <= ZONES.roadS[1])) return 'off';
        if (c.dir !== 1) return 'turn';
        const dx = this.target.x - c.x;
        return dx < -12 ? 'back' : dx > 12 ? 'ahead' : 'stop';
    }

    ferryInstruction(c, zone) {
        if (zone === 'off') return 'Volte à pista da praia';
        if (zone === 'turn') return 'Dê meia-volta';
        if (zone === 'back') return 'Dê ré por ' + Math.round(c.x - this.target.x) + ' m';
        if (zone === 'stop') return this.wait ? 'Aguarde · ' + Math.floor(this.wait / STOP_TIME * 100) + '%' : 'Pare aqui';
        return DELIVERY[this.stage];
    }

    express(dt) {
        const a = this.app;
        const c = a.driver.car;
        if (!c) return this.stop();
        // Tempo de simulação, excluídas pausas e demora de GPU. Uma batida
        // desconta 8 s, com 1 s de tolerância para o mesmo contato.
        if (c.v || this.elapsed) this.elapsed += dt;
        if (c.impact > 1.5 && this.elapsed >= this.penalty) {
            this.elapsed += 8;
            this.penalty = this.elapsed + 1;
            a.ui.toast('Equipamento frágil · −8 s', 1600);
        }
        const left = Math.ceil(FERRY - this.elapsed);
        if (left <= 0) {
            return this.failed(this.checkpoint(), 'A balsa partiu sem o equipamento. Freie antes do círculo e evite batidas: cada uma custa 8 s.');
        }
        let zone = this.ferryZone(c);
        // A velocidade longitudinal sozinha zera durante uma derrapagem lateral.
        this.wait = zone === 'stop' && Math.hypot(c.v, c.side ?? 0) < 0.5 ? this.wait + dt : 0;
        if (this.wait >= STOP_TIME) {
            this.wait = 0;
            if (++this.stage === DROPS.length) return this.finish(180);
            zone = this.ferryZone(c);
            a.audio.chime();
            if (this.stage === 2) a.patrol?.state.report(c, 'Denúncia de Brandão', 2, 'Central');
            a.ui.toast(this.stage === 1 ? 'Dani · Pegou a câmera? O museu guarda um esqueleto de baleia de 23 m!' : 'Dani · O Brandão denunciou um falso roubo. Vá direto à balsa e pare no círculo!', 4200);
        }
        this.alert(left <= 20);
        this.display(`Última balsa · ${this.stage + 1}/3`, this.ferryInstruction(c, zone),
            Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'));
    }

    rescue(dt) {
        const a = this.app;
        const p = a.player;
        const s = this.swimmer;
        const ring = this.ring;
        // Na volta, o banhista acompanha a boia a até 3 m/s, sem saltar
        // de lugar se o jogador disparar ou virar de repente.
        if (this.stage === 2) {
            const d = dist(s, p);
            const k = Math.min(3 * dt, Math.max(0, d - 1.2)) / Math.max(0.01, d);
            s.x += (p.x - s.x) * k;
            s.z += (p.z - s.z) * k;
            if (unwarpZ(s.x, s.z) < shoreline(s.x) - 2) return this.landed();
        } else if ((this.breath -= dt) <= 0) return this.failed(this.checkpoint(), 'O fôlego acabou antes de a boia chegar. Corra direto até o banhista e lance assim que o botão aparecer.');
        const depth = seaDepth(unwarpZ(s.x, s.z), s.x);
        // Os pés encostam no raso. Em água funda o banhista sobe com a onda.
        const surface = a.world.ocean.surfaceAt(s.x, s.z, a.time, depth);
        s.y = Math.max(worldGroundY(s.x, s.z), surface - 1.12);
        s.ry = Math.atan2(p.x - s.x, p.z - s.z);
        s.waving = this.stage !== 2;
        const y = Math.max(s.y + 0.94, surface + 0.13);
        const d = dist(s, p);
        const b = p.human?.bones;
        if (b?.armR && !p.down && !p.climb && !a.actionKit?.armed && !a.brawl?.blow) {
            // Cotovelo dobrado para carregar a boia acima da água. No lançamento
            // estenda o braço, depois recolha a mão para puxar a corda.
            const reach = this.stage === 1 ? Math.sin(Math.PI * Math.min(1, (this.wait + dt) / this.flight)) : 0;
            b.armR.rotation.set(-.48 - 1.1 * reach, 0, -.33);
            b.foreR.rotation.set(-1.42 + 1.12 * reach, 0, 0);
        }
        if (b?.handR) b.handR.getWorldPosition(this.hand);
        else this.hand.set(p.x - .3 * Math.cos(p.yaw), p.y + 1, p.z + .3 * Math.sin(p.yaw));
        this.rope.visible = this.stage !== 0 && !a.rig.inside;
        let goal;
        if (this.stage === 0) {
            // Apoie a borda na mão animada, com a parte de baixo afastada da perna.
            ring.rotation.set(1.28, p.yaw + Math.PI / 2, 0, 'YXZ');
            ring.position.set(0, -.41, 0).applyQuaternion(ring.quaternion).add(this.hand);
            ring.visible = !a.rig.inside;
            goal = d >= 27 ? 'Alcance o banhista' : this.aimed() ? 'Lance a boia' : 'Olhe para o banhista';
        } else {
            // Com gravidade g, a altura acima da reta é g·t·(T−t)/2.
            const u = this.stage === 2 ? 1 : Math.min(1, (this.wait += dt) / this.flight);
            ring.visible = true;
            ring.rotation.x = 1.28 + (Math.PI / 2 - 1.28) * u;
            ring.position.set(s.x, y, s.z);
            if (u < 1) {
                ring.position.lerp(this.from, 1 - u);
                ring.position.y += 4.905 * this.wait * (this.flight - this.wait);
            }
            if (this.rope.visible) stretch(this.rope, this.hand, ring.position);
            if (u === 1) this.stage = 2;
            goal = this.stage === 2 ? 'Puxe até a areia seca' : 'Boia a caminho';
        }
        const left = Math.ceil(this.breath);
        this.display('Resgate · ' + (this.saved + 1) + '/2 · ' + Math.ceil(this.stage === 2 ? dist(s, this.shore) : d) + ' m', goal,
            this.stage === 2 ? 'A reboque' : 'Fôlego ' + left + ' s');
        this.alert(this.stage === 0 && left < 20);
    }

    placeSwimmer(saved) {
        this.saved = saved;
        const x = post + 35 + saved * SECOND;
        this.shore = point('Areia seca', x, shoreline(x) - 9);
        this.swimmer = point(saved ? 'Outro banhista' : 'Banhista', x, shoreline(x) + (saved ? 55 : 48));
        this.swimmer.water = true;
        this.app.player.pickup = this.swimmer;
        this.stage = this.wait = 0;
        this.breath = BREATH;
    }

    /** O primeiro está na areia: o outro banhista continua no mar, mais longe. */
    landed() {
        const a = this.app;
        if (this.saved) return this.finish(120);
        this.placeSwimmer(1);
        a.audio.chime();
        a.ui.toast('Um a salvo! Siga a seta até o segundo banhista.', 3600);
    }
}
