/**
 * story — roteiro da história guiada.
 *
 * Cada cena aponta para um dos três mundos: a viagem (relógio T), um cômodo ou o destroço.
 * `rate` = segundos de 1912 por segundo real. `shots` = [segundos, câmera de, câmera até, alvo de, alvo até, fov],
 * em metros no referencial do navio (x bombordo, y altura sobre a água, z proa). Um sétimo valor `true` prende a câmera ao convés.
 * `board` = abertura em tempo real, antes de `T`: pessoas embarcando num bote.
 * Cena de cômodo durante o naufrágio: a água sobe conforme nights.js, no ritmo de `rate`, e a câmera segue `tour`, no referencial do cômodo.
 * Opcionais: `quote` = relato com autor, `fact` = curiosidade em uma frase. Fontes em ../fontes.md.
 */
import { at, clock, BOATS, MID, BOARDING, FILM_BOARDING, boatStation, ROCKETS, T_HIT, T_LIGHTS, T_BREAK, T_SINK } from './history.js?v=8';

const launch = (n) => BOATS.find((b) => b.n === n).t;
const hour = (T) => clock(T).time.slice(0, 5);
/**
 * Abertura em tempo real: dois planos de quem embarca, no referencial do convés, com a hora em `BOARDING`.
 * Primeiro de fora do costado, por cima do bote; depois de dentro do bote, na altura de quem está de pé.
 */
const entry = (n) => {
    const s = BOATS.find((b) => b.n === n).side; const z = MID - boatStation(n);
    return {
        T: launch(n) - BOARDING[n], end: launch(n) - BOARDING[n] + BOARDING.span,
        shots: [
            [13, [s * 18.4, 21.9, z + 3.4], [s * 17.6, 21.5, z + 1.6], [s * 12.2, 19, z + .3], [s * 12.2, 18.9, z - .1], 40, true],
            [13, [s * 15.7, 20.95, z - 3], [s * 15.4, 20.85, z - 2.7], [s * 12, 19.1, z + .7], [s * 11.9, 19, z + .8], 48, true]
        ]
    };
};

export const STORY = [
    {
        id: 'embarque', act: 'O embarque', kind: 'voyage', T: at(10, 10, 40), rate: 6, when: '10 de abril de 1912 · manhã', title: 'Cais 44, Southampton',
        text: 'Os trens saem de Londres às 7h30 e às 9h45 e param dentro do galpão, a poucos metros do casco. Quem desce na plataforma dá de cara com uma muralha de aço preto.',
        fact: 'O porto abriu esta doca em 1911, funda o bastante para o Olympic e o Titanic.',
        shots: [[15, [20.4, 6.2, 104], [19.4, 25, 112], [9, 12, 40], [3, 21, 20], 54], [11, [86, 10.4, 84], [82, 9.8, 60], [56, 7, -26], [56, 7, -40], 44], [13, [22.6, 6.1, -26], [21.4, 6.1, 8], [13, 13, 70], [12, 14, 80], 54]]
    },
    {
        id: 'passarelas', act: 'O embarque', kind: 'voyage', T: at(10, 11, 24), rate: 5, when: '10 de abril · perto das 11h30', title: 'Cada classe, uma porta',
        text: 'A primeira classe sobe por passarelas no andar de cima do galpão. A terceira espera no chão do cais, onde os médicos examinam os passageiros antes de liberar a entrada.',
        fact: 'Embarcam aqui 920 passageiros: 179 na primeira classe, 247 na segunda e 494 na terceira.',
        shots: [[13, [21.8, 6.1, 95], [21, 6.1, 91.5], [22.4, 5.7, 76], [20.6, 6, 74], 52], [12, [23.6, 7.2, 60], [22.6, 8.6, 54], [20, 9.4, 40], [18, 9.2, 38], 46], [12, [13.4, 20.5, 34], [13.4, 20.4, 12], [25, 4, -10], [24, 4, -34], 60]]
    },
    {
        id: 'southampton', act: 'A partida', kind: 'voyage', T: at(10, 11, 59, 48), rate: 4, when: '10 de abril de 1912 · 12:00', title: 'O navio solta as amarras',
        text: 'Ao meio-dia de uma quarta-feira, o maior objeto móvel já construído deixa o cais, puxado por rebocadores. São 269 metros de aço, 46 mil toneladas e quatro chaminés. O destino é Nova York.',
        fact: 'O casco leva mais de três milhões de rebites. O navio custou cerca de 1,5 milhão de libras.',
        shots: [[14, [-158, 62, 316], [-136, 44, 276], [4, 8, 30], [2, 12, 20], 44], [12, [20.8, 6.6, -128], [20.8, 6.6, -112], [3, 13, 30], [3, 15, 40], 52], [13, [-58, 7, 176], [-64, 8, 140], [0, 18, 60], [0, 19, 30], 48]]
    },
    {
        id: 'newyork', act: 'A partida', kind: 'voyage', T: at(10, 12, 6, 10), rate: 4, when: '10 de abril · logo após a partida', title: 'Por pouco mais de um metro',
        text: 'A água deslocada pelo casco arrebenta os cabos do vapor New York, atracado no caminho. Ele gira e avança de popa contra o Titanic. O rebocador Vulcan o segura a tempo.',
        quote: { text: 'Não houve dano, mas na hora pareceu encrenca.', who: 'Joseph Bell, chefe de máquinas, em carta de 11 de abril de 1912' },
        shots: [[13, [13.6, 23.4, 66], [13.6, 22.4, 52], [34, 6, 20], [22, 4, -36], 58], [13, [30, 8, -262], [27, 12, -318], [24, 9, -120], [20, 10, -150], 46]]
    },
    {
        id: 'escadaria', act: 'A bordo', kind: 'room', T: at(10, 14), room: 'staircase', when: 'Convés A · primeira classe', title: 'A Grande Escadaria',
        text: 'Carvalho entalhado, corrimão de ferro e bronze, um domo de vidro no alto. No patamar, duas figuras cercam o relógio: Honra e Glória coroando o Tempo.',
        fact: 'Não existe foto conhecida desta escadaria no Titanic. As imagens que circulam são do navio-irmão, o Olympic.',
        tip: 'Toque no chão para andar até lá. Arraste para olhar em volta.'
    },
    {
        id: 'recepcao', act: 'A bordo', kind: 'room', T: at(10, 18), room: 'reception', when: 'Convés D · primeira classe', title: 'Antes do jantar',
        text: 'É aqui que a primeira classe se encontra antes de comer, entre cadeiras de vime e vasos de palmeira. O grupo de Wallace Hartley toca perto do piano. Atrás da escadaria ficam os elevadores.',
        fact: 'Eram quatro elevadores elétricos de passageiros, três na primeira classe e um na segunda. Cada um levava doze pessoas.'
    },
    {
        id: 'jantar', act: 'A bordo', kind: 'room', T: at(10, 18, 20), room: 'dining', when: 'Convés D · primeira classe', title: 'O Salão de Jantar',
        text: 'O maior salão flutuante do mundo recebe 554 pessoas de uma vez. Jantares de dez pratos, porcelana com friso azul e dourado, abajures em cada mesa.',
        fact: 'Na última noite serviram consomê Olga, salmão com molho mousseline e filé mignon Lili, entre outros pratos.',
        tip: 'Os círculos de luz no chão levam a outros cômodos.'
    },
    {
        id: 'terceira', act: 'A bordo', kind: 'room', T: at(10, 18, 40), room: 'third', when: 'Convés F · terceira classe', title: 'Lá embaixo, outra viagem',
        text: 'Mais de 700 pessoas viajam na terceira classe: famílias inteiras deixando a Europa para sempre. As cabines são simples, limpas e têm luz elétrica. Para todos eles, há duas banheiras.',
        fact: 'A passagem de terceira custava em torno de 7 libras, com refeições incluídas.'
    },
    {
        id: 'cherbourg', act: 'A travessia', kind: 'voyage', T: at(10, 18, 54), rate: 12, when: '10 de abril · 19:00', title: 'Cherbourg, França',
        text: 'Ao anoitecer, dois barcos trazem os passageiros de Paris. Embarcam o milionário John Jacob Astor e Margaret Brown, que a história chamaria de Inafundável Molly Brown.',
        fact: 'Um desses barcos, o Nomadic, ainda existe. Foi restaurado e está em Belfast, a cidade onde o Titanic nasceu.',
        shots: [[11, [-82, 9, 104], [-54, 10, 74], [-14, 9, 20], [-14, 10, 12], 42], [11, [-128, 46, 150], [-104, 40, 128], [40, 12, -40], [70, 12, -90], 40], [8, [40, 30, -30], [34, 28, 4], [-640, 10, 60], [-640, 12, 40], 30]]
    },
    {
        id: 'suite', act: 'A travessia', kind: 'room', T: at(11, 10), room: 'suite', when: 'Convés B · suíte B-52', title: 'A suíte do dono',
        text: 'J. Bruce Ismay, presidente da White Star Line, viaja com quarto, sala e convés privativo. Do outro lado do navio, Charlotte Cardeza ocupa a suíte gêmea com o filho e os criados.',
        fact: 'O preço mais citado para essas suítes é 870 libras. O bilhete mais caro que se sabe ter sido vendido, o do grupo de Cardeza, custou 512.'
    },
    {
        id: 'queenstown', act: 'A travessia', kind: 'voyage', T: at(11, 13, 0), rate: 60, when: '11 de abril · pouco depois das 13:00', title: 'A última terra',
        text: 'Em Queenstown, na Irlanda, sobem os últimos 123 passageiros. Quando a âncora é recolhida, há cerca de 2.208 pessoas a bordo. E lugar nos botes para 1.178.',
        fact: 'Eugene Daly, da terceira classe, tocou "Erin\'s Lament" na gaita irlandesa enquanto a costa sumia. Ele sobreviveu e depois pediu 50 dólares pela gaita perdida.',
        shots: [[11, [78, 20, 214], [62, 26, 176], [-14, 15, 0], [-24, 16, -30], 42], [8, [-56, 8.5, 86], [-42, 7.5, 64], [-18, 5.5, 36], [-18, 6, 30], 44], [8, [9, 24.3, -91], [7, 24, -97], [-150, 26, -1075], [-150, 26, -1075], 34]]
    },
    {
        id: 'atlantico', act: 'A travessia', kind: 'voyage', T: at(13, 15, 0), rate: 60, when: '13 de abril · alto-mar', title: 'Atlântico Norte',
        text: 'Mar calmo, céu limpo, 519 milhas em um dia. O navio avança a mais de 21 nós. Pelo rádio chegam os primeiros avisos de gelo à frente.',
        fact: 'Na noite anterior o rádio quebrou. Phillips e Bride passaram a madrugada consertando, e os telegramas dos passageiros se acumularam.',
        shots: [[13, [88, 13, 176], [70, 9, 120], [0, 14, 40], [0, 15, 10], 42], [12, [30, 46, -176], [18, 42, -140], [0, 14, 0], [0, 14, 40], 48], [12, [-46, 4.5, 150], [-34, 5, 128], [0, 12, 96], [0, 12, 70], 50]]
    },
    {
        id: 'ginasio', act: 'Vida a bordo', kind: 'room', T: at(13, 15, 20), room: 'gym', when: 'Convés dos Botes · primeira classe', title: 'Camelo elétrico',
        text: 'Cavalo e camelo mecânicos, bicicletas com mostrador, aparelhos de remo. O instrutor Thomas McCawley recebe os passageiros de flanela branca. Homens, mulheres e crianças têm horários separados.',
        fact: 'McCawley morreu no naufrágio. Relatos dizem que dispensou o colete porque achava que atrapalharia a nadar.'
    },
    {
        id: 'banho', act: 'Vida a bordo', kind: 'room', T: at(13, 15, 40), room: 'turkish', when: 'Convés F · primeira classe', title: 'O banho turco',
        text: 'Vapor, massagem e descanso sob lanternas de bronze, entre azulejos azuis e verdes. Custa um dólar, com a piscina incluída. Mulheres usam de manhã, homens à tarde.',
        fact: 'Em 2005, robôs da expedição de James Cameron entraram aqui e encontraram os azulejos e a teca ainda no lugar.'
    },
    {
        id: 'piscina', act: 'Vida a bordo', kind: 'room', T: at(13, 16), room: 'pool', when: 'Convés F · primeira classe', title: 'Piscina de água do mar',
        text: 'Uma piscina coberta e aquecida, coisa rara em 1912. O mergulho custa um xelim, com traje de banho emprestado. Fica abaixo da linha d\'água, perto de onde o mar vai entrar.'
    },
    {
        id: 'leitura', act: 'Vida a bordo', kind: 'room', T: at(13, 16, 20), room: 'writing', when: 'Convés A · primeira classe', title: 'Cartas para casa',
        text: 'Mesas claras, papel timbrado e silêncio. As cartas escritas aqui descem para o correio de bordo, onde cinco funcionários separam a correspondência durante a viagem.',
        fact: 'O navio levava 3.364 sacos de correio, segundo o Museu Postal dos Estados Unidos.'
    },
    {
        id: 'cafe', act: 'Vida a bordo', kind: 'room', T: at(13, 16, 40), room: 'cafe', when: 'Convés B · primeira classe', title: 'Uma calçada de Paris',
        text: 'Treliça, hera e mesinhas de vime junto à janela, com garçons franceses. O Café Parisien era novidade do Titanic e virou ponto dos passageiros mais jovens.'
    },
    {
        id: 'caldeiras', act: 'Vida a bordo', kind: 'room', T: at(13, 17), room: 'boiler', when: 'Porão · Sala de Caldeiras 6', title: 'O coração de fogo',
        text: 'Vinte e nove caldeiras, 159 fornalhas e 600 toneladas de carvão por dia, jogadas à mão por turnos de foguistas cobertos de fuligem. É por aqui que a água vai entrar.',
        fact: 'O carvão de um depósito vizinho pegou fogo antes da partida. Os foguistas só terminaram de retirá-lo no sábado, 13 de abril.'
    },
    {
        id: 'domingo', act: 'Domingo, 14 de abril', kind: 'voyage', T: at(14, 10, 30), rate: 60, when: '14 de abril · 10:30', title: 'O exercício que não houve',
        text: 'O capitão Smith conduz o culto da manhã no salão de jantar. O exercício de botes previsto para o domingo não acontece. Os passageiros não sabem em que bote deveriam entrar.',
        fact: 'Doze cães viajavam a bordo. Três se salvaram, todos pequenos.',
        shots: [[13, [10.4, 20.2, 50], [10.4, 20.2, 40], [10.8, 19.6, 20], [10.8, 19.6, 8], 54], [13, [26, 26, -120], [22, 25, -108], [0, 16, -90], [0, 16, -80], 46]]
    },
    {
        id: 'avisos', act: 'Domingo, 14 de abril', kind: 'voyage', T: at(14, 13, 30), rate: 60, when: '14 de abril · começo da tarde', title: 'Gelo à frente',
        text: 'O Caronia avisa de manhã. O Baltic avisa antes da uma da tarde, e Smith passa a mensagem a Ismay. O navio não reduz: com tempo claro, manter a velocidade era o costume da época.',
        shots: [[14, [6, 30, 62], [5, 29, 70], [0, 16, 200], [0, 14, 220], 48], [13, [-90, 10, 170], [-104, 12, 120], [0, 15, 40], [0, 15, 10], 40]]
    },
    {
        id: 'poente', act: 'Domingo, 14 de abril', kind: 'voyage', T: at(14, 18, 36), rate: 24, until: at(14, 18, 54), when: '14 de abril · 18:40', title: 'O último pôr do sol',
        text: 'O sol desce quase na direção da proa. Às sete da noite faz 6 graus; às nove, menos de 1. Quem passeava no convés entra por causa do frio.',
        fact: 'Lightoller mandou avisar o carpinteiro: a água doce podia congelar nos canos.',
        shots: [[15, [-2.6, 17, 113], [-2.4, 17.1, 121], [-3, 15.9, 160], [-5, 15.9, 162], 52], [14, [-38, 14, 92], [-30, 14, 112], [0, 13, 122], [0, 14, 128], 44], [13, [-14, 13.5, 146], [-24, 13, 152], [1, 14.5, 126], [0, 14, 118], 42]]
    },
    {
        id: 'gatti', act: 'Domingo, 14 de abril', kind: 'room', T: at(14, 20), room: 'restaurant', when: '14 de abril · à noite', title: 'O jantar do capitão',
        text: 'O restaurante de Luigi Gatti é pago à parte. Nesta noite os Widener, da Filadélfia, recebem o capitão Smith para jantar.',
        fact: 'Dos quase setenta funcionários de Gatti, só três sobreviveram: as caixas Ruth Bowker e Mabel Martin e o secretário Paul Maugé.'
    },
    {
        id: 'calmaria', act: 'Domingo, 14 de abril', kind: 'room', T: at(14, 21), room: 'bridge', when: '14 de abril · 21:00', title: 'Calmaria',
        text: 'Smith sobe à ponte e conversa com o segundo oficial, Charles Lightoller. Sem vento, não há espuma na base dos icebergs, e fica mais difícil vê-los. O capitão se recolhe e pede que o chamem se houver dúvida.',
        quote: { text: '"Não há muito vento." "Não, está uma calmaria."', who: 'Conversa de Smith e Lightoller, contada por Lightoller no inquérito britânico' }
    },
    {
        id: 'salao', act: 'Domingo, 14 de abril', kind: 'room', T: at(14, 22, 20), room: 'lounge', when: 'Convés A · primeira classe', title: 'O salão mais bonito',
        text: 'Carvalho entalhado no estilo de Versalhes, lareira de mármore, estante com livros para emprestar. Nesta noite de domingo, as luzes se apagam antes da meia-noite.',
        fact: 'Por volta de 00:15, já depois da colisão, a orquestra se reuniu aqui e começou a tocar.'
    },
    {
        id: 'fumar', act: 'Domingo, 14 de abril', kind: 'room', T: at(14, 22, 50), room: 'smoking', when: '14 de abril · perto das 23:00', title: 'Cartas e charutos',
        text: 'Mogno com madrepérola, vitrais e mesas de jogo. O salão é só dos homens, e ainda há gente acordada quando o navio bate. Muitos sentem apenas um tremor.',
        fact: 'Um camareiro contou ter visto Thomas Andrews sozinho aqui perto do fim. Mas ele saiu no bote 15, por volta de 01:40, e outros viram Andrews no convés depois disso.'
    },
    {
        id: 'marconi', act: 'A noite', kind: 'room', T: at(14, 23), room: 'marconi', when: '14 de abril · 23:00', title: 'O aviso ignorado',
        text: 'O operador Jack Phillips está atolado de telegramas dos passageiros. O Californian, a poucas milhas, avisa que parou cercado de gelo. Phillips corta a conversa. Pouco depois, o operador do Californian desliga o rádio e vai dormir.',
        quote: { text: 'Cale-se, cale-se, estou ocupado. Estou trabalhando com Cape Race.', who: 'Resposta do Titanic, segundo Cyril Evans, operador do Californian, ao Senado dos EUA' }
    },
    {
        id: 'noite', act: 'A noite', kind: 'voyage', T: T_HIT - 480, rate: 12, when: '14 de abril · 23:32', title: 'Uma noite sem lua',
        text: 'O mar está liso como vidro. Sem ondas quebrando na base, um iceberg quase não se vê. Os vigias estão sem binóculos. O navio segue a 22 nós e meio.',
        quote: { text: 'Teríamos visto um pouco antes. O bastante para desviar.', who: 'Frederick Fleet, vigia, ao Senado dos EUA, sobre a falta de binóculos' },
        shots: [[13, [92, 8, 190], [74, 12, 140], [0, 16, 40], [0, 17, 10], 42], [13, [3.4, 33.5, 100], [2.4, 33.2, 101], [0, 19, 200], [0, 20, 230], 52]]
    },
    {
        id: 'iceberg', act: 'A noite', kind: 'voyage', T: T_HIT - 37, rate: 1, until: T_HIT + 32, when: '14 de abril · 23:39', title: '"Iceberg bem à frente!"',
        text: 'Frederick Fleet toca o sino três vezes. Na ponte, Murdoch manda guinar e parar as máquinas. São 37 segundos até o gelo raspar o casco, abaixo da linha d\'água.',
        fact: 'A ordem "hard a-starboard" virava a proa para bombordo. O comando ainda se referia à cana do leme, como nos veleiros.',
        shots: [[13, [-1, 34.4, 98.6], [-1.1, 34.3, 98.9], [-6, 16, 250], [-9, 15, 230], 40], [15, [30, 33, 24], [24, 29, 46], [2, 10, 330], [-14, 10, 210], 44], [14, [-7.5, 22.4, 58], [-7, 22, 56], [-26, 13, 108], [-32, 12, 82], 66], [16, [-78, 20, 176], [-96, 22, 130], [-14, 9, 74], [-12, 10, 40], 50], [14, [-7, 18, -108], [-9, 19, -95], [-20, 8, -140], [-60, 8, -330], 60]]
    },
    {
        id: 'sala6', act: 'O naufrágio', kind: 'room', room: 'boiler', T: T_HIT - 11, rate: 1, when: '14 de abril · 23:40', title: 'Lá embaixo, a água entra',
        text: 'Sala de Caldeiras 6, no mesmo minuto. O foguista-líder Frederick Barrett conversa com um engenheiro quando o costado cede e a água jorra por boreste. Os dois correm para a sala vizinha pouco antes de a porta estanque fechar.',
        fact: 'Barrett contou ao Senado americano que a água entrou uns 60 centímetros acima do piso.',
        tour: [[13, [-1.6, 1.62, 4.2], [-1.2, 1.6, 2.9], [2.4, 1.3, -1.4], [3.4, 1.3, -2], 58], [15, [-4.6, 1.66, 2.6], [-3.4, 1.62, 1.8], [7, .8, -1.6], [6.4, .7, -1.4], 56], [14, [1.6, 1.9, 2.8], [.6, 2, 2.2], [-3.4, 1, -4], [-1, 1, -4.4], 62]]
    },
    {
        id: 'gelo', act: 'O naufrágio', kind: 'voyage', T: at(14, 23, 46), rate: 12, when: '14 de abril · 23:46', title: 'Gelo no convés',
        text: 'Pedaços do iceberg caem no convés de proa, e alguns passageiros brincam de chutá-los. Lá embaixo ninguém brinca. Em dez minutos há mais de dois metros de água na Sala de Caldeiras 6.',
        shots: [[13, [7, 15, 92], [5, 14, 92], [-6, 10, 86], [-8, 10, 80], 58], [13, [-60, 8, 150], [-46, 7, 136], [-6, 5, 92], [-8, 5, 76], 42]]
    },
    {
        id: 'sentenca', act: 'O naufrágio', kind: 'voyage', T: at(15, 0, 2), rate: 12, when: '15 de abril · 00:05', title: 'Uma hora, uma hora e meia',
        text: 'Seis compartimentos estão abertos ao mar. O navio aguentaria quatro. Thomas Andrews, que o projetou, dá a notícia ao capitão Smith. O vapor ruge pelas chaminés.',
        quote: { text: 'O senhor Andrews dá ao navio de uma hora a uma hora e meia.', who: 'Capitão Smith, segundo o quarto oficial Joseph Boxhall, no inquérito britânico' },
        shots: [[14, [-70, 30, 150], [-58, 34, 110], [0, 22, 40], [0, 26, 20], 46], [13, [112, 12, 88], [96, 14, 40], [0, 18, 10], [0, 20, -10], 40]]
    },
    {
        id: 'correio', act: 'O naufrágio', kind: 'room', room: 'mail', T: at(15, 0, 7, 30), rate: 14, when: '15 de abril · 00:10', title: 'O correio alaga',
        text: 'A sala do correio é das primeiras a encher. Os cinco funcionários tentam levar para cima uns duzentos sacos de cartas registradas, com a água subindo atrás deles. Nenhum dos cinco sobreviveu.',
        fact: 'Oscar Woody, um deles, fazia aniversário naquele 15 de abril.',
        tour: [[15, [.3, 1.62, 4], [.6, 1.64, 2.9], [.7, 1, -1.6], [.4, .8, -2], 62], [14, [-1.4, 1.7, -2.4], [-.9, 1.74, -1.8], [2.4, .6, 1.6], [2.7, .7, 2.6], 60]],
        shots: [[14, [-52, 5, 158], [-40, 4, 140], [-2, 6, 96], [-4, 6, 90], 42], [12, [38, 6, 150], [30, 5, 128], [0, 8, 90], [0, 8, 80], 44]]
    },
    {
        id: 'cqd', act: 'O naufrágio', kind: 'voyage', T: at(15, 0, 22), rate: 20, when: '15 de abril · 00:25', title: 'CQD, SOS',
        text: 'Pelos fios esticados entre os mastros, Phillips pede socorro. No Carpathia, a 58 milhas, o operador Harold Cottam ouve e corre para acordar o capitão. Arthur Rostron manda dar meia-volta.',
        quote: { text: 'Mande SOS. É o sinal novo, e pode ser sua última chance de usar.', who: 'Harold Bride, brincando com Phillips, como contou ao New York Times em 19 de abril de 1912' },
        shots: [[14, [24, 36, 14], [20, 38, 22], [0, 33, 38], [0, 36, 46], 54], [13, [-120, 40, 70], [-104, 44, 30], [0, 34, 10], [0, 36, -10], 44]]
    },
    {
        id: 'botes', act: 'O naufrágio', kind: 'voyage', T: launch('7') - 30, board: entry('7'), rate: 14, until: at(15, 0, 54), when: '15 de abril · 00:40', title: 'Mulheres e crianças primeiro',
        text: 'O primeiro bote desce com 28 pessoas em 65 lugares. Muita gente prefere o calor do navio ao mar escuro. Sobe o primeiro foguete de socorro. A orquestra toca no convés.',
        quote: { text: 'Ponha o colete e ande por aí, para que os passageiros vejam.', who: 'Thomas Andrews à camareira Annie Robinson, que contou isso no inquérito britânico' },
        fact: 'O padeiro-chefe Charles Joughin mandou pão para os botes: treze homens, quatro pães cada um.',
        shots: [[15, [-46, 21, 62], [-40, 12, 50], [-14, 15, 42], [-15, 7, 38], 46], [13, [-11.4, 20.6, 76], [-11.2, 20.5, 66], [-13, 19.6, 30], [-13, 19.4, 20], 58], [15, [-150, 20, 110], [-130, 24, 60], [0, 56, 40], [0, 44, 20], 58]]
    },
    {
        id: 'casal', act: 'O naufrágio', kind: 'voyage', T: launch('8') - 150, board: entry('8'), rate: 8, when: `15 de abril · ${hour(launch('8'))}`, title: 'Ida e Isidor Straus',
        text: 'Isidor Straus, um dos donos da loja Macy\'s, recusa um lugar enquanto houver mulheres e crianças a bordo. Ida quase entra no bote 8, volta e fica com ele. A criada, Ellen Bird, embarca.',
        quote: { text: 'Vivemos juntos por muitos anos. Aonde você for, eu vou.', who: 'Ida Straus, segundo o camareiro Alfred Crawford, ao Senado dos EUA' },
        fact: 'No bote 8, a condessa de Rothes assumiu o leme por boa parte da noite.',
        shots: [[14, [8.4, 15.6, 50], [8.4, 15.4, 47], [12.5, 14.4, 34.6], [12.8, 14.2, 32], 56], [14, [34, 12, 60], [30, 8, 48], [14, 10, 35], [15, 5, 35], 48], [13, [66, 8, 84], [58, 9, 60], [6, 14, 34], [6, 14, 24], 44]]
    },
    {
        id: 'corredor', act: 'O naufrágio', kind: 'room', room: 'scotland', T: at(15, 1, 1, 30), rate: 12, when: '15 de abril · 01:02', title: 'O mar no corredor',
        text: 'Scotland Road corre por dentro do navio, no Convés E. A água aparece na ponta de baixo e avança pelo piso. Famílias da terceira classe passam com o que conseguem carregar, no rumo da popa.',
        fact: 'O apelido do corredor vem de uma rua operária de Liverpool.',
        tour: [[15, [.88, 1.74, -9.7], [.86, 1.7, -8.4], [-.1, 1.25, 1], [0, 1.1, 6], 58], [14, [.86, 1.5, 3.1], [.8, 1.62, 2.2], [-.1, .7, 8], [0, .6, 9.6], 60]]
    },
    {
        id: 'bote1', act: 'O naufrágio', kind: 'voyage', T: launch('1') - 30, rate: 8, when: `15 de abril · ${hour(launch('1'))}`, title: 'Doze pessoas em quarenta lugares',
        text: 'O bote 1 desce quase vazio: cinco passageiros e sete tripulantes. Entre eles está o casal Cosmo e Lucy Duff-Gordon. O inquérito quis saber por que não voltaram para buscar ninguém.',
        fact: 'Duff-Gordon deu cinco libras a cada tripulante. Disse que era para repor o que perderam; muita gente viu suborno.',
        shots: [[14, [-34, 11, 88], [-32, 8, 84], [-15, 9, 66], [-16, 4, 66], 46], [13, [-60, 4, 96], [-50, 4, 84], [-14, 8, 64], [-14, 7, 58], 42]]
    },
    {
        id: 'foguetes', act: 'O naufrágio', kind: 'voyage', T: ROCKETS[4] - 5, rate: 1, when: `15 de abril · ${hour(ROCKETS[4])}`, title: 'Oito foguetes brancos',
        text: 'Joseph Boxhall dispara um foguete a cada poucos minutos. Há luzes de um navio no horizonte, mas ninguém responde. No Californian, parado no gelo, oficiais veem os clarões e não acordam o operador de rádio.',
        quote: { text: 'Sim, pode continuar com isso.', who: 'Capitão Smith, quando Boxhall avisou que soltaria os foguetes. Inquérito britânico' },
        shots: [[21, [-250, 6, 210], [-236, 7, 196], [0, 92, 60], [0, 96, 60], 58], [12, [150, 5, 190], [140, 6, 170], [0, 20, 40], [0, 20, 20], 40]]
    },
    {
        id: 'portoes', act: 'O naufrágio', kind: 'voyage', T: at(15, 1, 20), rate: 12, when: '15 de abril · 01:20', title: 'A terceira classe procura a saída',
        text: 'Muita gente se perde em corredores que nunca tinha visto. O camareiro John Hart contou que guiou dois grupos de mulheres e crianças até os botes 8 e 15. Daniel Buckley contou que um marinheiro trancou um portão e um passageiro arrebentou a fechadura.',
        fact: 'O relatório britânico negou que houvesse discriminação. Salvaram-se 62% da primeira classe e 25% da terceira.',
        shots: [[14, [2.8, 28.2, -109.7], [2.4, 27, -104], [-0.8, 19.9, -86.4], [-0.8, 20, -80], 58], [13, [44, 26, -128], [36, 27, -112], [0, 20, -90], [0, 21, -80], 46]]
    },
    {
        id: 'bote14', act: 'O naufrágio', kind: 'voyage', T: launch('14') - 90, board: entry('14'), rate: 8, when: `15 de abril · ${hour(launch('14'))}`, title: 'Tiros no convés',
        text: 'A calma acabou. No bote 14, o quinto oficial Harold Lowe dispara três vezes ao lado do casco para conter quem tenta pular. Ninguém é atingido.',
        fact: 'Lowe contou ao Senado americano que atirou rente ao costado, para que todos vissem e ouvissem.',
        shots: [[14, [7.8, 23, -37.7], [8, 23, -41], [11.1, 23.1, -51.7], [11.6, 23, -54], 56], [14, [40, 14, -30], [36, 10, -34], [14, 19, -52], [14, 12, -53], 48]]
    },
    {
        id: 'proa', act: 'O naufrágio', kind: 'voyage', T: at(15, 1, 28), rate: 20, until: at(15, 1, 40), when: '15 de abril · 01:30', title: 'A proa desaparece',
        text: 'O nome na proa já está sob a água. O chão inclina. Os botes agora saem lotados, e restam cada vez menos. Na sala de rádio, Phillips continua transmitindo: CQD, SOS.',
        shots: [[14, [74, 8, 170], [66, 10, 130], [0, 12, 60], [0, 14, 30], 44], [13, [138, 20, 20], [120, 16, -20], [0, 16, 0], [0, 16, -10], 42], [13, [16, 7, 132], [15, 8, 118], [2, 14, 70], [1, 16, 40], 54]]
    },
    {
        id: 'bote15', act: 'O naufrágio', kind: 'voyage', T: launch('15') + 60, rate: 8, when: `15 de abril · ${hour(launch('15') + 60)}`, title: 'Um bote sobre o outro',
        text: 'A água que o navio despeja pelo costado empurra o bote 13 para baixo do 15, que vem descendo. Os gritos não chegam ao convés. Alguém corta os cabos a tempo, e o 13 escapa por pouco.',
        fact: 'O professor Lawrence Beesley estava no bote 13. Publicou seu relato ainda em 1912.',
        shots: [[14, [-38, 8, -30], [-36, 5, -36], [-16, 10, -57], [-17, 6, -58], 48], [13, [-26, 3, -82], [-27, 3, -78], [-16, 10, -58], [-18, 5, -56], 58]]
    },
    {
        id: 'bote4', act: 'O naufrágio', kind: 'voyage', T: launch('4') - 40, board: entry('4'), rate: 8, when: `15 de abril · ${hour(launch('4'))}`, title: 'Astor pergunta o número do bote',
        text: 'John Jacob Astor ajuda a mulher, Madeleine, que está grávida, a entrar no bote 4. Pergunta se pode ir junto. Lightoller diz que não. Astor pergunta o número do bote e volta para o convés.',
        fact: 'A bombordo, Lightoller só aceitava mulheres e crianças. A boreste, Murdoch deixava homens entrarem quando não havia mulheres por perto.',
        shots: [[14, [40, 9, 80], [36, 7, 74], [13, 9, 56], [15, 4, 56], 46], [13, [70, 5, 110], [60, 6, 90], [4, 12, 56], [4, 12, 44], 42]]
    },
    {
        id: 'salaovazio', act: 'O naufrágio', kind: 'room', room: 'dining', T: at(15, 1, 57), rate: 9, when: '15 de abril · perto das 02:00', title: 'O salão vazio',
        text: 'No salão onde a primeira classe jantou, não há mais ninguém. O mar passa pela porta da recepção e avança entre as mesas. As cadeiras começam a boiar com as luzes ainda acesas.',
        tour: [[15, [-3.4, 1.7, -8], [-2.6, 1.7, -5.6], [0, 1, 6], [0, .9, 9], 58], [15, [2.6, 1.8, 1.8], [3.6, 1.72, 3.4], [7.6, .5, 11], [8.4, .3, 12], 60]]
    },
    {
        id: 'ismay', act: 'O naufrágio', kind: 'voyage', T: launch('C') - 60, rate: 8, when: `15 de abril · ${hour(launch('C'))}`, title: 'O dono do navio embarca',
        text: 'O desmontável C começa a descer. J. Bruce Ismay, presidente da White Star Line, entra. Disse depois que havia lugar e que ninguém mais apareceu. Sobreviveu e foi massacrado pela imprensa.',
        shots: [[14, [-38, 8, 84], [-34, 6, 80], [-13, 10, 63], [-14, 5, 64], 46], [13, [-70, 6, 104], [-62, 7, 84], [-6, 12, 56], [-6, 13, 44], 42]]
    },
    {
        id: 'ultimobote', act: 'O naufrágio', kind: 'voyage', T: launch('D') - 60, board: entry('D'), rate: 7, when: `15 de abril · ${hour(launch('D'))}`, title: 'O último bote',
        text: 'Tripulantes dão os braços em volta do desmontável D e só deixam passar mulheres e crianças. Um homem registrado como Hoffman entrega dois meninos pequenos. Era Michel Navratil, que os tinha levado da mãe.',
        fact: 'A versão tradicional põe os meninos neste bote; alguns pesquisadores apontam o 11. A mãe os reconheceu depois pelos jornais.',
        shots: [[14, [36, 7, 84], [32, 5, 80], [11, 9, 63], [12, 4, 64], 46], [13, [80, 8, 120], [68, 9, 98], [2, 14, 50], [2, 16, 36], 44]]
    },
    {
        id: 'orquestra', act: 'O naufrágio', kind: 'voyage', T: at(15, 2, 6, 30), rate: 5, when: '15 de abril · 02:07', title: 'A orquestra',
        text: 'Os oito músicos de Wallace Hartley tocam desde a meia-noite e quinze, primeiro no salão, depois perto dos botes. Podiam ter tentado se salvar. Nenhum sobreviveu.',
        fact: 'Ninguém sabe ao certo qual foi a última música. Harold Bride falou em "Autumn"; outros lembraram o hino "Nearer, My God, to Thee".',
        shots: [[14, [7.3, 15.6, 15], [7.2, 14.4, 20], [6.8, 11.2, 36.9], [6.8, 11, 38], 58], [13, [-76, 12, 80], [-66, 13, 56], [0, 16, 30], [0, 18, 14], 44]]
    },
    {
        id: 'guggenheim', act: 'O naufrágio', kind: 'voyage', T: at(15, 2, 9), rate: 5, when: '15 de abril · 02:10', title: 'Em traje de noite',
        text: 'O milionário Benjamin Guggenheim aparece no convés com o secretário, Victor Giglio, os dois vestidos para a noite. Antes, tinha deixado um recado com o camareiro Henry Etches.',
        quote: { text: 'Se algo me acontecer, diga à minha esposa que fiz o melhor que pude para cumprir meu dever.', who: 'Recado entregue por Etches, New York Times, 20 de abril de 1912' },
        fact: 'A frase sobre afundar "como cavalheiros" vem do mesmo relato, e há quem ache que o jornal a enfeitou.',
        shots: [[14, [54, 16, -20], [46, 17, -8], [6, 19, 14], [6, 17, 22], 42], [13, [-60, 24, -40], [-50, 24, -20], [0, 21, 6], [0, 18, 20], 44]]
    },
    {
        id: 'luzes', act: 'O naufrágio', kind: 'room', room: 'engine', T: at(15, 2, 11), rate: 4, when: '15 de abril · 02:12', title: 'As luzes continuam acesas',
        text: 'Lá embaixo, engenheiros, eletricistas e foguistas mantiveram o vapor e os dínamos. É por eles que ainda há luz, bombas e rádio. Nenhum dos engenheiros voltou.',
        fact: 'Dos 325 homens das máquinas, 72 se salvaram, segundo o relatório britânico.',
        tour: [[14, [.7, 1.7, 9.2], [.5, 1.74, 7.4], [0, 2.8, 0], [0, 3.4, -3], 62], [13, [-1.3, 1.6, -8.6], [-.9, 1.62, -8.2], [1.2, 1.3, -5.6], [1.2, 1.4, -4.4], 56]],
        shots: [[14, [120, 9, -150], [104, 9, -120], [0, 18, -20], [0, 18, -10], 44], [13, [-150, 6, 60], [-132, 7, 20], [0, 20, -10], [0, 22, -20], 40]]
    },
    {
        id: 'ponte', act: 'O naufrágio', kind: 'voyage', T: at(15, 2, 13, 40), rate: 3, until: at(15, 2, 16, 8), when: '15 de abril · 02:14', title: 'O mar chega à ponte',
        text: 'O último bote partiu há dez minutos. Mais de 1.500 pessoas continuam a bordo, subindo para a popa. A água toma o Convés dos Botes. A primeira chaminé cai.',
        quote: { text: 'Vocês não podem fazer mais nada. Cuidem de si.', who: 'Capitão Smith aos operadores de rádio, segundo Harold Bride, ao Senado dos EUA' },
        shots: [[14, [58, 18, 120], [48, 16, 96], [0, 16, 50], [0, 18, 30], 52], [13, [-128, 24, 40], [-112, 22, 0], [0, 20, 10], [0, 24, -20], 46], [13, [-42, 30, 96], [-36, 28, 80], [-2, 18, 30], [0, 22, 10], 54]]
    },
    {
        id: 'multidao', act: 'O naufrágio', kind: 'voyage', T: at(15, 2, 16, 8), rate: 1, until: T_LIGHTS - 16, when: '15 de abril · 02:16', title: 'Todos para a popa',
        text: 'Quem ficou sobe o convés inclinado e se agarra a bancos, guinchos e grades. O padre Thomas Byles, que recusou lugar num bote duas vezes, reza com quem está em volta.',
        fact: 'Byles viajava para celebrar o casamento do irmão, em Nova York.',
        shots: [[14, [3.8, 47.5, -80.8], [3, 48, -84], [-0.8, 48.7, -111.9], [-0.8, 50, -114], 58], [15, [6.6, 15.9, -114], [6, 15.7, -111.5], [-3, 13.8, -99], [-3, 13.8, -97], 54, true], [13, [-90, 14, -150], [-80, 15, -136], [0, 34, -80], [0, 36, -74], 48]]
    },
    {
        id: 'domo', act: 'O naufrágio', kind: 'room', room: 'staircase', T: at(15, 2, 16, 44), rate: 1.4, when: '15 de abril · perto das 02:17', title: 'A Grande Escadaria',
        text: 'O mar sobe pelos degraus. O domo de vidro cede e a água desaba sobre a escada. Ninguém que estava aqui dentro sobreviveu para contar: esta cena é uma reconstituição.',
        fact: 'No destroço, o lugar da escadaria é um vão aberto por onde entram os robôs. A madeira pode ter se soltado e flutuado para fora.',
        tour: [[13, [0, 1.7, -5.4], [0, 1.75, -4.6], [0, 5.6, 2], [0, 4.6, 2.6], 64], [16, [1.6, 1.7, -3.1], [1.05, 1.8, -2.2], [-.5, 1.9, 2], [-.6, 1.1, 2], 66]]
    },
    {
        id: 'quebra', act: 'O naufrágio', kind: 'voyage', T: T_LIGHTS - 14, rate: 1, until: T_SINK + 14, when: '15 de abril · 02:17', title: 'Partido ao meio',
        text: 'As luzes piscam uma vez e se apagam para sempre. O casco se rompe entre a segunda e a terceira chaminés. A proa mergulha. A popa cai de volta na água, se ergue e afunda.',
        quote: { text: 'Foi em parte um rugido, em parte um gemido, em parte um chocalhar, em parte um estrondo.', who: 'Lawrence Beesley, do bote 13, em seu livro de 1912' },
        fact: 'Várias testemunhas disseram que o navio se partiu. O oficial Lightoller negou. A prova só veio em 1985, no fundo do mar.',
        shots: [[24, [-172, 26, 8], [-146, 24, -6], [0, 22, -26], [0, 18, -14], 46], [16, [-66, 22, 30], [-60, 18, 20], [0, 12, -10], [0, 8, -8], 54], [28, [150, 20, -30], [138, 17, -42], [0, 14, -56], [0, 22, -56], 44], [30, [21, 27, -131], [18, 25, -127], [2, 14, -108], [1, 13, -106], 42, true], [25, [-132, 10, -52], [-120, 9, -46], [0, 26, -50], [0, 24, -48], 44], [40, [92, 7, -20], [84, 6, -30], [0, 26, -40], [0, 4, -40], 48]]
    },
    {
        id: 'silencio', act: 'O naufrágio', kind: 'voyage', T: at(15, 2, 21), rate: 1, when: '15 de abril · depois das 02:20', title: 'Dois graus abaixo de zero',
        text: 'O navio levou duas horas e quarenta minutos para afundar. Na água a menos dois graus, poucos resistem mais do que meia hora. Morrem cerca de 1.496 pessoas. Dos vinte botes, só dois resgatam alguém da água.',
        quote: { text: 'Acho que minha cabeça nem chegou a afundar. Pode ter molhado, só isso.', who: 'Charles Joughin, padeiro-chefe, que desceu com a popa e sobreviveu. Inquérito britânico' },
        shots: [[26, [-168, 3.6, 40], [-158, 4.6, 26], [-60, 5, -10], [-50, 9, -30], 46], [30, [140, 30, 90], [150, 60, 100], [0, 0, 0], [0, 0, -10], 50]]
    },
    {
        id: 'volta', act: 'Depois', kind: 'voyage', T: at(15, 3, 0), rate: 10, when: '15 de abril · por volta das 03:00', title: 'Um bote volta',
        text: 'Lowe passa os passageiros do bote 14 para outros botes e volta com ele. Tinha esperado, com medo de que a multidão o virasse. Encontra quatro pessoas vivas. Uma delas morre logo depois.',
        fact: 'O 14 ainda recolheu os sobreviventes do desmontável A, que passaram a noite num bote cheio de água.',
        shots: [[15, [252, 3.6, -42], [248, 3, -46], [235, 1, -54], [234, 1, -55], 50], [14, [206, 7, -86], [212, 6, -80], [240, 1, -50], [240, 1, -48], 46]]
    },
    {
        id: 'virado', act: 'Depois', kind: 'voyage', T: at(15, 3, 25), rate: 10, when: '15 de abril · madrugada', title: 'De pé num bote virado',
        text: 'O desmontável B caiu no mar de cabeça para baixo. Cerca de trinta homens passam a noite em cima dele, entre eles Lightoller, Harold Bride e Archibald Gracie. Lightoller os põe em fila e manda inclinar o corpo a cada onda.',
        shots: [[15, [9.5, 2.1, -4.5], [8.6, 1.8, -1.2], [0, 1.1, 0], [0, 1.1, 0], 44, 'B'], [14, [-13, 4.6, -9], [-9, 3.8, -11], [0, .9, 0], [0, .9, 0], 42, 'B']]
    },
    {
        id: 'chegada', act: 'Depois', kind: 'voyage', T: at(15, 3, 50), rate: 16, when: '15 de abril · 03:50', title: 'Luzes no horizonte',
        text: 'O Carpathia vem a 17 nós e meio, desviando de icebergs no escuro e soltando foguetes para avisar que está a caminho. A bordo há café quente, beliches livres, médicos a postos e botes prontos.',
        quote: { text: 'Parei as máquinas às quatro horas, e já estava perto do primeiro bote.', who: 'Arthur Rostron, capitão do Carpathia, ao Senado dos EUA' },
        shots: [[14, [250, 4, 20], [254, 4, 10], [322, 14, -300], [326, 14, -200], 40], [14, [262, 7, -30], [270, 7, -60], [330, 14, -160], [330, 14, -90], 48]]
    },
    {
        id: 'resgate', act: 'Depois', kind: 'voyage', T: at(15, 4, 40), rate: 40, when: '15 de abril · a partir das 04:10', title: 'Subindo a bordo',
        text: 'O bote 2 encosta às 04:10. Uns sobem por escadas de corda. Crianças são içadas em sacos de lona. O último, o 12, só chega perto das oito e meia, com mais de setenta pessoas.',
        shots: [[14, [282, 6, -128], [288, 6, -112], [326, 12, -66], [326, 12, -60], 50], [14, [236, 10, 40], [246, 10, 20], [330, 14, -60], [330, 14, -60], 42]]
    },
    {
        id: 'carpathia', act: 'Depois', kind: 'voyage', T: at(15, 5, 37), rate: 36, until: at(15, 6, 9), when: '15 de abril · amanhecer', title: 'O Carpathia',
        text: 'O dia nasce entre icebergs. O Carpathia forçou as máquinas por 58 milhas, a noite inteira, para chegar. Recolhe 712 sobreviventes.',
        fact: 'Com a luz do dia, Rostron mandou um oficial contar os icebergs em volta. Só então viu por onde tinha passado.',
        shots: [[16, [226, 5, -206], [238, 6, -178], [330, 14, -60], [330, 14, -60], 46], [16, [240, 9, 60], [226, 11, 40], [330, 14, -66], [330, 14, -70], 50], [16, [-120, 12, -260], [-90, 14, -240], [330, 10, -40], [330, 10, -40], 40]]
    },
    {
        id: 'novayork', act: 'Depois', kind: 'voyage', T: at(15, 6, 1), rate: 2, when: '18 de abril · à noite', title: 'Nova York',
        text: 'Três dias depois, milhares de pessoas esperam no porto. O Carpathia para primeiro no Píer 59, onde o Titanic deveria atracar, e deixa ali treze botes. Só então desembarca os sobreviventes no Píer 54.',
        fact: 'A atriz Dorothy Gibson, do bote 7, estrelou um filme sobre o naufrágio um mês depois. Usou a mesma roupa daquela noite.',
        shots: [[14, [420, 8, 60], [404, 8, 40], [330, 14, -50], [330, 14, -60], 46], [13, [250, 5, -170], [262, 6, -150], [330, 16, -70], [330, 16, -60], 44]]
    },
    {
        id: 'halifax', act: 'Depois', kind: 'voyage', T: at(15, 6, 3), rate: 2, when: 'Abril e maio de 1912', title: 'Os que voltaram para Halifax',
        text: 'O navio de cabos Mackay-Bennett passa treze dias no mar e recolhe 306 corpos. Devolve 116 ao mar. Em Halifax, no Canadá, 150 vítimas estão enterradas, muitas sem nome.',
        fact: 'De Southampton eram 549 dos mortos, a maioria tripulantes.',
        shots: [[14, [-70, 4, 60], [-60, 4, 40], [-10, 2, -120], [0, 3, -160], 46], [13, [-30, 26, 140], [-20, 30, 120], [-22, 0, 0], [-14, 0, -40], 44]]
    },
    {
        id: 'inqueritos', act: 'Depois', kind: 'voyage', T: at(15, 6, 5), rate: 2, when: 'Abril a julho de 1912', title: 'De quem foi a culpa',
        text: 'No dia seguinte ao desembarque, o Senado americano já ouve sobreviventes num hotel de Nova York. São 82 testemunhas. Em Londres, o inquérito de Lord Mersey ouve 97 e conclui: velocidade excessiva entre icebergs.',
        fact: 'O número de botes do Titanic passava do que a lei exigia. A regra era de 1894 e não previa navios desse tamanho.',
        shots: [[14, [150, 5, 60], [160, 6, 30], [330, 12, -76], [330, 12, -90], 40], [13, [-160, 14, -60], [-140, 14, -80], [200, 10, -200], [230, 10, -200], 42]]
    },
    {
        id: 'leis', act: 'Depois', kind: 'voyage', T: at(15, 6, 7), rate: 2, when: 'Janeiro de 1914', title: 'O que mudou',
        text: 'Delegados de treze países fecham em Londres a primeira convenção de segurança no mar. Ela pede bote para todos e rádio de plantão dia e noite. Também cria a Patrulha Internacional do Gelo, que vigia estas águas até hoje.',
        fact: 'A guerra impediu que o texto entrasse em vigor em 1915, como previsto. A versão atual da convenção, a SOLAS, ainda rege os navios.',
        shots: [[15, [-120, 16, 120], [-100, 18, 100], [300, 14, -200], [300, 14, -220], 40], [14, [60, 40, 200], [50, 50, 180], [120, 0, -60], [140, 0, -100], 46]]
    },
    {
        id: 'fundo', act: 'Hoje', kind: 'wreck', sight: 0, when: 'Hoje · 3.800 m de profundidade', title: 'A proa, no escuro',
        text: 'Ficou perdido por 73 anos. Em 1º de setembro de 1985, a equipe de Robert Ballard encontrou o Titanic a 41°43\' norte, 49°56\' oeste. A proa está de pé, enterrada 18 metros na lama.', map: true,
        fact: 'A expedição era franco-americana. O francês Jean-Louis Michel dividia o comando com Ballard.',
        tip: 'Você controla o veículo: arraste para olhar, use o direcional para avançar.'
    },
    {
        id: 'ferrugem', act: 'Hoje', kind: 'wreck', sight: 1, when: 'Hoje · costado de bombordo', title: 'Devorado aos poucos',
        text: 'O que parece cera escorrida são rusticles, colônias de bactérias que se alimentam do ferro. Uma delas foi descoberta aqui e batizada de Halomonas titanicae.',
        fact: 'A espécie foi descrita em 2010 por uma equipe da Universidade Dalhousie, a partir de amostras colhidas em 1991.'
    },
    {
        id: 'telemotor', act: 'Hoje', kind: 'wreck', sight: 2, when: 'Hoje · ponte de comando', title: 'Onde ficava o leme',
        text: 'A madeira da ponte se foi. Restou o pedestal de bronze do timão, o mesmo que girou às 23h39.',
        fact: 'Visitantes deixaram ao lado dele placas em memória das vítimas.'
    },
    {
        id: 'vao', act: 'Hoje', kind: 'wreck', sight: 3, when: 'Hoje · vão da Grande Escadaria', title: 'O que sobrou da escadaria',
        text: 'O domo e o carvalho sumiram. Ficou um poço aberto que desce por vários conveses. É por ele que os robôs entram para filmar o que resta lá dentro.'
    },
    {
        id: 'ruptura', act: 'Hoje', kind: 'wreck', sight: 4, when: 'Hoje · ponto da ruptura', title: 'Aqui o navio se partiu',
        text: 'Os conveses caíram uns sobre os outros onde o aço cedeu. Durante 73 anos, quem disse ter visto o navio se partir foi desmentido.',
        quote: { text: 'Eu vi aquele navio se partir ao meio.', who: 'Eva Hart, que tinha 7 anos na noite do naufrágio, em entrevista de 1993' }
    },
    {
        id: 'destrocos', act: 'Hoje', kind: 'wreck', sight: 5, when: 'Hoje · campo de destroços', title: 'O que ficou no caminho',
        text: 'Entre a proa e a popa, 600 metros de caldeiras, carvão, louça e garrafas. Pratos que caíram quase quatro quilômetros sem quebrar.'
    },
    {
        id: 'popa', act: 'Hoje', kind: 'wreck', sight: 6, when: 'Hoje · a popa', title: 'Memória',
        text: 'A popa se desfez na queda e é quase irreconhecível. O lugar é um memorial protegido por acordo internacional. Embarcaram cerca de 2.208 pessoas. Voltaram 712.',
        fact: 'Millvina Dean, a passageira mais nova, tinha nove semanas. Foi a última sobrevivente e morreu em 2009.', end: true
    }
];

/** Câmeras do modo livre, escolhidas pela hora. */
export function shotsFor(T) {
    const scene = (id) => STORY.find((s) => s.id === id);
    const open = STORY.find((s) => FILM_BOARDING.includes(s.board?.T) && T >= s.board.T && T < s.board.end);
    if (open) return open.board.shots;
    let best = STORY[0];
    for (const s of STORY) if (s.shots && s.T - 60 <= T) best = s;
    if (best.id === 'poente' && T > at(14, 19, 20)) best = scene('noite');
    if (T > T_HIT + 40 && best.id === 'iceberg') best = scene('sentenca');
    if (T >= T_LIGHTS - 14 && T < T_BREAK + 125) best = scene('quebra');
    return best.shots;
}

/** Passeios de câmera dos cômodos da história, no referencial de cada cômodo. */
export const TOURS = {
    staircase: [[13, [0, 1.62, -5.3], [0, 1.66, -3], [0, 2.3, 3], [0, 2.7, 3.4], 58], [11, [-3.4, 1.7, -2.6], [-1.6, 1.7, -2.2], [0, 2.8, 3.8], [0, 3.1, 3.8], 44], [12, [.4, 1.5, -2.6], [-.2, 1.5, -1.8], [0, 7.5, 1.2], [0, 7.9, .4], 66]],
    reception: [[14, [3.4, 1.62, -4.6], [2.4, 1.62, -3.2], [-2, 1.4, 3], [-1, 1.5, 4], 58], [12, [6.4, 1.6, -1.8], [7.2, 1.55, -2.6], [9.6, 1, -4.9], [9.6, 1, -4.9], 52]],
    dining: [[14, [0, 1.62, 11], [0, 1.62, 7], [0, 1.5, 0], [0, 1.5, -4], 56], [13, [-4.4, 1.5, 5], [-2.8, 1.5, 4], [2, 1.2, -3], [3, 1.2, -3], 48]],
    third: [[16, [.5, 1.6, -1.5], [.3, 1.55, -1.1], [-.3, 1.1, 1.4], [.1, 1.2, 1.4], 70]],
    suite: [[14, [-1.5, 1.62, 1.8], [-.6, 1.6, 1.2], [3.6, 1, .3], [3.6, 1, 0], 60], [12, [1.4, 1.6, -1.4], [.4, 1.6, -1], [-4.4, 1.3, .6], [-4.4, 1.3, 0], 56]],
    gym: [[14, [.6, 1.62, 5.6], [.7, 1.62, 3.6], [-.6, 1.1, -1], [-.6, 1.1, -3], 60], [12, [1, 1.5, 4.6], [.7, 1.4, 3.8], [-1.3, 1.1, 2.6], [-1.3, 1.1, 1.2], 50]],
    turkish: [[14, [3.9, 1.62, 0], [2.6, 1.62, .2], [-3, 1.3, -.6], [-3.4, 1.3, -.6], 62], [12, [2.4, 1.5, 1.4], [1, 1.5, 1.2], [-1.4, 2.2, -2.4], [-2, 2, -2.4], 54]],
    pool: [[14, [3.1, 1.62, 5.4], [3, 1.62, 3.4], [-.5, .4, -1], [-.5, .4, -3], 60], [12, [-2.9, 1.6, 4.6], [-2.9, 1.6, 2.6], [.6, .3, -1], [.6, .3, -2.4], 56]],
    writing: [[14, [.6, 1.62, 4.6], [.5, 1.62, 2.2], [0, 1.4, -5], [0, 1.4, -6], 60], [12, [2.2, 1.55, 1], [3, 1.5, .4], [5, 1.1, -.6], [5, 1.1, -.6], 52]],
    lounge: [[14, [.4, 1.62, 7], [.2, 1.62, 4.4], [0, 2.4, -3], [0, 2.4, -6], 62], [12, [2.6, 1.6, -3], [1.4, 1.6, -4], [0, 1.6, -7.9], [0, 1.7, -7.9], 50]],
    cafe: [[14, [.1, 1.62, 8.2], [0, 1.62, 5.4], [0, 1.3, -1], [0, 1.3, -4], 58], [12, [.4, 1.5, 2.6], [.3, 1.5, 1], [-2, 1.2, -2], [-2, 1.2, -4], 54]],
    restaurant: [[14, [0, 1.62, 7.2], [0, 1.62, 5], [0, 1.5, -2], [0, 1.6, -5], 58], [12, [2.4, 1.5, 3], [2.2, 1.5, 1.4], [-3, 1.3, -4], [-2, 1.3, -6], 52]],
    smoking: [[14, [-.2, 1.62, 6.6], [0, 1.62, 4], [0, 1.8, -4], [0, 1.9, -7], 58], [12, [2, 1.6, -2.6], [1, 1.6, -3.6], [0, 1.8, -7.3], [0, 1.8, -7.3], 50]],
    bridge: [[14, [0, 1.66, -1.9], [.1, 1.64, -1], [.2, 1.3, 1.5], [.3, 1.4, 3], 66], [12, [3, 1.6, -.6], [2, 1.6, -.6], [-2.4, 1.1, .9], [-2.6, 1.1, .9], 56]],
    boiler: [[14, [0, 1.6, 0], [0, 1.6, 2.4], [2.2, 2.4, 10], [1.4, 2.2, 12], 58], [12, [-1.4, 1.6, 0], [-2.4, 1.6, -.9], [-5.6, 1.3, -2], [-5.6, 1.2, -2.6], 58]],
    marconi: [[16, [.9, 1.62, -1.3], [.6, 1.58, -.9], [-.2, 1.1, 1.2], [-.3, 1.1, 1.2], 64]]
};
