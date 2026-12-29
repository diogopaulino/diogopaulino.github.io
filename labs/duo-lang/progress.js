import { CHAPTERS, LANGUAGES, course } from './lessons.js';
import { CJK, LEVEL_IDS, unitsOf } from './course.js';

export { CJK };
// O nome antigo da chave fica: é nela que está o progresso de quem já praticava.
const STORAGE_KEY = 'talk-data-v1';

/**
 * Cada nível é um curso próprio, com vocabulário, gramática e histórias diferentes. A escolha
 * fica em languages[código].level e pode mudar a qualquer hora sem perder nada.
 *   lift  degraus somados na escolha do exercício (reconhecer → lembrar → produzir)
 *   meet  palavra nova: 'show' apresenta e monta; 'guess' pede para deduzir pelo contexto
 */
export const PROFILES = {
    basico: { name: 'Básico', text: 'Do zero à primeira viagem', mood: 'idle', lift: 0, meet: 'show' },
    intermediario: { name: 'Intermediário', text: 'Conversar e contar histórias', mood: 'happy', lift: 0, meet: 'guess' },
    expert: { name: 'Expert', text: 'Argumentar e negociar', mood: 'cool', lift: 1, meet: 'guess' }
};

export const ACHIEVEMENTS = [
    { id: 'streak-3', art: 'flame', title: 'Pegando fogo', desc: 'Pratique 3 dias seguidos', check: (d) => getEffectiveStreak(d) >= 3 },
    { id: 'streak-7', art: 'flame', title: 'Semana cheia', desc: 'Pratique 7 dias seguidos', check: (d) => getEffectiveStreak(d) >= 7 },
    { id: 'streak-30', art: 'flame', title: 'Mês inteiro', desc: 'Pratique 30 dias seguidos', check: (d) => getEffectiveStreak(d) >= 30 },
    { id: 'xp-100', art: 'star', title: 'Primeiros 100', desc: 'Some 100 XP', check: (d) => getTotalXp(d) >= 100 },
    { id: 'xp-500', art: 'trophy', title: 'Meio milhar', desc: 'Some 500 XP', check: (d) => getTotalXp(d) >= 500 },
    { id: 'xp-1000', art: 'gem', title: 'Mestre do XP', desc: 'Some 1.000 XP', check: (d) => getTotalXp(d) >= 1000 },
    { id: 'perfect', art: 'target', title: 'Sem tropeço', desc: 'Termine uma aula sem errar', check: (d, ctx) => !!ctx.perfect },
    { id: 'combo-10', art: 'flame', title: 'Imparável', desc: 'Acerte 10 seguidas', check: (d, ctx) => (ctx.combo || 0) >= 10 },
    { id: 'chat-1', art: 'friends', title: 'Bom de papo', desc: 'Converse com alguém da história', check: (d) => Object.values(d.languages).some((l) => Object.keys(l.nodes || {}).some((n) => n.endsWith('-story'))) },
    { id: 'story-end', art: 'book', title: 'Última página', desc: 'Devolva o caderno ao dono', check: (d) => Object.values(d.languages).some((l) => l.nodes?.['mundo-story']) },
    { id: 'exam', art: 'cap', title: 'Diploma', desc: 'Passe na prova final de um nível', check: (d) => Object.values(d.languages).some((l) => LEVEL_IDS.some((id) => l.nodes?.[`${id}-exam`])) },
    { id: 'burst-150', art: 'bubbles', title: 'Dedo rápido', desc: 'Faça 150 pontos no Estouro', check: (d) => Object.values(d.languages).some((l) => (l.burstBest || 0) >= 150) },
    { id: 'polyglot-3', art: 'chat', title: 'Poliglota', desc: 'Pratique 3 idiomas', check: (d) => Object.values(d.languages).filter((l) => l.xp > 0).length >= 3 },
    { id: 'polyglot-5', art: 'globe', title: 'Volta ao mundo', desc: 'Pratique 5 idiomas', check: (d) => Object.keys(d.languages).length >= 5 }
];

function loadData() {
    const daily = { lastDate: null, streak: 0, longestStreak: 0, history: {}, goalXp: 30 };
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            return {
                languages: parsed.languages || {},
                lastLanguage: Object.hasOwn(LANGUAGES, parsed.lastLanguage) ? parsed.lastLanguage : null,
                accent: parsed.accent === 'gb' ? 'gb' : 'us',
                level: Object.hasOwn(PROFILES, parsed.level) ? parsed.level : null,
                roman: parsed.roman !== false,
                daily: Object.assign(daily, parsed.daily || {}),
                achievements: parsed.achievements || []
            };
        }
    } catch (e) {
        console.warn('Could not read saved progress', e);
    }
    return { languages: {}, lastLanguage: null, accent: 'us', level: null, roman: true, daily, achievements: [] };
}

export const appData = loadData();

export function saveData() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch (e) {
        console.warn('Could not save progress', e);
    }
}

export function getLangData(code) {
    if (!appData.languages[code]) {
        appData.languages[code] = { xp: 0, lessonsCompleted: 0, bestStreak: 0, words: {} };
    }
    return appData.languages[code];
}

export function getTotalXp(data = appData) {
    return Object.values(data.languages).reduce((sum, l) => sum + (l.xp || 0), 0);
}

export function formatLocalDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function todayStr() {
    return formatLocalDate(new Date());
}

function shiftDateStr(dateStr, days) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    dt.setDate(dt.getDate() + days);
    return formatLocalDate(dt);
}

export function getEffectiveStreak(data = appData) {
    const daily = data.daily;
    if (!daily.lastDate) return 0;
    const today = todayStr();
    const yesterday = shiftDateStr(today, -1);
    if (daily.lastDate === today || daily.lastDate === yesterday) return daily.streak;
    return 0;
}

function registerDailyActivity(xpEarned) {
    const today = todayStr();
    const daily = appData.daily;

    if (daily.lastDate !== today) {
        const yesterday = shiftDateStr(today, -1);
        daily.streak = (daily.lastDate === yesterday) ? daily.streak + 1 : 1;
        daily.lastDate = today;
        daily.longestStreak = Math.max(daily.longestStreak || 0, daily.streak);
    }

    daily.history[today] = (daily.history[today] || 0) + xpEarned;
    saveData();
}

export function addXp(langCode, amount, combo = 0) {
    const lang = getLangData(langCode);
    lang.xp += amount;
    lang.bestStreak = Math.max(lang.bestStreak || 0, combo);
    registerDailyActivity(amount);
}

/** Devolve as conquistas recém-liberadas. */
export function unlockAchievements(ctx = {}) {
    const fresh = ACHIEVEMENTS.filter((a) => !appData.achievements.includes(a.id) && a.check(appData, ctx));
    if (fresh.length) {
        appData.achievements.push(...fresh.map((a) => a.id));
        saveData();
    }
    return fresh;
}

/**
 * Revisão espaçada (SRS) — caixas de Leitner com prazo.
 *   caixa 0 = nunca vista; 1…6 = aprendendo → dominada.
 *   Acerto no prazo: caixa + 1 e próxima revisão em INTERVAL_MS[caixa]
 *           (0 · 4 h · 1 d · 3 d · 7 d · 16 d · 35 d — curva do esquecimento).
 *   Acerto antes do prazo: treina, mas não sobe. O que fixa é o intervalo entre as
 *           sessões, e não repetir no mesmo dia (Kim e Webb, 2022, 48 experimentos).
 *   Erro (lapso): volta para a caixa 1 e fica devida agora.
 *   Só a 1ª resposta de cada palavra numa lição mexe na caixa — repetir a
 *   mesma palavra 3× na mesma sessão não vale por 3 dias de memória.
 * Revisão: vencidas primeiro (caixa mais baixa, mais atrasada) e depois as mais fracas.
 * As frases usadas na história entram na mesma revisão, com a chave frase:capítulo-turno.
 */
const HOUR_MS = 3600e3;
const DAY_MS = 24 * HOUR_MS;
const INTERVAL_MS = [0, 4 * HOUR_MS, DAY_MS, 3 * DAY_MS, 7 * DAY_MS, 16 * DAY_MS, 35 * DAY_MS];
export const MAX_BOX = 6;
const REVIEW_SIZE = 14;

export function getWordState(langCode, word) {
    const lang = getLangData(langCode);
    if (!lang.words[word]) lang.words[word] = { box: 0, seen: 0, correct: 0, lapses: 0, due: 0 };
    const w = lang.words[word];
    // Migração do formato antigo (caixa 0–4, sem prazo): fica revisável já.
    if (typeof w.due !== 'number') w.due = 0;
    if (typeof w.lapses !== 'number') w.lapses = 0;
    if (w.seen > 0 && w.box < 1) w.box = 1;
    return w;
}

export function recordWordResult(langCode, word, isCorrect) {
    const w = getWordState(langCode, word);
    const now = Date.now();
    w.seen++;
    w.last = now;
    if (isCorrect) {
        w.correct++;
        if (w.due <= now) {
            w.box = Math.min(MAX_BOX, Math.max(1, w.box + 1));
            w.due = now + INTERVAL_MS[w.box];
        }
    } else {
        w.lapses++;
        w.box = 1;
        w.due = now;
    }
    saveData();
}

export function wordInfo(langCode, word) {
    return appData.languages[langCode]?.words?.[word] || null;
}

export const isSeen = (langCode, lesson) => wordInfo(langCode, lesson.word)?.seen > 0;
export const seenLessons = (langCode) => course(langCode).items.filter((l) => isSeen(langCode, l));

/** Frases que a pessoa já usou na história, no formato de item de lição. */
export function phraseLessons(langCode) {
    return CHAPTERS.slice(1).flatMap(({ who }, index) => course(langCode).dialogues[index + 1].turns.map(({ ask, answer, options }, turn) => ({
        phrase: true, who, ask, options, word: `frase:${index}-${turn}`, display: answer.text, roman: answer.roman, translation: answer.pt,
        sentence: answer.text, sentenceRoman: answer.roman, sentenceTranslation: answer.pt, sentenceWords: answer.text.split(' ').map((w) => w.replace(/^[¿¡]+|[.,!?…。]+$/g, '')).filter(Boolean)
    }))).filter((l) => isSeen(langCode, l));
}

/** Palavras e frases já vistas cuja revisão venceu. */
export function dueLessons(langCode, now = Date.now()) {
    return [...seenLessons(langCode), ...phraseLessons(langCode)].filter((l) => (wordInfo(langCode, l.word).due || 0) <= now);
}

export function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function weakFirst(langCode) {
    const info = (l) => wordInfo(langCode, l.word) || {};
    return (a, b) => ((info(a).box || 0) - (info(b).box || 0)) || ((info(a).due || 0) - (info(b).due || 0));
}

/**
 * Aula de quatro palavras: dica → conhecer duas → reconhecer as duas → conhecer e reconhecer as
 * outras → revisão do que venceu → lembrar → mais revisão → produzir. Cada palavra aparece em
 * quatro momentos separados por outras, cada vez com menos ajuda: puxar da memória e espaçar
 * fixa mais que reler. Refazer a aula pula as apresentações.
 */
export function buildLessonQueue(langCode, step = null) {
    const order = weakFirst(langCode);
    const due = dueLessons(langCode).sort(order);
    const card = (lesson, extra) => ({ lesson, retries: 0, ...extra });
    if (!step) {
        const list = [...new Set([...due, ...seenLessons(langCode).sort(order)])].slice(0, REVIEW_SIZE);
        if (list.length < 6) list.push(...list);
        return shuffleArray(list).map((l) => card(l));
    }
    const { items, id, tip } = step.lesson;
    const known = items.every((l) => isSeen(langCode, l));
    const back = shuffleArray(due.filter((l) => !items.includes(l)).slice(0, 4)).map((l) => card(l));
    const meet = (pair) => (known ? shuffleArray(pair).map((l) => card(l, { tier: 0 })) : [...pair.map((l) => card(l, { isNew: true })), ...shuffleArray(pair).map((l) => card(l, { tier: 0 }))]);
    return [
        ...(known ? [] : [{ tip, lessonId: id, lesson: items[0], retries: 0 }]),
        ...meet(items.slice(0, 2)), ...meet(items.slice(2)),
        ...back.slice(0, 2), ...shuffleArray(items).map((l) => card(l, { tier: 1 })),
        ...back.slice(2), ...shuffleArray(items).map((l) => card(l, { tier: 2 }))
    ];
}

/** Prova: sem dica nem repetição. Metade lembra, metade produz. */
export function buildTest(items, size) {
    return shuffleArray(items).slice(0, size).map((lesson, i) => ({ lesson, retries: 0, tier: 1 + i % 2 }));
}

/** Teste de nível: quatro perguntas por nível. Três certas levam ao seguinte. */
export const PLACEMENT = { size: 4, pass: 3 };
export function buildPlacement(langCode, level) {
    const items = shuffleArray(course(langCode).levels[level]);
    return items.slice(0, PLACEMENT.size).map((lesson, i) => ({ lesson, retries: 0, forced: ['translate', 'fillBlank', 'understand', 'orderWords'][i] }));
}

const MASTERED_BOX = 4;
export const LEVELS = [{ name: 'Reconhecer', box: 1 }, { name: 'Lembrar', box: 2 }, { name: 'Produzir', box: 4 }];

/** Degrau de memória da aula (palavra mais fraca) e quanto falta, em ms, para poder subir. */
export function stepLevel(langCode, lessons, now = Date.now()) {
    const infos = lessons.map((l) => wordInfo(langCode, l.word) || { box: 0, due: 0 });
    const weakest = Math.min(...infos.map((w) => w.box));
    return {
        level: LEVELS.filter((l) => weakest >= l.box).length,
        wait: Math.max(0, ...infos.filter((w) => w.box === weakest).map((w) => (w.due || 0) - now))
    };
}

/** Quanto falta (ms) para a próxima revisão do idioma, ou null sem nada marcado. */
export function nextReview(langCode, now = Date.now()) {
    const dues = [...seenLessons(langCode), ...phraseLessons(langCode)].map((l) => wordInfo(langCode, l.word).due - now);
    return dues.length ? Math.max(0, Math.min(...dues)) : null;
}

/**
 * Ritmo: escada ponderada (Kaernbach, 1991). Acerto de primeira soma 0,1 e tropeço tira
 * 0,57 = 0,1 × 0,85 / 0,15, então a dificuldade se equilibra perto de 85% de acerto. O
 * alvo é referência de treino perceptivo (Wilson et al., 2019), não uma lei para idiomas.
 * Arredondado, vale −1, 0 ou +1 degrau na escolha do exercício.
 */
export const paceOf = (langCode) => Math.round(getLangData(langCode).pace || 0);
export function updatePace(langCode, ok) {
    const lang = getLangData(langCode);
    lang.pace = Math.max(-1, Math.min(1, (lang.pace || 0) + (ok ? 0.1 : -0.57)));
}

export function setLevel(langCode, id) {
    getLangData(langCode).level = id;
    saveData();
}
export const levelOf = (langCode) => (Object.hasOwn(PROFILES, appData.languages[langCode]?.level) ? appData.languages[langCode].level : 'basico');
export const isStarted = (langCode) => !!appData.languages[langCode]?.level;

export function mastery(langCode, lessons) {
    const sum = lessons.reduce((n, l) => n + Math.min(MASTERED_BOX, wordInfo(langCode, l.word)?.box || 0), 0);
    return lessons.length ? sum / (lessons.length * MASTERED_BOX) : 0;
}

/** Aulas concluídas em um nível, de 0 a 1. Não precisa do curso baixado. */
export function levelProgress(langCode, level) {
    const nodes = appData.languages[langCode]?.nodes || {};
    const ids = unitsOf(level).flatMap((unit) => unit.lessons.map((lesson) => lesson.id));
    return ids.filter((id) => nodes[id]).length / ids.length;
}

/**
 * Trilha de um nível. Cada unidade tem três aulas, um capítulo da história (ou o Estouro) e uma
 * prova; o nível fecha com a prova final.
 *   aula      abre quando a anterior termina
 *   capítulo  abre com as três aulas da unidade e nunca bloqueia o caminho
 *   prova     sempre aberta: quem já sabe passa e pula as aulas da unidade
 *   final     abre com todas as aulas do nível
 */
export function buildPath(langCode, level = levelOf(langCode)) {
    const nodes = appData.languages[langCode]?.nodes || {};
    let open = true;
    const units = course(langCode).units.filter((unit) => unit.level === level).map((unit, index) => {
        const items = unit.lessons.flatMap((lesson) => lesson.items);
        const node = (id, kind, title, extra) => ({ id, kind, title, unit, items, done: !!nodes[id], ...extra, open: extra.open || !!nodes[id] });
        const steps = unit.lessons.map((lesson) => {
            const step = node(lesson.id, 'lesson', lesson.title, { lesson, items: lesson.items, open });
            open = step.done;
            return step;
        });
        const learned = steps.every((step) => step.done);
        steps.push(unit.chapter
            ? node(`${unit.id}-story`, 'story', CHAPTERS[unit.chapter].title, { chapter: unit.chapter, open: learned })
            : node(`${unit.id}-burst`, 'burst', 'Estouro', { open: learned }));
        steps.push(node(`${unit.id}-test`, 'test', 'Prova da unidade', { open: true, skips: !learned }));
        if (!index && level === 'basico') steps.unshift(node('prologo', 'story', CHAPTERS[0].title, { chapter: 0, open: true }));
        return { ...unit, index, items, steps, learned };
    });
    const exam = { id: `${level}-exam`, kind: 'exam', title: `Prova final: ${PROFILES[level].name}`, items: units.flatMap((u) => u.items), done: !!nodes[`${level}-exam`], open: units.every((u) => u.learned) };
    const steps = [...units.flatMap((u) => u.steps), exam];
    return { level, units, exam, steps, current: steps.find((s) => s.open && !s.done) || null };
}

/** Marca o passo. Passar na prova vale as aulas da unidade: o que era novo entra na revisão. */
export function completeNode(langCode, step) {
    const nodes = getLangData(langCode).nodes ??= {};
    nodes[step.id] = true;
    if (step.kind === 'test') {
        step.unit.lessons.forEach((lesson) => { nodes[lesson.id] = true; });
        step.items.filter((l) => !isSeen(langCode, l)).forEach((l, i) => Object.assign(getWordState(langCode, l.word), { box: 2, seen: 1, correct: 1, due: Date.now() + DAY_MS * (1 + i % 3) }));
    }
    saveData();
}

/**
 * Corrige respostas digitadas como os apps de idioma: ignora maiúsculas,
 * pontuação e espaços extras; acento faltando passa com aviso; um erro de
 * digitação a cada ~12 letras passa como "quase" (distância de Levenshtein).
 */
export function normalizeAnswer(s, stripAccents = false) {
    let t = String(s || '').normalize('NFC').toLowerCase()
        .replace(/[’‘`´]/g, "'")
        .replace(/[.,!?¿¡。、！？，；;:"“”«»()\-–—]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (stripAccents) t = t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').normalize('NFC');
    return t;
}

export function levenshtein(a, b) {
    if (a === b) return 0;
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        let prev = row[0];
        row[0] = i;
        for (let j = 1; j <= b.length; j++) {
            const tmp = row[j];
            row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
            prev = tmp;
        }
    }
    return row[b.length];
}

export function judgeAnswer(input, expected, perChars = 12) {
    const a = normalizeAnswer(input);
    const b = normalizeAnswer(expected);
    if (!a) return { ok: false };
    if (a === b) return { ok: true };
    if (normalizeAnswer(input, true) === normalizeAnswer(expected, true)) {
        return { ok: true, note: `Atenção aos acentos: ${expected}` };
    }
    const allowed = Math.floor(b.length / perChars);
    if (allowed >= 1 && levenshtein(normalizeAnswer(input, true), normalizeAnswer(expected, true)) <= allowed) {
        return { ok: true, note: `Quase perfeito! O certo é: ${expected}` };
    }
    return { ok: false };
}

/** Semelhança de 0 a 1 entre o que o navegador ouviu e a frase pedida. */
export function similarity(heard, expected) {
    const a = normalizeAnswer(heard, true).replace(/\s/g, '');
    const b = normalizeAnswer(expected, true).replace(/\s/g, '');
    const size = Math.max(a.length, b.length);
    return size ? 1 - levenshtein(a, b) / size : 0;
}
