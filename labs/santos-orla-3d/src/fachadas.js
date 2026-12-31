/**
 * O que se sabe de cada fachada da 1ª fila, no ponto [s, n] do prédio em orla-real.js.
 *
 * NAMES: nome do edifício no OpenStreetMap; vira o letreiro sobre a portaria.
 * NUMBERS: número na avenida (Overture Maps, corrigido pelo addr:housenumber do OpenStreetMap de
 *   2026-12-31 e pelo endereço dos condomínios), por índice do prédio; entre dois conhecidos o valor
 *   é interpolado (ESTIMATIVA).
 * LOOKS: cor e desenho dos prédios que não têm retrato em retratos.js. `src` diz de onde veio:
 *   'mapa' — cor ou material registrados no OpenStreetMap;
 *   'foto' — prédio identificado sem dúvida numa foto (vizinho de um marco);
 *   'ordem' — visto na foto, mas o lote foi escolhido pela ordem dos vizinhos (HIPÓTESE).
 *   `style` escolhe o tipo em torres.js; `accent` é a cor de moldura, peitoril ou painel.
 * SHOPS: comércio de térreo, do Overture Maps (confiança ≥ 0,68) e, na última linha da lista, do
 * OpenStreetMap de 2026-12-31, com o `s` do ponto. A vitrine
 * fica no prédio da 1ª fila mais próximo; cor de letreiro sem marca conhecida é ESTIMATIVA.
 * Os demais prédios seguem PALETTE, com as proporções de cor contadas nas fotos da orla.
 */
/** Desenho da fachada (terceiro valor de aInfo no shader de city.js). */
export const LOOK = { plain: 0, trim: 1, panel: 2, ribbon: 3, grid: 4, curtain: 5 };

export const NAMES = [
    [334, -44, 'Enseada das Orquídeas'], [720, -61, 'Edifício Nice'], [826, -32, 'Marajoara'], [873, -43, 'Oceanic'], [929, -84, 'Universo Palace'],
    [1153, -57, 'Edifício Porto Fino'], [1403, -66, 'Unlimited Ocean Front'], [2446, -62, 'Parque Balneário Hotel'], [2455, -26, 'Parque das Hortências'], [2488, -26, 'Parque das Orquídeas'],
    [2519, -34, 'Parque das Samambaias'], [2554, -41, 'Conjunto Tertúlia'], [2572, -45, 'Conjunto Tertúlia'], [3231, -24, 'Igaratá'], [3276, -32, 'Astro'],
    [3773, -42, 'Edifício Vera Lúcia'], [3808, -42, 'Edifício Embaré'], [3884, -47, 'Edifício Lucy'], [3909, -57, 'Edifício Atlante'], [4180, -35, 'Conde do Mar'],
    [4195, -49, 'Gaivota'], [4220, -80, 'Jardim América'], [4321, -34, 'Mirage Ocean Front'], [4334, -34, 'Maembi'], [4352, -34, 'Edifício Paineiras'], [4374, -34, 'Edifício Paineiras'],
    [4429, -30, 'Edifício Marli'], [4480, -37, 'Edifício América'], [4549, -68, 'Belle Ville'], [4559, -41, 'Lagoa Dourada'], [4590, -40, 'Edifício Saint Exupéry'],
    [4752, -45, 'Edifício Ajax'], [4799, -72, 'Edifício Saint Honoré'], [4836, -35, 'Costa Blanca'], [4859, -40, 'Sete Palmeiras'], [4892, -48, 'Edifício Umuarama'],
    [5391, -69, 'L’Unique'], [5394, -40, 'Edifício Roma'], [5416, -59, 'Edifício Viena'], [5428, -59, 'Edifício Danúbio'], [5446, -64, 'Edifício Bagdá'], [5456, -43, 'Edifício Alexandria'],
    [5480, -104, 'Edifício Florença'], [5488, -85, 'Edifício Genova'], [5490, -58, 'Edifício Madrid'], [5514, -56, 'Presidente Prudente'], [5529, -60, 'Edifício Barra Linda'],
    [5547, -66, 'Edifício Âncora'], [5565, -102, 'Edifício La Guardia'], [5580, -71, 'Edifício Timão'], [5624, -74, 'Edifício Inglaterra'], [5650, -107, 'Edifício Amapá'],
    [5660, -69, 'Edifício Azul do Mar'], [6966, -31, 'Albatroz Empresarial'], [7369, -71, 'Vista Marina']
];

/** [s, índice, número], por avenida, de oeste para leste. */
export const NUMBERS = [
    [250, 294, 228], [334, 336, 200], [445, 397, 187], [455, 406, 184], [512, 429, 182], [535, 441, 180], [571, 461, 176], [606, 487, 169], [684, 523, 167], [720, 537, 163],
    [743, 544, 161], [791, 558, 156], [826, 582, 153], [929, 644, 143], [1000, 697, 136], [1039, 728, 132], [1063, 737, 129], [1074, 744, 126], [1181, 772, 118], [1196, 787, 117],
    [1283, 855, 108], [1301, 871, 106], [1324, 893, 103], [1332, 901, 102], [1364, 915, 100], [1403, 938, 94], [1442, 964, 92], [1443, 965, 91], [1499, 994, 87], [1526, 1017, 84],
    [1556, 1038, 80], [1576, 1064, 78], [1622, 1121, 76], [1689, 1168, 70], [1714, 1190, 68], [1731, 1207, 64], [1836, 1255, 61], [1914, 1323, 52], [1940, 1353, 48], [1958, 1368, 47],
    [2122, 1492, 33], [2144, 1513, 29], [2171, 1530, 26], [2222, 1570, 21], [2384, 1649, 1], [2455, 1675, 96], [2519, 1707, 92], [2554, 1718, 75], [2572, 1725, 75], [2609, 1747, 74],
    [2657, 1775, 70], [2747, 1831, 62], [2856, 1869, 54], [2898, 1887, 46], [2922, 1898, 42], [2946, 1918, 40], [3025, 1979, 36], [3076, 2011, 31], [3097, 2023, 30], [3123, 2041, 28],
    [3131, 2051, 27], [3185, 2093, 22], [3231, 2119, 14], [3276, 2138, 10], [3292, 2147, 6], [3344, 2172, 4], [3400, 2210, 2], [3405, 2214, 1], [3433, 2235, 4], [3458, 2260, 7],
    [3506, 2312, 8], [3553, 2380, 14], [3600, 2435, 15], [3625, 2452, 16], [3658, 2474, 19], [3670, 2480, 17], [3690, 2501, 22], [3750, 2537, 21], [3773, 2559, 27], [3808, 2581, 32],
    [3884, 2632, 34], [3909, 2653, 36], [3937, 2675, 37], [3970, 2721, 41], [4010, 2765, 42], [4045, 2803, 45], [4083, 2847, 46], [4106, 2864, 48], [4143, 2919, 51], [4220, 2997, 57],
    [4243, 3022, 59], [4273, 3069, 60], [4291, 3110, 62], [4334, 3167, 64], [4352, 3179, 66], [4398, 3226, 68], [4429, 3259, 70], [4480, 3278, 73], [4528, 3295, 75], [4559, 3311, 80],
    [4608, 3331, 83], [4628, 3336, 84], [4654, 3340, 85], [4688, 3367, 88], [4774, 3399, 93], [4799, 3408, 95], [4836, 3420, 97], [4892, 3441, 103], [4935, 3459, 106],
    [4944, 3464, 107], [4971, 3478, 108], [5040, 3496, 110], [5108, 3556, 114], [5115, 3561, 115], [5139, 3587, 116], [5151, 3600, 118], [5189, 3647, 119], [5205, 3662, 121],
    [5333, 3765, 131], [5394, 3845, 132], [5416, 3886, 133], [5428, 3909, 134], [5490, 3980, 138], [5514, 3994, 144], [5604, 4070, 151], [5624, 4091, 152], [5870, 4299, 167],
    [5914, 4322, 174], [6023, 4347, 180], [6072, 4349, 187], [6939, 4634, 114], [6954, 4644, 114], [6966, 4651, 115], [7053, 4705, 126], [7086, 4718, 132], [7310, 4832, 163],
    [7328, 4839, 163], [7369, 4867, 175], [7391, 4885, 175], [7417, 4890, 182], [7439, 4920, 186], [7466, 4940, 196]
];
/** Início de cada avenida da orla, em metros. */
const AVENUES = [0, 2400, 3390, 6200, 1e9];

/** Número do prédio `i` em `s`: o registrado ou a interpolação entre os vizinhos da mesma avenida. */
export function streetNumber(i, s) {
    const known = NUMBERS.find((it) => it[1] === i);
    if (known) return known[2];
    const k = AVENUES.findIndex((a) => s < a) - 1;
    const list = NUMBERS.filter((it) => it[0] >= AVENUES[k] && it[0] < AVENUES[k + 1]);
    const b = Math.max(1, list.findIndex((it) => it[0] > s) + 1 || list.length) - 1;
    const [p, q] = [list[Math.max(0, b - 1)], list[b]];
    return p === q ? p[2] : Math.max(1, Math.round(p[2] + ((q[2] - p[2]) * Math.min(1, (s - p[0]) / (q[0] - p[0] || 1)))));
}

export const LOOKS = [
    { s: 3600, n: -39, h: 48, kind: 1, look: 1, tint: 0xf1f0ea, src: 'ordem' },
    { s: 4098, n: -20, h: 33, look: 1, tint: 0x86a98a, src: 'mapa' },
    { s: 4112, n: -18, h: 33, look: 1, tint: 0x86a98a, src: 'mapa' },
    { s: 4752, n: -45, kind: 1, look: 4, tint: 0xb4c1b3, src: 'foto' },
    { s: 5547, n: -66, kind: 1, look: 1, tint: 0x969453, src: 'mapa' }
];

/** Tinta dos prédios sem registro: [cor, peso]. Contagem aproximada nas fotos da orla. */
export const PALETTE = [
    [0xf6f5f0, 20], [0xefece4, 14], [0xe6e8e8, 9], [0xf0e6d2, 9], [0xe6d3b2, 7], [0xd9c3a0, 5], [0xcfd3d3, 7], [0xb9bfc0, 5],
    [0xc9b8a0, 4], [0xa9b9a8, 4], [0xbfd3da, 3], [0x8d7f72, 3], [0x6e625a, 2], [0xa9604c, 3], [0xc98f6e, 2], [0x8f4247, 1], [0x7fa99b, 2]
];

export const SHOPS = [
    [373, 'Kuka Fresca', 'bar'], [398, 'Empório José Menino', 'padaria'], [438, 'DIA', 'mercado'], [480, 'Hotel Imperador', 'hotel'], [511, 'Pão de Açúcar', 'mercado'], [532, 'Elevado Surf Point', 'loja'],
    [637, 'Essencial Clube', 'servico'], [681, 'Heróis Burger', 'comida'], [732, 'Esquina da Esfiha', 'comida'], [814, 'Aki Perto', 'comida'], [910, 'Fast Açaí', 'sorvete'], [927, 'Biro Muscle', 'loja'],
    [929, 'Smart Fit', 'servico'], [932, 'Belas & Belos', 'loja'], [937, 'Casa Damasco', 'comida'], [941, 'Lojas Minas', 'loja'], [1027, 'Hotel Paulista Praia', 'hotel'], [1046, 'Piratas Bar', 'bar'],
    [1058, 'Restaurante Arpoador', 'comida'], [1066, 'Sorveteria Itanhaém', 'sorvete'], [1077, 'Buteco das Patroas', 'bar'], [1419, 'Pão de Açúcar', 'mercado'], [1443, 'Restaurante Olímpia', 'comida'],
    [1447, 'Girassol Panificadora', 'padaria'], [1453, 'Pizza Prime', 'comida'], [1474, 'Boteco Burgman', 'bar'], [1736, 'La Fiesta', 'comida'], [1760, 'Batata San', 'comida'], [1913, 'Sorveteria Bariloche', 'sorvete'],
    [1951, 'Gelateria Borelli', 'sorvete'], [2004, 'Acqua Lavanderia', 'servico'], [2041, 'Turbi Nados', 'sorvete'], [2065, 'Hotel Gonzaga', 'hotel'], [2158, 'Pankeka da Praia', 'comida'], [2162, 'Preciosa Stones', 'loja'],
    [2166, 'Chiquinho Sorvetes', 'sorvete'], [2170, 'Ragazzo · Habib’s', 'comida'], [2177, 'Comeia Jeans', 'loja'], [2188, 'Barraco Moda Praia', 'loja'], [2252, 'Cláudia Passos', 'loja'], [2321, 'Maré Mansa', 'comida'],
    [2405, 'Atlântico Hotel', 'hotel'], [2555, 'Point Santista', 'bar'], [2558, 'Pastel do Trevo', 'comida'], [2572, 'Kitchens', 'loja'], [2804, 'Corner of Chopp', 'bar'], [2809, 'Chopp Santista', 'bar'],
    [2846, 'ibis', 'hotel'], [3013, 'Confeitaria Joinville', 'padaria'], [3023, 'Padaria Santo Recanto', 'padaria'], [3097, 'Moby Dick', 'bar'], [3203, 'Panobianco Academia', 'servico'], [3384, 'Galeria Boqueirão', 'loja'],
    [3416, 'Na Moral Sushi', 'comida'], [3427, 'Pizzaria Dom Vitti', 'comida'], [3437, 'Botiquim Santa Teresa', 'bar'], [3442, 'GJ Molduraria', 'loja'], [3446, 'Aloha Beach Bar', 'bar'], [3452, 'Tabacaria Nostro Fumo', 'loja'],
    [3686, 'Forneria Calixto', 'comida'], [3765, 'FAN Travel', 'servico'], [3777, 'Giraud Studio Hair', 'servico'], [3779, 'Santubas 013', 'comida'], [3788, 'Aloha 013 Açaí', 'sorvete'], [3824, 'Jhonys', 'comida'],
    [4000, 'Objetivo', 'servico'], [4050, 'Pão de Açúcar', 'mercado'], [4134, 'Maré Alta Adega', 'bar'], [4339, 'SummerDrinks', 'bar'], [4401, 'Vista ao Mar', 'comida'], [4405, 'Rei da Paelha', 'comida'],
    [4425, 'Buffet Maison Royale', 'comida'], [4487, 'Botiquim Santa Teresa', 'bar'], [4568, 'Cacau Show', 'sorvete'], [4632, 'Buffet Boulevard', 'comida'], [4640, 'Studio 84', 'servico'], [4650, 'Chopp Ashby', 'bar'],
    [4662, 'Praia Grill', 'comida'], [4679, 'Beach Petshop', 'loja'], [4690, 'Sorveteria Rochinha', 'sorvete'], [4694, 'Pizza Crek', 'comida'], [4895, 'Padaria Luxor', 'padaria'], [4897, 'Kalifa Pizza Bar', 'comida'],
    [5149, 'Brunella', 'sorvete'], [5183, 'Santa Felicidade', 'comida'], [5200, 'Subway', 'comida'], [5282, 'Açaí da Barra', 'sorvete'], [5452, 'Lanchonete Costa', 'comida'], [5488, 'Chiquinho Sorvetes', 'sorvete'],
    [5496, 'Mahalo Kai', 'loja'], [5500, 'Sindicato da Cerveja', 'bar'], [5634, 'Armazém da Praia', 'bar'], [5637, 'Sub8 Coffee and Ride', 'padaria'], [5643, 'Sorvetes Rochinha', 'sorvete'], [6390, 'Comfort Hotel', 'hotel'],
    [255, 'Seu Coxinha', 'comida'], [2278, 'Caixa', 'servico'], [5179, 'Baraçai', 'comida'], [5322, 'Drogaleste', 'servico'], [6453, 'Capitães Gastronomia', 'comida'], [6590, 'Hiná Fish & Lounge', 'comida'], [6728, 'J. Garcia Restaurante', 'comida'], [6939, 'Itaú', 'servico'], [7454, 'Banco do Brasil', 'servico'], [7483, 'American Ciclo', 'loja']
];
/** Letreiro de marca conhecida: [fundo, letra]. */
export const BRANDS = {
    'Pão de Açúcar': ['#0c7a3f', '#ffffff'], DIA: ['#e2001a', '#ffffff'], 'Smart Fit': ['#141414', '#ffd400'], ibis: ['#d3122a', '#ffffff'], Subway: ['#0a7a3b', '#ffd400'],
    'Cacau Show': ['#4b2314', '#f3e3c8'], 'Chiquinho Sorvetes': ['#e4002b', '#ffffff'], 'Ragazzo · Habib’s': ['#c8102e', '#ffe14d'], Objetivo: ['#00529b', '#ffffff'], 'Comfort Hotel': ['#1c4f9c', '#f6a81c'],
    'Pizza Prime': ['#b5121b', '#ffffff'], 'Pizza Crek': ['#b5121b', '#ffe14d'], 'Panobianco Academia': ['#111111', '#ff5a00'], Caixa: ['#0066b3', '#ffffff'], 'Itaú': ['#ec7000', '#ffffff'], 'Banco do Brasil': ['#fbdf00', '#1f3f93']
};
