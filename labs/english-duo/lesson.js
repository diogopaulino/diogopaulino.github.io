import { LANGUAGES, LESSONS, SITUATIONS, UNITS } from './lessons.js';
import { art, icon, mascot, preload, setMood } from './art.js';
import { portrait } from './scenes.js';
import { audio, haptic, mic, speech } from './audio.js';
import { calm, clearFx, fly, pulse } from './fx.js';
import {
    CJK, PROFILES, addXp, buildLessonQueue, buildPlacement, getLangData, isSeen, judgeAnswer, levelOf, normalizeAnswer, paceOf, phraseLessons,
    placeLevel, recordWordResult, saveData, seenLessons, shuffleArray, similarity, updatePace, wordInfo
} from './progress.js';

/*
 * Uma lição é uma fila de itens. Cada item vira um desafio em um de três degraus:
 * reconhecer → lembrar → produzir. O degrau sai da força da palavra na memória, mais ou
 * menos um conforme o ritmo recente, somada ao nível escolhido (progress.js). Formatos em
 * rodízio e palavras misturadas.
 *   dica       o primeiro erro não entrega a resposta: explica o que foi marcado e pede
 *              outra tentativa. Levar a pessoa a se corrigir rendeu mais que repetir a
 *              forma certa para ela (Lyster e Saito, 2010, 15 estudos em sala de aula).
 *   retorno    o que precisou de dica ou errou volta na mesma lição até sair sozinho.
 *   vidas      5; errar de novo depois da dica custa 1. Palavra nova, pares e fala não custam.
 *   XP         10 + 2 × sequência (teto +10) por acerto; com dica, 5; fim: 20 + 5 × vidas.
 *   progresso  concluídos / (concluídos + fila). Palavra nova vale 2, porque o teste
 *              dela volta à fila; assim a barra nunca encolhe.
 */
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
        queue = [...seen, ...LESSONS[lang].filter((l) => !seen.includes(l))].slice(0, 6)
            .map((lesson) => ({ lesson, retries: 0, forced: 'speak' }));
    } else queue = mode === 'placement' ? buildPlacement(lang) : buildLessonQueue(lang, step);

    session = {
        lang, step, mode, queue, used: {}, hearts: MAX_HEARTS, combo: 0, bestCombo: 0, xp: 0, done: 0, mistakes: 0,
        first: 0, firstOk: 0, news: queue.filter((q) => q.isNew).length,
        recorded: new Set(), notebook: new Map(), exercise: null, lastType: null, locked: false,
        listenOff: false, speakOff: false
    };
    $('hearts').dataset.n = MAX_HEARTS;
    if (step) root.dataset.tone = step.unit.index; else delete root.dataset.tone;
    stage.querySelector('.stage-papo').innerHTML = mascot('idle', true);
    preload(LESSONS[lang].map((l) => l.translation));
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
    if (item.isNew) return 'introduce';
    if (item.forced) return item.forced;
    const box = wordInfo(lang, item.lesson.word)?.box || 0;
    const tier = Math.max(0, Math.min(2, (box <= 1 ? 0 : box <= 3 ? 1 : 2) + PROFILES[levelOf(lang)].lift + paceOf(lang)));
    const cjk = CJK.has(lang);
    const hear = canListen();
    const listen = !hear ? 'orderWords' : cjk ? 'listenChoose' : tier === 2 ? 'listenWrite' : 'listenBuild';
    const write = cjk ? 'reverse' : 'writeWord';
    let pool;
    if (item.lesson.phrase) {
        const split = item.lesson.sentenceWords.length > 2;
        const heard = hear ? 'listenChoose' : 'reply';
        pool = [['reply', heard], [split ? 'orderWords' : 'reply', split && hear ? 'listenBuild' : heard, 'speak'], [split ? 'orderWords' : 'reply', hear && !cjk ? 'listenWrite' : heard, 'speak']][tier];
    } else if (!tier) pool = ['situation', 'fillBlank', 'findWord', 'reverse', 'matchPairs', hear ? 'listenPick' : 'translate'];
    else if (tier === 1) pool = ['situation', 'orderWords', write, listen, 'fillBlank', 'matchPairs', 'speak'];
    else pool = ['orderWords', write, listen, 'situation', 'speak'];
    if (seenLessons(lang).length < 4 || session.used.matchPairs) pool = pool.filter((t) => t !== 'matchPairs');
    if (!mic.supported || session.speakOff) pool = pool.filter((t) => t !== 'speak');
    if (pool.includes('findWord') && !targetToken(item.lesson)) pool = pool.filter((t) => t !== 'findWord');
    const times = (t) => session.used[t] || 0;
    const varied = pool.some((t) => t !== session.lastType) ? pool.filter((t) => t !== session.lastType) : pool;
    const least = Math.min(...varied.map(times));
    return pick(varied.filter((t) => times(t) === least));
}

/** A palavra da lição dentro da frase de exemplo, se ela for uma peça inteira da frase. */
function targetToken({ word, fillAnswer, sentenceWords }) {
    const token = sentenceWords.filter((w) => normalizeAnswer(w) === normalizeAnswer(fillAnswer));
    const [a, b] = [normalizeAnswer(word), normalizeAnswer(fillAnswer)];
    return sentenceWords.length > 2 && token.length === 1 && (a === b || (a.length > 3 && a.slice(0, 4) === b.slice(0, 4))) ? token[0] : null;
}

const TAGS = {
    introduce: 'Palavra nova', translate: 'Como se diz?', situation: 'Que palavra combina?', findWord: 'Ache a palavra', reverse: 'O que significa?', listenPick: 'O que você ouviu?',
    fillBlank: 'Complete a frase', writeWord: 'Escreva', orderWords: 'Monte a frase', listenBuild: 'Monte o que ouviu',
    listenWrite: 'Escreva o que ouviu', listenChoose: 'Escolha o que ouviu', reply: 'O que você responde?', matchPairs: 'Ligue os pares', speak: 'Fale em voz alta'
};
const SENTENCE_TYPES = new Set(['fillBlank', 'findWord', 'orderWords', 'listenBuild', 'listenWrite', 'listenChoose', 'speak']);
const LISTEN_TYPES = new Set(['listenPick', 'listenBuild', 'listenWrite', 'listenChoose']);
// Nestes o som entregaria a resposta.
const SILENT_TYPES = new Set(['translate', 'situation', 'writeWord', 'orderWords', 'fillBlank', 'matchPairs']);

function nextExercise() {
    speech.stop();
    clearFx();
    sheet.hidden = true;
    sheet.className = 'sheet';
    session.locked = false;
    const item = session.queue.shift();
    if (!item) { finish(true); return; }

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
    checkBtn.onclick = skipBtn.onclick = null;
    renderTools(type);
    if (session.mode === 'placement') {
        skipBtn.hidden = false;
        skipBtn.textContent = 'Não sei';
        skipBtn.onclick = () => settle(false, shown(item.lesson));
    }
    updateBar();
    setMood(root, LISTEN_TYPES.has(type) ? 'listen' : session.combo >= 5 ? 'cool' : 'idle');
    RENDER[type](item.lesson);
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

function choices(options, correct, { pictures = false } = {}) {
    answers.classList.add(pictures ? 'pictures' : 'choices');
    options.forEach((opt, i) => {
        const btn = make('button', 'key option');
        btn.dataset.key = i + 1;
        btn.dataset.value = opt.value;
        if (opt.art) btn.insertAdjacentHTML('beforeend', `<span class="tile">${art(opt.art)}</span>`);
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

function distractors(lesson, key, n = 3) {
    const taken = new Set([lesson[key]]);
    const out = [];
    for (const other of shuffleArray(LESSONS[session.lang])) {
        if (out.length === n) break;
        if (taken.has(other[key])) continue;
        taken.add(other[key]);
        out.push(other);
    }
    return out;
}

const withDistractors = (lesson, key) => shuffleArray([lesson, ...distractors(lesson, key)]);
const wordOption = (l) => ({ value: shown(l), roman: l.roman, foreign: true, means: l.translation });
const pictureOption = (l) => ({ value: l.translation, art: l.translation, means: shown(l) });

function promptPicture(lesson, text) {
    $('prompt').innerHTML = `<span class="tile">${art(lesson.translation)}</span>`;
    const strong = make('strong', '', text);
    $('prompt').append(strong);
    return strong;
}

/** Divide a palavra em 2 a 4 peças; ideogramas, um a um. Uma peça só não vira quebra-cabeça. */
function pieces(word, lang) {
    if (word.includes(' ')) return word.split(' ');
    const chars = Array.from(word);
    const size = CJK.has(lang) ? (chars.length > 5 ? 2 : 1) : Math.max(chars.length <= 3 ? 1 : 2, Math.ceil(chars.length / 4));
    const out = [];
    for (let i = 0; i < chars.length; i += size) out.push(chars.slice(i, i + size).join(''));
    return out;
}

function renderIntro(lesson) {
    const word = shown(lesson);
    const parts = pieces(word, session.lang);
    promptPicture(lesson).append(foreign(word, lesson.roman, session.lang), make('span', 'meaning', lesson.note ? `${lesson.translation}. ${lesson.note}` : lesson.translation));
    sayLater(word);
    if (parts.length < 2) {
        choices(withDistractors(lesson, 'word').map(wordOption), word);
        return;
    }
    const target = make('div', 'puzzle');
    target.classList.toggle('spaced', word.includes(' '));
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
            const gap = target.children[at];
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
    const others = shuffleArray(LESSONS[session.lang].flatMap((l) => l.sentenceWords)).filter((w) => !own.has(normalizeAnswer(w)));
    const extras = [...new Set(others)].slice(0, lesson.sentenceWords.length < 4 ? 2 : 1);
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
        const chip = make('button', 'key chip', word);
        chip.lang = LANGUAGES[session.lang].voice;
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
        const words = Array.from(line.children, (chip) => chip.textContent);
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

function typing(expected, perChars, label, { other, note: elsewhere } = {}) {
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
    const text = LESSONS[session.lang].map((l) => l.sentence).join('').toLowerCase();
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
        if (!verdict.ok && other && judgeAnswer(input.value, other, perChars).ok) verdict = { ok: true, note: `${elsewhere}. Aqui: ${expected}` };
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
    if (exercise.helped || session.mode === 'placement') return false;
    exercise.helped = true;
    session.combo = 0;
    count(false);
    note(exercise.lesson, true);
    const hint = make('p', 'hint', text);
    hint.setAttribute('role', 'status');
    $('prompt').after(hint);
    audio.soft();
    haptic(20);
    setMood(root, 'think');
    updateBar();
    return true;
}

const RENDER = {
    introduce: renderIntro,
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
        choices(withDistractors(lesson, 'translation').map(pictureOption), lesson.translation, { pictures: true });
    },
    situation(lesson) {
        $('prompt').append(make('strong', 'phrase', SITUATIONS[lesson.translation]));
        const { topics } = UNITS.find((u) => u.topics.includes(lesson.translation));
        const others = shuffleArray(LESSONS[session.lang].filter((l) => !topics.includes(l.translation))).slice(0, 3);
        choices(shuffleArray([lesson, ...others]).map(wordOption), shown(lesson));
    },
    findWord(lesson) {
        const token = targetToken(lesson);
        $('prompt').append(make('strong', 'phrase', `Qual delas quer dizer “${lesson.translation}”?`));
        choices(lesson.sentenceWords.map((value) => ({ value, foreign: true })), token);
        answers.className = 'answers tokens';
    },
    listenPick(lesson) {
        choices(withDistractors(lesson, 'translation').map(pictureOption), lesson.translation, { pictures: true });
    },
    listenChoose(lesson) {
        choices(withDistractors(lesson, 'sentence').map((l) => ({ value: l.sentence, foreign: true })), lesson.sentence);
    },
    fillBlank(lesson) {
        const [before, after = ''] = lesson.fill.split('___');
        const phrase = make('strong', 'phrase');
        phrase.lang = LANGUAGES[session.lang].voice;
        phrase.append(before, make('span', 'blank'), after);
        $('prompt').append(phrase, make('span', 'meaning', lesson.sentenceTranslation));
        choices(shuffleArray(lesson.fillOptions).map((value) => ({ value, foreign: true })), lesson.fillAnswer);
    },
    writeWord(lesson) {
        promptPicture(lesson, lesson.translation);
        typing(shown(lesson), 12, `Escreva em ${LANGUAGES[session.lang].pt.toLowerCase()}`, lesson);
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
    const others = shuffleArray(LESSONS[lang].filter((l) => l.translation !== target.translation))
        .sort((a, b) => Number(isSeen(lang, b)) - Number(isSeen(lang, a))).slice(0, 3);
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
        else btn.innerHTML = `<span class="tile">${art(lesson.translation)}</span><span>${lesson.translation}</span>`;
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
    $('prompt').append(phrase, make('span', 'meaning', lesson.sentenceTranslation));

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
    // Apresentação de palavra nova não custa vida nem conta para o SRS.
    const free = type === 'introduce';
    note(lesson, !ok);
    if (!free) count(ok);
    else {
        // A palavra nova volta testada dois itens depois.
        session.queue.splice(Math.min(2, session.queue.length), 0, { lesson, isNew: false, retries: 0 });
    }

    const { helped } = session.exercise;
    // O que precisou de ajuda volta no fim da fila, no mesmo formato, até sair sozinho.
    // Depois de duas voltas segue em frente: a lição nunca prende.
    const again = (!ok || helped) && !free && session.mode !== 'placement' && item.retries < MAX_RETRIES;
    if (again) session.queue.push({ ...item, retries: item.retries + 1, forced: type });
    else session.done++;
    let gained = 0;
    if (ok) {
        if (!helped) session.combo++;
        session.bestCombo = Math.max(session.bestCombo, session.combo);
        if (session.mode === 'placement') session.known = item.unit;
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
        session.mistakes++;
        if (session.mode === 'placement') {
            session.known = item.unit - 1;
            session.queue = [];
        } else if (!free) session.hearts = Math.max(0, session.hearts - 1);
        audio.wrong();
        haptic([30, 40, 30]);
        setMood(root, 'sad');
        if (!calm()) stage.animate([0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 380);
    }
    updateBar(true);
    showSheet(ok, correct, remark, gained);
}

function updateBar(answered = false) {
    const weight = (it) => (it.isNew ? 2 : 1);
    let pending = session.queue.reduce((n, it) => n + weight(it), 0);
    if (!answered) pending += weight(session.exercise.item);
    const pct = Math.min(100, session.done / Math.max(1, session.done + pending) * 100);
    bar.querySelector('i').style.width = `${Math.max(4, pct)}%`;
    bar.setAttribute('aria-valuenow', Math.round(pct));

    const hearts = $('hearts');
    const lost = Number(hearts.dataset.n) > session.hearts;
    hearts.dataset.n = session.hearts;
    hearts.setAttribute('aria-label', `${session.hearts} ${session.hearts === 1 ? 'vida' : 'vidas'}`);
    hearts.innerHTML = `${art('amor')}<b>${session.hearts}</b>`;
    hearts.hidden = session.mode !== 'lesson' && session.mode !== 'review';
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
    $('feedback-title').textContent = !ok ? (session.mode === 'placement' ? 'Sem problema, paramos aqui' : 'Quase!') : session.exercise.helped ? 'Agora sim!' : pick(session.combo >= 5 ? HOT_CHEERS : CHEERS);
    $('feedback-message').textContent = ok ? [gained && `+${gained} XP`, remark].filter(Boolean).join(' · ') : [`Resposta: ${correct}`, remark].filter(Boolean).join('. ');
    const sample = $('feedback-example');
    sample.replaceChildren();
    if (type !== 'matchPairs') {
        if (normalizeAnswer(correct) !== normalizeAnswer(lesson.sentence)) {
            const phrase = make('b', '', lesson.sentence);
            phrase.lang = LANGUAGES[session.lang].voice;
            sample.append(phrase, ' ');
        }
        sample.append(lesson.sentenceTranslation);
    }
    nextBtn.textContent = session.hearts <= 0 || (session.mode === 'placement' && !session.queue.length) ? 'Ver resultado' : 'Continuar';
    sheet.hidden = false;
    // Ouve a forma certa depois de responder.
    if (type !== 'matchPairs' && type !== 'speak') say(SENTENCE_TYPES.has(type) ? lesson.sentence : shown(lesson));
    nextBtn.focus({ preventScroll: true });
}

function finish(won) {
    speech.stop();
    const s = session;
    if (s.mode === 'placement') {
        const skipped = placeLevel(s.lang, (s.known ?? -1) + 1);
        onFinish({
            won: true, kind: 'placement', lang: s.lang, step: null, xp: 0, combo: 0, news: 0, perfect: false, accuracy: null, words: [], skipped,
            hook: skipped ? `Você já sabe ${skipped} palavras. Elas voltam na revisão dos próximos dias, para confirmar que estão mesmo na memória.` : 'A história e a primeira lição são o melhor ponto de partida.'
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
        perfect: won && s.mistakes === 0 && s.firstOk === s.first && s.mode === 'lesson', accuracy: s.first ? Math.round(s.firstOk / s.first * 100) : null,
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
