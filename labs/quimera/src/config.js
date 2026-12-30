/**
 * Quimera — peças e combinações.
 *
 * Cada kit tem cabeça, corpo e acessório (assets/<id>-<slot>.glb). O corpo guarda os dois
 * encaixes, em metros, com os pés em y = 0 e a frente em +z:
 *   neck  base do pescoço, origem de toda cabeça
 *   hand  centro da mão direita fechada, origem de todo acessório (o cabo corre em y)
 * `floor`: acessório que se apoia no chão; usa só x e z da mão.
 */
export const SLOTS = ['head', 'body', 'accessory'];
export const SLOT_NAMES = { head: 'Cabeça', body: 'Corpo', accessory: 'Acessório' };
export const STORAGE_KEY = 'quimera-mix-v2';

export const KITS = [
    { id: 'wizard', head: 'Mago', body: 'Mago', accessory: 'Cajado', floor: true, neck: [0, 1.5, -0.03], hand: [-0.387, 1.27, 0.312] },
    { id: 'astronaut', head: 'Astronauta', body: 'Astronauta', accessory: 'Megafone', neck: [0, 1.489, 0], hand: [-0.374, 1.174, 0.399] },
    { id: 'samurai', head: 'Samurai', body: 'Samurai', accessory: 'Katana', neck: [0, 1.5, -0.035], hand: [-0.394, 1.19, 0.342] },
    { id: 'cowboy', head: 'Caubói', body: 'Caubói', accessory: 'Pá', floor: true, neck: [0, 1.52, 0], hand: [-0.382, 1.196, 0.352] },
    { id: 'pirate', head: 'Pirata', body: 'Pirata', accessory: 'Sabre', neck: [0, 1.525, -0.01], hand: [-0.333, 1.306, 0.31] },
    { id: 'knight', head: 'Cavaleiro', body: 'Cavaleiro', accessory: 'Espada', neck: [0, 1.565, -0.02], hand: [-0.429, 1.238, 0.327] },
    { id: 'ninja', head: 'Ninja', body: 'Ninja', accessory: 'Espada ninja', neck: [0, 1.49, -0.04], hand: [-0.343, 1.233, 0.217] },
    { id: 'plague', head: 'Médico da peste', body: 'Médico da peste', accessory: 'Lampião', floor: true, neck: [0, 1.6, -0.02], hand: [-0.414, 1.161, 0.378] },
    { id: 'explorer', head: 'Exploradora', body: 'Exploradora', accessory: 'Picareta', neck: [0.02, 1.45, 0.09], hand: [-0.37, 1.171, 0.338] },
    { id: 'robot', head: 'Robô', body: 'Robô', accessory: 'Chave inglesa', neck: [0, 1.555, -0.02], hand: [-0.349, 1.199, 0.234] },
    { id: 'viking', head: 'Viking', body: 'Viking', accessory: 'Machado', neck: [0, 1.53, -0.03], hand: [-0.394, 1.203, 0.3] },
    { id: 'spartan', head: 'Espartano', body: 'Espartano', accessory: 'Lança', floor: true, neck: [0, 1.5, -0.02], hand: [-0.344, 1.24, 0.211] },
    { id: 'bull', head: 'Touro', body: 'Mercador', accessory: 'Ukulele', neck: [0, 1.49, -0.02], hand: [-0.348, 1.194, 0.303] }
];

export const KIT_BY_ID = Object.fromEntries(KITS.map((k) => [k.id, k]));

/** Cores das roupas (sRGB). `original` deixa a textura como veio. */
export const COLORS = [
    { id: 'original', name: 'Original', hex: null },
    { id: 'vermelho', name: 'Vermelho', hex: 0xb51f24 },
    { id: 'laranja', name: 'Laranja', hex: 0xd9601a },
    { id: 'amarelo', name: 'Amarelo', hex: 0xdfa314 },
    { id: 'verde', name: 'Verde', hex: 0x2b7540 },
    { id: 'turquesa', name: 'Turquesa', hex: 0x128f98 },
    { id: 'azul', name: 'Azul', hex: 0x274f9e },
    { id: 'roxo', name: 'Roxo', hex: 0x633a94 },
    { id: 'rosa', name: 'Rosa', hex: 0xc4557f }
];
export const COLOR_BY_ID = Object.fromEntries(COLORS.map((c) => [c.id, c]));
export const START = { head: 'wizard', body: 'wizard', accessory: 'wizard', color: 'original' };

export const pieceName = (slot, id) => KIT_BY_ID[id][slot];
export const pieceUrl = (slot, id) => new URL(`../assets/${id}-${slot}.glb?v=3`, import.meta.url).href;
export const mixTitle = (ids) => SLOTS.map((s) => pieceName(s, ids[s])).join(' + ');

/** Peça vizinha na lista, com volta nas pontas. */
export function neighbor(id, dir) {
    const i = KITS.findIndex((k) => k.id === id) + dir;
    return KITS[(i + KITS.length) % KITS.length].id;
}

export const nextColor = (id) => COLORS[(COLORS.findIndex((c) => c.id === id) + 1) % COLORS.length].id;

/** Sorteia três kits diferentes entre si e diferentes das peças atuais, e outra cor. */
export function surprise(now) {
    const out = {};
    for (const slot of SLOTS) {
        const free = KITS.filter((k) => k.id !== now[slot] && !Object.values(out).includes(k.id));
        out[slot] = free[Math.floor(Math.random() * free.length)].id;
    }
    const colors = COLORS.filter((c) => c.id !== now.color);
    out.color = colors[Math.floor(Math.random() * colors.length)].id;
    return out;
}

/** `cabeça-corpo-acessório`, com `-cor` no fim quando não é a original. */
export const toHash = (ids) => [...SLOTS.map((s) => ids[s]), ...(ids.color === 'original' ? [] : [ids.color])].join('-');

export function parseHash(hash) {
    const [head, body, accessory, color = 'original', ...rest] = String(hash || '').replace(/^#/, '').split('-');
    if (rest.length || !Object.hasOwn(COLOR_BY_ID, color)) return null;
    if (![head, body, accessory].every((id) => Object.hasOwn(KIT_BY_ID, id))) return null;
    return { head, body, accessory, color };
}
