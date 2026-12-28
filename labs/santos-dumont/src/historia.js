/**
 * historia: tudo o que o lab conta. Sem DOM, para o teste conferir voz e fonte.
 *
 * Voz "santos": traduções e adaptações do livro dele, "My Airships" (Londres, 1904, domínio público).
 * Voz "narra": narradora, em terceira pessoa.
 */
export const FALAS = {
    abertura: { quem: 'narra', texto: 'Saint-Cloud, 19 de outubro de 1901. Dos 25 juízes convidados, só cinco apareceram. O vento sopra a seis metros por segundo na altura da Torre.' },
    largada: { quem: 'narra', texto: 'Duas horas e quarenta e dois minutos da tarde. Está valendo. Trinta minutos para contornar a Torre Eiffel e voltar.' },
    sena: { quem: 'santos', texto: 'Eu parto direto para a Torre. O vento me pega de lado e me empurra para a esquerda. Mantenho a proa mais à direita e sigo.' },
    bois: { quem: 'narra', texto: 'Embaixo está o Bois de Boulogne. O ar frio das árvores encolhe o hidrogênio, e o balão fica mais pesado.' },
    vista: { quem: 'santos', texto: 'A Torre era o meu único perigo, e também a minha linha de chegada. É preciso passar perto, mas não perto demais.' },
    contorno: { quem: 'narra', texto: 'Em agosto, foi na volta daqui que ele caiu. Agora, contorne o para-raios a uns cinquenta metros.' },
    contornou: { quem: 'narra', texto: 'Contornada! Em 1901, foram nove minutos até aqui. Lá embaixo, o Trocadéro inteiro grita. Agora a volta é contra o vento.' },
    pane1: { quem: 'santos', texto: 'A quinhentos metros da Torre, o motor quase para. Tenho que largar o leme e mexer na mistura e na faísca, com o risco de perder o rumo.' },
    voltou: { quem: 'santos', texto: 'O motor pegou de novo!' },
    pane2: { quem: 'santos', texto: 'Sobre o Bois, o motor falha outra vez. O balão desce. Jogo os pesos para trás e aponto a proa para o céu.' },
    multidao: { quem: 'narra', texto: 'A multidão do hipódromo aplaude. Quando ele empina o balão, os aplausos viram gritos de susto.' },
    longchamp: { quem: 'narra', texto: 'O hipódromo de Longchamp e, logo adiante, o Sena. Saint-Cloud está do outro lado.' },
    reta: { quem: 'narra', texto: 'O parque do Aéro-Club está à frente. Cruze por cima dele, e o relógio para.' },
    ganhou: { quem: 'santos', texto: 'Ganhei o prêmio?' },
    premio: { quem: 'narra', texto: 'Sim! A comissão ainda discutiu o segundo exato em que a corda foi agarrada. Paris inteira já tinha decidido.' },
    tarde: { quem: 'narra', texto: 'Passou dos trinta minutos. Aconteceu com ele também, em julho. Ele tentou outra vez, e outra, e outra.' },
    rasgou: { quem: 'narra', texto: 'A seda rasgou. Em oito de agosto de 1901, o balão número cinco explodiu no telhado de um hotel do Trocadéro. Ele ficou pendurado, ileso, e encomendou o próximo na mesma noite.' },
    caiu: { quem: 'narra', texto: 'O balão tocou os telhados. Os bombeiros de Passy já sabem o caminho.' },
    bagatelle: { quem: 'narra', texto: 'Campo de Bagatelle, doze de novembro de 1906. O catorze bis é estranho: voa de costas para a própria cauda, e o piloto vai em pé, dentro de um cesto de balão.' },
    rolagem: { quem: 'narra', texto: 'Motor cheio. Cinquenta cavalos numa caixa de bambu e seda. Deixe correr até uns trinta e cinco por hora e puxe de leve.' },
    voou: { quem: 'narra', texto: 'Saiu do chão! De um carro ao lado, Henry Farman joga pratos na grama para marcar onde as rodas subiram e onde vão tocar.' },
    recorde: { quem: 'narra', texto: 'Duzentos e vinte metros em vinte e um segundos e meio. É o primeiro recorde de aviação homologado do mundo.' },
    livre: { quem: 'narra', texto: 'Paris é sua. Procure os cartões-postais espalhados pela cidade. Cada um guarda uma história.' },
    hangar: { quem: 'narra', texto: 'O hangar de Saint-Cloud. Gire a máquina e toque nos pontos para ver como ela funciona.' }
};

export const EVENTOS = { largada: 'largada', sena: 'sena', 'bois-ida': 'bois', 'torre-vista': 'vista', contorno: 'contorno', contornou: 'contornou', pane1: 'pane1', 'motor-voltou': 'voltou', pane2: 'pane2', longchamp: 'longchamp', reta: 'reta' };

/** Cada item cita de onde vem. "mito" marca o que se repete sem sustentação ou com ressalva. */
export const CURIOSIDADES = [
    { id: 'premio', ano: 1901, titulo: 'O dinheiro ficou com os outros', texto: 'O Prêmio Deutsch valia 125 mil francos com os juros. Ele deu 75 mil aos pobres de Paris, por meio do chefe de polícia, e o restante aos mecânicos e ajudantes.', fonte: 'My Airships, cap. XV' },
    { id: 'juros', ano: 1901, titulo: 'Quarenta segundos de discussão', texto: 'Ele cruzou a linha com 29min31s, mas a corda só foi agarrada aos 30min40s. Parte da comissão quis negar o prêmio. O público e os jornais ficaram do lado dele, e a votação também.', fonte: 'My Airships, cap. XV' },
    { id: 'hotel', ano: 1901, titulo: 'Pendurado no Trocadéro', texto: 'Em 8 de agosto uma válvula fraca deixou o Nº 5 murcho. Os cabos entraram na hélice, o balão bateu num telhado e estourou como um saco de papel. Os bombeiros o puxaram com uma corda.', fonte: 'My Airships, cap. XIII' },
    { id: 'dias', ano: 1901, titulo: 'Balão novo em 22 dias', texto: 'Na noite da queda ele já tinha passado as medidas do Nº 6. Ficou pronto em 22 dias, com 630 m³ de hidrogênio.', fonte: 'My Airships, cap. XIV' },
    { id: 'flamula', ano: 1901, titulo: 'Camões no céu de Paris', texto: 'A flâmula vermelha trazia as iniciais P.M.N.D.N.: "Por mares nunca dantes navegados", verso de Os Lusíadas.', fonte: 'My Airships' },
    { id: 'quilha', ano: 1901, titulo: 'Corda de piano no lugar do cordame', texto: 'As cordas comuns pesavam e seguravam o vento. Ele trocou tudo por aço de piano, com 0,8 mm de espessura, e quase não se via do que o cesto pendia.', fonte: 'My Airships, cap. XI' },
    { id: 'cafe', ano: 1903, titulo: 'Estacionou o dirigível para tomar café', texto: 'Com o pequeno Nº 9, a Baladeuse, ele pousou diante do próprio apartamento, na avenida Champs-Élysées, subiu, tomou café e voltou a voar.', fonte: 'My Airships, cap. XXII' },
    { id: 'relogio', ano: 1904, titulo: 'O relógio que foi para o pulso', texto: 'Tirar o relógio do bolso com as mãos no comando era um risco. O amigo Louis Cartier fez para ele um modelo de pulso com pulseira de couro, vendido depois com o nome Santos.', fonte: 'Cartier; Museu do Ar e do Espaço' },
    { id: 'inventou-relogio', mito: true, titulo: 'Ele inventou o relógio de pulso?', texto: 'Não. Relógios de pulso já existiam, usados quase só por mulheres e por militares. O modelo dele ajudou a tornar o objeto comum entre os homens.', fonte: 'Wikipédia, Santos-Dumont' },
    { id: 'escalou', mito: true, titulo: 'Escalou a quilha sem cinto para religar o motor?', texto: 'A imprensa contou assim e a cena se repete até hoje. No livro ele fala em largar o leme e mexer nas alavancas da mistura e da faísca, sem sair do cesto.', fonte: 'My Airships, cap. XV, contra a imprensa da época' },
    { id: 'primeiro', mito: true, titulo: 'Quem voou primeiro?', texto: 'Os irmãos Wright voaram em dezembro de 1903, com trilho e vento de frente, e quase sem público. O 14-Bis fez em 1906 o primeiro voo de avião oficialmente observado na Europa, saindo do chão só com as próprias rodas. As duas frases são verdadeiras.', fonte: 'FAI; Aéro-Club de France; Smithsonian' },
    { id: 'nome14', ano: 1906, titulo: 'Por que 14-Bis?', texto: 'Para testar o avião no ar, ele o pendurou debaixo do dirigível Nº 14. O avião virou "14 bis", o segundo 14.', fonte: 'Wikipédia, Santos-Dumont 14-bis' },
    { id: 'ombros', ano: 1906, titulo: 'Pilotava com os ombros', texto: 'Nos voos de novembro, os cabos dos ailerons iam presos às costas do casaco. Para inclinar as asas, ele inclinava o corpo.', fonte: 'Wikipédia, Santos-Dumont 14-bis' },
    { id: 'pratos', ano: 1906, titulo: 'Recorde medido com pratos', texto: 'Em 12 de novembro, Henry Farman seguia o avião de carro e atirava pratos na grama no ponto da decolagem e no do pouso. Depois foi só medir: 220 metros.', fonte: 'Wikipédia, Santos-Dumont 14-bis' },
    { id: 'demoiselle', ano: 1909, titulo: 'Um avião de código aberto', texto: 'A Demoiselle pesava 110 kg vazia e passava dos 90 km/h. Ele publicou os planos e não cobrou patente: quem quisesse podia construir.', fonte: 'Wikipédia, Santos-Dumont Demoiselle' },
    { id: 'encantada', ano: 1918, titulo: 'A casa da escada de meio degrau', texto: 'Em Petrópolis ele desenhou A Encantada, com degraus recortados em que só se começa com o pé direito, chuveiro aquecido a álcool e um observatório no telhado.', fonte: 'Museu Casa de Santos Dumont' },
    { id: 'chapeu', ano: 1903, titulo: 'Apagou um incêndio com o chapéu', texto: 'Sobre o Sena, a chama do motor voltou pelo carburador do Nº 9, a poucos metros do hidrogênio. Ele abafou o fogo com o panamá e seguiu, segundo ele, "sem outro incidente".', fonte: 'My Airships, cap. IX' },
    { id: 'torre-cor', ano: 1899, titulo: 'A Torre já foi amarela', texto: 'Dois anos antes do voo ela foi pintada em cinco tons, do amarelo-alaranjado na base ao amarelo-claro no topo. É a cor que você vê aqui.', fonte: 'Société d\'Exploitation de la Tour Eiffel' },
    { id: 'trocadero', ano: 1878, titulo: 'O palácio que sumiu', texto: 'O Trocadéro que você sobrevoa foi erguido para a exposição de 1878 e demolido em 1935. O Palais de Chaillot, de hoje, ocupa o lugar dele.', fonte: 'Wikipédia, Trocadéro Palace' },
    { id: 'roda', ano: 1900, titulo: 'Uma roda-gigante de 96 metros', texto: 'A Grande Roue tinha 96 metros e 40 cabines do tamanho de um bonde. Na Primeira Guerra, as cabines viraram casas para famílias desalojadas.', fonte: 'Wikipédia, Grande Roue de Paris' },
    { id: 'fim', ano: 1932, titulo: 'O último capítulo', texto: 'Doente e abalado, em parte, pelo uso do avião em guerras, ele morreu no Guarujá em 23 de julho de 1932, aos 59 anos. Hoje dá nome ao aeroporto central do Rio.', fonte: 'Wikipédia, Santos-Dumont' }
];

/** Cartões-postais do voo livre: lugar no mundo e a história que abrem. */
export const POSTAIS = [
    { id: 'torre', lugar: 'Torre Eiffel', x: 62, z: 40, h: 190, c: 'torre-cor' },
    { id: 'trocadero', lugar: 'Trocadéro', x: -455, z: -330, h: 105, c: 'trocadero' },
    { id: 'hotel', lugar: 'Telhados de Passy', x: -760, z: -160, h: 70, c: 'hotel' },
    { id: 'roda', lugar: 'Grande Roue', x: 330, z: 850, h: 120, c: 'roda' },
    { id: 'arco', lugar: 'Champs-Élysées', x: 240, z: -1620, h: 85, c: 'cafe' },
    { id: 'invalidos', lugar: 'Inválidos', x: 1290, z: 260, h: 125, c: 'primeiro' },
    { id: 'lago', lugar: 'Lago do Bois', x: -2170, z: -650, h: 60, c: 'chapeu' },
    { id: 'auteuil', lugar: 'Hipódromo de Auteuil', x: -2780, z: 1100, h: 70, c: 'escalou' },
    { id: 'bagatelle', lugar: 'Bagatelle', x: -3790, z: -1130, h: 55, c: 'nome14' },
    { id: 'longchamp', lugar: 'Longchamp', x: -4430, z: 60, h: 60, c: 'juros' },
    { id: 'sena', lugar: 'Ponte de Saint-Cloud', x: -5190, z: 1890, h: 60, c: 'dias' },
    { id: 'aero', lugar: 'Aéro-Club', x: -5330, z: 150, h: 60, c: 'premio' }
];

export const HANGAR = {
    numero6: { nome: 'Dirigível Nº 6', ano: '1901', ficha: '33 m · 630 m³ de hidrogênio · 12 cv', raio: 27, alvo: [0, 3.4, 0], pontos: [
        { p: [0, 0.1, -6.1], t: 'Cesto', d: 'Vime, um metro de altura. O piloto vai em pé, com o volante do leme na frente e as alavancas da mistura e da faísca ao lado.' },
        { p: [0, 0.8, 0.4], t: 'Motor', d: 'Quatro cilindros e 12 cavalos, refrigerado a água. No teste de tração puxou 66 quilos.' },
        { p: [0, 0.2, 9], t: 'Hélice', d: 'Fica atrás e empurra. Tem quatro metros e pás de seda esticada sobre armação de aço.' },
        { p: [0, 1.9, 8.6], t: 'Leme', d: 'Um painel de seda entre a quilha e o invólucro. O volante do cesto o move por cabos.' },
        { p: [0, 8.6, -2], t: 'Invólucro', d: 'Seda japonesa envernizada com óleo de linhaça. Um balão menor, cheio de ar por um ventilador, mantém a forma quando o gás encolhe.' },
        { p: [-0.5, -0.2, -3.5], t: 'Lastro e cabo-guia', d: 'Pesos que correm para a frente e para trás inclinam a proa. O cabo-guia, solto, encosta no chão e segura a altura.' }
    ] },
    quatorze: { nome: '14-Bis', ano: '1906', ficha: '11,5 m de envergadura · 290 kg com piloto · 50 cv', raio: 17, alvo: [0, 1.9, 0], pontos: [
        { p: [0, 2.6, -6.6], t: 'Leme dianteiro', d: 'A célula da frente gira para os lados e para cima e para baixo. É leme e profundor ao mesmo tempo.' },
        { p: [4.86, 3.2, 0.2], t: 'Ailerons', d: 'Octogonais, entraram em novembro de 1906. Eram puxados por cabos presos ao casaco do piloto.' },
        { p: [0, 2.2, 1.95], t: 'Motor Antoinette', d: 'V8 de 50 cavalos, desenhado por Léon Levavasseur para lanchas de corrida.' },
        { p: [0, 2.1, -0.3], t: 'Cesto', d: 'Vime, herdado dos balões. O piloto voava em pé.' },
        { p: [-3, 3.9, 1.4], t: 'Asas', d: 'Células de Hargrave, como as de uma pipa de caixa, com as pontas levantadas para dar equilíbrio.' }
    ] },
    demoiselle: { nome: 'Demoiselle Nº 20', ano: '1909', ficha: '5,5 m de envergadura · 110 kg vazia · até 90 km/h', raio: 10, alvo: [0, 1.4, 0.8], pontos: [
        { p: [0, 1.85, -1.15], t: 'Motor', d: 'Dois cilindros opostos sobre a asa, com cerca de 30 cavalos na versão da Darracq.' },
        { p: [1.6, 1.95, 0], t: 'Radiador na asa', d: 'A água do motor esfriava em tubos finos colados por baixo do pano.' },
        { p: [0, 1.5, 3.6], t: 'Cauda em cruz', d: 'Leme e profundor numa peça só, presa por uma junta universal na ponta de três varas de bambu.' },
        { p: [0, 0.65, 0.1], t: 'Assento', d: 'Uma tira de lona entre os bambus. O piloto ia sentado abaixo da asa, a um palmo do chão.' }
    ] }
};
