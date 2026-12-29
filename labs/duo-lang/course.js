/*
 * Lê os arquivos de course/ e monta as aulas. pt.js é a espinha, comum a todos; o arquivo
 * do idioma só é baixado quando alguém o escolhe.
 *   @ unidade.aula
 *   > título da dica | explicação, com **destaque**
 *   palavra | frase com o [alvo] entre colchetes
 * {a/b} são as formas dos EUA e da Inglaterra. (nota) só separa palavras iguais e não aparece.
 */
import spine, { dialogues as meanings } from './course/pt.js';

const rows = (text) => text.trim().split('\n').map((line) => line.trim()).filter(Boolean);
const cells = (line) => line.split('|').map((cell) => cell.trim());
/** Emoji → nome do arquivo em assets/words. */
export const artId = (emoji) => [...emoji].map((ch) => ch.codePointAt(0).toString(16)).filter((code) => code !== 'fe0f').join('-');

export const LEVEL_IDS = ['basico', 'intermediario', 'expert'];

/** Todas as unidades, em ordem, com as palavras em português. */
export const UNITS = [];
{
    let level;
    let unit;
    for (const line of rows(spine)) {
        const [head, ...rest] = cells(line);
        if (head.startsWith('= ')) level = head.slice(2);
        else if (head.startsWith('# ')) {
            const [title, goal, finale] = rest;
            unit = { id: head.slice(2), level, title, goal, chapter: finale.startsWith('story:') ? Number(finale.slice(6)) : null, lessons: [] };
            UNITS.push(unit);
        } else if (head.startsWith('- ')) unit.lessons.push({ id: `${unit.id}.${unit.lessons.length + 1}`, title: head.slice(2), items: [] });
        else unit.lessons.at(-1).items.push({ pt: head, sentence: rest[0], art: rest[1] ? artId(rest[1]) : null });
    }
}
export const unitsOf = (level) => UNITS.filter((unit) => unit.level === level);
export const wordTotal = (level) => unitsOf(level).reduce((sum, unit) => sum + unit.lessons.reduce((n, l) => n + l.items.length, 0), 0);

const EDGE = /^[\s¿¡«“„"'(]+|[\s.,!?;:…»”“"')]+$/g;
const ARTICLE = { es: /^(el|la|los|las|un|una) /i, fr: /^(l'|(le|la|les|un|une|des) )/i, de: /^(der|die|das|ein|eine) /i, it: /^(l'|un'|(il|lo|la|i|gli|le|un|uno|una) )/i };
export const bare = (word, lang) => (ARTICLE[lang] ? word.replace(ARTICLE[lang], '') : word);

/** Lê uma frase com [alvo] e devolve texto, peças e lacuna. */
function readSentence(source) {
    const [, before, target, after] = source.match(/^([^[\]]*)\[([^[\]]+)\]([^[\]]*)$/) || [];
    if (target === undefined) throw Error(`Frase sem um [alvo] só: ${source}`);
    const sentence = source.replace(/[[\]]/g, '');
    return {
        sentence, sentenceWords: sentence.split(' ').map((token) => token.replace(EDGE, '')).filter(Boolean),
        fill: `${before}___${after}`, fillAnswer: target
    };
}

/** Escolhe a forma do país. `side` é 0 para os EUA e 1 para a Inglaterra. */
const local = (text, side) => text.replace(/\{([^{}/]*)\/([^{}/]*)\}/g, (_, us, gb) => (side ? gb : us));

/** Junta a espinha ao arquivo do idioma. Devolve as unidades prontas e os diálogos. */
export function buildCourse(lang, { default: source, dialogues }, side = 0) {
    const blocks = new Map();
    let block;
    for (const line of rows(source)) {
        if (line.startsWith('@ ')) blocks.set(line.slice(2), block = { tip: null, lines: [] });
        else if (line.startsWith('> ')) {
            const [title, text] = cells(local(line.slice(2), side));
            block.tip = { title, text };
        } else block.lines.push(line);
    }
    const units = UNITS.map((unit) => ({
        ...unit,
        lessons: unit.lessons.map((lesson) => {
            const { tip, lines } = blocks.get(lesson.id) || {};
            if (lines?.length !== lesson.items.length) throw Error(`${lang}: ${lesson.id} com ${lines?.length ?? 0} palavras`);
            return {
                ...lesson, tip,
                items: lesson.items.map((item, i) => {
                    const [head, phrase] = cells(local(lines[i], side));
                    const display = head.replace(/ \([^)]*\)$/, '');
                    const other = local(cells(lines[i])[0], 1 - side).replace(/ \([^)]*\)$/, '');
                    return {
                        // A chave salva não muda com o país nem com o artigo.
                        word: bare(local(cells(lines[i])[0], 0), lang),
                        display, other: other !== head && lang === 'en' && other !== display ? other : null,
                        translation: item.pt, art: item.art,
                        level: unit.level, unit: unit.id, lesson: lesson.id, sentenceTranslation: item.sentence,
                        ...readSentence(phrase)
                    };
                })
            };
        })
    }));
    return { units, dialogues: readDialogues(lang, dialogues, side) };
}

const talkBlocks = (text) => {
    const out = {};
    let id;
    for (const line of rows(text)) {
        if (line.startsWith('@ ')) out[id = Number(line.slice(2))] = [];
        else out[id].push(line);
    }
    return out;
};
const MEANINGS = talkBlocks(meanings);

/** Conversas por capítulo: { turns: [{ ask, answer, options }], end }. */
function readDialogues(lang, text, side) {
    const lines = talkBlocks(text);
    return Object.fromEntries(Object.entries(MEANINGS).map(([chapter, pt]) => {
        const own = lines[chapter] || [];
        if (own.length !== pt.length) throw Error(`${lang}: conversa ${chapter} com ${own.length} de ${pt.length} falas`);
        const said = own.map((line, i) => ({ text: local(line, side), pt: pt[i] }));
        const turns = [0, 4, 8].map((at) => ({ ask: said[at], answer: said[at + 1], options: said.slice(at + 1, at + 4) }));
        return [chapter, { turns, end: said[12] }];
    }));
}
