import { ACCENTS, CHAPTERS, LANGUAGES, course, openCourse, setAccent } from './lessons.js';
import { UNITS } from './course.js';
import { art, icon, place } from './art.js';
import { flash, mascot, poke, seat } from './toco.js';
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
const heroToco = seat($('hero-toco').firstElementChild, 'idle', 'show');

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
async function load(code, onError) {
    const mine = ++visit;
    try {
        await openCourse(code);
    } catch (e) {
        console.warn('Could not load the course', e);
        if (mine === visit) {
            onError?.();
            toast(art('globe'), 'Não deu para baixar o idioma', 'Confira a conexão.');
        }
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
    if (!await load(code, () => {
        cards.querySelector('.going')?.classList.remove('going');
        if (!lang) openHome(false);
    })) return;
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

function languageFromHash() {
    try {
        const code = decodeURIComponent(location.hash.slice(1));
        return Object.hasOwn(LANGUAGES, code) ? code : null;
    } catch {
        return null;
    }
}

function route() {
    const code = languageFromHash();
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    if (code) openTrail(code, { push: false });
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
const percent = (part) => `${Math.round(part * 100)}%`;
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

/** Um botão por nível. Com `lang` aberto, mostra também quanto do nível já foi. */
const levelButtons = (current, code) => Object.entries(PROFILES).map(([id, { name, mood }]) => `
    <button type="button" class="key level" data-level="${id}" aria-pressed="${id === current}"><span class="face-of">${mascot(mood)}</span><b>${name}</b>${code ? `<span class="bar" role="img" aria-label="${percent(levelProgress(code, id))} concluído"><i style="width:${percent(levelProgress(code, id))}"></i></span>` : ''}</button>`).join('');

levels.innerHTML = `${levelButtons()}<button type="button" class="probe-link" data-level="test" aria-pressed="false">${icon('target', 20)}<span>Não sei meu nível</span></button>`;
levels.addEventListener('click', (ev) => {
    const id = ev.target.closest('[data-level]')?.dataset.level;
    if (!id) return;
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
    // O nível de quem já começou muda na trilha, nos ajustes do idioma.
    levels.hidden = $('level-title').hidden = back;
    $('daily').hidden = !back || !appData.daily.lastDate;
    question('level-title', 1, code ? `Qual é o seu nível em ${name}?` : 'Qual é o seu nível?', !!level, !level);
    question('cards-title', 2, back ? 'Idiomas' : 'O que você quer aprender?', !!code, !!level);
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
    const bubble = $('hero-say');
    bubble.textContent = text;
    bubble.classList.add('on');
    clearTimeout(quiet);
    quiet = setTimeout(() => bubble.classList.remove('on'), 2200);
    flash(heroToco, mood, 2.2);
}

$('hero-toco').addEventListener('click', () => {
    const { code } = HELLOS[++pokes % HELLOS.length];
    audio.pop(pokes % 6);
    greet(LANGUAGES[code].hello, HUMORS[pokes % HUMORS.length]);
    if (audio.enabled) speech.speak(LANGUAGES[code].hello, LANGUAGES[code].voice);
});

hero.addEventListener('pointermove', (ev) => {
    if (calm() || ev.pointerType !== 'mouse') return;
    const box = hero.getBoundingClientRect();
    hero.style.setProperty('--px', ((ev.clientX - box.left) / box.width * 2 - 1).toFixed(2));
    hero.style.setProperty('--py', ((ev.clientY - box.top) / box.height * 2 - 1).toFixed(2));
}, { passive: true });

hero.addEventListener('click', (ev) => {
    if (!ev.target.closest('.key-item')) return;
    audio.pop(3);
    if (choice.code && isStarted(choice.code)) $('practice-again').click();
    else paintChoice(choice.level ? cards : levels);
});

/* ---------- Widgets do dia ---------- */

/** Anel de progresso, de 0 a 1, com o que vier dentro. */
const ring = (part, inside) => `<span class="ring${part >= 1 ? ' full' : ''}"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16"/>${part ? `<circle cx="18" cy="18" r="16" pathLength="100" stroke-dasharray="${part * 100} 100"/>` : ''}</svg>${inside}</span>`;

const xpOn = (date) => appData.daily.history[formatLocalDate(date)] || 0;

/** Sete barras: a altura é o XP do dia, e a barra cheia é a meta. */
function weekChart() {
    let active = 0;
    const days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - 6 + i);
        const xp = xpOn(d);
        if (xp) active++;
        const part = Math.min(1, xp / appData.daily.goalXp);
        return `<span class="day${i === 6 ? ' today' : ''}" title="${xp} XP"><i><b style="height:${xp ? Math.max(18, part * 100) : 0}%"></b></i>${'DSTQQSS'[d.getDay()]}</span>`;
    });
    return `<div class="week" role="img" aria-label="${active} de 7 dias praticados na última semana">${days.join('')}</div>`;
}

function goalRing() {
    const goal = appData.daily.goalXp;
    const today = xpOn(new Date());
    return `<div class="goal" role="img" aria-label="${today} de ${goal} XP da meta de hoje">${ring(Math.min(1, today / goal), `<span><b>${today}</b><small>/${goal} XP</small></span>`)}</div>`;
}

function streakFlame() {
    const days = getEffectiveStreak();
    const today = xpOn(new Date()) > 0;
    return `<div class="streak${today ? ' lit' : ''}" role="img" aria-label="${days} ${days === 1 ? 'dia' : 'dias'} de sequência${today ? '' : ', pratique hoje para manter'}">${art('flame')}<span><b>${days}</b><small>${days === 1 ? 'dia' : 'dias'}</small></span></div>`;
}

const dailyWidget = () => `<div class="today-card">${streakFlame()}${weekChart()}${goalRing()}</div>`;

function renderHome() {
    const last = appData.lastLanguage;
    const code = last && isStarted(last) ? last : null;
    Object.assign(choice, { code, accent: code === 'en' ? appData.accent : null, level: code ? null : appData.level });

    $('daily').innerHTML = dailyWidget();

    $('practice-again').hidden = !code;
    if (code) {
        const name = LANGUAGES[code].pt.toLowerCase();
        $('home-title').textContent = 'Vamos lá?';
        $('home-lead').textContent = PROFILES[levelOf(code)].name;
        $('practice-again').dataset.lang = code;
        $('practice-again').textContent = `Continuar ${name}`;
        // O nome do próximo passo entra quando o curso chega; o botão já funciona antes.
        openCourse(code).then(() => {
            if (choice.code !== code || !isStarted(code)) return;
            const { current } = buildPath(code);
            $('home-title').textContent = current ? current.title : 'Nível completo!';
            if (current?.unit) $('home-lead').textContent = current.unit.title;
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

function renderTicket(path) {
    const info = LANGUAGES[lang];
    const words = course(lang).levels[path.level];
    const seen = words.filter((l) => isSeen(lang, l)).length;
    const memory = Math.round(mastery(lang, words) * 100);
    const due = dueLessons(lang).length;
    const ticket = $('ticket');
    ticket.innerHTML = `
        <div class="ticket-top">
            <button type="button" class="ticket-lang" id="btn-back-lang" aria-label="${info.pt}: trocar de idioma"><span class="ticket-art">${place(mark(lang))}</span><strong lang="${info.voice}">${info.name}</strong>${icon('down', 20)}</button>
            <button type="button" class="ticket-pill" id="tune-open" aria-haspopup="dialog" aria-label="Nível ${PROFILES[path.level].name}: ajustar">${PROFILES[path.level].name}${icon('down', 18)}</button>
            <div class="ticket-level" role="img" aria-label="${seen} de ${words.length} palavras vistas, memória em ${memory}%"><div class="bar"><i style="width:${Math.max(3, seen / words.length * 100)}%"></i></div><b>${seen}/${words.length}</b></div>
        </div>
        ${appData.daily.lastDate ? dailyWidget() : ''}
        <div class="modes">
            <button type="button" class="key mode" data-mode="review">${art('brain')}<b>Revisar</b>${due ? `<span class="count-badge" aria-label="${due} na fila">${due}</span>` : ''}</button>
            <button type="button" class="key mode" data-mode="speak">${art('mic')}<b>Falar</b></button>
            <button type="button" class="key mode" data-mode="burst">${art('bubbles')}<b>Estouro</b></button>
        </div>`;
    ticket.querySelector('#btn-back-lang').onclick = () => { audio.click(); openHome(); };
    ticket.querySelector('#tune-open').onclick = () => { audio.click(); openTune(); };
    ticket.querySelector('.modes').onclick = (ev) => {
        const mode = ev.target.closest('[data-mode]')?.dataset.mode;
        if (mode) startMode(mode);
    };
}

/* Ajustes do idioma: nível, país do inglês e o teste. */
const tune = $('tune');

const pickRow = (title, name, options, current) => `<div class="pick" role="group" aria-label="${title}">${options.map(([id, text]) => `<button type="button" data-${name}="${id}" aria-pressed="${id === current}">${text}</button>`).join('')}</div>`;

function openTune() {
    $('tune-title').textContent = LANGUAGES[lang].pt;
    $('tune-body').innerHTML = `
        <div class="levels" role="group" aria-label="Nível">${levelButtons(levelOf(lang), lang)}</div>
        ${lang === 'en' ? pickRow('Sotaque', 'accent', Object.entries(ACCENTS).map(([id, a]) => [id, a.pt]), appData.accent) : ''}
        <button type="button" class="key probe">${art('target')}<b>Testar meu nível</b>${icon('next', 22)}</button>`;
    tune.showModal();
}

$('tune-body').addEventListener('click', (ev) => {
    const { accent, level } = ev.target.closest('button')?.dataset || {};
    if (ev.target.closest('.probe')) {
        tune.close();
        startMode('placement');
        return;
    }
    if (level) {
        audio.click();
        tune.close();
        setLevel(lang, level);
        renderTrail();
        $('tune-open').focus({ preventScroll: true });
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
        toast(art('brain'), 'Nada para revisar ainda', 'Faça a primeira aula.');
        return;
    }
    if (mode === 'speak' && !mic.supported) {
        toast(art('mic'), 'Seu navegador não transcreve voz', 'Use Chrome, Edge ou Safari.');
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

/** Só a unidade da vez fica aberta. O conteúdo das outras é montado quando alguém abre. */
function renderTrail(from = null) {
    const course = buildPath(lang);
    renderTicket(course);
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
            <strong>${unit.title}</strong>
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
    btn.className = 'step guide';
    btn.innerHTML = `<span class="step-mark">${icon('book', 24)}</span><strong>Guia</strong>`;
    btn.setAttribute('aria-label', `Guia da unidade ${unit.title}`);
    btn.onclick = () => {
        audio.click();
        $('tip-title').textContent = unit.title;
        const words = document.createElement('ul');
        words.className = 'words';
        words.append(...unit.items.map((l) => wordRow(l)));
        $('tip-body').replaceChildren(Object.assign(document.createElement('p'), { className: 'tip-goal', textContent: unit.goal }), ...unit.lessons.map((lesson) => tipCard(lesson, lang)), words);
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

function stepRow(step, current) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.step = step.id;
    btn.className = `step ${step.kind}`;
    btn.classList.toggle('now', current);
    btn.classList.toggle('done', step.done);
    btn.classList.toggle('shut', !step.open);
    const mark = step.done ? 'check' : !step.open ? 'lock' : STEP_ICON[step.kind] || 'star';
    btn.innerHTML = `<span class="step-mark">${current ? '' : icon(mark, 26)}</span><strong>${step.title}</strong>${current ? '<em>Começar</em>' : step.kind === 'lesson' && step.done ? memoryPips(step) : step.kind === 'test' && step.skips && !step.done ? '<small>pular aulas</small>' : ''}`;
    if (current) seat(btn.querySelector('.step-mark'), 'idle', 'show');
    btn.setAttribute('aria-label', `${step.unit.title}, ${step.title}${statusOf(step)}${step.skips && !step.done ? ', passe e pule as aulas' : ''}`);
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
        <span class="chapter-text"><small>${label}</small><strong>${step.title}</strong><em>${icon(!step.open ? 'lock' : step.done ? 'check' : 'next', 24)}</em></span>`;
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
    btn.innerHTML = `${art(exam.done ? 'trophy' : 'cap')}<span><strong>${exam.done ? `${PROFILES[level].name} concluído` : exam.title}</strong>${exam.done && next ? `<small>Próximo nível: ${PROFILES[next].name}</small>` : ''}</span>${exam.open ? '' : icon('lock', 24)}`;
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
        const text = step.kind === 'lesson' ? 'Termine a aula anterior.' : step.kind === 'exam' ? 'Termine todas as unidades.' : 'Termine as três aulas da unidade.';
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
    lesson: 'Aula concluída!', test: 'Unidade dominada!', exam: 'Nível concluído!', review: 'Memória em dia!',
    speak: 'Voz aquecida!', story: 'Fim do capítulo', burst: 'Tempo!'
};

function finish(result) {
    const { won, kind, step } = result;
    if (won && step) completeNode(lang, step);
    const [title, text] = kind === 'placement' ? [`Seu nível: ${PROFILES[levelOf(lang)].name}`, '']
        : won ? [RESULT_TITLES[kind], '']
        : kind === 'burst' ? ['Quase lá!', 'Faça cinco acertos.']
        : TESTS[kind] ? ['Ainda não foi', 'Reveja as palavras e tente de novo.'] : ['As vidas acabaram', 'O que você errou volta primeiro.'];
    const lead = result.hook || text;
    const back = won && ['lesson', 'review'].includes(kind) && nextReview(lang);
    const tiles = kind === 'placement' ? [] : [`<div class="tile-stat xp">${art('star')}<b data-count="${result.xp}">${result.xp}</b><span>XP</span></div>`];
    if (kind === 'burst') tiles.unshift(`<div class="tile-stat score">${art('bubbles')}<b data-count="${result.score}">${result.score}</b><span>${result.record && result.score ? 'novo recorde' : 'pontos'}</span></div>`);
    if (result.accuracy !== null) tiles.push(`<div class="tile-stat hit">${ring(result.accuracy / 100, art('target'))}<b data-count="${result.accuracy}" data-suffix="%">${result.accuracy}%</b><span>de primeira</span></div>`);
    if (result.combo) tiles.push(`<div class="tile-stat combo-stat">${art('flame')}<b data-count="${result.combo}">${result.combo}</b><span>seguidas</span></div>`);

    const root = $('result');
    root.innerHTML = `
        <div class="result-card">
            ${kind === 'story' ? `<div class="result-scene">${scene(CHAPTERS[step.chapter].scene, mark(lang), true)}</div>` : '<div class="result-toco"></div>'}
            <h2>${result.perfect ? 'Sem nenhum erro!' : title}</h2>
            ${lead ? `<p>${lead}</p>` : ''}
            <div class="tiles">${tiles.join('')}</div>
            <ul class="phrases" ${result.phrases?.length ? '' : 'hidden'}></ul>
            ${kind === 'placement' ? '' : dailyWidget()}
            <details class="review-words" ${result.words.length ? '' : 'hidden'}><summary>${icon('book', 24)}<span><strong>Palavras</strong></span>${back ? `<small>Revisar em ${waitText(back)}</small>` : ''}<em>${result.words.length}</em></summary><ul class="words"></ul></details>
            <div class="result-actions">
                <button type="button" class="btn" id="onward"></button>
                <button type="button" class="btn ghost" id="again">${won ? 'Jogar de novo' : 'Tentar de novo'}</button>
                <button type="button" class="btn ghost" id="continue">Voltar à trilha</button>
            </div>
        </div>`;
    const cheer = root.querySelector('.result-toco');
    if (cheer) seat(cheer, won ? 'cheer' : 'sad');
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
        const part = has ? 1 : Math.min(1, a.have(appData, {}) / a.need);
        return `<div class="badge${has ? ' on' : ''}">${ring(part, art(a.art))}<strong>${a.desc}</strong><span class="sr-only">${has ? 'conquistada' : `${percent(part)} do caminho`}</span></div>`;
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

seat(leave.querySelector('.modal-toco'), 'sad');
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

// Fora da entrada, tocar no Toco também faz ele reagir.
document.addEventListener('click', (ev) => {
    const toco = ev.target.closest('.stage-toco .toco, .result-toco .toco, .modal-toco .toco');
    if (toco) poke(toco);
});

// Aba oculta: a voz para (não fala sozinha em segundo plano).
document.addEventListener('visibilitychange', () => { if (document.hidden) { speech.stop(); audio.hush(); } });

document.addEventListener('click', () => {
    audio.init();
    speech.unlock();
}, { once: true, capture: true });

renderHome();
if (languageFromHash()) {
    // Endereço direto de um idioma: a página inicial não pisca enquanto o curso baixa.
    $('home').hidden = true;
    route();
}
unlockAchievements();

window.__lab = {
    get screen() { return screen; }, get session() { return session; }, get game() { return game; }, get story() { return currentStory(); },
    path: () => buildPath(lang), course: () => course(lang), openStep, startMode, getLangData, units: UNITS
};
