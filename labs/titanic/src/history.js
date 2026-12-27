/**
 * history — cronologia, rota, botes e cinemática do naufrágio.
 *
 * Tempo: `T` em segundos desde 10/04/1912 12:00, hora de bordo. A hora de bordo era atrasada
 * todas as noites; aqui o atraso total entre Southampton e o local do naufrágio (GMT − 2 h 58 min)
 * é distribuído de forma linear na conversão para GMT, usada só para o céu.
 *
 * Fontes: rota e meios-dias dos inquéritos americano e britânico; horários dos botes de
 * Bill Wormstedt, Tad Fitch e George Behe / Samuel Halpern; destroço em 41°43,5′N 49°56,8′O (Ballard, 1985).
 * Horários de lançamento são estimativas: divergem em alguns minutos entre autores.
 */
export const H = 3600;
const D = 24 * H;
/** at(dia de abril, hora, minuto, segundo) → T */
export const at = (d, h, m = 0, s = 0) => (d - 10) * D + (h - 12) * H + m * 60 + s;

export const T_HIT = at(14, 23, 40);
export const T_LIGHTS = at(15, 2, 17, 45);
export const T_BREAK = at(15, 2, 18, 0);
export const T_SINK = at(15, 2, 20, 0);
export const T_END = at(15, 6, 10);

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);
/** Interpolação suave por chaves [t, v]. */
export function keys(list, t) {
    if (t <= list[0][0]) return list[0][1];
    for (let i = 1; i < list.length; i++) {
        if (t <= list[i][0]) {
            const [a, va] = list[i - 1];
            const [b, vb] = list[i];
            return va + (vb - va) * smooth((t - a) / (b - a));
        }
    }
    return list[list.length - 1][1];
}

/** [T, lat, lon] — partida, escalas, posições de meio-dia, "Corner" e colisão. */
export const ROUTE = [
    [at(10, 12, 0), 50.896, -1.396], [at(10, 13, 0), 50.82, -1.31], [at(10, 14, 0), 50.72, -1.0], [at(10, 15, 20), 50.55, -0.92], [at(10, 18, 35), 49.67, -1.6],
    [at(10, 20, 10), 49.67, -1.6], [at(10, 22, 30), 50.0, -2.6], [at(11, 3, 0), 49.95, -5.3], [at(11, 7, 0), 50.7, -6.9], [at(11, 11, 30), 51.8, -8.25],
    [at(11, 13, 30), 51.8, -8.25], [at(11, 16, 30), 51.25, -9.7], [at(12, 12, 0), 50.1, -20.72], [at(13, 12, 0), 47.37, -33.17], [at(14, 12, 0), 43.03, -44.52],
    [at(14, 17, 50), 42.0, -47.0], [T_HIT, 41.763, -49.915], [T_SINK, 41.7255, -49.9469], [T_END, 41.71, -49.95]
];
export const WRECK = { lat: 41.7255, lon: -49.9469, depth: 3800 };

export const PLACES = [
    { name: 'Southampton', lat: 50.896, lon: -1.396, d: '10 abr 12:00' }, { name: 'Cherbourg', lat: 49.65, lon: -1.62, d: '10 abr 18:35' }, { name: 'Queenstown', lat: 51.85, lon: -8.29, d: '11 abr 11:30' },
    { name: 'Colisão e naufrágio', lat: 41.7255, lon: -49.9469, d: '14–15 abr', wreck: true }, { name: 'Nova York', lat: 40.7, lon: -74.0, d: 'chegada prevista 17 abr', ghost: true }
];

const R = Math.PI / 180;
export function distNm(a, b) {
    const s = Math.sin((b[0] - a[0]) * R / 2) ** 2 + Math.cos(a[0] * R) * Math.cos(b[0] * R) * Math.sin((b[1] - a[1]) * R / 2) ** 2;
    return 2 * Math.asin(Math.sqrt(s)) * 3440.065;
}
export function bearing(a, b) {
    const dl = (b[1] - a[1]) * R;
    const y = Math.sin(dl) * Math.cos(b[0] * R);
    const x = Math.cos(a[0] * R) * Math.sin(b[0] * R) - Math.sin(a[0] * R) * Math.cos(b[0] * R) * Math.cos(dl);
    return (Math.atan2(y, x) / R + 360) % 360;
}
const LEG = ROUTE.map((p, i) => (i ? distNm(ROUTE[i - 1].slice(1), p.slice(1)) : 0));
const CUM = LEG.reduce((o, v) => { o.push((o[o.length - 1] ?? 0) + v); return o; }, []);

export function navigate(T) {
    let i = 1;
    while (i < ROUTE.length - 1 && T > ROUTE[i][0]) i++;
    const a = ROUTE[i - 1];
    const b = ROUTE[i];
    const f = clamp((T - a[0]) / (b[0] - a[0]));
    const lat = a[1] + (b[1] - a[1]) * f;
    const lon = a[2] + (b[2] - a[2]) * f;
    let kn = LEG[i] / ((b[0] - a[0]) / H);
    if (T > T_HIT) kn = keys([[T_HIT, 20.5], [T_HIT + 180, 6], [T_HIT + 600, 5], [T_HIT + 900, 0]], T);
    else if (T > at(14, 17, 50)) kn = keys([[at(14, 17, 50), 21.5], [at(14, 22, 0), 22.5], [T_HIT - 40, 22.5], [T_HIT, 20.5]], T);
    let hd = bearing(a.slice(1), b.slice(1));
    if (LEG[i] < .1 || T > T_HIT) hd = T > T_HIT ? 266 : bearing(ROUTE[Math.max(0, i - 2)].slice(1), a.slice(1));
    return { lat, lon, kn, heading: hd, nm: CUM[i - 1] + LEG[i] * f, leg: i };
}

/** Nível de embarque: `kn` real do trecho serve para esteira; parado nas escalas. */
export const EVENTS = [
    [at(10, 12, 0), 'Partida de Southampton', 'O Titanic larga do Berço 44. A sucção dos hélices arrebenta as amarras do New York, que passa a cerca de um metro do casco.'],
    [at(10, 18, 35), 'Cherbourg, França', 'Os tenders Nomadic e Traffic levam 274 passageiros a bordo, entre eles John Jacob Astor e Margaret Brown.'],
    [at(10, 20, 10), 'Rumo à Irlanda', 'O navio deixa Cherbourg com todas as luzes acesas.'],
    [at(11, 11, 30), 'Queenstown, Irlanda', 'Última escala. Embarcam 123 passageiros; o padre Francis Browne desembarca com as fotos que ficaram para a história.'],
    [at(11, 13, 30), 'Oceano Atlântico', 'Última terra à vista. A bordo, cerca de 2.208 pessoas e 20 botes para 1.178.'],
    [at(12, 12, 0), 'Meio-dia, 12 de abril', '484 milhas percorridas. Chegam os primeiros avisos de gelo pelo rádio.'],
    [at(13, 12, 0), 'Meio-dia, 13 de abril', '519 milhas em um dia. O incêndio no carvão da Sala de Caldeiras 5 é finalmente apagado.'],
    [at(14, 12, 0), 'Meio-dia, 14 de abril', '546 milhas, o melhor dia da viagem. O exercício de botes do domingo não acontece.'],
    [at(14, 17, 50), 'A virada', 'Em 42°N 47°O o navio guina para o rumo 266°, direto para o campo de gelo. A temperatura despenca.'],
    [at(14, 21, 40), 'Aviso do Mesaba', '"Gelo compacto e grande número de icebergs." A mensagem não chega à ponte.'],
    [at(14, 23, 0), 'Californian', '"Estamos parados, cercados de gelo." Phillips responde: "Cale-se, estou trabalhando com Cape Race."'],
    [T_HIT - 37, '"Iceberg bem à frente!"', 'Do cesto da gávea, Frederick Fleet toca o sino três vezes e telefona para a ponte. Murdoch manda guinar.'],
    [T_HIT, 'Colisão, 23:40', 'O gelo raspa boreste por menos de dez segundos e abre as costuras de seis compartimentos. O navio foi feito para flutuar com quatro inundados.'],
    [at(14, 23, 50), 'Máquinas paradas', 'Vapor ruge pelos escapes das chaminés. A água sobe 4 metros na proa em dez minutos.'],
    [at(15, 0, 5), 'Botes descobertos', 'O capitão Smith manda preparar os botes. Thomas Andrews dá ao navio uma hora e meia, no máximo duas.'],
    [at(15, 0, 15), 'CQD', 'Phillips transmite o primeiro pedido de socorro. O Carpathia, a 58 milhas, muda o rumo.'],
    [at(15, 0, 45), 'Primeiro bote e foguetes', 'O bote 7 desce com 28 pessoas em 65 lugares. Sobe o primeiro de oito foguetes brancos.'],
    [at(15, 1, 15), 'A proa some', 'O nome na proa encosta na água. A orquestra continua tocando.'],
    [at(15, 1, 30), 'Pânico no Convés dos Botes', 'O oficial Lowe dispara para o alto ao baixar o bote 14.'],
    [at(15, 1, 50), 'Botes 4 e 10', 'O navio aderna para bombordo; abre-se um vão entre o convés e os botes.'],
    [at(15, 2, 5), 'Último bote', 'O desmontável D parte com cerca de 20 pessoas. Mais de 1.500 continuam a bordo.'],
    [at(15, 2, 15), 'O mar chega à ponte', 'Uma onda varre o Convés dos Botes. A primeira chaminé cai. Os desmontáveis A e B são levados pela água.'],
    [T_BREAK, 'O navio se parte', 'As luzes piscam e se apagam. O casco rompe entre a segunda e a terceira chaminés.'],
    [T_SINK, '02:20', 'A popa afunda. A água está a 2 °C negativos. Cerca de 1.496 pessoas morrem.'],
    [at(15, 4, 0), 'Carpathia', 'Os botes são recolhidos entre 4:10 e 8:30. São 712 sobreviventes.']
];

/** Botes: n, lado (+1 bombordo), lançamento, ocupantes estimados. */
const L = (n, side, h, m, p) => ({ n, side, t: at(15, h, m), people: p });
export const BOATS = [
    L('7', -1, 0, 45, 28), L('5', -1, 0, 50, 36), L('6', 1, 0, 55, 24), L('3', -1, 1, 0, 32), L('8', 1, 1, 10, 27), L('1', -1, 1, 10, 12), L('16', 1, 1, 25, 53), L('14', 1, 1, 30, 40), L('9', -1, 1, 30, 40),
    L('12', 1, 1, 33, 41), L('11', -1, 1, 35, 50), L('13', -1, 1, 43, 55), L('15', -1, 1, 45, 66), L('2', 1, 1, 45, 18), L('10', 1, 1, 50, 57), L('4', 1, 1, 50, 34), L('C', -1, 2, 0, 43), L('D', 1, 2, 5, 20), L('B', 1, 2, 15, 28), L('A', -1, 2, 15, 13)
];
/** Estação longitudinal (m a partir da proa) dos turcos de cada par ímpar/par. */
export const STATION = { 1: 68.6, 3: 79.2, 5: 89.5, 7: 100.3, 9: 168.3, 11: 178.5, 13: 188.6, 15: 198.7 };
export const boatStation = (n) => (isNaN(+n) ? (n === 'C' || n === 'D' ? 68.6 : 63.5) : STATION[+n % 2 ? +n : +n - 1]);

export const ROCKETS = [47, 54, 61, 68, 76, 84, 92, 100].map((m) => at(15, 0, m));

/** Atitude do casco inteiro: trim (proa para baixo) e adernamento (+ boreste) em graus, imersão extra em metros. */
export function attitude(T) {
    const m = (T - T_HIT) / 60;
    if (m <= 0) return { trim: 0, list: T > T_HIT - 25 ? 2.5 * Math.sin(clamp((T - T_HIT + 25) / 25) * Math.PI) : 0, heave: 0 };
    return {
        trim: keys([[0, 0], [10, 1.2], [25, 2.4], [60, 4.4], [95, 5.1], [115, 5.9], [130, 7], [145, 9], [152, 11], [155, 13.5], [156.7, 18], [158, 23]], m),
        list: keys([[0, 0], [5, 5], [25, 4], [60, 2.2], [85, -1.5], [115, -6], [132, -9.5], [148, -8], [155, -4], [158, -1.5]], m),
        heave: -keys([[0, 0], [30, .5], [60, 1], [95, 1.9], [130, 2.8], [150, 3.6], [155, 2.4], [158, 2]], m)
    };
}

/** Quebra: poses das duas secções em torno da dobradiça (quilha, s = 141 m). t em segundos após a quebra. */
export function breakPose(t) {
    return {
        bow: { trim: keys([[0, 23], [8, 25], [22, 34], [45, 46]], t), drop: keys([[0, 0], [6, 1.5], [14, 11], [28, 46], [48, 120]], t) },
        stern: {
            trim: keys([[0, 23], [9, 9], [18, 3.5], [30, 5], [52, 14], [74, 40], [92, 68], [106, 80], [122, 83]], t),
            drop: keys([[0, 0], [9, .5], [18, 2.5], [40, 8], [60, 18], [80, 38], [96, 66], [110, 98], [122, 142]], t),
            yaw: keys([[0, 0], [40, 4], [80, 38], [122, 85]], t),
            list: keys([[0, -1.5], [25, -9], [60, -14], [95, -4], [122, 0]], t)
        }
    };
}

/** Luz elétrica de bordo: 1 = normal; avermelha e pisca no fim. */
export function power(T) {
    if (T < T_LIGHTS - 60) return T > at(15, 1, 40) ? 1 - .35 * clamp((T - at(15, 1, 40)) / 2200) : 1;
    if (T > T_BREAK + 1) return 0;
    const s = T - T_LIGHTS;
    if (s < 0) return .6;
    return s < .7 ? .05 : s < 3.2 ? .55 : s < 3.8 ? 0 : s < 6 ? .4 : 0;
}

const MONTH = ['jan', 'fev', 'mar', 'abr'];
export function clock(T) {
    const s = Math.floor(T) + 12 * H;
    const d = 10 + Math.floor(s / D);
    const r = ((s % D) + D) % D;
    const p = (v) => String(v).padStart(2, '0');
    return { date: `${d} de abril de 1912`, short: `${d} ${MONTH[3]}`, time: `${p(Math.floor(r / H))}:${p(Math.floor(r / 60) % 60)}:${p(r % 60)}`, hour: r / H, day: d };
}

/** Posição do Sol e tempo sideral para a posição do navio (aprox. de baixa precisão, erro < 0,3°). */
export function astro(T, lat, lon) {
    const f = clamp(T / T_HIT);
    const gmt = T + 12 * H + f * (2 * H + 58 * 60);

    const jd = 2419502.5 + (gmt / D);
    const d = jd - 2451545;
    const g = (357.529 + .98560028 * d) * R;
    const q = 280.459 + .98564736 * d;
    const l = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R;
    const e = (23.439 - 3.6e-7 * d) * R;
    const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
    const dec = Math.asin(Math.sin(e) * Math.sin(l));
    const lst = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * R;
    const ha = lst - ra;
    const el = Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(ha));
    const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat * R) - Math.sin(lat * R) * Math.cos(ha));
    return { el, az, lst };
}

export const CHAPTERS = [
    { id: 'partida', T: at(10, 12, 0), label: 'Southampton', sub: '10 abr, 12:00' },
    { id: 'cherbourg', T: at(10, 18, 40), label: 'Cherbourg', sub: '10 abr, 18:35' },
    { id: 'queenstown', T: at(11, 11, 40), label: 'Queenstown', sub: '11 abr, 11:30' },
    { id: 'atlantico', T: at(12, 9, 0), label: 'Atlântico Norte', sub: '12 a 14 abr' },
    { id: 'noite', T: at(14, 22, 30), label: 'Noite sem lua', sub: '14 abr, 22:30' },
    { id: 'colisao', T: T_HIT - 60, label: 'O iceberg', sub: '14 abr, 23:40' },
    { id: 'botes', T: at(15, 0, 42), label: 'Os botes', sub: '15 abr, 00:45' },
    { id: 'proa', T: at(15, 1, 28), label: 'A proa afunda', sub: '15 abr, 01:30' },
    { id: 'ponte', T: at(15, 2, 13), label: 'O mar chega à ponte', sub: '15 abr, 02:15' },
    { id: 'quebra', T: T_LIGHTS - 12, label: 'Partido ao meio', sub: '15 abr, 02:18' },
    { id: 'resgate', T: at(15, 5, 38), label: 'Amanhecer', sub: '15 abr, 05:38' }
];

/** Ritmo do modo "Filme": acelera a travessia e volta ao tempo real nos momentos decisivos. */
export function filmRate(T) {
    const near = (a, b) => T >= a && T < b;
    if (near(at(10, 12, 0), at(10, 12, 12))) return 40;
    if (near(at(10, 18, 30), at(10, 20, 20)) || near(at(11, 11, 20), at(11, 13, 50))) return 500;
    if (near(at(14, 22, 20), T_HIT - 50)) return T > T_HIT - 240 ? 30 : 400;
    if (near(T_HIT - 50, T_HIT + 25)) return 1.6;
    if (near(T_HIT + 25, at(15, 0, 42))) return 180;
    if (near(at(15, 0, 42), at(15, 1, 2))) return 40;
    if (near(at(15, 1, 2), at(15, 2, 12))) return 100;
    if (near(at(15, 2, 12), T_LIGHTS - 8)) return 12;
    if (near(T_LIGHTS - 8, T_SINK + 12)) return 1.8;
    if (T >= T_SINK + 12) return T < at(15, 2, 30) ? 30 : 320;
    return 5200;
}
