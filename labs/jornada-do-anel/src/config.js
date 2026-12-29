/**
 * A Jornada do Anel — constantes, capítulos e presets de qualidade.
 *
 * Campanha inspirada em A Sociedade do Anel, com um objetivo, uma atmosfera
 * e uma direção sonora próprios para cada capítulo.
 */

export const STORAGE_KEY = 'jornada-do-anel-v1';

/** Tempo máximo (ms) esperando texturas/modelos de um capítulo antes de seguir assim mesmo. */
export const LOAD_TIMEOUT = 14000;

/**
 * O portador é um halfling de ~1,1 m (preset 'hobbit' do kit). Tudo abaixo
 * está em metros e segundos, escalado para esse tamanho — não para um humano.
 *
 * Analógico proporcional até 4,5 m/s. Shift ou borda do controle de
 * toque elevam o limite a 6,7 m/s. k=20/s leva 115 ms até 90% da
 * velocidade alvo. Ao inverter a direção, k=27/s evita a derrapagem.
 *
 * Pulo (altura de apex h, gravidade de subida g↑):
 *   v₀ = √(2·g↑·h) = √(2·24·0,72) ≈ 5,9 m/s  → apex em v₀/g↑ ≈ 0,25 s
 *   queda com g↓ = 1,55·g↑ (mais pesada que a subida), terminal 16 m/s
 *   soltar o pulo subindo corta vy para 45 % (pulo variável: 0,25–0,72 m)
 *   coyote 0,1 s depois de sair da beirada · buffer 0,12 s antes de tocar o chão
 *
 * Degraus: sobe até 0,5 m de uma vez (suavizado); acima de 1,1 m de diferença
 * o chão vira parede (só alcança pulando). Desce colado ao chão até 0,4 m.
 */
export const PLAYER = {
    walk: 1.85,
    jog: 4.5,
    sprint: 6.7,
    accel: 20,
    decel: 28,
    reverse: 27,
    airControl: 0.68,
    radius: 0.34,
    height: 1.1,
    eye: 0.92,
    jumpHeight: 0.72,
    gravity: 24,
    fallGravity: 1.55,
    jumpCut: 0.45,
    terminal: 16,
    coyote: 0.1,
    jumpBuffer: 0.12,
    stepUp: 0.5,
    stepMax: 1.1,
    snapDown: 0.4,
    /** giro do corpo (1/s): rápido parado, mais aberto em corrida */
    turnSlow: 23,
    turnFast: 15,
    invuln: 1.4
};

/**
 * Câmera de terceira pessoa (ver camera.js). Pivô na altura da cabeça do
 * halfling; distâncias pensadas para 1,1 m de personagem (≈ 4,5× a altura).
 */
export const CAMERA = {
    distance: 5,
    /** presets da tecla C */
    presets: [3.4, 5, 7.4],
    minDistance: 2.2,
    maxDistance: 9,
    /** altura do pivô acima dos pés (m) */
    pivotY: 1.12,
    pitchMin: -0.35,
    pitchMax: 0.95,
    defaultPitch: 0.24,
    /** rad por pixel de mouse travado / de arrasto no toque */
    mouseSens: 0.0022,
    touchSens: 0.0050,
    /** pivô segue o portador: horizontal rápido, vertical lento (pulo não sacode) */
    followXZ: 19,
    followY: 6,
    /** s sem mexer a câmera até ela voltar sozinha para trás do portador */
    recenterDelay: 1.1,
    /** taxa de recentralização (1/s) no trote; escala com a velocidade */
    recenterRate: 1.6,
    /** folga entre a câmera e o que estiver no caminho (m) */
    skin: 0.3,
    /** a distância encolhe na hora e volta a 5 m/s quando o caminho libera */
    regrow: 5
};

/**
 * Detalhe por tier (o tier vem de `pickTier` + seletor do menu; o palco pode
 * rebaixar sozinho se o fps cair).
 *   hero / npc      nível de detalhe de `createHero` (2 herói · 1 NPC · 0 multidão)
 *   trees / props   multiplicadores de contagem          lights  luzes pontuais por cena
 *   pointShadow     sombra da luz do cajado/lanterna (cubemap) — só no tier alto
 */
export const QUALITY = {
    low: { id: 'low', npc: 0, trees: 0.5, props: 0.4, particles: 0.45, lights: 3, pointShadow: 0, extras: 0.5 },
    medium: { id: 'medium', npc: 1, trees: 0.8, props: 0.75, particles: 0.8, lights: 6, pointShadow: 0, extras: 0.8 },
    high: { id: 'high', npc: 1, trees: 1, props: 1, particles: 1, lights: 9, pointShadow: 512, extras: 1 }
};

/**
 * Atmosferas dos capítulos — entram em PRESETS de `gfx/stage.js` (mesmos campos:
 * hora, nuvens, exposição, sol/ambiente, névoa de altura, bruma, bloom, raios, grade).
 */
export const ATMOSPHERES = {
    // fim de tarde dourado
    condado: {
        hour: 16.7, clouds: 0.34, exposure: 1.1, sun: 1.05, env: 1.25, fog: 0.0024, falloff: 0.03, haze: 0.00018,
        fogGlow: 0.55, bloom: 0.1, rays: 0.6, saturation: 1.12, contrast: 1.05, vignette: 0.26,
        fogTint: [0.9, 0.84, 0.74], gain: [1.05, 1.0, 0.92], lift: [0.012, 0.008, 0.004], wind: 0.7, fill: 0.24
    },
    // noite de lua, névoa rasteira
    fuga: {
        hour: 23, clouds: 0.3, exposure: 2.6, sun: 1.7, env: 1.25, fog: 0.016, falloff: 0.1, haze: 0.0011,
        fogGlow: 0.55, bloom: 0.14, rays: 0.55, saturation: 0.84, contrast: 1.1, vignette: 0.46,
        fogTint: [0.74, 0.86, 1.06], gain: [0.9, 0.98, 1.1], lift: [0.004, 0.008, 0.02], wind: 0.45, fill: 0.5
    },
    // amanhecer com bruma e raios de sol
    vale: {
        hour: 7.4, clouds: 0.4, exposure: 1.1, sun: 0.95, env: 1.2, fog: 0.011, falloff: 0.05, haze: 0.0005,
        fogGlow: 1.4, bloom: 0.14, rays: 1.0, saturation: 1.05, contrast: 1.03, vignette: 0.28,
        fogTint: [1.0, 0.95, 0.86], gain: [1.05, 1.01, 0.94], lift: [0.016, 0.016, 0.014], wind: 0.4, fill: 0.22
    },
    // subterrâneo: sem sol, só fogo e cajado
    minas: {
        hour: 12, clouds: 0, exposure: 1.85, sun: 0, env: 0.05, fog: 0.03, falloff: 0.02, haze: 0.006,
        fogGlow: 0, bloom: 0.2, rays: 0, saturation: 0.96, contrast: 1.1, vignette: 0.5,
        fogTint: [0.02, 0.016, 0.014], gain: [1.05, 0.98, 0.9], lift: [0.002, 0.001, 0.0], wind: 0, fill: 0.03
    },
    // entardecer com vento
    cume: {
        hour: 17.35, clouds: 0.5, exposure: 1.25, sun: 1.05, env: 1.3, fog: 0.0028, falloff: 0.03, haze: 0.0002,
        fogGlow: 0.45, bloom: 0.12, rays: 0.6, saturation: 0.98, contrast: 1.05, vignette: 0.32,
        fogTint: [0.62, 0.54, 0.52], gain: [1.0, 1.0, 0.98], lift: [0.014, 0.006, 0.016], wind: 1.3, fill: 0.42
    }
};

ATMOSPHERES.neve = {
    ...ATMOSPHERES.vale, hour: 12, clouds: .86, fog: .014, wind: 1.8, rays: .15,
    gain: [.9, .99, 1.08], fogTint: [.78, .88, 1.02], saturation: .7, exposure: .92
};

// Basalto e cinza sob o céu de Mordor, com luz quente vinda das fissuras.
ATMOSPHERES.mordor = {
    ...ATMOSPHERES.cume, hour: 18.65, clouds: .88, exposure: 1.34, sun: .9, env: .8,
    fog: .009, falloff: .052, haze: .00095, fogGlow: .78, bloom: .19, rays: .32, fill: .55,
    saturation: .83, contrast: 1.1, wind: 1.9, fogTint: [.94, .65, .53], gain: [1.08, .96, .91]
};

ATMOSPHERES.amon = {
    ...ATMOSPHERES.vale, hour: 8.25, clouds: .57, exposure: 1.17, fog: .013,
    falloff: .042, haze: .0007, fogGlow: .8, bloom: .12, rays: .84,
    saturation: .9, fogTint: [.86, .94, .87], gain: [1.04, 1.02, .93]
};

/**
 * A ordem é a da campanha. IDs são estáveis para migrar partidas antigas.
 * A arte identifica também os trechos adjacentes no mapa e nas transições.
 */
export const CHAPTERS = [
    {
        id: 'battle', roman: 'Prólogo', hero: 'Isildur', art: 'mordor',
        title: 'A Última Aliança', goalName: 'Campo de batalha',
        subtitle: 'Mordor · Fim da Segunda Era',
        blurb: 'Rompa a linha dos orcs na encosta vulcânica e enfrente Sauron como Isildur.',
        objective: 'Derrote os orcs da linha de frente. 0/6',
        hint: 'Segure J ou o botão esquerdo para atacar. Use Q para esquivar.',
        hintTouch: 'Segure o botão de ataque para golpear. Use Esquiva quando o inimigo preparar o golpe.',
        music: 'mordor', atmosphere: 'mordor',
        loading: 'A Última Aliança chegou às encostas da Montanha da Perdição. Isildur avança entre os exércitos.'
    },
    {
        id: 'shire', roman: 'I', hero: 'Frodo', art: 'shire',
        title: 'O Condado', goalName: 'Bolsão',
        subtitle: 'A despedida de Bilbo',
        blurb: 'A festa de Bilbo movimenta o Condado. Em Bolsão, Frodo recebe uma herança que muda seu caminho.',
        objective: 'Encontre a porta verde de Bolsão e pegue o Anel.',
        hint: 'WASD ou setas para andar. Siga a seta dourada até Bolsão.',
        hintTouch: 'Use o analógico para andar. Siga a seta dourada até Bolsão.',
        music: 'shire', atmosphere: 'condado',
        loading: 'Séculos depois, Frodo volta a Bolsão na noite da despedida de Bilbo.'
    },
    {
        id: 'forest', roman: 'II', hero: 'Frodo', art: 'pursuit',
        title: 'A Fuga dos Nazgûl', goalName: 'Travessia',
        subtitle: 'A estrada para Bri',
        blurb: 'Cavaleiros Negros procuram Frodo entre as árvores. Esconda-se e encontre a travessia.',
        objective: 'Alcance a travessia sem ser pego pelos Nazgûl.',
        hint: 'Siga as centelhas. Quando um Nazgûl se aproximar, esconda-se na vegetação azul.',
        music: 'forest', atmosphere: 'fuga',
        loading: 'Frodo sai do Condado com Sam. Os Nazgûl já farejam o Anel na estrada.'
    },
    {
        id: 'town', roman: 'III', hero: 'Frodo', art: 'pursuit',
        title: 'Bri', goalName: 'Pônei Saltitante',
        subtitle: 'Um encontro na estalagem',
        blurb: 'Procure Passolargo na estalagem do Pônei Saltitante, no fim da rua encharcada.',
        objective: 'Escape dos cavaleiros e entre no Pônei Saltitante.',
        hint: 'Corra entre as carroças. Salte as barreiras baixas ou contorne pelas laterais.',
        music: 'forest', atmosphere: 'fuga',
        loading: 'A chuva encobre os passos de Frodo em Bri. Há uma luz no fim da rua.'
    },
    {
        id: 'ruins', roman: 'IV', hero: 'Frodo', art: 'pursuit',
        title: 'Topo do Vento', goalName: 'Portão',
        subtitle: 'O ataque dos Espectros',
        blurb: 'Os Nazgûl cercam as ruínas. Use a luz dos braseiros para abrir caminho.',
        objective: 'Reacenda os três braseiros. 0/3',
        hint: 'Chegue perto dos braseiros azuis. Segure J ou o botão esquerdo para atacar as sombras.',
        hintTouch: 'Chegue perto dos braseiros azuis. Segure o botão de ataque para golpear as sombras.',
        music: 'forest', atmosphere: 'fuga',
        loading: 'Os Nazgûl encurralam Frodo nas ruínas de Amon Sûl.'
    },
    {
        id: 'ford', roman: 'V', hero: 'Arwen', art: 'pursuit',
        title: 'O Vau do Bruinen', goalName: 'Margem de Valfenda',
        subtitle: 'Arwen e os Cavaleiros Negros',
        blurb: 'Carregue Frodo pela floresta, salte os troncos e atravesse o Bruinen antes dos Nazgûl.',
        objective: 'Leve Frodo à outra margem do Bruinen.',
        hint: 'Vire com A e D, acelere com Shift e pule os troncos com Espaço.',
        hintTouch: 'Incline o analógico para os lados ou para acelerar. Use Pular sobre os troncos.',
        music: 'forest', atmosphere: 'fuga',
        loading: 'Arwen põe Frodo no cavalo. Os Nazgûl saem da floresta atrás dele.'
    },
    {
        id: 'vale', roman: 'VI', hero: 'Frodo', art: 'rivendell',
        title: 'Valfenda', goalName: 'Conselho de Elrond',
        subtitle: 'O Conselho de Elrond',
        blurb: 'Encontre Elrond, Aragorn, Legolas e os outros companheiros no terraço de Valfenda.',
        objective: 'Vá ao Conselho de Elrond e aceite levar o Anel.',
        hint: 'Cruze a ponte e suba até o terraço das colunas.',
        music: 'vale', atmosphere: 'vale',
        loading: 'Em Valfenda, Elrond reúne os povos livres para decidir o destino do Anel.'
    },
    {
        id: 'pass', roman: 'VII', hero: 'Frodo', art: 'rivendell',
        title: 'Caradhras', goalName: 'Passagem',
        subtitle: 'A travessia da montanha',
        blurb: 'A neve fecha a passagem. Atravesse a encosta sem ser alcançado pelas avalanches.',
        objective: 'Alcance a passagem entre os archotes.',
        hint: 'Saia da faixa vermelha antes da avalanche. No gelo azul você corre mais.',
        music: 'pass', atmosphere: 'neve',
        loading: 'A Sociedade tenta cruzar Caradhras. O vento aumenta a cada passo.'
    },
    {
        id: 'lake', roman: 'VIII', hero: 'Frodo', art: 'moria',
        title: 'As Portas de Durin', goalName: 'Portas',
        subtitle: 'O lago sob a montanha',
        blurb: 'As portas de Moria estão escondidas junto ao lago. Desperte os selos sem ser arrastado pelas ondas.',
        objective: 'Pise nos três selos e entre pelas portas.',
        hint: 'Segure o pulo quando a onda chegar.',
        music: 'forest', atmosphere: 'fuga',
        loading: 'A rota de Caradhras se fechou. Gimli conduz a Sociedade à entrada de Moria.'
    },
    {
        id: 'balin', roman: 'IX', hero: 'Gimli', art: 'moria',
        title: 'A Tumba de Balin', goalName: 'Tumba de Balin',
        subtitle: 'A defesa da Câmara de Mazarbul',
        blurb: 'Defenda a tumba com o machado de Gimli e resista à chegada do Troll das Cavernas.',
        objective: 'Vá até a tumba de Balin.',
        hint: 'Use J para golpear. Esquive com Q quando o troll preparar o ataque.',
        hintTouch: 'Segure o ataque para golpear. Esquive quando o troll erguer a arma.',
        music: 'mines', atmosphere: 'minas',
        loading: 'Gimli encontra a lápide de Balin. Vêm passos do outro lado das portas.'
    },
    {
        id: 'mines', roman: 'X', hero: 'Frodo', art: 'moria',
        title: 'A Fuga por Moria', goalName: 'Saída de Moria',
        subtitle: 'A ponte de Khazad-dûm',
        blurb: 'Corra pelo salão e atravesse a ponte enquanto Gandalf fica para trás para defender a passagem.',
        objective: 'Atravesse o salão de Moria e alcance a ponte.',
        hint: 'Siga as centelhas até a ponte e não pare quando o chão começar a tremer.',
        music: 'mines', atmosphere: 'minas',
        loading: 'O salão sob a montanha está escuro. Gandalf ergue o cajado e um tambor responde nas profundezas.'
    },
    {
        id: 'bridge', roman: 'XI', hero: 'Gandalf', art: 'moria',
        title: 'Gandalf na Ponte de Khazad-dûm', goalName: 'Balrog',
        subtitle: 'O abismo de Moria',
        blurb: 'Use o cajado de Gandalf para resistir às ondas de fogo e abrir fendas na ponte sob o Balrog.',
        objective: 'Enfrente o Balrog na ponte.',
        hint: 'Segure F para aparar o fogo, ou pule com Espaço. Use J quando a guarda do Balrog baixar.',
        hintTouch: 'Segure Defesa para aparar o fogo, ou pule. Use o cajado quando o Balrog baixar a guarda.',
        music: 'mines', atmosphere: 'minas',
        loading: 'A Sociedade chegou à saída. Gandalf permanece na ponte diante do Balrog.'
    },
    {
        id: 'grove', roman: 'XII', hero: 'Frodo', art: 'rivendell',
        title: 'Lothlórien', goalName: 'Cais',
        subtitle: 'As passarelas dos mallorns',
        blurb: 'Siga as luzes de Lórien pelas passarelas douradas até os barcos.',
        objective: 'Siga as quatro luzes até o cais.',
        hint: 'As centelhas mostram o caminho. Chegar rápido à próxima luz vale mais glória.',
        music: 'vale', atmosphere: 'condado',
        loading: 'A Sociedade deixa Moria e encontra abrigo entre as árvores de Lothlórien.'
    },
    {
        id: 'river', roman: 'XIII', hero: 'Frodo', art: 'amon-hen',
        title: 'O Anduin', goalName: 'Margem',
        subtitle: 'Rio abaixo, rumo ao Argonath',
        blurb: 'Conduza o barco pelas corredeiras enquanto as margens do Anduin se fecham.',
        objective: 'Desvie das rochas e alcance a margem.',
        hint: 'As centelhas mostram a passagem livre. Para frente acelera, para trás freia.',
        music: 'river', atmosphere: 'vale',
        loading: 'A Sociedade desce o Anduin em barcos rumo às estátuas de Argonath.'
    },
    {
        id: 'summit', roman: 'XIV', hero: 'Frodo', art: 'amon-hen',
        title: 'O Assento da Visão', goalName: 'Trono de Amon Hen',
        subtitle: 'Frodo no alto de Amon Hen',
        blurb: 'Suba às ruínas de Amon Hen e descubra o que Frodo vê ao sentar no trono de pedra.',
        objective: 'Alcance o assento de pedra no alto das ruínas.',
        hint: 'Siga a trilha de terra. Use E para sentar quando alcançar o trono.',
        music: 'summit', atmosphere: 'amon',
        loading: 'Na margem do Anduin, Frodo sobe sozinho até as antigas ruínas de Amon Hen.'
    },
    {
        id: 'ambush', roman: 'XV', hero: 'Legolas', art: 'amon-hen',
        title: 'A Emboscada em Amon Hen', goalName: 'Boromir',
        subtitle: 'A separação da Sociedade',
        blurb: 'Empunhe o arco de Legolas e segure os Uruk-hai enquanto Frodo e Sam chegam à margem.',
        objective: 'Cubra a fuga de Frodo. Derrote os Uruk-hai.',
        hint: 'Segure J ou o botão esquerdo para atirar. K dispara uma flecha forte.',
        hintTouch: 'Segure o botão de ataque para disparar. Esquive para abrir distância.',
        music: 'battle', atmosphere: 'amon',
        loading: 'Os Uruk-hai surgem entre as ruínas de Amon Hen. Legolas precisa ganhar tempo para Frodo e Sam.'
    },
    {
        id: 'lurtz', roman: 'XVI', hero: 'Aragorn', art: 'amon-hen',
        title: 'O Duelo com Lurtz', goalName: 'Lurtz',
        subtitle: 'A última luta da Sociedade',
        blurb: 'Aragorn enfrenta o capitão dos Uruk-hai enquanto Frodo e Sam tentam alcançar o Anduin.',
        objective: 'Enfrente Lurtz e proteja a saída para o Anduin.',
        hint: 'Segure F para guardar. Esquive com Q dos golpes que quebram a defesa.',
        hintTouch: 'Segure Defesa. Use Esquiva contra golpes que quebram a guarda.',
        music: 'battle', atmosphere: 'amon',
        loading: 'O som da trompa de Boromir leva Aragorn a uma clareira. Lurtz já está ali.'
    }
];

/**
 * Modelos e texturas mais pesados de cada capítulo. O menu adianta os do
 * capítulo escolhido e cada capítulo adianta os do seguinte.
 */
export const PRELOAD = {
    shire: { models: ['WoodenTable_01', 'Lantern_01', 'brass_goblets', 'wine_barrel_01', 'wooden_crate_01', 'wooden_bucket_01', 'wicker_basket_01', 'shrub_03', 'flower_empodium', 'rock_moss_set_01', 'fern_02', 'weed_plant_02'], textures: ['leafy_grass', 'dirt_floor', 'cliff_side', 'brown_mud_leaves_01', 'bark_brown_02', 'plastered_wall_04', 'dark_wooden_planks'] },
    forest: { models: ['rock_09', 'fern_02', 'tree_stump_01', 'shrub_03'], textures: ['forest_leaves_02', 'dirt_floor', 'mossy_rock', 'brown_mud_leaves_01', 'pine_bark', 'bark_brown_02'] },
    town: { models: [], textures: ['cobblestone_floor_08', 'plastered_wall_04', 'castle_wall_slates', 'dark_wooden_planks'] },
    ruins: { models: [], textures: ['castle_wall_slates', 'slate_floor_02', 'medieval_blocks_02', 'mossy_cobblestone'] },
    vale: { models: ['rock_moss_set_01', 'fern_02', 'flower_empodium', 'shrub_03'], textures: ['leafy_grass', 'dirt_floor', 'cliff_side', 'slate_floor_02'] },
    battle: { models: ['wooden_axe', 'ornate_war_hammer'], textures: ['cobblestone_floor_08', 'slate_floor_02', 'fabric_pattern_07'] },
    ford: { models: ['rock_07', 'fern_02'], textures: ['mossy_rock', 'dirt_floor', 'forest_leaves_02'] },
    pass: { models: [], textures: ['snow_02', 'cliff_side', 'aerial_rocks_02'] },
    lake: { models: [], textures: ['mossy_rock', 'aerial_rocks_02', 'cliff_side', 'mossy_cobblestone'] },
    balin: { models: ['wooden_axe', 'ornate_war_hammer'], textures: ['slate_floor_02', 'medieval_blocks_02', 'cliff_side'] },
    mines: { models: ['wooden_axe', 'ornate_war_hammer'], textures: ['slate_floor_02', 'medieval_blocks_02', 'cliff_side'] },
    bridge: { models: [], textures: ['cliff_side', 'brown_leather', 'rusty_metal_02', 'slate_floor_02'] },
    grove: { models: [], textures: ['leafy_grass', 'dirt_floor', 'cliff_side', 'brown_mud_leaves_01', 'oak_wood_planks'] },
    river: { models: [], textures: ['mossy_rock', 'dirt_floor', 'cliff_side', 'brown_mud_leaves_01', 'pine_bark'] },
    summit: { models: ['rock_07', 'fern_02', 'marble_bust_01'], textures: ['leafy_grass', 'dirt_floor', 'cliff_side', 'brown_mud_leaves_01'] },
    lurtz: { models: ['antique_estoc', 'kite_shield', 'rock_moss_set_01'], textures: ['forest_leaves_02', 'dirt_floor', 'medieval_blocks_02'] },
    ambush: { models: ['wooden_axe', 'ornate_war_hammer'], textures: ['leafy_grass', 'dirt_floor', 'cliff_side', 'weathered_brown_planks'] }
};
