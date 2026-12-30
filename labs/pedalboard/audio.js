// Ponte entre a tela e o motor: contexto, bancos de som, entrada ao vivo e gravação.

import { Convolver } from './dsp/base.js';
import { TUNINGS } from './dsp/sampler.js';
import { loadBank } from './bank.js';
import { SCALE } from './presets.js';

const FILES = new URL('./assets/audio/', import.meta.url);
const loading = new Map();
const listeners = new Map();
export const on = (type, fn) => listeners.set(type, [...(listeners.get(type) || []), fn]);
const emit = (type, data) => listeners.get(type)?.forEach(fn => fn(data));

export const audio = { context: null, node: null, analyser: null, kit: false, live: null };
let booting = null, backlog = [];

// Antes de o áudio existir, as mensagens esperam; só a última de cada tipo importa.
export function send(message, transfer) {
    if (audio.node) audio.node.port.postMessage(message, transfer || []);
    else if (!['note', 'play', 'halt', 'loop', 'record'].includes(message.type)) backlog = [...backlog.filter(m => m.type !== message.type), message];
}

export function boot() {
    return booting ||= (async () => {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context || !('audioWorklet' in Context.prototype)) throw new Error('Este navegador não tem o áudio em tempo real que o lab usa. Atualize-o e tente de novo.');
        const context = audio.context = new Context({ latencyHint: 'interactive' });
        context.resume().catch(() => { });
        await context.audioWorklet.addModule(new URL('./dsp/worklet.js', import.meta.url));
        const node = audio.node = new AudioWorkletNode(context, 'pedalboard', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        node.port.onmessage = e => emit(e.data.type, e.data);
        node.onprocessorerror = () => emit('erro', new Error('O motor de áudio parou. Recarregue a página.'));
        audio.analyser = new AnalyserNode(context, { fftSize: 4096, smoothingTimeConstant: .82 });
        node.connect(audio.analyser).connect(context.destination);
        for (const m of backlog) node.port.postMessage(m);
        backlog = [];
        const seconds = matchMedia('(pointer: coarse)').matches ? 45 : 120;
        send({ type: 'loop', buffers: Array.from({ length: 4 }, () => new Float32Array(context.sampleRate * seconds)) });
        emit('pronto', context);
    })().catch(error => { booting = null; throw error; });
}

const KEEP = matchMedia('(pointer: coarse)').matches ? 2 : 5;
let kept = [], requested = 0, loaded = '';
export async function useBank({ bank, kind, tuning }, progress) {
    if (!audio.node) return;
    const request = ++requested;
    const open = TUNINGS[kind][tuning] || TUNINGS[kind].std;
    if (loaded === bank) { send({ type: 'tuning', open }); return; }
    let data = null;
    if (!kept.includes(bank)) {
        if (!loading.has(bank)) loading.set(bank, loadBank(new URL(`${bank}.bank`, FILES), audio.context, progress).finally(() => loading.delete(bank)));
        data = await loading.get(bank);
        if (request !== requested) return;
    }
    kept = [...kept.filter(id => id !== bank), bank];
    const drop = kept.length > KEEP ? kept.shift() : '';
    loaded = bank;
    send({ type: 'bank', id: bank, bank: data, drop, open, scale: SCALE[bank] ?? .8 }, data?.data.map(x => x.buffer));
}
export async function useKit() {
    if (audio.kit || !audio.node) return;
    const bank = await loadBank(new URL('bateria.bank', FILES), audio.context), by = {};
    for (const n of bank.notes) (by[n.d] ??= []).push(n);
    send({ type: 'kit', kit: { by, data: bank.data } });
    audio.kit = true;
}

export function useIr({ left, right }) {
    send({ type: 'ir', left: Convolver.prepare(left), right: right ? Convolver.prepare(right) : null });
}

// Entrada ao vivo, sem os tratamentos de voz do navegador, que destroem o timbre.
export async function openInput(deviceId) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador não dá acesso à entrada de áudio.');
    const stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 }, latency: { ideal: 0 } }
    }).catch(e => { throw new Error(e.name === 'NotAllowedError' ? 'O navegador bloqueou a entrada de áudio. Libere o microfone nas permissões do site.' : e.name === 'NotFoundError' ? 'Nenhuma entrada de áudio encontrada.' : 'Não foi possível abrir essa entrada. Outro programa pode estar usando.'); });
    let source;
    try {
        source = audio.context.createMediaStreamSource(stream);
        source.connect(audio.node);
    } catch (error) {
        stream.getTracks().forEach(track => track.stop());
        throw error;
    }
    closeInput();
    const track = stream.getAudioTracks()[0];
    const input = audio.live = { stream, source, deviceId, settings: track.getSettings() };
    track.addEventListener('ended', () => {
        if (audio.live !== input) return;
        closeInput();
        emit('entrada', null);
    });
    return input;
}
export function closeInput() {
    if (!audio.live) return;
    audio.live.source.disconnect();
    audio.live.stream.getTracks().forEach(t => t.stop());
    audio.live = null;
}
export const listDevices = async kind => (await navigator.mediaDevices?.enumerateDevices?.() || []).filter(d => d.kind === kind);
export const latency = () => {
    const { context, live } = audio;
    if (!context) return null;
    return ((context.baseLatency || 0) + (context.outputLatency || 0) + (live?.settings.latency || (live ? context.baseLatency || 0 : 0))) * 1000;
};

export async function decode(file) {
    const raw = await file.arrayBuffer();
    const context = audio.context || new OfflineAudioContext(1, 1, 48000);
    try { return await context.decodeAudioData(raw); } catch { throw new Error(`Não consegui ler o áudio de ${file.name}.`); }
}

// A mesma cadeia, calculada fora do tempo real: serve para comparar timbres.
export async function offline(state, song, rig, seconds) {
    const { Engine } = await import('./dsp/engine.js'), fs = audio.context?.sampleRate || 48000, context = audio.context || new OfflineAudioContext(1, 1, fs);
    const engine = new Engine(fs, () => { }), open = TUNINGS[state.kind][state.tuning] || TUNINGS[state.kind].std;
    engine.handle({ type: 'quality', os: 2 });
    engine.handle({ type: 'bank', id: state.bank, bank: await loadBank(new URL(`${state.bank}.bank`, FILES), context), open, scale: SCALE[state.bank] ?? .8 });
    engine.handle({ type: 'knobs', volume: state.volume, tone: state.tone });
    engine.handle({ type: 'rig', ...rig });
    engine.handle({ type: 'play', bpm: song.bpm, groove: null, song, count: 0 });
    const out = new Float32Array(Math.ceil(fs * seconds / 128) * 128), l = new Float32Array(128), r = new Float32Array(128);
    for (let i = 0; i < out.length; i += 128) {
        engine.process(null, l, r); out.set(l, i);
        if (i % 12800 === 0) await new Promise(done => setTimeout(done));
    }
    return out;
}
