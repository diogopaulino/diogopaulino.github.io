/** Tudo que fica no aparelho. Leitura tolerante: dado estragado vira o padrão. */
import { cleanTeam } from './teams.js?v=1';

const KEY = 'futebol-de-botao.v1';
const DEFAULTS = {
    mode: 'ia', level: 'facil', minutes: 2, home: 'caramelo', away: 'madrugada', custom: null, camera: 'mesa',
    free: false, quality: 'auto', volume: 70, sound: true, haptics: true, tutorial: 0, drills: {}, cup: null, titles: 0,
    record: { v: 0, e: 0, d: 0 }
};

const OPTIONS = {
    mode: ['ia', 'dois', 'copa', 'treino'], level: ['facil', 'medio', 'dificil'], minutes: [2, 3, 10],
    camera: ['mesa', 'cima', 'botao'], quality: ['auto', 'low', 'medium', 'high']
};

export function parse(text) {
    let raw = null;
    try { raw = JSON.parse(text); } catch { /* dado estragado: fica o padrão */ }
    const s = { ...DEFAULTS, ...(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) };
    for (const [k, list] of Object.entries(OPTIONS)) if (!list.includes(s[k])) s[k] = DEFAULTS[k];
    for (const k of ['free', 'sound', 'haptics']) s[k] = Boolean(s[k]);
    s.volume = Number.isFinite(s.volume) ? Math.max(0, Math.min(100, s.volume)) : DEFAULTS.volume;
    s.tutorial = Number.isFinite(s.tutorial) ? s.tutorial : 0;
    s.custom = s.custom ? cleanTeam(s.custom) : null;
    s.drills = s.drills && typeof s.drills === 'object' ? s.drills : {};
    s.record = { ...DEFAULTS.record, ...(s.record && typeof s.record === 'object' ? s.record : {}) };
    return s;
}

export function load() {
    let text = null;
    try { text = localStorage.getItem(KEY); } catch { /* navegação privada */ }
    return parse(text);
}

export function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sem espaço ou bloqueado: joga sem salvar */ }
}
