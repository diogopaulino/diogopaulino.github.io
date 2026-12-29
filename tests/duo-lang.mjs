// Currículo do Duo Lang: node tests/duo-lang.mjs [idiomas]
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { CJK, UNITS, buildCourse, romanize, wordTotal } from '../labs/duo-lang/course.js';

const all = ['en', 'es', 'fr', 'de', 'it', 'ja', 'ko', 'zh'];
const picked = process.argv.slice(2);
const errors = [];
const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');

assert.deepEqual(['basico', 'intermediario', 'expert'].map(wordTotal), [120, 96, 96]);
const pt = UNITS.flatMap((u) => u.lessons.flatMap((l) => l.items));
assert.equal(new Set(pt.map((i) => i.pt)).size, pt.length, 'palavra repetida em pt.js');
for (const { art, pt: word } of pt) {
    if (art && !await stat(new URL(`../labs/duo-lang/assets/words/${art}.webp`, import.meta.url)).catch(() => 0)) errors.push(`sem ilustração: ${word} (${art})`);
}
assert.equal(romanize('안녕하세요'), 'annyeonghaseyo');
assert.equal(romanize('감사합니다'), 'gamsahamnida');

for (const lang of picked.length ? picked : all) {
    const module = await import(`../labs/duo-lang/course/${lang}.js`);
    for (const side of lang === 'en' ? [0, 1] : [0]) {
        let course;
        try { course = buildCourse(lang, module, side); } catch (error) { errors.push(error.message); continue; }
        const lessons = course.units.flatMap((u) => u.lessons);
        const items = lessons.flatMap((l) => l.items);
        const say = (where, text) => errors.push(`${lang} ${where}: ${text}`);
        const twice = (list, label) => list.forEach((v, i) => { if (list.indexOf(v) !== i) say(label, `repetido “${v}”`); });
        twice(items.map((i) => i.word), 'palavra');
        twice(items.map((i) => plain(i.sentence)), 'frase');
        for (const { id, tip, items: own } of lessons) {
            if (!tip?.title || !tip.text) { say(id, 'sem dica'); continue; }
            if (tip.title.length > 60) say(id, `título da dica com ${tip.title.length} letras`);
            if (tip.text.length < 60 || tip.text.length > 340) say(id, `dica com ${tip.text.length} letras`);
            if ((tip.text.match(/\*\*/g) || []).length % 2) say(id, 'destaque sem fechar');
            for (const item of own) {
                if (/[{}[\]|]|undefined/.test(item.sentence + item.display + item.fillAnswer)) say(id, `sobrou marcação em “${item.sentence}”`);
                if (item.sentenceWords.length < 2) say(id, `frase curta demais “${item.sentence}”`);
                if (CJK.has(lang) && (!item.roman || item.sentenceRomans.some((r) => !r))) say(id, `sem leitura “${item.sentence}”`);
                if (CJK.has(lang) && /[^\x00-\u024f\u1e00-\u1eff\u2010-\u2027]/.test(item.sentenceRoman.normalize('NFC'))) say(id, `leitura com escrita do idioma “${item.sentenceRoman}”`);
            }
            twice(own.map((i) => plain(i.fillAnswer)), `${id} lacuna`);
        }
        for (const [chapter, { turns }] of Object.entries(course.dialogues)) {
            for (const { options, ask } of turns) {
                twice(options.map((o) => o.text), `conversa ${chapter}`);
                if (['ja', 'zh'].includes(lang) && !(ask.roman && options.every((o) => o.roman))) say(`conversa ${chapter}`, 'sem leitura');
            }
        }
    }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`Currículo conferido: ${pt.length} palavras por idioma, ${UNITS.length} unidades.`);
