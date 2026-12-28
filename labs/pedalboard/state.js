// Estado do equipamento: validação, histórico, biblioteca e link de compartilhamento.
// Tudo o que vem de fora (link, arquivo, armazenamento) passa por clean().

import { AMPS, PEDALS, defaults } from './dsp/catalog.js';
import { TUNINGS } from './dsp/sampler.js';
import { BODIES, BODY_DEFAULT, CABS, CAB_DEFAULT, MICS, SPEAKERS } from './ir/model.js';
import { BANDS, EDIT, FACTORY, MAX_LAYERS, layer, project } from './ir/project.js';
import { BANKS, PRESETS, amp, build, pedal } from './presets.js';
import { RIFF_LIST } from './riffs.js';

const num = (v, base, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : base;
const text = (v, base, size = 40) => typeof v === 'string' && v.trim() ? v.trim().slice(0, size) : base;
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);

function params(spec, given) {
    const out = defaults(spec);
    for (const p of spec.params) out[p.id] = p.steps ? Math.round(num(given?.[p.id], out[p.id], 0, p.steps.length - 1)) : num(given?.[p.id], out[p.id], p.min ?? 0, p.max ?? 1);
    return out;
}
const chain = list => (Array.isArray(list) ? list : []).filter(p => has(PEDALS, p?.type)).slice(0, 16).map(p => pedal(p.type, params(PEDALS[p.type], p.params), p.on !== false));

export function cleanProject(p) {
    if (!p || !Array.isArray(p.layers)) return null;
    const layers = p.layers.slice(0, MAX_LAYERS).map(l => {
        const s = l?.src || {}, src = { kind: s.kind };
        if (s.kind === 'caixa' || s.kind === 'corpo') {
            const base = s.kind === 'caixa' ? CAB_DEFAULT : BODY_DEFAULT;
            for (const [k, v] of Object.entries(base)) {
                if (typeof v === 'number') src[k] = num(s[k], v, 0, { angle: 60, dist: 100 }[k] ?? 1);
                else if (typeof v === 'boolean') src[k] = s[k] === undefined ? v : !!s[k];
                else src[k] = has({ cab: CABS, speaker: SPEAKERS, mic: MICS, body: BODIES }[k] || {}, s[k]) ? s[k] : v;
            }
        } else if (s.kind === 'arquivo') Object.assign(src, { id: text(s.id, ''), name: text(s.name, 'Arquivo', 60) });
        else return null;
        return layer(src, { gain: num(l.gain, 0, -30, 12), pan: num(l.pan, 0, -1, 1), delay: num(l.delay, 0, 0, 20), invert: !!l.invert, mute: !!l.mute, solo: !!l.solo });
    }).filter(Boolean);
    const e = p.edit || {}, limits = { start: [0, 5], length: [5, 170], fade: [.03, 1], size: [70, 140], smooth: [0, 1], gain: [-12, 12] };
    const edit = Object.fromEntries(Object.entries(EDIT).map(([k, v]) => [k, limits[k] ? num(e[k], v, ...limits[k]) : e[k] === undefined ? v : !!e[k]]));
    const bands = BANDS.map((b, i) => { const g = p.bands?.[i] || {}; return { ...b, on: g.on === undefined ? b.on : !!g.on, freq: num(g.freq, b.freq, 20, 20000), q: num(g.q, b.q, .3, 8), gain: num(g.gain, b.gain, -18, 18) }; });
    return project(text(p.name, 'Minha IR'), layers, edit, bands);
}
export function clean(s) {
    const kind = has(BANKS, s?.kind) ? s.kind : 'guitarra', ids = BANKS[kind].map(b => b[0]), own = cleanProject(s?.ir?.project);
    const ampId = has(AMPS, s?.amp?.id) ? s.amp.id : 'cristal';
    return {
        preset: text(s?.preset, ''), name: text(s?.name, 'Meu timbre'), kind, bank: ids.includes(s?.bank) ? s.bank : ids[0], tuning: has(TUNINGS[kind], s?.tuning) ? s.tuning : 'std',
        volume: num(s?.volume, 1, 0, 1), tone: num(s?.tone, 1, 0, 1), riff: RIFF_LIST.some(r => r.id === s?.riff) ? s.riff : RIFF_LIST.find(r => r.kind === kind).id,
        pre: chain(s?.pre), post: chain(s?.post), amp: amp(ampId, params(AMPS[ampId], s?.amp?.params), s?.amp?.on !== false),
        ir: own ? { project: own } : { factory: has(FACTORY, s?.ir?.factory) ? s.ir.factory : AMPS[ampId].cab }, cab: { on: s?.cab?.on !== false, level: num(s?.cab?.level, 1, 0, 2) }
    };
}

const read = (k, base) => { try { return JSON.parse(localStorage.getItem(`pedalboard.${k}`)) ?? base; } catch { return base; } };
const write = (k, v) => { try { localStorage.setItem(`pedalboard.${k}`, JSON.stringify(v)); return true; } catch { return false; } };
export const store = { read, write };
export const userTones = () => { const list = read('timbres', []); return Array.isArray(list) ? list.filter(Boolean).map(clean) : []; };
export const saveTones = list => write('timbres', list);

export function first() {
    const m = location.hash.match(/^#t=([\w-]+)/);
    if (m) {
        history.replaceState(null, '', location.pathname);
        try { return { state: clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))))), shared: true }; } catch { /* link quebrado: abre o padrão */ }
    }
    const last = read('atual', null);
    return { state: last ? clean(last) : build(PRESETS[0]), shared: false };
}
export function shareUrl(state) {
    const trim = { ...state, pre: state.pre.map(({ type, on, params: p }) => ({ type, on, params: p })), post: state.post.map(({ type, on, params: p }) => ({ type, on, params: p })) };
    const bytes = new TextEncoder().encode(JSON.stringify(trim, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
    let raw = ''; for (const b of bytes) raw += String.fromCharCode(b);
    return `${location.origin}${location.pathname}#t=${btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
export const hasFiles = state => !!state.ir.project?.layers.some(l => l.src.kind === 'arquivo');

export function createHistory(get, set) {
    let past = [], future = [], now = JSON.stringify(get());
    return {
        push() { const next = JSON.stringify(get()); if (next === now) return; past.push(now); if (past.length > 60) past.shift(); future = []; now = next; },
        undo() { if (past.length) { future.push(now); now = past.pop(); set(JSON.parse(now)); } },
        redo() { if (future.length) { past.push(now); now = future.pop(); set(JSON.parse(now)); } },
        get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; }
    };
}
