/* A selva inteira cabe em um byte por tela.

   Um registrador de deslocamento de 8 bits (LFSR) passa por 255 valores sem
   repetir e fecha um anel. Andar para a direita avança o registrador; para a
   esquerda, volta. Cada byte descreve a sua tela:

     bits 0-2  objeto no caminho (troncos, fogo, cobra) ou variação do tesouro
     bits 3-5  tipo de terreno
     bits 6-7  desenho das árvores
     bit  7    lado da parede no túnel

   É o mesmo princípio de Pitfall! (Atari 2600, 1982), que guardava 255 telas
   em cerca de 50 bytes de código. Aqui o anel é percorrido uma vez na carga e
   vira uma tabela, para o mapa e a bússola consultarem qualquer tela. */
export const ROOMS = 255;
const SEED = 0xC4;

export const next = b => (b << 1 | (b >> 3 ^ b >> 4 ^ b >> 5 ^ b >> 7) & 1) & 255;
export const previous = b => b >> 1 | ((b ^ b >> 4 ^ b >> 5 ^ b >> 6) & 1) << 7;
export const wrap = index => ((index % ROOMS) + ROOMS) % ROOMS;

export const TREASURES = [
    { key: 'bag', name: 'Saco de moedas', points: 2000 },
    { key: 'silver', name: 'Barra de prata', points: 3000 },
    { key: 'gold', name: 'Barra de ouro', points: 4000 },
    { key: 'ring', name: 'Anel de diamante', points: 5000 }
];

/* Deslocamentos dos troncos em relação ao primeiro (4 unidades = 1 pixel do Atari). */
const LOGS = [[0], [0, 64], [0, 128], [0, 128, 256], [0], [0, 128, 256]];
const NONE = [];

function describe(byte, index) {
    const scene = byte >> 3 & 7;
    const object = byte & 7;
    const trees = byte >> 6;
    const ladder = scene < 2;
    const croc = scene === 4;
    const treasure = scene === 5;
    const free = croc || treasure;
    return Object.freeze({
        index, byte, trees, ladder, croc,
        holes: ladder ? (scene === 1 ? 3 : 1) : 0,
        pit: ladder ? '' : scene === 3 || croc || scene === 7 ? 'water' : 'tar',
        shifting: scene > 4,
        vine: scene === 2 || scene === 3 || scene === 6 || (croc && (object & 2) > 0),
        logs: free ? NONE : LOGS[object] ?? NONE,
        rolling: !free && object < 4,
        hazard: free ? '' : object === 6 ? 'fire' : object === 7 ? 'cobra' : '',
        treasure: treasure ? object & 3 : -1,
        treasureId: treasure ? trees << 3 | object : -1,
        wall: ladder ? (byte & 128 ? 1 : -1) : 0
    });
}

export const RING = [];
for (let i = 0, byte = SEED; i < ROOMS; i++, byte = next(byte)) RING.push(describe(byte, i));

/* Tesouro mais próximo pela superfície: negativo à esquerda, positivo à direita. */
export function nearestTreasure(from, found) {
    for (let d = 0; d <= ROOMS >> 1; d++) {
        for (const side of [d, -d]) {
            const room = RING[wrap(from + side)];
            if (room.treasure >= 0 && !(found >>> room.treasureId & 1)) return side;
        }
    }
    return 0;
}
