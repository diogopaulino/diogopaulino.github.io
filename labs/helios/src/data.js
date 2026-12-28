/**
 * Catálogo do Helios. Todos os números são reais.
 *
 * - el / dot: elementos keplerianos e suas derivas por século, JPL "Approximate
 *   Positions of the Planets", Tabela 1 (eclíptica J2000, 1800–2050).
 *   Ordem: a (UA), e, i, L (longitude média), ϖ (periélio) e Ω (nodo), em graus.
 * - km (raio equatorial), flat (achatamento), mass (kg): NASA Planetary Fact Sheet.
 * - spin: polo norte (ascensão reta, declinação) e meridiano W = W0 + Wd·d,
 *   relatório do IAU WGCCRE. Wd negativo = rotação retrógrada.
 *   Vênus usa a rotação do topo das nuvens (~4,2 dias), que é o que se vê.
 * - luas: a (km), e, i (graus), período sideral (dias), L (longitude média em
 *   J2000), referidos ao equador do planeta. A Lua usa a série de orbits.js.
 *   A fase é aproximada nas galileanas e em Titã, e ilustrativa nas demais.
 * - relief: declividade máxima gravada no mapa de relevo × exagero visual.
 * - rate: índice de RATES em que a rotação do corpo fica agradável de ver.
 */
export const SUN = {
    id: 'sol', name: 'Sol', kind: 'star', km: 695700, mass: 1.98841e30, flat: 0,
    spin: [286.13, 63.87, 84.176, 14.1844], rate: 3, light: [1, 0.93, 0.82],
    note: 'Anã amarela de 4,6 bilhões de anos. Guarda 99,86% da massa de todo o sistema.',
    facts: [['Diâmetro', '1.391.400 km'], ['Superfície', '5.500 °C'], ['Núcleo', '15 milhões °C'], ['Rotação', '25 dias'], ['Gravidade', '274 m/s²'], ['Tipo', 'G2V']]
};

export const PLANETS = [
    {
        id: 'mercurio', name: 'Mercúrio', kind: 'rock', map: 'mercury', km: 2439.7, mass: 3.30103e23, flat: 0,
        el: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593],
        dot: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
        spin: [281.0103, 61.4155, 329.5469, 6.1385025], rate: 3, relief: 0.5, color: '#a59b92',
        note: 'Sem ar para guardar calor: vai de 430 °C de dia a −180 °C à noite.',
        facts: [['Diâmetro', '4.879 km'], ['Dia solar', '176 dias'], ['Ano', '88 dias'], ['Temperatura', '−180 a 430 °C'], ['Gravidade', '3,7 m/s²'], ['Luas', '0']]
    },
    {
        id: 'venus', name: 'Vênus', kind: 'gas', map: 'venus', km: 6051.8, mass: 4.86731e24, flat: 0,
        el: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255],
        dot: [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
        spin: [272.76, 67.16, 160.2, -85.7], rate: 2, color: '#e9d3a3',
        air: { beta: [2.6, 2.1, 1.3], h: 0.006, g: 0.6 }, limb: 0.86, flow: 0.02,
        note: 'O que se vê é o topo das nuvens de ácido sulfúrico. O chão fica a 465 °C, o mais quente dos planetas.',
        facts: [['Diâmetro', '12.104 km'], ['Dia solar', '117 dias'], ['Ano', '225 dias'], ['Temperatura', '465 °C'], ['Gravidade', '8,9 m/s²'], ['Luas', '0']]
    },
    {
        id: 'terra', name: 'Terra', kind: 'earth', map: 'earth', km: 6378.1, mass: 5.97217e24, flat: 0.00335,
        el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
        dot: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
        spin: [0, 90, 190.147, 360.9856235], rate: 1, relief: 0.4, color: '#7fb0e8',
        air: { beta: [2.4, 5.6, 13.4], h: 0.0042, g: 0.72 },
        note: 'O único lugar conhecido com vida. A linha do dia e as luzes da noite seguem a data do relógio.',
        facts: [['Diâmetro', '12.756 km'], ['Dia', '23 h 56 min'], ['Ano', '365,26 dias'], ['Temperatura', '15 °C em média'], ['Gravidade', '9,8 m/s²'], ['Luas', '1']],
        moons: [{ id: 'lua', name: 'Lua', map: 'moon', km: 1737.4, a: 384400, period: 27.321661, lunar: true, relief: 0.62, note: 'Mostra sempre a mesma face para a Terra. A posição segue a data do relógio, então fases e eclipses batem com o céu.' }]
    },
    {
        id: 'marte', name: 'Marte', kind: 'rock', map: 'mars', km: 3396.2, mass: 6.41691e23, flat: 0.00589,
        el: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
        dot: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
        spin: [317.68143, 52.8865, 176.63, 350.89198226], rate: 1, relief: 0.55, color: '#d98a5b',
        air: { beta: [1.5, 1.1, 0.75], h: 0.0055, g: 0.7 },
        note: 'Tem o maior vulcão do sistema, o Monte Olimpo, com 22 km de altura, e um cânion de 4.000 km.',
        facts: [['Diâmetro', '6.792 km'], ['Dia', '24 h 37 min'], ['Ano', '687 dias'], ['Temperatura', '−65 °C em média'], ['Gravidade', '3,7 m/s²'], ['Luas', '2']],
        moons: [
            { id: 'fobos', name: 'Fobos', map: 'phobos', km: 11.1, a: 9376, e: 0.0151, i: 1.08, period: 0.31891, L: 92, shape: [1.17, 0.82, 1], note: 'Batata de 27 km que cai 2 m por século. Um dia vira anel ou cratera.' },
            { id: 'deimos', name: 'Deimos', color: '#8d8073', km: 6.2, a: 23463, e: 0.0003, i: 1.79, period: 1.26244, L: 210, shape: [1.21, 0.84, 1], note: 'Tem só 15 km. Um salto forte já levaria você ao espaço.' }
        ]
    },
    {
        id: 'jupiter', name: 'Júpiter', kind: 'gas', map: 'jupiter', km: 71492, mass: 1.898125e27, flat: 0.06487,
        el: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
        dot: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
        spin: [268.056595, 64.495303, 284.95, 870.536], rate: 1, color: '#e3c7a4',
        air: { beta: [0.9, 0.85, 0.8], h: 0.004, g: 0.5 }, limb: 0.92, flow: 0.05,
        note: 'Pesa mais que o dobro de todos os outros planetas juntos. A Grande Mancha Vermelha é uma tempestade maior que a Terra.',
        facts: [['Diâmetro', '142.984 km'], ['Dia', '9 h 56 min'], ['Ano', '11,9 anos'], ['Temperatura', '−110 °C'], ['Gravidade', '24,8 m/s²'], ['Luas', 'mais de 100']],
        moons: [
            { id: 'io', name: 'Io', map: 'io', km: 1821.6, a: 421800, e: 0.0041, i: 0.04, period: 1.769138, L: 107, note: 'O mundo mais vulcânico que existe, com mais de 400 vulcões ativos.' },
            { id: 'europa', name: 'Europa', map: 'europa', km: 1560.8, a: 671100, e: 0.0094, i: 0.47, period: 3.551181, L: 176, note: 'Casca de gelo sobre um oceano com mais água que todos os mares da Terra.' },
            { id: 'ganimedes', name: 'Ganimedes', map: 'ganymede', km: 2631.2, a: 1070400, e: 0.0013, i: 0.18, period: 7.154553, L: 120, note: 'A maior lua do sistema: passa Mercúrio em tamanho e tem campo magnético próprio.' },
            { id: 'calisto', name: 'Calisto', map: 'callisto', km: 2410.3, a: 1882700, e: 0.0074, i: 0.19, period: 16.689017, L: 52, note: 'A superfície mais craterada que se conhece, quase intacta há 4 bilhões de anos.' }
        ]
    },
    {
        id: 'saturno', name: 'Saturno', kind: 'gas', map: 'saturn', km: 60268, mass: 5.68317e26, flat: 0.09796,
        el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
        dot: [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
        spin: [40.589, 83.537, 38.9, 810.7939024], rate: 1, color: '#ecd9ae',
        air: { beta: [0.8, 0.75, 0.62], h: 0.005, g: 0.5 }, limb: 0.9, flow: 0.03,
        // Do anel D interno (74.500 km) ao fim do A (140.220 km), a faixa coberta pelo mapa.
        rings: { map: 'saturn-rings', span: [1.236, 2.327] },
        note: 'Os anéis têm 280 mil km de ponta a ponta e, em geral, menos de 100 m de espessura.',
        facts: [['Diâmetro', '120.536 km'], ['Dia', '10 h 33 min'], ['Ano', '29,4 anos'], ['Temperatura', '−140 °C'], ['Gravidade', '10,4 m/s²'], ['Luas', 'mais de 280']],
        moons: [
            { id: 'encelado', name: 'Encélado', map: 'enceladus', km: 252.1, a: 238020, e: 0.0047, i: 0.01, period: 1.370218, L: 200, note: 'Jorra gêiseres de água salgada pelas rachaduras do polo sul.' },
            { id: 'reia', name: 'Reia', map: 'rhea', km: 763.8, a: 527108, e: 0.001, i: 0.35, period: 4.518212, L: 60, note: 'Bola de gelo sujo coberta de crateras, a segunda maior lua de Saturno.' },
            { id: 'tita', name: 'Titã', map: 'titan', km: 2574.7, a: 1221870, e: 0.0288, i: 0.35, period: 15.945421, L: 344, air: { beta: [7, 4.2, 1.5], h: 0.014, g: 0.6 }, note: 'A única lua com atmosfera densa, com chuva e lagos de metano. O mapa é em infravermelho, que atravessa a névoa.' }
        ]
    },
    {
        id: 'urano', name: 'Urano', kind: 'gas', map: 'uranus', km: 25559, mass: 8.68099e25, flat: 0.02293,
        el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503],
        dot: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
        spin: [257.311, -15.175, 203.81, -501.1600928], rate: 1, color: '#b9e0e4',
        air: { beta: [0.7, 1.1, 1.25], h: 0.006, g: 0.4 }, limb: 0.9,
        rings: { bands: [[41837, 0.12], [42234, 0.1], [42571, 0.12], [44718, 0.28], [45661, 0.24], [47176, 0.1], [47627, 0.16], [48300, 0.18], [51149, 0.62]], span: [1.6, 2.04], color: [0.42, 0.42, 0.44] },
        note: 'Gira deitado, com o eixo a 98°. Cada polo passa 42 anos no sol e 42 no escuro.',
        facts: [['Diâmetro', '51.118 km'], ['Dia', '17 h 14 min'], ['Ano', '84 anos'], ['Temperatura', '−195 °C'], ['Gravidade', '8,9 m/s²'], ['Luas', '29 conhecidas']],
        moons: [
            { id: 'titania', name: 'Titânia', color: '#a39a93', km: 788.4, a: 435910, e: 0.0011, i: 0.34, period: 8.706234, L: 30, note: 'A maior lua de Urano. A Voyager 2 só viu metade dela, então este relevo é ilustrativo.' },
            { id: 'oberon', name: 'Oberon', color: '#8c817b', km: 761.4, a: 583520, e: 0.0014, i: 0.06, period: 13.463234, L: 190, note: 'Escura e craterada. A Voyager 2 só viu parte dela, então este relevo é ilustrativo.' }
        ]
    },
    {
        id: 'netuno', name: 'Netuno', kind: 'gas', map: 'neptune', km: 24764, mass: 1.024092e26, flat: 0.01708,
        el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
        dot: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
        spin: [299.36, 43.46, 253.18, 536.3128492], rate: 1, color: '#9cc6e6',
        air: { beta: [0.6, 1.0, 1.4], h: 0.006, g: 0.4 }, limb: 0.9, flow: 0.04,
        note: 'O azul-marinho das fotos antigas era realce. A cor calibrada em 2024 é este azul pálido. Os ventos passam de 2.000 km/h.',
        facts: [['Diâmetro', '49.528 km'], ['Dia', '16 h 7 min'], ['Ano', '165 anos'], ['Temperatura', '−200 °C'], ['Gravidade', '11,2 m/s²'], ['Luas', '16 conhecidas']],
        moons: [{ id: 'tritao', name: 'Tritão', map: 'triton', km: 1353.4, a: 354759, e: 0.00002, i: 156.9, period: 5.876854, L: 100, note: 'Orbita na contramão: era um mundo solto que Netuno capturou.' }]
    },
    {
        id: 'plutao', name: 'Plutão', kind: 'rock', map: 'pluto', km: 1188.3, mass: 1.3025e22, flat: 0,
        el: [39.48211675, 0.24882730, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
        dot: [-0.00031596, 0.00005170, 0.00004818, 145.20780515, -0.04062942, -0.01183482],
        spin: [132.993, -6.163, 302.695, 56.3625225], rate: 2, relief: 0.5, color: '#cdb79c',
        air: { beta: [0.12, 0.22, 0.45], h: 0.012, g: 0.75 },
        note: 'O coração de gelo tem 1.600 km. O sul ainda não foi fotografado e aparece liso.',
        facts: [['Diâmetro', '2.377 km'], ['Dia', '6 d 9 h'], ['Ano', '248 anos'], ['Temperatura', '−230 °C'], ['Gravidade', '0,62 m/s²'], ['Luas', '5']],
        moons: [{ id: 'caronte', name: 'Caronte', map: 'charon', km: 606, a: 19591, e: 0, i: 0, period: 6.387222, L: 122.7, note: 'Tem metade do tamanho de Plutão. Os dois giram de frente um para o outro.' }]
    }
];

/** Velocidades do relógio, em dias simulados por segundo real. */
export const RATES = [
    { label: 'Tempo real', days: 1 / 86400 },
    { label: '10 min/s', days: 1 / 144 },
    { label: '1 h/s', days: 1 / 24 },
    { label: '1 dia/s', days: 1 },
    { label: '1 semana/s', days: 7 },
    { label: '1 mês/s', days: 30.4375 },
    { label: '1 ano/s', days: 365.25 },
    { label: '10 anos/s', days: 3652.5 }
];

/** Corpos que podem ser lançados. Massa em kg, raio em km. */
export const LAUNCH = [
    { id: 'asteroide', name: 'Asteroide', kind: 'rock', map: 'phobos', km: 250, mass: 1e20, shape: [1.18, 0.82, 1], color: '#b5a698' },
    { id: 'planeta', name: 'Terra', kind: 'earth', like: 'terra', km: 6378.1, mass: 5.97217e24, color: '#7fb0e8' },
    { id: 'gigante', name: 'Júpiter', kind: 'gas', like: 'jupiter', km: 71492, mass: 1.898125e27, color: '#e3c7a4' },
    { id: 'estrela', name: 'Estrela', kind: 'star', km: 480000, mass: 1.19e30, light: [1, 0.66, 0.36], color: '#ffb469' },
    { id: 'buraco', name: 'Buraco negro', kind: 'hole', km: 59, mass: 3.97682e31, color: '#f3c98b' }
];

/** Cenários prontos. A lógica de cada um está em main.js. */
export const WHATIF = [
    { id: 'sem-sol', name: 'Sem Sol' },
    { id: 'binaria', name: 'Dois sóis' },
    { id: 'intrusa', name: 'Estrela intrusa' },
    { id: 'colapso', name: 'Sol colapsa' }
];
