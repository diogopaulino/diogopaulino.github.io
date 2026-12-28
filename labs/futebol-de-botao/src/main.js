/** Futebol de Botão: telas, entrada (ponteiro e teclado) e laço de quadro. A partida mora em game.js. */
import { detectMobile, detectSoftwareGL } from '../../shared/gfx/core.js';
import '../../shared/gfx/check-webgl.js';
import { Sound } from './audio.js?v=2';
import { ROUNDS, closeRound, forceOf, levelFor, myGame, newCup, rival, table, validCup } from './cup.js?v=1';
import { DRILLS } from './drills.js?v=1';
import { Game } from './game.js?v=1';
import { formation } from './match.js?v=1';
import { BUTTON, createWorld } from './physics.js?v=1';
import { load, save } from './store.js?v=1';
import { MATERIALS, PATTERNS, SHAPES, SYMBOLS, TEAMS, away, badgeCanvas, clash, cleanTeam, teamById } from './teams.js?v=1';
import { Ui } from './ui.js?v=1';
import { QUALITY, View } from './view.js?v=1';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MODES = [['ia', 'Contra a máquina'], ['dois', 'Dois na mesa'], ['copa', 'Campeonato'], ['treino', 'Desafios']];
const LEVELS = [['facil', 'Fácil'], ['medio', 'Médio'], ['dificil', 'Difícil']];
const LEVEL_NOTE = {
    facil: 'O primo mais novo. Mão pesada, coração bom.',
    medio: 'O tio do churrasco. Erra pouco e comenta muito.',
    dificil: 'O avô campeão de 1962. Boa sorte.'
};
const MINUTES = [[2, '2 min'], [3, '3 min'], [10, '10 min']];
const CAMERAS = [['mesa', 'da mesa'], ['cima', 'por cima'], ['botao', 'atrás do botão']];

const params = new URLSearchParams(location.search);
const settings = load();
if (!validCup(settings.cup)) settings.cup = null;
const persist = () => save(settings);

const sound = new Sound();
const ui = new Ui(sound, settings);
ui.save = persist;

let view, game, state = 'loading', drill = DRILLS.find(d => !settings.drills[d.id]) ?? DRILLS[0];
let draft = null, back = null, menuTime = 0;

/** Cria elemento: h('p', { class: 'x' }, filhos…). Texto sempre entra como texto. */
function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else if (v === true) e.setAttribute(k, '');
        else if (v !== false && v != null) e.setAttribute(k, v);
    }
    e.append(...kids.flat().filter(k => k != null));
    return e;
}

/** Grupo de rádio com setas do teclado, como manda a ARIA. */
function radios(node, list, value, pick) {
    node.setAttribute('role', 'radiogroup');
    const buttons = list.map(([id, label]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === value), tabindex: id === value ? 0 : -1, 'data-value': id }, label));
    const choose = (b, focus) => {
        for (const o of buttons) {
            o.setAttribute('aria-checked', String(o === b));
            o.tabIndex = o === b ? 0 : -1;
        }
        if (focus) b.focus();
        sound.ui();
        pick(list[buttons.indexOf(b)][0]);
    };
    buttons.forEach((b, i) => {
        b.addEventListener('click', () => choose(b));
        b.addEventListener('keydown', e => {
            const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
            if (!d) return;
            e.preventDefault();
            choose(buttons[(i + d + buttons.length) % buttons.length], true);
        });
    });
    node.replaceChildren(...buttons);
    return node;
}

const teamOf = id => teamById(id, settings.custom);
/** Os dois times da mesa; cores parecidas trocam a camisa do visitante. */
const pair = (a, b) => {
    const t = teamOf(a), o = teamOf(b);
    return [t, clash(t, o) ? away(o) : o];
};

// ---------- telas ----------

function show(name) {
    for (const id of ['menuOverlay', 'teamOverlay', 'cardOverlay']) $(id).hidden = id !== name;
}

/** Peças armadas para a saída com os times escolhidos: é a vitrine do menu. */
function dressTable() {
    if (!view?.pieces) return;
    const [a, b] = state === 'team' ? [draft, teamOf(settings.away === 'meu' ? 'madrugada' : settings.away)]
        : settings.mode === 'copa' && settings.cup && rival(settings.cup) ? pair(settings.cup.me, rival(settings.cup)) : pair(settings.home, settings.away);
    view.pieces.setTeams([a, b]);
    const w = createWorld();
    formation(w, 0);
    game.pose.d.forEach((d, i) => Object.assign(d, { x: w.d[i].x, y: w.d[i].y, a: w.d[i].a, z: 0 }));
    Object.assign(game.pose.b, { x: w.b.x, y: w.b.y, z: w.b.z });
    game.pose.k.forEach((k, i) => Object.assign(k, { x: w.k[i].x, y: w.k[i].y, a: w.k[i].a, z: 0 }));
    game.dirty = true;
}

function menu(cut = false) {
    game?.stop();
    ui.leave();
    state = 'menu';
    document.body.dataset.state = 'menu';
    show('menuOverlay');
    radios($('modeOptions'), MODES, settings.mode, m => {
        settings.mode = m;
        persist();
        panel();
        dressTable();
    });
    panel();
    dressTable();
    menuCamera(0);
    if (cut) view.cut();
    sound.mood(0.1);
}

function teamPick(key, label) {
    const ids = TEAMS.map(t => t.id).concat(settings.custom ? ['meu'] : []);
    const art = h('span', {}), name = h('b', { 'aria-live': 'polite' });
    const draw = () => {
        const t = teamOf(settings[key]);
        art.replaceChildren(badgeCanvas(t, 128));
        name.textContent = t.name;
    };
    const turn = d => () => {
        const other = settings[key === 'home' ? 'away' : 'home'];
        let i = Math.max(0, ids.indexOf(settings[key]));
        do i = (i + d + ids.length) % ids.length; while (settings.mode !== 'copa' && ids[i] === other);
        settings[key] = ids[i];
        persist();
        sound.ui();
        draw();
        dressTable();
        const note = $('teamNote');
        if (note && key === 'home') note.textContent = teamOf(settings.home).note;
    };
    draw();
    return h('div', { class: 'team-pick', role: 'group', 'aria-label': label },
        h('button', { class: 'step', type: 'button', 'aria-label': `${label}: anterior`, onclick: turn(-1) }, '‹'), art,
        h('button', { class: 'step', type: 'button', 'aria-label': `${label}: próximo`, onclick: turn(1) }, '›'), name);
}

const editButton = () => h('button', { class: 'ghost-button is-small', type: 'button', onclick: () => editor() }, settings.custom ? 'Mexer no meu time' : 'Montar meu time');
const stars = n => h('span', { class: 'stars', role: 'img', 'aria-label': `${n} de 3 estrelas` }, [1, 2, 3].map(i => h('i', { class: i <= n ? 'is-on' : null })));

function panel() {
    const box = $('modePanel'), { mode } = settings, start = $('startButton').firstElementChild;
    start.textContent = 'Jogar';
    if (mode === 'ia' || mode === 'dois') {
        if (settings.home === settings.away) settings.away = TEAMS.find(t => t.id !== settings.home).id;
        const minutes = radios(h('div', { class: 'tabs is-three', 'aria-label': 'Duração de cada tempo' }), MINUTES, settings.minutes, v => { settings.minutes = v; persist(); });
        const parts = [h('div', { class: 'versus' }, teamPick('home', mode === 'dois' ? 'Primeiro time' : 'Seu time'), h('span', { 'aria-hidden': 'true' }, 'x'), teamPick('away', mode === 'dois' ? 'Segundo time' : 'Adversário'))];
        if (mode === 'ia') {
            const note = h('p', { class: 'note' }, LEVEL_NOTE[settings.level]);
            parts.push(radios(h('div', { class: 'tabs is-three', 'aria-label': 'Nível' }), LEVELS, settings.level, v => {
                settings.level = v;
                note.textContent = LEVEL_NOTE[v];
                persist();
            }), note);
        } else parts.push(h('p', { class: 'note' }, 'Um celular, duas pessoas. Quem defende ajeita o próprio goleiro.'));
        parts.push(minutes, h('div', { class: 'row' }, editButton()));
        box.replaceChildren(...parts);
    } else if (mode === 'copa') cupPanel(box, start);
    else {
        const text = h('p', { class: 'note' }, drill.text), grid = h('div', { class: 'drills', 'aria-label': 'Desafios' });
        radios(grid, DRILLS.map(d => [d.id, d.name]), drill.id, id => {
            drill = DRILLS.find(d => d.id === id);
            text.textContent = drill.text;
        });
        [...grid.children].forEach((b, i) => b.append(stars(settings.drills[DRILLS[i].id] ?? 0)));
        box.replaceChildren(h('p', { class: 'note' }, 'Um chute armado, três tentativas. De primeira vale três estrelas.'), grid, text);
    }
}

function standings(cup) {
    return h('table', { class: 'standings' },
        h('thead', {}, h('tr', {}, ['', 'Time', 'P', 'J', 'V', 'E', 'D', 'SG'].map((t, i) => h('th', { scope: 'col', title: ['Posição', '', 'Pontos', 'Jogos', 'Vitórias', 'Empates', 'Derrotas', 'Saldo'][i] || null }, t)))),
        h('tbody', {}, table(cup).map((r, i) => {
            const t = teamOf(r.id), sg = r.gp - r.gc;
            return h('tr', { class: r.id === cup.me ? 'is-me' : null },
                h('td', {}, i + 1), h('td', {}, badgeCanvas(t, 44), t.short), ...[r.p, r.j, r.v, r.e, r.d, sg > 0 ? `+${sg}` : sg].map(v => h('td', {}, v)));
        })));
}

function cupPanel(box, start) {
    const { cup } = settings;
    if (!cup) {
        start.textContent = 'Começar campeonato';
        box.replaceChildren(teamPick('home', 'Seu time'), h('p', { class: 'note', id: 'teamNote' }, teamOf(settings.home).note),
            h('p', { class: 'note' }, 'Oito times, sete rodadas, todos contra todos. O progresso fica salvo neste aparelho.'), h('div', { class: 'row' }, editButton()));
        return;
    }
    const over = cup.round >= ROUNDS, drop = h('button', { class: 'ghost-button is-small', type: 'button' }, over ? 'Novo campeonato' : 'Recomeçar do zero');
    drop.addEventListener('click', () => {
        if (!over && !drop.dataset.sure) {
            drop.dataset.sure = '1';
            drop.textContent = 'Apagar a tabela mesmo?';
            return;
        }
        settings.cup = null;
        persist();
        panel();
        dressTable();
    });
    const foe = over ? null : teamOf(rival(cup));
    start.textContent = over ? 'Novo campeonato' : `Jogar a ${cup.round + 1}ª rodada`;
    box.replaceChildren(h('p', { class: 'note' }, over ? cupEnd(cup) : `Próximo jogo: ${foe.name.replace(/\.$/, '')}. ${foe.note}`), standings(cup), h('div', { class: 'row' }, over ? null : drop));
}

const cupEnd = cup => {
    const place = table(cup).findIndex(r => r.id === cup.me) + 1;
    return place === 1 ? 'Campeão da rua! Pode pendurar a flâmula.' : `Terminou em ${place}º lugar. A revanche é grátis.`;
};

// ---------- partida ----------

function play() {
    sound.start();
    const { mode } = settings;
    if (mode === 'copa') {
        if (settings.cup?.round >= ROUNDS) settings.cup = null;
        settings.cup ??= newCup(settings.home);
        persist();
        if (!myGame(settings.cup)) return menu();
    }
    const teams = mode === 'copa' ? pair(settings.cup.me, rival(settings.cup)) : pair(settings.home, settings.away);
    const level = mode === 'copa' ? levelFor(forceOf(rival(settings.cup))) : settings.level;
    show(null);
    state = 'play';
    game.start({ kind: mode, level, minutes: settings.minutes, teams, drill });
    inset();
    view.aimCamera(settings.camera === 'cima' ? 'cima' : 'mesa', { x: 0, y: 0, wide: true }, 9);
    if (view.calm) view.cut();
    $('scene').focus({ preventScroll: true });
    return undefined;
}

/** Área livre da tela, medida nos próprios painéis. */
function inset() {
    if (!view) return;
    const w = innerWidth, height = innerHeight, short = height <= 520 && w > height, board = $('board').getBoundingClientRect();
    const top = board.height ? board.bottom + 6 : 70;
    if (short) Object.assign(view.inset, { top: top - 8, right: 58, bottom: 6, left: 62 });
    else if (view.portrait) Object.assign(view.inset, { top: top + 4, right: 6, bottom: 74, left: 6 });
    else Object.assign(view.inset, { top: top + 8, right: 72, bottom: 34, left: 72 });
}

function card({ title, text = '', body = null, actions }) {
    $('cardTitle').textContent = title;
    $('cardText').textContent = text;
    $('cardText').hidden = !text;
    $('cardBody').replaceChildren(...[body].flat().filter(Boolean));
    $('cardBody').hidden = !body;
    $('cardActions').replaceChildren(...actions.map(([label, go], i) => h('button', { class: i ? 'ghost-button' : 'primary-button', type: 'button', onclick: () => { sound.ui(); go(); } }, h('span', {}, label))));
    show('cardOverlay');
    $('cardActions').firstElementChild.focus({ preventScroll: true });
}

function pause(v = true) {
    if (state !== 'play' && state !== 'pause') return;
    if (v && (state === 'pause' || !$('cardOverlay').hidden)) return;
    game.paused = v;
    game.cancelPull();
    grip.clear();
    if (!v) {
        state = 'play';
        show(null);
        $('scene').focus({ preventScroll: true });
        return;
    }
    state = 'pause';
    card({
        title: 'Pausa', text: game.drill ? drill.text : `${teamsText()} · ${$('halfValue').textContent}, faltam ${$('clockValue').textContent}`,
        actions: [['Continuar', () => pause(false)], ['Recomeçar', play], [settings.mode === 'copa' ? 'Sair (rodada não conta)' : 'Sair', () => menu()]]
    });
}

const teamsText = () => { const [a, b] = game.conf.teams, s = game.match.score; return `${a.name} ${s[0]} x ${s[1]} ${b.name}`; };

function scoreCard() {
    const [a, b] = game.conf.teams, m = game.match, side = t => h('div', {}, badgeCanvas(t, 152), h('b', {}, t.name));
    const rows = [['shots', 'Chutes a gol'], ['saves', 'Defesas'], ['posts', 'Bolas na trave'], ['corners', 'Escanteios'], ['fouls', 'Faltas'], ['touches', 'Toques']];
    const names = m.scorers.map(s => `${game.conf.teams[s.team].short} ${s.own ? 'contra' : `camisa ${s.id % 10 + 2}`} (${s.half}ºT)`);
    return [h('div', { class: 'final' }, side(a), h('strong', {}, `${m.score[0]} x ${m.score[1]}`), side(b)),
        names.length ? h('p', { class: 'scorers' }, `Gols: ${names.join(', ')}`) : null,
        h('dl', { class: 'stats' }, rows.map(([k, label]) => h('div', {}, h('dd', {}, m.stats[0][k]), h('dt', {}, label), h('dd', {}, m.stats[1][k]))))];
}

ui.onHalf = g => {
    game.cancelPull();
    card({ title: 'Intervalo', text: 'Água da moringa e palheta limpa.', body: scoreCard(), actions: [['Segundo tempo', () => { show(null); g.kickSecondHalf(); $('scene').focus({ preventScroll: true }); }]] });
};

ui.onFinish = g => {
    const m = g.match;
    if (g.drill) return drillEnd(m);
    const [x, y] = m.score, two = settings.mode === 'dois';
    if (!two) {
        settings.record[x > y ? 'v' : x < y ? 'd' : 'e']++;
    }
    let title = x === y ? 'Empate' : two ? `Deu ${g.conf.teams[x > y ? 0 : 1].name}` : x > y ? 'Vitória!' : 'Derrota';
    let text = two ? 'Quem perdeu guarda os botões.' : x > y ? 'Pode contar para todo mundo.' : x < y ? 'A culpa foi da palheta.' : 'Ninguém ganha, ninguém arruma a mesa.';
    const actions = [];
    let body = scoreCard();
    if (settings.mode === 'copa') {
        const { cup } = settings, r = cup.round;
        closeRound(cup, x, y);
        const over = cup.round >= ROUNDS;
        if (over) {
            text = cupEnd(cup);
            if (table(cup)[0].id === cup.me) {
                title = 'Campeão!';
                settings.titles++;
                sound.roar(true);
            }
        }
        const line = ([a, b, p, q]) => h('li', { class: a === cup.me || b === cup.me ? 'is-me' : null }, h('span', {}, teamOf(a).short), h('b', {}, `${p} x ${q}`), h('span', {}, teamOf(b).short));
        body = [body[0], h('ul', { class: 'round', 'aria-label': `Resultados da ${r + 1}ª rodada` }, cup.games[r].map(line)), standings(cup)];
        if (!over) actions.push(['Próxima rodada', play]);
    } else actions.push(['Revanche', play]);
    persist();
    actions.push(['Menu', () => menu()]);
    state = 'end';
    setTimeout(() => { if (state === 'end') card({ title, text, body, actions }); }, 900);
    return undefined;
};

function drillEnd(m) {
    const n = m.stars, i = DRILLS.indexOf(drill), next = DRILLS[i + 1];
    settings.drills[drill.id] = Math.max(settings.drills[drill.id] ?? 0, n);
    persist();
    state = 'end';
    const go = d => () => { drill = d; play(); };
    const actions = n && next ? [[`Próximo: ${next.name}`, go(next)], ['De novo', play]] : [['De novo', play]];
    actions.push(['Menu', () => menu()]);
    setTimeout(() => {
        if (state === 'end') card({ title: n ? 'Golaço' : 'Quase', text: n === 3 ? 'De primeira. Três estrelas.' : n ? `Entrou na ${4 - n}ª tentativa.` : 'Os três foram. A mesa continua armada.', body: h('div', { class: 'big-stars', role: 'img', 'aria-label': `${n} de 3 estrelas` }, [1, 2, 3].map(k => h('i', { class: k <= n ? 'is-on' : null }))), actions });
    }, 900);
}

// ---------- editor de time ----------

function editor() {
    draft = cleanTeam(settings.custom ?? { ...teamOf(settings.home), name: 'Meu Time' });
    state = 'team';
    document.body.dataset.state = 'team';
    show('teamOverlay');
    let timer = 0;
    const change = (k, v) => {
        draft[k] = v;
        clearTimeout(timer);
        timer = setTimeout(() => { if (state === 'team') dressTable(); }, 90);
    };
    const group = (label, k, list) => h('fieldset', {}, h('legend', {}, label), radios(h('div', { class: 'pills', 'aria-label': label }), list, draft[k], v => {
        change(k, v);
        if (k === 'material') note.textContent = MATERIALS.find(m => m.id === v).note;
    }));
    const note = h('p', { class: 'note' }, MATERIALS.find(m => m.id === draft.material).note);
    const color = (k, label) => h('label', {}, h('input', { type: 'color', value: draft[k], oninput: e => change(k, e.target.value) }), label);
    $('teamForm').replaceChildren(
        h('label', { class: 'name' }, 'Nome', h('input', { type: 'text', maxlength: 24, value: draft.name, autocomplete: 'off', spellcheck: 'false', oninput: e => change('name', e.target.value) })),
        h('fieldset', {}, h('legend', {}, 'Cores'), h('div', { class: 'swatches' }, color('c1', 'Base'), color('c2', 'Contraste'), color('c3', 'Detalhe'))),
        group('Material', 'material', MATERIALS.map(m => [m.id, m.name])), note,
        group('Formato do escudo', 'shape', SHAPES), group('Padrão', 'pattern', PATTERNS), group('Símbolo', 'symbol', SYMBOLS));
    dressTable();
}

$('teamSave').addEventListener('click', () => {
    settings.custom = cleanTeam(draft);
    settings.home = 'meu';
    persist();
    sound.ui('ok');
    menu();
});
$('teamCancel').addEventListener('click', () => menu());

// ---------- câmera das telas ----------

/** Passeio lento pela mesa no menu; no editor, close no botão do meio. */
function menuCamera(dt) {
    menuTime += dt;
    const t = view.calm ? 0 : menuTime, { portrait } = view, wide = innerWidth / innerHeight;
    if (state === 'team') {
        const d = game.pose.d[8], x = d.x / 1000, z = -d.y / 1000, a = 0.7 + Math.sin(t * 0.25) * 0.35, r = 0.2;
        view.set({ pos: [x + Math.sin(a) * r, 0.125, z + Math.cos(a) * r], look: [x, 0.004, z], fov: portrait ? 44 : 34, aperture: 1.1, sx: portrait ? 0 : 0.36, sy: portrait ? 0.56 : 0 });
        return;
    }
    const a = 0.42 + Math.sin(t * 0.05) * 0.3, r = 1.62 + Math.sin(t * 0.037) * 0.12;
    if (portrait) view.set({ pos: [Math.sin(a) * 2.1, 1.08, Math.cos(a) * 2.1], look: [0, 0.02, 0], fov: 50, aperture: 0.7, sy: 0.5 });
    else view.set({ pos: [Math.sin(a) * r, 0.62 + Math.sin(t * 0.043) * 0.06, Math.cos(a) * r], look: [0, 0.10, -0.1], fov: wide > 2 ? 40 : 38, aperture: 0.9, sx: 0.30, sy: 0.05 });
}

// ---------- ponteiro ----------

const grip = {
    points: new Map(), start: null, keeper: false, pinch: 0,
    clear() {
        this.points.clear();
        this.start = null;
        this.keeper = false;
        power.hidden = true;
    }
};
const power = h('div', { class: 'power', 'aria-hidden': 'true', hidden: true }, h('i'));
$('hud').append(power);

function bindPointer(canvas) {
    const reach = () => clamp(Math.min(innerWidth, innerHeight) * 0.42, 110, 230);
    canvas.addEventListener('pointerdown', e => {
        if (state !== 'play' || (e.pointerType === 'mouse' && e.button !== 0)) return;
        if (game.replay) {
            game.endReplay();
            return;
        }
        sound.start();
        try { canvas.setPointerCapture(e.pointerId); } catch { /* evento sintético */ }
        grip.points.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (grip.points.size === 2) {
            const [a, b] = grip.points.values();
            grip.pinch = Math.hypot(a.x - b.x, a.y - b.y);
            grip.zoom = view.region.s;
            grip.start = null;
            game.cancelPull();
            power.hidden = true;
            return;
        }
        grip.start = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
        grip.keeper = game.keeping;
        if (grip.keeper) dragKeeper(e, true);
    });
    canvas.addEventListener('pointermove', e => {
        const p = grip.points.get(e.pointerId);
        if (!p) return;
        p.x = e.clientX;
        p.y = e.clientY;
        if (grip.points.size === 2) {
            const [a, b] = grip.points.values(), l = Math.hypot(a.x - b.x, a.y - b.y);
            if (grip.pinch > 20) view.zoom = clamp(grip.zoom * grip.pinch / l, 0.34, 1);
            return;
        }
        const s = grip.start;
        if (!s || s.id !== e.pointerId) return;
        if (grip.keeper) return void dragKeeper(e, false);
        const dx = e.clientX - s.x, dy = e.clientY - s.y, l = Math.hypot(dx, dy);
        if (l > 9) s.moved = true;
        const force = clamp((l - 14) / reach(), 0, 1);
        if (!game.yours || force <= 0) {
            game.cancelPull();
            power.hidden = true;
            return;
        }
        const d = view.drag(-dx, -dy);
        game.setPull(d.x, d.y, force);
        power.hidden = false;
        power.style.transform = `translate(${clamp(e.clientX, 40, innerWidth - 40)}px, ${Math.max(20, e.clientY - 54)}px)`;
        power.firstElementChild.style.transform = `scaleX(${force})`;
        power.classList.toggle('is-bad', Boolean(game.guess && !game.guess.ok));
    });
    const up = e => {
        if (!grip.points.delete(e.pointerId)) return;
        const s = grip.start;
        if (!s || s.id !== e.pointerId) return;
        grip.start = null;
        power.hidden = true;
        if (e.type === 'pointercancel') return void game.cancelPull();
        if (grip.keeper) return;
        if (game.pull) game.release();
        else if (!s.moved) game.tapAt(e.clientX, e.clientY);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => {
        if (state !== 'play') return;
        e.preventDefault();
        view.zoom = clamp((view.zoom || view.region.s) * Math.exp(e.deltaY * 0.0011), 0.34, 1);
    }, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
}

/** O goleiro anda junto com o dedo sem pular para baixo dele. */
function dragKeeper(e, first) {
    if (!game.keeping) return;
    const p = view.ground(e.clientX, e.clientY), k = game.match.w.k[1 - game.match.turn];
    if (!p) return;
    if (first) grip.off = { x: k.x - p.x, y: k.y - p.y };
    game.moveKeeper(p.x + grip.off.x, p.y + grip.off.y);
}

// ---------- teclado ----------

function bindKeys() {
    addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
        const k = e.key.toLowerCase();
        if (k === 'm') return toggleSound();
        if (k === 'escape' || k === 'p') {
            if (state === 'team') return menu();
            if (state === 'pause') return pause(false);
            if (state === 'play') return pause();
            return undefined;
        }
        if (state !== 'play' || !$('cardOverlay').hidden) return undefined;
        if (game.replay) {
            if (k === ' ' || k === 'enter') { e.preventDefault(); game.endReplay(); }
            return undefined;
        }
        const button = e.target.tagName === 'BUTTON', fine = e.shiftKey ? 0.25 : 1;
        if (game.keeping) {
            const kp = game.match.w.k[1 - game.match.turn], step = 6 * fine;
            const go = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k];
            if (go) {
                e.preventDefault();
                const d = view.drag(...go);
                game.moveKeeper(kp.x + d.x * step, kp.y + d.y * step);
            } else if ((k === ' ' || k === 'enter') && !button) { e.preventDefault(); game.keeperDone(); }
            return undefined;
        }
        if (k === 'arrowleft' || k === 'arrowright') game.keyAim((k === 'arrowleft' ? 1 : -1) * 0.035 * fine, 0);
        else if (k === 'arrowup' || k === 'arrowdown') game.keyAim(0, (k === 'arrowup' ? 1 : -1) * 0.03 * fine);
        else if (k === 'e' || k === 'q') game.cycle(k === 'q' ? -1 : 1);
        else if ((k === ' ' || k === 'enter') && !button) { if (game.pull) game.release(); else game.keyAim(0, 0); }
        else if (k === 'x') game.toggleChip();
        else if (k === 'g') game.announce();
        else if (k === 'c') nextCamera();
        else return undefined;
        e.preventDefault();
        return undefined;
    });
}

function toggleSound() {
    settings.sound = !settings.sound;
    persist();
    applySound();
}

function applySound() {
    sound.set(settings.sound, (settings.volume / 100) ** 1.4 * 1.5);
    const b = $('soundButton');
    b.setAttribute('aria-pressed', String(settings.sound));
    b.setAttribute('aria-label', settings.sound ? 'Desligar o som' : 'Ligar o som');
}

function nextCamera() {
    const i = CAMERAS.findIndex(c => c[0] === settings.camera), [id, name] = CAMERAS[(i + 1) % CAMERAS.length];
    settings.camera = id;
    view.zoom = 0;
    persist();
    ui.say(`Câmera ${name}`, '', 1300);
}

function bindUi() {
    $('startButton').addEventListener('click', play);
    $('cameraButton').addEventListener('click', nextCamera);
    $('soundButton').addEventListener('click', toggleSound);
    $('pauseButton').addEventListener('click', () => pause());
    $('flatButton').addEventListener('click', () => game.toggleChip(false));
    $('chipButton').addEventListener('click', () => game.toggleChip(true));
    $('shootButton').addEventListener('click', () => game.announce());
    $('keeperButton').addEventListener('click', () => game.keeperDone());
    $('bars').addEventListener('click', () => game.endReplay());
    const volume = $('volumeSlider'), quality = $('qualitySelect'), free = $('freeToggle'), haptic = $('hapticToggle');
    volume.value = settings.volume;
    $('volumeValue').textContent = settings.volume;
    volume.addEventListener('input', () => {
        settings.volume = Number(volume.value);
        $('volumeValue').textContent = volume.value;
        persist();
        applySound();
    });
    quality.value = settings.quality;
    quality.addEventListener('change', () => {
        settings.quality = quality.value;
        persist();
        location.reload();
    });
    free.checked = settings.free;
    free.addEventListener('change', () => { settings.free = free.checked; persist(); });
    haptic.checked = settings.haptics;
    haptic.addEventListener('change', () => { settings.haptics = haptic.checked; persist(); });
    haptic.closest('label').hidden = !navigator.vibrate || !matchMedia('(pointer: coarse)').matches;
    addEventListener('pointerdown', () => sound.start(), { once: true });
    document.addEventListener('visibilitychange', () => { sound.pause(document.hidden); if (document.hidden) pause(); });
    // Tab não sai do cartão aberto
    $('cardOverlay').addEventListener('keydown', e => {
        if (e.key !== 'Tab') return;
        const list = [...$('cardOverlay').querySelectorAll('button')], i = list.indexOf(document.activeElement);
        if (i === (e.shiftKey ? 0 : list.length - 1)) {
            e.preventDefault();
            list[e.shiftKey ? list.length - 1 : 0].focus();
        }
    });
    applySound();
}

// ---------- arranque ----------

function pickQuality() {
    const forced = params.get('q');
    if (QUALITY[forced]) return forced;
    if (QUALITY[settings.quality]) return settings.quality;
    return detectSoftwareGL() ? 'low' : detectMobile() ? 'medium' : 'high';
}

function progress(f, text) {
    $('loadingFill').style.transform = `scaleX(${f})`;
    if (text) $('loadingText').textContent = text;
}

function fail(error) {
    console.error(error);
    $('loadingOverlay').hidden = true;
    $('menuOverlay').hidden = true;
    $('hud').hidden = true;
    $('errorOverlay').hidden = false;
    if (view) $('errorText').textContent = 'Algum arquivo da mesa não chegou. Recarregue a página para tentar de novo.';
}

async function boot() {
    if (!$('errorOverlay').hidden) return;
    try {
        await Promise.race([Promise.all(['400 40px "Titan One"', '600 16px Barlow'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]);
        progress(0.06);
        view = new View($('scene'), pickQuality());
        await view.load(f => progress(0.08 + f * 0.72));
        game = new Game({ view, sound, ui, settings });
        progress(0.86, 'Passando cera na mesa…');
        view.pieces.setTeams(pair(settings.home, settings.away));
        bindUi();
        bindPointer($('scene'));
        bindKeys();
        menu(true);
        $('menuOverlay').hidden = true;
        await Promise.race([view.warm(), new Promise(r => setTimeout(r, 15000))]);
        frame(performance.now());
        progress(1);
    } catch (error) {
        fail(error);
        return;
    }
    $('loadingOverlay').hidden = true;
    $('menuOverlay').hidden = false;
    if (window.LabRuntime) {
        LabRuntime.bindThreeLoop(view.renderer, frame);
        LabRuntime.debounceResize(resize);
    } else {
        view.renderer.setAnimationLoop(frame);
        addEventListener('resize', resize);
    }
    if (params.has('foto')) window.botao = { view, game, settings, menu, play, sound, ui, BUTTON };
}

function resize() {
    still = 0;
    view.resize();
    inset();
    if (state === 'menu' || state === 'team') {
        menuCamera(0);
        view.cut();
    } else if (game.replay) view.cut();
}

let last = 0, still = 0;
function frame(now) {
    const raw = last ? now - last : 16, dt = Math.min(raw, 60) / 1000;
    last = now;
    // Na pausa a mesa não muda: a câmera assenta e o último quadro fica na tela.
    still = state === 'pause' ? still + dt : 0;
    if (still > 1) return;
    if (back !== state) {
        back = state;
        view.slow = 0;
    }
    if (raw < 400) view.pace(raw);
    if (state === 'menu' || state === 'team' || state === 'loading') {
        menuCamera(dt);
        view.clearMarks();
        view.flushMarks();
        view.pieces.setPick(null);
        view.place(game.pose, game.dirty);
        game.dirty = false;
    } else game.frame(dt);
    if (!view.frozen) view.moveCamera(dt, state === 'menu' ? 2.4 : 4.5);
    view.render(dt);
}

boot();
