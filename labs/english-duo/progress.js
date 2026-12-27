import { CHAPTERS, LANGUAGES, LESSONS, UNITS } from './lessons.js';
import { dialogue } from './dialogues.js';

export const CJK = new Set(['ja', 'ko', 'zh']);
const STORAGE_KEY = 'talk-data-v1';

/**
 * Nível: o que a pessoa diz saber na entrada. Fica em languages[código].level, um por idioma.
 *   skip    paradas que já contam como vistas. As palavras entram na caixa 2 com a marca
 *           assumed e voltam na revisão em até três dias, que confirma ou derruba o nível.
 *           Trocar de nível só desfaz o que ainda tem a marca, nunca o que foi praticado.
 *   lift    degraus somados na escolha do exercício (reconhecer → lembrar → produzir). O
 *           ritmo continua valendo por cima: quem tropeça desce um degrau.
 *   direct  palavra nova cai direto no desafio, sem apresentação.
 */
export const PROFILES = {
    basico: { name: 'Básico', text: 'Começo do zero', mood: 'idle', skip: 0, lift: 0, direct: false },
    intermediario: { name: 'Intermediário', text: 'Sei o essencial', mood: 'happy', skip: 2, lift: 1, direct: false },
    expert: { name: 'Expert', text: 'Quero desafio', mood: 'cool', skip: 4, lift: 2, direct: true }
};

export const ACHIEVEMENTS = [
    { id: 'streak-3', art: 'flame', title: 'Pegando fogo', desc: 'Pratique 3 dias seguidos', check: (d) => getEffectiveStreak(d) >= 3 },
    { id: 'streak-7', art: 'flame', title: 'Semana cheia', desc: 'Pratique 7 dias seguidos', check: (d) => getEffectiveStreak(d) >= 7 },
    { id: 'streak-30', art: 'flame', title: 'Mês inteiro', desc: 'Pratique 30 dias seguidos', check: (d) => getEffectiveStreak(d) >= 30 },
    { id: 'xp-100', art: 'star', title: 'Primeiros 100', desc: 'Some 100 XP', check: (d) => getTotalXp(d) >= 100 },
    { id: 'xp-500', art: 'trophy', title: 'Meio milhar', desc: 'Some 500 XP', check: (d) => getTotalXp(d) >= 500 },
    { id: 'xp-1000', art: 'gem', title: 'Mestre do XP', desc: 'Some 1.000 XP', check: (d) => getTotalXp(d) >= 1000 },
    { id: 'perfect', art: 'target', title: 'Sem tropeço', desc: 'Termine uma lição sem errar', check: (d, ctx) => !!ctx.perfect },
    { id: 'combo-10', art: 'flame', title: 'Imparável', desc: 'Acerte 10 seguidas', check: (d, ctx) => (ctx.combo || 0) >= 10 },
    { id: 'chat-1', art: 'amigo', title: 'Bom de papo', desc: 'Converse com alguém da história', check: (d) => Object.values(d.languages).some((l) => Object.keys(l.nodes || {}).some((n) => n.endsWith('-story'))) },
    { id: 'story-end', art: 'livro', title: 'Última página', desc: 'Devolva o caderno ao dono', check: (d) => Object.values(d.languages).some((l) => l.nodes?.['mundo-story']) },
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
                daily: Object.assign(daily, parsed.daily || {}),
                achievements: parsed.achievements || []
            };
        }
    } catch (e) {
        console.warn('Could not read saved progress', e);
    }
    return { languages: {}, lastLanguage: null, accent: 'us', level: null, daily, achievements: [] };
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
 * Lição da trilha: as palavras novas do passo (apresentadas sem custo de vida e
 * testadas de novo dois itens depois), completadas até LESSON_SIZE vagas com as
 * já vistas do passo e, em seguida, com revisões vencidas do idioma inteiro.
 * Revisão: vencidas primeiro (caixa mais baixa, mais atrasada) e depois as
 * mais fracas. Errou? O item volta para o fim da fila (até 2×): a lição
 * termina quando tudo foi acertado, como nos apps de idioma.
 * As frases usadas na história entram na mesma revisão, com a chave frase:capítulo-turno.
 */
const HOUR_MS = 3600e3;
const DAY_MS = 24 * HOUR_MS;
const INTERVAL_MS = [0, 4 * HOUR_MS, DAY_MS, 3 * DAY_MS, 7 * DAY_MS, 16 * DAY_MS, 35 * DAY_MS];
export const MAX_BOX = 6;
const LESSON_SIZE = 10; // vagas por lição (palavra nova ocupa 2)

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
    delete w.assumed;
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
export const seenLessons = (langCode) => LESSONS[langCode].filter((l) => isSeen(langCode, l));

/** Frases que a pessoa já usou na história, no formato de item de lição. */
export function phraseLessons(langCode) {
    return CHAPTERS.slice(1).flatMap(({ who }, index) => dialogue(langCode, index).turns.map(({ ask, answer, options }, turn) => ({
        phrase: true, who, ask, options, word: `frase:${index}-${turn}`, display: answer.text, roman: answer.roman, translation: answer.pt,
        sentence: answer.text, sentenceTranslation: answer.pt, sentenceWords: answer.text.split(' ')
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

/** Fila da lição. Sem `step`, monta uma revisão geral. */
export function buildLessonQueue(langCode, step = null) {
    const order = weakFirst(langCode);
    const own = step ? step.lessons : [];
    const { direct } = PROFILES[levelOf(langCode)];
    const news = direct ? [] : own.filter((l) => !isSeen(langCode, l));
    const slots = Math.max(0, LESSON_SIZE - 2 * news.length);
    const candidates = [
        ...own.filter((l) => direct || isSeen(langCode, l)),
        ...dueLessons(langCode).sort(order),
        ...seenLessons(langCode).sort(order)
    ];
    const reviews = [...new Set(candidates)].slice(0, slots);
    // Repetir um passo curto sem outras palavras vistas: cada uma volta em dois formatos.
    if (!news.length && reviews.length < 6) reviews.push(...reviews);

    // Revisões embaralhadas; novas entram espalhadas (posições 0, 2, 4…).
    const rq = shuffleArray(reviews);
    const nq = news.slice();
    const queue = [];
    while (rq.length || nq.length) {
        if (nq.length && (queue.length % 2 === 0 || !rq.length)) queue.push({ lesson: nq.shift(), isNew: true, retries: 0 });
        else queue.push({ lesson: rq.shift(), isNew: false, retries: 0 });
    }
    return queue;
}

/**
 * Trilha: prólogo da história e, em cada parada, dois passos de lição e um desafio.
 *   lição    concluída quando todas as palavras do passo foram vistas; por isso
 *            o progresso salvo antes da trilha existir já abre as paradas certas
 *   desafio  (capítulo ou Estouro) abre com as lições da parada e nunca bloqueia
 *            o caminho; fica registrado em languages[código].nodes
 *   domínio  média das caixas das palavras sobre MASTERED_BOX, de 0 a 1
 *   nível    da lição, pela palavra mais fraca: 1 reconhecer (caixa 1), 2 lembrar
 *            (caixa 2) e 3 produzir (caixa 4). Subir pede voltar no prazo da revisão
 */
const MASTERED_BOX = 4;
export const LEVELS = [{ name: 'Reconhecer', box: 1 }, { name: 'Lembrar', box: 2 }, { name: 'Produzir', box: 4 }];

/** Nível da lição e quanto falta (ms) para a palavra mais fraca poder subir. */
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

/**
 * Teste de nível: duas palavras por parada, uma para escolher e outra para produzir.
 * Para no primeiro tropeço. As paradas passadas entram na caixa 2, com a revisão
 * espalhada pelos três dias seguintes: é lá que o "já sei" se confirma.
 */
export function buildPlacement(langCode) {
    return UNITS.flatMap((unit, index) => shuffleArray(LESSONS[langCode].filter((l) => unit.topics.includes(l.translation))).slice(0, 2)
        .map((lesson, i) => ({ lesson, isNew: false, retries: 0, unit: index, forced: i && !CJK.has(langCode) ? 'writeWord' : 'translate' })));
}

export function skipUnits(langCode, count, assumed = false) {
    const { words } = getLangData(langCode);
    // Uma nova medida vale no lugar do que o nível só tinha presumido.
    for (const word of Object.keys(words)) if (words[word].assumed) delete words[word];
    const topics = UNITS.slice(0, count).flatMap((u) => u.topics);
    const known = LESSONS[langCode].filter((l) => topics.includes(l.translation) && !isSeen(langCode, l));
    known.forEach((l, i) => Object.assign(getWordState(langCode, l.word), { box: 2, seen: 1, correct: 1, due: Date.now() + DAY_MS * (1 + i % 3) }, assumed && { assumed }));
    saveData();
    return known.length;
}

/** Guarda o nível do idioma e ajusta o ponto de partida. */
export function setLevel(langCode, id) {
    getLangData(langCode).level = id;
    skipUnits(langCode, PROFILES[id].skip, true);
}

/** Fecha o teste de nível: as paradas passadas contam como vistas e dizem em que nível a pessoa está. */
export function placeLevel(langCode, count) {
    getLangData(langCode).level = Object.keys(PROFILES).findLast((id) => PROFILES[id].skip <= count);
    return skipUnits(langCode, count);
}

export const levelOf = (langCode) => (Object.hasOwn(PROFILES, appData.languages[langCode]?.level) ? appData.languages[langCode].level : 'basico');
export const isStarted = (langCode) => !!appData.languages[langCode]?.level || seenLessons(langCode).length > 0;

export function mastery(langCode, lessons) {
    const sum = lessons.reduce((n, l) => n + Math.min(MASTERED_BOX, wordInfo(langCode, l.word)?.box || 0), 0);
    return lessons.length ? sum / (lessons.length * MASTERED_BOX) : 0;
}

export function buildCourse(langCode) {
    const nodes = appData.languages[langCode]?.nodes || {};
    let open = true;
    const units = UNITS.map((unit, index) => {
        const lessons = LESSONS[langCode].filter((l) => unit.topics.includes(l.translation));
        const half = Math.ceil(lessons.length / 2);
        const steps = [lessons.slice(0, half), lessons.slice(half)].map((group, i) => {
            const done = group.every((l) => isSeen(langCode, l));
            const step = { id: `${unit.id}-${i + 1}`, kind: 'lesson', title: `Lição ${i + 1}`, unit, lessons: group, done, open: open || done, mastery: mastery(langCode, group) };
            open = step.done;
            return step;
        });
        const extra = (id, chapter, unlocked) => ({ id, kind: chapter === undefined ? 'burst' : 'story', chapter, title: chapter === undefined ? 'Estouro' : CHAPTERS[chapter].title, unit, lessons, done: !!nodes[id], open: unlocked || !!nodes[id], mastery: nodes[id] ? 1 : 0 });
        steps.push(extra(`${unit.id}-${unit.finale}`, unit.chapter, steps[1].done));
        if (!index) steps.unshift(extra('prologo', 0, true));
        return { ...unit, index, lessons, steps };
    });
    const steps = units.flatMap((u) => u.steps);
    // Quem já tinha progresso antes da história não volta ao prólogo: ele fica só disponível.
    // Palavra presumida pelo nível não é progresso: a história ainda começa do prólogo.
    const started = seenLessons(langCode).some((l) => !wordInfo(langCode, l.word).assumed);
    const current = steps.find((s) => s.open && !s.done && !(started && s.chapter === 0)) || steps.find((s) => s.open && !s.done) || null;
    return { units, steps, current };
}

export function completeNode(langCode, id) {
    const lang = getLangData(langCode);
    (lang.nodes ??= {})[id] = true;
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
