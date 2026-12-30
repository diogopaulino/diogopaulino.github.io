/**
 * Cúpola 64 — constantes, fórmulas de salto e o mapa da Ilha da Cúpola.
 *
 * Três botões: A pula, B ataca, Z agacha.
 *
 * Física de platformer 3D (documentada):
 *   chão:  a velocidade gira para o stick a STEER rad/s e só o módulo acelera, então
 *          Nico faz curva sem patinar. Reverter acima de 6 m/s vira derrapagem.
 *   ar:    v vai até stick·RUN a no máximo airAccel m/s²; sem stick, v *= exp(-airBrake·dt)
 *   vy -= g·dt                             (gravidade; g maior na descida)
 *   altura de um pulo: h = vy² / (2·g)
 *
 *   A no chão             → JUMP (2,5 m)
 *   A de novo no pouso    → JUMP_DBL (3,4 m) e, correndo, JUMP_TRI (5,3 m)
 *   Z parado + A          → salto para trás, JUMP_BACK (4,3 m)
 *   derrapando + A        → salto de lado, JUMP_SIDE (3,8 m)
 *   Z acima de 7,5 m/s + A → pulo longo, |xz| = min(|xz| × 1,48, RUN × 1,35)
 *   A contra uma parede   → quique: WALL_KICK para cima e WALL_PUSH para longe dela
 *   Z no ar               → pancada: paira POUND_HANG s e desce a POUND_VY
 *   B parado / no ar      → soco (três golpes) / chute
 *   B correndo            → mergulho, que termina deslizando de barriga; A sai rolando
 *
 * Tolerâncias (modo família):
 *   coyote       sair da borda e pular logo em seguida ainda é pulo de chão
 *   jumpBuffer   apertar pulo pouco antes de pousar pula no pouso
 *   beirada      se faltar até LEDGE_REACH m de altura, Nico se agarra e sobe
 *   tapHold      um toque rápido sobe ao menos 1,6 m; segurar completa o pulo
 *   velocidade terminal  vy ≥ −MAX_FALL (pancada: −MAX_FALL·1,35). O pouso também é
 *                varrido entre a altura do quadro anterior e a atual
 */

export const STORAGE_KEY = 'cupola-64:v1';

export const ISLAND = {
    radius: 50,
    waterY: -0.15,
    fallY: -8,
    /** ponto de partida, com folga para a câmera caber entre Nico e o castelo */
    spawn: { x: 0, z: 8.5 }
};

export const PLAYER = {
    radius: 0.42,
    height: 1.18,
    walk: 7.2,
    run: 11.5,
    accel: 36,
    steer: 11,
    brake: 48,
    crouchBrake: 14,
    airAccel: 30,
    airBrake: 2.4,
    friction: 10,
    turn: 14,
    gravity: 36,
    fallGravity: 42,
    jump: 13.4,
    jumpDbl: 15.6,
    jumpTri: 19.6,
    jumpBack: 17.6,
    jumpSide: 16.6,
    jumpLong: 11.4,
    longBoost: 1.48,
    tapHold: 0.09,
    tapCut: 0.62,
    diveSpeed: 13,
    diveY: 4.6,
    slide: 0.55,
    poundVy: -34,
    poundHang: 0.2,
    maxFall: 30,
    wallKick: 14.5,
    wallPush: 7.5,
    wallSlide: 4.5,
    wallGrace: 0.2,
    ledgeReach: 1.3,
    ledgeGap: 0.62,
    hang: 1.12,
    coyote: 0.14,
    jumpBuffer: 0.16,
    swim: 5.2,
    invuln: 1.55,
    comboWindow: 0.36,
    tripleWindow: 0.42,
    power: 8
};

export const CAMERA = {
    distance: 9.2,
    minDistance: 4.6,
    maxDistance: 16,
    /** raio da esfera de colisão da câmera contra o terreno (m) */
    clearance: 0.55,
    phi: 1.18,
    phiMin: 0.42,
    phiMax: 1.42,
    height: 1.35,
    rotate: 1.85,
    lag: 7.2,
    /** s sem mexer na câmera até ela voltar a acompanhar Nico */
    followDelay: 1.1,
    /** rad/s de giro automático quando ele corre de lado para a câmera */
    follow: 1.15,
    star: 5.2
};

export const QUEST = {
    stars: 7,
    redCoins: 8,
    coinStar: 50,
    lives: 5,          // cada vida tem PLAYER.power fatias de energia
    kingHits: 3
};

/**
 * Tiers gráficos. `pr` é o teto do pixel ratio (a resolução adaptativa desce até
 * 0.6× quando o fps cai). `shadowRadius` é o meio-lado (m) coberto pela sombra do sol,
 * que segue o Nico; `grass`/`flowers` são instâncias; `terrain` são segmentos por lado.
 */
export const QUALITY = {
    low: { id: 'low', pr: 1, shadows: true, shadowSize: 1024, shadowRadius: 30, terrain: 128, grass: 16000, flowers: 220, rocks: 0.6, trees: 0.6, far: 420 },
    medium: { id: 'medium', pr: 1.5, shadows: true, shadowSize: 2048, shadowRadius: 40, terrain: 184, grass: 27000, flowers: 460, rocks: 0.85, trees: 0.85, far: 520 },
    high: { id: 'high', pr: 2, shadows: true, shadowSize: 4096, shadowRadius: 46, terrain: 240, grass: 48000, flowers: 760, rocks: 1, trees: 1, far: 620 }
};

/** Na ordem sugerida, da mais fácil para a mais difícil. A bússola segue esta lista. */
export const STAR_META = [
    { id: 'summit', title: 'Cume da montanha', hint: 'Suba a encosta correndo até o pico.' },
    { id: 'sky', title: 'Ilha no céu', hint: 'Entre no canhão e dispare.' },
    { id: 'cave', title: 'Gruta do farol', hint: 'Entre pela boca da montanha.' },
    { id: 'king', title: 'Rei da Colina', hint: 'Pule três vezes na cabeça da bomba-rei.' },
    { id: 'red', title: 'Oito vermelhas', hint: 'Colete as 8 moedas vermelhas.' },
    { id: 'coins', title: 'Cinquenta moedas', hint: 'Junte 50 moedas. Vermelhas valem 2.' },
    { id: 'roof', title: 'Telhado da cúpola', hint: 'Suba pelos deques da lagoa até o terraço.' }
];

/**
 * Deques flutuantes [x, topo, z, lado]. Cada degrau sobe no máximo 2,5 m, a altura do
 * pulo simples, e os vãos entre bordas têm até 1,8 m.
 *   leste: caminho a pé até a ilha no céu (o canhão faz o mesmo em um salto)
 *   oeste: da lagoa ao terraço do castelo
 */
export const DECKS = {
    east: [[12, 4.2, 2, 4], [16.5, 6.5, -1.5, 3.8], [20.5, 8.8, -4.2, 3.6], [24.5, 11.2, -5.4, 3.8], [28.4, 13.6, -4.9, 3.8]],
    west: [[-9.5, 2.2, 12.8, 3.4], [-14.5, 4.2, 11.6, 3.4], [-10, 6.2, 16, 3.4], [-10.2, 7.7, 20.8, 3.4], [-8.2, 8.9, 25, 3.4]]
};

/** Subida do cume pelo oeste da gruta: em linha reta a bússola levaria para dentro dela. */
export const SUMMIT_PATH = [{ x: -4, z: -13 }, { x: -4, z: -23.5 }];

/** Placas: {A}, {B} e {Z} viram o nome do botão no aparelho de quem joga. */
export const SIGNS = [
    { x: 2.9, z: 4.6, yaw: -0.4, text: '{A} pula. Pule de novo assim que pousar para ir mais alto. O terceiro pulo seguido, correndo, é o maior.' },
    { x: -6.2, z: 14.4, yaw: 1.9, text: 'Os deques levam ao telhado do castelo. Faltou pouco? Nico se agarra na beirada e sobe se você continuar em frente.' },
    { x: 13.6, z: 9.8, yaw: -1.7, text: 'Encoste no canhão e aperte {A} para entrar. Aperte de novo para voar até a ilha no céu.' },
    { x: -0.6, z: -9.4, yaw: 0.2, text: 'A gruta fica logo à frente. Para subir mais alto sem correr, agache com {Z} e aperte {A}.' },
    { x: 7.4, z: -10.6, yaw: 0, text: 'A bomba-rei cai com três pulos na cabeça. {B} dá soco e derruba os cogumelos.' },
    { x: -2.8, z: -0.6, yaw: 0.3, text: 'Agache correndo com {Z} e aperte {A} para o pulo longo. No ar, {Z} desce com tudo.' }
];

/** Nome dos botões A, B e Z em cada controle. */
export const BUTTONS = {
    touch: { A: 'A', B: 'B', Z: 'Z' },
    keys: { A: 'Espaço', B: 'J', Z: 'Shift' },
    pad: { A: 'A', B: 'X', Z: 'B' }
};

export const QUOTES = {
    hurt: ['Ai!', 'Nico tropeçou.', 'A ilha é traiçoeira.'],
    king: ['A bomba-rei acordou!', 'Mais um pulo na cabeça!', 'Ela vai explodir de raiva.']
};
