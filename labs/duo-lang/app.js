import { ACCENTS, CHAPTERS, LANGUAGES, course, openCourse, setAccent } from './lessons.js';
import { UNITS, wordTotal } from './course.js';
import { art, icon, mascot, place, poke } from './art.js';
import { audio, mic, speech } from './audio.js';
import { calm, clearFx, countUp } from './fx.js';
import {
    ACHIEVEMENTS, LEVELS, MAX_BOX, PROFILES, appData, buildPath, completeNode, dueLessons, formatLocalDate, getEffectiveStreak, getLangData, isSeen,
    isStarted, levelOf, levelProgress, mastery, nextReview, saveData, seenLessons, setLevel, stepLevel, todayStr, unlockAchievements, wordInfo
} from './progress.js';
import { TESTS, foreign, session, shown, startLesson, stopLesson, tipCard } from './lesson.js';
import { currentStory, startStory, stopStory } from './story.js';
import { game, startBurst, stopBurst } from './burst.js';
import { scene } from './scenes.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['home', 'trail', 'lesson', 'story', 'burst', 'result'];
const leave = $('leave');
const mark = (code) => LANGUAGES[code].mark || code;
let lang = null;
let screen = 'home';
const hero = $('hero');

/* ---------- Navegação ---------- */

function show(name) {
    screen = name;
    document.body.dataset.screen = name;
    SCREENS.forEach((id) => { $(id).hidden = id !== name; });
    if (lang) document.body.dataset.lang = lang; else delete document.body.dataset.lang;
    document.body.dataset.accent = appData.accent;
    clearFx();
    if (['lesson', 'story', 'burst'].includes(name)) $('toasts').replaceChildren();
    hero.classList.toggle('still', name !== 'home');
}

/** Troca de tela com o cartão da cidade viajando de uma para a outra, onde houver suporte. */
function transition(update) {
    if (!document.startViewTransition || calm() || document.hidden) { update(); return; }
    // Uma transição interrompida por outra rejeita estas promessas; a tela já mudou.
    const run = document.startViewTransition(update);
    run.ready.catch(() => {});
    run.finished.catch(() => {});
}

function stopAll() {
    stopLesson();
    stopStory();
    stopBurst();
}

/** O curso é baixado ao entrar no idioma. Só a última escolha vale, se a pessoa trocar no meio. */
let visit = 0;
async function load(code) {
    const mine = ++visit;
    try {
        await openCourse(code);
    } catch (e) {
        console.warn('Could not load the course', e);
        if (mine === visit) toast(art('globe'), 'Não deu para baixar o idioma', 'Confira a conexão e tente de novo.');
        return false;
    }
    return mine === visit;
}

function openHome(push = true) {
    visit++;
    stopAll();
    if (push && location.hash) history.pushState(null, '', location.pathname + location.search);
    transition(() => {
        lang = null;
        renderHome();
        show('home');
        scrollTo(0, 0);
    });
}

/** Passa a valer o idioma, que também vira o da próxima visita. */
function enter(code, push = true) {
    lang = code;
    appData.lastLanguage = code;
    saveData();
    if (push && location.hash !== `#${code}`) history.pushState(null, '', `#${code}`);
}

/** Vai direto ao próximo passo, sem parar na trilha. */
async function openNext(code) {
    if (!await load(code)) return;
    enter(code);
    const { current } = buildPath(code);
    if (current) openStep(current); else openTrail(code);
}

async function openTrail(code, { push = true, from = null } = {}) {
    if (!await load(code)) {
        cards.querySelector('.going')?.classList.remove('going');
        if (!lang) openHome(false);
        return;
    }
    stopAll();
    enter(code, push);
    transition(() => {
        renderTrail(from);
        show('trail');
        const box = $('path').querySelector('.now')?.getBoundingClientRect();
        if (box && (from || box.bottom > innerHeight)) scrollTo(0, scrollY + box.top - innerHeight * 0.4);
        else scrollTo(0, 0);
    });
}

function route() {
    const code = decodeURIComponent(location.hash.slice(1));
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    if (Object.hasOwn(LANGUAGES, code)) openTrail(code, { push: false });
    else openHome(false);
}
addEventListener('popstate', route);

/* ---------- Início ---------- */

/*
 * Duas perguntas, em qualquer ordem: o nível e o idioma. Respondidas as duas, a história
 * começa. Quem não sabe o nível pode fazer o teste. O nível é de cada idioma, então quem volta
 * e toca num idioma novo responde só o nível dele; num já começado, a cidade abre a trilha.
 */
const cards = $('cards');
const levels = $('levels');
const choice = { code: null, accent: null, level: null };

setAccent(appData.accent);

/** O inglês abre a lista com dois cartões, um por país; os outros idiomas têm um. */
const CITIES = Object.keys(LANGUAGES).flatMap((code) => (code === 'en' ? Object.keys(ACCENTS).map((accent) => ({ code, accent })) : [{ code }]));

CITIES.forEach(({ code, accent }) => {
    const info = { ...LANGUAGES[code], ...ACCENTS[accent] };
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'language-card';
    card.dataset.lang = code;
    if (accent) card.dataset.accent = accent;
    card.innerHTML = `
        <span class="card-art">${place(info.mark || code)}</span>
        <span class="card-text"><strong>${LANGUAGES[code].pt}</strong><small ${accent ? '' : `lang="${info.voice}"`}>${accent ? info.pt : info.name}</small></span>
        <span class="card-progress" hidden><i></i></span>`;
    const look = () => showCity(info.mark || code);
    card.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') look(); });
    card.addEventListener('focus', look);
    card.addEventListener('click', () => {
        if (accent) chooseAccent(accent);
        if (isStarted(code)) {
            audio.travel();
            cards.querySelectorAll('.language-card').forEach((c) => c.classList.toggle('going', c === card));
            openTrail(code);
            return;
        }
        Object.assign(choice, { code, accent });
        look();
        if (choice.level) { begin(); return; }
        audio.click();
        if (audio.enabled) speech.speak(LANGUAGES[code].hello, LANGUAGES[code].voice);
        paintChoice(levels);
        levels.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'nearest' });
    });
    cards.append(card);
});

const levelButtons = (current) => Object.entries(PROFILES).map(([id, { name, text, mood }]) => `
    <button type="button" class="key level" data-level="${id}" aria-pressed="${id === current}">${mascot(mood)}<span><b>${name}</b><small>${text}</small></span></button>`).join('');

levels.innerHTML = `${levelButtons()}<button type="button" class="probe-link" data-level="test" aria-pressed="false">${icon('target', 20)}<span>Não sei: fazer um teste rápido</span></button>`;
levels.addEventListener('click', (ev) => {
    const id = ev.target.closest('[data-level]')?.dataset.level;
    if (!id) return;
    if (choice.code && isStarted(choice.code)) {
        if (id === 'test') { openTest(choice.code); return; }
        audio.click();
        setLevel(choice.code, id);
        renderHome();
        return;
    }
    choice.level = id;
    if (choice.code) { begin(); return; }
    audio.click();
    appData.level = id === 'test' ? null : id;
    saveData();
    paintChoice(cards);
});

function begin() {
    const { code, level } = choice;
    audio.travel();
    appData.level = null;
    if (level === 'test') { openTest(code); return; }
    setLevel(code, level);
    openNext(code);
}

async function openTest(code) {
    if (!await load(code)) return;
    if (!isStarted(code)) setLevel(code, 'basico');
    enter(code);
    startMode('placement');
}

/** Atualiza as duas perguntas. `ask` é a que falta responder: as opções dela dão um pulo. */
function paintChoice(ask) {
    const { code, accent } = choice;
    const back = !!code && isStarted(code);
    const level = back ? levelOf(code) : choice.level;
    const name = code && LANGUAGES[code].pt.toLowerCase();
    const question = (id, number, text, done, now) => {
        $(id).innerHTML = `${back ? '' : `<i>${done ? icon('check', 16) : number}</i>`}<span>${text}</span>`;
        $(id).classList.toggle('now', now && !back);
    };
    question('level-title', 1, back ? `Seu nível em ${name}` : code ? `Qual é o seu nível em ${name}?` : 'Qual é o seu nível?', !!level, !level);
    question('cards-title', 2, back ? 'Trocar de idioma' : 'O que você quer aprender?', !!code, !!level);
    $('home').classList.toggle('back', back);
    levels.querySelectorAll('[data-level]').forEach((btn) => btn.setAttribute('aria-pressed', btn.dataset.level === level));
    cards.querySelectorAll('.language-card').forEach((card) => card.setAttribute('aria-pressed', card.dataset.lang === code && (card.dataset.accent || null) === (accent || null)));
    if (ask && !calm()) [...ask.children].forEach((el, i) => el.animate([{ transform: 'none' }, { transform: 'translateY(-7px) scale(1.03)' }, { transform: 'none' }], { duration: 380, delay: i * 45, easing: 'cubic-bezier(.3,1.5,.5,1)' }));
}

function chooseAccent(accent) {
    appData.accent = accent;
    setAccent(accent);
    saveData();
}

/** A janela do trem mostra a cidade do idioma em foco. */
function showCity(name) {
    if (hero.dataset.city === name) return;
    hero.dataset.city = name;
    const old = hero.querySelector('.mark');
    if (!old) {
        hero.innerHTML = scene('train', name, true);
        hero.insertAdjacentHTML('afterend', '<span class="hero-say" aria-hidden="true"></span>');
        hero.querySelector('.world').insertAdjacentHTML('beforeend', '<image class="hero-toco" href="assets/toco/happy.webp" x="118" y="206" width="156" height="156"/>');
        hero.querySelectorAll('.layer').forEach((el) => el.style.setProperty('--d', el.dataset.depth));
        return;
    }
    greet(helloIn(name), 'happy');
    old.setAttribute('href', `assets/city/${name}.webp`);
    if (!calm()) old.animate([{ transform: 'translateX(90px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)' });
}

/* Toco na entrada: cumprimenta no idioma em foco e, a cada toque, muda de humor e de idioma. */
const HELLOS = CITIES.map(({ code, accent }) => ({ code, city: (accent && ACCENTS[accent].mark) || code }));
const HUMORS = ['happy', 'cool', 'think'];
const helloIn = (city) => LANGUAGES[HELLOS.find((h) => h.city === city).code].hello;
let pokes = 0;
let quiet;

function greet(text, mood) {
    const toco = hero.querySelector('.hero-toco');
    const bubble = hero.nextElementSibling;
    const [frame, spot] = [hero.parentElement, toco].map((el) => el.getBoundingClientRect());
    bubble.style.left = `${spot.left + spot.width / 2 - frame.left}px`;
    bubble.style.top = `${spot.top - frame.top}px`;
    toco.setAttribute('href', `assets/toco/${mood}.webp`);
    bubble.textContent = text;
    bubble.classList.add('on');
    clearTimeout(quiet);
    quiet = setTimeout(() => {
        bubble.classList.remove('on');
        toco.setAttribute('href', 'assets/toco/happy.webp');
    }, 2200);
    if (calm()) return;
    toco.animate([{ transform: 'none' }, { transform: 'scale(1.1, .86)' }, { transform: 'translateY(-22px) rotate(-6deg) scale(.97, 1.05)' }, { transform: 'scale(1.05, .95)' }, { transform: 'none' }], { duration: 620, easing: 'ease-out' });
}

hero.addEventListener('pointermove', (ev) => {
    if (calm() || ev.pointerType !== 'mouse') return;
    const box = hero.getBoundingClientRect();
    hero.style.setProperty('--px', ((ev.clientX - box.left) / box.width * 2 - 1).toFixed(2));
    hero.style.setProperty('--py', ((ev.clientY - box.top) / box.height * 2 - 1).toFixed(2));
}, { passive: true });

hero.addEventListener('click', (ev) => {
    if (ev.target.closest('.hero-toco')) {
        const { code } = HELLOS[++pokes % HELLOS.length];
        audio.pop(pokes % 6);
        greet(LANGUAGES[code].hello, HUMORS[pokes % HUMORS.length]);
        if (audio.enabled) speech.speak(LANGUAGES[code].hello, LANGUAGES[code].voice);
        return;
    }
    if (!ev.target.closest('.key-item')) return;
    audio.pop(3);
    if (choice.code && isStarted(choice.code)) $('practice-again').click();
    else paintChoice(choice.level ? cards : levels);
});

function weekDots() {
    const labels = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    let html = '';
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const active = (appData.daily.history[formatLocalDate(d)] || 0) > 0;
        html += `<span class="day${active ? ' on' : ''}${i ? '' : ' today'}"><i>${active ? icon('check', 16) : ''}</i>${labels[d.getDay()]}</span>`;
    }
    return `<div class="week" role="img" aria-label="Dias praticados na última semana">${html}</div>`;
}

function goalMeter() {
    const goal = appData.daily.goalXp;
    const today = appData.daily.history[todayStr()] || 0;
    const pct = Math.min(1, today / goal);
    return `<div class="goal${pct >= 1 ? ' full' : ''}">
        <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"/><circle cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${pct * 100} 100"/></svg>
        <span><b>${today}<small>/${goal} XP</small></b>${pct >= 1 ? 'Meta de hoje batida' : 'Meta de hoje'}</span></div>`;
}

function streakBadge() {
    const days = getEffectiveStreak();
    const today = !!appData.daily.history[todayStr()];
    return `<div class="streak${today ? ' lit' : ''}">${art('flame')}<span><b>${days} ${days === 1 ? 'dia' : 'dias'}</b>${today ? 'de sequência' : 'pratique hoje para manter'}</span></div>`;
}

const stepName = ({ kind, unit, title }) => (['story', 'exam'].includes(kind) ? title : `${unit.title}: ${title}`);

function renderHome() {
    const last = appData.lastLanguage;
    const code = last && isStarted(last) ? last : null;
    Object.assign(choice, { code, accent: code === 'en' ? appData.accent : null, level: code ? null : appData.level });

    const practiced = !!appData.daily.lastDate;
    $('daily').hidden = !practiced;
    if (practiced) $('daily').innerHTML = streakBadge() + goalMeter();

    $('practice-again').hidden = !code;
    if (code) {
        const name = LANGUAGES[code].pt.toLowerCase();
        $('home-title').textContent = 'Bom ver você de novo';
        $('home-lead').textContent = 'Seu próximo passo';
        $('practice-again').dataset.lang = code;
        $('practice-again').textContent = `Continuar ${name}`;
        // O nome do próximo passo entra quando o curso chega; o botão já funciona antes.
        openCourse(code).then(() => {
            if (choice.code !== code || !isStarted(code)) return;
            const { current } = buildPath(code);
            $('home-title').textContent = current ? stepName(current) : `${PROFILES[levelOf(code)].name} completo!`;
            if (!current) $('home-lead').textContent = 'Agora é manter a memória em dia.';
        }, () => {});
    }
    cards.querySelectorAll('.language-card').forEach((card) => {
        const { lang: id, accent } = card.dataset;
        const part = accent && accent !== appData.accent ? 0 : levelProgress(id, levelOf(id));
        const meter = card.querySelector('.card-progress');
        card.classList.remove('going');
        meter.hidden = !part;
        meter.firstElementChild.style.width = `${part * 100}%`;
    });
    paintChoice();
    showCity(mark(code || 'en'));
}

$('practice-again').addEventListener('click', () => {
    audio.travel();
    openNext(appData.lastLanguage);
});

/* ---------- Trilha ---------- */

const levelIds = Object.keys(PROFILES);
const percent = (part) => `${Math.round(part * 100)}%`;

function renderTicket(path) {
    const info = LANGUAGES[lang];
    const data = appData.languages[lang] || {};
    const words = course(lang).levels[path.level];
    const seen = words.filter((l) => isSeen(lang, l)).length;
    const memory = Math.round(mastery(lang, words) * 100);
    const due = dueLessons(lang).length;
    const ticket = $('ticket');
    ticket.innerHTML = `
        <div class="ticket-top">
            <button type="button" class="round" id="btn-back-lang" aria-label="Trocar de idioma">${icon('back')}</button>
            <div class="ticket-art">${place(mark(lang))}</div>
            <button type="button" class="round tune-open" id="tune-open" aria-haspopup="dialog" aria-label="Ajustes do idioma">${icon('tune', 22)}</button>
            <div class="ticket-name"><strong lang="${info.voice}">${info.name}</strong><span>${info.city}</span></div>
            <div class="ticket-level"><b>${seen}/${words.length} palavras</b><div class="bar" role="img" aria-label="Memória do nível em ${memory}%"><i style="width:${Math.max(4, memory)}%"></i></div></div>
        </div>
        <div class="modes">
            <button type="button" class="key mode" data-mode="review">${art('brain')}<b>Revisar</b><small>${due ? `${due} na fila` : 'em dia'}</small></button>
            <button type="button" class="key mode" data-mode="speak">${art('mic')}<b>Falar</b><small>6 frases</small></button>
            <button type="button" class="key mode" data-mode="burst">${art('bubbles')}<b>Estouro</b><small>${data.burstBest ? `recorde ${data.burstBest}` : '45 segundos'}</small></button>
        </div>
        <div class="ticket-daily" ${appData.daily.lastDate ? '' : 'hidden'}>${streakBadge()}${goalMeter()}${weekDots()}</div>`;
    ticket.querySelector('[data-mode="review"]').classList.toggle('due', due > 0);
    ticket.querySelector('#btn-back-lang').onclick = () => { audio.click(); openHome(); };
    ticket.querySelector('#tune-open').onclick = () => { audio.click(); openTune(); };
    ticket.querySelector('.modes').onclick = (ev) => {
        const mode = ev.target.closest('[data-mode]')?.dataset.mode;
        if (mode) startMode(mode);
    };
}

/* Ajustes do idioma: país do inglês e o teste de nível. */
const tune = $('tune');

const pickRow = (title, name, options, current) => `<h3>${title}</h3><div class="pick" role="group" aria-label="${title}">${options.map(([id, text]) => `<button type="button" data-${name}="${id}" aria-pressed="${id === current}">${text}</button>`).join('')}</div>`;

function openTune() {
    $('tune-title').textContent = `Ajustes de ${LANGUAGES[lang].pt.toLowerCase()}`;
    $('tune-body').innerHTML = `
        ${lang === 'en' ? pickRow('Inglês de onde?', 'accent', Object.entries(ACCENTS).map(([id, a]) => [id, a.pt]), appData.accent) : ''}
        <button type="button" class="key probe">${art('target')}<span><b>Testar meu nível</b><small>Até 12 perguntas, sem perder nada</small></span>${icon('next', 22)}</button>`;
    tune.showModal();
}

$('tune-body').addEventListener('click', (ev) => {
    const { accent } = ev.target.closest('button')?.dataset || {};
    if (ev.target.closest('.probe')) {
        tune.close();
        startMode('placement');
        return;
    }
    if (!accent) return;
    audio.click();
    chooseAccent(accent);
    document.body.dataset.accent = accent;
    speech.speak(LANGUAGES.en.hello, LANGUAGES.en.voice);
    tune.close();
    openCourse(lang).then(() => {
        renderTrail();
        $('tune-open').focus({ preventScroll: true });
    });
});

function startMode(mode) {
    if (mode === 'review' && !seenLessons(lang).length) {
        toast(art('brain'), 'Nada para revisar ainda', 'Faça a primeira aula e volte aqui.');
        return;
    }
    if (mode === 'speak' && !mic.supported) {
        toast(art('mic'), 'Seu navegador não transcreve voz', 'Abra no Chrome, no Edge ou no Safari para falar.');
        return;
    }
    audio.click();
    if (mode === 'burst') { show('burst'); startBurst({ lang, finish }); }
    else { show('lesson'); startLesson({ lang, mode, finish }); }
}

/** Frase usada na história, com o som para repetir em voz alta. */
function phraseRow({ text, pt }) {
    const row = document.createElement('li');
    row.append(foreign(text, lang), Object.assign(document.createElement('small'), { textContent: pt }));
    if (speech.canSpeak(LANGUAGES[lang].voice)) row.append(playButton(text));
    return row;
}

function playButton(text) {
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'round';
    play.setAttribute('aria-label', `Ouvir ${text}`);
    play.innerHTML = icon('speaker', 20);
    play.onclick = () => speech.speak(text, LANGUAGES[lang].voice);
    return play;
}

function wordRow(lesson, missed = false) {
    const row = document.createElement('li');
    const box = wordInfo(lang, lesson.word)?.box || 0;
    row.innerHTML = `${lesson.art ? `<span class="tile">${art(lesson.art)}</span>` : ''}<span class="word-text"></span><span class="strength" role="img" aria-label="Memória ${box} de ${MAX_BOX}">${'<i></i>'.repeat(MAX_BOX)}</span>`;
    row.querySelectorAll('.strength i').forEach((bar, i) => bar.classList.toggle('on', i < box));
    const text = row.querySelector('.word-text');
    text.append(foreign(shown(lesson), lang), Object.assign(document.createElement('small'), { textContent: lesson.translation + (missed ? ' · treinar' : '') }));
    row.classList.toggle('missed', missed);
    if (speech.canSpeak(LANGUAGES[lang].voice)) row.append(playButton(shown(lesson)));
    return row;
}

function renderLevels(level) {
    $('level-tabs').innerHTML = levelIds.map((id) => {
        const part = levelProgress(lang, id);
        return `<button type="button" data-level="${id}" aria-pressed="${id === level}"><b>${PROFILES[id].name}</b><small>${part ? percent(part) : `${wordTotal(id)} palavras`}</small></button>`;
    }).join('');
}
$('level-tabs').addEventListener('click', (ev) => {
    const id = ev.target.closest('[data-level]')?.dataset.level;
    if (!id || id === levelOf(lang)) return;
    audio.click();
    setLevel(lang, id);
    renderTrail();
    $('level-tabs').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
});

/** Só a unidade da vez fica aberta. O conteúdo das outras é montado quando alguém abre. */
function renderTrail(from = null) {
    const course = buildPath(lang);
    renderTicket(course);
    renderLevels(course.level);
    const path = $('path');
    const here = course.current?.unit || (course.current ? null : course.units[0]);
    path.replaceChildren(...course.units.map((unit) => unitCard(unit, course.current, unit.id === here?.id)), examCard(course));
    const now = path.querySelector('.now');
    if (from && now && !calm()) now.animate([{ transform: 'translateY(18px)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 200, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'backwards' });
}

function unitCard(unit, current, open) {
    const main = unit.steps.filter((s) => s.kind !== 'test');
    const done = main.filter((s) => s.done).length;
    const details = document.createElement('details');
    details.className = 'unit';
    details.name = 'unit';
    details.dataset.unit = unit.id;
    details.dataset.tone = unit.index % 6;
    details.classList.toggle('complete', done === main.length);
    details.innerHTML = `
        <summary>
            <span class="unit-mark" style="--part:${done / main.length}"><i>${done === main.length ? icon('check', 24) : unit.index + 1}</i></span>
            <span class="unit-name"><strong>${unit.title}</strong><small>${unit.goal}</small></span>
            ${icon('down', 24)}
        </summary>
        <div class="unit-body"></div>`;
    const body = details.querySelector('.unit-body');
    const fill = () => {
        if (body.childElementCount) return;
        body.append(guideButton(unit), ...unit.steps.map((step) => (step.kind === 'story' ? chapterCard(step, step === current) : stepRow(step, step === current))));
    };
    details.addEventListener('toggle', () => { if (details.open) fill(); });
    if (open) { fill(); details.open = true; }
    return details;
}

/** Guia da unidade: as três regras e as doze palavras, para consultar quando quiser. */
function guideButton(unit) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'guide';
    btn.innerHTML = `${icon('book', 22)}<span>Guia da unidade</span><small>3 regras, ${unit.items.length} palavras</small>`;
    btn.onclick = () => {
        audio.click();
        $('tip-title').textContent = unit.title;
        const words = document.createElement('ul');
        words.className = 'words';
        words.append(...unit.items.map((l) => wordRow(l)));
        $('tip-body').replaceChildren(...unit.lessons.map((lesson) => tipCard(lesson, lang)), words);
        $('tip').showModal();
        $('tip').scrollTop = 0;
    };
    return btn;
}

/** Tempo que falta, em palavras curtas. */
function waitText(ms) {
    const hours = Math.ceil(ms / 3600e3);
    if (hours < 24) return `${hours} h`;
    const days = Math.round(hours / 24);
    return days === 1 ? '1 dia' : `${days} dias`;
}

function memoryPips(step) {
    const { level } = stepLevel(lang, step.items);
    return `<span class="pips" role="img" aria-label="Memória: ${LEVELS[Math.max(0, level - 1)].name}">${LEVELS.map((l, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>`;
}

const statusOf = (step) => (step.done ? ', concluído' : step.open ? '' : ', bloqueado');
const STEP_ICON = { burst: 'burst', test: 'target', exam: 'cap' };
const testText = ({ size, hearts }) => `${size} questões, ${hearts} vidas`;

function stepRow(step, current) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.step = step.id;
    btn.className = `step ${step.kind}`;
    btn.classList.toggle('now', current);
    btn.classList.toggle('done', step.done);
    btn.classList.toggle('shut', !step.open);
    const mark = step.done ? 'check' : !step.open ? 'lock' : STEP_ICON[step.kind] || 'star';
    const text = step.kind === 'lesson' ? step.items.map(shown).join(', ') : step.kind === 'burst' ? '45 segundos contra o relógio' : step.skips ? 'Já sabe? Passe e pule as aulas' : testText(TESTS.test);
    btn.innerHTML = `<span class="step-mark">${icon(mark, 26)}</span><span class="step-text"><strong>${step.title}</strong><small></small></span>${current ? '<em>Começar</em>' : step.kind === 'lesson' && step.done ? memoryPips(step) : ''}`;
    const small = btn.querySelector('small');
    small.textContent = text;
    if (step.kind === 'lesson') small.lang = LANGUAGES[lang].voice;
    btn.setAttribute('aria-label', `${step.unit.title}, ${step.title}${statusOf(step)}`);
    btn.onclick = () => openStep(step, btn);
    return btn;
}

function chapterCard(step, current) {
    const { scene: name } = CHAPTERS[step.chapter];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.step = step.id;
    btn.className = 'chapter';
    btn.classList.toggle('now', current);
    btn.classList.toggle('done', step.done);
    btn.classList.toggle('shut', !step.open);
    const label = step.chapter ? `Capítulo ${step.chapter}` : 'Prólogo';
    btn.innerHTML = `<span class="chapter-art">${scene(name, mark(lang), true)}</span>
        <span class="chapter-text"><small>${label}</small><strong>${step.title}</strong><em>${!step.open ? `${icon('lock', 18)}Depois das aulas` : step.done ? `${icon('check', 18)}Rever a cena` : `${icon('next', 18)}Entrar na cena`}</em></span>`;
    btn.setAttribute('aria-label', `${label}, ${step.title}${statusOf(step)}`);
    btn.onclick = () => openStep(step, btn);
    return btn;
}

/** Fim do nível: a prova final e, depois dela, o convite para o nível seguinte. */
function examCard({ exam, level, current }) {
    const next = levelIds[levelIds.indexOf(level) + 1];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.step = exam.id;
    btn.className = 'exam';
    btn.classList.toggle('now', exam === current);
    btn.classList.toggle('done', exam.done);
    btn.classList.toggle('shut', !exam.open);
    btn.innerHTML = `${art(exam.done ? 'trophy' : 'cap')}<span><strong>${exam.done ? `${PROFILES[level].name} concluído` : exam.title}</strong><small>${exam.done ? (next ? `Pronto para o ${PROFILES[next].name}` : 'Você chegou ao fim da trilha') : exam.open ? testText(TESTS.exam) : 'Abre com todas as aulas do nível'}</small></span>`;
    btn.setAttribute('aria-label', `${exam.title}${statusOf(exam)}`);
    btn.onclick = () => openStep(exam, btn);
    return btn;
}

function openStep(step, btn) {
    if (!step.open) {
        audio.soft();
        btn.classList.remove('shake');
        void btn.offsetWidth;
        btn.classList.add('shake');
        const text = step.kind === 'lesson' ? 'Termine a aula anterior ou passe na prova da unidade.' : step.kind === 'exam' ? 'Conclua as aulas ou passe na prova de cada unidade.' : 'Faça as três aulas da unidade primeiro. Elas têm as palavras que você vai usar.';
        toast(art('lock'), 'Ainda não', text);
        return;
    }
    audio.click();
    const options = { lang, step, mode: step.kind, finish };
    if (step.kind === 'story') { show('story'); startStory(options); }
    else if (step.kind === 'burst') { show('burst'); startBurst(options); }
    else { show('lesson'); startLesson(options); }
}

/* ---------- Resultado ---------- */

const RESULT_TITLES = {
    lesson: ['Aula concluída!', 'Quatro palavras novas e uma regra a mais na bagagem.'],
    test: ['Unidade dominada!', 'Você provou que sabe usar o que aprendeu aqui.'],
    exam: ['Nível concluído!', 'Tudo o que este nível ensina, você mostrou que sabe.'],
    review: ['Memória em dia!', 'Revisar na hora certa é o que faz a palavra ficar.'],
    speak: ['Voz aquecida!', 'Falar em voz alta é metade do caminho.'],
    story: ['Fim do capítulo', ''],
    burst: ['Tempo!', 'Cada estouro deixa a leitura mais rápida.']
};

function finish(result) {
    const { won, kind, step } = result;
    if (won && step) completeNode(lang, step);
    const [title, text] = kind === 'placement' ? [`Seu nível: ${PROFILES[levelOf(lang)].name}`, '']
        : won ? RESULT_TITLES[kind]
        : kind === 'burst' ? ['Quase lá!', 'Cinco acertos já concluem o desafio.']
        : TESTS[kind] ? ['Ainda não foi', 'Reveja abaixo o que escapou, faça as aulas e tente de novo.'] : ['As vidas acabaram', 'Errar faz parte. O que você errou volta primeiro na próxima.'];
    const tiles = kind === 'placement' ? [] : [`<div class="tile-stat xp">${art('star')}<b data-count="${result.xp}">${result.xp}</b><span>XP</span></div>`];
    if (kind === 'burst') tiles.unshift(`<div class="tile-stat score">${art('bubbles')}<b data-count="${result.score}">${result.score}</b><span>${result.record && result.score ? 'novo recorde' : 'pontos'}</span></div>`);
    if (result.accuracy !== null) tiles.push(`<div class="tile-stat hit">${art('target')}<b data-count="${result.accuracy}" data-suffix="%">${result.accuracy}%</b><span>de primeira</span></div>`);
    if (result.combo) tiles.push(`<div class="tile-stat combo-stat">${art('flame')}<b data-count="${result.combo}">${result.combo}</b><span>seguidas</span></div>`);

    const root = $('result');
    root.innerHTML = `
        <div class="result-card">
            ${kind === 'story' ? `<div class="result-scene">${scene(CHAPTERS[step.chapter].scene, mark(lang), true)}</div>` : `<div class="result-toco">${mascot(won ? 'happy' : 'sad')}</div>`}
            <h2>${result.perfect ? 'Sem nenhum erro!' : title}</h2>
            <p>${result.hook || (kind === 'lesson' && won && !result.news ? 'Voltar depois de um tempo é o que faz a palavra ficar.' : text)}${won && ['lesson', 'review'].includes(kind) && nextReview(lang) ? ` Próxima revisão em ${waitText(nextReview(lang))}.` : ''}</p>
            <div class="tiles">${tiles.join('')}</div>
            <ul class="phrases" ${result.phrases?.length ? '' : 'hidden'}></ul>
            <div class="result-week" ${kind === 'placement' ? 'hidden' : ''}>${streakBadge()}${weekDots()}</div>
            <details class="review-words" ${result.words.length ? '' : 'hidden'}><summary>${icon('book', 24)}<span><strong>Rever palavras</strong></span><em>${result.words.length}</em></summary><ul class="words"></ul></details>
            <div class="result-actions">
                <button type="button" class="btn" id="onward"></button>
                <button type="button" class="btn ghost" id="again">${won ? 'Jogar de novo' : 'Tentar de novo'}</button>
                <button type="button" class="btn ghost" id="continue">Voltar à trilha</button>
            </div>
        </div>`;
    root.querySelector('.words').append(...result.words.map(({ lesson, missed }) => (lesson.phrase ? phraseRow({ text: lesson.sentence, pt: lesson.translation }) : wordRow(lesson, missed))));
    root.querySelector('.phrases').append(...(result.phrases || []).map(phraseRow));
    const again = $('again');
    // Repetir faz sentido no jogo e depois de perder; numa lição vencida, o próximo passo é a trilha.
    again.hidden = won && !['burst', 'speak'].includes(kind);
    again.onclick = () => {
        audio.click();
        if (kind === 'burst') { show('burst'); startBurst({ lang, step, finish }); }
        else { show('lesson'); startLesson({ lang, step, mode: kind, finish }); }
    };
    // Quem deixou o caderno no trem segue para outra cidade.
    if (result.travel) $('continue').textContent = 'Escolher outra cidade';
    $('continue').onclick = () => {
        audio.click();
        if (result.travel) openHome();
        else openTrail(lang, { push: false, from: won ? step?.id : null });
    };
    // Em destaque, o que vem depois: o próximo passo, outra tentativa ou, sem nenhum dos dois, a trilha.
    const { current, level } = buildPath(lang);
    const above = current ? null : levelIds[levelIds.indexOf(level) + 1];
    const onward = $('onward');
    onward.hidden = !won || !(current || above) || !!result.travel;
    onward.textContent = kind === 'placement' ? 'Começar por aqui' : current ? `Próximo: ${current.title}` : above ? `Ir para o ${PROFILES[above].name}` : '';
    onward.onclick = () => {
        if (current) { openStep(current); return; }
        audio.travel();
        setLevel(lang, above);
        openTrail(lang, { push: false });
    };
    const main = won ? (onward.hidden ? $('continue') : onward) : again;
    main.classList.remove('ghost');
    main.parentElement.prepend(main);

    stopAll();
    show('result');
    scrollTo(0, 0);
    root.querySelectorAll('[data-count]').forEach((el) => countUp(el, Number(el.dataset.count), el.dataset.suffix || ''));
    root.classList.toggle('cheers', won);
    if (won) audio.win();
    const fresh = unlockAchievements({ perfect: result.perfect, combo: result.combo });
    root.querySelector('.tiles').insertAdjacentHTML('afterend', fresh.map((a) => `<p class="prize"><span class="toast-icon">${art(a.art)}</span><span><strong>${a.title}</strong>${a.desc}</span></p>`).join(''));
    main.focus({ preventScroll: true });
}

/* ---------- Conquistas, avisos e som ---------- */

function toast(mark, title, text) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span class="toast-icon">${mark}</span><span><strong>${title}</strong>${text}</span>`;
    $('toasts').replaceChildren(...[...$('toasts').children].slice(-1), el);
    setTimeout(() => el.remove(), 3600);
}

$('trophies').innerHTML = icon('trophy');
$('trophies').addEventListener('click', () => {
    audio.click();
    $('badges').innerHTML = ACHIEVEMENTS.map((a) => {
        const has = appData.achievements.includes(a.id);
        return `<div class="badge${has ? ' on' : ''}"><span>${art(has ? a.art : 'lock')}</span><strong>${a.title}</strong><small>${a.desc}</small></div>`;
    }).join('');
    $('achievements').showModal();
});

[$('achievements'), tune, $('tip')].forEach((dialog) => {
    dialog.querySelector('[data-close]').innerHTML = icon('close');
    dialog.addEventListener('click', (ev) => {
        if (ev.target === dialog || ev.target.closest('[data-close]')) dialog.close();
    });
});

function syncSound() {
    const btn = $('sound');
    btn.innerHTML = icon(audio.enabled ? 'speaker' : 'mute');
    btn.setAttribute('aria-pressed', audio.enabled);
    btn.title = audio.enabled ? 'Som ligado' : 'Som desligado';
}
$('sound').addEventListener('click', () => {
    audio.toggle();
    if (audio.enabled) audio.step(2);
    syncSound();
});
syncSound();

/* ---------- Sair no meio ---------- */

leave.querySelector('.modal-toco').innerHTML = mascot('sad');
document.querySelectorAll('.quit').forEach((btn) => {
    btn.innerHTML = icon('close');
    btn.addEventListener('click', () => {
        const started = session ? session.xp || session.mistakes : currentStory() ? currentStory().xp : game?.hits;
        if (started) leave.showModal();
        else openTrail(lang, { push: false });
    });
});
leave.querySelector('[data-stay]').addEventListener('click', () => leave.close());
leave.querySelector('[data-leave]').addEventListener('click', () => {
    leave.close();
    openTrail(lang, { push: false });
});

document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (['lesson', 'story', 'burst'].includes(screen)) $(screen).querySelector('.quit').click();
    else if (screen === 'trail') openHome();
});

// Aba oculta: a voz para (não fala sozinha em segundo plano).
// Fora da entrada, tocar no Toco também faz ele reagir.
document.addEventListener('click', (ev) => {
    const toco = ev.target.closest('.stage-toco .toco, .result-toco .toco, .modal-toco .toco');
    if (toco) poke(toco);
});

document.addEventListener('visibilitychange', () => { if (document.hidden) { speech.stop(); audio.hush(); } });

document.addEventListener('click', () => {
    audio.init();
    speech.unlock();
}, { once: true, capture: true });

renderHome();
if (Object.hasOwn(LANGUAGES, location.hash.slice(1))) {
    // Endereço direto de um idioma: a página inicial não pisca enquanto o curso baixa.
    $('home').hidden = true;
    route();
}
unlockAchievements();

window.__lab = {
    get screen() { return screen; }, get session() { return session; }, get game() { return game; }, get story() { return currentStory(); },
    path: () => buildPath(lang), course: () => course(lang), openStep, startMode, getLangData, units: UNITS
};
