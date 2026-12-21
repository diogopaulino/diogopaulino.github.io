import { STORAGE_KEY } from '../core/assets.js?v=50';

export const CHECKPOINTS = [
    'home_intro',
    'ship_start',
    'storm_start',
    'storm_rope',
    'castle_beach',
    'castle_exterior',
    'secret_door',
    'sleeping_guard',
    'princess_cell',
    'tiger_room',
    'princess_rescued',
    'escape_start',
    'beach_escape',
    'ship_escape',
    'ending'
];

const NAMES = {
    home_intro: 'Sala da lareira', ship_start: 'Convés', storm_start: 'Tempestade',
    storm_rope: 'Leme solto', castle_beach: 'Praia', castle_exterior: 'Muralhas',
    secret_door: 'Porta secreta', sleeping_guard: 'Guarda adormecido',
    princess_cell: 'Cela de Camila', tiger_room: 'Salão do tigre',
    princess_rescued: 'Camila a salvo', escape_start: 'Fuga do castelo',
    beach_escape: 'De volta à praia', ship_escape: 'Velas ao vento', ending: 'Epílogo'
};

export class CheckpointManager {
    label(id = this.current) {
        return NAMES[id] || 'Sala da lareira';
    }

    constructor() {
        this.current = 'home_intro';
        this.data = this.load() || { checkpoint: 'home_intro', flags: {}, inventory: {} };
    }

    load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    }

    hasSave() {
        return Boolean(this.load()?.checkpoint);
    }

    save(id, extra = {}) {
        this.current = id;
        this.data = {
            checkpoint: id,
            flags: extra.flags || this.data.flags || {},
            inventory: extra.inventory || this.data.inventory || {},
            quest: extra.quest || this.data.quest,
            level: extra.level || this.data.level
        };
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
        } catch { /* privado */ }
    }

    clear() {
        this.current = 'home_intro';
        this.data = { checkpoint: 'home_intro', flags: {}, inventory: {} };
        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch { /* privado */ }
    }
}
