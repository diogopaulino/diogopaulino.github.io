/**
 * story — o texto do filme: prólogo, narração, rótulos na cena. Fontes e grau de certeza em research.md.
 *
 * Narração: uma frase por vez, com tempo de leitura de até ~17 letras por segundo.
 * Rótulos: âncora fixa no mundo (`at`), no navio (`ship`: x bombordo, y, z proa) ou função do tempo.
 */

/** Longitude, latitude dos lugares do prólogo. */
export const PLACES = {
    santos: [-46.3, -23.95], genova: [8.9, 44.4], kobe: [135.2, 34.7], singapura: [103.8, 1.3], cabo: [18.4, -33.9],
    inglaterra: [-1.5, 55], portArthur: [121.3, 38.8], eua: [-119, 39], canada: [-116, 54], australia: [134, -25]
};

/** Rota de 1908. As paradas e as ilhas avistadas estão no diário de Mizuno; o traço entre elas é aproximado. */
export const ROUTE = [
    [135.2, 34.4], [131.5, 30.4], [122.6, 21], [112, 10], [105.2, 3], [104.3, 0.8], [106, -5], [98, -10], [78, -16.5], [57.6, -19.4],
    [49, -26.8], [34, -32], [22, -35.8], [17.6, -34.2], [4, -32.4], [-20, -28.6], [-38, -25.4], [-46.2, -24.2]
];

/** box: [lon0, lon1, lat0, lat1] que precisa caber no quadro. */
export const PROLOGUE = [
    {
        when: '1888 · Brasil', title: 'Por que um navio japonês?', time: 9.5, box: [-64, -34, -33, -8],
        text: 'O café era a riqueza do Brasil, colhido por gente escravizada. Com a abolição, em 1888, as fazendas paulistas passaram a depender de imigrantes, sobretudo italianos.',
        pins: [['santos', 'Santos']]
    },
    {
        when: '1902 · Itália', title: 'Os italianos param de vir', time: 9.5, box: [-54, 22, -38, 64],
        text: 'Notícias de maus-tratos e salário sem pagar chegaram à Itália. Em 1902, o governo de lá proibiu a viagem paga para o Brasil. Faltou gente na colheita.',
        pins: [['genova', 'Itália'], ['santos', 'Santos']], cut: true
    },
    {
        when: '1907 · Japão', title: 'Do outro lado do mundo', time: 10.5, box: [-128, 150, -46, 66],
        text: 'Muitos japoneses buscavam trabalho fora, mas Estados Unidos, Canadá e Austrália fechavam as portas. Em novembro de 1907, São Paulo assinou contrato para trazer 3.000.',
        pins: [['kobe', 'Japão', 'on'], ['eua', 'Estados Unidos', 'no'], ['canada', 'Canadá', 'no'], ['australia', 'Austrália', 'no'], ['santos', 'São Paulo', 'on']]
    },
    {
        when: '1900 a 1905 · O navio', title: 'Três bandeiras, um casco', time: 9.5, box: [-14, 142, 14, 62], ship: true,
        text: 'O vapor nasceu inglês, virou russo e serviu de hospital na guerra entre Rússia e Japão. Tomado em Port Arthur em 1905, ganhou o nome de Kasato Maru.',
        pins: [['inglaterra', '1900 · Potosí'], ['portArthur', '1905 · Kasato Maru', 'on']]
    },
    {
        when: '28 de abril de 1908 · Kōbe', title: '781 pessoas a bordo', time: 11.5, box: [-56, 144, -48, 48], route: true,
        text: 'Elas partem de Kōbe para trabalhar no café, juntar dinheiro e voltar. São 51 dias e 12 mil milhas, com paradas só em Singapura e na Cidade do Cabo.',
        pins: [['kobe', 'Kōbe · 28 abr', 'on'], ['singapura', 'Singapura · 9 mai'], ['cabo', 'Cidade do Cabo · 2 jun'], ['santos', 'Santos · 18 jun', 'on']]
    },
    {
        when: '18 de junho de 1908 · Santos', title: 'Nesta manhã, elas chegam', time: 6.5, box: [-56, -38, -29, -19], arrived: true,
        text: 'O navio japonês entra no porto do café. O filme começa aqui.',
        pins: [['santos', 'Santos', 'on']]
    }
];

const NARRATION = [
    [0, 'Depois de 51 dias no mar, o Kasato Maru chega ao litoral de São Paulo.'],
    [7, 'A bordo vêm 781 japoneses, o primeiro grande grupo contratado para as fazendas de café.'],
    [14, 'São 165 famílias. Quatro em cada dez pessoas vêm de Okinawa, no extremo sul do Japão.'],
    [21, 'Um rebocador brasileiro abre caminho até o porto.'],
    [28, 'O vapor sobe o estuário devagar. De um lado, mangue. Do outro, Santos.'],
    [35, 'Sem escravizados e com menos italianos, o café precisava de braços. Por isso São Paulo buscou no Japão.'],
    [42, 'Da proa se vê um porto moderno para a época: cais de pedra, trilhos e guindastes a vapor.'],
    [49, 'O plano de muitos era juntar dinheiro em poucos anos e voltar para casa.'],
    [55, 'O café move tudo aqui. Quase toda a exportação do porto sai em sacas de 60 quilos.'],
    [62, 'Cada saca vai no ombro: do trem ao armazém, do armazém ao navio.'],
    [69, 'Negros, mestiços e imigrantes europeus dividem o trabalho pesado do cais.'],
    [75.5, 'A escravidão tinha acabado havia só vinte anos.'],
    [82, 'O governo paulista chamou a vinda dos japoneses de ensaio. O contrato previa 3.000 pessoas.'],
    [88.5, 'O rebocador empurra o vapor, sem pressa, até o armazém 14.'],
    [95, 'No cais, estivadores esperam os cabos para prender o navio.'],
    [103, 'As cordas passam nos cabeços de ferro. O Kasato Maru encosta em Santos.'],
    [110, 'A hora é incerta: a tradição fala em 9h30. O diário de quem organizou a viagem anota entrada às 9h e cais às 17h.'],
    [118.5, 'A data ficou: 18 de junho é o Dia da Imigração Japonesa no Brasil.'],
    [125, 'No convés, todos se vestem à europeia, com roupa comprada no Japão: terno, chapéu, saia, luvas brancas.'],
    [132, 'Muitos trazem bandeirinhas de seda do Brasil e do Japão, em hastes de bambu.'],
    [138, 'Um repórter elogiou a limpeza do navio e a ordem do grupo. Já A Tribuna, de Santos, foi hostil.'],
    [143.5, 'Ninguém desce hoje. Eles ainda dormem a bordo.'],
    [148, 'Estação do Valongo. Amanhã, às 7h, um trem especial levará todos a São Paulo.'],
    [155, 'Da hospedaria, serão divididos entre seis fazendas de café.'],
    [162, 'A promessa não se cumpriu. O ganho mal pagava as dívidas, e houve greves e fugas à noite.'],
    [168.5, 'No fim de 1909, só 239 seguiam nas seis fazendas. Os outros recomeçaram em outros lugares.'],
    [174.5, 'Hoje, o Brasil tem cerca de 2 milhões de descendentes de japoneses.']
];

export function narrationAt(t) {
    let i = 0;
    while (i < NARRATION.length - 1 && t >= NARRATION[i + 1][0]) i++;
    return NARRATION[i][1];
}

export const LABELS = [
    { t0: 2, t1: 11.5, text: 'Kasato Maru · 123 m', ship: [0, 32, -2] },
    { t0: 4, t1: 11.5, text: 'Rebocador', ship: [-16, 13, 104] },
    { t0: 30, t1: 40, text: 'Kasato Maru', ship: [0, 32, -2] },
    { t0: 44, t1: 53.5, text: 'Porto de Santos', at: [30, 16, -60] },
    { t0: 57, t1: 67, text: 'Kasato Maru', ship: [0, 34, 0] },
    { t0: 58, t1: 67, text: 'Café em sacas de 60 kg', at: [10.7, 4.8, -76.4] },
    { t0: 71, t1: 80.5, text: 'Kasato Maru', ship: [0, 34, 0] },
    { t0: 84, t1: 93.5, text: 'Rebocador', ship: [-16, 13, 104] },
    { t0: 97, t1: 108, text: 'Cabeço de amarração', at: [1.2, 3.4, 71] },
    { t0: 112, t1: 123, text: 'Armazém 14', at: [35, 15, 0] },
    { t0: 127, t1: 136.5, text: 'Armazém 14', at: [30, 11.5, 0] },
    { t0: 150, t1: 160, text: 'Estação do Valongo', at: [66, 15.5, 302] },
    { t0: 150, t1: 158, text: 'Trem da São Paulo Railway', fn: (t) => [55, 8.4, 257 - 0.1 * Math.max(0, t - 151) ** 2] },
    { t0: 164, t1: 178, text: 'Kasato Maru', ship: [0, 34, 0] },
    { t0: 167, t1: 178, text: 'Serra do Mar', at: [-5200, 560, 500] },
    { t0: 170, t1: 178, text: 'Mangue', at: [-560, 12, 60] }
];
