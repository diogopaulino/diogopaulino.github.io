/**
 * nights — a noite do naufrágio em cada cômodo: quando a água entra, até onde sobe e o que acontece ali.
 *
 * O cômodo é um ponto do navio (s = metros a partir da proa, x a bombordo, h = piso sobre a quilha). A pose do casco em T
 * (attitude e breakPose, as mesmas da cena externa) dá a inclinação e a profundidade do mar sobre aquele piso:
 *   y(mundo) = (x·sen l + y·cos l)·cos t − z·sen t + levantamento      profundidade = −y(mundo)
 * com t = trim (proa para baixo) e l = adernamento. Nível da água lá dentro, medido na vertical a partir do piso no centro do cômodo:
 *   `keys`  compartimentos fechados do fundo, por testemunhos: [T, metros]
 *   `lag`   cômodos que se comunicam com o mar: profundidade externa menos um atraso, em metros, que some quando o casco se parte
 * Horas e níveis sem testemunho são estimativas da simulação (fontes.md).
 */
import { at, attitude, breakPose, keys, T_HIT, T_BREAK, T_LIGHTS } from './history.js?v=8';

const RAD = Math.PI / 180;
const MID = 134.53;
const WATERLINE = 10.54;                                                      // calado: quilha até a linha d'água
const HINGE = [-10.4, MID - 141];                                             // y e z da dobradiça da quebra (ship.js)
export const DRY = -99;
export const WATER = { dry: 'seco', wet: 'água no piso', deep: 'água na cintura', under: 'submerso' };

/**
 * bow: para que lado do cômodo fica a proa. top: altura do teto. half: meia-medida na direção da proa. from/to: trecho que vale assistir.
 * view: [x, z, giro] de quem chega à noite: lado alto do cômodo, de frente para onde a água entra.
 * wood: lambri escuro, que some quando a luz apaga.
 * cards: [T, título, texto]. Portas (doors) e vidros (panes) que cedem: hora em que o mar os vence.
 */
export const NIGHTS = {
    boiler: {
        s: 66, x: 0, h: 1.6, bow: '-z', top: 6.6, half: 7, from: T_HIT - 24, to: at(15, 0, 22),
        keys: [[T_HIT, 0], [T_HIT + 60, .35], [T_HIT + 240, 1.2], [T_HIT + 600, 2.45], [at(15, 0, 5), 4.4], [at(15, 0, 20), 6.9]],
        cards: [
            [T_HIT - 24, 'Sala de Caldeiras 6', 'O foguista-líder Frederick Barrett conversa com o engenheiro James Hesketh. Falta menos de meio minuto para a batida.'],
            [T_HIT, 'O mar entra', 'A luz vermelha manda parar as máquinas. No mesmo instante a água jorra por boreste, uns sessenta centímetros acima do piso.'],
            [T_HIT + 28, 'As portas estanques descem', 'Barrett e Hesketh passam para a sala vizinha pouco antes de a porta fechar.'],
            [T_HIT + 600, 'Dez minutos depois', 'Barrett volta pela escada de escape e encontra mais de dois metros de água sobre o piso.'],
            [at(15, 0, 5), 'Sala perdida', 'As bombas não dão conta. Na sala ao lado, os foguistas apagam as fornalhas.']
        ]
    },
    mail: {
        s: 52, x: 0, h: 9.3, bow: '+z', top: 2.6, half: 5.5, from: at(14, 23, 53), to: at(15, 0, 34),
        keys: [[at(14, 23, 58), -.3], [at(15, 0, 3), .08], [at(15, 0, 12), .75], [at(15, 0, 20), 1.45], [at(15, 0, 32), 3]],
        doors: [['scotland', .55]],
        cards: [
            [at(14, 23, 53), 'Sala do Correio', 'O depósito de malas, um andar abaixo, já está alagado. O funcionário John Smith sobe para avisar a ponte.'],
            [at(15, 0, 3), 'A água chega ao piso', 'O oficial Joseph Boxhall desce para ver e encontra sacos de correio boiando.'],
            [at(15, 0, 12), 'Duzentos sacos', 'Os cinco funcionários tentam levar para cima as cartas registradas. Nenhum deles sobrevive.'],
            [at(15, 0, 30), 'Debaixo d’água', 'Menos de uma hora depois da batida, a sala do correio está submersa.']
        ]
    },
    third: {
        s: 45, x: -5, h: 11.8, bow: '+z', top: 2.3, half: 2, from: at(15, 0, 4), to: at(15, 0, 42),
        keys: [[at(15, 0, 6), 0], [at(15, 0, 14), .12], [at(15, 0, 24), .8], [at(15, 0, 40), 2.7]],
        doors: [['scotland', .6]],
        cards: [
            [at(15, 0, 4), 'Cabine na proa', 'Homens solteiros da terceira classe dormem aqui. O gelo caiu no convés logo acima.'],
            [at(15, 0, 9), 'O chão molhado', 'Daniel Buckley contou que pulou do beliche e pisou na água. Os companheiros riram: “Volte para a cama, você não está mais na Irlanda”.'],
            [at(15, 0, 20), 'Só o que dava para carregar', 'Quem dormia na proa pegou as malas e seguiu pelo corredor da tripulação, em direção à popa.']
        ]
    },
    pool: {
        s: 83, x: -9, h: 11.8, bow: '+z', view: [1.6, -5.2, -.15], top: 3, half: 7.5, from: at(15, 0, 22), to: at(15, 1, 20), full: -.3,
        keys: [[T_HIT, -.3], [at(15, 0, 34), -.3], [at(15, 0, 48), .4], [at(15, 1, 2), 1.5], [at(15, 1, 18), 3.6]],
        doors: [['reception', .7], ['turkish', .9]],
        cards: [
            [at(15, 0, 22), 'A piscina pende', 'A proa já baixou mais de três graus. A água escorre para um lado e passa da borda.'],
            [at(15, 0, 42), 'De compartimento em compartimento', 'As paredes estanques não são fechadas por cima. Cheia a Sala 6, o mar chega à piscina, vários andares acima.'],
            [at(15, 1, 2), 'Mais de um metro de água', 'Lá fora, o quarto bote acaba de descer com menos da metade dos lugares ocupados.']
        ]
    },
    scotland: {
        s: 100, x: 6, h: 14.5, bow: '+z', top: 2.4, half: 12, from: at(15, 0, 48), to: at(15, 1, 46), lag: .75,
        doors: [['third', .35], ['reception', .9], ['second', .8], ['mail', .7], ['engine', 1]],
        cards: [
            [at(15, 0, 48), 'Scotland Road', 'Passageiros da terceira classe levam as malas da proa para a popa. O piso já desce em direção à proa.'],
            [at(15, 0, 58), 'Água no Convés E', 'O mar aparece na ponta do corredor e avança pelo piso.'],
            [at(15, 1, 14), 'As portas cedem', 'A água empurra as portas das cabines e arrasta o que ficou no caminho.'],
            [at(15, 1, 41), 'Até o teto', 'O corredor que ligava a proa à popa está fechado pelo mar.']
        ]
    },
    turkish: {
        s: 100, x: -9, h: 11.8, bow: '-x', top: 2.8, half: 6, from: at(15, 1, 0), to: at(15, 1, 46),
        keys: [[at(15, 1, 8), 0], [at(15, 1, 17), .35], [at(15, 1, 28), 1.3], [at(15, 1, 44), 3.4]],
        doors: [['pool', .3], ['reception', 1]],
        cards: [
            [at(15, 1, 0), 'Banho Turco vazio', 'O comissário Joseph Wheat ajudou a fechar à mão as portas estanques deste convés.'],
            [at(15, 1, 10), 'A sala 5 se perde', 'Barrett viu uma onda de água invadir a Sala de Caldeiras 5 e subiu correndo. O mar vem atrás.'],
            [at(15, 1, 28), 'Azulejos no escuro', 'Os azulejos resistiram. Em 2005, uma câmera filmou boa parte deles ainda na parede.']
        ]
    },
    reception: {
        s: 101.5, x: 0, h: 17.6, bow: '+z', top: 3.2, half: 6.8, from: at(15, 1, 38), to: at(15, 2, 15, 30), lag: .1,
        doors: [['suite', .7], ['scotland', .25], ['dining', .8]],
        cards: [
            [at(15, 1, 38), 'Sala de Recepção', 'A orquestra tocou aqui depois do jantar. Agora o salão está vazio e o piso desce para a proa.'],
            [at(15, 1, 48), 'O mar no tapete', 'A água sobe pela escadaria e alcança o Convés D.'],
            [at(15, 2, 0), 'Cadeiras à deriva', 'O vime boia. As luzes seguem acesas porque os engenheiros não largaram os dínamos.']
        ]
    },
    dining: {
        s: 121.5, x: 0, h: 17.6, bow: '+z', view: [-1, -7, .06], top: 3.2, half: 12.5, from: at(15, 1, 52), to: T_BREAK + 14, lag: .1,
        doors: [['reception', .1]],
        cards: [
            [at(15, 1, 52), 'Salão de Jantar', 'Cabiam 554 pessoas aqui. Não há mais ninguém.'],
            [at(15, 2, 2), 'A água vem da proa', 'O mar passa pela porta da recepção e avança entre as mesas.'],
            [at(15, 2, 14), 'Tudo escorrega', 'A popa sai da água e o piso inclina cada vez mais depressa.'],
            [T_LIGHTS, 'As luzes se apagam', 'Piscam uma vez e não voltam mais.']
        ]
    },
    bridge: {
        s: 60.5, x: 0, h: 28.9, bow: '+z', top: 2.4, half: 2.7, from: at(15, 2, 5), to: at(15, 2, 16, 30), lag: 0,
        panes: 1.25, doors: [['deck', .3], ['marconi', .8], ['staircase', .8]],
        cards: [
            [at(15, 2, 5), 'Ponte de comando', 'O capitão Smith libera a tripulação. O mar está a três metros deste piso.'],
            [at(15, 2, 13), 'O mar chega à ponte', 'A água passa pela porta e bate nas janelas da casa do leme.'],
            [at(15, 2, 15), 'As janelas cedem', 'Do lado de fora, a primeira chaminé está prestes a cair.']
        ]
    },
    marconi: {
        s: 88.7, x: 3, h: 28.9, bow: '+z', top: 2.4, half: 2.4, from: at(15, 2, 3), to: T_BREAK + 6, lag: 0,
        doors: [['bridge', .2], ['staircase', .8]],
        cards: [
            [at(15, 2, 3), 'Sala Marconi', 'Smith dispensa os dois operadores. Phillips continua transmitindo.'],
            [at(15, 2, 16, 15), 'Últimos sinais', 'Harold Bride contou que a água já entrava na cabine quando os dois saíram.'],
            [T_LIGHTS, 'Sem energia', 'O sinal do Titanic some de vez.']
        ]
    },
    staircase: {
        s: 100, x: 0, h: 26, bow: '+z', wood: true, top: 6.8, half: 8, floor: -2.8, from: at(15, 2, 11), to: T_BREAK + 17, lag: -.35,
        dome: at(15, 2, 16, 52), doors: [['reception', -2.3], ['deck', 3.2]],
        cards: [
            [at(15, 2, 11), 'Grande Escadaria', 'As luzes continuam acesas. O mar já tomou o Convés D e sobe por dentro do navio.'],
            [at(15, 2, 15, 30), 'A água nos degraus', 'Lá fora cai a primeira chaminé. Aqui dentro o mar alcança o patamar de baixo.'],
            [at(15, 2, 16, 52), 'O domo cede', 'O vidro quebra e a água desaba sobre a escada. Ninguém que viu isto sobreviveu: a cena é uma reconstituição.'],
            [T_LIGHTS, 'As luzes se apagam', 'Piscam uma vez e não voltam mais.'],
            [T_BREAK, 'O navio se parte', 'O casco rompe poucos metros atrás desta sala.']
        ]
    },
    suite: {
        s: 113, x: 10, h: 23.25, bow: '-x', top: 2.8, half: 5, from: at(15, 2, 6), to: T_BREAK + 16, lag: 0,
        panes: 1.6, doors: [['reception', .3]],
        cards: [
            [at(15, 2, 6), 'Suíte B-52', 'Ismay, o dono da cabine, já deixou o navio no desmontável C.'],
            [at(15, 2, 14), 'O piso vira ladeira', 'Malas e cadeiras escorregam para a proa.'],
            [T_LIGHTS, 'As luzes se apagam', 'Piscam uma vez e não voltam mais.']
        ]
    },
    writing: {
        s: 113.5, x: 4.7, h: 26, bow: '+z', view: [.6, -5, 0], top: 3.7, half: 6.2, from: at(15, 2, 6), to: T_BREAK + 18, lag: 0, panes: 2, doors: [['lounge', .4]],
        cards: [
            [at(15, 2, 6), 'Salão de Leitura', 'A sala está vazia. O convés ao lado está cheio de gente que sobe em direção à popa.'],
            [at(15, 2, 14), 'O piso vira ladeira', 'Cadeiras e mesinhas escorregam para a proa.'],
            [T_LIGHTS, 'As luzes se apagam', 'Piscam uma vez e não voltam mais.']
        ]
    },
    gym: {
        s: 114, x: -4, h: 28.9, bow: '+z', view: [-.3, -5.2, .05], top: 2.9, half: 6.7, from: at(15, 2, 6), to: T_BREAK + 20, lag: 0, doors: [['staircase', .3]],
        cards: [
            [at(15, 2, 6), 'Ginásio', 'Horas antes, passageiros esperaram aqui dentro para fugir do frio. O instrutor McCawley ficou a bordo.'],
            [at(15, 2, 14), 'O piso vira ladeira', 'Do outro lado da parede, uma onda varre o Convés dos Botes.'],
            [T_LIGHTS, 'As luzes se apagam', 'Piscam uma vez e não voltam mais.']
        ]
    },
    lounge: {
        s: 131.5, x: 0, h: 26, bow: '+z', wood: true, view: [0, -6.8, 0], top: 3.7, half: 8.3, from: at(15, 2, 6), to: T_BREAK + 9, lag: 0, doors: [['staircase', .3]],
        cards: [
            [at(15, 2, 6), 'Lounge', 'A orquestra começou a tocar neste salão por volta de 00:15 e depois foi para o convés.'],
            [at(15, 2, 14), 'Tudo escorrega', 'Poltronas e mesas deslizam para a proa.'],
            [T_BREAK, 'O navio se parte', 'O casco rompe logo atrás desta parede.']
        ]
    },
    engine: {
        s: 154, x: 0, h: 1.6, bow: '+z', top: 12.2, half: 12, from: at(15, 1, 58), to: T_BREAK + 9,
        keys: [[T_BREAK + .6, -4], [T_BREAK + 9, 7]], doors: [['boiler', 0]],
        cards: [
            [at(15, 1, 58), 'Praça de Máquinas', 'Joseph Bell e os engenheiros mantêm o vapor das bombas e dos dínamos. É por eles que ainda há luz.'],
            [at(15, 2, 14), 'Presos a um chão inclinado', 'As máquinas de mil toneladas seguem firmes nas bases enquanto a popa sobe.'],
            [T_LIGHTS, 'As luzes se apagam', 'Nenhum dos engenheiros sobrevive.'],
            [T_BREAK, 'O casco se rompe aqui', 'A quebra passa pela parede da frente desta sala. O mar entra de uma vez.']
        ]
    },
    smoking: {
        s: 192.8, x: 0, h: 26, bow: '+z', wood: true, view: [-2.6, -6.6, .25], top: 3.7, half: 7.5, from: at(15, 2, 4), to: T_BREAK + 62, lag: 0,
        cards: [
            [at(15, 2, 4), 'Salão de Fumar', 'O camareiro John Stewart contou que viu Thomas Andrews parado aqui, com o colete salva-vidas sobre a mesa.'],
            [at(15, 2, 14), 'Tudo escorrega', 'A popa sai da água. Cartas, copos e poltronas deslizam para a proa.'],
            [T_BREAK, 'O navio se parte', 'A popa cai de volta no mar, quase na horizontal, e começa a subir de novo.']
        ]
    },
    restaurant: {
        s: 180, x: 4, h: 23.25, bow: '+z', wood: true, view: [-1.5, -6.4, .1], top: 3, half: 8, from: at(15, 2, 4), to: T_BREAK + 58, lag: 0, panes: 2, doors: [['cafe', .5]],
        cards: [
            [at(15, 2, 4), 'Restaurante à la carte', 'Dos quase setenta funcionários de Luigi Gatti, só três sobreviveram.'],
            [at(15, 2, 14), 'Tudo escorrega', 'As mesas ainda estão postas. As cadeiras vão primeiro.'],
            [T_BREAK, 'O navio se parte', 'A popa cai de volta no mar, quase na horizontal, e começa a subir de novo.']
        ]
    },
    cafe: {
        s: 180, x: -10, h: 23.25, bow: '+z', view: [.7, -7.4, -.05], top: 2.6, half: 9, from: at(15, 2, 4), to: T_BREAK + 58, lag: 0, panes: 1.6, doors: [['smoking', .3]],
        cards: [
            [at(15, 2, 4), 'Café Parisien', 'Pelas janelas, só a noite sem lua e o mar parado.'],
            [at(15, 2, 14), 'Tudo escorrega', 'As cadeiras de vime deslizam pelo corredor em direção à proa.'],
            [T_BREAK, 'O navio se parte', 'A popa cai de volta no mar, quase na horizontal, e começa a subir de novo.']
        ]
    },
    second: {
        s: 190, x: 0, h: 20.5, bow: '+z', top: 2.8, half: 7, from: at(15, 2, 4), to: T_BREAK + 50, lag: 0, panes: 1.6, doors: [['scotland', .4]],
        cards: [
            [at(15, 2, 4), 'Biblioteca da segunda classe', 'Lawrence Beesley leu aqui no domingo à tarde. A esta hora ele está no bote 13.'],
            [at(15, 2, 14), 'Tudo escorrega', 'A popa sai da água e o piso inclina cada vez mais depressa.'],
            [T_BREAK, 'O navio se parte', 'A popa cai de volta no mar, quase na horizontal, e começa a subir de novo.']
        ]
    },
    general: {
        s: 241, x: 0, h: 20.5, bow: '+z', view: [-1.4, -4.4, .15], top: 2.6, half: 5.5, from: at(15, 2, 4), to: T_BREAK + 66, lag: 0,
        cards: [
            [at(15, 2, 4), 'Salão geral, na popa', 'Logo acima, no tombadilho, centenas de pessoas se juntam na parte mais alta do navio.'],
            [at(15, 2, 14), 'O piso vira ladeira', 'Bancos e cadeiras escorregam para a proa.'],
            [T_BREAK, 'O navio se parte', 'A popa cai de volta no mar e volta a subir, com todos agarrados à grade.']
        ]
    }
};
/** Ordem em que o mar toma cada lugar: é a do botão "Próximo". */
export const ORDER = ['boiler', 'mail', 'third', 'pool', 'scotland', 'turkish', 'reception', 'dining', 'bridge', 'staircase', 'marconi', 'suite', 'writing', 'gym', 'lounge', 'engine', 'smoking', 'restaurant', 'cafe', 'second', 'general'];

const lerp = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));
/** Altura no mundo de um ponto do navio e o "para cima" do mundo no referencial dele. Mesma conta de hullPose (ship.js), sem o giro em torno da vertical, que não muda alturas. */
function pose(T, s) {
    const a = attitude(Math.min(T, T_BREAK));
    const turn = (trim, list) => { const t = trim * RAD; const l = list * RAD; return [Math.cos(t) * Math.sin(l), Math.cos(t) * Math.cos(l), -Math.sin(t)]; };
    let up = turn(a.trim, a.list);
    const whole = (x, y, z) => up[0] * x + up[1] * y + up[2] * z + a.heave;
    if (T < T_BREAK) return { up, height: whole };
    const p = breakPose(T - T_BREAK)[s < 141 ? 'bow' : 'stern'];
    const base = whole(0, HINGE[0], HINGE[1]) - p.drop;
    up = turn(p.trim, p.list ?? a.list);
    return { up, height: (x, y, z) => up[0] * x + up[1] * (y - HINGE[0]) + up[2] * (z - HINGE[1]) + base };
}
const AXES = { '+z': ([x, y, z]) => [x, y, z], '-z': ([x, y, z]) => [-x, y, -z], '-x': ([x, y, z]) => [-z, y, x] };

/** Estado do cômodo em T: up (vertical do mundo nos eixos do cômodo), slope em graus, sea (mar sobre o piso do centro) e level (água lá dentro), em metros. */
export function nightAt(id, T) {
    const n = NIGHTS[id];
    if (!n || T < T_HIT) return { up: [0, 1, 0], slope: 0, sea: DRY, level: n?.full ?? DRY };
    const p = pose(T, n.s);
    const sea = -p.height(n.x, n.h - WATERLINE, MID - n.s);
    let level;
    if (n.keys) { const last = n.keys.at(-1); level = T < n.keys[0][0] ? n.full ?? DRY : keys(n.keys, T) + Math.max(0, T - last[0]) * .004; } else level = sea - lerp(n.lag, 0, (T - T_BREAK) / 4);
    return { up: AXES[n.bow](p.up), slope: Math.acos(Math.min(1, p.up[1])) / RAD, sea, level };
}
/** Quanto o piso desce do centro até a ponta mais baixa. */
const fall = (n, slope) => n.half * Math.sin(slope * RAD);
/** Situação para ler de relance: 'dry', 'wet' (piso molhado), 'deep' (da cintura para cima) ou 'under' (a água encosta no teto no meio do cômodo). */
export function condition(id, T) {
    const n = NIGHTS[id];
    if (!n || T < T_HIT) return 'dry';
    const { slope, level } = nightAt(id, T);
    const f = n.floor ?? 0;
    return level > n.top ? 'under' : level > f + .9 ? 'deep' : level > f - fall(n, slope) + .02 && level !== n.full ? 'wet' : 'dry';
}
const cache = {};
/** Horas em que o cômodo muda de situação: { wet, deep, under }; `null` se não chega a acontecer até o fim do trecho. */
export function moments(id) {
    if (cache[id]) return cache[id];
    const n = NIGHTS[id];
    const o = { wet: null, deep: null, under: null };
    const step = Math.max(1, (n.to - n.from) / 1500);
    for (let T = T_HIT; T <= n.to; T += T < n.from ? 20 : step) {
        const c = condition(id, T);
        if (c !== 'dry') o.wet ??= T;
        if (c === 'deep' || c === 'under') o.deep ??= T;
        if (c === 'under') { o.under = T; break; }
    }
    return cache[id] = o;
}
/**
 * Ritmo da noite num cômodo, em segundos de 1912 por segundo de tela. O trecho inteiro cabe em cerca de dois minutos:
 * a espera passa depressa e os instantes decisivos correm em tempo real.
 */
export function nightRate(id, T) {
    const n = NIGHTS[id];
    if (T < n.from) return Math.max(6, (n.from - T) / 1.5);
    const late = n.to > T_LIGHTS;
    if (T >= at(15, 2, 14) && T < T_BREAK + 200) return T >= T_LIGHTS - 8 ? 1 : n.dome && T > n.dome - 14 ? 1.2 : late ? 5 : 3.4;
    if (id === 'boiler' && T < T_HIT + 45) return 1.4;
    const end = Math.min(n.to, at(15, 2, 14));
    return Math.max(4, (end - Math.max(n.from, id === 'boiler' ? T_HIT + 45 : 0)) / (late ? 40 : n.to > at(15, 2, 14) ? 65 : 75));
}
