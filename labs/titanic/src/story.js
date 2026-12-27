/**
 * story — roteiro da história guiada.
 *
 * Cada cena aponta para um dos três mundos: a viagem (relógio T), um cômodo ou o destroço.
 * `rate` = segundos de 1912 por segundo real. `shots` = [segundos, câmera de, câmera até, alvo de, alvo até, fov],
 * em metros no referencial do navio (x bombordo, y altura sobre a água, z proa).
 */
import { at, T_HIT, T_LIGHTS, T_BREAK, T_SINK } from './history.js';

export const STORY = [
    {
        id: 'southampton', act: 'A partida', kind: 'voyage', T: at(10, 12, 0), rate: 4, when: '10 de abril de 1912 · 12:00', title: 'Southampton, Berço 44',
        text: 'Ao meio-dia de uma quarta-feira, o maior objeto móvel já construído solta as amarras. São 269 metros de aço, 46 mil toneladas e quatro chaminés. O destino é Nova York.',
        shots: [[14, [74, 15, 205], [96, 20, 150], [-6, 16, 40], [-4, 16, 10], 40], [12, [44, 5, 150], [58, 7, 96], [0, 20, 60], [0, 20, 20], 46], [12, [-19.8, 7.3, 142], [-19.4, 7.3, 124], [-3, 17, 40], [-3, 21, 30], 56]]
    },
    {
        id: 'escadaria', act: 'A bordo', kind: 'room', room: 'staircase', when: 'Convés A · primeira classe', title: 'A Grande Escadaria',
        text: 'Carvalho entalhado, corrimão de ferro e bronze, um domo de vidro no alto. No patamar, duas figuras cercam o relógio: Honra e Glória coroando o Tempo.',
        tip: 'Toque no chão para andar até lá. Arraste para olhar em volta.'
    },
    {
        id: 'jantar', act: 'A bordo', kind: 'room', room: 'dining', when: 'Convés D · primeira classe', title: 'O Salão de Jantar',
        text: 'O maior salão flutuante do mundo recebe 554 pessoas de uma vez. Jantares de dez pratos, porcelana com friso azul e dourado, abajures em cada mesa.',
        tip: 'Os círculos de luz no chão levam a outros cômodos.'
    },
    {
        id: 'terceira', act: 'A bordo', kind: 'room', room: 'third', when: 'Convés F · terceira classe', title: 'Lá embaixo, outra viagem',
        text: 'Mais de 700 pessoas viajam na terceira classe: famílias inteiras deixando a Europa para sempre. As cabines são simples, limpas e têm luz elétrica. Para todos eles, há duas banheiras.'
    },
    {
        id: 'cherbourg', act: 'A travessia', kind: 'voyage', T: at(10, 19, 10), rate: 12, when: '10 de abril · 19:10', title: 'Cherbourg, França',
        text: 'Ao anoitecer, dois barcos trazem os passageiros de Paris. Embarcam o milionário John Jacob Astor e Margaret Brown, que a história chamaria de Inafundável Molly Brown.',
        shots: [[14, [-150, 9, 118], [-128, 13, 60], [0, 17, 10], [0, 17, -10], 38], [12, [66, 26, 128], [58, 24, 70], [0, 17, 30], [0, 18, -20], 46]]
    },
    {
        id: 'queenstown', act: 'A travessia', kind: 'voyage', T: at(11, 13, 0), rate: 60, when: '11 de abril · 13:30', title: 'A última terra',
        text: 'Em Queenstown, na Irlanda, sobem os últimos 123 passageiros. Quando a âncora é recolhida, há cerca de 2.208 pessoas a bordo. E lugar nos botes para 1.178.',
        shots: [[14, [120, 34, -170], [150, 24, -110], [0, 16, 10], [0, 16, 40], 42], [12, [-62, 11, 190], [-86, 14, 150], [0, 18, 60], [0, 18, 20], 42]]
    },
    {
        id: 'caldeiras', act: 'A travessia', kind: 'room', room: 'boiler', when: 'Porão · Sala de Caldeiras 6', title: 'O coração de fogo',
        text: 'Vinte e nove caldeiras, 159 fornalhas e 600 toneladas de carvão por dia, jogadas à mão por turnos de foguistas cobertos de fuligem. É por aqui que a água vai entrar.'
    },
    {
        id: 'atlantico', act: 'A travessia', kind: 'voyage', T: at(13, 15, 0), rate: 60, when: '13 de abril · alto-mar', title: 'Atlântico Norte',
        text: 'Mar calmo, céu limpo, 519 milhas em um dia. O navio avança a mais de 21 nós. Pelo rádio chegam os primeiros avisos de gelo à frente.',
        shots: [[13, [88, 13, 176], [70, 9, 120], [0, 14, 40], [0, 15, 10], 42], [12, [30, 46, -176], [18, 42, -140], [0, 14, 0], [0, 14, 40], 48], [12, [-46, 4.5, 150], [-34, 5, 128], [0, 12, 96], [0, 12, 70], 50]]
    },
    {
        id: 'marconi', act: 'A noite', kind: 'room', room: 'marconi', when: '14 de abril · 23:00', title: 'O aviso ignorado',
        text: 'O operador Jack Phillips está atolado de telegramas dos passageiros. Quando o navio Californian avisa que parou cercado de gelo, ele responde: "Cale-se. Estou ocupado."'
    },
    {
        id: 'noite', act: 'A noite', kind: 'voyage', T: T_HIT - 480, rate: 12, when: '14 de abril · 23:32', title: 'Uma noite sem lua',
        text: 'O mar está liso como vidro. Sem ondas quebrando na base, um iceberg quase não se vê. Os vigias estão sem binóculos. O navio segue a 22 nós e meio.',
        shots: [[13, [92, 8, 190], [74, 12, 140], [0, 16, 40], [0, 17, 10], 42], [13, [3.4, 33.5, 100], [2.4, 33.2, 101], [0, 19, 200], [0, 20, 230], 52]]
    },
    {
        id: 'iceberg', act: 'A noite', kind: 'voyage', T: T_HIT - 37, rate: 1, until: T_HIT + 32, when: '14 de abril · 23:39', title: '"Iceberg bem à frente!"',
        text: 'Frederick Fleet toca o sino três vezes. Na ponte, Murdoch manda guinar e parar as máquinas. São 37 segundos até o gelo raspar o casco, abaixo da linha d\'água.',
        shots: [[13, [-1, 34.4, 98.6], [-1.1, 34.3, 98.9], [-6, 16, 250], [-9, 15, 230], 40], [15, [44, 21, 206], [30, 24, 186], [-14, 8, 90], [-20, 8, 80], 52], [14, [-7.5, 22.4, 58], [-7, 22, 56], [-26, 13, 108], [-32, 12, 82], 66], [16, [-78, 20, 176], [-96, 22, 130], [-14, 9, 74], [-12, 10, 40], 50], [14, [-34, 30, -40], [-26, 34, -70], [-30, 6, 30], [-34, 6, -10], 56]]
    },
    {
        id: 'sentenca', act: 'O naufrágio', kind: 'voyage', T: at(15, 0, 0), rate: 30, when: '15 de abril · 00:05', title: 'Uma hora e meia. Duas, no máximo',
        text: 'Seis compartimentos estão abertos ao mar. O navio aguentaria quatro. Thomas Andrews, que o projetou, dá a notícia ao capitão Smith. O vapor ruge pelas chaminés.',
        shots: [[14, [-70, 30, 150], [-58, 34, 110], [0, 22, 40], [0, 26, 20], 46], [13, [112, 12, 88], [96, 14, 40], [0, 18, 10], [0, 20, -10], 40]]
    },
    {
        id: 'botes', act: 'O naufrágio', kind: 'voyage', T: at(15, 0, 45), rate: 14, until: at(15, 1, 12), when: '15 de abril · 00:45', title: 'Mulheres e crianças primeiro',
        text: 'O primeiro bote desce com 28 pessoas em 65 lugares. Muita gente prefere o calor do navio ao mar escuro. Sobe o primeiro foguete de socorro. A orquestra toca no convés.',
        shots: [[15, [-46, 21, 62], [-40, 12, 50], [-14, 15, 42], [-15, 7, 38], 46], [13, [-11.4, 20.6, 76], [-11.2, 20.5, 66], [-13, 19.6, 30], [-13, 19.4, 20], 58], [15, [-150, 20, 110], [-130, 24, 60], [0, 56, 40], [0, 44, 20], 58]]
    },
    {
        id: 'proa', act: 'O naufrágio', kind: 'voyage', T: at(15, 1, 27), rate: 20, until: at(15, 1, 55), when: '15 de abril · 01:30', title: 'A proa desaparece',
        text: 'O nome na proa já está sob a água. O chão inclina. Os botes agora saem lotados, e restam cada vez menos. Na sala de rádio, Phillips continua transmitindo: CQD, SOS.',
        shots: [[14, [74, 8, 170], [66, 10, 130], [0, 12, 60], [0, 14, 30], 44], [13, [138, 20, 20], [120, 16, -20], [0, 16, 0], [0, 16, -10], 42], [13, [16, 7, 132], [15, 8, 118], [2, 14, 70], [1, 16, 40], 54]]
    },
    {
        id: 'ponte', act: 'O naufrágio', kind: 'voyage', T: at(15, 2, 13, 40), rate: 5, until: T_LIGHTS - 16, when: '15 de abril · 02:14', title: 'O mar chega à ponte',
        text: 'O último bote partiu há dez minutos. Mais de 1.500 pessoas continuam a bordo, subindo para a popa. A água toma o Convés dos Botes. A primeira chaminé cai.',
        shots: [[14, [58, 18, 120], [48, 16, 96], [0, 16, 50], [0, 18, 30], 52], [13, [-128, 24, 40], [-112, 22, 0], [0, 20, 10], [0, 24, -20], 46], [13, [-42, 30, 96], [-36, 28, 80], [-2, 18, 30], [0, 22, 10], 54]]
    },
    {
        id: 'quebra', act: 'O naufrágio', kind: 'voyage', T: T_LIGHTS - 14, rate: 1, until: T_SINK + 14, when: '15 de abril · 02:17', title: 'Partido ao meio',
        text: 'As luzes piscam uma vez e se apagam para sempre. O casco se rompe entre a segunda e a terceira chaminés. A proa mergulha. A popa cai de volta na água, se ergue e afunda.',
        shots: [[24, [-172, 26, 8], [-146, 24, -6], [0, 22, -26], [0, 18, -14], 46], [16, [-66, 22, 30], [-60, 18, 20], [0, 12, -10], [0, 8, -8], 54], [24, [150, 20, -30], [136, 16, -44], [0, 14, -56], [0, 24, -56], 44], [40, [-150, 12, -60], [-120, 9, -46], [0, 28, -52], [0, 24, -48], 44], [30, [92, 7, -20], [84, 6, -30], [0, 26, -40], [0, 4, -40], 48]]
    },
    {
        id: 'silencio', act: 'O naufrágio', kind: 'voyage', T: at(15, 2, 21), rate: 1, when: '15 de abril · 02:20', title: 'Dois graus abaixo de zero',
        text: 'O navio levou duas horas e quarenta minutos para afundar. Na água a menos dois graus, poucos resistem mais do que meia hora. Morrem cerca de 1.496 pessoas. Dos vinte botes, só dois resgatam alguém da água.',
        shots: [[26, [-168, 3.6, 40], [-158, 4.6, 26], [-60, 5, -10], [-50, 9, -30], 46], [30, [140, 30, 90], [150, 60, 100], [0, 0, 0], [0, 0, -10], 50]]
    },
    {
        id: 'carpathia', act: 'Depois', kind: 'voyage', T: at(15, 5, 37), rate: 36, until: at(15, 6, 9), when: '15 de abril · amanhecer', title: 'O Carpathia',
        text: 'O dia nasce entre icebergs. O Carpathia forçou as máquinas por 58 milhas, a noite inteira, para chegar. Recolhe 712 sobreviventes.',
        shots: [[16, [190, 6, -190], [204, 7, -160], [330, 14, -60], [330, 14, -60], 46], [16, [240, 9, 60], [226, 11, 40], [330, 14, -66], [330, 14, -70], 50], [16, [-120, 12, -260], [-90, 14, -240], [330, 10, -40], [330, 10, -40], 40]]
    },
    {
        id: 'fundo', act: 'Hoje', kind: 'wreck', sight: 0, when: 'Hoje · 3.800 m de profundidade', title: 'A proa, no escuro',
        text: 'Ficou perdido por 73 anos. Em 1º de setembro de 1985, a equipe de Robert Ballard encontrou o Titanic a 41°43\' norte, 49°56\' oeste. A proa está de pé, enterrada 18 metros na lama.', map: true,
        tip: 'Você controla o veículo: arraste para olhar, use o direcional para avançar.'
    },
    {
        id: 'ferrugem', act: 'Hoje', kind: 'wreck', sight: 1, when: 'Hoje · costado de bombordo', title: 'Devorado aos poucos',
        text: 'O que parece cera escorrida são rusticles, colônias de bactérias que se alimentam do ferro. Uma delas foi descoberta aqui e batizada de Halomonas titanicae.'
    },
    {
        id: 'telemotor', act: 'Hoje', kind: 'wreck', sight: 2, when: 'Hoje · ponte de comando', title: 'Onde ficava o leme',
        text: 'A madeira da ponte se foi. Restou o pedestal de bronze do timão, o mesmo que girou às 23h39.'
    },
    {
        id: 'destrocos', act: 'Hoje', kind: 'wreck', sight: 5, when: 'Hoje · campo de destroços', title: 'O que ficou no caminho',
        text: 'Entre a proa e a popa, 600 metros de caldeiras, carvão, louça e garrafas. Pratos que caíram quase quatro quilômetros sem quebrar.'
    },
    {
        id: 'popa', act: 'Hoje', kind: 'wreck', sight: 6, when: 'Hoje · a popa', title: 'Memória',
        text: 'A popa se desfez na queda e é quase irreconhecível. O lugar é um memorial protegido por acordo internacional. Embarcaram cerca de 2.208 pessoas. Voltaram 712.', end: true
    }
];

/** Câmeras do modo livre, escolhidas pela hora. */
export function shotsFor(T) {
    let best = STORY[0];
    for (const s of STORY) if (s.kind === 'voyage' && s.T - 60 <= T) best = s;
    if (T > T_HIT + 40 && best.id === 'iceberg') best = STORY.find((s) => s.id === 'sentenca');
    if (T >= T_LIGHTS - 14 && T < T_BREAK + 125) best = STORY.find((s) => s.id === 'quebra');
    return best.shots;
}

/** Passeios de câmera dos cômodos da história, no referencial de cada cômodo. */
export const TOURS = {
    staircase: [[13, [0, 1.62, -5.3], [0, 1.66, -3], [0, 2.3, 3], [0, 2.7, 3.4], 58], [11, [-3.4, 1.7, -2.6], [-1.6, 1.7, -2.2], [0, 2.8, 3.8], [0, 3.1, 3.8], 44], [12, [.4, 1.5, -2.6], [-.2, 1.5, -1.8], [0, 7.5, 1.2], [0, 7.9, .4], 66]],
    dining: [[14, [0, 1.62, 11], [0, 1.62, 7], [0, 1.5, 0], [0, 1.5, -4], 56], [13, [-4.4, 1.5, 5], [-2.8, 1.5, 4], [2, 1.2, -3], [3, 1.2, -3], 48]],
    third: [[16, [.5, 1.6, -1.5], [.3, 1.55, -1.1], [-.3, 1.1, 1.4], [.1, 1.2, 1.4], 70]],
    boiler: [[14, [0, 1.6, 0], [0, 1.6, 2.4], [2.2, 2.4, 10], [1.4, 2.2, 12], 58], [12, [-1.6, 1.5, 3], [-.6, 1.6, 4], [4, 2.2, 7], [4, 1.8, 7], 52]],
    marconi: [[16, [1.4, 1.6, 1.4], [1.1, 1.55, 1.1], [-.6, 1.05, -1.2], [-.7, 1.05, -1.2], 62]]
};
