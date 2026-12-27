// Ravi 1·2·3: toda frase que o jogo fala precisa do seu áudio gravado.
//   node --test tests/ravi-voice.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { everyLine, slug } from '../labs/ravi-123/falas.js';

const dir = new URL('../labs/ravi-123/voz/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.mp3'));

test('cada frase tem um arquivo próprio e não vazio', () => {
    const lines = everyLine();
    assert.equal(new Set(lines.map(slug)).size, lines.length, 'duas frases com o mesmo nome de arquivo');
    const missing = lines.filter((s) => !files.includes(`${slug(s)}.mp3`));
    assert.deepEqual(missing, [], 'frases sem áudio');
    for (const s of lines) assert.ok(statSync(new URL(`${slug(s)}.mp3`, dir)).size > 1500, `áudio vazio: ${s}`);
});

test('não sobra áudio de frase que saiu do jogo', () => {
    const used = new Set(everyLine().map((s) => `${slug(s)}.mp3`));
    assert.deepEqual(files.filter((f) => !used.has(f)), []);
});

test('as cenas só falam frases de falas.js', () => {
    const code = readFileSync(new URL('../labs/ravi-123/scenes.js', import.meta.url), 'utf8');
    const loose = [...code.matchAll(/\b(?:say|tell|ask)\(\s*(['"`][^)]*)/g)].map((m) => m[1]);
    assert.deepEqual(loose, []);
});
