/**
 * A Jornada do Anel — constantes, capítulos e presets de qualidade.
 *
 * Homenagem em treze capítulos à aventura clássica de fantasia: cada capítulo
 * tem um objetivo, uma atmosfera e um clima sonoro próprios. Textos, música,
 * mapas e figurinos são originais deste lab.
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
        hour: 12, clouds: 0, exposure: 1.45, sun: 0, env: 0.05, fog: 0.03, falloff: 0.02, haze: 0.006,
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

/**
 * A ordem é a da campanha. IDs são estáveis para migrar partidas antigas.
 * `goalName` é o rótulo curto da bússola do HUD (guide.js).
 */
export const CHAPTERS = [
    {
        id: 'shire',
        roman: 'I',
        title: 'O Condado',
        goalName: 'Toca',
        subtitle: 'A toca redonda',
        blurb: 'Colinas verdes, a árvore da festa e um anel que não deveria existir.',
        objective: 'Encontre a toca de porta verde e pegue o Anel.',
        hint: 'WASD ou setas para andar. Siga a seta dourada até a porta verde.',
        hintTouch: 'Use o analógico para andar. Siga a seta dourada até a porta verde.',
        music: 'shire',
        atmosphere: 'condado',
        loading: 'Dia de festa na colina. Alguém deixou um anel diante da sua porta, e o antigo dono já o procura.'
    },
    {
        id: 'forest',
        roman: 'II',
        title: 'A Fuga',
        goalName: 'Vau do rio',
        subtitle: 'Cavaleiros na estrada',
        blurb: 'A floresta fecha. Capas negras farejam o Anel. Não seja visto.',
        objective: 'Alcance o vau do rio sem ser pego pelos Cavaleiros.',
        hint: 'Esconda-se atrás das árvores. Eles enxergam à frente.',
        music: 'forest',
        atmosphere: 'fuga',
        loading: 'O Anel não pode ficar em casa. Leve-o ao conselho do vale. Os cavaleiros já estão na estrada.'
    },
    {
        id: 'town',
        roman: 'III',
        title: 'A vila',
        goalName: 'Pousada',
        subtitle: 'Uma rua na chuva',
        blurb: 'Portas trancadas e a luz de uma pousada no fim da rua.',
        objective: 'Escape dos cavaleiros e entre na pousada.',
        hint: 'Corra entre as carroças. Salte as barreiras baixas ou contorne pelas laterais.',
        music: 'forest',
        atmosphere: 'fuga',
        loading: 'Depois do rio, as luzes da pousada oferecem uma chance de despistar os cavaleiros.'
    },
    {
        id: 'ruins',
        roman: 'IV',
        title: 'As ruínas',
        goalName: 'Portão',
        subtitle: 'Fogo na escuridão',
        blurb: 'Os braseiros da antiga fortaleza podem deter as sombras.',
        objective: 'Reacenda os três braseiros. 0/3',
        hint: 'Chegue perto dos braseiros azuis. Segure J ou o botão esquerdo para atacar as sombras.',
        hintTouch: 'Chegue perto dos braseiros azuis. Segure ⚔ para atacar as sombras.',
        music: 'forest',
        atmosphere: 'fuga',
        loading: 'Os cavaleiros alcançaram você na antiga fortaleza. O fogo pode afastá-los até o amanhecer.'
    },
    {
        id: 'vale',
        roman: 'V',
        title: 'O Vale Élfico',
        goalName: 'Conselho',
        subtitle: 'O conselho',
        blurb: 'Quedas d’água, pedra clara e um círculo de pedras. Alguém precisa levar o Anel.',
        objective: 'Entre no círculo do conselho e aceite a jornada.',
        hint: 'Cruze a ponte e suba até o terraço das colunas.',
        music: 'vale',
        atmosphere: 'vale',
        loading: 'Você chegou ao vale. O conselho precisa decidir quem levará o Anel para longe.'
    },
    {
        id: 'battle',
        roman: 'VI',
        title: 'O cerco',
        goalName: 'Portão',
        subtitle: 'A defesa do vale',
        blurb: 'Os invasores seguiram o Anel até o vale. Dois guardas lutam ao seu lado.',
        objective: 'Abra caminho até o portão. Invasores vencidos: 0/5',
        hint: 'Segure J ou o botão esquerdo para atacar. Q esquiva. Os guardas ajudam.',
        hintTouch: 'Segure ⚔ para atacar. Os guardas ajudam você.',
        music: 'battle',
        atmosphere: 'cume',
        loading: 'Os invasores descobriram onde o Anel está e cercaram o vale. A única saída é pelo portão.'
    },
    {
        id: 'pass',
        roman: 'VII',
        title: 'A montanha',
        goalName: 'Passagem',
        subtitle: 'Um caminho na neve',
        blurb: 'As encostas cedem. Do outro lado, a trilha desce até um lago.',
        objective: 'Alcance a passagem entre os archotes.',
        hint: 'Saia da faixa vermelha antes da avalanche.',
        music: 'pass',
        atmosphere: 'neve',
        loading: 'O cerco ficou para trás. Para despistar os invasores, a companhia sobe a montanha.'
    },
    {
        id: 'lake',
        roman: 'VIII',
        title: 'O lago',
        goalName: 'Portas',
        subtitle: 'A entrada das minas',
        blurb: 'Sob a lua, três selos de pedra guardam a entrada das minas.',
        objective: 'Pise nos três selos e entre pelas portas.',
        hint: 'Segure o pulo quando a onda chegar.',
        music: 'forest',
        atmosphere: 'fuga',
        loading: 'O caminho pelo alto se fechou. Há outra entrada à margem do lago.'
    },
    {
        id: 'mines',
        roman: 'IX',
        title: 'As Minas',
        goalName: 'Saída',
        subtitle: 'A ponte',
        blurb: 'Pilares sem fim, tambores na escuridão e uma fenda que não perdoa.',
        objective: 'Cruze o salão. Derrote o orc ou escape pela ponte.',
        hint: 'Saia do círculo ou segure o pulo ao ver “Salte!”. O aro azul indica dano dobrado.',
        music: 'mines',
        atmosphere: 'minas',
        loading: 'As portas se abrem. Tambores ecoam no fundo do salão.'
    },
    {
        id: 'grove',
        roman: 'X',
        title: 'O bosque',
        goalName: 'Cais',
        subtitle: 'Entre as copas',
        blurb: 'Entre as folhas douradas, siga as luzes pelas passarelas até o rio.',
        objective: 'Siga as quatro luzes até o cais.',
        hint: 'Alcance cada luz em até seis segundos para ganhar glória extra.',
        music: 'vale',
        atmosphere: 'condado',
        loading: 'Do outro lado da ponte, as passarelas levam até o rio.'
    },
    {
        id: 'river',
        roman: 'XI',
        title: 'As corredeiras',
        goalName: 'Porto',
        subtitle: 'A viagem pelo rio',
        blurb: 'A correnteza ganha força entre as paredes de pedra.',
        objective: 'Desvie das rochas e alcance o porto.',
        hint: 'Mova para os lados para virar, para frente para acelerar e para trás para frear.',
        music: 'river',
        atmosphere: 'vale',
        loading: 'A viagem continua de barco. A correnteza aperta entre os paredões.'
    },
    {
        id: 'summit',
        roman: 'XII',
        title: 'O Monte da Visão',
        goalName: 'Trono',
        subtitle: 'O mirante',
        blurb: 'Do alto das ruínas, procure uma rota até os barcos.',
        objective: 'Sente-se no trono e observe o rio.',
        hint: 'Suba pelo caminho de terra. No alto, procure a luz entre as colunas.',
        music: 'summit',
        atmosphere: 'cume',
        loading: 'Do alto das ruínas é possível enxergar as duas margens.'
    },
    {
        id: 'ambush',
        roman: 'XIII',
        title: 'A emboscada',
        goalName: 'Barcos',
        subtitle: 'À margem do rio',
        blurb: 'A última defesa da companhia entre a floresta e o embarcadouro.',
        objective: 'Vença a primeira onda e abra caminho até os barcos.',
        hint: 'Cada onda vencida recupera um coração. O terceiro golpe alcança o grupo inteiro.',
        music: 'battle',
        atmosphere: 'cume',
        loading: 'Os barcos estão à vista, mas a companhia foi cercada.'
    }
];
