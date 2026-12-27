import { ACCENTS, CHAPTERS, LANGUAGES, LESSONS, setAccent } from './lessons.js';
import { art, icon, mascot, node as nodeArt, place } from './art.js';
import { audio, mic, speech } from './audio.js';
import { calm, clearFx, countUp } from './fx.js';
import {
    ACHIEVEMENTS, LEVELS, MAX_BOX, PROFILES, mastery, nextReview, stepLevel, appData, buildCourse, completeNode, dueLessons, formatLocalDate,
    getEffectiveStreak, getLangData, isStarted, levelOf, saveData, seenLessons, setLevel, todayStr, unlockAchievements, wordInfo
} from './progress.js';
import { foreign, session, shown, startLesson, stopLesson } from './lesson.js';
import { currentStory, startStory, stopStory } from './story.js';
import { game, startBurst, stopBurst } from './burst.js';
import { portrait, scene } from './scenes.js';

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

function openHome(push = true) {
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

/** Vai direto ao próximo passo da história, sem parar na trilha. */
function openNext(code) {
    enter(code);
    const { current } = buildCourse(code);
    if (current) openStep(current); else openTrail(code);
}

function openTrail(code, { push = true, from = null } = {}) {
    stopAll();
    enter(code, push);
    transition(() => {
        renderTrail(from);
        show('trail');
        const here = $('path').querySelector('.now');
        const box = here?.getBoundingClientRect();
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
 * começa. O nível é de cada idioma, então quem volta e toca num idioma novo responde só o
 * nível dele; num idioma já começado, a cidade abre direto na trilha.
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

levels.innerHTML = levelButtons();
levels.addEventListener('click', (ev) => {
    const id = ev.target.closest('[data-level]')?.dataset.level;
    if (!id) return;
    if (choice.code && isStarted(choice.code)) {
        audio.click();
        setLevel(choice.code, id);
        renderHome();
        return;
    }
    choice.level = id;
    if (choice.code) { begin(); return; }
    audio.click();
    appData.level = id;
    saveData();
    paintChoice(cards);
});

function begin() {
    const { code, level } = choice;
    audio.travel();
    appData.level = null;
    setLevel(code, level);
    openNext(code);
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
    levels.querySelectorAll('.level').forEach((btn) => btn.setAttribute('aria-pressed', btn.dataset.level === level));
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
    if (!old) { hero.innerHTML = scene('train', name, true); return; }
    old.setAttribute('href', `assets/city/${name}.webp`);
    if (!calm()) old.animate([{ transform: 'translateX(90px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
hero.addEventListener('click', (ev) => {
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

const stepName = ({ kind, unit, title }) => (kind === 'story' ? title : `${unit.title}: ${title}`);

function renderHome() {
    const last = appData.lastLanguage;
    const code = last && isStarted(last) ? last : null;
    Object.assign(choice, { code, accent: code === 'en' ? appData.accent : null, level: code ? null : appData.level });

    const practiced = !!appData.daily.lastDate;
    $('daily').hidden = !practiced;
    if (practiced) $('daily').innerHTML = streakBadge() + goalMeter();

    $('practice-again').hidden = !code;
    if (code) {
        const { current } = buildCourse(code);
        const name = LANGUAGES[code].pt.toLowerCase();
        $('home-title').textContent = current ? stepName(current) : 'Trilha completa!';
        $('home-lead').textContent = current ? 'Seu próximo passo' : 'Agora é manter a memória em dia.';
        $('practice-again').dataset.lang = code;
        $('practice-again').textContent = `Continuar ${name}`;
    }
    cards.querySelectorAll('.language-card').forEach((card) => {
        const { lang: id, accent } = card.dataset;
        const seen = accent && accent !== appData.accent ? 0 : seenLessons(id).length;
        const meter = card.querySelector('.card-progress');
        card.classList.remove('going');
        meter.hidden = !seen;
        meter.firstElementChild.style.width = `${seen / LESSONS[id].length * 100}%`;
    });
    paintChoice();
    showCity(mark(code || 'en'));
}

$('practice-again').addEventListener('click', () => {
    audio.travel();
    openNext(appData.lastLanguage);
});

/* ---------- Trilha ---------- */

function renderTicket(course) {
    const info = LANGUAGES[lang];
    const data = appData.languages[lang] || {};
    const seen = seenLessons(lang).length;
    const memory = Math.round(mastery(lang, LESSONS[lang]) * 100);
    const due = dueLessons(lang).length;
    const ticket = $('ticket');
    const pages = course.steps.filter((s) => s.kind === 'story' && s.done).length;
    ticket.innerHTML = `
        <div class="ticket-top">
            <button type="button" class="round" id="btn-back-lang" aria-label="Trocar de idioma">${icon('back')}</button>
            <div class="ticket-art">${place(mark(lang))}</div>
            <button type="button" class="tune-open" id="tune-open" aria-haspopup="dialog" aria-label="Nível: ${PROFILES[levelOf(lang)].name}. Ajustar">${PROFILES[levelOf(lang)].name}${icon('tune', 20)}</button>
            <div class="ticket-name"><strong lang="${info.voice}">${info.name}</strong><span>${info.city}</span></div>
            <div class="ticket-level"><b>${seen}/${LESSONS[lang].length} palavras</b><div class="bar" role="img" aria-label="Memória do idioma em ${memory}%"><i style="width:${Math.max(4, memory)}%"></i></div><small>${pages}/${CHAPTERS.length} capítulos</small></div>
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

/* Ajustes do idioma: nível, país do inglês e o teste que mede em vez de perguntar. */
const tune = $('tune');

function openTune() {
    $('tune-title').textContent = `Seu nível em ${LANGUAGES[lang].pt.toLowerCase()}`;
    $('tune-body').innerHTML = `
        <div class="levels">${levelButtons(levelOf(lang))}</div>
        <button type="button" class="key probe">${art('target')}<span><b>Na dúvida?</b><small>Faça um teste rápido e pule o que conhece</small></span>${icon('next', 22)}</button>
        ${lang === 'en' ? `<h3>Inglês de onde?</h3><div class="accent-pick" role="group" aria-label="Inglês de onde?">${Object.entries(ACCENTS).map(([id, a]) => `<button type="button" data-accent="${id}" aria-pressed="${id === appData.accent}">${a.pt}</button>`).join('')}</div>` : ''}`;
    tune.showModal();
}

$('tune-body').addEventListener('click', (ev) => {
    const { level, accent } = ev.target.closest('button')?.dataset || {};
    if (ev.target.closest('.probe')) {
        tune.close();
        startMode('placement');
        return;
    }
    if (!level && !accent) return;
    audio.click();
    if (level) setLevel(lang, level);
    if (accent) {
        chooseAccent(accent);
        document.body.dataset.accent = accent;
        speech.speak(LANGUAGES.en.hello, LANGUAGES.en.voice);
    }
    tune.close();
    renderTrail();
    $('tune-open').focus({ preventScroll: true });
});

function startMode(mode) {
    if (mode === 'review' && !seenLessons(lang).length) {
        toast(art('brain'), 'Nada para revisar ainda', 'Faça a primeira lição e volte aqui.');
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
function phraseRow({ text, roman, pt }) {
    const row = document.createElement('li');
    row.append(foreign(text, roman, lang), Object.assign(document.createElement('small'), { textContent: pt }));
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
    row.innerHTML = `<span class="tile">${art(lesson.translation)}</span><span class="word-text"></span><span class="strength" role="img" aria-label="Memória ${box} de ${MAX_BOX}">${'<i></i>'.repeat(MAX_BOX)}</span>`;
    row.querySelectorAll('.strength i').forEach((bar, i) => bar.classList.toggle('on', i < box));
    const text = row.querySelector('.word-text');
    text.append(foreign(shown(lesson), lesson.roman, lang), Object.assign(document.createElement('small'), { textContent: lesson.translation + (missed ? ' · treinar' : '') }));
    row.classList.toggle('missed', missed);
    if (speech.canSpeak(LANGUAGES[lang].voice)) row.append(playButton(shown(lesson)));
    return row;
}

/** Quem espera no fim da parada: o personagem do capítulo ou o Papo, no Estouro. */
function guide(unit) {
    const who = CHAPTERS[unit.steps.findLast((s) => s.kind === 'story')?.chapter]?.who;
    return who ? portrait(who) : mascot('cool');
}

function renderTrail(from = null) {
    const course = buildCourse(lang);
    renderTicket(course);
    const path = $('path');
    path.replaceChildren();
    let bend = 0;
    for (const unit of course.units) {
        const seen = unit.lessons.filter((l) => wordInfo(lang, l.word)?.seen > 0).length;
        const section = document.createElement('section');
        section.className = 'unit';
        section.dataset.tone = unit.index;
        section.classList.toggle('closed', !unit.steps.some((s) => s.open && s.chapter !== 0));
        section.innerHTML = `
            <details class="unit-head">
                <summary><span><strong>${unit.title}</strong><small>${unit.goal}</small></span><em aria-label="${seen} de ${unit.lessons.length} palavras vistas">${seen}/${unit.lessons.length}</em>${icon('book', 26)}<i class="unit-who">${guide(unit)}</i></summary>
                <ul class="words"></ul>
            </details>`;
        const details = section.querySelector('details');
        details.addEventListener('toggle', () => {
            const list = details.querySelector('.words');
            if (details.open && !list.children.length) list.append(...unit.lessons.map((l) => wordRow(l)));
        });
        for (const step of unit.steps) {
            const current = step === course.current;
            if (step.kind === 'story') section.append(chapterCard(step, current));
            // Senoide de meia volta a cada quatro passos: o caminho serpenteia sem sair da tela.
            else section.append(stepNode(step, current, Math.sin(bend++ * Math.PI / 3)));
        }
        path.append(section);
    }
    if (!course.current) path.insertAdjacentHTML('beforeend', `<div class="path-end">${mascot('happy')}<strong>Trilha completa!</strong><span>Agora é manter a memória em dia com as revisões.</span></div>`);
    const now = path.querySelector('.now');
    if (from && now && !calm()) now.animate([{ transform: 'scale(.6)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: 200, easing: 'cubic-bezier(.3,1.6,.5,1)', fill: 'backwards' });
}

/** Tempo que falta, em palavras curtas. */
function waitText(ms) {
    const hours = Math.ceil(ms / 3600e3);
    if (hours < 24) return `${hours} h`;
    const days = Math.round(hours / 24);
    return days === 1 ? '1 dia' : `${days} dias`;
}

function levelBadge(step) {
    const { level, wait } = stepLevel(lang, step.lessons);
    const next = level === LEVELS.length ? 'na memória' : wait ? `sobe em ${waitText(wait)}` : 'pronta para subir';
    return `<span class="node-level${!wait && level < LEVELS.length ? ' ready' : ''}"><span class="pips" aria-hidden="true">${LEVELS.map((l, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>${LEVELS[Math.max(0, level - 1)].name}, ${next}</span>`;
}

const statusOf = (step) => (step.done ? ', concluído' : step.open ? '' : ', bloqueado');

function stepNode(step, current, curve) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.step = step.id;
    btn.className = `node ${step.kind}`;
    btn.classList.toggle('now', current);
    btn.classList.toggle('done', step.done);
    btn.classList.toggle('shut', !step.open);
    btn.style.setProperty('--curve', curve.toFixed(2));
    const mark = !step.open ? 'lock' : step.kind === 'burst' ? 'bubbles' : step.done ? 'check' : 'star';
    btn.innerHTML = `${current ? `<span class="node-tip">${step.lessons.some((l) => wordInfo(lang, l.word)?.seen) ? 'Continuar' : 'Começar'}</span>` : ''}
        ${nodeArt(mark)}
        <span class="node-text"><strong>${step.title}</strong><small></small></span>
        ${step.kind === 'lesson' && step.done ? levelBadge(step) : ''}`;
    const text = btn.querySelector('small');
    text.textContent = step.kind === 'lesson' ? step.lessons.map(shown).join(', ') : 'Contra o relógio';
    if (step.kind === 'lesson') text.lang = LANGUAGES[lang].voice;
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
        <span class="chapter-text"><small>${label}</small><strong>${step.title}</strong><em>${!step.open ? `${icon('lock', 18)}Depois das duas lições` : step.done ? `${icon('check', 18)}Rever a cena` : `${icon('next', 18)}Entrar na cena`}</em></span>`;
    btn.setAttribute('aria-label', `${label}, ${step.title}${statusOf(step)}`);
    btn.onclick = () => openStep(step, btn);
    return btn;
}

function openStep(step, btn) {
    if (!step.open) {
        audio.soft();
        btn.classList.remove('shake');
        void btn.offsetWidth;
        btn.classList.add('shake');
        const { current } = buildCourse(lang);
        toast(art('lock'), 'Ainda não', step.kind === 'lesson' ? `Antes, termine “${current.title}” em ${current.unit.title}.` : 'Faça as duas lições desta parada primeiro. Elas têm as palavras que você vai usar.');
        return;
    }
    audio.click();
    const options = { lang, step, finish };
    if (step.kind === 'story') { show('story'); startStory(options); }
    else if (step.kind === 'burst') { show('burst'); startBurst(options); }
    else { show('lesson'); startLesson(options); }
}

/* ---------- Resultado ---------- */

const RESULT_TITLES = {
    lesson: ['Lição concluída!', 'Palavras novas prontas para a próxima cena.'],
    review: ['Memória em dia!', 'Revisar na hora certa é o que faz a palavra ficar.'],
    speak: ['Voz aquecida!', 'Falar em voz alta é metade do caminho.'],
    story: ['Fim do capítulo', ''],
    burst: ['Tempo!', 'Cada estouro deixa a leitura mais rápida.']
};

function finish(result) {
    const { won, kind, step } = result;
    if (won && step && kind !== 'lesson') completeNode(lang, step.id);
    const [title, text] = kind === 'placement' ? [`Seu nível: ${PROFILES[levelOf(lang)].name}`, '']
        : won ? RESULT_TITLES[kind]
        : kind === 'burst' ? ['Quase lá!', 'Cinco acertos já concluem o desafio.'] : ['As vidas acabaram', 'Errar faz parte. O que você errou volta primeiro na próxima.'];
    const tiles = kind === 'placement' ? [] : [`<div class="tile-stat xp">${art('star')}<b data-count="${result.xp}">${result.xp}</b><span>XP</span></div>`];
    if (kind === 'burst') tiles.unshift(`<div class="tile-stat score">${art('bubbles')}<b data-count="${result.score}">${result.score}</b><span>${result.record && result.score ? 'novo recorde' : 'pontos'}</span></div>`);
    if (result.accuracy !== null) tiles.push(`<div class="tile-stat hit">${art('target')}<b data-count="${result.accuracy}" data-suffix="%">${result.accuracy}%</b><span>de primeira</span></div>`);
    if (result.combo) tiles.push(`<div class="tile-stat combo-stat">${art('flame')}<b data-count="${result.combo}">${result.combo}</b><span>seguidas</span></div>`);

    const root = $('result');
    root.innerHTML = `
        <div class="result-card">
            ${kind === 'story' ? `<div class="result-scene">${scene(CHAPTERS[step.chapter].scene, mark(lang), true)}</div>` : `<div class="result-papo">${mascot(won ? 'happy' : 'sad')}</div>`}
            <h2>${result.perfect ? 'Lição perfeita!' : title}</h2>
            <p>${result.hook || (kind === 'lesson' && won && !result.news ? 'Voltar depois de um tempo é o que faz a palavra ficar.' : text)}${won && ['lesson', 'review'].includes(kind) && nextReview(lang) ? ` Próxima revisão em ${waitText(nextReview(lang))}.` : ''}</p>
            <div class="tiles">${tiles.join('')}</div>
            <ul class="phrases" ${result.phrases?.length ? '' : 'hidden'}></ul>
            <div class="result-week" ${kind === 'placement' ? 'hidden' : ''}>${streakBadge()}${weekDots()}</div>
            <details class="unit-head review-words" ${result.words.length ? '' : 'hidden'}><summary>${icon('book', 24)}<span><strong>Rever palavras</strong></span><em>${result.words.length}</em></summary><ul class="words"></ul></details>
            <div class="result-actions">
                <button type="button" class="btn" id="onward"></button>
                <button type="button" class="btn ghost" id="again">${won ? 'Jogar de novo' : 'Tentar de novo'}</button>
                <button type="button" class="btn ghost" id="continue">Voltar à trilha</button>
            </div>
        </div>`;
    root.querySelector('.words').append(...result.words.map(({ lesson, missed }) => (lesson.phrase ? phraseRow({ text: lesson.sentence, roman: lesson.roman, pt: lesson.translation }) : wordRow(lesson, missed))));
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
    const { current } = buildCourse(lang);
    const onward = $('onward');
    onward.hidden = !won || !current || !!result.travel;
    if (current) onward.textContent = `Próximo: ${current.title}`;
    onward.onclick = () => openStep(current);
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

[$('achievements'), tune].forEach((dialog) => {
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

leave.querySelector('.modal-papo').innerHTML = mascot('sad');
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
document.addEventListener('visibilitychange', () => { if (document.hidden) { speech.stop(); audio.hush(); } });

document.addEventListener('click', () => {
    audio.init();
    speech.unlock();
}, { once: true, capture: true });

if (Object.hasOwn(LANGUAGES, location.hash.slice(1))) route();
else renderHome();
unlockAchievements();

window.__lab = { get screen() { return screen; }, get session() { return session; }, get game() { return game; }, get story() { return currentStory(); }, course: () => buildCourse(lang), lessons: () => LESSONS[lang], getLangData };
