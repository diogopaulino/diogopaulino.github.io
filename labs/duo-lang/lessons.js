import { LEVEL_IDS, buildCourse } from './course.js';

export const LANGUAGES = {
    en: { name: 'English', pt: 'Inglês', voice: 'en-US', hello: 'Hello!', city: 'Nova York', mark: 'us' },
    es: { name: 'Español', pt: 'Espanhol', voice: 'es-ES', hello: '¡Hola!', city: 'Madri' },
    fr: { name: 'Français', pt: 'Francês', voice: 'fr-FR', hello: 'Bonjour !', city: 'Paris' },
    de: { name: 'Deutsch', pt: 'Alemão', voice: 'de-DE', hello: 'Hallo!', city: 'Berlim' },
    it: { name: 'Italiano', pt: 'Italiano', voice: 'it-IT', hello: 'Ciao!', city: 'Florença' },
    ja: { name: '日本語', pt: 'Japonês', voice: 'ja-JP', hello: 'こんにちは！', city: 'Tóquio' },
    ko: { name: '한국어', pt: 'Coreano', voice: 'ko-KR', hello: '안녕하세요!', city: 'Seul' },
    zh: { name: '中文', pt: 'Mandarim', voice: 'zh-CN', hello: '你好！', city: 'Pequim' }
};

/** Inglês dos EUA ou da Inglaterra: muda a voz, a cidade e as palavras. O progresso é um só. */
export const ACCENTS = {
    us: { pt: 'Estados Unidos', voice: 'en-US', city: 'Nova York', mark: 'us', there: 'Na Inglaterra' },
    gb: { pt: 'Inglaterra', voice: 'en-GB', city: 'Londres', mark: 'en', there: 'Nos EUA' }
};
let accent = 'us';
export function setAccent(id) {
    accent = id;
    const { voice, city, mark, there } = ACCENTS[id];
    Object.assign(LANGUAGES.en, { voice, city, mark, there });
}

/** Capítulos da história: o prólogo abre o Básico; cada nível tem quatro. */
export const CHAPTERS = [
    { scene: 'train', title: 'O trem das oito', hook: 'Tem alguém na plataforma que reconhece esse caderno. Aprenda a dizer oi antes de chegar lá.' },
    { scene: 'station', who: 'nina', title: 'Plataforma 3', hook: 'O café do desenho existe, e fica perto.' },
    { scene: 'cafe', who: 'theo', title: 'A janela redonda', hook: 'O dono do caderno toca pela última vez hoje.' },
    { scene: 'street', who: 'iris', title: 'Três esquinas', hook: 'Era ele na janela. Falta chegar à praça antes da última canção.' },
    { scene: 'stage', who: 'leo', title: 'A última canção', hook: 'O caderno está pronto para o próximo trem.' },
    { scene: 'station', who: 'nina', title: 'Um mês depois', hook: 'Se o caderno voltou, alguém o trouxe. O café é um bom lugar para perguntar.' },
    { scene: 'cafe', who: 'theo', title: 'Forno quebrado', hook: 'Uma senhora, perto da praça. Já é mais do que você tinha ontem.' },
    { scene: 'street', who: 'iris', title: 'O casaco azul', hook: 'Ela aceitou conversar. Falta saber o que ela quer contar.' },
    { scene: 'stage', who: 'leo', title: 'Vinte anos antes', hook: 'As canções tinham duas assinaturas desde o começo.' },
    { scene: 'station', who: 'nina', title: 'A carta', hook: 'A editora quer o caderno. Descubra o que ela oferece em troca.' },
    { scene: 'cafe', who: 'theo', title: 'A contraproposta', hook: 'Negócio fechado. Mas quem contou aos jornais?' },
    { scene: 'street', who: 'iris', title: 'Quem contou?', hook: 'Só resta uma pessoa a quem perguntar, e ela vai estar na praça.' },
    { scene: 'stage', who: 'leo', title: 'Página em branco', hook: 'A história agora é sua, na língua que você escolheu.' }
];

const ready = new Map();
const key = (lang) => (lang === 'en' ? `en-${accent}` : lang);

/** Baixa o curso do idioma na primeira vez. As outras funções só valem depois disso. */
export async function openCourse(lang) {
    if (ready.has(key(lang))) return;
    const { units, dialogues } = buildCourse(lang, await import(`./course/${lang}.js`), accent === 'gb' ? 1 : 0);
    const lessons = units.flatMap((unit) => unit.lessons);
    const items = lessons.flatMap((lesson) => lesson.items);
    ready.set(key(lang), {
        units, dialogues, items, tips: new Map(lessons.map((lesson) => [lesson.id, lesson])),
        levels: Object.fromEntries(LEVEL_IDS.map((level) => [level, items.filter((item) => item.level === level)]))
    });
}
export const course = (lang) => ready.get(key(lang));
