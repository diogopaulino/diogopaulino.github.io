/**
 * Santos Orla 3D — dados geográficos e regras do digital twin.
 *
 * Escala: 1 unidade = 1 metro, em tudo. A orla tem o comprimento real: 7.517 m de eixo, do
 * começo da Av. Presidente Wilson (divisa com São Vicente) ao terminal da balsa, medidos no
 * mapa (orla-real.js: Overture Maps / OpenStreetMap). Canais, ruas, prédios, jardim e
 * areia ficam onde o mapa diz.
 *
 * Orla retificada: a baía foi "desenrolada". x acompanha a avenida da praia e z é a
 * distância perpendicular a ela, então toda medida ao longo e através da orla é real e só
 * a curvatura da enseada se perde (o mapa de bolso mostra o traçado verdadeiro).
 *   x = s − S0   (s = metros ao longo do eixo, de oeste para leste)
 *   z = n − N0   (n = metros a partir do eixo, positivo para o mar)
 *
 * Eixos: +X = leste (Ponta da Praia) · +Z = sul (mar) · −Z = norte (cidade) · +Y = cima.
 * O sol nasce no leste, cruza pelo NORTE (hemisfério sul) e se põe no oeste — por isso
 * os prédios sombreiam a areia no fim da tarde, como na Santos real.
 *
 * Dois espaços de coordenada em z:
 *   canônico  o corte típico da orla (ZONES): é nele que os geradores desenham e que a
 *             multidão e o trânsito andam;
 *   real      o corte medido naquele x. `warpZ` leva do canônico ao real e `unwarpZ`
 *             volta. O visitante, a câmera e tudo que vai para a tela estão no real.
 * Em x não há diferença: o x canônico é o x real.
 *
 * Jardins: 5.335 m × ~45–50 m ≈ 218.800 m² (Guinness). Ciclovia ~7,9 km.
 * Camada visual: malha procedural (sem Photorealistic 3D Tiles — exigiriam chave no cliente).
 */
import { PLAYGROUNDS, SHOWERS } from './pontos.js';
import { REAL } from './orla-real.js';
import { measuredWater } from './praia.js';

export const STORAGE_KEY = 'santos-orla-3d-v2';

/** Origem do mundo no mapa: s = S0 fica em x = 0 e n = N0 em z = 0. */
export const S0 = 3760;
export const N0 = 16;

/** Nome da avenida da praia em cada trecho, pelos endereços do mapa. Da Rua Carlos de Campos em
 * diante, a antiga Saldanha da Gama é Avenida Rei Pelé (Lei 4.550/2024). */
export const avenueAt = (x) => {
    const s = x + S0;
    return s < 2425 ? 'Avenida Presidente Wilson' : s < 3385 ? 'Avenida Vicente de Carvalho' : s < 5954 ? 'Avenida Bartolomeu de Gusmão' : 'Avenida Rei Pelé';
};

/** Comprimento real do eixo da orla (m). */
export const ORLA_LENGTH = REAL.length;
export const ORLA_HALF = ORLA_LENGTH * 0.5;

/** Cota do calçadão/jardim acima do nível médio do mar (m). */
export const LAND_Y = 2.6;

/** Extensão construída (m): 240 m de São Vicente a oeste e o pátio da balsa a leste. */
export const WORLD_WEST = -S0 - 240;
export const WORLD_EAST = ORLA_LENGTH - S0 + 60;
/** Trecho por onde o visitante circula. */
export const WALK_WEST = -S0 + 24;
export const WALK_EAST = ORLA_LENGTH - S0 - 30;
/** Fundo do bairro: até aqui os prédios e as ruas vêm do levantamento (z real, m). */
export const CITY_NORTH = -432;

/**
 * O mundo é montado em setores de 176 m (uma fatia do lote estático). X_WEST e X_EAST são
 * os limites do setor em construção: os geradores leem os dois a cada chamada, então o mesmo
 * código que antes desenhava a orla inteira desenha um trecho. SECTOR_SEED muda a semente
 * de cada trecho para as sequências aleatórias não se repetirem a cada 176 m.
 */
export const SECTOR = 176;
export const SECTOR_ORIGIN = -4048;
export const SECTOR_COUNT = Math.ceil((WORLD_EAST - SECTOR_ORIGIN) / SECTOR);
export let X_WEST = WORLD_WEST;
export let X_EAST = WORLD_EAST;
export let SECTOR_SEED = 0;
export function setRange(x0 = WORLD_WEST, x1 = WORLD_EAST, seed = 0) {
    X_WEST = Math.max(WORLD_WEST, x0);
    X_EAST = Math.min(WORLD_EAST, x1);
    SECTOR_SEED = seed;
}
export const sectorOf = (x) => Math.max(0, Math.min(SECTOR_COUNT - 1, Math.floor((x - SECTOR_ORIGIN) / SECTOR)));
/** Primeiro ponto da malha global `origem + k·passo` dentro do setor (sem buraco nas emendas). */
export const gridFrom = (step, phase = 0) => X_WEST + ((((phase - X_WEST) % step) + step) % step);

/**
 * Faixas no eixo Z (cidade → mar) do corte típico. Cada par é [início, fim] em metros.
 * Medianas do mapa entre o Emissário e o Canal 6: pistas a ±8,2 m do eixo (canteiro de
 * 6,7 m), jardim de 22 a 62 m, areia a partir de 65 m e linha d'água a 233 m do eixo.
 */
export const ZONES = {
    inland: -150,
    buildFront: -33.2,         // gradil dos prédios (a fachada fica no recuo real de cada lote)
    cityWalk: [-33.2, -28.7],  // calçada dos prédios
    roadN: [-28.7, -19.2],     // pista sentido oeste (3 faixas)
    median: [-19.2, -12.5],
    roadS: [-12.5, -3],        // pista sentido leste
    walk: [-3, 3],             // calçadão de pedra portuguesa
    bike: [3.6, 6.6],          // ciclovia
    garden: [7, 40],           // jardins da orla
    promenade: [40, 45.5],     // passeio da praia (quiosques, postos)
    wall: 45.8,                // guia rente à areia; mureta só no cais da Ponta da Praia
    sandTop: 47,
    waterline: 217,            // linha d'água na maré média
    walkMax: 278               // até onde dá para entrar no mar: água no peito (~1,3 m)
};

/** Declividade da areia (m/m) e cota no topo da praia. */
export const SAND_Y0 = 2.5; // guia do calçadão 10 cm acima da areia, sem muro (fotos da obra do Embaré, 2026)
export const SAND_SLOPE = 2 / (ZONES.waterline - ZONES.sandTop); // fundo do mar rente à praia
/** Declive do fundo depois da arrebentação (m/m) e onde ele começa, além da linha d'água. */
const SHELF = 0.035;
const SHELF_Z = ZONES.waterline + 44;

// ---------------------------------------------------------------------------------------
// Corte real a cada 25 m
// ---------------------------------------------------------------------------------------

const STEP = REAL.step;
export const PROFILE_X0 = -4000;
export const PROFILE_N = 320;
const KNOTS = 11;
/**
 * Nós do corte canônico; entre dois nós a deformação é linear. O jardim tem duas margens
 * rígidas de GARDEN_EDGE metros: o que fica junto ao calçadão (alameda, bancos) e junto ao
 * passeio da praia (quiosques, postos, cerca viva) guarda a distância real da borda, e só o
 * miolo do gramado estica ou encolhe com a largura medida.
 */
export const GARDEN_EDGE = 9;
const KC = [ZONES.roadN[0], ZONES.roadN[1], ZONES.roadS[0], ZONES.roadS[1], ZONES.garden[0], ZONES.garden[0] + GARDEN_EDGE,
    ZONES.garden[1] - GARDEN_EDGE, ZONES.garden[1], ZONES.wall, ZONES.sandTop, ZONES.waterline];
const KR = new Float32Array(PROFILE_N * KNOTS);
/** 0 = jardim · 1 = faixa construída (José Menino, perto da divisa) · 2 = cais sem jardim. */
const KIND = new Uint8Array(PROFILE_N);
const ROAD_W = ZONES.roadS[1] - ZONES.roadS[0];

/** Plataformas reais (s, n) usadas para tirar o contorno delas da linha de costa. */
const EMISSARIO = { s0: 571, s1: 664, n1: 455 };

(function buildProfile() {
    const count = REAL.profile.length / 7;
    const col = (k) => Array.from({ length: count }, (_, i) => REAL.profile[i * 7 + k]);
    const blur = (v) => v.map((_, i) => {
        let sum = 0;
        let w = 0;
        for (let d = -2; d <= 2; d++) {
            const q = v[Math.min(count - 1, Math.max(0, i + d))];
            const k = 3 - Math.abs(d);
            sum += q * k;
            w += k;
        }
        return sum / w;
    });
    const cityLane = blur(col(0));
    const seaLane = blur(col(1));
    const gardenFrom = col(2);
    const sandFrom = col(4);
    const coast = col(5).map((v, i) => measuredWater(i * STEP) ?? v);
    // A costa do mapa contorna a plataforma do Emissário: ali vale a praia dos dois lados.
    const a = Math.floor(EMISSARIO.s0 / STEP) - 1;
    const b = Math.ceil(EMISSARIO.s1 / STEP) + 2;
    for (let i = a + 1; i < b; i++) {
        coast[i] = coast[a] + ((coast[b] - coast[a]) * (i - a)) / (b - a);
        sandFrom[i] = sandFrom[a] + ((sandFrom[b] - sandFrom[a]) * (i - a)) / (b - a);
        gardenFrom[i] ??= gardenFrom[a];
    }
    for (let j = 0; j < PROFILE_N; j++) {
        const s = PROFILE_X0 + S0 + j * STEP;
        const i = Math.min(count - 1, Math.max(0, Math.round(s / STEP)));
        let cn = cityLane[i];
        let cs = seaLane[i];
        const tight = ROAD_W + 1.2 - (cs - cn);
        if (tight > 0) {
            cn -= tight / 2;
            cs += tight / 2;
        }
        const o = j * KNOTS;
        KR[o] = cn - ROAD_W / 2 - N0;
        KR[o + 1] = cn + ROAD_W / 2 - N0;
        KR[o + 2] = cs - ROAD_W / 2 - N0;
        KR[o + 3] = cs + ROAD_W / 2 - N0;
        KR[o + 4] = KR[o + 3] + (ZONES.garden[0] - ZONES.roadS[1]);
        const sand = sandFrom[i] !== null;
        // mureta: onde há areia, na borda dela; no cais, sobre a própria linha de costa
        const wall = Math.max(KR[o + 4] + 2.5, (sand ? sandFrom[i] : coast[i]) - N0);
        KR[o + 8] = wall;
        KR[o + 7] = Math.max(KR[o + 4], wall - (ZONES.wall - ZONES.garden[1]));
        const edge = Math.min(GARDEN_EDGE, (KR[o + 7] - KR[o + 4]) * 0.3);
        KR[o + 5] = KR[o + 4] + edge;
        KR[o + 6] = KR[o + 7] - edge;
        KR[o + 9] = wall + (ZONES.sandTop - ZONES.wall);
        KR[o + 10] = sand ? Math.max(KR[o + 9] + 0.5, coast[i] - N0) : KR[o + 9] + 0.5;
        const near = [-1, 0, 1].some((d) => gardenFrom[Math.min(count - 1, Math.max(0, i + d))] !== null);
        KIND[j] = !sand || KR[o + 7] - KR[o + 4] < 6 ? 2 : near ? 0 : 1;
    }
})();

function at(x) {
    const f = Math.min(PROFILE_N - 1.001, Math.max(0, (x - PROFILE_X0) / STEP));
    at.i = Math.floor(f) * KNOTS;
    at.t = f - Math.floor(f);
}
const knot = (k) => KR[at.i + k] + (KR[at.i + KNOTS + k] - KR[at.i + k]) * at.t;

/** z canônico → z real naquele x. */
export function warpZ(x, zc) {
    at(x);
    if (zc <= KC[0]) return zc - KC[0] + knot(0);
    for (let k = 1; k < KNOTS; k++) {
        if (zc < KC[k]) {
            const a = knot(k - 1);
            return a + ((knot(k) - a) * (zc - KC[k - 1])) / (KC[k] - KC[k - 1]);
        }
    }
    return zc - KC[KNOTS - 1] + knot(KNOTS - 1);
}

/** z real → z canônico naquele x. */
export function unwarpZ(x, z) {
    at(x);
    let a = knot(0);
    if (z <= a) return z - a + KC[0];
    for (let k = 1; k < KNOTS; k++) {
        const b = knot(k);
        if (z < b) return KC[k - 1] + ((KC[k] - KC[k - 1]) * (z - a)) / Math.max(1e-4, b - a);
        a = b;
    }
    return z - a + KC[KNOTS - 1];
}

/** Quanto a faixa que contém `zc` estica (> 1) ou encolhe (< 1) naquele x. */
export function bandScale(x, zc) {
    at(x);
    for (let k = 1; k < KNOTS; k++) {
        if (zc < KC[k]) return zc <= KC[0] ? 1 : (knot(k) - knot(k - 1)) / (KC[k] - KC[k - 1]);
    }
    return 1;
}
/** Faixa que quase não existe naquele trecho. A areia real chega a um quinto da do corte canônico
 *  e continua sendo praia; no resto da orla, abaixo de 0,3 a faixa sumiu. */
export const bandGone = (x, z) => bandScale(x, z) < (z > ZONES.sandTop ? 0.1 : 0.3);

/** Derivada de `warpZ` em x: o quanto a faixa desvia para o mar por metro andado a leste. */
export const warpSlope = (x, zc) => (warpZ(x + 2, zc) - warpZ(x - 2, zc)) / 4;

/** 0 = jardim · 1 = faixa construída, sem jardim · 2 = cais (jardim e areia somem). */
export const gardenKind = (x) => KIND[Math.min(PROFILE_N - 1, Math.max(0, Math.round((x - PROFILE_X0) / STEP)))];
/** Há areia seca naquele x? */
export function hasSand(x) {
    at(x);
    return knot(10) - knot(9) > 6;
}
/** z canônico a `m` metros reais do pé da mureta. */
export const onSand = (x, m) => unwarpZ(x, warpZ(x, ZONES.sandTop) + m);
/** Largura real do jardim e da areia seca naquele x (m). */
export function gardenWidth(x) {
    at(x);
    return knot(7) - knot(4);
}
export function sandWidth(x) {
    at(x);
    return knot(10) - knot(9);
}

/** Corte real para os shaders: (linha d'água, topo da areia, eixo do canteiro, fileira de postes do calçadão). */
export function profileTexels() {
    const data = new Float32Array(PROFILE_N * 4);
    for (let j = 0; j < PROFILE_N; j++) {
        const o = j * KNOTS;
        data[j * 4] = KR[o + 10];
        data[j * 4 + 1] = KR[o + 9];
        data[j * 4 + 2] = (KR[o + 1] + KR[o + 2]) / 2;
        data[j * 4 + 3] = KR[o + 3] + (ZONES.bike[1] + 0.2 - ZONES.roadS[1]);
    }
    return data;
}

// ---------------------------------------------------------------------------------------
// Relevo (espaço canônico)
// ---------------------------------------------------------------------------------------

/** Profundidade do mar (m, positivo = submerso) — mesma função usada no shader do oceano. */
export function seaDepth(z, x = 0) {
    const beach = (z - shoreline(x)) * SAND_SLOPE + Math.max(0, z - SHELF_Z) * SHELF;
    if (x < QUAY_X || z <= ZONES.wall) return beach;
    const q = smoothstep(QUAY_X, QUAY_X + 70, x);
    return beach + (Math.min(8, 0.9 + 0.13 * (warpZ(x, z) - warpZ(x, ZONES.wall))) - beach) * q;
}
/**
 * Dali para leste a areia acaba e a água do canal do porto encosta no cais: fundo de
 * 0,9 + 0,13·d m a d metros do muro, até 8 m (estimativa; o mapa não traz batimetria).
 */
const QUAY_X = 1985;
const smoothstep = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

// Linha d'água do corte canônico: reta, com a ondulação miúda das cúspides de praia. A
// forma da enseada (areia larga no José Menino, estreita na Aparecida, cais na Ponta da
// Praia) vem do corte real.
export function shoreline(x) {
    return ZONES.waterline + 2.6 * Math.sin(x * 0.039) + 1.1 * Math.sin(x * 0.092);
}

export function canalEnd(c) {
    return c.id === 7 ? ZONES.wall + 1 : shoreline(c.x) - 7;
}

export function sandY(x, z) {
    const shore = shoreline(x);
    const depth = x < QUAY_X ? (z - shore) * SAND_SLOPE : seaDepth(z, x);
    // A areia submersa conserva o declive do mar; no seco sobe até a cota do topo da praia.
    return depth >= 0 || x > QUAY_X + 70 ? -seaDepth(z, x) : (SAND_Y0 / (shore - ZONES.sandTop)) * (shore - z);
}

/** Praia do Itararé e São Vicente: a costa segue o rumo dos dois últimos pontos do mapa. */
export const westShore = (x) => (x > -5000 ? 358 + 0.82 * (-3973 - x) : 1200 + (x + 5000));
/** Cota do fundo e da areia a oeste da divisa: rampa suave na praia, mais íngreme no mar. */
export const westBeachY = (x, z) => (westShore(x) - z) * (z < westShore(x) ? 0.0105 : 0.03) - 0.25;

/**
 * Profundidade em coordenadas reais para o oceano. O corte vem numa textura de PROFILE_N × 1
 * (ver profileTexels); além da linha d'água a deformação é só um deslocamento, então basta
 * trazer z de volta ao corte canônico e repetir a conta de `seaDepth`.
 */
export const SEA_DEPTH_GLSL = /* glsl */ `
uniform highp sampler2D uOrlaProfile;
vec4 orlaProfile(float x) {
    float f = clamp((x - (${PROFILE_X0.toFixed(1)})) / ${STEP.toFixed(1)}, 0.0, ${(PROFILE_N - 1.001).toFixed(3)});
    int i = int(f);
    return mix(texelFetch(uOrlaProfile, ivec2(i, 0), 0), texelFetch(uOrlaProfile, ivec2(i + 1, 0), 0), f - float(i));
}
float gfxSeaDepth(vec2 xz) {
    // a leste do cais da Ponta da Praia corre o canal do porto
    if (xz.x > ${(WORLD_EAST + 0.5).toFixed(1)}) return 9.0;
    // a oeste da divisa vale a rampa de westBeachY
    float west = ${WORLD_WEST.toFixed(1)} - xz.x;
    float off = xz.y - (xz.x > -5000.0 ? 358.0 - 0.82 * (xz.x + 3973.0) : 6200.0 + xz.x);
    float bay = off * (off < 0.0 ? 0.0105 : 0.03) + 0.25;
    if (west > 40.0) return bay;
    vec4 cut = orlaProfile(xz.x);
    float zc = xz.y > cut.x ? ${ZONES.waterline.toFixed(1)} + xz.y - cut.x
        : ${ZONES.sandTop.toFixed(1)} + (xz.y - cut.y) * ${(ZONES.waterline - ZONES.sandTop).toFixed(1)} / max(0.5, cut.x - cut.y);
    float shore = ${ZONES.waterline.toFixed(1)} + 2.6 * sin(xz.x * 0.039) + 1.1 * sin(xz.x * 0.092);
    float depth = (zc - shore) * ${SAND_SLOPE.toFixed(6)} + max(0.0, zc - ${SHELF_Z.toFixed(1)}) * ${SHELF.toFixed(3)};
    depth = mix(depth, min(8.0, 0.9 + 0.13 * (xz.y - cut.y + ${(ZONES.sandTop - ZONES.wall).toFixed(1)})), smoothstep(${QUAY_X.toFixed(1)}, ${(QUAY_X + 70).toFixed(1)}, xz.x));
    return mix(depth, bay, clamp(west / 40.0, 0.0, 1.0));
}`;

/**
 * Plataformas sobre a areia/mar na cota do calçadão (entra-se pelo passeio da praia).
 * Dentro da faixa X de uma plataforma, z > mureta pertence só a ela (guarda-corpos nas laterais).
 * Medidas do mapa: o Emissário tem 93 m de largura e avança até 455 m do eixo da avenida;
 * o Deck do Pescador sai 35 m da mureta e abre em "T", com barra de 58,9 m.
 * `area`: contorno caminhável em metros reais [x, z], para píer que não é um retângulo. Nele
 * x0 e x1 são só a entrada (a abertura na mureta), e o contorno recua 2 m para dentro do passeio.
 */
export const PLATFORMS = [
    { id: 'emissario', x0: EMISSARIO.s0 - S0, x1: EMISSARIO.s1 - S0, z1: ZONES.waterline + 172 },
    { id: 'deck', x0: 6142.5 - S0, x1: 6148.5 - S0 },
    { id: 'perdigao', x0: 6553.7 - S0, x1: 6571 - S0, z1: ZONES.waterline + 20 }
];
/** Pontos reais [x, z] de um píer do mapa (REAL.piers), pelo nome. */
export const pierOutline = (name) => {
    const { pts } = REAL.piers.find((p) => p.name === name && p.pts.length > 4);
    return Array.from({ length: pts.length / 2 }, (_, i) => [pts[i * 2] - S0, pts[i * 2 + 1] - N0]);
};
/** Barra do "T" do Deck: de s 6120,1 a 6179,0 no mapa, 8 m de fundo estimados pela foto aérea. */
export const DECK_BAR = { x0: 6120.1 - S0, x1: 6179 - S0 };
{
    const [, deck, perdigao] = PLATFORMS;
    const wall = (x) => warpZ(x, ZONES.wall) - 2;
    const { x0, x1 } = deck;
    // Turismo Santos mede 35 m a partir da mureta. Somar no corte canônico
    // encurtava o píer no trecho onde a faixa de areia desaparece.
    const mid = (x0 + x1) / 2;
    DECK_BAR.z1 = warpZ(mid, ZONES.wall) + 35;
    DECK_BAR.z0 = DECK_BAR.z1 - 8;
    deck.z1 = unwarpZ(mid, DECK_BAR.z1);
    const { x0: b0, x1: b1, z0, z1 } = DECK_BAR;
    deck.area = [[x0, wall(x0)], [x1, wall(x1)], [x1, z0], [b1, z0], [b1, z1], [b0, z1], [b0, z0], [x0, z0]];
    // os dois pontos do mapa sobre o passeio (z < 8 m) descem para dentro da mureta
    perdigao.area = pierOutline('Ponte Edgard Perdigão').slice(0, -1).map(([x, z]) => [x, z < 8 ? wall(x) : z]);
}
function insideArea(area, x, z) {
    let hit = false;
    for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
        const [ax, az] = area[i];
        const [bx, bz] = area[j];
        if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
    }
    return hit;
}
/** O quadrado de meio-lado r em (x, z) canônico cabe todo no píer? */
export function fitsPlatform(p, x, z, r) {
    const rz = warpZ(x, z);
    return insideArea(p.area, x - r, rz - r) && insideArea(p.area, x + r, rz - r) && insideArea(p.area, x - r, rz + r) && insideArea(p.area, x + r, rz + r);
}
/** Ilha das Palmas: além de ISLE_Z só ela tem chão. Contorno e altura vêm de palmas.js, em metros reais. */
const ISLE_Z = 1000;
export const ISLAND = { id: 'palmas', area: null, ground: null };
export const onIsland = (z) => z > ISLE_Z;
export function platformAt(x, z) {
    if (z <= ZONES.wall) return null;
    if (z > ISLE_Z) return ISLAND.area && insideArea(ISLAND.area, x, warpZ(x, z)) ? ISLAND : null;
    for (const p of PLATFORMS) {
        if (p.area ? Math.abs(x - p.x0) < 60 && insideArea(p.area, x, warpZ(x, z)) : x > p.x0 && x < p.x1 && z < p.z1) return p;
    }
    return null;
}
/** Pescadores no guarda-corpo do Deck: [x, z] reais, `out` = para onde a vara aponta. */
export const ANGLERS = [[6, 1], [13, 1], [16.5, 1], [27, 1], [38, 1], [41, 1], [52, 1], [8, -1], [50, -1]].map(([d, out], id) => ({
    x: DECK_BAR.x0 + d, z: out > 0 ? DECK_BAR.z1 - 0.62 : DECK_BAR.z0 + 0.62, out, id
}));

/** Posição de um ponto do mapa (s, n) no mundo. */
export const mapX = (s) => s - S0;
export const mapZ = (n) => n - N0;
const mark = (key) => ({ x: mapX(REAL.landmarks[key][0]), z: mapZ(REAL.landmarks[key][1]) });
/** Marcos tirados do mapa, em coordenadas reais do mundo. */
export const PLACES = {
    bandeiras: mark('praca_bandeiras'),
    fonte9: mark('fonte_9_julho'),
    basilica: mark('basilica_embare'),
    fonteSapo: mark('fonte_sapo'),
    aquario: mark('aquario'),
    deck: mark('deck_pescador'),
    pinacoteca: { x: mapX(3600.3), z: mapZ(-38.7) },
    surfista: mark('monumento_surfista'),
    concha: mark('concha_acustica'),
    museuPesca: mark('museu_pesca'),
    perdigao: mark('ponte_edgard_perdigao'),
    balsa: mark('terminal_balsa'),
    urubuquecaba: mark('ilha_urubuquecaba'),
    anaCosta: { x: mapX(2425), z: 0 }
};

/**
 * Esculturas da orla no ponto do mapa (OpenStreetMap): [id, s, n, raio livre no jardim (m)].
 * Iemanjá recua 5,5 m: no ponto do mapa ficaria em cima da pista do modelo.
 * João Otávio e Tobias de Aguiar caem, no mapa, além da mureta do modelo; ficam na borda do
 * jardim, que é o que as fotos mostram.
 */
export const MONUMENTS = [
    ['japoneses', 659.8, 130.5, 4.5], ['saturnino', 948.9, 28, 4], ['descobrimento', 1396.1, 41.4, 9],
    ['pioneiro', 1489.8, 46.3, 4], ['martinsFontes', 1690.5, 21, 2], ['onca', 2087.9, 30.6, 3],
    ['leao', 2193.5, 26.6, 3], ['poetaDoMar', 3072.6, 28.3, 2.5], ['relogioDoSol', 3115.1, 27.7, 3],
    ['rotary', 3283.9, 33.7, 2.5], ['macon', 3623.6, 24, 2], ['molay', 3657.6, 26, 2.5],
    ['santoAntonio', 3844.8, 27, 7], ['pauloGoncalves', 4018.2, 35.9, 2], ['tamandare', 4161.8, 42.7, 3],
    ['imigrantes', 4579.7, 30.3, 3.5], ['santosDumont', 4887.9, 48.4, 8], ['joaoOctavio', 5057.1, 98.4, 3],
    ['tobias', 5166.4, 73.2, 3], ['iemanja', 5537.2, 20.5, 2.5], ['caxias', 5739.4, 16.2, 2],
    ['santini', 5452.6, -1.1, 1.5], ['montenegro', 5462.7, 5, 1.5], ['cruzeiro', 5565.5, -4, 1.8],
    ['lanza', 5967, 36.7, 1.5], ['canhao', 6119.2, -42.5, 2.2]
].map(([id, s, n, r]) => {
    const x = mapX(s);
    return { id, x, z: Math.min(mapZ(n), warpZ(x, ZONES.promenade[0] - 4)), r };
});

/** Faróis de alinhamento do porto na praia: [s, n, altura (m), cor das faixas]. Carta náutica / mapa. */
export const LIGHTHOUSES = [
    { x: mapX(3557.4), z: mapZ(28.4), h: 17, band: 0xb8322a },
    { x: mapX(5380), z: mapZ(90.5), h: 12, band: 0x1d1e20 }
];

/** Áreas do jardim sem árvores/canteiros (praças, fontes, edifícios), em coordenadas canônicas. */
export const GARDEN_KEEPOUT = [
    { x: PLACES.bandeiras.x, z: 24, r: 14.5 },
    { x: PLACES.basilica.x, z: 13, r: 7 },
    { x: PLACES.fonteSapo.x, z: 26, r: 10.5 },
    // bonde da praça: pegada de 3,2 × 9,4 m do mapa, 13 m a oeste da fonte, com 3 m de folga
    { x0: PLACES.bandeiras.x - 17.5, x1: PLACES.bandeiras.x - 8.5, z0: unwarpZ(PLACES.bandeiras.x - 13, 6.4), z1: unwarpZ(PLACES.bandeiras.x - 13, 18.8) },
    // praça do Monumento ao Surfista: retângulo real de 19 m levado ao corte canônico
    { x0: PLACES.surfista.x - 9.5, x1: PLACES.surfista.x + 9.5, z0: unwarpZ(PLACES.surfista.x, PLACES.surfista.z - 9.5), z1: unwarpZ(PLACES.surfista.x, PLACES.surfista.z + 9.5) },
    // Concha Acústica: arquibancada, palco e concha do mapa (40 × 37 m ao lado do Canal 3)
    { x0: PLACES.concha.x - 31, x1: PLACES.concha.x + 9, z0: unwarpZ(PLACES.concha.x - 12, PLACES.concha.z - 25), z1: unwarpZ(PLACES.concha.x - 12, PLACES.concha.z + 12) },
    // Fonte do Sapo: espelho d'água de 28,1 × 17,1 m do mapa, com 1,5 m de folga
    { x0: PLACES.fonteSapo.x - 18.7, x1: PLACES.fonteSapo.x + 12.5, z0: unwarpZ(PLACES.fonteSapo.x, PLACES.fonteSapo.z - 11), z1: unwarpZ(PLACES.fonteSapo.x, PLACES.fonteSapo.z + 9.2) },
    // Aquário Municipal: pegada de 45,4 × 65,5 m, no canteiro entre as pistas (fora do jardim)
    { x0: PLACES.aquario.x - 24, x1: PLACES.aquario.x + 24, z0: unwarpZ(PLACES.aquario.x, PLACES.aquario.z - 33), z1: unwarpZ(PLACES.aquario.x, PLACES.aquario.z + 33) },
    // chuveiros e parquinhos que o mapa põe dentro do jardim (pontos.js)
    ...SHOWERS.map(([s, n]) => ({ x: mapX(s), z: unwarpZ(mapX(s), mapZ(n)), r: 2.6 })),
    ...PLAYGROUNDS.map(([s, n]) => [mapX(s), mapZ(n)]).filter(([x, z]) => unwarpZ(x, z) < 40)
        .map(([x, z]) => ({ x0: x - 8, x1: x + 8, z0: unwarpZ(x, z - 4), z1: unwarpZ(x, z + 4) })),
    // esculturas e bustos do jardim (monuments.js)
    ...MONUMENTS.map(({ x, z, r }) => ({ x, z: unwarpZ(x, z), r }))
];

/** Cota da transversal: sai da pista da avenida e vence 12,8 cm nos
 * últimos 1,45 m do passeio até a altura do asfalto das quadras (far.js). */
export function streetY(z) {
    const k = Math.max(0, Math.min(1, (z - ZONES.cityWalk[0]) / RAMP));
    return LAND_Y - 0.012 - k * 0.128;
}

/**
 * Altura do chão caminhável em (x, z) canônico. Plataforma com volumes que se sobem a pé (a
 * pista de skate) traz `relief(x, z)`: metros acima de LAND_Y, em coordenadas reais.
 */
export function groundY(x, z) {
    if (z > ISLE_Z && ISLAND.ground) return ISLAND.ground(x, warpZ(x, z));
    if (z > FOOTBRIDGE_Z[0] && z < FOOTBRIDGE_Z[1]) {
        for (const c of CANALS) {
            const u = (x - c.x) / (c.width / 2 + 1.2);
            if (Math.abs(u) <= 1) return LAND_Y + 0.03 + (1 - u * u) * 0.42;
        }
    }
    const bridge = beachBridgeAt(x, z);
    if (bridge) return bridgeY(bridge, x);
    if ((z > ZONES.roadN[0] && z < ZONES.roadN[1]) || (z > ZONES.roadS[0] && z < ZONES.roadS[1])) return LAND_Y - 0.14;
    if (z > ZONES.bike[0] && z < ZONES.bike[1]) return LAND_Y - 0.02;
    if (z > ZONES.median[0] && z < ZONES.median[1]) return crossoverAt(x) !== null ? LAND_Y - 0.14 : crossingAt(x) !== null ? LAND_Y - 0.12 : LAND_Y + 0.04;
    if (z > ZONES.garden[0] && z < ZONES.garden[1]) return LAND_Y + 0.02;
    if (z <= ZONES.cityWalk[0]) return streetY(z);
    if (z <= ZONES.roadN[0]) {
        for (const m of MOUTHS) if (!m.canal && Math.abs(x - m.x) < m.half) return streetY(z);
    }
    if (z > ZONES.roadN[0] - RAMP && z <= ZONES.roadN[0]) return LAND_Y - 0.12 * kerbDrop(x) * (1 - (ZONES.roadN[0] - z) / RAMP);
    if (z >= ZONES.roadS[1] && z < ZONES.roadS[1] + RAMP) return LAND_Y - 0.12 * kerbDrop(x) * (1 - (z - ZONES.roadS[1]) / RAMP);
    const deck = platformAt(x, z);
    if (deck?.relief) return LAND_Y + deck.relief(x, warpZ(x, z));
    if (deck || z <= ZONES.wall) return LAND_Y;
    if (z <= ZONES.sandTop) return LAND_Y - (LAND_Y - sandY(x, ZONES.sandTop)) * ((z - ZONES.wall) / (ZONES.sandTop - ZONES.wall));
    return sandY(x, z);
}

/** Chão, linha d'água e profundidade em coordenadas reais (visitante, câmera, som). */
export const worldGroundY = (x, z) => groundY(x, unwarpZ(x, z));
export const worldShore = (x) => warpZ(x, shoreline(x));
export const worldSeaDepth = (x, z) => seaDepth(unwarpZ(x, z), x);

/**
 * Canais da orla (referência popular 1–7, oeste→leste), na posição do mapa. Larguras da água
 * entre as muretas, em metros, MEDIDAS em imagem de satélite (27 cm por pixel, ±0,5 m):
 * `width` no jardim e na areia, `inner` da avenida para dentro da cidade. `free` é o recuo
 * [oeste, leste] do eixo até o primeiro prédio, tirado dos contornos e das pistas do
 * OpenStreetMap. `gap` é o vão medido entre as duas pistas da avenida do canal.
 */
const canal = (id, avenue, width, inner, free) => {
    const c = REAL.canals[id - 1];
    return { id, name: `Canal ${id}`, avenue, x: c.s - S0, width, inner, free, gap: c.gap, line: c.line, covered: c.covered };
};
export const CANALS = [
    canal(1, 'Avenida Senador Pinheiro Machado', 9, 9, [22, 20]),
    canal(2, 'Avenida Bernardino de Campos', 6.3, 6.5, [20, 15]),
    canal(3, 'Avenida Washington Luís', 6.4, 8, [13.5, 16]),
    canal(4, 'Avenida Siqueira Campos', 6.5, 4.3, [13, 8.5]),
    canal(5, 'Avenida Almirante Cochrane', 6.6, 5, [20, 10]),
    canal(6, 'Avenida Coronel Joaquim Montenegro', 6, 8.5, [17, 18]),
    canal(7, 'Avenida General San Martin', 5.4, 5.4, [13, 16])
];
/**
 * O mapa mede tudo ao longo da orla desdobrada (s) e para dentro (n). Onde a praia faz curva, as
 * distâncias de leste a oeste encolhem para o interior: no Canal 6, a 170 m da avenida, sobram 57 %.
 * Devolve às margens a distância medida no OpenStreetMap (pistas a 10–12 m do eixo, prédios a 17–23 m)
 * e absorve a diferença no miolo das quadras.
 *
 *   m = 1 − min(0,43; 0,0032 · recuo da calçada)
 *   Δs = (1/m − 1) · |d|, |d| ≤ 16 m do eixo; daí cai em linha reta até zero em 106 m
 */
(() => {
    const { line } = CANALS[5];
    const open = (s, n) => {
        const depth = ZONES.buildFront + N0 - n;
        if (depth <= 0) return s;
        let i = 0;
        while (i + 5 < line.length && n > line[i + 3]) i += 2;
        const axis = line[i] + (line[i + 2] - line[i]) * Math.max(0, n - line[i + 1]) / (line[i + 3] - line[i + 1]);
        const d = Math.abs(s - axis);
        const k = 1 / (1 - Math.min(0.43, 0.0032 * depth)) - 1;
        return s + Math.sign(s - axis) * k * Math.min(d, Math.max(0, 16 * (106 - d) / 90));
    };
    for (const roads of Object.values(REAL.roads)) for (const road of roads) {
        const points = Array.isArray(road[2]) ? road[2] : road;
        for (let i = 0; i < points.length; i += 2) points[i] = open(points[i], points[i + 1]);
    }
    const B = REAL.buildings;
    for (let i = 0; i < B.length; i += 7) B[i] = open(B[i] / 10, B[i + 1] / 10) * 10;
})();
/** Canais que tocam o setor em construção (com folga em metros). */
export const canalsHere = (margin = 0) => CANALS.filter((c) => c.x > X_WEST - margin && c.x < X_EAST + margin);
/** Bocas das ruas na calçada dos prédios: { x, half } com a meia largura do leito. */
export const MOUTHS = [
    ...REAL.streets.filter((r) => r[3] !== 'sea' && r[7] < -14).map((r) => ({ x: r[0] - S0, half: r[5] / 2 + 0.4, name: r[1] })),
    ...CANALS.map((c) => ({ x: c.x, half: c.gap / 2 + 4.6, name: c.avenue, canal: true }))
].sort((a, b) => a.x - b.x);

/** Passo dos postes da avenida (lights.js): faixas e retornos desviam deles. */
export const LAMP_ROW = { x0: 10, step: 30 };
const lampGap = (x) => {
    const d = ((((x - LAMP_ROW.x0) % LAMP_ROW.step) + LAMP_ROW.step) % LAMP_ROW.step);
    return d < LAMP_ROW.step / 2 ? d : d - LAMP_ROW.step;
};

const POSTS = REAL.infra.traffic_signals.filter((p) => Math.abs(p[1]) < 24).map((p) => p[0] - S0);
/** A travessia em x tem semáforo no mapa. */
export const hasSignal = (x) => POSTS.some((p) => Math.abs(p - x) < 16);
/** Área de espera das motos entre as duas retenções do semáforo: 3,5 m mais a segunda linha. */
export const MOTO_BOX = 3.9;

/**
 * Faixas de pedestres da avenida (x), do mapa: as travessias a menos de 16 m do eixo. Onde um
 * poste do canteiro cairia dentro da faixa ela anda até 2,8 m para o lado.
 */
export const CROSSINGS = (() => {
    const xs = REAL.infra.crossing.filter((p) => Math.abs(p[1]) < 16).map((p) => p[0] - S0).sort((a, b) => a - b);
    const out = [];
    for (const x of xs) if (!out.length || x - out[out.length - 1] > 9) out.push(Math.round(x * 2) / 2);
    return out.map((x) => {
        const g = lampGap(x);
        return Math.abs(g) < 2.8 ? x - g + (g < 0 ? -2.8 : 2.8) : x;
    });
})();
/** Meia largura do rebaixo da guia e do refúgio no canteiro central (a faixa tem 4 m). */
export const CROSS_HALF = 2.2;
/** Profundidade da rampa do rebaixo (m): 12 cm em 1,45 m, os 8,33 % da NBR 9050. */
export const RAMP = 1.45;
/** Meia abertura do retorno entre as pistas e avanço das pontas arredondadas do canteiro. */
export const TURN = { half: 4.4, nose: 2.6 };
/** Canteiro central no seu formato de canteiro (nas praças entre as pistas ele passa de 20 m). */
const plainMedian = (x) => bandScale(x, ZONES.median[0] + 1) < 2.6;
/** Retornos do mapa entre as duas pistas, afastados das faixas e dos postes (até 14 m). */
export const CROSSOVERS = REAL.crossovers.map((s) => s - S0).filter((x) => x > WORLD_WEST + 8 && x < WORLD_EAST - 8 && plainMedian(x)).map((x) => {
    const reach = TURN.half + TURN.nose;
    for (let d = 0; d <= 14; d += 0.5) for (const at of [x + d, x - d]) {
        if (Math.abs(lampGap(at)) > reach && !CROSSINGS.some((c) => Math.abs(c - at) < reach + CROSS_HALF + 0.3)) return at;
    }
    return null;
}).filter((x) => x !== null);
/** Faixa ou retorno a menos de `m` metros de x, ou null. A lista é curta e só é lida nas guias. */
export function crossingAt(x, m = CROSS_HALF) {
    for (const c of CROSSINGS) if (Math.abs(c - x) < m) return c;
    return null;
}
export function crossoverAt(x, m = TURN.half) {
    for (const c of CROSSOVERS) if (Math.abs(c - x) < m) return c;
    return null;
}
/** Quanto a guia rebaixada desce em x, de 0 (guia inteira) a 1 (rente à pista). */
export function kerbDrop(x) {
    const c = crossingAt(x);
    return c === null ? 0 : Math.min(1, (CROSS_HALF - Math.abs(x - c)) / 0.6);
}

/**
 * Passarela de pedestres sobre cada canal, dentro do jardim (faixa de Z). Fica na margem
 * rígida do jardim (ver GARDEN_EDGE): tem 4 m de largura qualquer que seja a do gramado.
 */
export const FOOTBRIDGE_Z = [10.5, 14.5];

/**
 * Passarelas em arco que atravessam os canais na areia, perto do mar. Comprimento e posição do
 * mapa (s inicial e final, n); largura de 2,6 m e altura do arco são ESTIMATIVA pelas fotos.
 *   piso(x) = areia + 0,08 + (1 − u²) · 1,45, com u = (x − eixo) / meio comprimento
 */
export const BEACH_BRIDGES = [[1110, 1136, 149], [1786, 1805, 145], [2858, 2877, 146], [3694, 3731, 134], [4448, 4474, 126], [5397, 5417, 123]]
    .map(([a, b, n], i) => {
        const { x } = CANALS[i];
        const zr = mapZ(n);
        const z = unwarpZ(x, zr);
        return { x, z, zr, half: (b - a) / 2, wide: 1.3, wideC: 1.3 / Math.max(0.3, bandScale(x, z)) };
    });
export function beachBridgeAt(x, z) {
    if (z < ZONES.sandTop) return null;
    return BEACH_BRIDGES.find((b) => Math.abs(x - b.x) < b.half && Math.abs(z - b.z) < b.wideC) || null;
}
export function bridgeY(b, x) {
    const u = (x - b.x) / b.half;
    return sandY(b.x, b.z) + 0.08 + (1 - u * u) * 1.45;
}

/** Lugar mostrado no HUD para quem está na Ilha das Palmas, que é território do Guarujá. */
export const ISLAND_PLACE = { id: 'palmas', name: 'Guarujá', vibe: 'entrada da baía' };

/** Praias / bairros entre os canais (e extremos). */
export const BEACHES = [
    { id: 'jose-menino', name: 'José Menino', x0: -S0, x1: CANALS[0].x, vibe: 'surf · pôr do sol' },
    { id: 'pompeia', name: 'Pompéia', x0: CANALS[0].x, x1: CANALS[1].x, vibe: 'família · quiosques' },
    { id: 'gonzaga', name: 'Gonzaga', x0: CANALS[1].x, x1: CANALS[2].x, vibe: 'coração da orla' },
    { id: 'boqueirao', name: 'Boqueirão', x0: CANALS[2].x, x1: CANALS[3].x, vibe: 'calçadão · movimento' },
    { id: 'embare', name: 'Embaré', x0: CANALS[3].x, x1: CANALS[4].x, vibe: 'basílica · jardins amplos' },
    { id: 'aparecida', name: 'Aparecida', x0: CANALS[4].x, x1: CANALS[5].x, vibe: 'Fonte do Sapo' },
    { id: 'ponta', name: 'Ponta da Praia', x0: CANALS[5].x, x1: ORLA_LENGTH - S0, vibe: 'aquário · canal do porto' }
];

/**
 * Hotspots navegáveis = roteiro da orla, em coordenadas reais. (x, z) = onde o visitante
 * chega; `y` = altura do rótulo; `face` = yaw ao chegar (0 = mar, π = cidade). Descobre-se
 * a ≤ DISCOVER_RADIUS m.
 */
export const DISCOVER_RADIUS = 14;
const arrive = (x, zc) => ({ x, z: warpZ(x, zc) });
export const LANDMARKS = [
    {
        id: 'emissario', short: 'Emissário', face: 0,
        name: 'Emissário / Parque Santini',
        blurb: 'Plataforma do emissário submarino: pista de skate e a escultura vermelha de Tomie Ohtake.',
        ...arrive((EMISSARIO.s0 + EMISSARIO.s1) / 2 - S0, ZONES.wall + 14), y: 9, kind: 'park'
    },
    {
        id: 'urubuquecaba', short: 'Urubuqueçaba', face: -0.29,
        name: 'Ilha Urubuqueçaba',
        blurb: 'Ilhota rochosa coberta de mata no extremo oeste — marco do José Menino.',
        ...arrive(PLACES.urubuquecaba.x + 40, ZONES.waterline + 4), y: 16, lx: PLACES.urubuquecaba.x, lz: PLACES.urubuquecaba.z, kind: 'rock'
    },
    {
        id: 'bandeiras', short: 'Bandeiras', face: 0,
        name: 'Praça das Bandeiras',
        blurb: 'Bonde 46 e Fonte 9 de Julho, no fim da Avenida Ana Costa.',
        ...arrive(PLACES.bandeiras.x, 7), pitch: -0.04, y: 13, kind: 'district'
    },
    {
        id: 'pinacoteca', short: 'Pinacoteca', face: Math.PI,
        name: 'Pinacoteca Benedicto Calixto',
        blurb: 'Casarão branco de 1900 que sobreviveu entre as torres do Boqueirão.',
        ...arrive(PLACES.pinacoteca.x, 1), pitch: -0.12, y: 15, kind: 'building'
    },
    {
        id: 'basilica', short: 'Basílica', face: Math.PI,
        name: 'Basílica do Embaré',
        blurb: 'Santo Antônio do Embaré — neogótico de frente para o mar.',
        ...arrive(PLACES.basilica.x, 15), pitch: -0.32, y: 40, kind: 'building'
    },
    {
        id: 'fonte-sapo', short: 'Fonte do Sapo', face: 0,
        name: 'Fonte do Sapo',
        blurb: 'Ponto clássico da Aparecida — encontro de famílias e patins.',
        ...arrive(PLACES.fonteSapo.x, 11), y: 6, kind: 'fountain'
    },
    {
        id: 'aquario', short: 'Aquário', face: Math.PI,
        name: 'Aquário Municipal',
        blurb: 'O aquário mais antigo do Brasil (1945), na Ponta da Praia.',
        ...arrive(PLACES.aquario.x, 1), pitch: -0.25, y: 12, kind: 'building'
    },
    {
        id: 'deck', short: 'Deck', face: 0,
        name: 'Deck do Pescador',
        blurb: 'Vista para o canal do porto, os navios e a Fortaleza da Barra.',
        x: (PLATFORMS[1].x0 + PLATFORMS[1].x1) / 2, z: DECK_BAR.z1 - 29, y: 6, kind: 'deck'
    }
];

/** Modos de visão da experiência. */
export const VIEW_MODES = {
    tourist: {
        id: 'tourist',
        label: 'Turista',
        hint: 'Siga a seta do roteiro e toque nas placas para conhecer a história de cada lugar.',
        showLabels: true
    },
    resident: {
        id: 'resident',
        label: 'Morador',
        hint: 'Só a orla: sem placas, sem seta e sem roteiro.',
        showLabels: false
    },
    map: {
        id: 'map',
        label: 'Mapa',
        hint: 'Vista aérea da orla inteira',
        showLabels: true
    },
    cinematic: {
        id: 'cinematic',
        label: 'Drone',
        hint: 'Voo cinematográfico ao longo da orla',
        showLabels: false
    }
};

/**
 * Orçamentos por tier. Contagens são instâncias; o custo real está em draw calls
 * (quase tudo instanciado/fundido) e em pixels (MSAA + pós). `far` é igual em todos: o relevo
 * é uma malha só, então cortar antes não poupa nada e fazia os morros sumirem ao andar.
 */
export const QUALITY = {
    low: {
        id: 'low', pixelRatio: 1, shadows: true, shadowMap: 1024, shadowRadius: 45, shadowEvery: 3,
        sectors: 1, buildingsBack: 40, palms: 90, trees: 40, shrubs: 220, people: 26, cyclists: 11,
        cars: 14, parked: 16, beachSets: 116, birds: 8, ships: 6, far: 16000
    },
    medium: {
        id: 'medium', pixelRatio: 1.5, shadows: true, shadowMap: 2048, shadowRadius: 60, shadowEvery: 2,
        sectors: 2, buildingsBack: 70, palms: 170, trees: 80, shrubs: 520, people: 88, cyclists: 22,
        cars: 26, parked: 34, beachSets: 230, birds: 14, ships: 10, far: 16000
    },
    high: {
        id: 'high', pixelRatio: 2, shadows: true, shadowMap: 3072, shadowRadius: 64, shadowEvery: 2,
        sectors: 2, buildingsBack: 100, palms: 260, trees: 120, shrubs: 900, people: 160, cyclists: 34,
        cars: 40, parked: 52, beachSets: 320, birds: 20, ships: 14, far: 16000
    }
};

/**
 * Horas do dia (hora solar local). O céu é físico: basta a hora para sol, cor e neblina.
 * `exposure` compensa a adaptação do olho; `fog`/`haze` dão a bruma de cada período.
 */
export const DAY_STOPS = [
    { id: 'dawn', label: 'Amanhecer', hour: 6.2, exposure: 1.22, fog: 0.00058, haze: 0.00022, clouds: 0.44 },
    { id: 'day', label: 'Tarde', hour: 15.6, exposure: 0.98, fog: 0.00026, haze: 0.00016, clouds: 0.38 },
    { id: 'golden', label: 'Pôr do sol', hour: 17.92, exposure: 1.14, fog: 0.00034, haze: 0.00017, clouds: 0.40 },
    { id: 'night', label: 'Noite', hour: 21.5, exposure: 1.08, fog: 0.00048, haze: 0.00028, clouds: 0.32 }
];

/** Declinação solar usada (graus): −9 ≈ meados de outubro em Santos. */
export const SUN_DECLINATION = -9;

/**
 * Locomoção a pé (unidades SI). As três velocidades são as naturais das capturas de movimento
 * (motion.js), então a passada e o deslocamento batem e o pé não patina:
 *   andar 1,45 m/s (5,2 km/h) · trote 3,2 m/s (11,5 km/h), o padrão · disparada 6,1 m/s (22 km/h)
 * O corpo tem massa: a velocidade caminha até a pedida com aceleração limitada,
 *   v ← v + clamp(v* − v, a · dt)
 *   arrancar 6,5 m/s² até o trote (0,5 s) · do trote à disparada 3,2 m/s² (0,9 s)
 *   parar 8 m/s² (0,65 m vindo do trote, 2,3 m da disparada) · mudar de rumo 11 m/s²
 * Areia fofa rouba 15% da velocidade. No ar só vale `air` da aceleração. Pulo: v₀ = 5,2 m/s com
 * g = 16 m/s² → 0,85 m de altura, 0,65 s no ar.
 *   cadência: a fase do ciclo de marcha avança 2π a cada `cycle` m (2 passos).
 */
export const WALK = {
    strollSpeed: 1.45,  // m/s, C no teclado ou stick a meio curso
    speed: 3.2,         // m/s, trote, o andar padrão
    runSpeed: 6.1,      // m/s, disparada com Shift ou botão Correr
    accel: 6.5,         // m/s², até o trote
    surge: 3.2,         // m/s², do trote à disparada
    brake: 8,           // m/s², soltar o comando
    swerve: 11,         // m/s², trocar de rumo
    sand: 0.85,         // fração da velocidade na areia fofa
    friction: 9,        // 1/s, só quando a câmera sai do personagem
    stopSpeed: 2.2,
    air: 0.3,           // fração da aceleração enquanto está no ar
    jump: 5.2,          // m/s
    gravity: 16,        // m/s²
    turnSpeed: 2.9,     // rad/s — giro no teclado (≈ 165°/s)
    radius: 0.38,       // m — raio do corpo para colisão
    spawnZ: 0,
    cycleWalk: 1.4,     // m por ciclo andando (2 passos de 0,7 m)
    cycleRun: 2.3,      // m por ciclo no trote
    cycleSprint: 3.9    // m por ciclo na disparada
};

/**
 * Bicicleta compartilhada (modelo longitudinal + bicicleta cinemática):
 *   m·dv/dt = F_pedal − F_rolamento − F_arrasto − F_freio
 *   F_pedal = P / max(v, v₀)     (potência constante; v₀ evita força infinita parado)
 *   F_rolamento = c_rr·m·g        (asfalto 0,008; areia molhada de Santos 0,2)
 *   F_arrasto = ½·ρ·CdA·v²        (ρ = 1,2 kg/m³, CdA = 0,6 m² ciclista sentado)
 * Equilíbrio: 160 W → ~6,7 m/s (24 km/h), passeio na ciclovia; 380 W (de pé) → ~9,5 m/s (34 km/h).
 * Arrancada: abaixo do cruzeiro a potência sobe até `burst`× e volta a 1× ao chegar nele,
 *   P_ef = P · (1 + (burst − 1) · (1 − v/v_cruzeiro)); a força fica limitada a m · maxAccel.
 * Direção: ω = v·tan(δ)/L. O giro máximo do guidão sai da aderência, não de uma tabela:
 *   δ_max = min(steerMax, atan(L · grip / v²)), e a inclinação é a do equilíbrio, φ = atan(v·ω/g)
 *   (35° no limite). Abaixo de 1,2 m/s dá para "girar a bike na mão".
 * Rumo: A/D (ou o stick) viram o guidão. Sem eles, pedalando, a bike vai para onde se olha:
 *   δ = clamp(2,6 · (olhar − rumo)); de roda livre o olhar fica solto para ver a paisagem.
 */
export const BIKE = {
    mass: 90,           // kg (ciclista + bicicleta)
    power: 160,         // W pedalando
    sprintPower: 380,   // W com Shift / botão correr
    v0: 2.0,            // m/s
    burst: 5,           // × potência ao arrancar (de pé nos pedais)
    cruise: 6.7,        // m/s — equilíbrio pedalando
    sprintCruise: 9.5, // m/s — equilíbrio no sprint
    maxAccel: 2.4,      // m/s² — teto da arrancada
    crr: 0.008,
    crrSand: 0.4,       // areia fofa: ~2,5 m/s, pneu afundando
    crrWet: 0.13,       // areia batida perto da água: quase como no piso
    crrGrass: 0.075,
    coastBrake: 0.5,    // m/s² — freio leve quando solta o pedal (sem embalar indefinidamente)
    cda: 0.6,
    rho: 1.2,
    brake: 7.0,         // m/s² — freio (≈ 0,7 g)
    reverse: 1.2,       // m/s — empurrar a bike para trás
    wheelbase: 1.06,    // m
    steerMax: 0.62,     // rad em baixa velocidade
    grip: 6.8,          // m/s² — aceleração lateral máxima
    radius: 0.5,        // m — colisão
    color: 0xf0f1f0,    // quadro branco do Bike Santos
    accent: 0xf5701a    // saia da roda e cesto laranja
};

export const INTRO = {
    duration: 6.8
};
