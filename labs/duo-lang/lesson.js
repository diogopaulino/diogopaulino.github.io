import { LANGUAGES, course } from './lessons.js';
import { bare } from './course.js';
import { art, icon, mascot, preload, setMood } from './art.js';
import { portrait } from './scenes.js';
import { audio, haptic, mic, speech } from './audio.js';
import { calm, clearFx, fly, pulse } from './fx.js';
import {
    CJK, PLACEMENT, PROFILES, addXp, buildLessonQueue, buildPlacement, buildTest, getLangData, isSeen, judgeAnswer, levelOf, normalizeAnswer, paceOf, phraseLessons,
    recordWordResult, saveData, seenLessons, setLevel, shuffleArray, similarity, updatePace, wordInfo
} from './progress.js';

/*
 * Uma aula é uma fila de itens (buildLessonQueue, em progress.js). Cada item vira um desafio em
 * um de três degraus: reconhecer → lembrar → produzir. Na aula, o degrau é o da etapa; na
 * revisão, o da força da palavra na memória. O ritmo recente soma ou tira um.
 *   dica       a aula abre com a regra que liga as quatro frases; o botão da lâmpada a reabre.
 *   ajuda      o primeiro erro não entrega a resposta: explica o que foi marcado e pede
 *              outra tentativa. Levar a pessoa a se corrigir rendeu mais que repetir a
 *              forma certa para ela (Lyster e Saito, 2010, 15 estudos em sala de aula).
 *   retorno    o que precisou de ajuda ou errou volta na mesma aula até sair sozinho.
 *   vidas      5; errar de novo depois da ajuda custa 1. Dica, palavra nova, pares e fala não custam.
 *   prova      sem ajuda nem retorno: 12 questões e 3 vidas na unidade, 20 e 4 na final.
 *   XP         10 + 2 × sequência (teto +10) por acerto; com ajuda, 5; fim: 20 + 5 × vidas.
 *   progresso  concluídos / (concluídos + fila).
 */
export const TESTS = { test: { size: 12, hearts: 3 }, exam: { size: 20, hearts: 4 } };
const MAX_HEARTS = 5;
const MAX_RETRIES = 2;
const SPEAK_PASS = 0.62;
const CHEERS = ['Isso!', 'Mandou bem!', 'Na mosca!', 'Perfeito!', 'Boa!', 'É isso aí!'];
const HOT_CHEERS = ['Tá voando!', 'Ninguém segura!', 'Pegando fogo!', 'Que fase!'];

const $ = (id) => document.getElementById(id);
const root = $('lesson');
const stage = $('stage');
const answers = $('answers');
const checkBtn = $('check');
const skipBtn = $('skip');
const sheet = $('feedback');
const nextBtn = $('next');
const bar = $('progress');

export const shown = (lesson) => lesson.display || lesson.word;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export let session = null;
let onFinish = () => {};

function make(tag, cls, text) {
    const el = document.createElement(tag);
    if (tag === 'button') el.type = 'button';
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
}

/** Texto no idioma estudado, com a leitura em letras latinas quando existe. */
export function foreign(text, roman, lang) {
    const el = make('span', 'foreign');
    const word = make('span', 'foreign-text', text);
    word.lang = LANGUAGES[lang].voice;
    el.append(word);
    if (roman) el.append(make('small', 'roman', roman));
    return el;
}

const say = (text, rate) => { if (audio.enabled && !session?.listenOff) speech.speak(text, LANGUAGES[session.lang].voice, rate); };
const canListen = () => !session.listenOff && speech.canSpeak(LANGUAGES[session.lang].voice);

export function startLesson({ lang, step = null, mode = 'lesson', finish }) {
    onFinish = finish;
    let queue;
    if (mode === 'speak') {
        const seen = [...shuffleArray(phraseLessons(lang)).slice(0, 3), ...shuffleArray(seenLessons(lang))];
        queue = [...new Set([...seen, ...course(lang).levels[levelOf(lang)]])].slice(0, 6)
            .map((lesson) => ({ lesson, retries: 0, forced: 'speak' }));
    } else if (mode === 'placement') queue = buildPlacement(lang, 'basico');
    else if (TESTS[mode]) queue = buildTest(step.items, TESTS[mode].size);
    else queue = buildLessonQueue(lang, step);

    const hearts = TESTS[mode]?.hearts || MAX_HEARTS;
    session = {
        lang, step, mode, queue, used: {}, hearts, combo: 0, bestCombo: 0, xp: 0, done: 0, mistakes: 0,
        first: 0, firstOk: 0, news: queue.filter((q) => q.isNew).length,
        recorded: new Set(), notebook: new Map(), exercise: null, lastType: null, locked: false,
        listenOff: false, speakOff: false, strict: mode === 'placement' || !!TESTS[mode], place: { level: 'basico', right: 0 }
    };
    $('hearts').dataset.n = hearts;
    if (step?.unit) root.dataset.tone = step.unit.index % 6; else delete root.dataset.tone;
    stage.querySelector('.stage-toco').innerHTML = mascot('idle', true);
    preload(queue.map((q) => q.lesson.art));
    nextExercise();
}

export function stopLesson() {
    speech.stop();
    mic.stop();
    session = null;
}

/* ---------- Escolha do exercício ---------- */

function pickType(item) {
    const { lang } = session;
    const { lesson } = item;
    if (item.tip) return 'tip';
    if (item.isNew) return PROFILES[lesson.level].meet === 'guess' ? 'guess' : 'introduce';
    if (item.forced) return item.forced;
    const box = wordInfo(lang, lesson.word)?.box || 0;
    const own = item.tier ?? (box <= 1 ? 0 : box <= 3 ? 1 : 2) + PROFILES[levelOf(lang)].lift;
    const tier = Math.max(0, Math.min(2, own + (session.strict ? 0 : paceOf(lang))));
    const cjk = CJK.has(lang);
    const hear = canListen();
    const long = lesson.sentenceWords.length;
    const order = long > 2 ? 'orderWords' : 'understand';
    let pool;
    if (lesson.phrase) {
        const heard = hear ? 'listenChoose' : 'reply';
        pool = [['reply', heard], [long > 2 && !['ja', 'zh'].includes(lang) ? order : 'reply', heard, 'speak'], [long > 2 && !['ja', 'zh'].includes(lang) ? order : 'reply', heard, 'speak']][tier];
    } else if (!tier) pool = ['context', 'translate', 'reverse', 'fillBlank', ...(hear ? ['listenPick'] : []), ...(targetToken(lesson) ? ['findWord'] : [])];
    else if (tier === 1) pool = ['fillBlank', 'understand', order, hear && long > 2 ? 'listenBuild' : 'context', 'matchPairs'];
    else {
        pool = [order, 'speak'];
        if (hear) pool.push(cjk || long > 9 ? (long > 2 ? 'listenBuild' : 'listenChoose') : 'listenWrite');
        if (!cjk) pool.push('typeGap');
        if (!cjk && lesson.level === 'basico' && lesson.art) pool.push('writeWord');
        if (cjk) pool.push('fillBlank');
    }
    if (seenLessons(lang).length < 4 || session.used.matchPairs || session.strict) pool = pool.filter((t) => t !== 'matchPairs');
    if (!mic.supported || session.speakOff || session.strict) pool = pool.filter((t) => t !== 'speak');
    const times = (t) => session.used[t] || 0;
    // Formatos em rodízio, sem repetir o anterior nem mostrar a palavra duas vezes do mesmo jeito.
    const met = session.formats?.get(lesson.word) || [];
    const varied = [pool.filter((t) => t !== session.lastType && !met.includes(t)), pool.filter((t) => t !== session.lastType), pool].find((list) => list.length);
    const least = Math.min(...varied.map(times));
    const type = pick(varied.filter((t) => times(t) === least));
    (session.formats ??= new Map()).set(lesson.word, [...met, type]);
    return type;
}

/** O alvo da frase, se ele for uma peça inteira dela. */
function targetToken({ fillAnswer, sentenceWords }) {
    const same = sentenceWords.filter((w) => normalizeAnswer(w) === normalizeAnswer(fillAnswer));
    return sentenceWords.length > 2 && same.length === 1 ? same[0] : null;
}

const TAGS = {
    tip: 'Dica da aula', introduce: 'Palavra nova', guess: 'Descubra pelo contexto', translate: 'Como se diz?', context: 'O que quer dizer aqui?', findWord: 'Ache a palavra', reverse: 'O que significa?',
    listenPick: 'O que você ouviu?', understand: 'O que a frase diz?', fillBlank: 'Complete a frase', typeGap: 'Escreva o que falta', writeWord: 'Escreva', orderWords: 'Monte a frase', listenBuild: 'Monte o que ouviu',
    listenWrite: 'Escreva o que ouviu', listenChoose: 'Escolha o que ouviu', reply: 'O que você responde?', matchPairs: 'Ligue os pares', speak: 'Fale em voz alta'
};
const SENTENCE_TYPES = new Set(['fillBlank', 'typeGap', 'context', 'guess', 'understand', 'findWord', 'orderWords', 'listenBuild', 'listenWrite', 'listenChoose', 'speak']);
const LISTEN_TYPES = new Set(['listenPick', 'listenBuild', 'listenWrite', 'listenChoose']);
// Nestes o som entregaria a resposta.
const SILENT_TYPES = new Set(['tip', 'translate', 'writeWord', 'orderWords', 'fillBlank', 'typeGap', 'matchPairs']);
const FREE_TYPES = new Set(['tip', 'introduce', 'guess']);

const lessonTip = (lesson) => course(session.lang).tips.get(lesson.lesson);

/** Dica de uma aula: a regra e, abaixo, as frases em que ela aparece. */
export function tipCard({ tip, items }, lang) {
    const card = make('div', 'tip-card');
    card.append(make('strong', '', tip.title));
    const text = make('p');
    tip.text.split('**').forEach((part, i) => text.append(i % 2 ? make('b', '', part) : part));
    const list = make('ul');
    items.forEach((lesson) => {
        const row = make('li');
        const [before, after] = lesson.fill.split('___');
        const phrase = make('span', 'foreign-text');
        phrase.lang = LANGUAGES[lang].voice;
        phrase.append(before, make('mark', '', lesson.fillAnswer), after);
        const said = make('span', 'tip-line');
        said.append(phrase);
        if (lesson.sentenceRoman) said.append(make('small', 'roman', lesson.sentenceRoman));
        said.append(make('small', '', lesson.sentenceTranslation));
        row.append(said);
        if (speech.canSpeak(LANGUAGES[lang].voice)) {
            const play = make('button', 'round');
            play.innerHTML = icon('speaker', 20);
            play.setAttribute('aria-label', `Ouvir ${lesson.sentence}`);
            play.onclick = () => speech.speak(lesson.sentence, LANGUAGES[lang].voice);
            row.append(play);
        }
        list.append(row);
    });
    card.append(text, list);
    return card;
}

$('hint').innerHTML = icon('bulb', 24);
$('hint').addEventListener('click', () => {
    const lesson = lessonTip(session.exercise.lesson);
    audio.click();
    // As frases da dica entregariam a questão: aqui só aparece a regra.
    $('tip-title').textContent = 'Dica da aula';
    $('tip-body').replaceChildren(tipCard({ tip: lesson.tip, items: [] }, session.lang));
    $('tip').showModal();
});

function nextExercise() {
    speech.stop();
    clearFx();
    sheet.hidden = true;
    sheet.className = 'sheet';
    session.locked = false;
    const item = session.queue.shift();
    if (!item) {
        if (session.mode === 'placement' && placeNext()) { nextExercise(); return; }
        finish(true);
        return;
    }

    const type = pickType(item);
    session.lastType = type;
    session.used[type] = (session.used[type] || 0) + 1;
    session.exercise = { item, type, lesson: item.lesson, helped: false };
    root.dataset.type = type;
    $('tag').textContent = item.retries ? 'De novo, com calma' : TAGS[type];
    $('prompt').replaceChildren();
    stage.querySelector('.hint')?.remove();
    answers.replaceChildren();
    answers.className = 'answers';
    checkBtn.hidden = skipBtn.hidden = true;
    checkBtn.disabled = true;
    checkBtn.textContent = 'Verificar';
    checkBtn.onclick = skipBtn.onclick = null;
    renderTools(type);
    if (session.strict && skipBtn.hidden) {
        skipBtn.hidden = false;
        skipBtn.textContent = 'Não sei';
        skipBtn.onclick = () => settle(false, SENTENCE_TYPES.has(type) ? item.lesson.sentence : shown(item.lesson));
    }
    $('hint').hidden = session.strict || type === 'tip' || !lessonTip(item.lesson);
    updateBar();
    setMood(root, LISTEN_TYPES.has(type) ? 'listen' : session.combo >= 5 ? 'cool' : 'idle');
    RENDER[type](item.lesson, item);
    root.scrollTop = 0;
    if (calm()) return;
    stage.querySelector('.bubble').animate([{ transform: 'scale(.86)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.3,1.5,.5,1)' });
    [...answers.children].forEach((el, i) => el.animate([{ transform: 'translateY(22px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, delay: 60 + i * 45, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' }));
}

/** Fala o texto depois da animação de entrada, se a questão ainda for a mesma. */
function sayLater(text) {
    const { exercise } = session;
    setTimeout(() => { if (session?.exercise === exercise && !session.locked) say(text); }, 350);
}

function renderTools(type) {
    const tools = $('tools');
    tools.replaceChildren();
    const { voice } = LANGUAGES[session.lang];
    if (SILENT_TYPES.has(type) || !speech.canSpeak(voice)) return;
    const { lesson } = session.exercise;
    const text = type === 'reply' ? lesson.ask.text : SENTENCE_TYPES.has(type) ? lesson.sentence : shown(lesson);
    const play = make('button', 'listen');
    play.innerHTML = `${icon('speaker', 24)}<span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>`;
    play.setAttribute('aria-label', 'Ouvir');
    play.onclick = () => speech.speak(text, voice);
    const slow = make('button', 'slow', '0,6×');
    slow.setAttribute('aria-label', 'Ouvir devagar');
    slow.onclick = () => speech.speak(text, voice, 0.6);
    tools.append(play, slow);
    if (!LISTEN_TYPES.has(type)) return;
    skipBtn.hidden = false;
    skipBtn.textContent = 'Não consigo ouvir agora';
    skipBtn.onclick = () => swapType('listenOff');
    sayLater(text);
}

/** Troca o exercício de som por outro, sem custo, e não volta a pedir nesta lição. */
function swapType(flag) {
    session[flag] = true;
    session.queue.unshift({ ...session.exercise.item, forced: undefined });
    nextExercise();
}

/* ---------- Desenho dos exercícios ---------- */

function choices(options, correct) {
    answers.classList.add(options.every((o) => o.art) ? 'pictures' : 'choices');
    options.forEach((opt, i) => {
        const btn = make('button', 'key option');
        btn.dataset.key = i + 1;
        btn.dataset.value = opt.value;
        if (answers.matches('.pictures')) btn.insertAdjacentHTML('beforeend', `<span class="tile">${art(opt.art)}</span>`);
        btn.append(opt.foreign ? foreign(opt.value, opt.roman, session.lang) : make('span', '', opt.value));
        btn.insertAdjacentHTML('beforeend', `<kbd aria-hidden="true">${i + 1}</kbd>`);
        btn.onclick = () => {
            if (session.locked) return;
            const ok = normalizeAnswer(opt.value) === normalizeAnswer(correct);
            const quote = (text) => `“${text.replace(/[.。]$/, '')}”`;
            const meaning = opt.means ? `${quote(opt.value)} é ${quote(opt.means)}` : '';
            if (!ok && secondChance(meaning ? `${meaning}. Tente outra.` : `${quote(opt.value)} não é a certa. Tente outra.`)) {
                btn.disabled = true;
                btn.classList.add('wrong');
                return;
            }
            answers.querySelectorAll('.option').forEach((b) => {
                b.disabled = true;
                if (normalizeAnswer(b.dataset.value) === normalizeAnswer(correct)) b.classList.add('right');
                else if (b === btn) b.classList.add('wrong');
            });
            settle(ok, correct, { from: btn, note: ok ? '' : meaning });
        };
        answers.append(btn);
    });
}

/**
 * Alternativas erradas que fazem pensar: da mesma unidade, depois do mesmo nível, nunca de
 * outro. Com `art`, só palavras com ilustração, para nenhuma opção destoar.
 */
function distractors(lesson, key, { n = 3, art: pictured = false } = {}) {
    const taken = new Set([normalizeAnswer(lesson[key])]);
    const out = [];
    const near = (l) => (l.unit === lesson.unit ? 0 : 1);
    const pool = shuffleArray(course(session.lang).levels[lesson.level] || course(session.lang).items).sort((a, b) => near(a) - near(b));
    for (const other of pool) {
        if (out.length === n) break;
        const value = normalizeAnswer(other[key]);
        if (taken.has(value) || (pictured && !other.art)) continue;
        taken.add(value);
        out.push(other);
    }
    return out;
}

const withDistractors = (lesson, key, options) => shuffleArray([lesson, ...distractors(lesson, key, options)]);
const wordOption = (l) => ({ value: shown(l), roman: l.roman, foreign: true, means: l.translation });
const meaningOption = (l) => ({ value: l.translation, art: l.level === 'basico' ? l.art : null, means: shown(l) });
const meanings = (lesson) => withDistractors(lesson, 'translation', { art: lesson.level === 'basico' && !!lesson.art }).map(meaningOption);

function promptPicture(lesson, text) {
    if (lesson.art) $('prompt').innerHTML = `<span class="tile">${art(lesson.art)}</span>`;
    const strong = make('strong', '', text);
    $('prompt').append(strong);
    return strong;
}

/** A frase com a palavra da vez destacada, ou com uma lacuna no lugar dela. */
function phraseLine(lesson, { gap = false, roman = true } = {}) {
    const [before, after] = lesson.fill.split('___');
    const phrase = make('strong', 'phrase');
    phrase.lang = LANGUAGES[session.lang].voice;
    phrase.append(before, gap ? make('span', 'blank') : make('mark', '', lesson.fillAnswer), after);
    $('prompt').append(phrase);
    if (roman && !gap && lesson.sentenceRoman) $('prompt').append(make('small', 'roman wide', lesson.sentenceRoman));
}

const VOWELS = 'aeiouyà-æè-ïò-öø-üÿœ';
/** Sílaba aproximada: consoantes, vogais e a consoante que fecha, sem partir pares como ch, tr ou ll. */
const SYLLABLE = new RegExp(`[^${VOWELS}]*[${VOWELS}]+(?:[^${VOWELS}]+$|(?!sch|ch|sh|th|ph|gn|qu|ll|rr|[bcdfgpt][lr])[^${VOWELS}](?=[^${VOWELS}]))?`, 'gi');

/** Divide a palavra em até 5 peças: palavras, sílabas ou, em ideogramas, um a um. */
function pieces(word, lang) {
    if (word.includes(' ')) return word.split(' ');
    const chars = Array.from(word);
    const parts = CJK.has(lang) ? [] : word.match(SYLLABLE) || [];
    if (parts.length > 1 && parts.length < 6 && parts.join('') === word) return parts;
    const size = CJK.has(lang) ? (chars.length > 5 ? 2 : 1) : Math.max(chars.length <= 3 ? 1 : 2, Math.ceil(chars.length / 4));
    const out = [];
    for (let i = 0; i < chars.length; i += size) out.push(chars.slice(i, i + size).join(''));
    return out;
}

function renderIntro(lesson) {
    const word = shown(lesson);
    const core = bare(word, session.lang);
    const parts = pieces(core, session.lang);
    const means = lesson.other ? `${lesson.translation}. ${LANGUAGES.en.there}: ${lesson.other}` : lesson.translation;
    promptPicture(lesson).append(foreign(word, lesson.roman, session.lang), make('span', 'meaning', means));
    phraseLine(lesson);
    $('prompt').append(make('span', 'meaning', lesson.sentenceTranslation));
    sayLater(word);
    if (parts.length < 2) {
        choices(withDistractors(lesson, 'word').map(wordOption), word);
        return;
    }
    const target = make('div', 'puzzle');
    target.classList.toggle('spaced', core.includes(' '));
    if (core !== word) target.append(make('span', 'given', word.slice(0, word.length - core.length)));
    parts.forEach((part) => target.append(make('span', 'gap', part)));
    const bank = make('div', 'bank');
    let order = shuffleArray(parts);
    while (new Set(parts).size > 1 && order.join('|') === parts.join('|')) order = shuffleArray(parts);
    let at = 0;
    order.forEach((part) => {
        const chip = make('button', 'key chip', part);
        chip.lang = LANGUAGES[session.lang].voice;
        chip.onclick = () => {
            if (session.locked) return;
            if (part !== parts[at]) {
                audio.soft();
                chip.classList.remove('shake');
                void chip.offsetWidth;
                chip.classList.add('shake');
                return;
            }
            const gap = target.querySelectorAll('.gap')[at];
            gap.classList.add('filled');
            chip.disabled = true;
            audio.step(at++);
            haptic(8);
            pulse(gap, 'var(--lang)');
            if (at === parts.length) settle(true, '', { from: target });
        };
        bank.append(chip);
    });
    answers.classList.add('build');
    answers.append(target, bank);
}

/** Peças que voam entre o banco e a linha. Cada uma guarda seu lugar no banco. */
function buildSentence(lesson) {
    const own = new Set(lesson.sentenceWords.map((w) => normalizeAnswer(w)));
    const others = shuffleArray(distractors(lesson, 'sentence', { n: 8 }).flatMap((l) => l.sentenceWords)).filter((w) => !own.has(normalizeAnswer(w)));
    const extras = [...new Set(others)].slice(0, lesson.sentenceWords.length < 4 || lesson.level === 'expert' ? 2 : 1);
    const sound = new Map(lesson.sentenceWords.map((w, i) => [w, lesson.sentenceRomans?.[i]]));
    for (const l of course(session.lang).items) if (l.sentenceRomans[0]) extras.forEach((w) => { const at = l.sentenceWords.indexOf(w); if (at >= 0 && !sound.has(w)) sound.set(w, l.sentenceRomans[at]); });
    const line = make('div', 'line');
    line.dataset.empty = 'Toque nas palavras';
    const bank = make('div', 'bank');
    const move = (chip, target) => {
        const a = chip.getBoundingClientRect();
        target.append(chip);
        const b = chip.getBoundingClientRect();
        if (!calm()) chip.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    };
    shuffleArray([...lesson.sentenceWords, ...extras]).forEach((word) => {
        const slot = make('span', 'slot');
        const chip = make('button', 'key chip');
        chip.dataset.word = word;
        chip.append(foreign(word, sound.get(word), session.lang));
        chip.onclick = () => {
            if (session.locked) return;
            const placed = chip.parentElement === line;
            if (!placed) slot.style.width = `${chip.offsetWidth}px`;
            move(chip, placed ? slot : line);
            if (placed) audio.click(); else audio.step(line.children.length - 1);
            checkBtn.disabled = !line.children.length;
        };
        slot.append(chip);
        bank.append(slot);
    });
    answers.classList.add('build');
    answers.append(line, bank);
    checkBtn.hidden = false;
    checkBtn.onclick = () => {
        const words = Array.from(line.children, (chip) => chip.dataset.word);
        const ok = normalizeAnswer(words.join(' ')) === normalizeAnswer(lesson.sentenceWords.join(' '));
        if (!ok) {
            const same = lesson.sentenceWords.findIndex((w, i) => normalizeAnswer(w) !== normalizeAnswer(words[i] || ''));
            const hint = same < 0 ? 'Sobrou uma peça.' : same ? `${same === 1 ? 'A primeira peça está certa' : `As ${same} primeiras peças estão certas`}. Ajuste o resto.` : `Comece com “${lesson.sentenceWords[0]}”.`;
            if (secondChance(hint)) {
                shake(line);
                return;
            }
        }
        line.classList.add(ok ? 'right' : 'wrong');
        settle(ok, lesson.sentence, { from: line });
    };
}

function typing(expected, perChars, label, { other, word } = {}) {
    const input = make('input', 'field');
    input.type = 'text';
    input.placeholder = label;
    input.setAttribute('aria-label', label);
    input.lang = LANGUAGES[session.lang].voice;
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.spellcheck = false;
    input.enterKeyHint = 'done';
    input.oninput = () => { checkBtn.disabled = !input.value.trim(); };
    answers.append(input);
    // Letras acentuadas do idioma para quem não tem o teclado dele.
    const text = course(session.lang).items.map((l) => l.sentence).join('').toLowerCase();
    const accents = [...new Set(text.match(/[à-öø-ÿœ]/g) || [])].sort().slice(0, 12);
    if (accents.length) {
        const row = make('div', 'accents');
        accents.forEach((ch) => {
            const btn = make('button', 'key accent', ch);
            btn.onclick = () => {
                input.setRangeText(ch, input.selectionStart, input.selectionEnd, 'end');
                input.oninput();
                input.focus();
            };
            row.append(btn);
        });
        answers.append(row);
    }
    checkBtn.hidden = false;
    checkBtn.onclick = () => {
        let verdict = judgeAnswer(input.value, expected, perChars);
        if (!verdict.ok && other && judgeAnswer(input.value, other, perChars).ok) verdict = { ok: true, note: `${LANGUAGES.en.there}. Aqui: ${expected}` };
        // Sem o artigo ainda vale, mas o gênero faz parte da palavra.
        if (!verdict.ok && word && word !== expected && judgeAnswer(input.value, word, perChars).ok) verdict = { ok: true, note: `Aprenda com o artigo: ${expected}` };
        if (!verdict.ok) {
            const [start, ...more] = expected.split(' ');
            const letters = Array.from(expected);
            const hint = more.length ? `Começa com “${start}” e tem ${more.length + 1} palavras.` : `Começa com “${letters.slice(0, letters.length > 5 ? 2 : 1).join('')}” e tem ${letters.length} letras.`;
            if (secondChance(hint)) {
                shake(input);
                input.select();
                return;
            }
        }
        input.disabled = true;
        input.classList.add(verdict.ok ? 'right' : 'wrong');
        settle(verdict.ok, expected, { note: verdict.note, from: input });
    };
    if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
}

function shake(el) {
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
}

/** Primeiro erro: mostra a dica e devolve a vez. Só vale uma vez por questão. */
function secondChance(text) {
    const { exercise } = session;
    if (exercise.helped || session.strict || FREE_TYPES.has(exercise.type)) return false;
    exercise.helped = true;
    session.combo = 0;
    count(false);
    note(exercise.lesson, true);
    const hint = make('p', 'hint', text);
    hint.setAttribute('role', 'status');
    ($('prompt').childElementCount ? $('prompt') : $('tools')).after(hint);
    audio.soft();
    haptic(20);
    setMood(root, 'think');
    updateBar();
    return true;
}

const RENDER = {
    introduce: renderIntro,
    tip(lesson, item) {
        const { items } = course(session.lang).tips.get(item.lessonId);
        $('prompt').append(make('strong', '', session.step.title), make('span', 'meaning', 'Leia a regra e repare nas frases. Você vai usar as quatro.'));
        answers.append(tipCard({ tip: item.tip, items }, session.lang));
        answers.classList.add('reading');
        checkBtn.hidden = false;
        checkBtn.disabled = false;
        checkBtn.textContent = 'Entendi, vamos praticar';
        checkBtn.onclick = () => { audio.click(); session.done++; nextExercise(); };
    },
    guess(lesson) {
        phraseLine(lesson);
        sayLater(lesson.sentence);
        choices(withDistractors(lesson, 'translation').map((l) => ({ value: l.translation, means: shown(l) })), lesson.translation);
    },
    context(lesson) {
        phraseLine(lesson);
        choices(withDistractors(lesson, 'translation').map((l) => ({ value: l.translation, means: shown(l) })), lesson.translation);
    },
    understand(lesson) {
        const phrase = make('strong', 'phrase', lesson.sentence);
        phrase.lang = LANGUAGES[session.lang].voice;
        $('prompt').append(phrase);
        if (lesson.sentenceRoman) $('prompt').append(make('small', 'roman wide', lesson.sentenceRoman));
        choices(withDistractors(lesson, 'sentenceTranslation', { n: 2 }).map((l) => ({ value: l.sentenceTranslation })), lesson.sentenceTranslation);
        answers.classList.add('long');
    },
    reply(lesson) {
        const face = make('span', 'tile');
        face.innerHTML = portrait(lesson.who);
        $('prompt').append(face, foreign(lesson.ask.text, lesson.ask.roman, session.lang));
        choices(shuffleArray(lesson.options).map((o) => ({ value: o.text, roman: o.roman, foreign: true, means: o.pt })), lesson.sentence);
        sayLater(lesson.ask.text);
    },
    translate(lesson) {
        promptPicture(lesson, lesson.translation);
        choices(withDistractors(lesson, 'word').map(wordOption), shown(lesson));
    },
    reverse(lesson) {
        $('prompt').append(foreign(shown(lesson), lesson.roman, session.lang));
        choices(meanings(lesson), lesson.translation);
    },
    findWord(lesson) {
        $('prompt').append(make('strong', 'phrase', `Qual delas quer dizer “${lesson.translation}”?`));
        choices(lesson.sentenceWords.map((value, i) => ({ value, roman: lesson.sentenceRomans[i], foreign: true })), targetToken(lesson));
        answers.className = 'answers tokens';
    },
    listenPick(lesson) {
        choices(meanings(lesson), lesson.translation);
    },
    listenChoose(lesson) {
        // As frases da história concorrem com outras frases da história.
        const others = lesson.phrase ? lesson.options.slice(1).map((o) => ({ sentence: o.text })) : distractors(lesson, 'sentence', { n: 2 });
        choices(shuffleArray([lesson, ...others]).map((l) => ({ value: l.sentence, foreign: true })), lesson.sentence);
        answers.classList.add('long');
    },
    fillBlank(lesson) {
        phraseLine(lesson, { gap: true });
        $('prompt').append(make('span', 'meaning', lesson.sentenceTranslation));
        const starts = lesson.fill.startsWith('___');
        // A maiúscula de começo de frase não pode denunciar a resposta.
        const fit = (l) => {
            const text = l.fillAnswer;
            const first = text[0];
            if (starts) return first.toLocaleUpperCase() + text.slice(1);
            const named = bare(shown(l), session.lang)[0];
            return l.fill.startsWith('___') && named === named.toLocaleLowerCase() ? first.toLocaleLowerCase() + text.slice(1) : text;
        };
        const roman = (l) => l.sentenceRomans[l.sentenceWords.indexOf(l.fillAnswer)] || (normalizeAnswer(l.fillAnswer) === normalizeAnswer(bare(shown(l), session.lang)) ? l.roman : '');
        choices(shuffleArray([lesson, ...distractors(lesson, 'fillAnswer')]).map((l) => ({ value: fit(l), roman: roman(l), foreign: true })), lesson.fillAnswer);
    },
    typeGap(lesson) {
        phraseLine(lesson, { gap: true });
        $('prompt').append(make('span', 'meaning', lesson.sentenceTranslation));
        typing(lesson.fillAnswer, 12, 'O que falta na frase?');
    },
    writeWord(lesson) {
        promptPicture(lesson, lesson.translation);
        typing(shown(lesson), 12, `Escreva em ${LANGUAGES[session.lang].pt.toLowerCase()}`, { other: lesson.other, word: bare(shown(lesson), session.lang) });
    },
    orderWords(lesson) {
        $('prompt').append(make('strong', 'phrase', lesson.sentenceTranslation));
        buildSentence(lesson);
    },
    listenBuild: buildSentence,
    // Frase inteira: um deslize a cada ~7 letras ainda conta (ditado).
    listenWrite(lesson) { typing(lesson.sentence, 7, 'Escreva o que ouviu'); },
    matchPairs: renderPairs,
    speak: renderSpeak
};

function renderPairs(target) {
    const { lang, exercise } = session;
    // Quatro pares com traduções diferentes: a palavra da vez e, de preferência, já vistas.
    const near = (l) => Number(l.lesson === target.lesson) * 2 + Number(isSeen(lang, l));
    const others = shuffleArray(course(lang).levels[target.level].filter((l) => l !== target)).sort((a, b) => near(b) - near(a)).slice(0, 3);
    const group = [target, ...others];
    let misses = 0;
    let first = null;
    let left = group.length;

    const press = (btn, side, lesson) => {
        if (session.locked) return;
        if (side === 'word') say(shown(lesson));
        if (first?.btn === btn) {
            btn.classList.remove('picked');
            first = null;
            return;
        }
        if (!first || first.side === side) {
            first?.btn.classList.remove('picked');
            btn.classList.add('picked');
            first = { btn, side, lesson };
            audio.click();
            return;
        }
        const mate = first;
        first = null;
        mate.btn.classList.remove('picked');
        if (mate.lesson !== lesson) {
            // Tropeço no par não custa vida: só sacode e conta.
            misses++;
            note(mate.lesson, true);
            note(lesson, true);
            audio.soft();
            for (const el of [btn, mate.btn]) {
                el.classList.add('shake');
                setTimeout(() => el.classList.remove('shake'), 450);
            }
            return;
        }
        for (const el of [btn, mate.btn]) {
            el.classList.add('right');
            el.disabled = true;
            pulse(el);
        }
        audio.step(group.length - left);
        haptic(8);
        if (--left) return;
        group.forEach((l) => {
            note(l, false);
            // Os pares de apoio também contam como revisão (acerto).
            if (l !== target && isSeen(lang, l)) record(l, true);
        });
        if (session.exercise === exercise) settle(true, '', { note: misses < 3 ? '' : 'Vale rever estas palavras', from: answers });
    };

    const card = (lesson, side) => {
        const btn = make('button', 'key pair');
        btn.dataset.side = side;
        btn.dataset.word = lesson.word;
        if (side === 'word') btn.append(foreign(shown(lesson), lesson.roman, lang));
        else btn.innerHTML = `${lesson.art && lesson.level === 'basico' ? `<span class="tile">${art(lesson.art)}</span>` : ''}<span>${lesson.translation}</span>`;
        btn.onclick = () => press(btn, side, lesson);
        return btn;
    };
    answers.classList.add('pairs');
    const meanings = shuffleArray(group);
    shuffleArray(group).forEach((l, i) => answers.append(card(l, 'word'), card(meanings[i], 'meaning')));
}

function renderSpeak(lesson) {
    const { exercise } = session;
    const { voice } = LANGUAGES[session.lang];
    const phrase = make('strong', 'phrase', lesson.sentence);
    phrase.lang = voice;
    $('prompt').append(phrase);
    if (lesson.sentenceRoman) $('prompt').append(make('small', 'roman wide', lesson.sentenceRoman));
    $('prompt').append(make('span', 'meaning', lesson.sentenceTranslation));

    const btn = make('button', 'mic');
    btn.innerHTML = `${icon('mic', 40)}<i></i><i></i>`;
    btn.setAttribute('aria-label', 'Falar');
    const INVITE = 'Toque no microfone e leia a frase';
    const status = make('p', 'mic-status', INVITE);
    status.setAttribute('role', 'status');
    answers.classList.add('speak');
    answers.append(btn, status, make('p', 'mic-note', 'Quem transcreve é o serviço de voz do seu navegador. O lab não guarda áudio.'));
    skipBtn.hidden = false;
    skipBtn.textContent = 'Não posso falar agora';
    skipBtn.onclick = () => {
        mic.stop();
        if (session.mode !== 'speak') { swapType('speakOff'); return; }
        session.done++;
        nextExercise();
    };

    let tries = 0;
    btn.onclick = async () => {
        if (session.locked) return;
        if (btn.classList.contains('on')) { mic.stop(); return; }
        speech.stop();
        btn.classList.add('on');
        status.textContent = 'Ouvindo…';
        setMood(root, 'listen');
        const result = await mic.listen(voice, (text) => { status.textContent = `“${text}”`; });
        if (session?.exercise !== exercise || session.locked) return;
        btn.classList.remove('on');
        setMood(root, 'idle');
        if (result.error) {
            const blocked = ['not-allowed', 'service-not-allowed', 'audio-capture'].includes(result.error);
            status.textContent = blocked ? 'Sem acesso ao microfone. Libere nas permissões do site ou siga sem falar.'
                : result.error === 'aborted' ? INVITE
                    : result.error === 'no-speech' ? 'Não ouvi nada. Chegue mais perto e tente de novo.' : 'O serviço de voz não respondeu. Tente de novo.';
            return;
        }
        const best = Math.max(...result.heard.map((h) => similarity(h, lesson.sentence)));
        markHeard(phrase, lesson, result.heard.join(' '));
        if (best >= SPEAK_PASS) {
            settle(true, '', { note: `${Math.round(best * 100)}% igual ao texto`, from: btn });
            return;
        }
        tries++;
        audio.soft();
        setMood(root, 'think');
        status.textContent = `Entendi “${result.heard[0]}”. ${tries < 3 ? 'Ouça a frase e tente de novo.' : 'Pode seguir, a gente volta nela depois.'}`;
        if (tries >= 3) skipBtn.textContent = 'Seguir em frente';
    };
}

/** Pinta as palavras da frase que apareceram na transcrição. */
function markHeard(phrase, lesson, heard) {
    const flat = (text) => normalizeAnswer(text, true).replace(/\s/g, '');
    const all = flat(heard);
    let rest = lesson.sentence;
    phrase.replaceChildren();
    for (const word of lesson.sentenceWords) {
        const at = rest.indexOf(word);
        if (at < 0) continue;
        phrase.append(rest.slice(0, at), make('span', all.includes(flat(word)) ? 'heard' : 'missed', word));
        rest = rest.slice(at + word.length);
    }
    phrase.append(rest);
}

/* ---------- Resultado de cada resposta ---------- */

// O caderno é da aula atual. Acertar a repetição preserva a dúvida original.
function note(lesson, missed) {
    const entry = session.notebook.get(lesson.word);
    session.notebook.set(lesson.word, { lesson, missed: missed || !!entry?.missed });
}

function record(lesson, ok) {
    if (session.recorded.has(lesson.word)) return;
    session.recorded.add(lesson.word);
    recordWordResult(session.lang, lesson.word, ok);
}

/** Primeira resposta de cada item: vale para a memória, o ritmo e a precisão. */
function count(ok) {
    const { item, type, lesson } = session.exercise;
    if (session.mode === 'placement') return;
    record(lesson, ok);
    if (item.counted) return;
    item.counted = true;
    session.first++;
    if (ok) session.firstOk++;
    if (type !== 'matchPairs' && type !== 'speak') updatePace(session.lang, ok);
}

function settle(ok, correct, { note: remark = '', from } = {}) {
    if (session.locked) return;
    session.locked = true;
    const { item, type, lesson } = session.exercise;
    // Conhecer a palavra não custa vida nem conta para a memória: ela é testada logo depois.
    const free = FREE_TYPES.has(type);
    note(lesson, !ok && !free);
    if (!free) count(ok);

    const { helped } = session.exercise;
    // O que precisou de ajuda volta no fim da fila, no mesmo formato, até sair sozinho.
    // Depois de duas voltas segue em frente: a aula nunca prende.
    const again = (!ok || helped) && !free && !session.strict && item.retries < MAX_RETRIES;
    if (again) session.queue.push({ ...item, retries: item.retries + 1, forced: type });
    else session.done++;
    let gained = 0;
    if (ok) {
        if (!helped) session.combo++;
        session.bestCombo = Math.max(session.bestCombo, session.combo);
        if (session.mode === 'placement') session.place.right++;
        else {
            gained = helped ? 5 : 10 + Math.min(5, session.combo) * 2;
            session.xp += gained;
            addXp(session.lang, gained, session.bestCombo);
        }
        audio.correct(session.combo);
        haptic(12);
        setMood(root, session.combo >= 5 ? 'cool' : 'happy');
        pulse(from, session.combo >= 5 ? '#ff9a2e' : undefined);
        fly(from, bar, art('star'));
    } else {
        session.combo = 0;
        if (!free) session.mistakes++;
        if (!free && session.mode !== 'placement') session.hearts = Math.max(0, session.hearts - 1);
        audio.wrong();
        haptic([30, 40, 30]);
        setMood(root, 'sad');
        if (!calm()) stage.animate([0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 380);
    }
    updateBar(true);
    showSheet(ok, correct, remark, gained);
}

function updateBar(answered = false) {
    const pending = session.queue.length + (answered ? 0 : 1);
    const pct = Math.min(100, session.done / Math.max(1, session.done + pending) * 100);
    bar.querySelector('i').style.width = `${Math.max(4, pct)}%`;
    bar.setAttribute('aria-valuenow', Math.round(pct));

    const hearts = $('hearts');
    const lost = Number(hearts.dataset.n) > session.hearts;
    hearts.dataset.n = session.hearts;
    hearts.setAttribute('aria-label', `${session.hearts} ${session.hearts === 1 ? 'vida' : 'vidas'}`);
    hearts.innerHTML = `${art('heart')}<b>${session.hearts}</b>`;
    hearts.hidden = ['placement', 'speak'].includes(session.mode);
    if (lost && !calm()) hearts.animate([{ transform: 'none' }, { transform: 'scale(1.5) rotate(-8deg)' }, { transform: 'none' }], 420);

    const combo = $('combo');
    combo.hidden = session.combo < 3;
    combo.innerHTML = `${art('flame')}${session.combo}`;
    combo.setAttribute('aria-label', `${session.combo} acertos seguidos`);
    root.classList.toggle('on-fire', session.combo >= 5);
}

function showSheet(ok, correct, remark, gained) {
    const { type, lesson } = session.exercise;
    skipBtn.hidden = checkBtn.hidden = true;
    sheet.classList.add(ok ? 'right' : 'wrong');
    sheet.querySelector('.sheet-icon').innerHTML = icon(ok ? 'check' : 'close', 28);
    $('feedback-title').textContent = !ok ? (session.exercise.type === 'guess' ? 'Agora você sabe' : session.mode === 'placement' ? 'Sem problema' : 'Quase!') : session.exercise.helped ? 'Agora sim!' : pick(session.combo >= 5 ? HOT_CHEERS : CHEERS);
    $('feedback-message').textContent = ok ? [gained && `+${gained} XP`, remark].filter(Boolean).join(' · ') : [`Resposta: ${correct}`, remark].filter(Boolean).join('. ');
    const sample = $('feedback-example');
    sample.replaceChildren();
    if (type !== 'matchPairs' && type !== 'understand') {
        if (normalizeAnswer(correct) !== normalizeAnswer(lesson.sentence)) {
            const phrase = make('b', '', lesson.sentence);
            phrase.lang = LANGUAGES[session.lang].voice;
            sample.append(phrase, ' ');
        }
        sample.append(lesson.sentenceTranslation);
    }
    nextBtn.textContent = session.hearts <= 0 || (!session.queue.length && !(session.mode === 'placement' && canClimb())) ? 'Ver resultado' : 'Continuar';
    sheet.hidden = false;
    // Ouve a forma certa depois de responder.
    if (type !== 'matchPairs' && type !== 'speak') say(SENTENCE_TYPES.has(type) ? lesson.sentence : shown(lesson));
    nextBtn.focus({ preventScroll: true });
}

const LADDER = Object.keys(PROFILES);
const canClimb = () => session.place.right >= PLACEMENT.pass && LADDER.indexOf(session.place.level) < LADDER.length - 1;

/** Teste de nível: acertou o bastante, sobe para as perguntas do seguinte. */
function placeNext() {
    if (!canClimb()) return false;
    const level = LADDER[LADDER.indexOf(session.place.level) + 1];
    session.place = { level, right: 0 };
    session.queue = buildPlacement(session.lang, level);
    return true;
}

function finish(won) {
    speech.stop();
    const s = session;
    if (s.mode === 'placement') {
        const { level } = s.place;
        setLevel(s.lang, level);
        onFinish({
            won: true, kind: 'placement', lang: s.lang, step: null, xp: 0, combo: 0, news: 0, perfect: false, accuracy: null, words: [],
            hook: { basico: 'Começar pela base é o jeito mais rápido de chegar longe.', intermediario: 'A base você já tem. Aqui começam as conversas de verdade.', expert: 'Você se vira bem. Agora é argumentar, negociar e soar natural.' }[level]
        });
        return;
    }
    let bonus = 0;
    if (won) {
        if (s.mode !== 'speak') bonus = 20 + s.hearts * 5;
        else if (s.xp) bonus = 10;
        if (bonus) addXp(s.lang, bonus, s.bestCombo);
        const lang = getLangData(s.lang);
        lang.lessonsCompleted = (lang.lessonsCompleted || 0) + 1;
        saveData();
    }
    onFinish({
        won, kind: s.mode, lang: s.lang, step: s.step, xp: s.xp + bonus, combo: s.bestCombo, news: s.news,
        perfect: won && s.mistakes === 0 && s.firstOk === s.first && ['lesson', 'test', 'exam'].includes(s.mode), accuracy: s.first ? Math.round(s.firstOk / s.first * 100) : null,
        words: [...s.notebook.values()].sort((a, b) => Number(b.missed) - Number(a.missed))
    });
}

nextBtn.addEventListener('click', () => {
    if (sheet.hidden || !session) return;
    if (session.hearts > 0) nextExercise();
    else finish(false);
});

document.addEventListener('keydown', (ev) => {
    if (!session || root.hidden || document.querySelector('dialog[open]') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'Enter') {
        // Com foco em um botão, o próprio Enter já aciona o clique.
        if (ev.target.closest('button')) return;
        ev.preventDefault();
        if (!sheet.hidden) nextBtn.click();
        else if (!checkBtn.hidden && !checkBtn.disabled) checkBtn.click();
    } else if (/^[1-9]$/.test(ev.key) && !ev.target.matches('input') && !session.locked) {
        answers.querySelector(`[data-key="${ev.key}"]`)?.click();
    }
});
