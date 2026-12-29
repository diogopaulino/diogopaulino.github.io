/**
 * Poker Lab — Texas Hold'em contra 1 a 3 rivais de IA + academia.
 *
 * O motor (engine.js) resolve cada ação de uma vez. Aqui, `view` guarda o que
 * a tela já mostrou e avança passo a passo com as animações da mesa (table.js):
 * aposta → recolhe → abre cartas → showdown → pagamento.
 */

import {
    applyAction,
    canContinue,
    createMatch,
    describeHand,
    equityVsRandom,
    evaluateHand,
    formatChips,
    heroToAct,
    legalActions,
    parseCard,
    RANK_LABEL,
    startHand,
    STREET,
    SUIT_COLOR,
    SUIT_SYMBOL
} from './engine.js?v=6';
import { aiThinkDelay, chooseAction } from './ai.js?v=6';
import { HAND_PLAIN, HAND_RANK_CHART, LESSONS, liveTip } from './coach.js?v=6';
import { PLACES, projector } from './layout.js?v=1';
import { isMuted, setMuted, sfxCheck, sfxChip, sfxClick, sfxDeal, sfxFold, sfxWin } from './audio.js?v=3';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const DIFFICULTY_KEY = 'poker:difficulty';
const SEATS_KEY = 'poker:seats';
const DIFFICULTIES = ['easy', 'normal', 'hard'];
// Trava de segurança do laço da IA: uma rua nunca passa disso.
const MAX_AI_STEPS = 80;
/** Sem WebGL a partida segue com cartas em HTML: os métodos da mesa viram nada. */
const NO_TABLE = new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => Promise.resolve()) });

const state = {
    difficulty: read(DIFFICULTY_KEY, DIFFICULTIES, 'easy'),
    seats: Number(read(SEATS_KEY, ['2', '3', '4'], '4')),
    // Incrementa a cada mesa nova: laços de uma mesa velha param.
    session: 0,
    match: null,
    view: null,
    table: NO_TABLE,
    busy: false,
    fast: false,
    sizing: false,
    keyboard: false,
    betAmount: 0,
    suggestion: null,
    hint: '',
    lessonIndex: 0
};

function read(key, allowed, fallback) {
    try {
        const v = localStorage.getItem(key);
        return allowed.includes(v) ? v : fallback;
    } catch {
        return fallback;
    }
}

function save(key, value) {
    try { localStorage.setItem(key, value); } catch { /* modo privado */ }
}

const heroSeat = () => state.match.heroSeat;
const nameOf = (seat) => state.match.players[seat]?.name || 'IA';
const seatEl = (seat) => $(`.seat[data-seat="${seat}"]`);
const handLive = () => !!state.match.hand && state.match.hand.street !== STREET.DONE;
const sleep = (ms) => new Promise((r) => setTimeout(r, state.fast ? 0 : ms));

// --- Partida ----------------------------------------------------------------

function newMatch() {
    state.session += 1;
    state.busy = false;
    const m = state.match = createMatch({ startingStack: 1000, smallBlind: 5, bigBlind: 10, seats: state.seats });
    state.view = freshView(m);
    buildSeats();
    state.table.reset(m.seats - 1);
}

function freshView(m) {
    return {
        stacks: m.stacks.slice(), bets: m.stacks.map(() => 0), acts: m.stacks.map(() => ''),
        folded: m.stacks.map((s) => s <= 0), open: m.stacks.map(() => false),
        pot: 0, collected: 0, board: 0, done: false
    };
}

async function dealNewHand() {
    if (state.busy || handLive()) return;
    if (!canContinue(state.match) || state.match.seats !== state.seats) newMatch();
    const { match, table } = state;
    const session = state.session;
    $('#seatsNote').hidden = true;
    state.busy = true;
    state.fast = false;
    table.speed = 1;
    state.suggestion = null;
    state.hint = '';
    state.betAmount = 0;
    state.sizing = false;

    const view = state.view = freshView(match);
    startHand(match);
    const h = match.hand;
    renderAll();
    setStatus('Distribuindo as cartas');
    await table.clearCards();
    if (session !== state.session) return;
    for (const seat of match.stacks.keys()) {
        table.setPile(`stack:${seat}`, view.stacks[seat]);
        table.setPile(`bet:${seat}`, 0);
    }
    table.setPile('pot', 0);
    table.setDealer(h.button);

    // À esquerda do botão primeiro, como na mesa.
    const order = [...match.stacks.keys()].map((_, i) => (h.button + 1 + i) % match.seats).filter((s) => h.holes[s].length);
    await table.deal(order, h.holes[heroSeat()], sfxDeal);
    if (session !== state.session) return;
    await Promise.all([[h.sbSeat, 'Small blind'], [h.bbSeat, 'Big blind']].map(([seat, label]) => {
        const put = h.lastAction[seat].amount;
        return moveBet(seat, put, `${label} ${formatChips(put)}`);
    }));
    if (session !== state.session) return;
    if (h.street === STREET.DONE) await finishHand();
    else await nextTurns();
}

/** Fichas saem da pilha para a frente do jogador. */
function moveBet(seat, put, act) {
    const { view, table } = state;
    view.stacks[seat] -= put;
    view.bets[seat] += put;
    view.pot += put;
    view.acts[seat] = act;
    sfxChip(Math.min(5, 2 + Math.floor(put / 40)));
    renderSeats();
    return table.transfer(`stack:${seat}`, `bet:${seat}`, put, { left: view.stacks[seat], total: view.bets[seat] });
}

/** Aplica a ação no motor e conta a história dela na mesa. */
async function play(seat, action) {
    const { match, table, view } = state;
    const h = match.hand;
    const session = state.session;
    const before = h.contrib[seat];
    const open = h.currentBet;
    const result = applyAction(match, action);
    if (!result.ok) return false;
    const put = h.contrib[seat] - before;
    const total = formatChips(view.bets[seat] + put);

    if (h.folded[seat]) {
        view.folded[seat] = true;
        view.acts[seat] = 'Desistiu';
        sfxFold();
        renderSeats();
        table.fold(seat);
        await sleep(160);
    } else if (put > 0) {
        const act = h.allIn[seat] ? `Tudo: ${total}` : view.bets[seat] + put <= open ? `Pagou ${total}` : open > 0 ? `Aumentou: ${total}` : `Apostou ${total}`;
        const moving = moveBet(seat, put, act);
        if (view.board < h.board.length || result.handOver) await moving;
    } else {
        view.acts[seat] = 'Passou';
        sfxCheck();
        renderSeats();
        await sleep(180);
    }
    if (session !== state.session) return true;
    if (result.handOver) await finishHand();
    else if (view.board < h.board.length) {
        await collectBets();
        await openBoard(h.board.length);
        clearActs();
        renderAll();
    }
    return true;
}

async function collectBets() {
    const { view, table } = state;
    const total = view.pot;
    const moves = view.bets.map((bet, seat) => {
        if (!bet) return null;
        view.bets[seat] = 0;
        return table.transfer(`bet:${seat}`, 'pot', bet, { total });
    });
    if (moves.some(Boolean)) {
        sfxChip(5);
        await Promise.all(moves);
        view.collected = total;
        renderSeats();
    }
}

async function openBoard(until) {
    const { view, table, match } = state;
    const first = view.board;
    if (until <= first) return;
    view.board = until;
    await table.dealBoard(match.hand.board.slice(first, until), first, sfxDeal);
    renderCards();
    renderHand();
}

function clearActs() {
    const { view } = state;
    view.acts = view.acts.map((act, seat) => (view.folded[seat] || act.startsWith('Tudo') ? act : ''));
}

/** Mão resolvida: abre o que falta, mostra quem ganhou e paga. */
async function finishHand() {
    const { match, table, view } = state;
    const session = state.session;
    const h = match.hand;
    const r = match.lastResult;
    await collectBets();
    if (r.reason === 'showdown') {
        clearActs();
        // Todos all-in: as mãos abrem antes das cartas que faltam, como em torneio.
        for (let seat = 0; seat < match.seats; seat++) {
            if (seat === heroSeat() || h.folded[seat]) continue;
            view.open[seat] = true;
            sfxDeal();
            await table.reveal(seat, h.holes[seat]);
        }
        renderCards();
        for (const until of [3, 4, 5]) {
            if (view.board >= until) continue;
            await sleep(420);
            await openBoard(until);
            if (session !== state.session) return;
        }
        table.highlight(new Set(r.hands[r.winners[0]].cards.concat(r.winners.length > 1 ? r.winners.flatMap((w) => r.hands[w].cards) : [])));
        await sleep(380);
    }
    if (session !== state.session) return;
    view.done = true;
    renderResult();
    const mine = (r.allWinners || r.winners).includes(heroSeat());
    if (mine) sfxWin();
    else sfxChip(6);
    await Promise.all(r.payouts.map((amount, seat) => {
        if (!amount) return null;
        view.stacks[seat] += amount;
        return table.transfer('pot', `stack:${seat}`, amount, { total: view.stacks[seat] });
    }));
    if (session !== state.session) return;
    state.busy = false;
    state.fast = false;
    table.speed = 1;
    renderAll();
    if (!canContinue(match)) {
        const heroWins = match.stacks[heroSeat()] > 0;
        setTimeout(() => { if (session === state.session) showSessionOver(heroWins); }, 1400);
    }
}

/**
 * Vez dos rivais: cada IA pensa (aiThinkDelay) e age, uma por vez, até a vez
 * voltar ao jogador ou a mão acabar. Sem travas: mesa velha para o laço, ação
 * recusada vira a mais passiva legal e há um teto de passos.
 */
async function nextTurns() {
    const { match, session } = state;
    state.busy = true;
    for (let steps = 0; steps < MAX_AI_STEPS; steps++) {
        if (session !== state.session) return;
        const h = match.hand;
        if (h.street === STREET.DONE) return;
        const seat = h.toAct;
        if (seat < 0 || seat === heroSeat()) break;
        renderAll();
        setStatus(h.folded[heroSeat()] ? `Você saiu desta mão. Vez de ${nameOf(seat)}.` : `Vez de ${nameOf(seat)}`);
        await sleep(h.folded[heroSeat()] ? 420 : aiThinkDelay(state.difficulty));
        if (session !== state.session || h.toAct !== seat) return;
        let action = null;
        try { action = chooseAction(match, state.difficulty); } catch { action = null; }
        if (action && await play(seat, action)) continue;
        // Nunca travar a mesa: ação recusada vira a mais passiva possível.
        const legal = legalActions(match);
        const calm = legal.find((a) => a.type === 'check') || legal.find((a) => a.type === 'call') || legal[0];
        if (!calm || !await play(seat, calm)) break;
    }
    if (session !== state.session) return;
    state.busy = false;
    renderAll();
}

async function heroAct(type) {
    if (state.busy || !heroToAct(state.match)) return;
    const legal = legalActions(state.match);
    const call = legal.find((a) => a.type === 'call')?.amount || 0;
    const amount = { allin: state.match.stacks[heroSeat()], call, bet: state.betAmount, raise: state.betAmount }[type] || 0;
    state.busy = true;
    state.suggestion = null;
    state.hint = '';
    state.sizing = false;
    state.betAmount = 0;
    const session = state.session;
    renderActions();
    renderHand();
    const ok = await play(heroSeat(), { type, amount });
    if (session !== state.session || !handLive()) return;
    if (!ok) {
        state.busy = false;
        renderAll();
        return;
    }
    await nextTurns();
}

// --- Tela -------------------------------------------------------------------

function buildSeats() {
    $('#opponents').replaceChildren(...state.match.players.filter((p) => !p.isHero).map((p) => {
        const el = document.createElement('article');
        el.className = 'seat';
        el.dataset.seat = p.id;
        el.setAttribute('aria-label', p.name);
        el.innerHTML = '<h2 class="seat-name"></h2><p class="seat-stack"></p><p class="seat-act"></p><div class="seat-cards"></div>';
        $('.seat-name', el).textContent = p.name;
        return el;
    }));
    renderSeats();
    placeHud();
}

/** Ancora placas, pote e resultado nos pontos da mesa, com a câmera do render. */
function placeHud() {
    const stage = $('#stage').getBoundingClientRect();
    const plate = $('#plate').getBoundingClientRect();
    if (!stage.width || !plate.height || !state.match) return;
    const name = getComputedStyle($('#stage')).getPropertyValue('--room').trim();
    const places = PLACES[name];
    const point = projector(name, plate, stage);
    const pin = (el, at) => {
        const { x, y } = point(at);
        const edge = el.classList.contains('seat') ? el.offsetWidth / 2 + 8 : 0;
        el.style.setProperty('--x', `${Math.max(edge, Math.min(stage.width - edge, x)).toFixed(1)}px`);
        el.style.setProperty('--y', `${y.toFixed(1)}px`);
    };
    const rivals = places.rivals[state.match.seats - 1];
    rivals.forEach((place, i) => {
        seatEl(i + 1).dataset.side = ['left', '', 'right'][Math.sign(place.plate[0]) + 1];
        pin(seatEl(i + 1), place.plate);
    });
    pin(seatEl(0), places.hero.plate);
    pin($('#heroCards'), places.hero.cards);
    pin($('#pot'), places.label);
    pin($('#resultBanner'), [0, places.pot[1]]);
    pin($('#board'), [0, name === 'tall' ? .03 : 0]);
}

function renderAll() {
    renderSeats();
    renderCards();
    renderHand();
    renderActions();
    renderResult();
    renderBadges();
}

function renderSeats() {
    const m = state.match;
    const { view } = state;
    const h = m.hand;
    const winners = view.done ? m.lastResult?.allWinners || m.lastResult?.winners || [] : [];
    for (let seat = 0; seat < m.seats; seat++) {
        const el = seatEl(seat);
        const act = $('.seat-act', el);
        $('.seat-stack', el).textContent = formatChips(view.stacks[seat]);
        if (act) {
            const made = view.done && view.open[seat] ? m.lastResult.hands[seat].name : view.acts[seat];
            act.textContent = made;
            act.hidden = !made;
        }
        const out = view.stacks[seat] <= 0 && !view.bets[seat] && (view.folded[seat] || view.done);
        if (out && act) {
            act.textContent = 'Sem fichas';
            act.hidden = false;
        }
        el.classList.toggle('is-turn', handLive() && !view.done && h.toAct === seat);
        el.classList.toggle('is-winner', winners.includes(seat));
        el.classList.toggle('is-folded', view.folded[seat] || out);
    }
    $('#potValue').textContent = formatChips(view.pot);
    $('#pot').hidden = !view.pot || view.done;
    $('#pot').classList.toggle('is-bare', !view.collected);
}

function miniCard(id) {
    const { rank, suit } = parseCard(id);
    const name = { s: 'espadas', h: 'copas', d: 'ouros', c: 'paus' }[suit];
    return `<span class="mini is-${SUIT_COLOR[suit]}" role="img" aria-label="${RANK_LABEL[rank]} de ${name}">${RANK_LABEL[rank]}${SUIT_SYMBOL[suit]}</span>`;
}

/** Cartas em texto: leitor de tela sempre, e visíveis se não houver WebGL. */
function renderCards() {
    const h = state.match.hand;
    const { view } = state;
    $('#board').innerHTML = (h?.board.slice(0, view.board) || []).map(miniCard).join('');
    $('#heroCards').innerHTML = (h?.holes[heroSeat()] || []).map(miniCard).join('');
    for (let seat = 1; seat < state.match.seats; seat++) {
        $('.seat-cards', seatEl(seat)).innerHTML = view.open[seat] ? h.holes[seat].map(miniCard).join('') : '';
    }
}

/** Duas cartas antes do flop: "Par de 8", "K e 7 do mesmo naipe". */
function describeHole(hole) {
    const [a, b] = hole;
    const la = RANK_LABEL[a[0]];
    const lb = RANK_LABEL[b[0]];
    if (a[0] === b[0]) return `Par de ${la}`;
    const order = 'AKQJT98765432';
    const [hi, lo] = order.indexOf(a[0]) < order.indexOf(b[0]) ? [la, lb] : [lb, la];
    return `${hi} e ${lo}${a[1] === b[1] ? ' do mesmo naipe' : ''}`;
}

/** A mão do jogador com as cartas que a tela já mostrou. */
function heroHand() {
    const h = state.match.hand;
    const hole = h?.holes[heroSeat()] || [];
    if (hole.length < 2) return null;
    const board = h.board.slice(0, state.view.board);
    return { hole, board, made: board.length >= 3 ? evaluateHand([...hole, ...board]) : null };
}

/**
 * Medidor da mão (0–1): chance de vencer mãos quaisquer (equityVsRandom),
 * comparada à parte justa do pote (1 / jogadores na mão):
 * < 0,8× fraca · < 1,1× média · < 1,45× boa · acima disso, forte.
 * Recalcula só quando as cartas ou o número de rivais mudam.
 */
let meterKey = '';
let meterValue = 0;
function heroMeter({ hole, board }) {
    const rivals = Math.max(1, state.view.folded.filter((f, s) => !f && s !== heroSeat()).length);
    const key = hole.join('') + board.join('') + rivals;
    if (key !== meterKey) {
        meterKey = key;
        meterValue = equityVsRandom(hole, board, 220, Math.random, Math.min(3, rivals));
    }
    const r = meterValue * (rivals + 1);
    const level = r < 0.8 ? 1 : r < 1.1 ? 2 : r < 1.45 ? 3 : 4;
    return { chance: meterValue, level, word: ['', 'fraca', 'média', 'boa', 'forte'][level] };
}

function renderHand() {
    const mine = heroHand();
    const meterEl = $('#heroMeter');
    $('#heroHandName').textContent = mine ? (mine.made ? describeHand(mine.made) : describeHole(mine.hole)) : '';
    meterEl.hidden = !mine || state.view.folded[heroSeat()] || state.view.done;
    if (!meterEl.hidden) {
        const { level, word } = heroMeter(mine);
        meterEl.dataset.level = level;
        $('#heroMeterWord').textContent = `Mão ${word}`;
    }
    $('.hand').classList.toggle('has-hint', !!state.hint);
    if (state.hint) $('#statusLine').textContent = state.hint;
    $('#btnHint').disabled = !handLive() || state.busy;
}

function button(action, label, tone, attrs = {}) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `act act--${tone}`;
    btn.dataset.action = action;
    btn.textContent = label;
    Object.assign(btn, attrs);
    return btn;
}

function renderActions() {
    fillActions();
    // Quem joga pelo teclado não perde o foco quando os botões são trocados.
    const at = document.activeElement;
    if (!state.keyboard || (at !== document.body && at.offsetWidth)) return;
    $(state.sizing ? '#confirm .act--raise' : '#actions .act--call:not(:disabled), #actions .act--go')?.focus();
}

function fillActions() {
    const box = $('#actions');
    const m = state.match;
    const myTurn = !state.busy && heroToAct(m);
    box.hidden = state.sizing;
    $('#sizing').hidden = !state.sizing;
    if (!m.hand) {
        box.replaceChildren();
        return;
    }
    if (state.view.done && !state.busy) {
        box.replaceChildren(button('nexthand', canContinue(m) ? 'Próxima mão' : 'Jogar de novo', 'go'));
        setStatus('');
        return;
    }
    if (handLive() && state.view.folded[heroSeat()]) {
        box.replaceChildren(button('skip', 'Pular para o resultado', 'soft', { disabled: state.fast }));
        return;
    }
    if (!myTurn) {
        // Os botões ficam no lugar, apagados: a tela não pula entre as vezes.
        box.replaceChildren(...['Desistir', 'Passar', 'Apostar'].map((label, i) => button('wait', label, ['fold', 'call', 'raise'][i], { disabled: true })));
        return;
    }

    const legal = legalActions(m);
    const get = (type) => legal.find((a) => a.type === type);
    const stack = m.stacks[heroSeat()];
    const call = get('call');
    const raise = get('raise') || get('bet');
    const list = [];
    if (get('fold')) list.push(button('fold', 'Desistir', 'fold'));
    if (get('check')) list.push(button('check', 'Passar', 'call'));
    if (call) list.push(button('call', call.amount >= stack ? `Pagar tudo ${formatChips(call.amount)}` : `Pagar ${formatChips(call.amount)}`, 'call'));
    if (raise) list.push(button('size', raise.type === 'bet' ? 'Apostar' : 'Aumentar', 'raise'));
    else if (get('allin')) list.push(button('allin', `Apostar tudo ${formatChips(stack)}`, 'raise'));
    const wanted = { bet: 'size', raise: 'size', allin: raise ? 'size' : 'allin' }[state.suggestion] || state.suggestion;
    for (const btn of list) btn.classList.toggle('is-suggested', btn.dataset.action === wanted);
    box.replaceChildren(...list);
    if (state.sizing) renderSizing(raise);

    if (state.hint) return;
    const h = m.hand;
    const rival = h.lastAggressor > 0 && !(h.street === STREET.PREFLOP && h.currentBet === m.bigBlind) ? `${nameOf(h.lastAggressor)} apostou. ` : '';
    setStatus(call ? `${rival}Pague ${formatChips(call.amount)} para continuar.` : 'Sua vez. Passe de graça ou aposte.');
}

/** Painel de valor: atalhos, régua e confirmação. `betAmount` = fichas postas agora. */
function renderSizing(raise) {
    const m = state.match;
    const h = m.hand;
    const { min, max } = raise;
    const call = legalActions(m).find((a) => a.type === 'call')?.amount || 0;
    // Um aumento do tamanho do pote primeiro cobre o valor em aberto.
    const part = (frac) => Math.min(max, Math.max(min, call + Math.round((h.pot + call) * frac)));
    const sizes = { min, half: part(.5), pot: part(1), max };
    if (state.betAmount < min || state.betAmount > max) state.betAmount = sizes.half;
    const slider = $('#betSlider');
    Object.assign(slider, { min, max, step: 1, value: state.betAmount });
    slider.style.setProperty('--fill', `${(state.betAmount - min) / Math.max(1, max - min) * 100}%`);
    for (const el of $$('.size')) {
        el.dataset.amount = sizes[el.dataset.size];
        el.setAttribute('aria-pressed', String(sizes[el.dataset.size] === state.betAmount));
    }
    const all = state.betAmount >= max;
    const total = formatChips((h.streetContrib[heroSeat()] || 0) + state.betAmount);
    const label = all ? `Apostar tudo: ${formatChips(max)}` : raise.type === 'bet' ? `Apostar ${total}` : `Aumentar para ${total}`;
    slider.setAttribute('aria-valuetext', `${label}. Sobram ${formatChips(max - state.betAmount)} fichas.`);
    $('#confirm').replaceChildren(button('back', 'Voltar', 'soft'), button(all ? 'allin' : raise.type, label, 'raise'));
}

function setBet(amount) {
    const raise = legalActions(state.match).find((a) => a.type === 'raise' || a.type === 'bet');
    if (!raise) return;
    state.betAmount = Math.min(raise.max, Math.max(raise.min, Math.round(amount)));
    renderSizing(raise);
}

function setStatus(msg) {
    if (!state.hint) $('#statusLine').textContent = msg;
}

function renderBadges() {
    const m = state.match;
    $('#handNumber').textContent = m.handNumber ? `Mão #${m.handNumber}` : 'Mesa';
    $('#blindLabel').textContent = `${m.smallBlind}/${m.bigBlind}`;
}

function resultText() {
    const r = state.match.lastResult;
    const hero = heroSeat();
    const verb = (seat, amount) => `${seat === hero ? 'Você ganhou' : `${nameOf(seat)} ganhou`} ${formatChips(amount)}`;
    if (r.reason === 'fold') return [verb(r.winners[0], r.pot), r.winners[0] === hero ? 'Todos desistiram' : 'Os outros desistiram'];
    const contested = r.pots.filter((p) => !p.refund);
    if (contested.length > 1) {
        const who = (p) => p.winners.map((w) => (w === hero ? 'você' : nameOf(w))).join(' e ');
        const mine = contested.reduce((sum, p) => sum + (p.winners.includes(hero) ? Math.floor(p.amount / p.winners.length) : 0), 0);
        return [
            mine ? `Você ganhou ${formatChips(mine)}` : verb(r.winners[0], contested[0].amount),
            contested.map((p, i) => `${i ? `Paralelo ${i}` : 'Principal'} ${formatChips(p.amount)}: ${who(p)}`).join(' · ')
        ];
    }
    const made = describeHand(r.hands[r.winners[0]]).replace(/^./, (c) => c.toLowerCase());
    if (r.winners.length > 1) return ['Pote dividido', `${r.winners.map((w) => (w === hero ? 'Você' : nameOf(w))).join(' e ')} com ${made}`];
    return [verb(r.winners[0], r.pot), `com ${made}`];
}

function renderResult() {
    const el = $('#resultBanner');
    const { view, match } = state;
    el.hidden = !view.done;
    if (!view.done) return;
    renderSeats();
    const [title, text] = resultText();
    $('strong', el).textContent = title;
    $('span', el).textContent = text;
    const r = match.lastResult;
    el.dataset.outcome = (r.allWinners || r.winners).includes(heroSeat()) ? 'win' : 'loss';
}

function showSessionOver(heroWins) {
    const dlg = $('#sessionOverlay');
    if (dlg.open) return;
    const m = state.match;
    // Colocação: 1 + quantos rivais ainda têm fichas quando o jogador zera.
    const place = heroWins ? 1 : 1 + m.stacks.filter((s, i) => i !== m.heroSeat && s > 0).length;
    $('#sessionTitle').textContent = heroWins ? 'Você venceu a mesa!' : m.seats > 2 ? `Você ficou em ${place}º` : 'A IA venceu';
    $('#sessionText').textContent = heroWins
        ? 'Todas as fichas são suas.'
        : `Suas fichas acabaram. ${state.difficulty === 'easy' ? 'Na próxima, use a Dica quando estiver em dúvida.' : 'Tente o nível fácil ou use a Dica.'}`;
    $('#sessionStats').innerHTML = [
        ['Mãos jogadas', m.handNumber],
        ['Você ganhou', m.handsWon[m.heroSeat]],
        ['Maior pote', formatChips(m.biggestPot)]
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    dlg.showModal();
}

// --- Dica, aula e ajustes ---------------------------------------------------

/** Motivo da sugestão, [mão fraca ou média, mão boa ou forte]: não contradiz o medidor. */
const WHY = {
    fold: ['Desista: sua mão está fraca e a aposta custa caro.', 'Desista: a mão promete, mas entrar agora arrisca mais do que vale.'],
    check: ['Passe: dá para ver a próxima carta de graça.', 'Passe: veja a próxima carta de graça e esconda sua força.'],
    call: ['Pague: o preço é baixo para ver mais cartas.', 'Pague: sua mão pode ganhar e o preço é bom.'],
    bet: ['Aposte: uma aposta agora pode fazer os rivais desistirem.', 'Aposte: sua mão está boa, faça os rivais pagarem para ver.'],
    raise: ['Aumente: a pressão pode fazer os rivais desistirem.', 'Aumente: sua mão é forte, faça o pote crescer.'],
    allin: ['Aposte tudo: restam poucas fichas e esta é a hora de arriscar.', 'Aposte tudo: sua mão é forte, vale arriscar.']
};

function onHint() {
    const { match } = state;
    if (state.busy || !heroToAct(match)) return;
    // Sugestão justa: o mesmo cérebro da IA intermediária, olhando só as
    // cartas do jogador e a mesa. O botão sugerido brilha.
    const pick = chooseAction(match, 'normal');
    if (!pick) return;
    const mine = heroHand();
    const { chance, level } = heroMeter(mine);
    const { potOdds } = liveTip(match, legalActions(match));
    const odds = potOdds ? ` Pagar pede ${Math.round(potOdds * 100)}% de chance e você tem uns ${Math.round(chance * 100)}%.`
        : mine.made ? ` Você tem ${HAND_PLAIN[mine.made.category]}.` : '';
    state.suggestion = pick.type;
    state.hint = WHY[pick.type][level > 2 ? 1 : 0] + odds;
    state.sizing = false;
    sfxClick();
    renderActions();
    renderHand();
}

function setDifficulty(v) {
    state.difficulty = v;
    save(DIFFICULTY_KEY, v);
    syncSettings();
}

function setSeats(v) {
    state.seats = v;
    save(SEATS_KEY, String(v));
    syncSettings();
    const pending = state.match.hand && state.match.seats !== v;
    $('#seatsNote').hidden = !pending;
}

function syncSettings() {
    for (const el of $$('.choice input')) {
        const seats = el.closest('.choice').dataset.setting === 'seats';
        el.checked = el.value === String(seats ? state.seats : state.difficulty);
    }
    const mute = $('#muteBtn');
    mute.setAttribute('aria-pressed', String(isMuted()));
    mute.textContent = isMuted() ? 'Som desligado' : 'Som ligado';
}

function renderLog() {
    $('#eventLog').replaceChildren(...state.match.log.slice(0, 14).map((e) => {
        const li = document.createElement('li');
        li.textContent = e.msg.replace(/\b([2-9TJQKA])([shdc])\b/g, (_, r, s) => RANK_LABEL[r] + SUIT_SYMBOL[s]);
        return li;
    }));
}

function renderRanks() {
    const current = heroHand()?.made?.category;
    const sample = (text) => text.split(' ').map((c) => `<b class="mini is-${/[♦♥]/.test(c) ? 'red' : 'black'}">${c}</b>`).join('');
    $('#rankList').innerHTML = HAND_RANK_CHART.map((r) => `
        <li${r.cat === current ? ' aria-current="true"' : ''}>
            <div><strong>${r.name}</strong><span>${r.cat === current ? 'É a sua mão agora' : HAND_PLAIN[r.cat]}</span></div>
            <p>${sample(r.example)}</p>
        </li>`).join('');
}

function renderAcademy() {
    const lesson = LESSONS[state.lessonIndex];
    $('#lessonKicker').textContent = lesson.kicker;
    $('#lessonTitle').textContent = lesson.title;
    $('#lessonText').textContent = lesson.text;
    $('#lessonTip').textContent = lesson.tip;
    $('#lessonProgress').textContent = `${state.lessonIndex + 1} / ${LESSONS.length}`;
    $('#prevLesson').disabled = state.lessonIndex === 0;
    $('#nextLesson').disabled = state.lessonIndex === LESSONS.length - 1;
    const prompt = document.createElement('p');
    prompt.textContent = lesson.quiz.prompt;
    const options = lesson.quiz.options.map((text, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'quiz-btn';
        b.textContent = text;
        b.addEventListener('click', () => {
            const right = i === lesson.quiz.answer;
            for (const x of options) x.classList.remove('is-right', 'is-wrong');
            b.classList.add(right ? 'is-right' : 'is-wrong');
            if (right) sfxWin();
            else sfxFold();
            $('#lessonTip').textContent = right ? lesson.quiz.success : 'Ainda não. Tente outra resposta.';
        });
        return b;
    });
    $('#lessonQuiz').replaceChildren(prompt, ...options);
    $('.lesson').scrollTop = 0;
}

function openPanel(id) {
    for (const el of $$('dialog[open]')) el.close();
    const dlg = $(id);
    dlg.showModal();
    $('.ranks [aria-current]', dlg)?.scrollIntoView({ block: 'center' });
    sfxClick();
}

function turnLesson(step) {
    state.lessonIndex = Math.min(LESSONS.length - 1, Math.max(0, state.lessonIndex + step));
    renderAcademy();
    sfxClick();
}

/** Fecha o que estiver aberto e volta à mesa, distribuindo se ainda não há mão. */
async function enterTable() {
    for (const el of $$('dialog[open]')) el.close();
    if (state.match.hand) return;
    $('#game').dataset.phase = 'play';
    setStatus('Preparando a mesa');
    await ready;
    if (!state.match.hand) {
        newMatch();
        dealNewHand();
    }
}

// --- Entrada ----------------------------------------------------------------

function onAction(e) {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (!action || action === 'wait') return;
    state.keyboard = e.detail === 0;
    if (action === 'nexthand') return void dealNewHand();
    if (action === 'skip') {
        state.fast = true;
        state.table.speed = 5;
        return renderActions();
    }
    if (action === 'size' || action === 'back') {
        state.sizing = action === 'size';
        sfxClick();
        return renderActions();
    }
    heroAct(action);
}

const KEYS = { f: '[data-action=fold]', c: '[data-action=check],[data-action=call]', r: '[data-action=size],[data-action=allin]', n: '[data-action=nexthand]', d: '#btnHint', m: '#muteBtn', Escape: '[data-action=back]' };

function bindUi() {
    $('#btnStart').addEventListener('click', enterTable);
    $('#modePlay').addEventListener('click', enterTable);
    for (const id of ['#btnAcademyIntro', '#modeAcademy']) {
        $(id).addEventListener('click', () => { renderAcademy(); openPanel('#academyPanel'); });
    }
    $('#modeRanks').addEventListener('click', () => { renderRanks(); openPanel('#ranksPanel'); });
    $('#btnMenu').addEventListener('click', () => { renderLog(); openPanel('#menuPanel'); });
    $('#prevLesson').addEventListener('click', () => turnLesson(-1));
    $('#nextLesson').addEventListener('click', () => turnLesson(1));
    $('#btnHint').addEventListener('click', onHint);
    $('#muteBtn').addEventListener('click', () => { setMuted(!isMuted()); syncSettings(); sfxClick(); });
    $('#sessionAgain').addEventListener('click', () => { $('#sessionOverlay').close(); newMatch(); dealNewHand(); });
    $('#sessionClose').addEventListener('click', () => $('#sessionOverlay').close());
    $('.dock').addEventListener('click', onAction);
    $('#betSlider').addEventListener('input', (e) => setBet(Number(e.target.value)));
    $('#betLess').addEventListener('click', () => setBet(state.betAmount - state.match.bigBlind));
    $('#betMore').addEventListener('click', () => setBet(state.betAmount + state.match.bigBlind));
    for (const el of $$('.size')) el.addEventListener('click', () => { setBet(Number(el.dataset.amount)); sfxClick(); });
    for (const el of $$('.choice')) {
        el.addEventListener('change', (e) => (el.dataset.setting === 'seats' ? setSeats(Number(e.target.value)) : setDifficulty(e.target.value)));
    }
    for (const dlg of $$('.panel')) {
        dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
        // Fechar um painel aberto da abertura volta para ela.
        dlg.addEventListener('close', () => { if (!state.match.hand && $('#game').dataset.phase === 'intro' && !$('dialog[open]')) $('#intro').showModal(); });
    }
    $('#intro').addEventListener('cancel', (e) => e.preventDefault());
    // A abertura é modal e deixa a seta de voltar inerte, embora visível: o clique no fundo sobre ela volta aos labs.
    $('#intro').addEventListener('click', (e) => {
        const back = $('.back-link'), r = back.getBoundingClientRect();
        if (e.target === e.currentTarget && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) back.click();
    });
    document.addEventListener('keydown', (e) => {
        if ($('dialog[open]') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const target = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
        if (!target) return;
        const btn = $$(target).find((el) => !el.disabled && (el.offsetWidth || el.id === 'muteBtn'));
        btn?.click();
    });
    new ResizeObserver(placeHud).observe($('#stage'));
    $('#plate').addEventListener('load', placeHud);
}

/** O three carrega sem segurar a primeira pintura: a sala já está na tela. */
async function loadTable() {
    try {
        const plate = $('#plate');
        const [{ Table }] = await Promise.all([
            import('./table.js?v=2'),
            document.fonts.load('600 80px Outfit').catch(() => {}),
            plate.decode().catch(() => {})
        ]);
        const table = new Table({ stage: $('#stage'), plate, canvas: $('#canvas') });
        await table.loadLight('assets/luz.bin');
        state.table = table;
        if (!state.match.hand) table.showcase();
        $('#game').classList.add('has-gl');
    } catch (err) {
        console.warn('Mesa 3D indisponível, jogo segue em 2D.', err);
        $('#game').classList.add('no-gl');
        const cards = $('#heroCards');
        cards.classList.remove('sr-only');
        $('#hud').append(cards);
        placeHud();
    }
}

newMatch();
bindUi();
syncSettings();
renderAll();
$('#intro').showModal();
const ready = loadTable();
