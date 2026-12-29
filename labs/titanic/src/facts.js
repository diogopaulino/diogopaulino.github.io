/**
 * facts — acontecimentos, números e curiosidades que acompanham o tour. Fontes em ../fontes.md.
 *
 * EVENTS: [T, título, texto], em ordem de tempo. FACTS: [de, até, texto], para o modo Naufrágio.
 * Horários e lotação dos botes vêm de BOATS (history.js), para não divergir da simulação.
 */
import { at, BOATS, ROCKETS, T_HIT, T_LIGHTS, T_BREAK, T_SINK, T_START } from './history.js?v=7';

const boat = (n) => BOATS.find((b) => b.n === n);
const go = (n, title, text) => [boat(n).t, title, text.replace('#', boat(n).people)];

export const EVENTS = [
    [T_START, 'Embarque em Southampton', 'Os trens de Londres param dentro do galpão do cais 44. Embarcam 920 passageiros: 179 na primeira classe, 247 na segunda e 494 na terceira.'],
    [at(10, 12, 0), 'Partida de Southampton', 'O Titanic larga do Berço 44 por volta do meio-dia, com quatro chaminés, 269 metros e destino a Nova York.'],
    [at(10, 12, 5), 'Quase bate no New York', 'A água deslocada arrebenta os cabos do vapor New York, que passa a pouco mais de um metro da popa. O rebocador Vulcan o segura.'],
    [at(10, 13, 5), 'Atraso de quase uma hora', 'Resolvido o susto, o navio desce o canal e passa pela ilha de Wight.'],
    [at(10, 18, 35), 'Cherbourg, França', 'Os barcos Nomadic e Traffic levam 274 passageiros a bordo, entre eles John Jacob Astor, Margaret Brown e Benjamin Guggenheim.'],
    [at(10, 20, 10), 'Rumo à Irlanda', 'O navio deixa Cherbourg com todas as luzes acesas.'],
    [at(11, 11, 30), 'Queenstown, Irlanda', 'Última escala. Embarcam 123 passageiros. Francis Browne, estudante jesuíta, desembarca com as fotos que ficaram para a história.'],
    [at(11, 13, 30), 'Oceano Atlântico', 'Última terra à vista. A bordo, cerca de 2.208 pessoas e 20 botes para 1.178.'],
    [at(12, 12, 0), 'Meio-dia, 12 de abril', '484 milhas percorridas. Chegam os primeiros avisos de gelo pelo rádio.'],
    [at(12, 23, 0), 'O rádio quebra', 'O aparelho para de funcionar. Phillips e Bride passam a madrugada no conserto, cerca de seis horas, e os telegramas se acumulam.'],
    [at(13, 12, 0), 'Meio-dia, 13 de abril', '519 milhas em um dia. Os foguistas terminam de esvaziar o depósito de carvão que ardia desde antes da partida.'],
    [at(14, 9, 0), 'Aviso do Caronia', 'Primeiro aviso de gelo do domingo. O capitão Smith recebe a mensagem.'],
    [at(14, 10, 30), 'Culto de domingo', 'Smith conduz o serviço religioso no salão de jantar da primeira classe. O exercício de botes do dia não acontece.'],
    [at(14, 12, 0), 'Meio-dia, 14 de abril', '546 milhas, o melhor dia da viagem.'],
    [at(14, 12, 55), 'Aviso do Baltic', 'O Titanic confirma o recebimento de outro aviso de gelo. Smith passa a mensagem a J. Bruce Ismay.'],
    [at(14, 17, 50), 'A virada', 'Em 42°N 47°O o navio guina para o rumo 266°, direto para o campo de gelo.'],
    [at(14, 18, 55), 'Pôr do sol', 'O sol se põe quase à frente da proa. A temperatura cai de 6 para menos de 1 grau em duas horas.'],
    [at(14, 19, 30), 'Três icebergs grandes', 'O Californian avisa um navio próximo que passou por três icebergs. O Titanic ouve a mensagem.'],
    [at(14, 21, 0), 'Conversa na ponte', 'Smith e Lightoller falam da calmaria. Sem ondas batendo na base, o gelo é mais difícil de ver.'],
    [at(14, 21, 40), 'Aviso do Mesaba', 'O Mesaba informa gelo compacto e muitos icebergs. A mensagem não chega à ponte.'],
    [at(14, 22, 0), 'Troca de turno', 'Murdoch assume a ponte. Frederick Fleet e Reginald Lee sobem ao cesto da gávea.'],
    [at(14, 23, 0), 'Californian', 'O Californian avisa que parou, cercado de gelo. Phillips manda o operador se calar, porque está falando com Cape Race.'],
    [T_HIT - 37, '"Iceberg bem à frente!"', 'Fleet toca o sino três vezes e telefona para a ponte. Murdoch manda guinar.'],
    [T_HIT, 'Colisão, 23:40', 'O gelo raspa boreste e abre as costuras de seis compartimentos. O navio foi feito para flutuar com quatro inundados.'],
    [T_HIT + 90, 'Gelo no convés', 'Pedaços do iceberg caem no poço de proa. Alguns passageiros brincam com eles, sem ideia do que aconteceu.'],
    [at(14, 23, 50), 'Água na Sala 6', 'Dez minutos depois da batida há mais de dois metros de água na Sala de Caldeiras 6. O vapor ruge pelos escapes.'],
    [at(15, 0, 5), 'Botes descobertos', 'Smith manda preparar os botes. Thomas Andrews calcula que o navio dura de uma hora a uma hora e meia.'],
    [at(15, 0, 10), 'O correio alaga', 'Os cinco funcionários do correio tentam salvar cerca de duzentos sacos de cartas registradas. Nenhum deles sobrevive.'],
    [at(15, 0, 15), 'CQD', 'Phillips transmite o primeiro pedido de socorro. A orquestra se reúne no salão e começa a tocar.'],
    [at(15, 0, 35), 'O Carpathia responde', 'A 58 milhas, Arthur Rostron manda dar meia-volta e chama mais foguistas. Ele chega a 17 nós e meio.'],
    go('7', 'Bote 7, o primeiro', 'Desce com # pessoas em 65 lugares. A atriz Dorothy Gibson e a mãe estão nele.'),
    [ROCKETS[0], 'Foguetes', 'Joseph Boxhall solta o primeiro de cerca de oito foguetes brancos. As luzes de um navio no horizonte não respondem.'],
    go('5', 'Bote 5', 'Cerca de # pessoas, sob o terceiro oficial Herbert Pitman. O oficial Lowe grita com um passageiro que atrapalhava. Era Ismay.'),
    go('6', 'Bote 6', 'Cerca de # pessoas. Vão nele Margaret Brown, o vigia Fleet e o timoneiro Robert Hichens, que discute com Brown sobre voltar.'),
    go('3', 'Bote 3', 'Cerca de # pessoas, metade da lotação. Muita gente ainda acha mais seguro ficar no navio.'),
    go('8', 'Bote 8', 'Ida Straus desiste do lugar para ficar com o marido, Isidor. A condessa de Rothes ajuda a governar o bote, com cerca de # pessoas.'),
    go('1', 'Bote 1', 'Só # pessoas em 40 lugares, entre elas o casal Duff-Gordon. Será um dos assuntos do inquérito britânico.'),
    [at(15, 1, 15), 'A proa some', 'O nome na proa encosta na água. A orquestra continua tocando.'],
    go('16', 'Bote 16', 'Cerca de # pessoas. A camareira Violet Jessop está nele. Ela contou em suas memórias que um oficial lhe entregou um bebê.'),
    go('14', 'Tiros no bote 14', 'Harold Lowe dispara três vezes ao lado do casco para conter quem tenta pular. Ninguém é atingido.'),
    go('9', 'Bote 9', 'Cerca de # pessoas. Os botes da popa já saem bem mais cheios que os primeiros.'),
    go('12', 'Bote 12', 'Sai com cerca de # pessoas e recebe outras durante a madrugada. Será o último a chegar ao Carpathia.'),
    go('11', 'Bote 11', 'Cerca de # pessoas. A babá Alice Cleaver leva Trevor Allison, de menos de um ano. Os pais e a irmã dele morrem. Conta-se que ficaram a bordo procurando por ele.'),
    go('13', 'Bote 13', 'A água despejada pelo costado o empurra para baixo do bote 15. Alguém corta os cabos a tempo.'),
    go('15', 'Bote 15', 'Cerca de # pessoas, um dos mais cheios. Leva muita gente da terceira classe e tripulantes.'),
    go('2', 'Bote 2', 'Joseph Boxhall comanda cerca de # pessoas e leva fachos verdes, que vão guiar o Carpathia.'),
    go('10', 'Bote 10', 'O navio aderna e abre um vão entre o convés e o bote. O padeiro Charles Joughin ajuda a passar mulheres e crianças por cima dele.'),
    go('4', 'Bote 4', 'John Jacob Astor embarca a mulher, grávida. Lightoller não o deixa entrar.'),
    go('C', 'Desmontável C', 'J. Bruce Ismay, presidente da White Star Line, embarca. Cerca de # pessoas.'),
    go('D', 'Desmontável D, o último arriado', 'Parte com cerca de # pessoas. Mais de 1.500 continuam a bordo.'),
    [at(15, 2, 8), 'Cada um por si', 'Smith libera os operadores de rádio. Phillips continua transmitindo por mais alguns minutos.'],
    [at(15, 2, 12), 'Luzes acesas', 'Engenheiros e eletricistas mantiveram os dínamos. Nenhum dos engenheiros sobrevive.'],
    [at(15, 2, 15), 'O mar chega à ponte', 'Uma onda varre o Convés dos Botes. A primeira chaminé cai. Os desmontáveis A e B são levados pela água.'],
    [at(15, 2, 16, 20), 'Todos para a popa', 'A popa sobe e as pessoas se agarram ao que podem. O padre Thomas Byles reza com quem está por perto.'],
    [T_LIGHTS, 'As luzes se apagam', 'Piscam uma vez e não voltam mais.'],
    [T_BREAK, 'O navio se parte', 'O casco rompe entre a segunda e a terceira chaminés. O marinheiro Frank Osman lembrou de algo preto saindo, como pedaços de carvão.'],
    [T_SINK, '02:20', 'A popa afunda. A água está a 2 °C negativos. Cerca de 1.496 pessoas morrem.'],
    [at(15, 2, 45), 'Foguetes do Carpathia', 'Rostron manda soltar foguetes para avisar que o socorro está a caminho. Ele desvia de icebergs no escuro.'],
    [at(15, 3, 0), 'O bote 14 volta', 'Lowe procura sobreviventes e acha quatro pessoas vivas. Uma morre logo depois.'],
    [at(15, 3, 30), 'Sobre o bote virado', 'Cerca de trinta homens se equilibram no casco do desmontável B, entre eles Lightoller, Bride e o coronel Gracie.'],
    [at(15, 4, 0), 'Carpathia', 'Rostron para as máquinas. O bote 2 é o primeiro a encostar, às 4:10.'],
    [at(15, 5, 0), 'Amanhece entre icebergs', 'A luz mostra gelo por todos os lados. Os botes remam até o Carpathia, um a um.'],
    [at(15, 6, 0), 'Os últimos botes', 'O resgate termina perto das 8:30. São 712 sobreviventes. O Carpathia chega a Nova York na noite de 18 de abril.']
].sort((a, b) => a[0] - b[0]);

/** Pessoas a bordo e salvas. Os totais oficiais de 1912 diferem dos de hoje, por isso vão separados. */
export const CENSUS_NOTES = {
    modern: { aboard: 2208, saved: 712, lost: 1496, source: 'Contagem atual de pesquisadores (Encyclopedia Titanica). Aproximada: as listas de 1912 têm nomes repetidos, trocados e desistências.' },
    official: { aboard: 2201, saved: 711, lost: 1490, source: 'Relatório do inquérito britânico, julho de 1912' },
    rows: [
        { id: 'first', label: '1ª classe', aboard: 325, saved: 203, men: [175, 57], women: [144, 140], children: [6, 6], note: 'O relatório conta todas as crianças como salvas, mas Loraine Allison, de 2 anos, morreu com os pais.' },
        { id: 'second', label: '2ª classe', aboard: 285, saved: 118, men: [168, 14], women: [93, 80], children: [24, 24], note: 'Foi o pior grupo para um homem adulto: só 14 de 168 se salvaram.' },
        { id: 'third', label: '3ª classe', aboard: 706, saved: 178, men: [462, 75], women: [165, 76], children: [79, 27], note: 'Duas em cada três crianças da terceira classe morreram.' },
        { id: 'crew', label: 'Tripulação', aboard: 885, saved: 212, men: [862, 192], women: [23, 20], children: [0, 0], note: 'Convés: 43 de 66. Máquinas: 72 de 325. Serviço de bordo: 97 de 494.' }
    ],
    notes: [
        'Os 20 botes levavam 1.178 pessoas. Saíram com pouco mais de 700.',
        'Mulheres e crianças da primeira e da segunda classe tiveram mais de 80% de chance. Homens da segunda, cerca de 8%.',
        'O relatório britânico negou que os oficiais tivessem discriminado a terceira classe. Atribuiu a diferença à relutância em deixar o navio e à distância até os botes.',
        'De Southampton eram 549 dos mortos, a maioria tripulantes.',
        'Foram recolhidos 337 corpos. Em Halifax estão 150 sepulturas, 121 delas no cemitério Fairview Lawn.'
    ]
};

/** Curiosidades por faixa de horário: [de, até, texto]. */
export const FACTS = [
    [at(10, 12, 0), at(10, 18, 0), 'Mais de três milhões de rebites seguram o casco. O navio custou cerca de 1,5 milhão de libras.'],
    [at(10, 12, 0), at(10, 18, 0), 'Só três chaminés soltam fumaça. A quarta serve à ventilação.'],
    [at(10, 12, 0), at(10, 18, 0), 'Joseph Bell, chefe de máquinas, escreveu sobre o susto com o New York: "não houve dano, mas na hora pareceu encrenca".'],
    [at(10, 18, 0), at(11, 11, 0), 'O barco Nomadic, que levou passageiros em Cherbourg, ainda existe e está em Belfast.'],
    [at(10, 18, 0), at(11, 11, 0), 'O bilhete mais caro que se sabe ter sido vendido custou 512 libras. Uma passagem de terceira custava perto de 7.'],
    [at(11, 11, 0), at(12, 12, 0), 'Eugene Daly tocou "Erin\'s Lament" na gaita irlandesa enquanto a Irlanda ficava para trás.'],
    [at(11, 11, 0), at(12, 12, 0), 'Entre Southampton, Cherbourg e Queenstown, embarcaram 3.364 sacos de correio.'],
    [at(12, 0, 0), at(14, 9, 0), 'A cada dia as caldeiras engolem cerca de 600 toneladas de carvão, todo jogado com pá.'],
    [at(12, 0, 0), at(14, 9, 0), 'São 10 mil lâmpadas elétricas a bordo, segundo o relatório britânico.'],
    [at(12, 0, 0), at(14, 9, 0), 'O provável estoque de ovos era de 40 mil. A lista completa de mantimentos se perdeu.'],
    [at(12, 0, 0), at(14, 9, 0), 'Doze cães viajavam a bordo. Três se salvaram.'],
    [at(11, 0, 0), at(12, 0, 0), 'Jack Phillips fez 25 anos em 11 de abril. Ele e Harold Bride comemoraram com doces trazidos do salão da primeira classe.'],
    [at(14, 9, 0), at(14, 18, 0), 'Os vigias tiveram binóculos de Belfast a Southampton. Na viagem, não.'],
    [at(14, 9, 0), at(14, 18, 0), 'Manter a velocidade perto do gelo, com tempo claro, era prática comum entre os transatlânticos.'],
    [at(14, 18, 0), at(14, 23, 30), 'Lightoller mandou o carpinteiro proteger a água doce, que podia congelar nos canos.'],
    [at(14, 18, 0), at(14, 23, 30), 'No jantar da primeira classe houve consomê Olga, salmão com molho mousseline e filé mignon Lili.'],
    [at(14, 18, 0), at(14, 23, 30), 'O rádio não era obrigatório nem ficava ligado a noite toda. Muitos navios tinham um só operador.'],
    [at(14, 23, 30), at(15, 0, 5), 'Fleet disse ao Senado americano que, com binóculos, teria visto o iceberg "um pouco antes, o bastante para desviar".'],
    [at(14, 23, 30), at(15, 0, 5), 'Quem estava deitado sentiu só um tremor. No fundo do navio, foi um estrondo e um jato de água.'],
    [at(15, 0, 5), at(15, 0, 45), 'A camareira Annie Robinson ouviu de Thomas Andrews: "Ponha o colete e ande por aí, para que os passageiros vejam".'],
    [at(15, 0, 5), at(15, 0, 45), 'O padeiro-chefe mandou treze homens levarem quatro pães cada um para os botes.'],
    [at(15, 0, 5), at(15, 0, 45), 'SOS já existia desde 1908, mas os operadores ingleses ainda preferiam CQD. O Titanic usou os dois.'],
    [at(15, 0, 45), at(15, 1, 20), 'Dezesseis botes de madeira, quatro desmontáveis de lona. A lei britânica, de 1894, exigia ainda menos.'],
    [at(15, 0, 45), at(15, 1, 20), 'Um navio à vista não respondeu à lâmpada Morse nem aos foguetes. Boxhall calculou que estava a 5 ou 6 milhas.'],
    [at(15, 0, 45), at(15, 1, 20), 'No Californian, oficiais contaram oito foguetes brancos. O operador de rádio dormia.'],
    [at(15, 1, 0), at(15, 2, 5), 'A bombordo, Lightoller só aceitava mulheres e crianças. A boreste, Murdoch deixava homens entrarem se houvesse lugar.'],
    [at(15, 1, 0), at(15, 2, 5), 'O instrutor de ginástica Thomas McCawley dispensou o colete, segundo relatos, porque queria nadar livre.'],
    [at(15, 1, 20), at(15, 2, 12), 'O padeiro Joughin jogou perto de cinquenta cadeiras no mar para servirem de boia.'],
    [at(15, 1, 20), at(15, 2, 12), 'O professor Lawrence Beesley entrou no bote 13 porque chamaram e não havia mulheres por perto.'],
    [at(15, 1, 20), at(15, 2, 12), 'O sobrenome Navratil não constava na lista. O pai viajava como Hoffman com os dois filhos pequenos.'],
    [at(15, 2, 5), T_LIGHTS, 'Os oito músicos morreram. Três corpos foram achados, entre eles o de Wallace Hartley.'],
    [at(15, 2, 5), T_LIGHTS, 'A última mensagem de Benjamin Guggenheim para a esposa: "fiz o melhor que pude para cumprir meu dever".'],
    [T_LIGHTS, at(15, 2, 30), 'Beesley descreveu o som como um rugido, um gemido, um chocalhar e um estrondo, tudo junto.'],
    [T_LIGHTS, at(15, 2, 30), 'Os inquéritos não aceitaram que o navio tivesse se partido. O destroço, achado em 1985, provou que sim.'],
    [T_SINK, at(15, 4, 0), 'A maior parte das mortes na água foi pelo frio, em minutos, mesmo com colete.'],
    [T_SINK, at(15, 4, 0), 'Só dois botes recolheram gente da água depois do naufrágio: o 4, que estava perto, e o 14, que voltou.'],
    [at(15, 3, 30), at(15, 6, 30), 'O Carpathia deixou preparados café, beliches e médicos antes de chegar.'],
    [at(15, 3, 30), at(15, 6, 30), 'Em 29 de maio de 1912, sobreviventes entregaram a Rostron uma taça de prata. Margaret Brown estava lá.']
];

/** Curiosidades por cômodo (ids de ROOMS). */
export const ROOM_FACTS = {
    staircase: [
        'Não existe foto conhecida desta escadaria no Titanic. As que circulam são do Olympic, o navio-irmão.',
        'O entalhador Charles Wilson lembrava que não deu tempo de instalar o relógio em Belfast e que puseram um espelho no lugar. Não se sabe se foi trocado antes da viagem.',
        'O painel entalhado do Olympic, com as mesmas figuras, está no museu SeaCity, em Southampton.',
        'O domo de vidro ficava no Convés dos Botes e era iluminado por trás à noite.',
        'No destroço não há escadaria, só o vão. O carvalho sumiu.'
    ],
    reception: [
        'Três elevadores subiam deste saguão até o Convés A, cada um para doze pessoas. A segunda classe tinha o seu, coisa rara na época.',
        'O grupo de Wallace Hartley tocava aqui antes e depois do jantar.',
        'As portas de embarque da primeira classe ficavam neste convés, dos dois lados.'
    ],
    dining: [
        'Cabiam 554 pessoas sentadas. Era o maior salão já posto a flutuar.',
        'O corneteiro Percy Fletcher anunciava as refeições com "The Roast Beef of Old England", uma canção do século 18.',
        'No domingo, 14 de abril, o capitão Smith conduziu o culto aqui, às 10h30.',
        'O último jantar teve cerca de dez pratos, entre eles consomê, salmão e filé mignon.'
    ],
    lounge: [
        'A decoração imitava o Palácio de Versalhes, em carvalho inglês.',
        'A estante emprestava livros aos passageiros da primeira classe.',
        'Por volta de 00:15, já com o navio afundando, a orquestra começou a tocar aqui.',
        'O lambril do salão do Olympic foi vendido em leilão e hoje decora um hotel em Alnwick, na Inglaterra.'
    ],
    smoking: [
        'Só homens frequentavam o Salão de Fumar.',
        'O quadro sobre a lareira era "Plymouth Harbour", de Norman Wilkinson.',
        'O relato de Thomas Andrews parado diante do quadro vem do camareiro John Stewart, que deixou o navio por volta de 01:40. Outras testemunhas viram Andrews depois disso, no convés.',
        'Alguns passageiros jogavam cartas quando o navio bateu.'
    ],
    writing: [
        'O salão foi pensado para as mulheres da primeira classe. Os homens tinham o Salão de Fumar.',
        'A carta mais comentada da partida é a do chefe de máquinas, Joseph Bell, enviada de Queenstown.'
    ],
    restaurant: [
        'Era pago à parte e funcionava como negócio de Luigi Gatti. Os garçons recebiam dele, não da White Star Line.',
        'Dos quase setenta funcionários, só três sobreviveram: Ruth Bowker, Mabel Martin e Paul Maugé.',
        'Os Widener receberam o capitão Smith aqui na noite de 14 de abril.',
        'Os passageiros apelidaram o restaurante de "Ritz".'
    ],
    cafe: [
        'O Olympic não tinha nada parecido na época. O Café Parisien estreou no Titanic.',
        'As janelas grandes davam para o mar e podiam ser abertas.',
        'Virou ponto dos passageiros mais jovens da primeira classe.'
    ],
    suite: [
        'Ismay, presidente da empresa dona do navio, sobreviveu no desmontável C.',
        'As suítes mais caras tinham convés privativo de cerca de 15 metros.',
        'O preço de tabela mais citado é 870 libras. O grupo de Charlotte Cardeza pagou 512 pela suíte do outro lado.'
    ],
    gym: [
        'O camelo e o cavalo eram elétricos. Também havia bicicletas e aparelhos de remo.',
        'Homens, mulheres e crianças usavam o ginásio em horários separados.',
        'Fica ao lado dos botes. Na noite do naufrágio, passageiros esperaram aqui dentro para fugir do frio.',
        'O instrutor Thomas McCawley morreu no naufrágio.'
    ],
    turkish: [
        'O ingresso custava um dólar e incluía a piscina.',
        'Mulheres entravam de manhã, das 10h às 13h. Homens, das 14h às 18h.',
        'Em 2005, a expedição de James Cameron filmou os azulejos azuis e verdes ainda na parede.',
        'Havia sala de vapor, sala quente, massagem e esta sala de repouso.'
    ],
    pool: [
        'O mergulho avulso custava um xelim, com traje de banho incluído.',
        'De manhã cedo, os homens podiam nadar de graça.',
        'A água vinha do mar e era aquecida.',
        'O navio tinha ainda uma quadra de raquetes, outro luxo raro em 1912.'
    ],
    third: [
        'Havia duas banheiras para mais de 700 passageiros, uma para homens e outra para mulheres.',
        'Os dois refeitórios da terceira classe somavam cerca de 475 lugares. Comia-se em dois turnos.',
        'Homens solteiros dormiam na proa; famílias e mulheres sozinhas, na popa. Na noite do naufrágio, a proa alagou primeiro.',
        'O irlandês Daniel Buckley contou ao Senado que acordou com o chão da cabine molhado.'
    ],
    second: [
        'O professor Lawrence Beesley passou aqui a tarde de domingo e descreveu a sala no livro que publicou semanas depois.',
        'Beesley lembrava das estantes de vidro, das mesinhas de escrever e das colunas brancas caneladas.',
        'Na noite de domingo, o reverendo Ernest Carter reuniu cerca de cem passageiros da segunda classe para cantar hinos.',
        'A segunda classe tinha elevador próprio, coisa rara em 1912.'
    ],
    general: [
        'Era a sala de estar da terceira classe, com lambri de pinho esmaltado de branco, móveis de teca e um piano.',
        'Ao lado ficava o Salão de Fumar da terceira classe.',
        'Em muitos navios da época, a terceira classe não tinha sala nenhuma: comia e passava o dia no próprio dormitório.'
    ],
    scotland: [
        'O camareiro John Hart contou ao inquérito que guiou dois grupos de mulheres e crianças da terceira classe até os botes.',
        'Era o caminho mais curto entre a proa e a popa. Homens que dormiam na proa andaram por aqui com as malas quando a água chegou.',
        'O corredor ficava a bombordo. Do outro lado do navio, havia cabines da primeira classe neste mesmo convés.'
    ],
    engine: [
        'Dois motores a vapor moviam as hélices de fora. O vapor que sobrava deles ainda girava uma turbina, ligada à hélice do meio.',
        'Nenhum dos engenheiros de máquinas sobreviveu.',
        'As luzes do navio ficaram acesas até perto de 02:18, cerca de dois minutos antes do fim.',
        'No destroço, os dois motores ainda estão de pé, expostos na parte da popa onde o casco se rompeu.'
    ],
    mail: [
        'O navio levava 3.364 sacos de correio, segundo o Museu Postal dos Estados Unidos.',
        'O oficial Boxhall contou que desceu até aqui depois da batida e viu sacos de correio boiando.',
        'Os cinco funcionários do correio tentaram levar a correspondência registrada para cima. Os cinco morreram.',
        'Oscar Woody, um deles, fazia aniversário em 15 de abril.'
    ],
    marconi: [
        'Os operadores eram empregados da companhia Marconi, não do navio. O serviço principal era mandar recado de passageiro.',
        'Jack Phillips fez 25 anos a bordo, em 11 de abril. Morreu quatro dias depois.',
        'Harold Bride sobreviveu sobre o bote virado, com os pés machucados, e ainda ajudou a operar o rádio do Carpathia.',
        'Bride contou que Phillips seguiu transmitindo depois de o capitão liberar os dois.',
        'O pedido de socorro começou como CQD e depois alternou com SOS.'
    ],
    bridge: [
        'As portas estanques do fundo do navio podiam ser fechadas daqui, por um interruptor elétrico.',
        'O timão em uso era o da casa do leme, protegida do vento. A ordem chegava por voz.',
        'Boxhall contou que o capitão respondeu "sim, pode continuar" quando ele avisou que soltaria os foguetes.',
        'O pedestal de bronze do timão ainda está de pé no fundo do mar.'
    ],
    boiler: [
        'Eram 29 caldeiras em seis salas. A número 6 é a mais perto da proa.',
        'Frederick Barrett estava aqui quando a água entrou, a cerca de 60 centímetros do piso. Escapou pela porta estanque que se fechava.',
        'Carvão em brasa ardia num depósito entre as salas 5 e 6 desde antes da partida.',
        'Dos 325 homens das máquinas, 72 se salvaram, segundo o relatório britânico.',
        'A sala tinha mais de dois metros de água dez minutos depois da colisão.'
    ],
    deck: [
        'Aqui saíram os botes. Os primeiros desceram meio vazios.',
        'O navio levava 20 botes para 1.178 pessoas. A lei de 1894 exigia menos.',
        'Os turcos podiam receber mais fileiras de botes. A empresa montou só uma, para deixar o convés livre.',
        'Entre os lados havia regras diferentes: a bombordo, só mulheres e crianças; a boreste, homens se sobrasse lugar.',
        'Os passageiros da primeira e da segunda classe passeavam em trechos separados deste convés.'
    ],
    promenade: ['Era o passeio da primeira classe. A metade da frente tinha janelas, a mudança mais visível em relação ao Olympic.'],
    bow: ['Área de trabalho da tripulação: âncoras, correntes e cabrestantes para atracar. Daqui se vê o cesto da gávea, de onde Fleet avistou o iceberg.'],
    well: ['Espaço aberto da terceira classe na proa. Pedaços do iceberg caíram aqui, e alguns passageiros brincaram com eles.'],
    aftwell: ['Espaço aberto da terceira classe na popa. As escadas daqui levavam ao tombadilho, ao salão geral e ao Salão de Fumar.'],
    stern: ['O convés aberto da terceira classe, na ponta da popa. No fim, foi para cá que as pessoas subiram, enquanto a popa se erguia.']
};
