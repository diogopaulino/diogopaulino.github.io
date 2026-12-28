// Motor do Pedalboard rodando no Node: pedais, amplificadores, IRs e timbres.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const lab = new URL('../labs/pedalboard/', import.meta.url), from = p => import(new URL(p, lab));
const { PEDALS, AMPS, defaults } = await from('dsp/catalog.js');
const { Amp } = await from('dsp/amp.js');
const { Convolver } = await from('dsp/base.js');
const { Engine } = await from('dsp/engine.js');
const { TUNINGS } = await from('dsp/sampler.js');
const { readWav, writeWav } = await from('ir/wav.js');
const tools = await from('ir/tools.js');
const { cabinet } = await from('ir/model.js');
const { FACTORY, render } = await from('ir/project.js');
const { PRESETS, BANKS, build } = await from('presets.js');
const { GROOVES, RIFF_LIST, riff } = await from('riffs.js');
const { unpack } = await from('bank.js');

const FS = 48000, N = 128;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// Corda sintética: harmônicos que decaem, ~0,4 V de pico, com ataque a cada meio segundo.
const string = Float64Array.from({ length: FS }, (_, i) => { const t = (i % 24000) / FS; let y = 0; for (let k = 1; k < 9; k++) y += Math.sin(2 * Math.PI * 110 * k * t) * Math.exp(-t * (2 + k)) / k; return y * .25; });
const edges = spec => {
    const set = f => Object.fromEntries(spec.params.map(p => [p.id, f(p)]));
    const pick = u => p => p.steps ? Math.round(u() * (p.steps.length - 1)) : p.min === undefined ? u() : p.min + (p.max - p.min) * u();
    return [defaults(spec), set(pick(() => 0)), set(pick(() => 1)), set(pick(rnd)), set(pick(rnd)), set(pick(rnd))];
};
const summary = (x, from = 0) => { let top = 0, sum = 0, dc = 0; for (let i = from; i < x.length; i++) { top = Math.max(top, Math.abs(x[i])); sum += x[i] ** 2; dc += x[i]; } const n = x.length - from; return { top, rms: Math.sqrt(sum / n), dc: Math.abs(dc / n), ok: Number.isFinite(sum) }; };

for (const [id, spec] of Object.entries(PEDALS)) {
    for (const [k, params] of edges(spec).entries()) {
        const fx = new spec.make(FS, 2), stereo = fx.process.length === 3 && id !== 'portao', out = new Float64Array(FS);
        fx.set(params);
        for (let i = 0; i + N <= FS; i += N) {
            const l = string.slice(i, i + N), r = string.slice(i, i + N);
            if (stereo) fx.process(l, r, N); else fx.process(l, N, string.subarray(i, i + N));
            out.set(l, i);
        }
        const s = summary(out, 4800);
        assert.ok(s.ok, `${id} ${k}: valor inválido`);
        assert.ok(s.top < 40, `${id} ${k}: pico de ${s.top.toFixed(1)} V`);
        assert.ok(s.dc < .02 + s.rms * .1, `${id} ${k}: corrente contínua de ${s.dc.toFixed(3)}`);
        if (k === 0 && id !== 'afinador') assert.ok(s.rms > .004, `${id}: mudo no ajuste de fábrica`);
    }
}

for (const [id, spec] of Object.entries(AMPS)) {
    for (const [k, params] of edges(spec).entries()) {
        const amp = new Amp(FS, 2, id).set(params), out = new Float64Array(FS), tick = amp.power.tick.bind(amp.power);
        let last = 0, edge = 0, all = 1e-9;
        amp.power.tick = x => { const y = tick(x); edge += (y - last) ** 2 / 4; all += y * y; last = y; return y; };
        for (let i = 0; i + N <= FS; i += N) { const b = string.slice(i, i + N); amp.process(b, N); out.set(b, i); }
        const s = summary(out, 4800);
        assert.ok(s.ok && s.top < 80, `amp ${id} ${k}: saída inválida (${s.top})`);
        assert.ok(edge / all < .1, `amp ${id} ${k}: oscilação ultrassônica`);
        if (k === 0) assert.ok(s.rms > .01, `amp ${id}: mudo no ajuste de fábrica`);
    }
}

// IR: o arquivo, a medição por varredura e as edições não alteram a cor do som.
const cab = cabinet({}, FS), db = (a, b) => { const x = tools.curve(a, FS, { points: 40, lo: 80, hi: 8000, octave: 1 / 3 }), y = tools.curve(b, FS, { points: 40, lo: 80, hi: 8000, octave: 1 / 3 }), d = x.map((v, i) => v - y[i]), m = d.reduce((p, v) => p + v) / d.length; return Math.max(...d.map(v => Math.abs(v - m))); };
for (const bits of [16, 24, 32]) {
    const back = readWav(writeWav([cab.map(v => v * .1), cab.map(v => v * -.1)], FS, bits));
    assert.equal(back.channels.length, 2);
    assert.ok(cab.every((v, i) => Math.abs(v * .1 - back.channels[0][i]) < 2 ** (2 - bits) + 1e-7), `WAV de ${bits} bits`);
}
assert.throws(() => readWav(new ArrayBuffer(100)));
const sweep = tools.makeSweep(FS, 2), room = new Float32Array(FS * 3);
room.set(tools.convolve(sweep, cab).subarray(0, FS * 2.5), 1200);
const measured = tools.deconvolve(room.map(v => v + (rnd() - .5) * .001), sweep, FS, 4096);
assert.ok(db(cab, measured.ir) < .5, 'a varredura não devolveu a caixa medida');
assert.ok(measured.quality > 40);
assert.ok(db(cab, tools.toMinimumPhase(cab)) < .3, 'fase mínima mudou o timbre');
assert.deepEqual(tools.align(cab, tools.delayed(cab, 37).map(v => -v)), { shift: -37, invert: true });
for (const [id, p] of Object.entries(FACTORY)) for (const fs of [44100, 48000]) {
    const { left, right } = render(p, fs);
    assert.ok(summary(left).ok && left.length <= fs * .5 && (!right || right.length === left.length), `IR ${id}`);
    if (p.layers.length) assert.ok(Math.abs(Math.max(tools.loudness(left, fs), right ? tools.loudness(right, fs) : -99)) < .1, `IR ${id}: volume fora do comum`);
}

// Frases e timbres só usam o que existe.
for (const { id, beats, groove } of RIFF_LIST) {
    const { events, kind } = riff(id), strings = kind === 'baixo' ? 4 : 6;
    assert.ok(!groove || GROOVES[groove], id);
    assert.ok(events.every((e, i) => e.b >= 0 && e.b <= beats && e.s < strings && (!i || events[i - 1].b <= e.b) && (e.f === undefined || (e.f >= 0 && e.f <= 20))), `frase ${id}`);
}
const banks = Object.values(BANKS).flat().map(([id]) => id);
for (const id of [...banks, 'bateria']) {
    const file = fs.readFileSync(new URL(`assets/audio/${id}.bank`, lab)), head = unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    assert.ok(head.notes.length > 10 && head.credit && head.notes.every(n => n.mp3.byteLength === n.l), `banco ${id}`);
}
const fake = { notes: [{ i: 0, s: -1, f: 0, v: 0, n: 45, c: 0, g: .3, at: 0 }], data: [Float32Array.from(string)] };
for (const p of PRESETS) {
    const s = build(p), song = riff(p.riff);
    assert.ok(BANKS[p.kind].some(([id]) => id === p.bank) && FACTORY[p.ir], `timbre ${p.id}`);
    for (const [item, spec] of [...[...s.pre, ...s.post].map(x => [x, PEDALS[x.type]]), [s.amp, AMPS[s.amp.id]]]) {
        for (const key of Object.keys(item.params)) assert.ok(spec.params.some(q => q.id === key), `timbre ${p.id}: ${item.type || item.id} não tem ${key}`);
        for (const q of spec.params) { const v = item.params[q.id]; assert.ok(q.steps ? Number.isInteger(v) && v < q.steps.length : v >= (q.min ?? 0) && v <= (q.max ?? 1), `timbre ${p.id}: ${q.id} = ${v}`); }
    }
    const e = new Engine(FS), l = new Float32Array(N), r = new Float32Array(N), ir = render(FACTORY[p.ir], FS);
    e.handle({ type: 'quality', os: 2 });
    e.handle({ type: 'bank', bank: fake, open: TUNINGS[p.kind].std, scale: .8 });
    e.handle({ type: 'ir', left: Convolver.prepare(ir.left), right: ir.right && Convolver.prepare(ir.right) });
    e.handle({ type: 'rig', pre: s.pre, post: s.post, amp: s.amp, cab: s.cab });
    e.handle({ type: 'play', bpm: song.bpm, song, groove: GROOVES[song.groove] });
    let sum = 0;
    for (let i = 0; i < 180; i++) { e.process(null, l, r); for (const v of l) { assert.ok(Math.abs(v) < 1); sum += v * v; } }
    assert.ok(sum > 1e-4, `timbre ${p.id}: mudo`);
}

// Looper: grava meia volta, toca, soma, desfaz e limpa.
{
    const e = new Engine(FS), l = new Float32Array(N), r = new Float32Array(N), run = n => { let s = 0; for (let i = 0; i < n; i++) { e.process([string.slice(i * N % 40000, i * N % 40000 + N)], l, r); for (const v of l) s += v * v; } return s; };
    e.handle({ type: 'rig', pre: [], post: [], amp: { id: 'cristal', on: false, params: defaults(AMPS.cristal) }, cab: { on: false, level: 1 } });
    e.handle({ type: 'live', on: true, channel: 0, gain: 0, hum: 60 });
    e.handle({ type: 'loop', buffers: Array.from({ length: 4 }, () => new Float32Array(FS)) });
    e.handle({ type: 'loop', do: 'press' }); run(100);
    e.handle({ type: 'loop', do: 'press' });
    e.handle({ type: 'live', on: false, channel: 0, gain: 0, hum: 0 });
    assert.equal(e.looper.state, 'tocando'); assert.equal(e.looper.len, 100 * N);
    assert.ok(run(100) > .1);
    e.handle({ type: 'loop', do: 'press' }); assert.equal(e.looper.state, 'somando'); run(100);
    e.handle({ type: 'loop', do: 'undo' }); assert.equal(e.looper.state, 'tocando');
    e.handle({ type: 'loop', do: 'clear' }); run(4000);
    assert.ok(run(20) < 1e-6);
}

// Afinador: do Si grave do baixo ao Mi agudo, com menos de 1 centésimo de erro.
{
    const { detect } = await from('tuner.js');
    for (const midi of [23, 28, 40, 52, 64, 76]) {
        const hz = 440 * 2 ** ((midi - 69 + .07) / 12);
        let hit = null;
        for (let b = 0; b < 5; b++) hit = detect(Float32Array.from({ length: 1024 }, (_, i) => { const p = 2 * Math.PI * hz * (b * 1024 + i) / 24000; return .1 * (.4 * Math.sin(p) + Math.sin(2 * p) + .5 * Math.sin(3 * p)); }), 24000);
        assert.equal(hit?.midi, midi); assert.ok(Math.abs(hit.cents - 7) < 1, `afinador ${midi}: ${hit.cents}`);
    }
}

// Timbres de fora (link ou arquivo) chegam limpos, e os de fábrica passam intactos.
{
    const { clean } = await from('state.js'), bare = s => JSON.parse(JSON.stringify(s, (k, v) => k === 'uid' ? undefined : v));
    for (const p of PRESETS) assert.deepEqual(bare(clean(bare(build(p)))), bare(build(p)), p.id);
    for (const p of PRESETS) assert.ok(build(p).pre.length <= 5, `timbre ${p.id}: mais pedais do que cabem na tela`);
    for (const bad of [null, {}, { kind: '__proto__', pre: 'x', amp: { id: 'constructor' } }, { pre: [{ type: 'jade', params: { drive: 1e9, level: 'NaN' } }, { type: 'toString' }], ir: { project: { layers: [{ src: { kind: 'caixa', dist: -5, mic: 'nada' } }, 7], bands: 3 } } }]) {
        const s = clean(bad);
        assert.ok(AMPS[s.amp.id] && s.pre.every(x => PEDALS[x.type] && Object.values(x.params).every(Number.isFinite)));
        if (s.ir.project) { assert.equal(s.ir.project.layers.length, 1); assert.ok(render(s.ir.project, FS).left.every(Number.isFinite)); }
    }
    for (const [id, p] of Object.entries(FACTORY)) assert.deepEqual([...render(clean({ ir: { project: p } }).ir.project, FS).left.slice(0, 400)], [...render(p, FS).left.slice(0, 400)], `IR ${id}`);
}

// Acordes: toda digitação soa só notas do acorde, em qualquer tom.
{
    const { shape } = await from('ui/chords.js'), OPEN = TUNINGS.guitarra.std, NOTES_OF = { '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7] };
    for (let root = 0; root < 12; root++) for (const kind of ['', 'm', '5']) {
        const heard = shape(root, kind === '5' ? '' : kind, kind === '5').flatMap((f, s) => f < 0 ? [] : (OPEN[s] + f - root) % 12);
        assert.deepEqual([...new Set(heard)].sort((a, b) => a - b), NOTES_OF[kind], `acorde ${root}${kind}`);
    }
}
console.log('Pedalboard: pedais, amplificadores, IRs, frases, timbres, looper, afinador e acordes conferidos.');
