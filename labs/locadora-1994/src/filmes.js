/**
 * Acervo da locadora. Todos os filmes são inventados.
 *
 * `g` é a estante, `min` a duração, `idade` a classificação, `som` D (dublado) ou L (legendado).
 * `tags` é o que o atendimento compara com o pedido (pedidos.js). Nada aqui fica escondido de quem
 * joga: gênero, duração, idade e áudio estão no verso da caixa, e o resto se lê na sinopse.
 */
export const GENEROS = { acao: 'Ação', terror: 'Terror', comedia: 'Comédia', romance: 'Romance', ficcao: 'Ficção', infantil: 'Infantil' };

const f = (id, titulo, g, ano, min, idade, som, tags, frase, sinopse) => ({ id, titulo, g, ano, min, idade, som, tags: tags.split(' '), frase, sinopse });

export const FILMES = [
    f('rodovia', 'Rodovia 7 Não Tem Volta', 'acao', 1991, 94, 14, 'D', 'carro perseguicao', 'Ele tem dezoito rodas e nenhum freio.', 'Um caminhoneiro descobre que a carga vale uma fortuna e que os donos vêm logo atrás. São noventa minutos de perseguição na estrada, quase sem tiro.'),
    f('cerrado', 'Comando Cerrado', 'acao', 1988, 101, 16, 'D', 'tiro guerra', 'Seis entraram. O mato decidiu quem sai.', 'Uma patrulha perdida enfrenta mercenários no meio do nada. Tiroteio do começo ao fim, com muito sangue e pouca conversa.'),
    f('dirceu', 'O Último Turno do Cabo Dirceu', 'acao', 1990, 98, 16, 'L', 'policia tiro suspense', 'Faltavam oito horas para a aposentadoria.', 'Na última noite de serviço, um policial precisa atravessar a cidade com a única testemunha viva. E metade do batalhão quer que ela suma.'),
    f('cimento', 'Punho de Cimento', 'acao', 1987, 89, 14, 'D', 'luta superacao', 'De dia ele ergue paredes. De noite, derruba homens.', 'Um pedreiro entra no torneio de luta do bairro para pagar a cirurgia do irmão. Treino, suor e uma final de levantar do sofá.'),
    f('refem', 'Refém no 22º Andar', 'acao', 1992, 107, 16, 'L', 'tiro suspense', 'O prédio fechou. O expediente, não.', 'Um executivo e a moça do café ficam presos com um bando armado no alto de um prédio. Eles só têm um rádio, um elevador e a madrugada.'),
    f('polvora', 'Três Quilos de Pólvora', 'acao', 1985, 92, 16, 'D', 'tiro faroeste classico', 'Naquela cidade, até o padre andava armado.', 'Um forasteiro chega para enterrar o pai e encontra o assassino como prefeito. Faroeste seco, com duelo na praça ao meio-dia.'),
    f('duasrodas', 'Duas Rodas e um Segredo', 'acao', 1989, 96, 14, 'D', 'perseguicao casal', 'Ela pilota. Ele mente.', 'Uma mecânica dá carona de moto a um desconhecido e acorda procurada em três países. Perseguição de moto e um romance que nenhum dos dois queria.'),
    f('voo611', 'Voo 611: Sem Piloto', 'acao', 1993, 103, 12, 'D', 'suspense aviao', 'A dez mil metros, alguém precisa aprender a pousar.', 'O comandante desmaia e sobra para um vendedor de enciclopédias. Tensão a bordo, sem tiro e sem sangue.'),

    f('enfermeira', 'A Enfermeira do Turno da Noite', 'terror', 1990, 91, 18, 'L', 'susto sangue hospital', 'Ela morreu em 1952. Ninguém avisou.', 'Todo paciente do quarto 9 pede para não ficar sozinho depois das três. Hospital abandonado, seringa enferrujada e sangue pelo corredor.'),
    f('porao', 'Não Abra o Porão da Vovó', 'terror', 1988, 86, 16, 'D', 'susto engracado', 'Ela só queria companhia para o jantar.', 'Quatro netos, uma herança e uma porta trancada por fora. É para dar susto e risada no mesmo minuto.'),
    f('acude', 'Quem Mora no Açude', 'terror', 1986, 95, 14, 'D', 'susto sobrenatural', 'A água baixou. A cidade velha apareceu.', 'A seca revela a vila que foi inundada, e os sinos voltam a tocar debaixo da lama. Assusta sem mostrar uma gota de sangue.'),
    f('cirurgiao', 'O Cirurgião Sem Rosto', 'terror', 1987, 88, 18, 'L', 'susto sangue hospital', 'A anestesia acabou há uma hora.', 'Um médico cassado opera de madrugada em um galpão. Não é para estômago fraco: a serra aparece mais que os atores.'),
    f('boneca', 'A Boneca Piscou Primeiro', 'terror', 1992, 93, 16, 'D', 'susto sobrenatural', 'Não brinque depois da meia-noite.', 'Um casal compra uma boneca antiga para a filha. Toda manhã ela está em um lugar diferente, cada vez mais perto do berço.'),
    f('missa', 'Missa das Três da Manhã', 'terror', 1979, 104, 14, 'L', 'susto sobrenatural classico', 'O padre reza. Os bancos respondem.', 'Um padre novo é mandado para uma igreja que não aparece em mapa nenhum. Clássico de clima lento, sem sangue, que deixa a luz do corredor acesa.'),
    f('motosserra', 'Motosserra no Acampamento 4', 'terror', 1984, 82, 18, 'D', 'susto sangue', 'Eles esqueceram o repelente. E o Clóvis.', 'Oito monitores, um lago e um caseiro magoado. Sangue de balde, do jeito que a turma gosta.'),
    f('inquilino', 'O Inquilino do 13-B', 'terror', 1991, 99, 14, 'L', 'suspense susto', 'O apartamento está vago há vinte anos.', 'Uma tradutora ouve passos no andar de cima, que não existe. Suspense de roer unha, sem monstro e sem sangue.'),

    f('sogro', 'Meu Sogro É um Espião', 'comedia', 1989, 97, 12, 'D', 'engracado casal perseguicao', 'Pedir a mão dela era a missão mais fácil.', 'No jantar de noivado, o rapaz descobre o que o pai da noiva faz nas viagens de negócio. Correria, disfarce ruim e um peru explosivo.'),
    f('sindica', 'Casei com a Síndica', 'comedia', 1991, 90, 10, 'D', 'engracado casal', 'Artigo 12: é proibido se apaixonar.', 'O morador mais bagunceiro do prédio se apaixona por quem assina as multas. Comédia romântica com briga de garagem.'),
    f('defunto', 'O Defunto Pediu Carona', 'comedia', 1986, 88, 12, 'D', 'engracado estrada', 'Ele não paga pedágio.', 'Dois irmãos precisam levar o tio morto por mil quilômetros, no banco da frente, sem ninguém notar. Humor negro na estrada, sem nada nojento.'),
    f('sitio', 'Férias no Sítio Errado', 'comedia', 1992, 93, 0, 'D', 'engracado familia bicho', 'A placa dizia Sossego. A placa mentiu.', 'A família Prates aluga um sítio por telefone e divide a casa com um bode, três gansos e outra família. Para rir com todo mundo na sala.'),
    f('garcons', 'Escola de Garçons', 'comedia', 1985, 91, 14, 'D', 'engracado', 'O cliente tem sempre razão. Coitado do cliente.', 'O pior restaurante da cidade contrata os piores alunos do curso. Bandejas voam até a noite da inspeção.'),
    f('marido', 'Vende-se um Marido', 'comedia', 1993, 95, 12, 'L', 'engracado casal', 'Único dono, pouco rodado, não aceita troca.', 'Cansada, ela põe o marido nos classificados. O problema é que aparecem compradoras. Comédia de casal com final feliz.'),
    f('bode', 'O Padre, o Bode e a Loteria', 'comedia', 1983, 99, 0, 'D', 'engracado familia bicho classico', 'Treze pontos. E o bode comeu o volante.', 'A vila inteira aposta junta e ganha, mas o bilhete está na barriga do bode do padre. Um clássico que a família toda sabe de cor.'),
    f('troca', 'Troca de Chefe', 'comedia', 1990, 94, 10, 'L', 'engracado', 'Segunda-feira, ele acordou de gravata.', 'O patrão e o office-boy trocam de corpo na véspera do balanço. Um aprende a pegar ônibus, o outro aprende a mandar.'),

    f('helena', 'Cartas Que Não Mandei a Helena', 'romance', 1987, 112, 12, 'L', 'casal chorar', 'Ele escreveu por trinta anos. Ela mudou em um.', 'Um carteiro guarda na gaveta as cartas que nunca teve coragem de entregar. Prepare o lenço.'),
    f('choveu', 'O Verão em Que Choveu', 'romance', 1991, 98, 12, 'D', 'casal jovem', 'Trinta dias de férias. Vinte e nove de chuva.', 'Dois adolescentes presos na mesma pousada descobrem que tédio também é jeito de se conhecer. Primeiro amor, leve e sem tragédia.'),
    f('danca', 'Dança Comigo na Quarta-Feira', 'romance', 1988, 100, 10, 'D', 'casal musica', 'Dois pés esquerdos. Uma chance.', 'Ele só entrou na aula de dança para fugir da chuva. Tem bolero, tem concurso e termina com todo mundo de pé.'),
    f('estacao', 'Estação das Nove e Quinze', 'romance', 1962, 96, 0, 'L', 'casal classico chorar', 'Eles só tinham o tempo de um café.', 'Toda quinta, dois desconhecidos casados perdem o mesmo trem de propósito. Clássico em preto e branco, daqueles de suspirar e de chorar.'),
    f('farol', 'A Mulher do Farol Velho', 'romance', 1990, 118, 14, 'L', 'casal suspense', 'Ela acende a luz para um navio que não vem.', 'Um engenheiro chega para desligar o farol e se apaixona por quem se recusa a sair de lá. Romance com mistério e muito vento.'),
    f('tango', 'Tango para Dois Viúvos', 'romance', 1992, 102, 0, 'D', 'casal musica velhos', 'Nunca é tarde para pisar no pé de alguém.', 'Dois viúvos do mesmo prédio brigam pelo salão de festas até descobrirem o mesmo disco. Delicado, com gente de cabelo branco no papel principal.'),
    f('violino', 'O Violino de Ana Clara', 'romance', 1989, 109, 0, 'D', 'verdade chorar crianca musica', 'Baseado em uma história real.', 'Uma menina do interior aprende sozinha a tocar e viaja três dias para fazer uma prova. Aconteceu de verdade, e é de chorar no fim.'),
    f('santarem', 'Longe de Santarém', 'romance', 1993, 121, 14, 'L', 'verdade chorar', 'Quem parte leva o rio junto.', 'Mãe e filho são separados na mudança e levam vinte anos para se achar. Drama longo, baseado em fatos reais.'),

    f('orion', 'Estação Órion Não Responde', 'ficcao', 1986, 105, 14, 'L', 'espaco suspense', 'A última mensagem dizia: não venham.', 'Uma equipe de resgate chega à estação e encontra as luzes acesas, a mesa posta e ninguém. Suspense no espaço, mais silêncio do que laser.'),
    f('cromo', 'O Homem de Cromo', 'ficcao', 1989, 97, 16, 'D', 'robo tiro futuro', 'Metade homem. Metade garantia vencida.', 'Um segurança morto em serviço volta como máquina e começa a lembrar quem puxou o gatilho. Robô, tiro e cidade em ruína.'),
    f('semsol', '2019: O Ano Sem Sol', 'ficcao', 1982, 116, 14, 'L', 'futuro classico', 'No futuro, a noite é obrigatória.', 'Em um 2019 de chuva e néon, um detetive procura quem roubou o amanhecer. Clássico lento e bonito, para ver prestando atenção.'),
    f('itape', 'Invasores de Itapecerica', 'ficcao', 1984, 84, 10, 'D', 'extraterrestre engracado', 'Eles vieram em paz. Pegaram trânsito.', 'O disco voador cai no pátio da oficina e os marcianos querem nota fiscal. Os efeitos são péssimos, e a graça é essa.'),
    f('memoria', 'A Memória Alugada', 'ficcao', 1992, 110, 16, 'L', 'futuro suspense', 'Devolva rebobinada.', 'Uma empresa aluga lembranças dos outros por fim de semana. Um cliente acorda sabendo onde está um corpo. É daqueles que dão nó na cabeça.'),
    f('ferrugem', 'Planeta Ferrugem', 'ficcao', 1990, 99, 12, 'D', 'espaco aventura', 'A sucata do universo ainda tem dono.', 'Dois catadores espaciais acham uma nave que ainda liga e meia galáxia quer comprar. Aventura com nave, perseguição e robô ranzinza.'),
    f('relogio', 'O Relógio Que Andava para Trás', 'ficcao', 1987, 96, 0, 'D', 'viagemtempo familia', 'Ele só queria dez minutos a mais.', 'Um menino conserta o relógio do avô e vai parar em 1950, na sala de aula do próprio avô. Viagem no tempo para ver com os filhos.'),
    f('virus', 'Laboratório 6', 'ficcao', 1993, 101, 16, 'L', 'suspense hospital', 'Lave as mãos. Depois corra.', 'Uma geladeira amanhece aberta no laboratório e o prédio é lacrado com vinte pessoas dentro. Uma delas já está doente.'),

    f('goleiro', 'O Goleiro de Nove Anos', 'infantil', 1990, 88, 0, 'D', 'crianca futebol superacao', 'Pequeno demais para o gol. Grande demais para desistir.', 'O time da rua perde o goleiro na véspera da final e sobra para o menor da turma. Futebol, amizade e frango no último minuto.'),
    f('ilha', 'A Ilha dos Relógios Parados', 'infantil', 1986, 92, 0, 'D', 'crianca aventura', 'Lá, é sempre quatro e meia da tarde.', 'Três irmãos naufragam em uma ilha onde ninguém cresce. Aventura com barco, caverna e mapa rasgado.'),
    f('circo', 'Pipoca e o Circo Fantasma', 'infantil', 1991, 80, 0, 'D', 'crianca musica fantasma', 'O espetáculo começa quando a luz apaga.', 'Uma menina descobre que o circo da praça só tem artistas do outro mundo, todos muito simpáticos. Musical, e o fantasma não dá medo.'),
    f('dragao', 'O Dragão do Quintal', 'infantil', 1993, 85, 0, 'D', 'crianca bicho', 'Ele cabe no quintal. Por enquanto.', 'Nino acha um ovo atrás da bananeira e precisa esconder da mãe um bicho que solta fogo quando espirra. Bom para os bem pequenos.'),
    f('quinze', 'Os Detetives da Rua Quinze', 'infantil', 1988, 90, 0, 'D', 'crianca misterio', 'O crime não tira recreio.', 'Sumiram todas as bicicletas do bairro, menos uma. Dois amigos de dez anos abrem a própria agência de investigação.'),
    f('natal', 'Natal na Oficina', 'infantil', 1992, 87, 0, 'D', 'natal familia crianca', 'O trenó quebrou. Só tinha mecânico de fusca.', 'Na noite de 24, um velhinho de barba pede ajuda na única oficina aberta da cidade. História de Natal para juntar a família toda.'),
    f('bicicleta', 'A Bicicleta Voadora de Zeca', 'infantil', 1985, 83, 0, 'D', 'crianca aventura', 'Era só para ir buscar pão.', 'Com um guarda-chuva e um motor de ventilador, Zeca decola do morro e vai parar em outra cidade. Curtinho e cheio de vento.'),
    f('mapa', 'O Mapa do Avô', 'infantil', 1989, 94, 0, 'D', 'crianca aventura familia velhos', 'O tesouro estava no caminho.', 'Avô e neta seguem um mapa desenhado em papel de pão. Para ver neto e avó juntos, com risada e um aperto no peito.')
];

/** O único exemplar do lançamento. Fica no balcão, não na estante. */
export const LANCAMENTO = f('viaduto', 'Meia-Noite no Viaduto', 'acao', 1994, 118, 16, 'L', 'policia tiro suspense lancamento', 'Doze badaladas. Uma bomba. Nenhum retorno.', 'Uma bomba, um viaduto fechado e um negociador que não dorme há dois dias. O filme de que a cidade inteira está falando.');

export const filme = (id) => (id === LANCAMENTO.id ? LANCAMENTO : FILMES.find((x) => x.id === id));
