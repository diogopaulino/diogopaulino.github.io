// Lista tudo o que a narração fala: node --experimental-default-type=module tools/voice.mjs > falas.json
import fs from 'node:fs';
import { STORY } from '../src/story.js';
import { EVENTS, ROOM_FACTS } from '../src/facts.js';
import { NIGHTS } from '../src/nights.js';
import { spoken, voiceId } from '../src/voice.js';

const here = new URL('..', import.meta.url).pathname;
const names = fs.readFileSync(`${here}src/interior.js`, 'utf8');
const nameOf = (id) => names.match(new RegExp(`^    ${id}: \\{ name: '([^']+)'`, 'm'))?.[1];
const floors = [...fs.readFileSync(`${here}src/lift.js`, 'utf8').matchAll(/say: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
const out = new Map();
const add = (text, who = 'narrador') => { if (text) out.set(voiceId(text), { text, who }); };
for (const s of STORY) { add(spoken(s.title, s.text)); if (s.quote) add(s.quote.text, 'relato'); }
for (const [, title, text] of EVENTS) add(spoken(title, text));
for (const { cards } of Object.values(NIGHTS)) for (const [, title, text] of cards) add(spoken(title, text));
for (const [id, list] of Object.entries(ROOM_FACTS)) { const n = nameOf(id); if (n) add(spoken(n, list[0])); }
floors.forEach((f) => add(f));
for (const [, t, b] of fs.readFileSync(`${here}src/wreck.js`, 'utf8').matchAll(/t: '([^']+)', b: '([^']+)', at:/g)) add(spoken(t, b));
for (const f of fs.readdirSync(`${here}assets/rooms`).filter((x) => x.endsWith('.json'))) for (const n of JSON.parse(fs.readFileSync(`${here}assets/rooms/${f}`)).notes) add(spoken(n.t, n.b));
process.stdout.write(JSON.stringify(Object.fromEntries(out), null, 1));
