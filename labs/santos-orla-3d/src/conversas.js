/**
 * O que o povo fala na rua. Só texto: quem fala, quando e para quem está em falas.js.
 *
 * Jeito daqui: endereço é pelo canal, pão francês é média, quem vem de São Paulo desce a serra, o
 * vento noroeste esquenta tudo antes de virar chuva e tamboréu nasceu nesta areia.
 * `{canal}` e `{praia}` viram o canal e a praia mais próximos de quem fala.
 */
export const FALAS = {
    pesca: [
        'Deixa a boia afundar um pouquinho antes de puxar.', 'Guarda um camarão pra mim, vai.', 'A maré tá levando a linha pro lado da balsa.',
        'Aqui na Ponta eu aprendi a pescar com meu pai.', 'Olha a ponta da vara. Sentiu a beliscada?', 'Quando o navio passa, a água mexe até aqui.',
        'A garrafa tá aí do lado. Quer um café?', 'Se vier pequenininho, a gente solta.', 'Falei que ia ficar só até virar a maré…'
    ],
    calcada: [
        'Me encontra no {canal}, lado da praia.', 'Mó lua, hein. Cadê a sombra dessa cidade?', 'Vou ali pegar duas médias e já volto.',
        'Desci a serra só pra almoçar. Três horas de Imigrantes.', 'Falei que era rapidinho. Faz quarenta minutos.', 'Aqui é tudo perto. Longe é depois do túnel.',
        'Domingo na orla parece fila de banco, só que de sunga.', 'Ela disse “tô chegando”. Tá no banho, certeza.', 'Ó o tamanho daquele navio, mano.',
        'Meu chinelo arrebentou. Acabou meu dia.', 'Não sou de Santos, mas já falo “média”.', 'Caminhada do médico, pastel do coração.',
        'Passei protetor só num lado. Vou virar bandeira.', 'Quem foi que inventou de vir de calça?', 'Essa calçada eu conheço de olho fechado. Opa, quase.',
        'Bora até o {canal} e volta?', 'Prometi cinco mil passos. Tô em duzentos.', 'Estacionou onde? No Embaré?! Vai a pé até lá, então.',
        'Aquela vaga tava boa demais pra ser verdade.', 'Hoje eu não entro na água nem a pau. Só molho o pé.', 'Cê tá vermelho, hein? Camarão tá caro, aproveita.',
        'Morar perto da praia e ir à praia são duas coisas.', 'Vai por mim: segunda de manhã isso aqui é um sossego.', 'Firmeza. Daqui a pouco eu colo aí.',
        'Meu avô pescava ali, no tempo do bonde.', 'Comi dois churros. Não conta pra nutri.', 'O moleque quer bola, balde, pipa e sorvete. Nessa ordem.',
        'Tá cheirando a milho ou eu que tô com fome?', 'Mais um prédio subindo. Daqui a pouco tapam até a lua.', 'Olha o cachorro passeando o dono.'
    ],
    velho: [
        'No meu tempo, daqui dava pra ver a serra inteira.', 'Eu andei de bonde aqui, menino. De verdade, pra ir trabalhar.', 'Meu joelho avisou: amanhã chove.',
        'Trinta e oito anos de porto. Agora eu só olho navio.', 'Essa juventude anda olhando pro chão. Perde o mar.', 'Dominó às quatro, sem atraso.',
        'O médico mandou andar. Não falou a velocidade.', 'Já vi ressaca levar banco da praça, viu?', 'Esse jardim aqui eu vi crescer.',
        'Carnaval bom era o banho da Dorotéia.', 'Devagar eu chego. Correndo eu canso.', 'Ganhei do Valdir no tamboréu. Ele diz que não.'
    ],
    corrida: [
        'Só mais um canal!', 'Do um ao seis, sem chorar!', 'Não para no quiosque… não para no quiosque…', 'Vento contra na ida e contra na volta. Explica.',
        'Meu relógio diz que eu morri no {canal}.', 'Cinco e meia por quilômetro. Tá pago!', 'Bora, bora, que o coco tá te esperando!', 'Quem marcou treino ao meio-dia?',
        'Respira… respira… que lindo o mar… respira…', 'Se eu cair, pausa meu aplicativo.', 'Falta pouco! Mentira, falta metade.', 'Passou uma senhora por mim. De novo.',
        'Esquenta nada, depois a gente cai no mar.', 'Tênis novo, bolha nova.'
    ],
    areia: [
        'A maré tá subindo, puxa a canga!', 'Cadê o chinelo? Tava aqui agora.', 'Essa areia tá no modo frigideira.', 'Enterra seu tio, mas deixa a cabeça pra fora.',
        'Água boa? Entrei até a canela e já tô satisfeito.', 'Ó a bandeirinha, hein. Não vai pro fundo.', 'Pastel com areia é tempero.', 'Quem ficou de trazer o guarda-sol?',
        'Fiquei dois minutos sem protetor. Dois!', 'Joga a bola pra lá que tem criança.', 'Vou só fechar o olho um pouquinho.', 'Essa onda aí tem nome: caldo.',
        'O moço do mate já me conhece pelo nome.', 'Tamboréu não é frescobol, respeita.', 'A gaivota levou meu queijo coalho.', 'Trouxe cadeira, cooler e sogra. Falta o quê?',
        'Não tira a camisa agora, que eu tô comendo.', 'Aqui o mar é calmo. Quem quer onda vai pro Quebra-Mar.', 'Dividiram um milho em quatro. Isso é amizade.', 'Ninguém mexe. A paz tá instalada.',
        'Foto boa! Agora uma sem o seu dedo.', 'Vamos embora às quatro. De que dia, não falei.'
    ],
    rua: [
        'Esse farol abre e fecha antes de eu piscar.', 'Sai de casa pra comprar pão, volta com planta.', 'É ali, passando o canal, antes da farmácia. Tem três farmácias.', 'Tô atrasado, mano, e a pé.',
        'Hoje tem jogo. Passa longe da Vila se tiver pressa.', 'Cê viu o condomínio? Subiu de novo.', 'Meu prédio é torto, mas a vista é reta.', 'Deixa que eu pego o pão. Duas médias?',
        'O busão passou cheio. O outro passou rindo.', 'Entrega chegou. Era pro vizinho.', 'Se perder, anda até o mar e começa de novo.', 'Tem feira amanhã, separa o carrinho.',
        'O elevador parou no quinto. Eu moro no décimo.', 'Meu, que horas você chama isso de cedo?', 'Bicicleta, patinete, moto… e eu aqui, a pé.', 'Achei vaga! Ah, é garagem.'
    ],
    noite: [
        'Agora sim. Nove da noite e um ventinho.', 'A orla de noite é outra cidade.', 'Bora dividir um lanche? Eu como o meu e metade do seu.', 'Tá vendo as luzinhas lá? Tudo navio esperando vaga.',
        'Amanhã eu acordo cedo. Falei isso ontem.', 'Shhh… escuta o mar.', 'Última volta e cama. Ou penúltima.', 'Quiosque aberto é meu farol.',
        'Até navio tem vaga. Eu rodo meia hora.', 'Esse povo não dorme, não?', 'Se alguém perguntar, a gente tava na pizzaria.', 'Lua cheia, maré grande. Guarda essa.'
    ],
    noroeste: [
        'Noroeste brabo. Hoje ninguém pensa direito.', 'Esse vento quente aí… amanhã vira, certeza.', 'Noroeste soprou, minha cabeça já dói.', 'Tá um bafo! Parece secador ligado na cara.',
        'Com noroeste eu não discuto nem com a parede.', 'Segura o guarda-sol, que ele quer ir pra Guarujá!'
    ],
    chuva: [
        'Trouxe guarda-sol. Serve?', 'Eu falei: cabelo feito, chuva na certa.', 'Chuva de praia passa logo. Ou não passa.', 'Corre pro quiosque que tem toldo!',
        'Já tava molhado mesmo. Bora!', 'Ó o canal enchendo…', 'A previsão dizia sol. A previsão mora em São Paulo.', 'Meu chinelo virou sabonete.', 'Santos sem chuva é maquete.', 'Salva o celular, eu me viro!'
    ],
    crianca: [
        'Mãe, a onda me empurrou!', 'Quero sorvete! Só um! Grande!', 'Eu não tô cansado, você que tá.', 'Fiz um castelo com garagem!', 'O siri olhou pra mim!', 'Falta muito? E agora?',
        'Pai, por que o prédio tá torto?', 'Ganhei! A gente tava apostando?', 'Posso levar o cachorro? Não é nosso, mas pode?', 'Tem areia no meu olho e no meu lanche.',
        'Me empurra no balanço até a lua!', 'De novo! Agora a última de verdade!', 'Eu vi um golfinho! Ou uma sacola.', 'Vou ser salva-vidas. Ou dinossauro.'
    ],
    celular: [
        'Alô? Tô no {canal}. Não, do lado da praia.', 'Manda a localização, que “perto do coqueiro” não ajuda.', 'Tô chegando! Só vou sair de casa.', 'Alô? Alô? Ih, foi.',
        'Não posso falar, tô em reunião. Esse barulho? Ventilador.', 'Ela visualizou. Ela tá digitando. Ela parou.', 'Escuta: compra gelo. Gelo! G, E… isso.', 'Seis mensagens de voz? Liga, pô!',
        'Tô na praia trabalhando. É sério.', 'Não, mãe, não entrei no fundo.', 'O rapaz do aplicativo tá dando volta na quadra faz dez minutos.', 'Peraí, que eu vou pra um lugar com sinal.'
    ],
    bike: ['Plim plim! Ciclovia, gente!', 'Ô, pedestre, a calçada é ali, ó.', 'Hoje eu vou do Zé Menino à Ponta sem pôr o pé no chão.', 'Patinete não tem freio nem juízo.'],

    // ---------- o jogador em cena ----------
    armado: [
        'Aquele ali tá armado. Não olha.', 'Vamos pro outro lado. Agora. Sem correr.', 'Moço, guarda isso, pelo amor de Deus.', 'Disfarça e anda, mano.', 'É de verdade aquilo?', 'Filha, me dá a mão. Vem.',
        'Eu não vi nada, não tô vendo nada.', 'Chama alguém, eu tô sem bateria.'
    ],
    procurado: [
        'Ih, é ele que a viatura tá procurando!', 'Tão atrás de você, hein, meu. Pinota!', 'Passou no grupo do bairro. É esse aí!', 'Duas viaturas por sua causa? Que moral.', 'Não entra no meu prédio, não!',
        'Foi pra lá, moço! Não, pra lá!', 'Vai pro canal não, que é sem saída!'
    ],
    ferido: ['Cê tá sangrando, mano! Senta aí.', 'Tem um posto ali na frente, vai lá.', 'Quem te deixou assim? Não, melhor nem saber.', 'Toma uma água de coco, pelo menos.', 'Nossa… caiu da moto?', 'Tá com a cara de quem perdeu, hein.'],
    corpo: ['Gente, tem alguém caído aqui!', 'Ele tá respirando? Liga pro 192!', 'Não mexe nele! Deixa o SAMU.', 'Eu só vim comprar pão, meu Deus…', 'Abre espaço, deixa o homem respirar!', 'Foi agora, eu vi tudo. Quer dizer, metade.'],
    batida: ['Xiii… essa vai sair cara.', 'Anota a placa!', 'Comprou a carta onde, campeão?', 'Olha o estrago! Acabou de sair da loja.', 'Bateu e a culpa é do poste, né?', 'O seguro cobre isso aí?', 'Nossa Senhora do Monte Serrat!', 'Aí, ó. Falta de farol não foi.'],
    buzina: ['Já ouvi, já ouvi!', 'Passa por cima, então!', 'Buzina não abre farol, mestre!', 'Tá com pressa? Saísse ontem!', 'Calma, meu, é domingo!', 'Aprendeu a buzinar agora?'],

    // ---------- na hora ----------
    fuga: [
        'Corre, mano, corre!', 'É tiro! Pro chão!', 'Larga a cadeira, mulher, vem!', 'Entra no quiosque, entra!', 'Não foi rojão, não! Corre!', 'Meu Deus do céu, cadê o Pedrinho?', 'Vaza, vaza, vaza!',
        'Abaixa! Atrás do carro!', 'Tão atirando no meio da praia!', 'Deixa o chinelo! Deixa!', 'Socorro! Alguém chama a polícia!', 'Não filma, corre!', 'Pra areia, pra areia!', 'Sai da frente, gente!'
    ],
    esbarrao: [
        'Ô, a calçada tem dez metros, meu!', 'Tá com pressa? Acorda mais cedo!', 'Meu coco, mano! Meu coco!', 'Pede desculpa que dói menos.', 'Olha pra frente, cabeção!', 'Opa! Nem me convidou pra dançar.', 'Tá no mundo da lua ou é de São Paulo?',
        'Calma, piloto!', 'Quase me joga no canal, pô!', 'Ai, meu pé! Justo o do chinelo.', 'Que isso, parça? Tem espaço, ó.', 'Tava no celular, né? Eu vi.', 'Me derrubou o sorvete… tu vai pagar.', 'Devagar, que o santo é de barro!'
    ],
    revida: ['Ah, é? Então segura!', 'Escolheu o cara errado, truta.', 'Hoje não é meu dia e agora nem o seu.', 'Vem, folgado! Vem!', 'Eu treino no {canal}, sabia?', 'Cê bateu em MIM?', 'Segura meu chinelo!', 'Tá maluco? Agora aguenta!', 'Minha mãe bate mais forte!', 'Vou te devolver com juros.'],
    junta: ['Ô! Larga ele, covarde!', 'Mexeu com ele, mexeu com a quadra toda!', 'Aqui não, mano. Aqui não!', 'Chega, chega! Sai de perto dele!', 'Que valentão, hein? Tenta comigo.', 'Rapaziada, chega aqui!', 'Bater em trabalhador? Tá de brincadeira.'],
    segura: ['Peguei! Liga pro 190!', 'Daqui cê não sai, não.', 'Segura a perna, segura a perna!', 'Para quieto, mano, que a viatura já vem!', 'Alguém traz uma corda! Ou uma canga!', 'Tá preso pelo povo, parceiro.'],
    filma: ['Grava, grava, que hoje viraliza!', 'Tô ao vivo, gente, olha isso!', 'Vira o celular de lado, pô!', 'Vou mandar no grupo do prédio.', 'Ninguém separa? Eu também não.', 'Carai, mano, olha a mão do cara!', 'Mostra o rosto dele, mostra!', 'Isso aqui é {praia}, pessoal, e o bicho tá pegando.'],
    assalto: ['Calma, calma… leva, tá aqui.', 'Só não leva a foto da minha mãe.', 'Tá bom, mano, tá bom! Abaixa isso.', 'Tem vinte reais e um bilhete de ônibus. É seu.', 'Leva o celular, a tela já tá trincada.', 'Moço, eu acabei de receber…', 'Não olhei seu rosto! Juro!', 'Pelo amor de Deus, tem criança aqui.'],
    policia: [
        'Parado! Polícia!', 'Mão na cabeça! Devagar!', 'Não corre, que é pior pra você!', 'Encosta ali, cidadão! Encosta!', 'Solta isso e deita no chão!', 'Perdeu, perdeu! Parou!', 'Mostra as mãos! As duas!',
        'Central, suspeito a pé, perto do {canal}!', 'Cerca pela praia! Cerca pela praia!', 'Último aviso!', 'Tá correndo pra onde? Ali é mar!', 'Vou contar até três. Dois!'
    ],
    algema: ['Parou! Me dá o braço!', 'Peguei! Quieto! Quieto!', 'Acabou a corrida, campeão.', 'Não resiste, que complica!', 'Mão pra trás! Agora!', 'Cansei, viu? Correu bem, mas acabou.'],
    agente: ['Agressão a policial? Cê tá louco?!', 'Apoio! Apoio! Ele reagiu!', 'Agora cê arrumou pra cabeça!', 'Central, manda mais gente!', 'Ah, quer no braço? Então vem!'],
    vidro: ['Meu vidro! Cê é doido?!', 'Tão atirando no carro! Acelera!', 'Abaixa todo mundo! Abaixa!', 'Não é meu o carro, moço! É alugado!', 'Vai, vai, vai! Fura o farol!', 'Meu Deus, estourou o vidro!'],

    // ---------- pregão ----------
    milho: ['Olha o milho! Quentinho, na manteiga!', 'Milho verde, freguesa! Na espiga ou no pratinho!', 'É o milho mais doce de {praia}!', 'Ô, milhoooo! Com sal ou sem sal?', 'Tá acabando! Mentira, mas compra!', 'Milho não engorda, quem engorda é você, patrão!'],
    sorvete: ['Picolé de uva, limão, coco! Tá derretendo o preço!', 'Olha o geladinho, criançada! Chama o pai!', 'Sorvete! Quem não pediu vai pedir!', 'Tem de milho, de groselha e de saudade!', 'Refresca, freguesia! Dois por um sorriso e dez reais!', 'Chorou, ganhou! Chorou, ganhou!'],
    mate: ['Ô, o mate! Gelado que dói o dente!', 'Mate com limão, patrão! Com limão!', 'Abacaxi, mate, água de coco! Hidrata, minha gente!', 'Quem bebe mate, não briga!', 'Olha o mate passando, só volta amanhã! Ou daqui a dez minutos.'],

    // ---------- conversa com o jogador ----------
    ola: ['E aí, suave?', 'Opa! Beleza?', 'Salve! Tá perdido ou passeando?', 'Fala, meu! Tudo certo?', 'E aí, chefia?', 'Opa, bom?', 'Dá licença, meu. Uma pergunta.', 'Fala aí! Cê é daqui?'],
    tchau: ['Falou! Vai pela sombra.', 'Tamo junto, hein.', 'Valeu, meu. Bom mar.', 'Vai lá! E passa protetor.', 'Qualquer coisa, eu tô sempre por aqui.', 'Firmeza. Até o próximo canal!', 'Se cuida, hein.', 'Pode crer. Manda um abraço.']
};

/** Conversa de dupla: as falas se alternam entre os dois. */
export const DUETOS = [
    ['Pega duas médias na volta.', 'Café com leite?', 'Pão! Cê é de São Paulo mesmo, hein.'],
    ['Aquele prédio é torto ou eu bebi?', 'É torto.', 'Ufa. E eu bebi?', 'Também.'],
    ['Cê entra na água?', 'Moro aqui há trinta anos.', 'E aí?', 'E aí que não.'],
    ['Quanto deu o almoço?', 'Não pergunta.', 'Tão ruim assim?', 'Eu vendi a bicicleta.'],
    ['Bora correr até o seis?', 'Bora.', 'Cê tá de chinelo.', 'Falei bora, não falei correndo.'],
    ['Ela respondeu?', 'Mandou um joinha.', 'Ih, mano. Enterra na areia.'],
    ['Aquele navio vai pra onde?', 'China, acho.', 'E a gente aqui, sem vaga pro carro.'],
    ['Sonhei que ganhei na loteria.', 'E aí?', 'Comprei um apê torto. Na planta ele era reto.'],
    ['Cê viu o jogo?', 'Vi até os vinte do segundo tempo.', 'E depois?', 'Depois eu vi o mar. Me fez melhor.'],
    ['Minha sogra vem no feriado.', 'Quantos dias?', 'Trouxe a televisão dela.'],
    ['Qual canal é esse?', 'Três.', 'A gente não tava no três faz meia hora?', 'Cê parou pra comer duas vezes.'],
    ['Tá calor, né?', 'É o noroeste.', 'Não, é julho!', 'Então é Santos.'],
    ['Passou protetor nas costas?', 'Passei onde alcancei.', 'Percebi. Tem uma mão desenhada.'],
    ['Por que chama Canal 3?', 'Porque tem o 2 e o 4.', 'Genial.', 'Saturnino de Brito, meu amigo.'],
    ['Vamos de balsa?', 'Fila de quanto?', 'Uma hora.', 'Vamos de olhar daqui mesmo.'],
    ['Cê sabe jogar tamboréu?', 'Sei apanhar. A bola vem que é um tiro.'],
    ['Meu filho quer ser surfista.', 'Que legal!', 'Ele tem medo de água-viva.', 'Skatista, então.'],
    ['Tá ouvindo?', 'O quê?', 'O navio apitando.', 'Achei que era meu estômago.'],
    ['Esse quiosque é bom?', 'O coco é gelado e a cadeira não quebra.', 'Cinco estrelas.'],
    ['Comecei a dieta hoje.', 'E esse churro?', 'Hoje ainda não acabou de começar.'],
    ['Onde cê parou o carro?', 'Numa transversal.', 'Qual?', 'A que tem carro parado.'],
    ['Cê devolveu minha cadeira de praia?', 'Qual cadeira?', 'Essa que cê tá carregando.'],
    ['Olha o casal ali, que bonitinho.', 'Tão brigando.', 'Mas de mão dada.'],
    ['Passa no mercado?', 'O que falta?', 'Nada. Só passar no ar-condicionado.'],
    ['Cê acredita que ele me bloqueou?', 'O que cê fez?', 'Mandei a conta do churrasco.'],
    ['Que horas abre o Aquário?', 'Não sei, mas o pinguim acorda antes da gente.'],
    ['Nunca vi tanta bicicleta.', 'Vem no domingo.', 'Hoje é que dia?', 'Aqui? Sempre domingo.'],
    ['Seu cachorro morde?', 'Não.', 'Ele tá mordendo.', 'Esse não é meu.'],
    ['Vai virar o tempo.', 'Como cê sabe?', 'Meu joelho. Mais certo que o jornal.'],
    ['A gente devia morar aqui.', 'A gente mora aqui.', 'Eu sei. Tô só agradecendo.']
];

/** Passageiro puxa assunto: `app` no carro de aplicativo, `taxi` no táxi. */
export const CORRIDA = {
    app: [
        ['Oi, é você o do aplicativo? Confere a placa aí pra mim.', 'Pode ir pela orla. Mais bonito e dá no mesmo.'],
        ['Boa! Tava há dez minutos no sol.', 'Se o ar gelar, são cinco estrelas.'],
        ['Oi, tudo bem? Desculpa a areia no banco.', 'Trouxe metade da praia no tênis.'],
        ['Cancelaram três vezes. Cê é um anjo.', 'Não corre, que eu quero chegar inteiro.'],
        ['Tô no viva-voz, tá? Pode dirigir à vontade.', 'Não, amor, é o moço do carro. Ele ouviu, sim.'],
        ['Cê trabalha só com isso?', 'Meu primo também. Ele faz bolo no pote, dá mais.'],
        ['Tem carregador? Tô com dois por cento.', 'Um por cento. Foi bom te conhecer.'],
        ['Bom dia! Ou boa tarde? Na praia eu me perco.', 'Se tiver bala, aceito.']
    ],
    taxi: [
        ['Toca pra lá, chefe. Sem pressa, que eu tô de férias.', 'Antigamente táxi aqui era tudo Fusca, lembra?'],
        ['Até que enfim um táxi! No ponto não tinha ninguém.', 'Pode ligar o taxímetro, que hoje eu recebi.'],
        ['Vai pela praia, filho. Quero ver o jardim.', 'Trabalhei de motorista vinte anos. Troca a marcha antes.'],
        ['Boa tarde! Esse verdinho na porta eu vejo de longe.', 'Aplicativo eu não uso. Eu converso é com gente.'],
        ['Moço, segue aquele… brincadeira. Sempre quis falar isso.', 'Pode ir normal.'],
        ['Tô descendo do cruzeiro. Onde come bem aqui?', 'Café, praia e pastel. Nessa ordem?']
    ],
    red: ['Era vermelho, viu?', 'Opa! Farol! Farol!', 'Meu Deus, cê nem freou!', 'Essa multa é sua, hein.', 'Aquele era verde só na sua cabeça.'],
    impact: ['Ô! Eu tô aqui dentro!', 'Minha coluna, moço!', 'Menos uma estrela. Duas.', 'Cê tirou carta ontem?', 'Nossa! Deixa eu pôr o cinto.'],
    paid: ['Valeu! Cinco estrelas.', 'Obrigado, hein! Bom trabalho.', 'Chegamos inteiros! Duvidei, confesso.', 'Fica com o troco. São dois reais, mas é de coração.', 'Salvou meu dia, meu!', 'Vai com Deus. E devagar.']
};

/** Quem mora aqui sabe do serviço: uma dica por missão ainda não feita. */
export const DICAS = {
    retreta: ['Tem uma moça atrás de uma partitura antiga, do tempo da banda no canal.', 'Abre o mapa em Missões e procura a Nair.'],
    fita: ['O pessoal da rádio perdeu uma fita de show. Tão pagando pra achar.', 'Fala com a Dani, tá no mapa.'],
    placa: ['Clonaram a placa de um táxi aí. Um inocente levou a culpa.', 'A Dani tá juntando as pistas. Vê em Missões.'],
    resgate: ['Ó, perto do Posto 3 sempre tem banhista em apuro.', 'Se você nada bem, tem serviço lá.'],
    expresso: ['Precisam de alguém bom de roda pra levar uma câmera até a balsa.', 'Mas sem bater, hein!'],
    foto: ['O Jô tá montando exposição de surfe e precisa de foto.', 'Paga direitinho, viu?'],
    taxi: ['Tá sem grana? Pega um carro e roda de Uber, passageiro não falta.', 'Só não fura o farol, que perde o bônus.'],
    pedal: ['Tem uma prova de bike na ciclovia, até o Canal 6.', 'Cada arco paga uma graninha.']
};
export const SABIDAS = [
    'Aqui ninguém fala o nome da rua. É “perto do Canal 3” e pronto.',
    'Pão francês aqui é média. Pede uma média na padaria, confia.',
    'O jardim da praia tá no livro dos recordes, sabia? Mais de cinco quilômetros.',
    'Os canais são de 1907 pra cá. Obra do Saturnino de Brito.',
    'Quem nasce aqui é santista, torcendo pro Santos ou não.',
    'Vento noroeste é aviso: esquenta hoje, chove amanhã.',
    'Tamboréu nasceu aqui nessa areia. Parece frescobol, mas é mais bravo.',
    'O chão aqui é argila mole. Por isso tem tanto prédio tombadinho.',
    'Se a polícia te agarrar, se mexe! Dá pra soltar e correr.'
];
export const SEM_ASSUNTO = ['Já te contei tudo que eu sei. Agora é com você.', 'Hoje eu tô sem novidade, meu. E isso é bom.', 'Assunto acabou, mas a praia não.', 'Volta amanhã, que eu invento mais.'];
