/**
 * Gladiador · dados da crônica de Roma. Anos negativos são antes de Cristo; não existe ano zero.
 *
 * EVENTOS        a ano · t título · x texto · l [longitude, latitude, nome] · c true quando envolve César
 * PROVINCIAS     de cada região, os períodos [de, até) em que esteve sob Roma (ou Constantinopla depois de 476).
 *                Os contornos são esquemáticos: o mapa recorta cada polígono no litoral.
 * CURIOSIDADES   liberadas jogando. PERGUNTAS usam os mesmos fatos; a resposta certa é sempre a primeira.
 *
 * Fontes gerais: Tito Lívio, Políbio, Suetônio, Plutarco, Tácito, Dião Cássio, Plínio, o Velho, Amiano Marcelino.
 */
export const ERAS = [
    { id: 'reis', nome: 'Reis', de: -753, ate: -509 },
    { id: 'republica', nome: 'República', de: -509, ate: -27 },
    { id: 'imperio', nome: 'Alto Império', de: -27, ate: 284 },
    { id: 'tardio', nome: 'Baixo Império', de: 284, ate: 476 },
    { id: 'depois', nome: 'Depois', de: 476, ate: 2000 }
];

export const GOVERNOS = [
    [-753, 'Rômulo', 'rei lendário'], [-715, 'Numa Pompílio', 'rei lendário'], [-673, 'Tulo Hostílio', 'rei lendário'], [-640, 'Anco Márcio', 'rei lendário'],
    [-616, 'Tarquínio Prisco', 'rei'], [-578, 'Sérvio Túlio', 'rei'], [-534, 'Tarquínio, o Soberbo', 'rei'],
    [-509, 'Cônsules e Senado', 'dois cônsules por ano'], [-82, 'Sula', 'ditador'], [-79, 'Cônsules e Senado', 'dois cônsules por ano'],
    [-60, 'César, Pompeu e Crasso', 'aliança privada'], [-49, 'Júlio César', 'ditador'], [-43, 'Otávio, Antônio e Lépido', 'triunvirato'],
    [-27, 'Augusto', 'imperador'], [14, 'Tibério', 'imperador'], [37, 'Calígula', 'imperador'], [41, 'Cláudio', 'imperador'], [54, 'Nero', 'imperador'],
    [68, 'Galba, Otão e Vitélio', 'imperadores em sequência'], [69, 'Vespasiano', 'imperador'], [79, 'Tito', 'imperador'], [81, 'Domiciano', 'imperador'],
    [96, 'Nerva', 'imperador'], [98, 'Trajano', 'imperador'], [117, 'Adriano', 'imperador'], [138, 'Antonino Pio', 'imperador'],
    [161, 'Marco Aurélio', 'imperador, com Lúcio Vero até 169'], [180, 'Cômodo', 'imperador'], [193, 'Septímio Severo', 'imperador'],
    [211, 'Caracala', 'imperador'], [217, 'Macrino', 'imperador'], [218, 'Heliogábalo', 'imperador'], [222, 'Severo Alexandre', 'imperador'],
    [235, 'Imperadores-soldados', 'mais de vinte em cinquenta anos'], [270, 'Aureliano', 'imperador'], [275, 'Imperadores-soldados', 'governos curtos'],
    [284, 'Diocleciano', 'imperador, depois com três colegas'], [305, 'Tetrarquia em disputa', 'vários imperadores'], [312, 'Constantino e Licínio', 'imperadores'],
    [324, 'Constantino', 'imperador'], [337, 'Filhos de Constantino', 'imperadores'], [361, 'Juliano', 'imperador'], [363, 'Joviano', 'imperador'],
    [364, 'Valentiniano e Valente', 'Ocidente e Oriente'], [379, 'Teodósio', 'imperador do Oriente, e de tudo só no fim'], [395, 'Honório e Arcádio', 'Ocidente e Oriente'],
    [425, 'Valentiniano III', 'imperador do Ocidente'], [455, 'Últimos do Ocidente', 'nove imperadores em vinte e um anos'],
    [476, 'Imperadores do Oriente', 'em Constantinopla'], [527, 'Justiniano', 'imperador do Oriente'], [565, 'Imperadores do Oriente', 'em Constantinopla'],
    [1449, 'Constantino XI', 'último imperador do Oriente'], [1453, 'Sem imperador romano', '']
];

export const EVENTOS = [
    { a: -753, t: 'A fundação', x: 'A tradição marca 21 de abril de 753 a.C. como o dia em que Rômulo fundou a cidade, depois de matar o irmão, Remo. A arqueologia mostra cabanas no Palatino naquela época, e ocupação ainda mais antiga nas colinas.', l: [12.49, 41.89, 'Roma'] },
    { a: -600, t: 'O pântano vira praça', x: 'Os reis de origem etrusca drenam o vale entre as colinas. O canal que levava a água ao Tibre dá origem à Cloaca Máxima. No chão seco nasce o Fórum.', l: [12.49, 41.89, 'Roma'] },
    { a: -509, t: 'Fim dos reis', x: 'Tarquínio, o Soberbo, é expulso. O poder passa a dois cônsules, eleitos por um ano, para que nenhum homem mande sozinho. “Rei” vira insulto em Roma por séculos.', l: [12.49, 41.89, 'Roma'] },
    { a: -494, t: 'A greve dos plebeus', x: 'Endividados, os plebeus deixam a cidade e se recusam a lutar. Conquistam representantes próprios, os tribunos da plebe, com poder de vetar decisões.', l: [12.52, 41.94, 'Monte Sacro'] },
    { a: -450, t: 'A lei escrita', x: 'As Doze Tábuas põem as regras à vista de todos. Tratam de dívida, herança, vizinhança e funeral. Cícero ainda decorou o texto quando menino, mas conta que o costume acabou.', l: [12.49, 41.89, 'Roma'] },
    { a: -390, t: 'Os gauleses em Roma', x: 'Guerreiros gauleses vencem o exército no rio Ália e saqueiam a cidade. A data tradicional é 390 a.C.; muitos historiadores preferem 387. Nenhum inimigo estrangeiro volta a tomar Roma por oitocentos anos.', l: [12.49, 41.89, 'Roma'] },
    { a: -312, t: 'A Via Ápia', x: 'O censor Ápio Cláudio abre a estrada até Cápua e o primeiro aqueduto de Roma. Trechos da via ainda recebem caminhantes.', l: [14.25, 41.1, 'Cápua'] },
    { a: -280, t: 'A vitória de Pirro', x: 'O rei do Epiro desembarca com elefantes e vence em Heracleia e, no ano seguinte, em Ásculo, mas perde soldados demais. Teria dito que outra vitória dessas o arruinaria. Daí a expressão “vitória de Pirro”. Em 275 a.C. ele volta para casa.', l: [16.9, 40.2, 'Heracleia'] },
    { a: -264, t: 'Roma contra Cartago', x: 'Começa a Primeira Guerra Púnica. Um povo de camponeses constrói uma frota e aprende a lutar no mar. No mesmo ano, Roma vê seu primeiro combate de gladiadores registrado: três pares num funeral.', l: [15.55, 38.19, 'Messina'] },
    { a: -241, t: 'A primeira província', x: 'Cartago entrega sua parte da Sicília. Roma passa a governar terras fora da Itália e a cobrar delas grão e impostos.', l: [13.3, 37.6, 'Sicília'] },
    { a: -218, t: 'Aníbal cruza os Alpes', x: 'O general cartaginês atravessa a montanha com dezenas de milhares de homens e 37 elefantes. Passa cerca de quinze anos na Itália sem conseguir tomar Roma.', l: [6.9, 45.2, 'Alpes'] },
    { a: -216, t: 'O desastre de Canas', x: 'Aníbal cerca um exército maior que o seu. Políbio fala em 70 mil romanos mortos num dia; outras fontes dão números menores. Roma recusa negociar.', l: [16.15, 41.3, 'Canas'] },
    { a: -202, t: 'Zama', x: 'Cipião leva a guerra à África e derrota Aníbal. Cartago perde a frota, a Hispânia e o direito de guerrear sem licença.', l: [9.4, 36.1, 'Zama'] },
    { a: -146, t: 'Cartago e Corinto', x: 'No mesmo ano, Roma destrói duas das cidades mais ricas do Mediterrâneo. A história do sal jogado sobre Cartago é invenção moderna.', l: [10.32, 36.85, 'Cartago'] },
    { a: -133, t: 'Tibério Graco', x: 'O tribuno propõe dividir terras públicas entre cidadãos pobres. É morto a pauladas por senadores. A violência entra na política e não sai mais.', l: [12.49, 41.89, 'Roma'] },
    { a: -107, t: 'O exército de Mário', x: 'Mário alista homens sem terra. O soldado passa a esperar do general, e não do Estado, a recompensa pelo serviço.', l: [12.49, 41.89, 'Roma'] },
    { a: -100, t: 'Nasce Júlio César', x: 'Caio Júlio César nasce em julho, numa família nobre, antiga e sem muito dinheiro. Ao contrário da lenda, é pouco provável que tenha vindo de uma cesariana: a mãe, Aurélia, viveu por décadas.', l: [12.49, 41.89, 'Roma'], c: true },
    { a: -82, t: 'Sula, ditador', x: 'Depois de marchar duas vezes sobre Roma, Sula publica listas de inimigos que qualquer um pode matar. O jovem César entra na mira e foge.', l: [12.49, 41.89, 'Roma'], c: true },
    { a: -73, t: 'Espártaco', x: 'Cerca de setenta gladiadores escapam de uma escola em Cápua com facas de cozinha. Reúnem dezenas de milhares e vencem várias legiões. Crasso os derrota em 71 a.C.', l: [14.25, 41.1, 'Cápua'] },
    { a: -60, t: 'A aliança dos três', x: 'César reconcilia Pompeu e Crasso. Juntos, controlam eleições e exércitos. No ano seguinte, César é cônsul.', l: [12.49, 41.89, 'Roma'], c: true },
    { a: -52, t: 'Alésia', x: 'César cerca Vercingetórix e é cercado por quem vem socorrê-lo. Vence nos dois lados do muro. Em dois anos a Gália inteira está sob Roma.', l: [4.5, 47.54, 'Alésia'], c: true },
    { a: -49, t: 'O Rubicão', x: 'César cruza com uma legião o riacho que limitava sua província. Começa a guerra civil contra Pompeu e a maioria do Senado.', l: [12.4, 44.17, 'Rubicão'], c: true },
    { a: -48, t: 'Farsália e Alexandria', x: 'César vence Pompeu na Grécia e o segue até o Egito, onde encontra a rainha Cleópatra em guerra com o irmão. Fica, luta ao lado dela e quase morre no porto.', l: [29.9, 31.2, 'Alexandria'], c: true },
    { a: -46, t: 'O novo calendário', x: 'Para acertar as estações, o ano de 46 a.C. dura 445 dias. No seguinte começa o calendário juliano, com ano bissexto a cada quatro.', l: [12.49, 41.89, 'Roma'], c: true },
    { a: -44, t: 'Os Idos de Março', x: 'César, ditador perpétuo, é morto por senadores com 23 golpes. Os conspiradores esperavam aplausos. Encontram ruas vazias e, dias depois, uma multidão furiosa.', l: [12.49, 41.89, 'Roma'], c: true },
    { a: -31, t: 'Ácio', x: 'Otávio, herdeiro de César, vence a frota de Marco Antônio e Cleópatra. No ano seguinte os dois se matam, e o Egito passa a Roma.', l: [20.75, 38.95, 'Ácio'] },
    { a: -27, t: 'Augusto', x: 'Otávio diz devolver a República, e o Senado o chama de Augusto. As eleições continuam, as legiões são dele. Na prática, é o primeiro imperador.', l: [12.49, 41.89, 'Roma'] },
    { a: 9, t: 'A floresta de Teutoburgo', x: 'Armínio, um germano com cidadania romana, atrai três legiões para uma emboscada. Os números XVII, XVIII e XIX não voltam a ser usados. O Reno vira fronteira.', l: [8.13, 52.4, 'Kalkriese'] },
    { a: 43, t: 'A Britânia', x: 'Cláudio manda quatro legiões atravessarem o canal e vai pessoalmente receber a rendição. Dião Cássio cita elefantes na expedição. Boa parte da ilha será romana por quase quatrocentos anos.', l: [0.9, 51.89, 'Camuloduno'] },
    { a: 64, t: 'O incêndio', x: 'Roma queima por nove dias. Nero estava em Âncio quando o fogo começou e abriu os jardins aos desabrigados. Depois ocupou parte do terreno com um palácio, e os boatos pegaram.', l: [12.49, 41.89, 'Roma'] },
    { a: 70, t: 'Jerusalém', x: 'Tito toma a cidade e o Templo é destruído. Parte do que foi levado paga obras em Roma, entre elas o Coliseu, segundo uma inscrição reconstituída.', l: [35.23, 31.78, 'Jerusalém'] },
    { a: 79, t: 'O Vesúvio', x: 'A erupção enterra Pompeia e Herculano. Plínio, o Velho, morre ao tentar socorrer gente pelo mar. O sobrinho conta tudo em duas cartas.', l: [14.49, 40.75, 'Pompeia'] },
    { a: 80, t: 'O Coliseu abre', x: 'Tito inaugura o Anfiteatro Flávio com cem dias de jogos. É daí que Aulo Vétio, personagem desta caminhada, se despede da arena.', l: [12.49, 41.89, 'Roma'] },
    { a: 106, t: 'A Dácia', x: 'Trajano conquista o reino de Decébalo e suas minas de ouro. A guerra está contada em espiral nos 200 metros de relevo da Coluna de Trajano.', l: [22.79, 45.52, 'Sarmizegetusa'] },
    { a: 117, t: 'O maior tamanho', x: 'Com Trajano, Roma vai do norte da atual Inglaterra ao golfo Pérsico. Adriano, o sucessor, abre mão da Mesopotâmia e prefere fortificar fronteiras.', l: [44.4, 32.5, 'Mesopotâmia'] },
    { a: 122, t: 'A Muralha de Adriano', x: 'Cerca de 117 quilômetros de pedra e turfa cortam o norte da Britânia, com um forte a cada tanto e portões para controlar quem passa.', l: [-2.3, 55.0, 'Muralha de Adriano'] },
    { a: 165, t: 'A peste antonina', x: 'Soldados voltam do Oriente com uma doença, talvez varíola. Estimativas falam em milhões de mortos ao longo de uns quinze anos. Marco Aurélio governa e escreve as Meditações em meio à guerra e à epidemia.', l: [12.49, 41.89, 'Roma'] },
    { a: 192, t: 'O imperador gladiador', x: 'Cômodo lutava na arena e cobrava caro por isso do Tesouro. É estrangulado na véspera do Ano-Novo. Em 193, cinco homens se dizem imperadores.', l: [12.49, 41.89, 'Roma'] },
    { a: 212, t: 'Todos cidadãos', x: 'Caracala dá cidadania a quase todos os homens e mulheres livres do Império. Ganham direitos e, diz Dião Cássio, mais impostos a pagar.', l: [12.49, 41.89, 'Roma'] },
    { a: 235, t: 'Cinquenta anos de crise', x: 'Soldados fazem e matam imperadores. O Império se parte em três, a moeda perde a prata e os persas capturam um imperador, Valeriano, em 260.', l: [8.27, 50.0, 'Mogontiaco'] },
    { a: 274, t: 'Império de novo inteiro', x: 'Aureliano retoma Palmira, da rainha Zenóbia, e a Gália. Cerca Roma com a muralha que ainda está de pé e deixa a Dácia.', l: [38.27, 34.55, 'Palmira'] },
    { a: 293, t: 'Quatro no comando', x: 'Diocleciano divide o governo entre quatro imperadores, dois maiores e dois menores. Em 305 ele se aposenta para plantar repolhos em Split.', l: [16.44, 43.51, 'Split'] },
    { a: 313, t: 'Liberdade para os cristãos', x: 'Poucos meses depois de vencer na Ponte Mílvia, Constantino combina com Licínio a tolerância a todas as religiões e a devolução dos bens tirados das igrejas.', l: [9.19, 45.46, 'Milão'] },
    { a: 330, t: 'A nova capital', x: 'Constantino inaugura Constantinopla no lugar de Bizâncio, entre a Europa e a Ásia. Ela será a sede do Império Romano por mais de mil anos, com uma interrupção no século XIII.', l: [28.98, 41.01, 'Constantinopla'] },
    { a: 378, t: 'Adrianópolis', x: 'Godos que tinham cruzado o Danúbio como refugiados derrotam o exército do Oriente e matam o imperador Valente.', l: [26.56, 41.68, 'Adrianópolis'] },
    { a: 395, t: 'Ocidente e Oriente', x: 'Teodósio, que tinha feito do cristianismo niceno a religião oficial, morre e deixa o Império aos dois filhos. Nunca mais um só governará tudo.', l: [9.19, 45.46, 'Milão'] },
    { a: 410, t: 'O saque de Alarico', x: 'Os visigodos entram em Roma e a saqueiam por três dias. A capital do Ocidente já era Ravena, mas o choque corre o Mediterrâneo. Santo Agostinho escreve A Cidade de Deus em resposta.', l: [12.49, 41.89, 'Roma'] },
    { a: 455, t: 'Os vândalos', x: 'Genserico sai de Cartago com uma frota e pilha Roma por duas semanas. “Vandalismo” só aparece como palavra na Revolução Francesa.', l: [10.32, 36.85, 'Cartago'] },
    { a: 476, t: 'O último do Ocidente', x: 'Odoacro depõe o jovem Rômulo Augusto e manda as insígnias a Constantinopla: um imperador só bastava. Pouca gente na época achou que Roma tivesse acabado.', l: [12.2, 44.42, 'Ravena'] },
    { a: 537, t: 'Justiniano', x: 'O imperador do Oriente reconquista a África e luta por vinte anos pela Itália. Fica pronta a igreja de Santa Sofia. O Direito Romano que estudamos hoje vem da compilação que ele mandou fazer.', l: [28.98, 41.01, 'Constantinopla'] },
    { a: 1453, t: 'Cai Constantinopla', x: 'Os otomanos de Maomé II rompem as muralhas depois de 53 dias de cerco. Constantino XI morre na defesa. Os habitantes ainda se chamavam de romanos.', l: [28.98, 41.01, 'Constantinopla'] }
];

/** Polígonos em [longitude, latitude], recortados pelo litoral na hora de desenhar. */
export const PROVINCIAS = [
    { n: 'Lácio', p: [[11.9, 42.4], [13.2, 42.3], [14.1, 41.1], [12.9, 40.9], [11.5, 41.8]], d: [[-500, -264]] },
    { n: 'Itália', p: [[9.6, 44.4], [12.8, 44.3], [14.5, 43], [19, 40.3], [18, 39], [16.5, 37.4], [15.65, 38.1], [14, 39.6], [11, 41.4], [9.9, 42.9]], d: [[-264, 476], [540, 568]] },
    { n: 'Gália Cisalpina', p: [[7.3, 43.6], [9.6, 44.4], [12.8, 44.3], [13.9, 45.6], [12.5, 46.5], [9.5, 46.3], [7, 45.8], [6.9, 44.5]], d: [[-191, 476], [552, 568]] },
    { n: 'Sicília', p: [[11.8, 38.5], [15.6, 38.35], [15.6, 36.2], [12, 36.9]], d: [[-241, 476], [535, 827]] },
    { n: 'Córsega e Sardenha', p: [[7.8, 43.3], [10, 43.2], [10.1, 38.6], [7.9, 38.6]], d: [[-238, 455], [534, 700]] },
    { n: 'Hispânia Citerior', p: [[3.4, 42.4], [0.9, 43.4], [-1.7, 43.4], [-1.5, 42.6], [-2.5, 40.5], [-2.8, 38], [-1.5, 36.8], [1, 38.3]], d: [[-197, 420]] },
    { n: 'Hispânia Ulterior', p: [[-2.8, 38], [-5.5, 39], [-7.5, 38.2], [-7.6, 36.6], [-5.5, 35.9], [-1.5, 36.5]], d: [[-197, 420], [552, 615]] },
    { n: 'Lusitânia e Celtibéria', p: [[-1.5, 42.6], [-4, 42.2], [-8.2, 41.3], [-10, 41], [-10, 36.7], [-7.6, 36.6], [-7.5, 38.2], [-5.5, 39], [-2.8, 38], [-2.5, 40.5]], d: [[-133, 420]] },
    { n: 'Astúria e Galécia', p: [[-1.5, 42.6], [-1.6, 43.9], [-9.9, 44.2], [-9.9, 41], [-8.2, 41.3], [-4, 42.2]], d: [[-19, 411]] },
    { n: 'África', p: [[7.6, 37.6], [11.6, 37.5], [11.5, 34], [15, 32.8], [15.5, 30.2], [10.5, 31], [8, 34]], d: [[-146, 439], [534, 698]] },
    { n: 'Numídia', p: [[4, 37.3], [7.6, 37.6], [8, 34], [4.5, 34.4]], d: [[-46, 439], [534, 698]] },
    { n: 'Mauritânia', p: [[4, 37.3], [4.5, 34.4], [-1, 34.1], [-7, 33.3], [-10.5, 32.8], [-6.5, 36], [-2, 35.6]], d: [[42, 430]] },
    { n: 'Macedônia', p: [[19.2, 42.3], [20.6, 43], [23, 42.5], [23, 41.9], [24.9, 41], [24, 39.9], [22.5, 39.4], [19.5, 39.4], [18.8, 41]], d: [[-146, 1371]] },
    { n: 'Acaia', p: [[19.5, 39.4], [22.5, 39.4], [24.9, 39.2], [25.6, 36.8], [23, 36], [20.5, 37]], d: [[-146, 1204]] },
    { n: 'Ásia', p: [[26, 40.4], [29.3, 40], [30.4, 38.9], [29.3, 37], [27.6, 36.6], [25.8, 37.6]], d: [[-129, 1304]] },
    { n: 'Gália Narbonense', p: [[7.3, 43.6], [6.9, 44.5], [6.9, 45.9], [4.8, 45.6], [3.2, 44], [0.9, 43.4], [0.6, 42.7], [3.4, 42.2], [5.5, 42.8]], d: [[-121, 476]] },
    { n: 'Cirenaica', p: [[19, 30.3], [20, 32.8], [23.2, 33], [25.2, 31.8], [25, 30]], d: [[-74, 643]] },
    { n: 'Creta', p: [[23.2, 35.9], [26.6, 35.6], [26.5, 34.6], [23.2, 34.8]], d: [[-67, 1204]] },
    { n: 'Bitínia e Ponto', p: [[26, 40.4], [29.3, 40], [31.5, 40.5], [34.6, 40.6], [37, 41], [37, 42], [31, 42], [28.5, 41.3]], d: [[-63, 1300]] },
    { n: 'Cilícia', p: [[32, 36], [32.5, 37.2], [36, 38], [36.4, 36.6], [34, 35.9]], d: [[-64, 700]] },
    { n: 'Síria', p: [[35.5, 36.9], [36.1, 38], [38.2, 37], [40, 35.3], [38, 33.5], [36, 33.2], [34.9, 33.2], [35.5, 35]], d: [[-64, 636]] },
    { n: 'Chipre', p: [[32, 35.9], [34.8, 35.9], [34.3, 34.4], [32, 34.4]], d: [[-58, 965]] },
    { n: 'Gália', p: [[0.9, 43.4], [3.2, 44], [4.8, 45.6], [6.9, 45.9], [7.6, 47.6], [8.2, 49], [7.5, 50.4], [6, 51.8], [3.9, 52], [1.3, 51.1], [-2, 49.9], [-5.5, 48.8], [-2, 46.5], [-1.8, 43.3]], d: [[-50, 476]] },
    { n: 'Egito', p: [[25, 30], [25.2, 31.8], [34.2, 31.5], [34.9, 29.5], [33.5, 27.5], [35.6, 24], [31.5, 24], [30.5, 28.5]], d: [[-30, 641]] },
    { n: 'Galácia', p: [[30.4, 38.9], [29.3, 40], [31.5, 40.5], [34.6, 40.6], [34, 39], [33.5, 37.8], [32.5, 37.2], [30.4, 37.3]], d: [[-25, 1080]] },
    { n: 'Récia e Nórico', p: [[7.6, 47.6], [9.6, 47.7], [11, 48.7], [13.5, 48.6], [16.3, 48.2], [16, 46.7], [16, 45.4], [13.9, 45.6], [12.5, 46.5], [9.5, 46.3], [7, 45.8]], d: [[-15, 476]] },
    { n: 'Dalmácia', p: [[13.9, 45.6], [16, 45.4], [19.5, 44.8], [20.6, 43], [19.2, 42.3], [18.8, 41.6], [15, 43], [13.4, 44.8]], d: [[-9, 480], [537, 620]] },
    { n: 'Panônia', p: [[16, 46.7], [16.3, 48.2], [18.9, 47.9], [19, 46], [20.5, 44.8], [16, 45.4]], d: [[9, 433]] },
    { n: 'Mésia', p: [[20.5, 44.8], [22.6, 44.5], [25.5, 43.7], [28, 44.2], [29.7, 45.2], [28.5, 43.3], [27.8, 42.7], [23, 42.5], [20.6, 43], [19.5, 44.8]], d: [[6, 602]] },
    { n: 'Judeia', p: [[34.9, 33.2], [36, 33.2], [35.6, 31], [34.2, 31.3]], d: [[6, 638]] },
    { n: 'Capadócia', p: [[34, 39], [34.6, 40.6], [37, 41.1], [39.5, 41.2], [39.5, 38.3], [38.2, 37], [36, 38], [33.5, 37.8]], d: [[17, 1071]] },
    { n: 'Lícia e Panfília', p: [[28.2, 37], [30.4, 37.5], [32.5, 37.2], [32, 36], [29, 35.9]], d: [[43, 1080]] },
    { n: 'Trácia', p: [[23, 42.5], [27.8, 42.7], [29, 41.3], [26.2, 40], [24.9, 41], [23, 41.9]], d: [[46, 1360]] },
    { n: 'Britânia', p: [[-5.9, 49.9], [1.8, 50.9], [2, 53], [-1.3, 55.1], [-3.4, 54.9], [-3.5, 53.5], [-5.6, 51.8]], d: [[43, 410]] },
    { n: 'Campos Decumates', p: [[7.6, 47.6], [9.6, 47.7], [11, 48.7], [9.6, 49.3], [8.2, 50.2], [8.2, 49]], d: [[83, 260]] },
    { n: 'Dácia', p: [[22.6, 44.5], [21.5, 45.6], [22.8, 47.2], [25, 47], [25.8, 45.6], [25.2, 43.8]], d: [[106, 271]] },
    { n: 'Arábia', p: [[36, 33.2], [38, 33.3], [37, 31.3], [35.8, 29.3], [34.9, 29.5], [34.2, 31.3], [35.6, 31]], d: [[106, 636]] },
    { n: 'Armênia', p: [[39.5, 41.2], [44.5, 41], [46, 39.3], [43, 37.9], [39.5, 38.3]], d: [[114, 117]] },
    { n: 'Mesopotâmia', p: [[38.2, 36.9], [39.5, 38.3], [43, 37.5], [42, 35.6], [40, 35.3]], d: [[115, 117], [198, 363]] },
    { n: 'Babilônia', p: [[40, 35.3], [42, 35.6], [43, 37.5], [45.5, 35], [48, 31], [47.7, 30], [45, 31], [42, 33.5]], d: [[116, 117]] }
];

export const CURIOSIDADES = [
    { id: 'polegar', g: 'Arena', t: 'O polegar', x: 'Juvenal fala em “virar o polegar” para pedir a morte do vencido, mas nenhum texto diz para que lado. O polegar para baixo de hoje vem de um quadro de 1872, do francês Jean-Léon Gérôme.' },
    { id: 'morituri', g: 'Arena', t: 'Os que vão morrer', x: '“Ave, César, os que vão morrer te saúdam” aparece ligada a um único episódio, contado por Suetônio e Dião Cássio: condenados saudaram Cláudio antes de uma batalha naval. Não há registro de gladiador usando a frase na arena.' },
    { id: 'morte', g: 'Arena', t: 'Nem toda luta era até a morte', x: 'Um gladiador treinado custava caro. Estimativas para o século I falam em cerca de uma morte a cada cinco a dez combates. Muitos perdiam, pediam dispensa e voltavam a lutar.' },
    { id: 'juiz', g: 'Arena', t: 'Havia juiz', x: 'Mosaicos mostram um árbitro de túnica com listras e uma vara comprida, a postos para separar os lutadores. Chamava-se summa rudis.' },
    { id: 'rudis', g: 'Arena', t: 'A espada de madeira', x: 'A rudis, uma espada de madeira, era entregue a quem recebia a liberdade. Nem todos chegavam lá: o epitáfio do gladiador Flama conta 34 lutas, 21 vitórias, 9 empates e 4 derrotas em que foi poupado. Morreu aos 30 anos.' },
    { id: 'prisco', g: 'Arena', t: 'Prisco e Vero', x: 'O único combate de gladiadores descrito em detalhe é o de Prisco e Vero, num poema de Marcial. Os dois ergueram o dedo ao mesmo tempo, e Tito deu a vitória e a liberdade a ambos.' },
    { id: 'cevada', g: 'Arena', t: 'Comedores de cevada', x: 'Gladiadores eram apelidados de hordearii. Ossos encontrados em Éfeso confirmam uma dieta de cereais e leguminosas, com uma bebida de cinzas que repunha cálcio.' },
    { id: 'mulheres', g: 'Arena', t: 'Amazona e Aquília', x: 'Um relevo de Halicarnasso mostra duas gladiadoras, Amazona e Aquília, dispensadas de pé. Septímio Severo proibiu mulheres na arena por volta do ano 200.' },
    { id: 'grafite', g: 'Arena', t: 'Ídolos de parede', x: 'Em Pompeia, um grafite chama o trácio Celado de “suspiro das moças”. Outros anotam vitórias e derrotas como uma tabela de campeonato.' },
    { id: 'velario', g: 'Arena', t: 'Toldo de marinheiro', x: 'O Coliseu tinha um toldo enorme, o velarium. Quem o manobrava eram marinheiros da frota, com base perto do anfiteatro.' },
    { id: 'naumaquia', g: 'Arena', t: 'Batalha de navios', x: 'César mandou escavar um lago em Roma, em 46 a.C., para uma batalha naval com milhares de remadores e combatentes. Foi a primeira naumaquia da cidade.' },
    { id: 'seguro', g: 'Arena', t: 'Médico de gladiador', x: 'Galeno, o médico mais influente da Antiguidade, começou cuidando de gladiadores em Pérgamo. Tratar aquelas feridas ensinou a ele muito sobre o corpo humano.' },
    { id: 'imperador', g: 'César', t: 'Nunca foi imperador', x: 'César foi ditador. O primeiro imperador foi Augusto, seu herdeiro. Mesmo assim o nome virou título: “kaiser” e “czar” vêm de César.' },
    { id: 'etu', g: 'César', t: 'Até tu, Brutus?', x: 'A frase ficou famosa na peça de Shakespeare, mas já circulava no teatro inglês. Suetônio diz que César caiu calado, e que alguns contavam que ele disse em grego: “você também, menino?”.' },
    { id: 'salada', g: 'César', t: 'A salada é de outro César', x: 'A salada Caesar foi criada por volta de 1924 em Tijuana, no México, no restaurante de Caesar Cardini, um imigrante italiano.' },
    { id: 'cifra', g: 'César', t: 'A cifra', x: 'Em cartas reservadas, César trocava cada letra pela que vinha três casas depois. O método ainda é ensinado como primeiro exemplo de criptografia.' },
    { id: 'louro', g: 'César', t: 'A coroa e a calvície', x: 'Suetônio conta que César se incomodava com a calvície, penteava o cabelo para a frente e, de todas as honras, a que mais usou foi o direito de andar com a coroa de louros.' },
    { id: 'pirata', g: 'César', t: 'Sou caro', x: 'Preso por piratas aos 25 anos, César achou pouco o resgate de 20 talentos e mandou pedir 50. Escrevia poemas e dava bronca em quem não aplaudisse.' },
    { id: 'terceira', g: 'César', t: 'Ele, em terceira pessoa', x: 'César escreveu a própria guerra falando de si como “César”. O texto é tão claro que serviu por séculos de primeira leitura a quem aprende latim.' },
    { id: 'julho', g: 'César', t: 'O mês de julho', x: 'O mês se chamava Quintilis, o quinto do calendário antigo. Mudou de nome em 44 a.C. em homenagem a César. Agosto foi depois, para Augusto.' },
    { id: 'bissexto', g: 'César', t: 'O erro dos bissextos', x: 'Morto César, os pontífices contaram errado e fizeram um ano bissexto a cada três. Augusto precisou suspender alguns para acertar.' },
    { id: 'vidi', g: 'César', t: 'Vim, vi, venci', x: 'Veni, vidi, vici resumiu a vitória sobre Fárnaces, em Zela, na atual Turquia, em 47 a.C. A campanha durou poucos dias e a batalha, algumas horas.' },
    { id: 'giraffa', g: 'César', t: 'A primeira girafa', x: 'Nos triunfos de 46 a.C., César mostrou a Roma uma girafa. Chamavam o bicho de camelopardo, porque lembrava um camelo com manchas de leopardo. Plínio conta que, por ser tão mansa, ganhou também o apelido de ovelha selvagem.' },
    { id: 'cometa', g: 'César', t: 'O cometa', x: 'Nos jogos em memória de César, em julho de 44 a.C., um cometa brilhou por sete dias. O povo disse que era a alma dele subindo. Otávio pôs a estrela nas moedas.' },
    { id: 'testamento', g: 'César', t: 'Um dos assassinos era herdeiro', x: 'Décimo Bruto, que buscou César em casa no dia da morte, estava no testamento como herdeiro de reserva.' },
    { id: 'cleopatra', g: 'César', t: 'Não era tapete', x: 'Plutarco conta que Cleópatra entrou no palácio, para encontrar César, dentro de um saco de dormir. O tapete é erro de tradução que virou cinema.' },
    { id: 'urina', g: 'Cidade', t: 'O dinheiro não cheira', x: 'Vespasiano taxou a urina recolhida nas latrinas, usada por lavanderias e curtumes. Ao filho que reclamou, mostrou uma moeda e perguntou se cheirava.' },
    { id: 'concreto', g: 'Cidade', t: 'O concreto que sara', x: 'O concreto romano leva cinza vulcânica e grumos de cal. Quando racha e entra água, a cal se dissolve e fecha a fissura. O Panteão tem a maior cúpula de concreto sem armação do mundo.' },
    { id: 'aqueduto', g: 'Cidade', t: 'Onze aquedutos', x: 'No século III, onze aquedutos abasteciam Roma. Um deles, o Aqua Virgo, aberto em 19 a.C., ainda alimenta a Fontana di Trevi.' },
    { id: 'predio', g: 'Cidade', t: 'Prédios de aluguel', x: 'A maior parte dos romanos morava em prédios, as insulae. Augusto limitou a altura a cerca de 20 metros, porque caíam. Quanto mais alto o andar, mais barato o aluguel.' },
    { id: 'transito', g: 'Cidade', t: 'Rodízio de carroças', x: 'César proibiu quase todo veículo de rodas em Roma durante o dia. As entregas passaram para a noite, e Juvenal reclama do barulho que não deixa dormir.' },
    { id: 'termas', g: 'Cidade', t: 'Banho para milhares', x: 'As Termas de Caracala recebiam cerca de 1.600 pessoas ao mesmo tempo, com piscina, ginásio, jardins e bibliotecas.' },
    { id: 'cola', g: 'Cidade', t: 'Cidade de um milhão', x: 'Estima-se que Roma tenha chegado perto de um milhão de habitantes no século I. Nenhuma cidade da Europa ocidental repetiu o número até Londres, por volta de 1800.' },
    { id: 'jornal', g: 'Cidade', t: 'O diário oficial', x: 'Em 59 a.C., como cônsul, César mandou publicar os atos do Senado e do povo. As Acta Diurna ficavam expostas em público e são chamadas de primeiro jornal.' },
    { id: 'cores', g: 'Cidade', t: 'Estátua colorida', x: 'As estátuas de mármore eram pintadas. O branco que associamos a Roma é só o que sobrou depois que a tinta se perdeu.' },
    { id: 'porcaria', g: 'Mesa', t: 'Molho de peixe', x: 'O garum, molho de peixe fermentado, ia em quase tudo, até em doce. O mais caro vinha da Hispânia e custava como perfume.' },
    { id: 'tomate', g: 'Mesa', t: 'Sem tomate', x: 'Nenhum romano antigo comeu molho de tomate, milho ou batata. Tudo isso veio da América, mais de mil anos depois do fim do Império do Ocidente.' },
    { id: 'vinho', g: 'Mesa', t: 'Vinho com água', x: 'O vinho era misturado com água, quente ou fria. Beber puro era coisa de bárbaro, ou de quem queria se embriagar.' },
    { id: 'vomitorio', g: 'Mesa', t: 'O vomitório', x: 'Vomitorium era a passagem por onde a multidão saía do anfiteatro. A sala para vomitar entre um prato e outro é um mal-entendido moderno.' },
    { id: 'fastfood', g: 'Mesa', t: 'Comida de balcão', x: 'Pompeia tinha dezenas de balcões com potes embutidos que vendiam comida pronta. Um deles, escavado até 2020, ainda guardava restos de pato, cabrito e caracol.' },
    { id: 'sal', g: 'Exército', t: 'Salário', x: 'A palavra vem de salarium, ligada ao sal. Que os soldados recebiam em sal é repetido em todo lugar, mas nenhuma fonte antiga diz isso com clareza.' },
    { id: 'marcha', g: 'Exército', t: 'Um castelo por noite', x: 'Em território inimigo, a legião podia marchar até uns 30 quilômetros por dia e ainda cavava fosso e paliçada ao chegar. O traçado era sempre o mesmo, para todos acharem a própria tenda.' },
    { id: 'dizimar', g: 'Exército', t: 'Dizimar', x: 'Hoje quer dizer destruir quase tudo. No exército romano era matar um em cada dez, por sorteio, pelas mãos dos próprios colegas.' },
    { id: 'aguia', g: 'Exército', t: 'A águia', x: 'Perder a águia da legião era a maior das vergonhas. Augusto negociou por anos com os partas a volta das que Crasso perdeu em Carras.' },
    { id: 'estrada', g: 'Exército', t: 'Oitenta mil quilômetros', x: 'As estradas principais pavimentadas somavam perto de 80 mil quilômetros. Com troca de cavalos, um mensageiro fazia uns 80 por dia, e mais em emergência.' },
    { id: 'idos', g: 'Tempo', t: 'Que dia são os idos?', x: 'O mês romano tinha três marcos: calendas, nonas e idos. As outras datas eram contadas para trás. Calendário vem de calendas, o dia em que venciam as dívidas.' },
    { id: 'hora', g: 'Tempo', t: 'Hora elástica', x: 'O dia claro era dividido em doze horas, e a noite também. Em Roma, uma hora de verão durava uns 75 minutos e uma de inverno, uns 45.' },
    { id: 'setembro', g: 'Tempo', t: 'Setembro é o nono', x: 'Setembro, outubro, novembro e dezembro querem dizer sétimo, oitavo, nono e décimo. O ano romano antigo começava em março.' },
    { id: 'planeta', g: 'Tempo', t: 'Os planetas', x: 'Mercúrio, Vênus, Marte, Júpiter e Saturno levam nomes de deuses romanos. Netuno, descoberto em 1846, seguiu a tradição.' }
];

export const PERGUNTAS = [
    { p: 'César foi o primeiro imperador de Roma?', o: ['Não, foi Augusto', 'Sim, a partir de 49 a.C.', 'Não, foi Nero'], x: 'César foi ditador. Otávio, seu herdeiro, recebeu o nome de Augusto em 27 a.C.' },
    { p: 'O que César fez quando os piratas pediram 20 talentos por ele?', o: ['Mandou pedir 50', 'Fugiu a nado', 'Pagou e agradeceu'], x: 'Achou o preço ofensivo. Depois de solto, voltou e prendeu os piratas.' },
    { p: 'Que limite César cruzou para começar a guerra civil?', o: ['O rio Rubicão', 'O rio Reno', 'Os Alpes'], x: 'O Rubicão separava sua província da Itália. Um general não podia atravessá-lo com tropas.' },
    { p: 'Quantos golpes César recebeu nos Idos de Março, segundo Suetônio?', o: ['23', '3', '60'], x: 'Um médico, Antístio, concluiu que só um deles foi mortal.' },
    { p: 'Os Idos de Março correspondem a que dia?', o: ['15', '1º', '31'], x: 'Em março, maio, julho e outubro os idos caem no dia 15. Nos outros meses, no dia 13.' },
    { p: 'Quanto durou o ano de 46 a.C.?', o: ['445 dias', '365 dias', '304 dias'], x: 'César acrescentou meses para realinhar o calendário com as estações.' },
    { p: 'Qual mês tem o nome de César?', o: ['Julho', 'Agosto', 'Março'], x: 'Antes se chamava Quintilis. Agosto homenageia Augusto.' },
    { p: 'Que autor tornou famosa a frase “até tu, Brutus?”', o: ['Shakespeare', 'Suetônio', 'Cícero'], x: 'Suetônio registra outra versão, em grego, e com ressalva.' },
    { p: 'Onde César foi morto?', o: ['No salão do teatro de Pompeu', 'No Coliseu', 'No Capitólio'], x: 'O Senado se reunia ali por causa de uma reforma. O Coliseu só existiria mais de um século depois.' },
    { p: '“Vim, vi, venci” fala de qual campanha?', o: ['Zela, na Ásia Menor', 'Alésia, na Gália', 'Canas, na Itália'], x: 'Foi a vitória rápida sobre Fárnaces, em 47 a.C.' },
    { p: 'Quem César cercou em Alésia?', o: ['Vercingetórix', 'Aníbal', 'Armínio'], x: 'O chefe gaulês se entregou em 52 a.C.' },
    { p: 'Quem eram os parceiros de César na aliança de 60 a.C.?', o: ['Pompeu e Crasso', 'Antônio e Lépido', 'Bruto e Cássio'], x: 'A aliança ficou conhecida como primeiro triunvirato.' },
    { p: 'Como César cifrava suas cartas?', o: ['Trocando cada letra pela terceira seguinte', 'Escrevendo de trás para a frente', 'Com tinta invisível'], x: 'É a cifra de César, ainda usada para ensinar criptografia.' },
    { p: 'Em que ano o Coliseu foi inaugurado?', o: ['80 d.C.', '44 a.C.', '313 d.C.'], x: 'Tito abriu o Anfiteatro Flávio com cem dias de jogos.' },
    { p: 'O que um gladiador recebia ao ganhar a liberdade?', o: ['Uma espada de madeira', 'Uma coroa de ouro', 'Um cavalo'], x: 'A rudis marcava o fim da obrigação de lutar.' },
    { p: 'Como terminou o combate entre Prisco e Vero?', o: ['Os dois venceram', 'Os dois morreram', 'Um deles fugiu'], x: 'Tito declarou ambos vencedores e deu a liberdade aos dois.' },
    { p: 'Qual gladiador lutava com rede e tridente?', o: ['Reciário', 'Murmilo', 'Trácio'], x: 'Lutava sem elmo, ao contrário da maioria. O secutor costumava ser o seu rival.' },
    { p: 'O que gladiadores comiam em grande quantidade?', o: ['Cevada e feijão', 'Carne de leão', 'Peixe cru'], x: 'Daí o apelido hordearii, comedores de cevada.' },
    { p: 'Que imperador lutou na arena?', o: ['Cômodo', 'Trajano', 'Marco Aurélio'], x: 'Cômodo, filho de Marco Aurélio, ainda cobrava cachê do Tesouro.' },
    { p: 'De onde Espártaco fugiu em 73 a.C.?', o: ['Cápua', 'Pompeia', 'Alexandria'], x: 'Cerca de setenta homens escaparam de uma escola de gladiadores.' },
    { p: 'O que era um vomitorium?', o: ['Uma saída do anfiteatro', 'Uma sala de banquete', 'Um remédio'], x: 'Por ele a multidão era “despejada” para fora em poucos minutos.' },
    { p: 'Que general cruzou os Alpes com elefantes?', o: ['Aníbal', 'Pirro', 'Cipião'], x: 'Em 218 a.C., na Segunda Guerra Púnica.' },
    { p: 'De onde vem “vitória de Pirro”?', o: ['De um rei que venceu com perdas demais', 'De uma batalha naval', 'De um poema de Virgílio'], x: 'Pirro, rei do Epiro, venceu Roma, mas perdeu boa parte do exército que tinha trazido.' },
    { p: 'Com qual imperador Roma chegou ao maior tamanho?', o: ['Trajano', 'Augusto', 'Constantino'], x: 'Em 117 d.C., do norte da atual Inglaterra à Mesopotâmia.' },
    { p: 'O que Nero fazia quando Roma começou a queimar?', o: ['Estava em Âncio, fora da cidade', 'Tocava lira no Coliseu', 'Dormia no Palatino'], x: 'Tácito diz que ele voltou e abriu os jardins aos desabrigados.' },
    { p: 'Quem foi Plínio, o Velho?', o: ['Um estudioso morto na erupção do Vesúvio', 'Um imperador', 'Um gladiador famoso'], x: 'Comandava a frota em Miseno e foi socorrer gente em 79 d.C.' },
    { p: 'O que Caracala deu a quase todos em 212?', o: ['Cidadania romana', 'Terras na Gália', 'Um ano sem impostos'], x: 'A medida valeu para quase todos os homens e mulheres livres do Império.' },
    { p: 'Que cidade Constantino transformou em capital?', o: ['Bizâncio', 'Cartago', 'Atenas'], x: 'Rebatizada de Constantinopla, hoje é Istambul.' },
    { p: 'Quem depôs Rômulo Augusto, em 476?', o: ['Odoacro', 'Átila', 'Alarico'], x: 'O último imperador em Ravena tinha o nome do fundador de Roma e o do primeiro imperador.' },
    { p: 'Até quando durou o Império Romano do Oriente?', o: ['1453', '476', '800'], x: 'Caiu com a tomada de Constantinopla pelos otomanos.' },
    { p: 'Que alimento os romanos antigos não conheciam?', o: ['Tomate', 'Azeitona', 'Pão'], x: 'Tomate, milho e batata vieram da América.' },
    { p: 'O que era o garum?', o: ['Molho de peixe fermentado', 'Um tipo de pão', 'Vinho com mel'], x: 'Temperava quase todos os pratos.' },
    { p: 'O que Vespasiano resolveu taxar?', o: ['A urina das latrinas', 'As janelas', 'As barbas'], x: 'Ela servia a lavanderias e curtumes. Daí “dinheiro não tem cheiro”.' },
    { p: 'Como era a hora romana?', o: ['Variava com a estação', 'Tinha sempre 60 minutos', 'Tinha cem minutos'], x: 'O dia claro era dividido em doze partes, mais longas no verão.' },
    { p: 'O que queria dizer dizimar uma tropa?', o: ['Matar um em cada dez', 'Destruir tudo', 'Pagar dez moedas'], x: 'Era um castigo, decidido por sorteio.' },
    { p: 'Por que dezembro tem “dez” no nome?', o: ['Era o décimo mês', 'Tem dez feriados', 'Homenageia Décimo Bruto'], x: 'O ano romano antigo começava em março.' },
    { p: 'Que fontes antigas dizem para que lado ia o polegar da morte?', o: ['Nenhuma', 'Suetônio e Tácito', 'O próprio César'], x: 'O gesto para baixo se firmou com uma pintura de 1872.' },
    { p: 'Qual guerra destruiu Cartago?', o: ['A Terceira Guerra Púnica', 'A Guerra da Gália', 'A guerra contra Pirro'], x: 'Em 146 a.C., o mesmo ano em que Corinto foi arrasada.' },
    { p: 'O que foram as Doze Tábuas?', o: ['A primeira lei escrita de Roma', 'Um jogo de tabuleiro', 'Um calendário'], x: 'De cerca de 450 a.C., puseram as regras à vista de todos.' },
    { p: 'Quem herdou o nome e a fortuna de César?', o: ['Otávio', 'Marco Antônio', 'Cesarião'], x: 'Era sobrinho-neto de César e tinha 18 anos.' }
];

/** Efemérides [mês, dia, texto]. Datas romanas convertidas ao nosso dia do mês, sem corrigir o calendário. */
export const EFEMERIDES = [
    [1, 1, 'Em 45 a.C., o calendário de César começou a valer.'],
    [1, 10, 'Por volta deste dia, em 49 a.C., César cruzou o Rubicão.'],
    [1, 16, 'Em 27 a.C., Otávio recebeu o nome de Augusto.'],
    [1, 24, 'Em 41 d.C., Calígula foi morto por seus guardas.'],
    [2, 15, 'Nas Lupercais de 44 a.C., César recusou o diadema de rei.'],
    [3, 15, 'Idos de Março. Em 44 a.C., César foi morto numa sessão do Senado, no teatro de Pompeu.'],
    [3, 17, 'Em 180 d.C., morreu Marco Aurélio.'],
    [4, 21, 'Aniversário de Roma, fundada em 753 a.C. segundo a tradição.'],
    [5, 11, 'Em 330 d.C., Constantinopla foi inaugurada.'],
    [5, 29, 'Em 1453, caiu Constantinopla.'],
    [7, 12, 'Aniversário tradicional de Júlio César.'],
    [7, 18, 'Em 64 d.C., começou o grande incêndio de Roma.'],
    [8, 2, 'Em 216 a.C., Aníbal venceu em Canas.'],
    [8, 9, 'Em 48 a.C., César venceu Pompeu em Farsália. Em 378 d.C., os godos venceram em Adrianópolis.'],
    [8, 24, 'Em 410 d.C., Alarico entrou em Roma.'],
    [9, 2, 'Em 31 a.C., Otávio venceu Antônio e Cleópatra em Ácio.'],
    [9, 4, 'Em 476 d.C., Rômulo Augusto foi deposto.'],
    [9, 23, 'Aniversário de Augusto, nascido em 63 a.C.'],
    [10, 28, 'Em 312 d.C., Constantino venceu na Ponte Mílvia.'],
    [12, 7, 'Em 43 a.C., Cícero foi morto por ordem de Antônio.'],
    [12, 17, 'Começavam as Saturnais, com presentes e mesas em que senhores serviam escravos.'],
    [12, 31, 'Em 192 d.C., Cômodo foi estrangulado.']
];

export const ano = a => a < 0 ? `${-a} a.C.` : `${a} d.C.`;
export const governo = a => GOVERNOS.findLast(g => g[0] <= a) || GOVERNOS[0];
export const era = a => ERAS.findLast(e => e.de <= a) || ERAS[0];
export const sobRoma = (p, a) => p.d.some(([de, ate]) => a >= de && a < ate);

/** Efeméride do dia ou a próxima, com a distância em dias. */
export function efemeride(d = new Date()) {
    const hoje = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    let melhor = null;
    for (const [m, dia, x] of EFEMERIDES) for (const a of [0, 1]) {
        const q = new Date(d.getFullYear() + a, m - 1, dia);
        const falta = Math.round((q - hoje) / 864e5);
        if (falta >= 0 && (!melhor || falta < melhor.falta)) melhor = { falta, texto: x, dia, mes: m };
    }
    return melhor;
}
