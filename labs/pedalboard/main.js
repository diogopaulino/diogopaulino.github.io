// Pedalboard: junta motor, pedaleira, amplificador, instrumento e editor de IR.

import { AMPS } from './dsp/catalog.js';
import { audio, boot, closeInput, decode, latency, listDevices, offline, on, openInput, send, useBank, useKit } from './audio.js?v=2';
import { BANKS, PRESETS, build } from './presets.js';
import { GROOVES, RIFF_LIST, riff } from './riffs.js';
import { writeWav } from './ir/wav.js';
import { resample } from './ir/tools.js';
import { clean, createHistory, first, hasFiles, saveTones, shareUrl, store, userTones } from './state.js';
import { detect } from './tuner.js';
import { createAmp } from './ui/amp.js';
import { createBoard } from './ui/board.js';
import { field as harmony, fit, NOTES, noteName, shape } from './ui/chords.js';
import { $, $$, button, debounce, dialog, download, el, field, guard, icon, iconButton, pickFile, pt, segmented, select, slider, slug, toast } from './ui/dom.js';
import { createIrLab } from './ui/irlab.js?v=2';
import { createNeck } from './ui/neck.js?v=2';

const coarse = matchMedia('(pointer: coarse)').matches;
const TUNING_NAMES = { std: 'Padrão', drop: 'Drop D', half: 'Meio tom abaixo', dstd: 'Um tom abaixo', dropc: 'Drop C', open: 'Sol aberto' };
const TUNING_LIST = { guitarra: ['std', 'drop', 'half', 'dstd', 'dropc'], baixo: ['std', 'drop', 'half', 'dstd'], violao: ['std', 'drop', 'half', 'open'] };
const KIND_NAMES = { guitarra: 'Guitarra', baixo: 'Baixo', violao: 'Violão' };
const family = kind => ({ aco: 'violao', nylon: 'violao' }[kind] || kind);
const percent = v => `${Math.round(v * 100)}%`;

const start = first();
let state = start.state, tones = userTones(), playing = false, song = riff(state.riff), bpm = song.bpm;
const prefs = Object.assign({ out: .8, drums: .55, groove: 'frase', quality: 'auto', gain: 0, hum: 60, channel: 0, root: 9, mode: 'menor' }, store.read('ajustes', {}));
const savePrefs = debounce(() => store.write('ajustes', prefs), 300), keep = debounce(() => store.write('atual', state), 400);
const live = { on: false, file: false };

// ——— Envio do equipamento ———
let sending = false;
const rig = () => ({ pre: state.pre, post: state.post, amp: state.amp, cab: state.cab });
function sendRig() {
    if (sending) return;
    sending = true;
    requestAnimationFrame(() => { sending = false; send({ type: 'rig', ...structuredClone(rig()) }); });
}
const history = createHistory(() => state, next => { const old = state; state = next; show(old); });
const settle = debounce(() => { history.push(); buttons(); }, 350);
function commit(structural, extra) {
    if (extra?.cab && state.ir.factory) { state.ir = { factory: extra.cab }; lab.load(state.ir); }
    sendRig(); keep();
    if (structural) { history.push(); buttons(); syncTuner(); } else settle();
}

// ——— Telas ———
const tempoNow = () => bpm;
const board = createBoard({ root: $('#board'), inspector: $('#board-inspector'), list: () => state.pre, rail: ['Instrumento', 'Amplificador'], commit, tempo: tempoNow });
const studio = createBoard({ root: $('#studio'), inspector: $('#studio-inspector'), list: () => state.post, rail: ['Caixa', 'Mesa'], commit, tempo: tempoNow, stereo: true });
const ampView = createAmp({ root: $('#amp'), state: () => state, commit });
const lab = createIrLab({
    root: $('#ir'), state: () => state, commit,
    offline: async seconds => { await wake(); return offline(state, riff(state.riff), { ...rig(), cab: { on: false, level: 1 } }, seconds); }
});
const views = $$('.view'), tabs = $$('.tabs button'), page = $('main');
// No celular o instrumento é uma aba. Nas telas maiores ele fica sempre à vista e só
// se recolhe no editor de IR, que precisa da altura; o botão "braço" muda isso.
const phone = matchMedia('(max-width: 768px), (max-height: 520px) and (orientation: landscape)'), opened = { ir: false };
function fold(open) {
    if (open !== undefined) opened[page.dataset.view] = open;
    const on = opened[page.dataset.view] ?? true, b = $('#fold');
    page.dataset.neck = on ? 'aberto' : 'recolhido';
    b.setAttribute('aria-expanded', String(on)); b.lastElementChild.textContent = b.title = on ? 'Recolher braço' : 'Mostrar braço';
}
function view(id) {
    page.dataset.view = id; fold();
    views.forEach(v => { v.hidden = v.dataset.view !== id; });
    tabs.forEach(t => { const same = t.dataset.view === id; t.setAttribute('aria-selected', String(same)); t.tabIndex = same ? 0 : -1; });
    lab.visible(id === 'ir');
    if (id === 'amp') ampView.show();
    if (id === 'pedais') board.wire();
    if (id === 'estudio') studio.wire();
}
tabs.forEach(t => t.addEventListener('click', () => { view(t.dataset.view); if (phone.matches) scrollTo(0, 0); }));
phone.addEventListener('change', () => { if (!phone.matches && page.dataset.view === 'tocar') view('pedais'); });
$('.tabs').addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const shown = tabs.filter(t => t.offsetWidth), next = shown[(shown.indexOf(document.activeElement) + d + shown.length) % shown.length];
    next.focus(); next.click();
});

function buttons() {
    $('#undo').disabled = !history.canUndo; $('#redo').disabled = !history.canRedo;
    $('#tone-name').textContent = state.name;
    $('#tone-note').textContent = PRESETS.find(p => p.id === state.preset)?.note || 'Timbre seu';
}
function show(old) {
    board.render(); studio.render(); ampView.render(); lab.load(state.ir); instrument(); buttons(); sendRig(); keep(); syncTuner();
    if (!old || old.riff !== state.riff) {
        song = riff(state.riff); riffs.value = state.riff; setTempo(song.bpm);
        if (playing) startSong();
    }
}

// ——— Instrumento ———
const greet = () => { $('#welcome').hidden = true; };
const neck = createNeck({
    canvas: $('#neck'), state: () => state,
    play: playNote,
    label: (a, n) => { $('#position').textContent = a ? `Casas ${a} a ${a + n - 1}` : `Soltas até a casa ${n - 1}`; }
});
const kinds = segmented('Instrumento', Object.entries(KIND_NAMES), state.kind, k => apply(build(PRESETS.find(p => p.kind === k))));
$('#kind').append(kinds);
const pickups = select([], '', v => { state.bank = v; loadSound(); commit(true); neck.redraw(); });
const tunings = select([], '', v => { state.tuning = v; loadSound(); commit(true); neck.redraw(); chords(); });
const knobs = () => send({ type: 'knobs', volume: state.volume, tone: state.tone });
const dial = (label, id) => slider({ label, value: 1, reset: 1, format: v => pt(v * 10, 0), input: v => { state[id] = v; knobs(); commit(false); } });
const volume = dial('Volume', 'volume'), tone = dial('Tom', 'tone'), pickupField = field('Captador', pickups);
$('#guitar').append(pickupField, field('Afinação', tunings), volume, tone);
function instrument() {
    kinds.set(state.kind);
    pickups.fill(BANKS[state.kind], state.bank);
    tunings.fill(TUNING_LIST[state.kind].map(id => [id, TUNING_NAMES[id]]), state.tuning);
    pickupField.firstChild.textContent = { guitarra: 'Captador', baixo: 'Modelo', violao: 'Cordas' }[state.kind];
    volume.set(state.volume); tone.set(state.tone); knobs(); loadSound(); neck.release(); neck.size(); chords();
    $('#neck').setAttribute('aria-label', `Braço de ${KIND_NAMES[state.kind].toLowerCase()} tocável. No teclado, cada fileira de letras é uma corda.`);
}
let asked = 0, bankLoad;
function loadSound() {
    if (!audio.node) return;
    const turn = ++asked;
    bankLoad = useBank(state, p => turn === asked && progress(p)).then(() => null, error => {
        if (turn === asked && ready) toast(error.message, 'erro');
        return error;
    }).finally(() => {
        if (turn === asked) progress(null);
    });
}
async function waitForSound() {
    let pending, error;
    do {
        pending = bankLoad;
        error = await pending;
    } while (pending !== bankLoad);
    if (error) throw error;
}
function progress(p) {
    const bar = $('#loading');
    bar.hidden = p === null;
    if (p !== null) { bar.style.setProperty('--p', percent(p)); $('span', bar).textContent = `Carregando gravações: ${percent(p)}`; }
}

$('#arts').append(segmented('Técnica', [['', 'Normal'], ['mute', 'Abafada'], ['dead', 'Morta'], ['hammer', 'Ligado'], ['harm', 'Harmônico']], '', a => neck.art(a)));
$('#force').append(slider({ label: 'Força', value: .8, min: .2, step: .05, reset: .8, format: percent, input: v => neck.force(v) }));
$('#lower').append(icon('left')); $('#higher').append(icon('right'));
$('#lower').addEventListener('click', () => neck.move(-3)); $('#higher').addEventListener('click', () => neck.move(3));
const vib = depth => { for (let s = 0; s < 6; s++) send({ type: 'note', s, vib: depth }); };
$('#vibrato').addEventListener('pointerdown', () => vib(.45));
$('#vibrato').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') vib(.45); });
for (const t of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) $('#vibrato').addEventListener(t, () => vib(0));

// ——— Acordes ———
let power = false;
$('#harmony').append(
    select(NOTES.map((n, i) => [i, n]), prefs.root, v => { prefs.root = +v; savePrefs(); chords(); }, { 'aria-label': 'Tom do campo harmônico' }),
    select([['maior', 'maior'], ['menor', 'menor']], prefs.mode, v => { prefs.mode = v; savePrefs(); chords(); }, { 'aria-label': 'Modo' }));
$('#power').addEventListener('click', e => { power = !power; e.currentTarget.setAttribute('aria-pressed', String(power)); chords(); });
function chords() {
    const bass = state.kind === 'baixo', fifth = power && state.kind === 'guitarra', box = $('#chords');
    $('#power').hidden = state.kind !== 'guitarra';
    neck.chord(null);
    box.replaceChildren(...harmony(prefs.root, prefs.mode).map(c => {
        const label = bass ? noteName(c.root) : fifth ? `${noteName(c.root)}5` : c.name;
        const pad = el('button', { type: 'button', class: 'pad', 'aria-label': `Tocar ${label}` }, label);
        const hit = () => {
            $$('.pad', box).forEach(p => p.classList.toggle('on', p === pad));
            const to = fit(state.kind, state.tuning);
            if (bass) {
                const e = (c.root + 8) % 12, a = (c.root + 3) % 12, s = a < e ? 1 : 0;
                return neck.pluck(s, Math.max(0, to(s, Math.min(e, a))));
            }
            const frets = shape(c.root, c.kind, fifth).map((f, s) => to(s, f));
            neck.chord(frets);
            frets.forEach((f, s) => { if (f >= 0) setTimeout(() => neck.pluck(s, f), s * 17); else send({ type: 'note', s, off: true, ms: 60 }); });
        };
        pad.addEventListener('pointerdown', e => { if (!e.button) { e.preventDefault(); hit(); } });
        pad.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); e.stopPropagation(); hit(); } });
        return pad;
    }));
}

// ——— Áudio ———
let waking = null, ready = false;
function wake() {
    if (audio.context && audio.context.state !== 'running') audio.context.resume().catch(() => {});
    return waking ||= (async () => {
        try {
            await boot();
            quality(); send({ type: 'out', value: prefs.out }); send({ type: 'drums', level: prefs.drums }); knobs(); sendRig(); syncTuner(); lab.refresh();
            loadSound();
            await useKit();
            await waitForSound();
            ready = true;
        } catch (error) {
            waking = null;
            toast(error.message, 'erro');
            throw error;
        }
    })();
}
function playNote(note) {
    greet();
    const pending = wake();
    if (ready) send(note);
    else pending.then(() => send(note), () => {});
}
on('erro', e => toast(e.message, 'erro'));
let auto = coarse ? 2 : 4, hot = 0;
const quality = () => send({ type: 'quality', os: prefs.quality === 'auto' ? auto : +prefs.quality });
on('carga', m => {
    $('#cpu').textContent = percent(m.value);
    hot = m.value > .8 ? hot + 1 : 0;
    if (hot > 1 && prefs.quality === 'auto' && auto > 2) { auto = 2; hot = 0; quality(); toast('Qualidade ajustada para este aparelho não engasgar.'); }
});

// ——— Frases ———
const riffs = select(Object.entries(KIND_NAMES).map(([k, name]) => ({ group: name, items: RIFF_LIST.filter(r => family(r.kind) === k).map(r => [r.id, r.name]) })), state.riff, v => {
    // Frase de outro instrumento traz junto o timbre feito para ela.
    if (family(RIFF_LIST.find(r => r.id === v).kind) !== state.kind) return apply(build(PRESETS.find(p => p.riff === v)));
    state.riff = v; song = riff(v); setTempo(song.bpm); commit(true);
    if (playing) startSong();
});
const grooves = select([['frase', 'Da frase'], ['nenhum', 'Sem bateria'], ...Object.entries(GROOVES).map(([id, g]) => [id, g.name])], prefs.groove, v => { prefs.groove = v; savePrefs(); send({ type: 'groove', groove: groove() }); });
const groove = () => prefs.groove === 'nenhum' ? null : GROOVES[prefs.groove === 'frase' ? song.groove : prefs.groove] || null;
const tempo = $('#tempo');
function setTempo(v) { bpm = Math.round(Math.min(240, Math.max(40, v || 100))); tempo.value = bpm; send({ type: 'tempo', bpm }); }
tempo.addEventListener('change', () => setTempo(+tempo.value));
let taps = [];
$('#tap').addEventListener('click', e => {
    const t = e.timeStamp;
    if (taps.length && t - taps[taps.length - 1] > 2000) taps = [];
    taps = [...taps, t].slice(-5);
    if (taps.length > 1) setTempo(60000 * (taps.length - 1) / (t - taps[0]));
});
$('#riff').append(field('Frase', riffs)); $('#groove').append(field('Bateria', grooves));
const playButton = $('#play');
playButton.append(icon('play', 26));
function paintPlay() {
    playButton.setAttribute('aria-pressed', String(playing)); playButton.setAttribute('aria-label', playing ? 'Parar' : 'Tocar frase');
    $('.icon', playButton).replaceWith(icon(playing ? 'stop' : 'play', 26));
}
const startSong = () => send({ type: 'play', bpm, groove: groove(), song: live.on || live.file ? null : song, count: 0 });
let playRequest = 0;
const halt = () => { playRequest++; playing = false; paintPlay(); send({ type: 'halt' }); };
async function toggle() {
    if (playing) return halt();
    const request = ++playRequest;
    playing = true; paintPlay(); greet();
    try {
        await wake();
        if (request !== playRequest) return;
        // O timbre pode ter sido trocado enquanto o motor inicializava.
        loadSound();
        await waitForSound();
    } catch {
        if (request === playRequest) halt();
        return;
    }
    if (request === playRequest) startSong();
}
playButton.addEventListener('click', toggle);
$('#out').append(slider({ label: 'Saída', value: prefs.out, reset: .8, format: percent, input: v => { prefs.out = v; send({ type: 'out', value: v }); savePrefs(); } }));
$('#mix').append(slider({ label: 'Vol. bateria', value: prefs.drums, reset: .55, format: percent, input: v => { prefs.drums = v; send({ type: 'drums', level: v }); savePrefs(); } }));

// ——— Medidores e looper ———
const meterIn = $('#meter-in'), meterOut = $('#meter-out'), LOOP = { vazio: 'Vazio', gravando: 'Gravando', tocando: 'Tocando', somando: 'Somando', parado: 'Parado' };
const NEXT = { vazio: 'Gravar', gravando: 'Fechar', tocando: 'Somar', somando: 'Tocar', parado: 'Tocar' };
let peakIn = 0, calibrating = null;
// Escala dos medidores: 54 dB do repouso ao máximo.
const level = v => Math.max(0, Math.min(1, 1 + 20 * Math.log10(v + 1e-6) / 54));
on('medidor', m => {
    peakIn = Math.max(m.in, peakIn * .86);
    meterIn.style.setProperty('--v', level(peakIn / 1.5)); meterIn.classList.toggle('clip', live.on && peakIn > 1.6);
    meterOut.style.setProperty('--v', level(m.out)); meterOut.classList.toggle('clip', m.gr < .7);
    ampView.heat(state.amp.on ? Math.min(1, .25 + m.heat) : 0);
    if (calibrating !== null) calibrating = Math.max(calibrating, m.in);
    const box = $('#looper');
    box.dataset.state = m.wait ? 'espera' : m.loop; box.style.setProperty('--at', m.at);
    $('#loop-state').textContent = m.wait ? 'Esperando o tempo' : LOOP[m.loop];
    $('#loop-time').textContent = m.loop === 'vazio' ? '' : `${pt(m.secs)} s`;
    $('#loop-undo').disabled = !m.undo; $('#loop-stop').disabled = $('#loop-clear').disabled = m.loop === 'vazio';
    $('#loop-main').textContent = NEXT[m.loop];
});
for (const [id, act] of [['main', 'press'], ['stop', 'stop'], ['undo', 'undo'], ['clear', 'clear']]) $(`#loop-${id}`).addEventListener('click', guard(async () => { await wake(); send({ type: 'loop', do: act }); }));
$('#loop-set').append(
    slider({ label: 'Volume do loop', value: 1, reset: 1, format: percent, input: v => send({ type: 'loop', level: v }) }),
    segmented('O que o loop grava', [['fim', 'Som pronto'], ['inicio', 'Instrumento seco']], 'fim', at => send({ type: 'loop', at })));

// ——— Gravação ———
let tape = null;
const recorders = $$('.record');
recorders.forEach(b => {
    b.append(icon('rec'), el('span', {}, 'Gravar')); b.setAttribute('aria-label', 'Gravar');
    b.addEventListener('click', guard(async () => {
        await wake();
        if (tape) return send({ type: 'record', on: false });
        tape = { l: [], r: [], d: [], n: 0 }; send({ type: 'record', on: true }); paintTape();
    }));
});
function paintTape() {
    const s = tape ? Math.floor(tape.n / audio.context.sampleRate) : 0;
    recorders.forEach(b => { b.setAttribute('aria-pressed', String(!!tape)); b.setAttribute('aria-label', tape ? 'Parar gravação' : 'Gravar'); b.lastChild.textContent = tape ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'Gravar'; });
}
on('fita', m => {
    if (!tape) return;
    if (m.l) { tape.l.push(m.l); tape.r.push(m.r); tape.d.push(m.d); tape.n += m.l.length; paintTape(); }
    if (m.end) { const done = tape; tape = null; paintTape(); finishTape(done); } else if (tape.n > audio.context.sampleRate * 600) send({ type: 'record', on: false });
});
function finishTape(t) {
    if (!t.n) return;
    const fs = audio.context.sampleRate, name = slug(state.name);
    const join = list => { const x = new Float32Array(t.n); let o = 0; for (const c of list) { x.set(c, o); o += c.length; } return x; };
    const wav = channels => new Blob([writeWav(channels, fs, 24)], { type: 'audio/wav' });
    const wet = wav([join(t.l), join(t.r)]), dry = wav([join(t.d)]), url = URL.createObjectURL(wet);
    dialog('Gravação pronta', el('div', {}, el('audio', { controls: true, src: url }),
        el('p', {}, `${pt(t.n / fs)} s em 24 bits. O arquivo seco traz só o instrumento, para passar por outro timbre depois.`),
        el('div', { class: 'row' }, button('Baixar som pronto', { class: 'btn main', onclick: () => download(wet, `${name}.wav`) }, 'save'), button('Baixar instrumento seco', { onclick: () => download(dry, `${name}-seco.wav`) }, 'save'))),
        { close: () => URL.revokeObjectURL(url) });
}

// ——— Entrada ao vivo e afinador ———
let tunerOpen = false, silence = 0;
const syncTuner = () => send({ type: 'tuner', on: tunerOpen || state.pre.some(p => p.type === 'afinador' && p.on) });
on('afinar', m => {
    const hit = detect(m.data, audio.context.sampleRate / 2);
    if (hit) silence = 0; else if (++silence < 24) return;
    for (const s of $$('[data-tuner]')) {
        s.classList.toggle('good', !!hit && Math.abs(hit.cents) < 3);
        s.style.setProperty('--cents', hit ? hit.cents : 0);
        $('b', s).textContent = hit ? noteName(hit.midi) : '–';
        $('small', s).textContent = hit ? `${hit.cents > .5 ? '+' : ''}${pt(hit.cents, 0)} cent.` : 'toque uma corda';
    }
});
const sendLive = () => send({ type: 'live', on: live.on, channel: prefs.channel, gain: live.on || live.file ? prefs.gain : 0, hum: live.on ? prefs.hum : 0 });
function paintLive() {
    const b = $('#live');
    b.setAttribute('aria-pressed', String(live.on || live.file)); b.lastElementChild.textContent = live.on ? 'Ao vivo' : live.file ? 'Arquivo' : 'Plugar';
    b.setAttribute('aria-label', live.on ? 'Ao vivo: abrir a entrada' : live.file ? 'Arquivo: abrir a entrada' : 'Plugar instrumento');
}
function plug() {
    const info = el('p', { class: 'note', role: 'status' }), meter = el('div', { class: 'meter wide' });
    const devices = select([['', 'Entrada padrão']], '', guard(async () => { if (live.on) await open(); }));
    const outs = select([['', 'Saída padrão']], '', guard(async v => { await wake(); await audio.context.setSinkId(v); }));
    const gain = slider({ label: 'Ganho de entrada', value: prefs.gain, min: -20, max: 40, step: .5, reset: 0, format: v => `${v > 0 ? '+' : ''}${pt(v)} dB`, input: v => { prefs.gain = v; sendLive(); savePrefs(); } });
    const power = button('Plugar agora', { class: 'btn main', onclick: guard(async () => { if (live.on) close(); else await open(); paint(); }) }, 'plug');
    const tuner = el('div', { class: 'tuner', 'data-tuner': '' }, el('b', {}, '–'), el('i', {}), el('small', {}, 'toque uma corda'));
    async function fill() {
        for (const [kind, box, base] of [['audioinput', devices, 'Entrada padrão'], ['audiooutput', outs, 'Saída padrão']]) {
            const all = (await listDevices(kind)).filter(d => d.label && d.deviceId && d.deviceId !== 'default');
            const selected = kind === 'audioinput' && audio.live ? audio.live.deviceId || '' : box.value;
            box.fill([['', base], ...all.map(d => [d.deviceId, d.label])], selected);
        }
    }
    async function open() {
        power.disabled = devices.disabled = reamp.disabled = true;
        try {
            await wake();
            await openInput(devices.value);
            if (playing) halt();
            live.on = true; live.file = false; send({ type: 'file', data: null }); sendLive(); paintLive(); await fill(); paint();
        } catch (error) {
            if (audio.live) devices.value = audio.live.deviceId;
            throw error;
        } finally {
            power.disabled = devices.disabled = reamp.disabled = false;
        }
    }
    function close() { live.on = false; closeInput(); sendLive(); paintLive(); }
    function paint() {
        power.lastChild.textContent = live.on ? 'Desplugar' : 'Plugar agora';
        reamp.lastChild.textContent = live.file ? 'Parar gravação' : 'Usar gravação seca';
        if (!live.on) { info.textContent = 'Use fones. Com caixa de som e microfone abertos, o som realimenta.'; return; }
        const ms = latency(), s = audio.live?.settings;
        info.textContent = `Atraso estimado de ${pt(ms, 0)} ms a ${pt(audio.context.sampleRate / 1000)} kHz.`
            + (ms > 25 ? ' Está alto: use interface de áudio com fone de fio e evite Bluetooth.' : '')
            + (s?.echoCancellation || s?.noiseSuppression ? ' O sistema está filtrando a entrada como voz, e isso prejudica o timbre.' : '');
    }
    const calibrate = button('Ajustar sozinho', { onclick: guard(async () => {
        if (!live.on) throw new Error('Plugue o instrumento antes de ajustar.');
        calibrating = 0; calibrate.disabled = true; info.textContent = 'Toque o mais forte que você costuma tocar…';
        await new Promise(done => setTimeout(done, 4000));
        const top = calibrating; calibrating = null; calibrate.disabled = false;
        if (top < .003) { info.textContent = 'Não chegou sinal. Confira o cabo, o canal e o volume do instrumento.'; return; }
        // Alvo: o pico de um captador comum, perto de 0,6 V.
        prefs.gain = Math.round(Math.max(-20, Math.min(40, prefs.gain + 20 * Math.log10(.6 / top))) * 2) / 2;
        gain.set(prefs.gain); sendLive(); savePrefs();
        info.textContent = `Pronto: ${pt(prefs.gain)} dB. Os pedais agora recebem o nível de um captador de verdade.`;
    }) }, 'target');
    const reamp = button('Usar gravação seca', { title: 'Passa um arquivo gravado direto pelo seu timbre', onclick: guard(async () => {
        if (live.file) { live.file = false; send({ type: 'file', data: null }); } else {
            const [f] = await pickFile('audio/*');
            if (!f) return;
            await wake();
            const b = await decode(f), fs = audio.context.sampleRate, x = b.sampleRate === fs ? b.getChannelData(0) : resample(b.getChannelData(0), fs / b.sampleRate);
            if (live.on) close();
            if (playing) halt();
            live.file = true; send({ type: 'file', data: Float32Array.from(x) }); toast('Gravação tocando em repetição pelo seu timbre.');
        }
        sendLive(); paintLive(); paint();
    }) }, 'wave');
    let alive = true;
    (function follow() {
        if (!alive) return;
        meter.style.setProperty('--v', level(peakIn / 1.5)); meter.classList.toggle('clip', peakIn > 1.6);
        requestAnimationFrame(follow);
    })();
    tunerOpen = true; syncTuner(); paint(); fill();
    dialog('Plugar o instrumento', el('div', {}, el('div', { class: 'row' }, power, calibrate, reamp), info, meter, tuner,
        el('div', { class: 'fields' }, field('Entrada', devices), 'setSinkId' in (window.AudioContext?.prototype || {}) && field('Saída', outs),
            el('div', { class: 'field' }, el('span', {}, 'Canal'), segmented('Canal', [[0, '1'], [1, '2']], prefs.channel, v => { prefs.channel = +v; sendLive(); savePrefs(); })),
            el('div', { class: 'field' }, el('span', {}, 'Filtro de zumbido'), segmented('Filtro de zumbido', [[0, 'Não'], [50, '50 Hz'], [60, '60 Hz']], prefs.hum, v => { prefs.hum = +v; sendLive(); savePrefs(); }))),
        gain, field('Qualidade do circuito', select([['auto', 'Automática'], ['2', 'Leve (2×)'], ['4', 'Alta (4×)'], ['8', 'Máxima (8×)']], prefs.quality, v => { prefs.quality = v; quality(); savePrefs(); }))),
        { close: () => { alive = false; tunerOpen = false; syncTuner(); } });
}
on('entrada', () => { live.on = false; sendLive(); paintLive(); toast('A entrada foi desconectada.', 'erro'); });
$('#more').append(icon('more'));
$('#more').addEventListener('click', e => { const open = $('.dock').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', String(open)); });
$('#live').prepend(icon('plug')); $('#live').addEventListener('click', plug);

// ——— Timbres ———
function apply(next) { const old = state; state = next; show(old); history.push(); buttons(); }
function gallery() {
    const card = (p, act, remove) => el('div', { class: 'tone' },
        el('button', { type: 'button', class: p.id && p.id === state.preset ? 'current' : '', onclick: () => { act(); box.close(); } },
            el('img', { src: `./assets/amps/${p.amp.id || p.amp}-p.webp`, alt: '', loading: 'lazy', width: 240, height: 150 }), el('strong', {}, p.name), el('small', {}, p.note || AMPS[p.amp.id].name)),
        remove && iconButton('trash', `Apagar ${p.name}`, { onclick: e => { remove(); e.currentTarget.closest('.tone').remove(); } }));
    const shelf = (name, cards) => cards.length > 0 && el('section', { class: 'shelf' }, el('h3', {}, name), el('div', { class: 'tone-grid' }, cards));
    const load = button('Abrir arquivo de timbre', { onclick: guard(async () => {
        const [f] = await pickFile('.json,application/json');
        if (!f) return;
        let raw = null;
        try { raw = JSON.parse(await f.text()); } catch { /* tratado abaixo */ }
        if (!Array.isArray(raw?.pre)) throw new Error('Esse arquivo não é um timbre do Pedalboard.');
        apply(clean(raw)); box.close();
    }) }, 'upload');
    const box = dialog('Timbres', el('div', {},
        shelf('Seus timbres', tones.map(t => card(t, () => apply(clean(t)), () => { tones = tones.filter(x => x !== t); saveTones(tones); }))),
        Object.entries(KIND_NAMES).map(([k, name]) => shelf(name, PRESETS.filter(p => p.kind === k).map(p => card(p, () => apply(build(p)))))), load), { wide: true });
}
function saving() {
    const name = el('input', { value: PRESETS.some(p => p.name === state.name) ? `${state.name} meu` : state.name, maxLength: 40 });
    const box = dialog('Guardar timbre', el('form', { onsubmit: e => {
        e.preventDefault();
        state.name = name.value.trim() || 'Meu timbre'; state.preset = '';
        tones = [...tones.filter(t => t.name !== state.name), structuredClone(state)];
        if (saveTones(tones)) toast(`“${state.name}” guardado neste navegador.`); else toast('O navegador não deixou guardar. Baixe o arquivo para não perder.', 'erro');
        history.push(); buttons(); keep(); box.close();
    } }, field('Nome', name), el('div', { class: 'row' },
        el('button', { class: 'btn main', type: 'submit' }, icon('check'), el('span', {}, 'Guardar')),
        button('Copiar link', { onclick: guard(async () => {
            const url = shareUrl(state);
            await navigator.clipboard.writeText(url).catch(() => { throw new Error('O navegador não deixou copiar o link.'); });
            toast(hasFiles(state) ? 'Link copiado. Suas IRs em arquivo não vão junto.' : 'Link copiado.');
        }) }, 'link'),
        button('Baixar arquivo', { onclick: () => download(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }), `${slug(name.value)}.json`) }, 'save'))));
    name.select();
}
const step = d => apply(build(PRESETS[(PRESETS.findIndex(p => p.id === state.preset) + d + PRESETS.length) % PRESETS.length]));
for (const [id, name, act] of [['previous', 'left', () => step(-1)], ['next', 'right', () => step(1)], ['undo', 'undo', () => history.undo()], ['redo', 'redo', () => history.redo()], ['save', 'save', saving]]) {
    $(`#${id}`).prepend(icon(name)); $(`#${id}`).addEventListener('click', () => { act(); buttons(); });
}
$('#tones').addEventListener('click', gallery);

// ——— Teclado ———
addEventListener('keydown', e => {
    const box = e.target.closest?.('input:not([type=range]), select, textarea, dialog');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !box) { e.preventDefault(); if (e.shiftKey) history.redo(); else history.undo(); buttons(); return; }
    if (box || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ') { if (!e.target.closest('button')) { e.preventDefault(); if (!e.repeat) toggle(); } return; }
    if (e.key === '[' || e.key === ']') return neck.move(e.key === '[' ? -1 : 1);
    if (neck.key(e, true)) e.preventDefault();
});
addEventListener('keyup', e => neck.key(e, false));
addEventListener('blur', () => { neck.release(); vib(0); });
addEventListener('pagehide', () => store.write('atual', state));
document.addEventListener('visibilitychange', () => { if (document.hidden && playing && !tape) halt(); });

$('#start-play').addEventListener('click', toggle);
$('#start-neck').addEventListener('click', () => { greet(); wake().catch(() => {}); if (phone.matches) view('tocar'); else { fold(true); $('#play-area').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } $('#neck').focus({ preventScroll: true }); });
$('#start-plug').addEventListener('click', () => { greet(); plug(); });
$('#fold').prepend(icon('neck')); $('#fold').addEventListener('click', () => fold(page.dataset.neck !== 'aberto'));
$('#keys').prepend(icon('keys')); $('#keys').addEventListener('click', () => dialog('Atalhos do teclado', $('#keys-text').content.cloneNode(true)));
$('#credits').addEventListener('click', () => dialog('Créditos das gravações', $('#credits-text').content.cloneNode(true)));

setTempo(song.bpm); show(state); view('pedais'); paintLive();
lab.start();
if (start.shared) toast(`Timbre recebido: ${state.name}.`);
document.documentElement.classList.add('is-ready');
