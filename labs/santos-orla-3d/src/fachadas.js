/**
 * O que se sabe de cada fachada da 1ª fila, no ponto [s, n] do prédio em orla-real.js.
 *
 * NAMES: nome do edifício no OpenStreetMap; vira o letreiro sobre a portaria.
 * LOOKS: cor e desenho. `src` diz de onde veio:
 *   'mapa' — cor ou material registrados no OpenStreetMap;
 *   'foto' — prédio identificado sem dúvida numa foto (vizinho de um marco);
 *   'ordem' — visto na foto, mas o lote foi escolhido pela ordem dos vizinhos (HIPÓTESE).
 *   `style` escolhe o tipo em torres.js; `accent` é a cor de moldura, peitoril ou painel.
 * SHOPS: comércio de térreo, do Overture Maps (confiança ≥ 0,68), com o `s` do ponto. A vitrine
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

export const LOOKS = [
    { s: 873, n: -43, h: 88, kind: 2, look: 5, tint: 0x4f7fc6, src: 'foto' },
    { s: 1270, n: -36, h: 39, kind: 1, look: 3, tint: 0xa8564c, src: 'ordem' },
    { s: 1283, n: -43, h: 36, kind: 1, look: 4, tint: 0x7fb3a0, src: 'ordem' },
    { s: 1301, n: -30, h: 30, kind: 1, look: 4, tint: 0xf2f1ec, src: 'ordem' },
    { s: 1403, n: -66, h: 102, style: 'contemporaneo', kind: 1, look: 3, tint: 0xd8cfcb, accent: 0x7a3b34, src: 'ordem' },
    { s: 3600, n: -39, h: 48, kind: 1, look: 1, tint: 0xf1f0ea, src: 'ordem' },
    { s: 3625, n: -28, h: 45, style: 'corrida', kind: 0, look: 0, tint: 0x6b5a4c, src: 'foto' },
    { s: 3655, n: -47, h: 45, kind: 0, look: 3, tint: 0xd9d6cc, src: 'foto' },
    { s: 3808, n: -42, style: 'moldura', accent: 0x4c5a86, kind: 1, look: 1, seed: 0.2, tint: 0xf6f7f8, src: 'foto' },
    { s: 3884, n: -47, kind: 1, look: 2, seed: 0.3, tint: 0xeadcc0, src: 'foto' },
    { s: 4098, n: -20, h: 33, look: 1, tint: 0x86a98a, src: 'mapa' },
    { s: 4112, n: -18, h: 33, look: 1, tint: 0x86a98a, src: 'mapa' },
    { s: 4180, n: -21, look: 1, tint: 0xa9493c, src: 'mapa' },
    { s: 4752, n: -45, kind: 1, look: 4, tint: 0xb4c1b3, src: 'foto' },
    { s: 4774, n: -47, kind: 1, look: 4, tint: 0xa9b9ab, src: 'foto' },
    // Praça das Bandeiras (foto de 2008): Atlântico Hotel e conjunto do Parque Balneário
    { s: 2384, n: -64, style: 'classico', tint: 0xf1ead6, src: 'foto' },
    { s: 2455, n: -26, style: 'parque', kind: 0, src: 'foto' },
    { s: 2488, n: -26, style: 'parque', kind: 0, src: 'ordem' },
    { s: 2519, n: -34, style: 'parque', kind: 0, src: 'ordem' },
    // canal 4 visto da areia (foto de 2007): a sequência dos dois lados do canal
    { s: 4374, n: -34, style: 'janelao', tint: 0xeef0f0, src: 'ordem' },
    { s: 4398, n: -29, h: 39, style: 'corrida', tint: 0x4a3a34, src: 'ordem' },
    { s: 4429, n: -30, style: 'brutal', tint: 0xb3b1a9, src: 'ordem' },
    { s: 4480, n: -37, style: 'alternado', tint: 0xd4e6d9, src: 'ordem' },
    { s: 4500, n: -61, style: 'central', tint: 0xdededa, accent: 0x7f9bbd, src: 'ordem' },
    { s: 4518, n: -40, style: 'moldura', tint: 0xf1e9d8, accent: 0x9b4a3d, src: 'ordem' },
    { s: 5514, n: -56, kind: 1, look: 1, tint: 0x969453, src: 'mapa' },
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
    [5496, 'Mahalo Kai', 'loja'], [5500, 'Sindicato da Cerveja', 'bar'], [5634, 'Armazém da Praia', 'bar'], [5637, 'Sub8 Coffee and Ride', 'padaria'], [5643, 'Sorvetes Rochinha', 'sorvete'], [6390, 'Comfort Hotel', 'hotel']
];
/** Letreiro de marca conhecida: [fundo, letra]. */
export const BRANDS = {
    'Pão de Açúcar': ['#0c7a3f', '#ffffff'], DIA: ['#e2001a', '#ffffff'], 'Smart Fit': ['#141414', '#ffd400'], ibis: ['#d3122a', '#ffffff'], Subway: ['#0a7a3b', '#ffd400'],
    'Cacau Show': ['#4b2314', '#f3e3c8'], 'Chiquinho Sorvetes': ['#e4002b', '#ffffff'], 'Ragazzo · Habib’s': ['#c8102e', '#ffe14d'], Objetivo: ['#00529b', '#ffffff'], 'Comfort Hotel': ['#1c4f9c', '#f6a81c'],
    'Pizza Prime': ['#b5121b', '#ffffff'], 'Pizza Crek': ['#b5121b', '#ffe14d'], 'Panobianco Academia': ['#111111', '#ff5a00']
};
