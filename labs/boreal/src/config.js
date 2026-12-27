/**
 * Regras e dados do jogo.
 *
 * VOO (m, s) — modelo arcade, sem estol:
 *   v → cruzeiro 46 · turbo 128 · pairar 0, com aproximação exponencial v += (alvo − v)·(1 − e^(−k·dt))
 *   guinada = direção · 1,55 rad/s · lerp(1; 0,62; turbo)   arfagem = direção · 1,15 rad/s, limitada a ±1,25 rad
 *   rolagem visual = −guinada · 0,62 rad
 * ENERGIA (0–100): turbo −15/s · campo −22/s · pulso −5 · recupera +13/s sem uso
 * SAÚDE (0–100): plasma −18 · colisão rápida −4 · recupera +4/s depois de 4 s sem dano
 * PULSO: teleguiado; trava no alvo mais próximo do eixo dentro de um cone de 24° e 620 m.
 * CAMPO: enquanto ativo, plasma a menos de 7 m volta para quem lançou.
 * GOLPE: investida a 170 m/s até o adversário a menos de 70 m; o terceiro da série (intervalo ≤ 1,6 s) arremessa.
 * ESQUIVA: impulso lateral de 75 m/s com 0,42 s sem dano; no último instante de um ataque, abre o contra-ataque.
 */
export const FLIGHT = {
    cruise: 46, boost: 128, yaw: 1.55, pitch: 1.15, maxPitch: 1.25, radius: 1.4, ceiling: 520
};

export const ENERGY = { boost: 15, shield: 22, pulse: 5, regen: 13, strike: 6, dodge: 9 };
export const BRAWL = { range: 70, rush: 170, reach: 7, chain: 1.6, dodge: 75, ghost: 0.42 };
export const HEALTH = { plasma: 18, crash: 4, regen: 4, delay: 4 };
export const LOCK = { cone: Math.cos(24 * Math.PI / 180), range: 620 };

/** Linha d'água: s(x, z) > 0 é terra. As duas versões (JS e GLSL) precisam dar o mesmo valor. */
const SHORE = {
    none: { js: () => 1e4, glsl: '1e4' },
    bay: {
        js: (x, z) => 430 + 70 * Math.sin(x * 0.0042) + 24 * Math.sin(x * 0.011) - z,
        glsl: '430.0 + 70.0 * sin(p.x * 0.0042) + 24.0 * sin(p.x * 0.011) - p.y'
    },
    canal: {
        js: (x, z) => Math.abs(z - 640) - 90,
        glsl: 'abs(p.y - 640.0) - 90.0'
    },
    quay: { js: (x, z) => 252 - z, glsl: '252.0 - p.y' },
    river: {
        js: (x, z) => Math.abs(z - 330 - 60 * Math.sin(x * 0.0034)) - 58,
        glsl: 'abs(p.y - 330.0 - 60.0 * sin(p.x * 0.0034)) - 58.0'
    }
};

/**
 * Cada cidade é uma malha de quadras: ruas centradas em x = i·(bx + road), z = j·(bz + road).
 *   styles   peso de cada fachada [faixa, cortina de vidro, janela recortada, pedra clara com sacada]
 *   yard     z a partir do qual não há prédios (pátio do porto) · wild: sem malha urbana, chão de gelo
 *   height   [mínima, máxima, expoente] — h = min + (max − min)·r^expoente, reforçada perto do centro
 */
export const CITIES = {
    saopaulo: {
        seed: 11, bx: 88, bz: 70, road: 22, radius: 1250, shore: SHORE.none,
        styles: [4, 3, 5, 0], height: [22, 165, 2.1], core: 0.55, park: 0.07,
        colors: [0xc9c2b4, 0xb3aca0, 0xd8d2c6, 0x9d9a94, 0xbfae98, 0xa8b0b4, 0xe0dcd2],
        glass: 0x33424c, lit: 0.34, neon: 0, ground: 0x4c4b49, landmark: 'saopaulo',
        preset: 'entardecer', hour: 17.35, haze: 0.00034, fog: 0.0022, power: 1
    },
    rio: {
        seed: 23, bx: 96, bz: 66, road: 20, radius: 1250, shore: SHORE.bay,
        styles: [3, 1, 6, 0], height: [16, 78, 1.7], core: 0.3, park: 0.1,
        colors: [0xe4dfd4, 0xd6cfc0, 0xcfd6d8, 0xe8e2d2, 0xc4b8a4, 0xdad0bc],
        glass: 0x2c3a42, lit: 0.46, neon: 0, ground: 0x48484a, landmark: 'rio',
        preset: 'noite-lua', hour: 21.5, haze: 0.00018, fog: 0.0012, power: 0.0, exposure: 2.5
    },
    toquio: {
        seed: 37, bx: 74, bz: 62, road: 18, radius: 1200, shore: SHORE.canal,
        styles: [4, 5, 3, 0], height: [20, 205, 2.4], core: 0.5, park: 0.04,
        colors: [0xb8bcc2, 0xa6a9b0, 0xcfd2d6, 0x8c9098, 0xc2b8ae, 0x9aa4ae],
        glass: 0x24303c, lit: 0.52, neon: 1, ground: 0x3c3d42, landmark: 'toquio',
        preset: 'noite-lua', hour: 20, haze: 0.0002, fog: 0.0016, power: 1, exposure: 2.2
    },
    paris: {
        seed: 53, bx: 92, bz: 76, road: 36, radius: 1250, shore: SHORE.river,
        styles: [0, 0, 0, 1], height: [18, 25, 1], core: 0, park: 0.09,
        colors: [0xe2d6bd, 0xd9ccb2, 0xe8dec9, 0xd4c6aa, 0xdfd3bb],
        glass: 0x39454c, lit: 0.22, neon: 0, ground: 0x6a665e, landmark: 'paris',
        preset: 'entardecer', hour: 7.05, haze: 0.0005, fog: 0.0042, power: 1
    },
    santos: {
        seed: 71, bx: 90, bz: 68, road: 20, radius: 1150, shore: SHORE.quay, yard: 62,
        styles: [5, 2, 6, 0], height: [18, 96, 1.8], core: 0.35, park: 0.09,
        colors: [0xd8d4ca, 0xc9c6bd, 0xb8c0c4, 0xe0d8c6, 0xa9a89f, 0xc8b59c],
        glass: 0x2e3b42, lit: 0.5, neon: 0, ground: 0x46484a, landmark: 'santos',
        preset: 'tempestade', hour: 16.6, haze: 0.00075, fog: 0.0035, power: 1, night: 0.42, weather: 'chuva'
    },
    polo: {
        seed: 90, bx: 90, bz: 90, road: 20, radius: 760, shore: SHORE.none, wild: true,
        styles: [1, 0, 0, 0], height: [1, 1, 1], core: 0, park: 0, colors: [0xffffff],
        glass: 0x223040, lit: 0.6, neon: 0, ground: 0xdfe8f2, landmark: 'polo',
        preset: 'noite-lua', hour: 22.4, haze: 0.00022, fog: 0.0016, power: 1, exposure: 1.9, weather: 'neve'
    }
};

/**
 * Capítulos. `mission` é a chave em missions.js. Falas: [quem, texto].
 * Dora fala pelo rádio de uma estação polar; Aru é o Filho do Sol.
 */
export const CHAPTERS = [
    {
        id: 'saopaulo', city: 'saopaulo', mission: 'sparks', place: 'São Paulo', hour: '17:21',
        name: 'O dia que não acabou',
        blurb: 'O sol já devia ter se posto. Fagulhas presas no alto dos prédios seguram a tarde.',
        intro: [
            ['Dora', 'Boreal, aqui é a Dora, da estação polar. O sol de São Paulo está atrasado onze minutos.'],
            ['Boreal', 'O sol não atrasa. Alguma coisa ficou para trás.']
        ],
        outro: [
            ['Dora', 'Isso não era meteoro. Tinha braços. E parecia assustado.'],
            ['Boreal', 'Era uma criança, Dora. Feita de sol.']
        ],
        win: 'A tarde terminou.'
    },
    {
        id: 'rio', city: 'rio', mission: 'relight', place: 'Rio de Janeiro', hour: '21:30',
        name: 'A noite sem cidade',
        blurb: 'Ele bebeu a luz do Rio inteiro. Leve a aurora do alto do morro até cada bairro.',
        intro: [
            ['Dora', 'Perdemos a cidade toda. Cinco bairros no escuro.'],
            ['Boreal', 'Então eu levo a luz na mão.']
        ],
        outro: [
            ['Dora', 'Voltou. Dá para ver daqui, e eu estou no polo.'],
            ['Boreal', 'Ele não quer destruir nada. Está com fome.']
        ],
        win: 'O Rio acendeu.'
    },
    {
        id: 'toquio', city: 'toquio', mission: 'rain', place: 'Tóquio', hour: '20:04',
        name: 'Chuva de sol',
        blurb: 'Quando ele chora, chove plasma. Intercepte cada gota antes do chão.',
        intro: [
            ['Dora', 'Gotas de plasma sobre Tóquio. Cada uma derrete uma quadra.'],
            ['Boreal', 'São lágrimas. Vou segurar todas que eu puder.']
        ],
        outro: [
            ['Aru', '…desculpa.'],
            ['Boreal', 'Você fala. Espera! Não foge!']
        ],
        win: 'A cidade ficou de pé.'
    },
    {
        id: 'paris', city: 'paris', mission: 'chase', place: 'Paris', hour: '07:03',
        name: 'Corrida na alvorada',
        blurb: 'Siga o rastro dele pelos bulevares até que ele confie em você.',
        intro: [
            ['Dora', 'Ele está voando baixo, entre os prédios. Vai machucar alguém.'],
            ['Boreal', 'Não vou caçar. Vou acompanhar.']
        ],
        outro: [
            ['Aru', 'Meu nome é Aru. Caí numa tempestade. Não sei voltar.'],
            ['Boreal', 'Eu conheço o caminho. Passo por ele toda noite.']
        ],
        win: 'Ele parou de fugir.'
    },
    {
        id: 'santos', city: 'santos', mission: 'haul', place: 'Santos', hour: '16:40',
        name: 'O porto na tempestade',
        blurb: 'O calor de Aru virou temporal. Puxe três embarcações à deriva até o cais sem deixar a carga balançar.',
        intro: [
            ['Dora', 'O calor do Aru subiu e voltou como temporal. Três barcos soltos no canal de Santos.'],
            ['Boreal', 'Aço eu sei segurar. O difícil é parar.']
        ],
        outro: [
            ['Dora', 'Todo mundo em terra. O mestre da balsa mandou um café.'],
            ['Boreal', 'Guarda um para mim. O Aru está gelando aqui dentro.']
        ],
        win: 'O porto está inteiro.'
    },
    {
        id: 'polo', city: 'polo', mission: 'duel', place: 'Estação polar', hour: '22:10',
        name: 'O que sobrou da estrela',
        blurb: 'Uma estrela apagada sentiu o calor da estação. Enfrente Cinza no ar e não repita sempre o mesmo ataque.',
        intro: [
            ['Dora', 'Tem uma coisa no gelo. Onde ela passa, o aquecimento cai.'],
            ['Aru', 'É Cinza. Já foi sol. Agora só sente frio.']
        ],
        outro: [
            ['Aru', 'Ele dormiu.'],
            ['Boreal', 'Ninguém tinha chegado perto. Agora você, Aru. Para casa.']
        ],
        win: 'O gelo ficou quieto.'
    },
    {
        id: 'orbita', city: null, mission: 'orbit', place: 'Órbita da Terra', hour: '',
        name: 'O caminho de casa',
        blurb: 'Tão perto do Sol, Aru cresce sem controle. Devolva o plasma às manchas e abra a estrada.',
        intro: [
            ['Aru', 'Está doendo. Ficou tudo grande demais.'],
            ['Boreal', 'Solta em mim. Meu campo devolve.']
        ],
        outro: [
            ['Aru', 'Se eu brilhar mais forte, você vê?'],
            ['Boreal', 'Vejo. Toda vez que o céu do polo acender.']
        ],
        win: 'Aru chegou em casa.'
    }
];
