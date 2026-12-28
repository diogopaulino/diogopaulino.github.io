/**
 * config — medidas reais e escolhas de jogo.
 *
 * Mundo em metros: origem no eixo da Torre Eiffel, x para leste, z para o sul, y = altitude sobre o mar.
 */
export const TORRE = { x: 0, z: 0, chao: 33.65, topo: 33.65 + 300 };
export const AERO = { x: -5415, z: 205, chao: 43.1 };
export const BAGATELLE = { x: -3790, z: -1130, chao: 28.2 };
/** Pista do 14-Bis: 560 m de gramado sem árvores, de oeste para leste. */
export const PISTA = { x: -4080, z: -1150, proa: 100 * Math.PI / 180, comp: 560 };
/** 19/10/1901, 14h42: sol a 19,5° de altura, no rumo 227°. O céu do kit calcula o sol para a latitude de
 *  Santos; esta hora e esta declinação dão lá o mesmo ponto do céu que Paris via naquela tarde. */
export const SOL = { hora: 17.756, declinacao: -46.3 };

/** Vento de 19/10/1901: 6 m/s na altura da Torre. O livro diz sudeste, mas o próprio relato descreve desvio
 *  para a esquerda na ida e proa contra o vento na volta, o que só fecha com vento de sudoeste. */
export const VENTO = { torre: 6, alt: 300, expoente: 0.24, de: 210 };

export const NUMERO6 = {
    volume: 630, comprimento: 33, diametro: 6,
    empuxo: 647,          // N: 66 kgf medidos no ponto fixo
    cda: 8.1,             // m²: arrasto que limita o balão a 9,1 m/s com o motor cheio
    massa: 720,           // kg: a força ascensional de 690 kgf equilibrada, mais o gás
    lastro: 110,          // kg de água disponíveis
    guia: 40, guiaPeso: 0.62 // m de cabo e kg por metro
};

export const PREMIO = { limite: 30 * 60, dele: 29 * 60 + 31, ida: 9 * 60, distancia: 5500 };

/** O relógio do voo anda mais depressa que o de quem joga; perto da Torre desacelera sozinho. */
export const RITMOS = [
    { id: 'curto', nome: 'Curto', texto: 'cerca de 6 min', k: 6 },
    { id: 'medio', nome: 'Médio', texto: 'cerca de 11 min', k: 3 },
    { id: 'real', nome: 'Tempo real', texto: '30 min, como em 1901', k: 1 }
];

export const MARCOS = [
    { id: 'torre', nome: 'Torre Eiffel', x: 0, z: 0 },
    { id: 'trocadero', nome: 'Palácio do Trocadéro', x: -420, z: -385 },
    { id: 'roda', nome: 'Grande Roue', x: 395, z: 905 },
    { id: 'galeria', nome: 'Galerie des Machines', x: 745, z: 745 },
    { id: 'arco', nome: 'Arco do Triunfo', x: 45, z: -1712 },
    { id: 'invalidos', nome: 'Inválidos', x: 1325, z: 372 },
    { id: 'coracao', nome: 'Sacré-Cœur', x: 3553, z: -3155 },
    { id: 'bagatelle', nome: 'Campo de Bagatelle', x: BAGATELLE.x, z: BAGATELLE.z },
    { id: 'longchamp', nome: 'Hipódromo de Longchamp', x: -4450, z: 80 },
    { id: 'auteuil', nome: 'Hipódromo de Auteuil', x: -2780, z: 1180 },
    { id: 'aero', nome: 'Parque do Aéro-Club', x: AERO.x, z: AERO.z }
];

export const CENA = {
    high: { perto: 820, relevo: [900, 2400], arvores: 1, longe: 1, sombra: 130 },
    medium: { perto: 520, relevo: [600, 1700], arvores: 0.7, longe: 0.72, sombra: 90 },
    low: { perto: 260, relevo: [300, 1100], arvores: 0.32, longe: 0.4, sombra: 45 }
};

/** Cilindros que rasgam a seda: [x, z, raio, altura sobre o chão]. */
export const OBSTACULOS = [[-484, -390, 7, 78], [-425, -459, 7, 78], [-455, -430, 30, 52], [395, 905, 50, 102], [1325, 372, 17, 100], [45, -1712, 24, 50], [905, 830, 60, 44], [3553, -3155, 35, 80]];
