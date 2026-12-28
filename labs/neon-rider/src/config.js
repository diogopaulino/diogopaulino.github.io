/**
 * Neon Rider — constantes, bairros, dificuldades e presets de qualidade.
 * Escala: 1 unidade = 1 m. Velocidades em m/s; o painel mostra km/h (m/s · 3,6).
 */

export const STORAGE_KEY = 'neon-rider-v3';
/** Versão anterior (pista reta, sem relógio): migra os ajustes, não os recordes. */
const LEGACY_KEY = 'neon-rider-v2';

/** Seção da avenida: duas faixas na mão da moto (x > 0) e duas na contramão (x < 0). */
export const ROAD = {
    lanes: [-5.25, -1.75, 1.75, 5.25],
    laneWidth: 3.5,
    /** Meia-largura do asfalto, até o meio-fio. */
    half: 7.6,
    /** Alinhamento das fachadas. */
    wall: 12.6,
    /** Quarteirão: 120 m com meia rua transversal (7 m) em cada ponta. */
    block: 120,
    gap: 7
};

export const BIKE = {
    width: 0.8,
    length: 2.1,
    wheelRadius: 0.322
};

/**
 * Bairros, na ordem em que aparecem. As cores são interpoladas na passagem de um para outro.
 *   fog/zenith  neblina (e horizonte) e alto do céu        neonA/neonB  cor dominante dos letreiros
 *   lamp        luz dos postes, com passo (m), x e altura da lâmpada em relação ao eixo da pista
 */
export const DISTRICTS = {
    centro: {
        id: 0, name: 'Centro', tag: 'néon na chuva',
        fog: 0x2a1a3e, zenith: 0x070a1c, neonA: 0xff2f7d, neonB: 0x21d4ff, ambient: 0x54486e,
        lamp: 0xffb166, lampGain: 1, pitch: 30, lampX: 5.6, lampY: 9.0, density: 0.0062
    },
    tunel: {
        id: 1, name: 'Túnel Aurora', tag: 'pé embaixo',
        fog: 0x3a2210, zenith: 0x0a0604, neonA: 0xff8a2b, neonB: 0xffd36b, ambient: 0x5a4026,
        lamp: 0xffa64a, lampGain: 1.25, pitch: 10, lampX: 3.4, lampY: 5.75, density: 0.0070
    },
    liberdade: {
        id: 2, name: 'Bairro das Lanternas', tag: 'lámen, fliperama e karaokê',
        fog: 0x3a1230, zenith: 0x0d0618, neonA: 0xff3b30, neonB: 0x36ffc9, ambient: 0x6a4058,
        lamp: 0xffe2b8, lampGain: 0.72, pitch: 20, lampX: 8.4, lampY: 5.2, density: 0.0072
    },
    ponte: {
        id: 3, name: 'Ponte', tag: 'vento de lado',
        fog: 0x12224a, zenith: 0x040818, neonA: 0x2fb4ff, neonB: 0xff4fd0, ambient: 0x3a4c7c,
        lamp: 0xbfe0ff, lampGain: 0.8, pitch: 30, lampX: 7.0, lampY: 8.4, density: 0.0038
    }
};

/** Rádios: cada fita recolhida troca a música. */
export const STATIONS = [
    { name: 'WAVE 84', tagline: 'synth da meia-noite' },
    { name: 'VHS FM', tagline: 'trilha de perseguição' },
    { name: 'ARCADE AM', tagline: 'ficha nova, som novo' },
    { name: 'DISCO 12', tagline: 'pista cheia' }
];

/**
 * Dificuldades: a moto (physics.js#BIKES), o traçado (course.js) e o trânsito.
 *   blocks   quarteirões de Centro, Túnel, Bairro das Lanternas e Ponte
 *   bend     multiplicador da curvatura do traçado
 *   pace     ritmo médio (m/s) que o relógio exige: tempo do setor = comprimento / pace
 *   density  carros por 100 m, somando as duas mãos · kmh: velocidade do trânsito
 *   tapes    fitas iniciais: cada batida rebobina uma
 */
export const DIFFICULTY = {
    cruise: {
        id: 'cruise', label: 'Passeio', bike: 'naked', blocks: [10, 2, 9, 9], bend: 0.7, pace: 24,
        density: 2.6, kmh: [38, 58], shift: 0.04, tapes: 5, tapeEvery: 170,
        blurb: 'Naked 700, 192 km/h. Curvas abertas, trânsito leve e 5 fitas. 3,6 km.'
    },
    night: {
        id: 'night', label: 'Madrugada', bike: 'sport', blocks: [13, 3, 12, 12], bend: 1, pace: 33,
        density: 3.8, kmh: [44, 68], shift: 0.1, tapes: 3, tapeEvery: 240,
        blurb: 'Street 765, 233 km/h. Avenida cheia, relógio justo e 3 fitas. 4,8 km.'
    },
    turbo: {
        id: 'turbo', label: 'Turbo', bike: 'superbike', blocks: [16, 4, 15, 15], bend: 1.25, pace: 38,
        density: 4.8, kmh: [50, 78], shift: 0.16, tapes: 2, tapeEvery: 320,
        blurb: 'Superbike 1000, 308 km/h. Curvas fechadas, trânsito agressivo e 2 fitas. 6 km.'
    }
};

export const MAX_TAPES = 6;

/**
 * Pontos: 1 por metro (2 na contramão), 300 por fita, 150 por passada "por um triz"
 * multiplicados pela sequência (até ×5) e dobrados na contramão.
 */
export const SCORE = { tape: 300, nearMiss: 150, maxChain: 5 };

/**
 * mirror: fração da resolução usada no reflexo do asfalto · view: quarteirões à frente ·
 * lights: luzes dinâmicas perto da moto · detail: calçada cheia (0 a 1)
 */
export const QUALITY = {
    low: { id: 'low', pixelRatio: 1, samples: 0, bloom: 4, mirror: 0.32, taps: 2, view: 3, rain: 220, lights: 0, detail: 0.45, sparks: 60, rooms: 0 },
    medium: { id: 'medium', pixelRatio: 1.5, samples: 2, bloom: 5, mirror: 0.42, taps: 4, view: 4, rain: 420, lights: 2, detail: 0.75, sparks: 120, rooms: 1 },
    high: { id: 'high', pixelRatio: 2, samples: 4, bloom: 6, mirror: 0.5, taps: 6, view: 5, rain: 700, lights: 3, detail: 1, sparks: 200, rooms: 1 }
};

function readJson(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch {
        return null;
    }
}

export function loadSettings() {
    const fallback = {
        difficulty: 'cruise', quality: 'auto', volume: 72, muted: false,
        autoThrottle: true, shake: true, camera: 0,
        /** Recordes por dificuldade: { [id]: { time: s | null, dist: m, score } } */
        records: {}
    };
    let saved = readJson(STORAGE_KEY);
    if (!saved || typeof saved !== 'object') {
        const old = readJson(LEGACY_KEY);
        saved = old && typeof old === 'object' ? { ...old, records: {} } : {};
    }
    const out = { ...fallback, ...saved };
    // Valor corrompido no armazenamento não pode derrubar o menu.
    if (!DIFFICULTY[out.difficulty]) out.difficulty = fallback.difficulty;
    if (!['auto', 'low', 'medium', 'high'].includes(out.quality)) out.quality = 'auto';
    out.volume = Number.isFinite(out.volume) ? Math.min(100, Math.max(0, out.volume)) : fallback.volume;
    out.muted = Boolean(out.muted);
    out.autoThrottle = out.autoThrottle !== false;
    out.shake = out.shake !== false;
    out.camera = [0, 1, 2].includes(out.camera) ? out.camera : 0;
    if (!out.records || typeof out.records !== 'object') out.records = {};
    return out;
}

export function saveSettings(settings) {
    const { difficulty, quality, volume, muted, autoThrottle, shake, camera, records } = settings;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ difficulty, quality, volume, muted, autoThrottle, shake, camera, records }));
    } catch {
        /* modo privado ou cota cheia: o jogo segue sem salvar */
    }
}
