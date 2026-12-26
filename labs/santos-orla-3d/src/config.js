/**
 * Santos Orla 3D — dados geográficos e regras do digital twin.
 *
 * Escala: 1 unidade = 1 metro para tudo que se vê de perto (pessoas, prédios, jardins,
 * faixa de areia). O COMPRIMENTO da orla é comprimido 10×: os ~7 km reais (José Menino →
 * Ponta da Praia) viram 700 m no eixo X (±350), mantendo a ordem e a proporção dos canais.
 *
 * Eixos: +X = leste (Ponta da Praia) · +Z = sul (mar) · −Z = norte (cidade) · +Y = cima.
 * O sol nasce no leste, cruza pelo NORTE (hemisfério sul) e se põe no oeste — por isso
 * os prédios sombreiam a areia no fim da tarde, como na Santos real.
 *
 * Jardins: 5.335 m × ~45–50 m ≈ 218.800 m² (Guinness). Ciclovia ~7,9 km.
 * Camada visual: malha procedural (sem Photorealistic 3D Tiles — exigiriam chave no cliente).
 */

export const STORAGE_KEY = 'santos-orla-3d-v2';

/** Comprimento da orla no mundo (m, comprimido 10×). */
export const ORLA_LENGTH = 700;
export const ORLA_HALF = ORLA_LENGTH * 0.5;

/** Cota do calçadão/jardim acima do nível médio do mar (m). */
export const LAND_Y = 2.6;

/** Extensão construída da orla (m). */
export const X_WEST = -440;
export const X_EAST = 352;

/**
 * Faixas no eixo Z (cidade → mar). Cada par é [início, fim] em metros.
 */
export const ZONES = {
    inland: -150,
    buildFront: -30,       // alinhamento das fachadas
    cityWalk: [-30, -25],  // calçada dos prédios
    roadN: [-25, -15.5],   // pista sentido oeste (3 faixas)
    median: [-15.5, -12.5],
    roadS: [-12.5, -3],    // pista sentido leste
    walk: [-3, 3],         // calçadão de pedra portuguesa
    bike: [3.6, 6.6],      // ciclovia
    garden: [7, 40],       // jardins da orla
    promenade: [40, 45.5], // passeio da praia (quiosques, postos)
    wall: 45.8,            // mureta
    sandTop: 47,
    waterline: 116,        // linha d'água na maré média
    walkMax: 131           // até onde dá para entrar no mar andando
};

/** Declividade da areia (m/m) e cota no topo da praia. */
export const SAND_Y0 = 2.0;
export const SAND_SLOPE = SAND_Y0 / (ZONES.waterline - ZONES.sandTop);

/** Profundidade do mar (m, positivo = submerso) — mesma função usada no shader do oceano. */
export function seaDepth(z, x = 0) {
    return (z - shoreline(x)) * SAND_SLOPE + Math.max(0, z - 160) * 0.035;
}

// Curvatura aproximada da enseada e fechamento orgânico junto ao costão do José Menino
// (oeste) e ao estuário da Ponta da Praia (leste) — mesma função no GLSL.
export function shoreline(x) {
    const u = Math.min(1.22, Math.abs(x / 360));
    const bay = ZONES.waterline + 17 * u * u + 2.6 * Math.sin(x * 0.039) + 1.1 * Math.sin(x * 0.092);
    // A oeste do Emissário a areia recua suavemente até o costão rochoso de Itaquitanduva.
    const tw = Math.max(0, Math.min(1, (-x - 332) / 108));
    const westCurve = bay - 54 * tw * tw * (3 - 2 * tw);
    // A faixa estreita na Aparecida e cede lugar ao cais depois do Aquário.
    const t = Math.max(0, Math.min(1, (x - 153) / 142));
    return westCurve + (ZONES.wall + 0.35 - westCurve) * t * t * (3 - 2 * t);
}

export function canalEnd(c) {
    return c.id === 7 ? ZONES.wall + 1 : shoreline(c.x) - 7;
}

export function sandY(x, z) {
    const shore = shoreline(x);
    const width = Math.max(0, shore - ZONES.sandTop);
    const depth = (z - shore) * SAND_SLOPE;
    // A areia submersa conserva o declive do mar. No seco, a altura
    // máxima diminui à medida que a faixa termina junto ao enrocamento.
    return depth >= 0 ? -depth : Math.min(2 / Math.max(18, width), 0.11) * (shore - z);
}
// A leste de x = 352 fica o canal do porto (estuário): fundo desce rápido junto ao cais.
// A oeste de x = -332 a praia curva suavemente contornando o promontório do José Menino,
// eliminando qualquer corte reto na água ou no reflexo do pôr do sol.
export const SEA_DEPTH_GLSL = /* glsl */ `
float gfxSeaDepth(vec2 xz) {
    float u = min(1.22, abs(xz.x / 360.0));
    float shore = ${ZONES.waterline.toFixed(1)} + 17.0 * u*u + 2.6 * sin(xz.x*0.039) + 1.1 * sin(xz.x*0.092);
    shore -= 54.0 * smoothstep(-332.0, -440.0, xz.x);
    shore = mix(shore, 46.15, smoothstep(153.0, 295.0, xz.x));
    float beach = (xz.y - shore) * ${SAND_SLOPE.toFixed(6)} + max(0.0, xz.y - 160.0) * 0.035;
    float headland = (-xz.x - 436.0) * 0.22 + (xz.y - 72.0) * 0.045;
    float west = clamp(headland, -3.0, 11.0);
    float channel = clamp((xz.x - 352.6) * 0.7, -2.0, 11.0);
    return max(beach, max(west, channel));
}`;

/**
 * Plataformas sobre a areia/mar na cota do calçadão (entra-se pelo passeio da praia).
 * Dentro da faixa X de uma plataforma, z > mureta pertence só a ela (guarda-corpos nas laterais).
 */
export const PLATFORMS = [
    { id: 'emissario', x0: -336, x1: -300, z1: 172 },
    { id: 'deck', x0: 331, x1: 345, z1: 142 }
];
export function platformAt(x, z) {
    if (z <= ZONES.wall) return null;
    for (const p of PLATFORMS) if (x > p.x0 && x < p.x1 && z < p.z1) return p;
    return null;
}

/** Áreas do jardim sem árvores/canteiros (praças, fontes, edifícios). */
export const GARDEN_KEEPOUT = [
    { x: -104, z: 24, r: 14.5 },
    { x: 86, z: 13, r: 7 },
    { x: 175, z: 26, r: 10.5 },
    { x0: 246, x1: 288, z0: 11, z1: 37 },
    { x0: -123, x1: -108, z0: 12, z1: 19 }
];

/** Altura do chão caminhável em (x, z). */
export function groundY(x, z) {
    if (z > FOOTBRIDGE_Z[0] && z < FOOTBRIDGE_Z[1]) {
        for (const c of CANALS) {
            const u = (x - c.x) / (c.width / 2 + 1.2);
            if (Math.abs(u) <= 1) return LAND_Y + 0.03 + (1 - u * u) * 0.42;
        }
    }
    if ((z > ZONES.roadN[0] && z < ZONES.roadN[1]) || (z > ZONES.roadS[0] && z < ZONES.roadS[1])) return LAND_Y - 0.14;
    if (z > ZONES.bike[0] && z < ZONES.bike[1]) return LAND_Y - 0.02;
    if (z <= ZONES.wall || platformAt(x, z)) return LAND_Y;
    if (z <= ZONES.sandTop) return LAND_Y - (LAND_Y - sandY(x, ZONES.sandTop)) * ((z - ZONES.wall) / (ZONES.sandTop - ZONES.wall));
    return sandY(x, z);
}

/**
 * Canais da orla (referência popular 1–7, oeste→leste). Largura do canal em metros.
 */
export const CANALS = [
    { id: 1, name: 'Canal 1', avenue: 'Av. Sen. Pinheiro Machado', x: -250, width: 7 },
    { id: 2, name: 'Canal 2', avenue: 'Av. Bernardino de Campos', x: -155, width: 7 },
    { id: 3, name: 'Canal 3', avenue: 'Av. Washington Luís', x: -55, width: 7.5 },
    { id: 4, name: 'Canal 4', avenue: 'Av. Siqueira Campos', x: 40, width: 7 },
    { id: 5, name: 'Canal 5', avenue: 'Av. Almirante Cochrane', x: 130, width: 7 },
    { id: 6, name: 'Canal 6', avenue: 'Av. Coronel Joaquim Montenegro', x: 220, width: 7 },
    { id: 7, name: 'Canal 7', avenue: 'Av. General San Martin', x: 295, width: 7.5 }
];

/** Passarela de pedestres sobre cada canal, dentro do jardim (faixa de Z). */
export const FOOTBRIDGE_Z = [21, 25];

/** Praias / bairros entre os canais (e extremos). */
export const BEACHES = [
    { id: 'jose-menino', name: 'José Menino', x0: -ORLA_HALF, x1: -250, vibe: 'surf · pôr do sol' },
    { id: 'pompeia', name: 'Pompéia', x0: -250, x1: -155, vibe: 'família · quiosques' },
    { id: 'gonzaga', name: 'Gonzaga', x0: -155, x1: -55, vibe: 'coração da orla' },
    { id: 'boqueirao', name: 'Boqueirão', x0: -55, x1: 40, vibe: 'calçadão · movimento' },
    { id: 'embare', name: 'Embaré', x0: 40, x1: 130, vibe: 'basílica · jardins amplos' },
    { id: 'aparecida', name: 'Aparecida', x0: 130, x1: 220, vibe: 'Fonte do Sapo' },
    { id: 'ponta', name: 'Ponta da Praia', x0: 220, x1: ORLA_HALF, vibe: 'aquário · canal do porto' }
];

/**
 * Hotspots navegáveis = roteiro da orla. (x, z) = onde o visitante chega; `y` = altura do
 * rótulo; `face` = yaw ao chegar (0 = mar, π = cidade). Descobre-se a ≤ DISCOVER_RADIUS m.
 */
export const DISCOVER_RADIUS = 14;
export const LANDMARKS = [
    {
        id: 'emissario', short: 'Emissário', face: 0,
        name: 'Emissário / Parque Santini',
        blurb: 'Plataforma do emissário submarino: pista de skate e a escultura vermelha de Tomie Ohtake.',
        x: -318, z: 60, y: 9, kind: 'park'
    },
    {
        id: 'urubuquecaba', short: 'Urubuqueçaba', face: -0.29,
        name: 'Ilha Urubuqueçaba',
        blurb: 'Ilhota rochosa coberta de mata no extremo oeste — marco do José Menino.',
        x: -345, z: 124, y: 16, lx: -364, lz: 179, kind: 'rock'
    },
    {
        id: 'bandeiras', short: 'Bandeiras', face: 0,
        name: 'Praça das Bandeiras',
        blurb: 'Bonde 46 e Fonte 9 de Julho, no fim da Avenida Ana Costa.',
        x: -104, z: 14, pitch: -0.04, y: 13, kind: 'district'
    },
    {
        id: 'pinacoteca', short: 'Pinacoteca', face: Math.PI,
        name: 'Pinacoteca Benedicto Calixto',
        blurb: 'Casarão branco de 1900 que sobreviveu entre as torres do Boqueirão.',
        x: -18, z: 1, pitch: -0.12, y: 15, kind: 'building'
    },
    {
        id: 'basilica', short: 'Basílica', face: Math.PI,
        name: 'Basílica do Embaré',
        blurb: 'Santo Antônio do Embaré — neogótico de frente para o mar.',
        x: 86, z: 15, pitch: -0.32, y: 40, kind: 'building'
    },
    {
        id: 'fonte-sapo', short: 'Fonte do Sapo', face: 0,
        name: 'Fonte do Sapo',
        blurb: 'Ponto clássico da Aparecida — encontro de famílias e patins.',
        x: 175, z: 16, y: 6, kind: 'fountain'
    },
    {
        id: 'aquario', short: 'Aquário', face: Math.PI,
        name: 'Aquário Municipal',
        blurb: 'Primeiro aquário do Brasil (1945), na Ponta da Praia.',
        x: 267, z: 42, pitch: -0.25, y: 12, kind: 'building'
    },
    {
        id: 'deck', short: 'Deck', face: 0,
        name: 'Deck do Pescador',
        blurb: 'Vista para o canal do porto, os navios e a Fortaleza da Barra.',
        x: 338, z: 52, y: 6, kind: 'deck'
    }
];

/** Modos de visão da experiência. */
export const VIEW_MODES = {
    tourist: {
        id: 'tourist',
        label: 'Turista',
        hint: 'Siga a seta para descobrir os oito pontos da orla.',
        showLabels: true
    },
    resident: {
        id: 'resident',
        label: 'Morador',
        hint: 'Primeira pessoa. Alterne para a câmera no ombro com o botão de câmera.',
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
 * (quase tudo instanciado/fundido) e em pixels (MSAA + pós).
 */
export const QUALITY = {
    low: {
        id: 'low', pixelRatio: 1, shadows: true, shadowMap: 1024, shadowRadius: 45, shadowEvery: 3,
        buildingsBack: 40, palms: 90, trees: 40, shrubs: 220, people: 26, cyclists: 5,
        cars: 14, parked: 16, beachSets: 94, birds: 8, ships: 6, far: 2600
    },
    medium: {
        id: 'medium', pixelRatio: 1.5, shadows: true, shadowMap: 2048, shadowRadius: 60, shadowEvery: 2,
        buildingsBack: 70, palms: 170, trees: 80, shrubs: 520, people: 68, cyclists: 10,
        cars: 26, parked: 34, beachSets: 154, birds: 14, ships: 10, far: 4200
    },
    high: {
        id: 'high', pixelRatio: 2, shadows: true, shadowMap: 3072, shadowRadius: 64, shadowEvery: 2,
        buildingsBack: 100, palms: 260, trees: 120, shrubs: 900, people: 124, cyclists: 14,
        cars: 40, parked: 52, beachSets: 210, birds: 20, ships: 14, far: 5200
    }
};

/**
 * Horas do dia (hora solar local). O céu é físico: basta a hora para sol, cor e neblina.
 * `exposure` compensa a adaptação do olho; `fog`/`haze` dão a bruma de cada período.
 */
export const DAY_STOPS = [
    { id: 'dawn', label: 'Amanhecer', hour: 6.2, exposure: 1.22, fog: 0.00088, haze: 0.00033, clouds: 0.44 },
    { id: 'day', label: 'Tarde', hour: 15.6, exposure: 0.98, fog: 0.00044, haze: 0.00027, clouds: 0.38 },
    { id: 'golden', label: 'Pôr do sol', hour: 17.92, exposure: 1.14, fog: 0.00056, haze: 0.00028, clouds: 0.40 },
    { id: 'night', label: 'Noite', hour: 21.5, exposure: 1.34, fog: 0.00072, haze: 0.00042, clouds: 0.32 }
];

/** Declinação solar usada (graus): −9 ≈ meados de outubro em Santos. */
export const SUN_DECLINATION = -9;

/**
 * Locomoção a pé (unidades SI), no ritmo de jogo de mundo aberto: o padrão é o trote e o
 * Shift dispara. A orla tem quilômetros; a 5 km/h ninguém chegaria à Ponta da Praia.
 *   caminhada 1,5 m/s (5 km/h) · trote 3,4 m/s (12 km/h) · disparada 7,4 m/s (27 km/h)
 *   v ← v + clamp(v* − v, ±a·dt)      a = accel se |v*| > |v|, senão decel (m/s²)
 *   cadência: a fase do ciclo de marcha avança 2π a cada `cycle` m (2 passos), e o ciclo
 *   abre com a velocidade: 1,4 m andando → 2,3 m no trote (177 passos/min) → 3,9 m na
 *   disparada (228 passos/min). O pé não patina em nenhum dos três.
 */
export const WALK = {
    strollSpeed: 1.5,   // m/s — caminhada (C no teclado ou stick a meio curso)
    speed: 3.4,         // m/s — trote, o andar padrão (12 km/h)
    runSpeed: 7.4,      // m/s — disparada com Shift / botão Correr (27 km/h)
    accel: 9.0,         // m/s² — sai do lugar em ~0,4 s
    runAccel: 10.0,     // m/s² — chega à disparada em ~0,7 s
    decel: 13.0,        // m/s² — para em ~0,5 s vindo da disparada
    turnSpeed: 2.4,     // rad/s — giro no teclado (≈ 140°/s)
    radius: 0.32,       // m — raio do corpo para colisão
    spawnZ: 0,
    cycleWalk: 1.4,     // m por ciclo andando (2 passos de 0,7 m)
    cycleRun: 2.3,      // m por ciclo no trote
    cycleSprint: 3.9    // m por ciclo na disparada
};

/**
 * Bicicleta compartilhada (modelo longitudinal + bicicleta cinemática):
 *   m·dv/dt = F_pedal − F_rolamento − F_arrasto − F_freio
 *   F_pedal = P / max(v, v₀)     (potência constante; v₀ evita força infinita parado)
 *   F_rolamento = c_rr·m·g        (asfalto 0,008; areia fofa 0,1 → anda a passo de gente)
 *   F_arrasto = ½·ρ·CdA·v²        (ρ = 1,2 kg/m³, CdA = 0,6 m² ciclista sentado)
 * Equilíbrio: 200 W → ~7,5 m/s (27 km/h); 630 W (sprint) → ~11,5 m/s (41 km/h), ritmo de
 *   quem atravessa a orla inteira em dez minutos.
 * Arrancada de pé nos pedais: abaixo do cruzeiro a potência sobe até `burst`× e volta a 1×
 *   ao chegar nele, P_ef = P · (1 + (burst − 1) · (1 − v/v_cruzeiro)); a força fica
 *   limitada a m · maxAccel para a roda não "pular" na largada.
 * Direção: ω = v·tan(δ)/L, com δ_max caindo com a velocidade (curvas abertas rápido);
 *   inclinação visual φ = atan(v·ω/g). Abaixo de 1,2 m/s dá para "girar a bike na mão".
 */
export const BIKE = {
    mass: 90,           // kg (ciclista + bicicleta)
    power: 200,         // W pedalando
    sprintPower: 630,   // W com Shift / botão correr
    v0: 2.0,            // m/s (F_pedal parado = P_ef/v₀ → arrancada ~2,4 m/s²)
    burst: 2.2,         // × potência ao arrancar (de pé nos pedais)
    cruise: 7.5,        // m/s — equilíbrio pedalando
    sprintCruise: 11.5, // m/s — equilíbrio no sprint
    maxAccel: 3.0,      // m/s² — teto da arrancada
    crr: 0.008,
    crrSand: 0.1,       // areia fofa: ~2,2 m/s pedalando, ~6 m/s no sprint
    coastBrake: 0.5,    // m/s² — freio leve quando solta o pedal (sem embalar indefinidamente)
    cda: 0.6,
    rho: 1.2,
    brake: 4.5,         // m/s² — freio (≈ 0,45 g)
    reverse: 0.8,       // m/s — empurrar a bike para trás
    wheelbase: 1.06,    // m
    steerMax: 0.62,     // rad em baixa velocidade
    steerMin: 0.1,      // rad a 12 m/s (raio de 10 m: curva aberta, sem tombar)
    radius: 0.5,        // m — colisão
    color: 0xf07a22     // laranja das bikes compartilhadas
};

export const INTRO = {
    duration: 6.8
};
