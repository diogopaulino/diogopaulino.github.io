/**
 * Mesa de truco: junta regras (engine), cabeça dos três (ai), sala, som e interface.
 *
 * SINAIS    cada um pode mostrar ao parceiro a melhor manilha que tem. Piscar = zap, sobrancelha =
 *   copas, bochecha = espadilha, ponta da língua = ouros. Quem está olhando para você pode pegar o
 *   sinal (chance = LEVEL.catch) e passa a contar com a carta, então mentir também é jogada.
 *   A confiança do rival no que pegou cai quando ele descobre uma mentira:
 *   confiança = 0,9 × (1 − mentiras ÷ sinais pegos), com prior de 0,3 em 1,5.
 * TREJEITOS Tonho ri e Osmar fica aflito antes de pedir no blefe, com chance STYLE.tell. Às vezes
 *   fazem a mesma cara com jogo na mão (FAKE), então a cara informa, mas não garante.
 * CADERNO   só anota o que apareceu na mesa: o pedido, a cara e as cartas que você viu depois.
 */

import { CALL_NAME, GOAL, MANILHA_NAME, Match, NEXT, cardName, power, team } from './engine.js?v=1';
import { Mind, STYLE, chance } from './ai.js?v=1';
import { FALAS } from './falas.js?v=1';
import { People } from './people.js?v=1';
import { Table } from './table.js?v=1';
import { drawFace } from './faces.js?v=1';
import { isMuted, say, setMuted, sfx, wake } from './audio.js?v=1';

const $ = (id) => document.getElementById(id);
const WHO = [null, 'tonho', 'jussara', 'osmar'];
const NAME = ['Você', 'Tonho', 'Jussara', 'Osmar'];
const GESTURE = { p: 'zap', c: 'copas', e: 'espadilha', o: 'ouros' };
const DID = { zap: 'piscou um olho', copas: 'levantou as sobrancelhas', espadilha: 'encheu a bochecha', ouros: 'mostrou a língua' };
const FAKE = { facil: .05, medio: .15, dificil: .3 };
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);

const KEY = 'truco:partida';
const saved = load();
const settings = { level: saved.level || 'medio' };
/** Caderno: por rival, pedidos vistos até o fim, blefes, e quantos vieram com a cara típica. */
const notes = saved.notes || { 1: { seen: 0, bluff: 0, face: 0, faceBluff: 0 }, 3: { seen: 0, bluff: 0, face: 0, faceBluff: 0 } };
const record = saved.record || { won: 0, lost: 0 };
const lies = { caught: 1.5, false: .3 };

let table = null;
let people = null;
let match = null;
let mind = null;
let run = 0;
let ask = null;
let talking = Promise.resolve();
let hand = null;

function load() {
    try {
        return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch (err) {
        return {};
    }
}

function save() {
    try {
        const open = match && match.winner === null ? { score: match.score, dealer: match.dealer } : null;
        localStorage.setItem(KEY, JSON.stringify({ level: settings.level, notes, record, open }));
    } catch (err) {
        /* Storage pode falhar em modo privado. */
    }
}

// --- Tempo ------------------------------------------------------------------

class Stopped extends Error {}

/** Espera que morre junto com a partida: trocar de jogo no meio não deixa nada correndo. */
function wait(ms) {
    const mine = run;
    return new Promise((resolve, reject) => setTimeout(() => (mine === run ? resolve() : reject(new Stopped())), ms));
}

async function guard(promise) {
    const mine = run;
    const value = await promise;
    if (mine !== run) throw new Stopped();
    return value;
}

// --- Rostos e falas -----------------------------------------------------------

/** O que cada rosto faz agora. `watching` vale como regra: em repouso, a pessoa olha para você. */
const mood = { 1: {}, 2: {}, 3: {} };

function watching(seat) {
    return !mood[seat].busy && !mood[seat].gaze;
}

function look(seat, gaze) {
    if (mood[seat].busy) return;
    mood[seat].gaze = gaze;
    people?.show(WHO[seat], gaze, 1.4);
    $(`tag-${WHO[seat]}`).toggleAttribute('data-watching', seat !== 2 && !gaze);
}

function idle(seat) {
    const m = mood[seat];
    clearTimeout(m.timer);
    m.timer = setTimeout(() => {
        const watch = mind?.level.watch ?? .36;
        if (!document.hidden && !m.busy) {
            if (Math.random() < .4) people?.flash(WHO[seat], 'pisca', 150, .8);
            else look(seat, seat === 2 ? pick([null, null, 'baixo', 'esq', 'dir']) : Math.random() < watch ? null : pick(['baixo', 'baixo', 'esq', 'dir']));
        }
        idle(seat);
    }, between(1100, 2900));
}

/** Segura uma expressão e depois volta a olhar para a mesa. */
async function face(seat, name, ms, pace = 1) {
    const m = mood[seat];
    const token = m.busy = {};
    $(`tag-${WHO[seat]}`).removeAttribute('data-watching');
    people?.show(WHO[seat], name, pace);
    await new Promise((r) => setTimeout(r, ms));
    if (m.busy !== token) return;
    m.busy = null;
    m.gaze = null;
    look(seat, 'baixo');
}

/** Uma fala por vez: a próxima espera a anterior acabar. */
function speak(seat, group, { shout = false } = {}) {
    const mine = run;
    talking = talking.then(() => new Promise((resolve) => {
        if (mine !== run) return resolve();
        const who = WHO[seat];
        const i = Math.floor(Math.random() * FALAS[who][group].length);
        const text = FALAS[who][group][i];
        const ms = say(who, group, i, text, seat === 1 ? .45 : seat === 3 ? -.45 : 0);
        bubble(seat, text, ms + 700, shout);
        talk(seat, ms, shout);
        setTimeout(resolve, ms + 120);
    }));
    return guard(talking);
}

async function talk(seat, ms, shout) {
    const m = mood[seat];
    const token = m.busy = {};
    $(`tag-${WHO[seat]}`).removeAttribute('data-watching');
    const end = performance.now() + ms;
    if (shout) {
        people?.show(WHO[seat], 'grita', .7);
        await new Promise((r) => setTimeout(r, Math.min(ms, 520)));
    }
    while (performance.now() < end && m.busy === token) {
        people?.show(WHO[seat], people.who[WHO[seat]]?.name === 'fala' ? null : 'fala', .75);
        await new Promise((r) => setTimeout(r, between(110, 190)));
    }
    if (m.busy !== token) return;
    m.busy = null;
    look(seat, null);
}

function bubble(seat, text, ms, shout = false) {
    const el = $(`bubble-${WHO[seat]}`);
    el.textContent = text;
    el.classList.toggle('shout', shout);
    el.hidden = false;
    placeBubbles();
    clearTimeout(el.timer);
    el.timer = setTimeout(() => { el.hidden = true; }, ms);
}

// --- Tela ----------------------------------------------------------------------

function status(text) {
    $('status').textContent = text;
}

function drawScore() {
    const h = match.hand;
    $('us').textContent = match.score[0];
    $('them').textContent = match.score[1];
    $('stake').textContent = h ? `Vale ${h.value}` : 'Vale 1';
    $('stake').dataset.value = h?.value || 1;
    [...$('tricks').children].forEach((dot, i) => {
        const r = h?.results[i];
        dot.dataset.won = r === undefined ? '' : r === null ? 'tie' : r === 0 ? 'us' : 'them';
    });
    $('tricks').setAttribute('aria-label', h?.results.length ? `Vazas: ${h.results.map((r) => (r === null ? 'empate' : r === 0 ? 'nossa' : 'deles')).join(', ')}` : 'Nenhuma vaza ainda');
    $('manilha').textContent = h ? h.manilha : '–';
}

function mini(id) {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 280;
    canvas.className = 'mini';
    drawFace(canvas, id);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', cardName(id, match.hand.manilha));
    return canvas;
}

/** Botões invisíveis sobre as cartas em 3D: dão clique, teclado e leitor de tela. */
function drawHand() {
    const h = match?.hand;
    const cards = h && !h.over ? h.cards[0] : [];
    const free = Boolean(ask?.cards);
    $('hand').replaceChildren(...cards.map((id, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'card';
        b.style.setProperty('--k', i - (cards.length - 1) / 2);
        b.disabled = !free;
        b.setAttribute('aria-label', h.kind === 'ferro' ? `Jogar a carta ${i + 1}, virada` : `Jogar ${cardName(id, h.manilha)}`);
        if (h.kind !== 'ferro' && id[0] === h.manilha) b.dataset.manilha = MANILHA_NAME[id[1]];
        b.onclick = () => answer({ card: id });
        return b;
    }));
}

function drawActions() {
    const list = ask?.actions || [];
    $('actions').replaceChildren(...list.map(({ label, value, tone = 'soft', key }) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `act act--${tone}`;
        b.textContent = label;
        if (key) b.setAttribute('aria-keyshortcuts', key);
        b.onclick = () => answer({ value });
        return b;
    }));
    const h = match?.hand;
    const live = Boolean(h && !h.over && !hand?.signed && h.kind !== 'ferro' && hand?.dealt && !h.pending);
    $('signals').querySelectorAll('button').forEach((b) => { b.disabled = !live; });
    $('btnHint').disabled = !ask;
}

/** Pede uma decisão e espera. `cards` libera a mão; `actions` são os botões. */
function decide(options) {
    const mine = run;
    return new Promise((resolve, reject) => {
        ask = { ...options, resolve: (v) => (mine === run ? resolve(v) : reject(new Stopped())), reject };
        drawHand();
        drawActions();
    });
}

function answer(value) {
    if (!ask) return;
    const { resolve } = ask;
    ask = null;
    drawHand();
    drawActions();
    resolve(value);
}

function layout() {
    if (!table) return;
    table.resize();
    const stage = $('stage').getBoundingClientRect();
    const zone = $('hand').getBoundingClientRect();
    table.setHand({ x: zone.left - stage.left + zone.width / 2, bottom: zone.bottom - stage.top, height: zone.height });
    people?.load(table.name).then(placeTags).catch(() => {});
    placeTags();
}

function placeTags() {
    const set = people?.info?.[table.name];
    if (!set) return;
    const room = $('room').getBoundingClientRect();
    const stage = $('stage').getBoundingClientRect();
    for (const [who, { rosto, mao }] of Object.entries(set.gente)) {
        const tag = $(`tag-${who}`);
        const half = tag.offsetWidth / 2 + 6;
        const x = room.left - stage.left + (mao[0] + mao[2]) / 2 / set.size[0] * room.width;
        tag.style.left = `${Math.max(half, Math.min(stage.width - half, x))}px`;
        tag.style.top = `${room.top - stage.top + mao[3] / set.size[1] * room.height}px`;
        tag.head = { x: room.left - stage.left + (rosto[0] + rosto[2]) / 2 / set.size[0] * room.width, y0: room.top - stage.top + rosto[1] / set.size[1] * room.height, y1: room.top - stage.top + rosto[3] / set.size[1] * room.height };
    }
    placeBubbles();
}

/** Balão acima da cabeça ou, se a barra do topo atrapalha, logo abaixo do queixo. */
function placeBubbles() {
    const stage = $('stage').getBoundingClientRect();
    const top = document.querySelector('.top').getBoundingClientRect().bottom - stage.top;
    for (const who of WHO.slice(1)) {
        const el = $(`bubble-${who}`);
        const head = $(`tag-${who}`).head;
        if (el.hidden || !head) continue;
        const half = el.offsetWidth / 2 + 8;
        const above = head.y0 - el.offsetHeight - 4 > top + 4;
        el.style.left = `${Math.max(half, Math.min(stage.width - half, head.x))}px`;
        el.style.top = `${above ? head.y0 - el.offsetHeight - 4 : head.y1 - 4}px`;
        el.classList.toggle('below', !above);
    }
}

// --- Sinais ----------------------------------------------------------------------

const manilhaCard = (suit) => match.hand.manilha + suit;

/** A parceira ou um rival avisa o par. O rosto mostra; só o nível fácil traduz. */
async function signal(seat, card) {
    const gesture = GESTURE[card[1]];
    const mate = (seat + 2) % 4;
    mind.notice(mate, seat, card, .97);
    if (seat === 2) {
        for (const r of [1, 3]) if (mood[r].gaze && mood[r].gaze !== 'baixo' && Math.random() < mind.level.catch * .4) mind.notice(r, 2, card, .8);
    }
    const said = `${NAME[seat]} ${DID[gesture]}`;
    $('whisper').textContent = said;
    if (settings.level === 'facil') status(`${said}: tem ${gesture === 'zap' ? 'o zap' : gesture === 'espadilha' ? 'a espadilha' : `a manilha de ${gesture}`}.`);
    await face(seat, gesture, 900);
}

function planSignals() {
    const mine = run;
    const count = match.count;
    let at = 900;
    for (const seat of [2, 3, 1]) {
        const card = mind.signalOf(match, seat);
        if (!card) continue;
        const again = () => {
            const h = match.hand;
            if (mine !== run || match.count !== count || h.over) return;
            if (mood[seat].busy || h.pending) return setTimeout(again, 500);
            if (h.cards[seat].includes(card)) signal(seat, card);
        };
        setTimeout(again, at + between(0, 900));
        at += 1500;
    }
}

/** Tocar na parceira: ela repete o sinal, ou faz cara de quem não tem nada. */
function askPartner() {
    const h = match?.hand;
    if (!h || h.over || !hand?.dealt || mood[2].busy || h.kind === 'ferro') return;
    const card = h.cards[2].filter((c) => c[0] === h.manilha).sort((a, b) => power(b, h.manilha) - power(a, h.manilha))[0];
    if (card) signal(2, card);
    else {
        $('whisper').textContent = 'Jussara fez cara de quem não tem manilha';
        if (settings.level === 'facil') status('Jussara não tem manilha.');
        face(2, 'aflito', 900);
    }
}

function mySignal(suit) {
    const h = match?.hand;
    if (!h || h.over || !hand?.dealt || hand.signed || h.pending) return;
    const card = manilhaCard(suit);
    hand.signed = { card, caught: [] };
    mind.notice(2, 0, card, .95);
    face(2, 'ri', 500);
    const trust = Math.max(.1, .9 * (1 - lies.false / lies.caught));
    for (const seat of [1, 3]) {
        if (!watching(seat) || Math.random() > mind.level.catch) continue;
        hand.signed.caught.push(seat);
        mind.notice(seat, 0, card, trust);
    }
    const name = MANILHA_NAME[suit];
    status(`Você sinalizou ${name === 'zap' ? 'o zap' : name === 'espadilha' ? 'a espadilha' : `a manilha de ${name}`}.`);
    const seer = hand.signed.caught[0];
    if (seer) {
        speak(seer, 'flagra').then(() => face(seer, 'desconfia', 700)).catch(() => {});
        status(`${NAME[seer]} viu o seu sinal.`);
    }
    drawActions();
}

// --- Pedidos ----------------------------------------------------------------------

const WORD = { 3: 'truco', 6: 'seis', 9: 'nove', 12: 'doze' };
const nextLabel = (to) => (CALL_NAME[NEXT[to]] ? `${CALL_NAME[NEXT[to]]}!` : '');

/** Um rival ou a parceira pede. No blefe, o rosto pode entregar antes. */
async function machineCall(seat, plan) {
    const style = STYLE[seat];
    let faced = false;
    if (style.face && Math.random() < (plan.bluff ? style.tell : FAKE[settings.level])) {
        faced = true;
        await guard(face(seat, style.face, 1000));
    }
    match.call(seat);
    mind.called[seat] = true;
    hand.calls.push({ seat, bluff: plan.bluff, faced });
    await shout(seat);
}

async function shout(seat) {
    const { to } = match.hand.pending;
    sfx.slam();
    document.body.classList.remove('shake');
    void document.body.offsetWidth;
    document.body.classList.add('shake');
    drawActions();
    if (seat === 0) {
        status(`Você pediu ${WORD[to]}.`);
        bubbleMe(`${CALL_NAME[to]}!`);
        await wait(500);
    } else {
        status(`${NAME[seat]} pediu ${WORD[to]}.`);
        await speak(seat, WORD[to], { shout: true });
    }
}

function bubbleMe(text) {
    const el = $('mine');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(el.timer);
    el.timer = setTimeout(() => { el.hidden = true; }, 1300);
}

/** Resolve o pedido aberto até alguém aceitar ou correr. */
async function settle() {
    const h = match.hand;
    while (h.pending) {
        const { to, team: caller, seat } = h.pending;
        drawScore();
        if (caller === 1) {
            const p = mind.estimate(match, 2);
            await speak(2, p > .58 ? 'vai' : p < .36 ? 'foge' : 'talvez');
            const actions = [{ label: 'Correr', value: 'corre', tone: 'quiet', key: 'C' }, { label: `Aceitar ${to}`, value: 'aceita', tone: 'go', key: 'A' }];
            if (match.canCall(0)) actions.push({ label: nextLabel(to), value: 'aumenta', tone: 'hot', key: 'T' });
            status(`${NAME[seat]} pediu ${WORD[to]}. Correr dá ${h.value} ${h.value > 1 ? 'pontos' : 'ponto'} a eles.`);
            const { value } = await decide({ actions });
            if (value === 'aumenta') {
                match.call(0);
                hand.mine = true;
                await shout(0);
                continue;
            }
            bubbleMe(value === 'aceita' ? 'Desce!' : 'Corro.');
            match.respond(value === 'aceita');
            status(value === 'aceita' ? `Valendo ${to}.` : 'Vocês correram.');
        } else {
            // Responde quem tem mais jogo entre os dois rivais.
            const [a, b] = [1, 3].map((s) => ({ s, p: mind.estimate(match, s) }));
            const voice = (a.p >= b.p ? a : b).s;
            await wait(between(700, 1500));
            const says = mind.answer(match, voice);
            if (says === 'aumenta') {
                match.call(voice);
                hand.calls.push({ seat: voice, bluff: Math.max(a.p, b.p) < .4, faced: false });
                await shout(voice);
                continue;
            }
            await speak(voice, says === 'aceita' ? 'aceita' : 'corre');
            match.respond(says === 'aceita');
            status(says === 'aceita' ? `${NAME[voice]} aceitou. Valendo ${to}.` : `${NAME[voice]} correu.`);
        }
    }
    drawScore();
    drawActions();
}

// --- A mão --------------------------------------------------------------------------

async function myTurn() {
    const h = match.hand;
    const to = NEXT[h.value];
    const actions = match.canCall(0) ? [{ label: `${CALL_NAME[to]}!`, value: 'pede', tone: 'hot', key: 'T' }] : [];
    status(h.kind === 'ferro' ? 'Sua vez. Escolha sem ver.' : 'Sua vez.');
    const choice = await decide({ cards: true, actions });
    if (choice.card) return play(0, choice.card);
    hand.mine = true;
    hand.weak = chance(h, 0, { sims: 160 }) < .4;
    match.call(0);
    await shout(0);
    await settle();
}

async function machineTurn(seat) {
    look(seat, 'baixo');
    if (seat === 2) status('Vez da Jussara.');
    else status(`Vez do ${NAME[seat]}.`);
    await wait(between(650, 1350));
    const plan = mind.wantsCall(match, seat);
    if (plan) {
        await machineCall(seat, plan);
        await settle();
        if (match.hand.over) return;
        await wait(500);
    }
    await play(seat, mind.chooseCard(match, seat));
}

async function play(seat, card) {
    const h = match.hand;
    const slot = h.cards[seat].indexOf(card);
    const order = h.trick.length;
    const strong = h.kind !== 'ferro' && card[0] === h.manilha && 'cp'.includes(card[1]);
    const won = match.play(seat, card);
    if (seat) people?.hold(WHO[seat], h.cards[seat].length);
    drawHand();
    $('whisper').textContent = `${NAME[seat]} jogou ${cardName(card, h.manilha)}`;
    await guard(table.play(seat, slot, card, order, strong));
    if (strong) sfx.slam();
    else sfx.card();
    if (won) await endTrick(won);
}

async function endTrick(won) {
    const h = match.hand;
    drawScore();
    table.dim(won.team === null ? null : { seat: won.seat });
    status(won.team === null ? 'Empatou a vaza.' : won.seat === 0 ? 'Você fez a vaza.' : `${NAME[won.seat]} fez a vaza.`);
    if (won.seat && Math.random() < .5) face(won.seat, 'ri', 900);
    await wait(1250);
    table.dim(null);
    sfx.deal();
    await guard(table.collect(won.team ?? team(h.lead), h.results.length - 1));
}

async function eleven() {
    const h = match.hand;
    if (h.deciding === 0) {
        await speak(2, 'onze');
        $('elevenCards').replaceChildren(...h.cards[2].map(mini));
        $('elevenMine').replaceChildren(...h.cards[0].map(mini));
        $('eleven').showModal();
        const { value } = await decide({ actions: [] });
        $('eleven').close();
        match.decide(value);
        status(value ? 'Mão de onze, valendo 3.' : 'Vocês correram e deram 1 ponto.');
    } else {
        await wait(900);
        const go = mind.playEleven(match, 1);
        await speak(pick([1, 3]), go ? 'onze' : 'foge');
        match.decide(go);
        status(go ? 'Eles jogam a mão de onze, valendo 3.' : 'Eles correram da mão de onze.');
    }
    drawScore();
}

async function playHand() {
    const h = match.deal();
    mind.reset();
    hand = { calls: [], mine: false, weak: false, signed: null, dealt: false };
    for (const seat of [1, 2, 3]) people?.hold(WHO[seat], 0);
    drawScore();
    $('manilha').textContent = '–';
    drawHand();
    drawActions();
    status(h.lead === 0 ? 'Você sai.' : `${NAME[h.lead]} sai.`);
    await guard(table.deal(h.lead, h.cards[0], {
        hidden: h.kind === 'ferro',
        onCard(seat, n) {
            sfx.deal();
            if (seat) people?.hold(WHO[seat], n);
        }
    }));
    await guard(table.turnVira(h.vira));
    sfx.card();
    drawScore();
    hand.dealt = true;
    if (h.kind === 'ferro') await speak(2, 'ferro');
    else planSignals();
    drawActions();
    if (h.deciding !== null) await eleven();
    if (h.lead !== 0 && !h.over && h.kind !== 'ferro') await wait(1300);
    while (!h.over) await (h.turn === 0 ? myTurn() : machineTurn(h.turn));
    await endHand();
}

/** Anota no caderno o que ficou à vista e deixa os três comentarem. */
async function endHand() {
    const h = match.hand;
    const { winner, points, how } = h.over;
    const played = how === 'vazas';
    drawHand();
    drawActions();
    drawScore();
    const plural = points === 1 ? 'ponto' : 'pontos';
    status(winner === null ? 'Três empates. Ninguém pontua.' : winner === 0 ? `Mais ${points} ${plural} para vocês.` : `Mais ${points} ${plural} para eles.`);
    for (let i = 0; i < points; i++) setTimeout(sfx.bean, i * 70);
    await guard(table.setScore(match.score));
    if (winner === 0) sfx.good();
    else if (winner === 1) sfx.bad();

    const bluff = hand.calls.find((c) => c.seat !== 2 && c.bluff);
    const told = played || (bluff && winner === 1 && Math.random() < .55);
    if (told) {
        for (const c of hand.calls) {
            const n = notes[c.seat];
            if (!n) continue;
            n.seen++;
            n.bluff += c.bluff;
            n.face += c.faced;
            n.faceBluff += c.faced && c.bluff;
        }
    }
    if (hand.mine && played) mind.learn(hand.weak);
    if (hand.signed?.caught.length && played) {
        lies.caught++;
        if (!h.tricks.flat().some((p) => p.seat === 0 && p.card === hand.signed.card)) lies.false++;
    }
    save();
    if (match.winner === null) {
        if (bluff && told && winner === 1) {
            await speak(bluff.seat, 'blefe');
            await face(bluff.seat, 'ri', 700);
        } else if (winner !== null && (points > 1 || Math.random() < .45)) {
            const seat = winner === 0 ? pick([2, 2, 1, 3]) : pick([1, 3, 1, 3, 2]);
            await speak(seat, team(seat) === winner ? 'ganhou' : 'perdeu');
            face(seat, team(seat) === winner ? 'ri' : 'aflito', 900);
        }
    }
    await wait(700);
    await guard(table.clear());
}

async function start(open = null) {
    const mine = ++run;
    ask = null;
    talking = Promise.resolve();
    table.reset();
    match = new Match(open ? { score: open.score, dealer: open.dealer } : { dealer: Math.floor(Math.random() * 4) });
    // A partida salva já guarda quem deu a última mão.
    if (open) match.count = 1;
    mind = new Mind(settings.level);
    document.body.dataset.phase = 'play';
    document.body.dataset.level = settings.level;
    drawScore();
    table.setScore(match.score);
    try {
        while (match.winner === null) await playHand();
        await finish();
    } catch (err) {
        if (!(err instanceof Stopped)) throw err;
        if (mine === run) status('');
    }
}

async function finish() {
    const won = match.winner === 0;
    record[won ? 'won' : 'lost']++;
    save();
    await speak(won ? 2 : pick([1, 3]), 'fim');
    $('endTitle').textContent = won ? 'Vocês ganharam!' : 'Eles ganharam';
    $('endText').textContent = `${match.score[0]} a ${match.score[1]}. No total, ${record.won} ${record.won === 1 ? 'vitória' : 'vitórias'} e ${record.lost} ${record.lost === 1 ? 'derrota' : 'derrotas'}.`;
    $('end').showModal();
}

// --- Menus --------------------------------------------------------------------------

function drawNotes() {
    const line = (seat, what) => {
        const n = notes[seat];
        if (!n.seen) return `${NAME[seat]}: ainda não viu nenhum pedido até o fim.`;
        const base = `${NAME[seat]}: ${n.seen} ${n.seen === 1 ? 'pedido visto' : 'pedidos vistos'}, ${n.bluff} ${n.bluff === 1 ? 'era blefe' : 'eram blefe'}.`;
        return n.face ? `${base} ${what} antes de ${n.face}, e ${n.faceBluff} ${n.faceBluff === 1 ? 'era blefe' : 'eram blefe'}.` : base;
    };
    $('notes').replaceChildren(...[line(1, 'Riu'), line(3, 'Fez cara de aflito')].map((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
    }));
}

function hint() {
    const h = match?.hand;
    if (!ask || !h || h.over) return;
    if (h.kind === 'ferro') return status('Na mão de ferro ninguém vê carta. É sorte.');
    const hints = mind.seen[0];
    if (ask.cards) {
        const best = h.cards[0].map((card) => ({ card, p: chance(h, 0, { sims: 300, card, hints }) })).sort((a, b) => b.p - a.p)[0];
        const raise = match.canCall(0) && best.p > .7 ? ` Dá para pedir ${WORD[NEXT[h.value]]}.` : '';
        status(`Eu jogaria ${cardName(best.card, h.manilha)}. Chance da dupla: ${Math.round(best.p * 100)}%.${raise}`);
    } else if (h.pending) {
        const p = chance(h, 0, { sims: 500, hints });
        const need = (h.pending.to - h.value) / (2 * h.pending.to);
        status(`Chance de ${Math.round(p * 100)}%. Aceitar vale a pena acima de ${Math.round(need * 100)}%.`);
    }
}

function setLevel(level) {
    settings.level = level;
    document.body.dataset.level = level;
    document.querySelectorAll('input[data-level]').forEach((i) => { i.checked = i.value === level; });
    if (mind) mind = Object.assign(new Mind(level), { read: mind.read, seen: mind.seen, called: mind.called });
    save();
}

function drawMute() {
    $('btnMute').textContent = isMuted() ? 'Som desligado' : 'Som ligado';
    $('btnMute').setAttribute('aria-pressed', String(isMuted()));
}

function bind() {
    document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
        drawNotes();
        $(b.dataset.open).showModal();
    }));
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
    document.querySelectorAll('dialog.panel').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
    document.querySelectorAll('input[data-level]').forEach((i) => i.addEventListener('change', () => setLevel(i.value)));
    $('intro').addEventListener('cancel', (e) => e.preventDefault());
    $('eleven').addEventListener('cancel', (e) => e.preventDefault());
    const go = (open) => {
        wake();
        $('intro').close();
        start(open);
    };
    $('btnStart').onclick = () => go(null);
    $('btnContinue').onclick = () => go(saved.open);
    $('btnNew').onclick = () => {
        $('menu').close();
        start();
    };
    $('btnAgain').onclick = () => {
        $('end').close();
        start();
    };
    $('elevenPlay').onclick = () => answer({ value: true });
    $('elevenRun').onclick = () => answer({ value: false });
    $('btnMute').onclick = () => {
        setMuted(!isMuted());
        drawMute();
    };
    $('btnHint').onclick = hint;
    $('tag-jussara').onclick = askPartner;
    $('signals').querySelectorAll('[data-suit]').forEach((b) => { b.onclick = () => mySignal(b.dataset.suit); });
    addEventListener('pointerdown', wake, { passive: true });
    addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
        const key = e.key.toLowerCase();
        const act = (value) => ask?.actions.some((a) => a.value === value) && answer({ value });
        if ('123'.includes(key) && ask?.cards) document.querySelectorAll('#hand .card')[key - 1]?.click();
        else if (key === 't') act('pede') || act('aumenta');
        else if (key === 'a') act('aceita');
        else if (key === 'c') act('corre');
        else if (key === 'd') hint();
        else if (key === 'j') askPartner();
        else if (key === 'm') $('btnMute').click();
        else if ('qwer'.includes(key)) mySignal({ q: 'p', w: 'c', e: 'e', r: 'o' }[key]);
    });
    new ResizeObserver(layout).observe($('stage'));
    $('plate').addEventListener('load', layout);
}

async function boot() {
    bind();
    setLevel(settings.level);
    drawMute();
    if (saved.open && saved.open.score.every((s) => s < GOAL)) {
        $('btnContinue').hidden = false;
        $('btnContinue').textContent = `Continuar (${saved.open.score[0]} a ${saved.open.score[1]})`;
    }
    $('intro').showModal();
    await document.fonts?.ready;
    table = new Table({ stage: $('stage'), room: $('room'), canvas: $('canvas') });
    people = new People($('room'));
    layout();
    for (const seat of [1, 2, 3]) idle(seat);
    await Promise.all([table.loadLight('assets/luz.bin'), table.loadBack('assets/verso.webp')]);
    document.body.dataset.ready = '';
}

boot();
