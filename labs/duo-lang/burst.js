import { course } from './lessons.js';
import { art } from './art.js';
import { audio, haptic } from './audio.js';
import { calm, pulse } from './fx.js';
import { addXp, getLangData, levelOf, saveData, seenLessons, shuffleArray } from './progress.js';
import { foreign, shown } from './lesson.js';

/*
 * Estouro: ache e estoure a bolha com a palavra pedida.
 *   tempo   45 s; acerto devolve 0,6 s e erro tira 3 s
 *   pontos  10 + 2 × combo (teto +20)
 *   XP      10 + pontos / 8, no máximo 60
 *   subida  26 px/s + 0,9 px/s por segundo de jogo (metade com movimento reduzido)
 * Bolhas que se tocam se afastam pela metade da sobreposição. A bolha certa está
 * sempre em jogo: se escapar por cima, volta por baixo. Não mexe na revisão espaçada.
 */
const DURATION = 45;
const HUES = ['#7cc9f2', '#ffc45c', '#f79a91', '#97d79a', '#bdb0ee', '#6fdccb'];

const root = document.getElementById('burst');
const field = document.getElementById('burst-field');
const ask = document.getElementById('burst-ask');
const scoreEl = document.getElementById('burst-score');
const meter = root.querySelector('.bar i');

export let game = null;

export function stopBurst() {
    if (game) cancelAnimationFrame(game.raf);
    game = null;
}

export function startBurst({ lang, step = null, finish }) {
    stopBurst();
    const level = step?.unit.level || levelOf(lang);
    // As palavras da unidade ou as já vistas do nível; o começo do curso completa até 12.
    // Expressão longa não cabe na bolha.
    const seen = shuffleArray(seenLessons(lang).filter((l) => l.level === level));
    const all = [...new Set([...(step?.items || []), ...seen, ...course(lang).levels[level]])];
    const pool = all.filter((l) => shown(l).length <= 20 && shown(l).split(' ').every((part) => part.length <= 12)).slice(0, 12);
    game = { lang, step, finish, pool, bubbles: [], target: null, time: DURATION, elapsed: 0, score: 0, combo: 0, best: 0, hits: 0, misses: 0, last: 0, raf: 0, playing: false };
    scoreEl.textContent = '0';
    meter.style.width = '100%';
    meter.parentElement.classList.remove('low');
    ask.innerHTML = '<strong>Estoure a palavra certa</strong>';
    countdown(game);
}

async function countdown(me) {
    for (const n of [3, 2, 1]) {
        const el = document.createElement('span');
        el.className = 'count';
        el.textContent = n;
        field.replaceChildren(el);
        audio.step(3 - n);
        await new Promise((resolve) => setTimeout(resolve, 480));
        if (game !== me) return;
    }
    audio.step(5);
    field.replaceChildren();
    const { clientWidth: w, clientHeight: h } = field;
    const count = Math.max(5, Math.min(8, Math.round(w * h / 30000), me.pool.length));
    for (let i = 0; i < count; i++) spawn(me, i + 1, h * (0.3 + 0.75 * i / count));
    me.playing = true;
    aim(me);
    me.last = performance.now();
    me.raf = requestAnimationFrame(frame);
}

/** Veste a bolha com uma palavra; raio e letra acompanham o trecho mais longo. */
function dress(me, bubble, lesson) {
    const text = shown(lesson);
    const wide = /[　-鿿가-힯]/;
    const longest = Math.max(...text.split(' ').map((w) => w.length * (wide.test(w) ? 1.7 : 1)), (lesson.roman || '').length * 0.7);
    bubble.lesson = lesson;
    bubble.r = Math.max(40, Math.min(64, 22 + longest * 4.6));
    const { style } = bubble.el;
    style.setProperty('--hue', HUES[Math.floor(Math.random() * HUES.length)]);
    style.width = style.height = `${bubble.r * 2}px`;
    style.fontSize = `${Math.min(20, bubble.r * 2.9 / Math.max(4, longest))}px`;
    bubble.el.replaceChildren(foreign(text, lesson.roman, me.lang));
    bubble.el.insertAdjacentHTML('beforeend', `<kbd aria-hidden="true">${bubble.slot}</kbd>`);
}

function fresh(me) {
    const inUse = new Set(me.bubbles.map((b) => b.lesson));
    const free = me.pool.filter((l) => !inUse.has(l));
    const list = free.length ? free : me.pool;
    return list[Math.floor(Math.random() * list.length)];
}

const randomX = (bubble) => bubble.r + Math.random() * Math.max(1, field.clientWidth - bubble.r * 2);

function spawn(me, slot, y) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'bub';
    const bubble = { el, slot, x: 0, y, phase: Math.random() * 6 };
    dress(me, bubble, fresh(me));
    bubble.x = randomX(bubble);
    // pointerdown: a bolha se move, então esperar o clique faria errar o alvo.
    el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); hit(me, bubble); });
    el.addEventListener('click', (ev) => { if (!ev.detail) hit(me, bubble); });
    me.bubbles.push(bubble);
    field.append(el);
}

/** Próximo alvo. Prefere bolhas na parte de baixo, com tempo para ler. */
function aim(me) {
    const h = field.clientHeight;
    const options = me.bubbles.filter((b) => b.lesson.translation !== me.target?.translation);
    const low = options.filter((b) => b.y > h * 0.35 && b.y < h);
    me.target = shuffleArray(low.length ? low : options)[0].lesson;
    const { translation } = me.target;
    ask.innerHTML = `${me.target.art ? `<span class="tile">${art(me.target.art)}</span>` : ''}<strong>${translation}</strong><span class="burst-combo" ${me.combo < 2 ? 'hidden' : ''}>×${me.combo}</span>`;
    if (!calm()) ask.animate([{ transform: 'scale(.9)' }, { transform: 'scale(1.04)' }, { transform: 'none' }], 240);
}

function hit(me, bubble) {
    if (game !== me || !me.playing) return;
    if (bubble.lesson !== me.target) {
        me.combo = 0;
        me.misses++;
        me.time -= 3;
        audio.wrong();
        haptic([30, 40, 30]);
        const inner = bubble.el.firstElementChild;
        inner.classList.remove('shake');
        void inner.offsetWidth;
        inner.classList.add('shake');
        ask.querySelector('.burst-combo').hidden = true;
        return;
    }
    me.combo++;
    me.best = Math.max(me.best, me.combo);
    me.hits++;
    me.time = Math.min(DURATION, me.time + 0.6);
    const gained = 10 + 2 * Math.min(10, me.combo);
    me.score += gained;
    scoreEl.textContent = me.score;
    audio.pop(me.combo);
    haptic(12);
    pulse(bubble.el, bubble.el.style.getPropertyValue('--hue'));
    const plus = document.createElement('span');
    plus.className = 'plus';
    plus.textContent = `+${gained}`;
    plus.style.left = `${bubble.x}px`;
    plus.style.top = `${bubble.y}px`;
    field.append(plus);
    setTimeout(() => plus.remove(), 700);
    dress(me, bubble, fresh(me));
    bubble.y = field.clientHeight + bubble.r + 20 + Math.random() * 60;
    bubble.x = randomX(bubble);
    aim(me);
}

function move(me, dt) {
    const w = field.clientWidth;
    const h = field.clientHeight;
    const speed = (26 + me.elapsed * 0.9) * (calm() ? 0.5 : 1);
    for (const b of me.bubbles) {
        b.y -= speed * (1.35 - b.r / 130) * dt;
        b.x += Math.sin(me.elapsed * 1.3 + b.phase) * 14 * dt;
        if (b.y < -b.r) {
            b.y = h + b.r;
            if (b.lesson !== me.target) dress(me, b, fresh(me));
        }
    }
    for (let i = 0; i < me.bubbles.length; i++) {
        for (let j = i + 1; j < me.bubbles.length; j++) {
            const a = me.bubbles[i];
            const b = me.bubbles[j];
            const dx = b.x - a.x || 0.1;
            const dy = b.y - a.y;
            const gap = Math.hypot(dx, dy);
            const over = a.r + b.r + 4 - gap;
            if (over <= 0) continue;
            const push = over / 2 / gap * Math.min(1, dt * 12);
            a.x -= dx * push;
            a.y -= dy * push;
            b.x += dx * push;
            b.y += dy * push;
        }
    }
    for (const b of me.bubbles) {
        b.x = Math.max(b.r, Math.min(w - b.r, b.x));
        b.el.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
    }
}

function frame(now) {
    const me = game;
    if (!me) return;
    // Aba oculta não roda quadros; o teto de dt evita o salto na volta.
    const dt = Math.min(0.05, (now - me.last) / 1000);
    me.last = now;
    if (!document.querySelector('dialog[open]')) {
        me.time -= dt;
        me.elapsed += dt;
        move(me, dt);
        meter.style.width = `${Math.max(0, me.time / DURATION * 100)}%`;
        meter.parentElement.classList.toggle('low', me.time < 10);
    }
    if (me.time <= 0) end(me);
    else me.raf = requestAnimationFrame(frame);
}

function end(me) {
    game = null;
    const data = getLangData(me.lang);
    const record = me.score > (data.burstBest || 0);
    if (record) data.burstBest = me.score;
    const xp = me.hits ? Math.min(60, 10 + Math.round(me.score / 8)) : 0;
    if (xp) addXp(me.lang, xp, me.best);
    saveData();
    const total = me.hits + me.misses;
    me.finish({ won: me.hits >= 5, kind: 'burst', lang: me.lang, step: me.step, xp, score: me.score, record, combo: me.best, accuracy: total ? Math.round(me.hits / total * 100) : 0, words: [] });
}

document.addEventListener('keydown', (ev) => {
    if (!game?.playing || document.querySelector('dialog[open]') || !/^[1-8]$/.test(ev.key)) return;
    const bubble = game.bubbles[ev.key - 1];
    if (bubble) hit(game, bubble);
});
