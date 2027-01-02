/**
 * Gladiador · a vida de César em quatorze decisões.
 *
 * REGRA     quatro forças de 0 a 100: povo, senado, legioes e ouro. Cada opção soma ou tira pontos (`e`):
 *             ganho = e · (1 − v/125)        quem já tem muito ganha menos
 *             perda = e · (0,35 + 0,65·v/100)   quem já tem pouco perde menos
 *           `custa` é o mínimo de ouro para escolher a opção.
 * HISTÓRIA  `h: true` marca o que César fez segundo as fontes antigas. A fidelidade é a fração dessas
 *           escolhas. `real` conta o que aconteceu, qualquer que seja a resposta.
 * CENA      `cena` é o cenário de cenas.js. `atores`: [figura, x, z, rumo, gesto], com a câmera em +z.
 *
 * Fontes: Suetônio (Vida do divino Júlio), Plutarco (Vida de César), Dião Cássio 37 a 44, César (Guerra das
 * Gálias e Guerra Civil), Plínio, o Velho (História Natural). Diálogos e cenas são reconstituição.
 */
const S = Math.PI;

export const FORCAS = { povo: 'Povo', senado: 'Senado', legioes: 'Legiões', ouro: 'Ouro' };
export const INICIO = { povo: 35, senado: 45, legioes: 20, ouro: 35 };

export function aplica(forcas, efeito) {
    const f = { ...forcas };
    for (const k of Object.keys(FORCAS)) {
        const e = efeito[k] || 0;
        f[k] = Math.round(Math.max(0, Math.min(100, f[k] + e * (e > 0 ? 1 - f[k] / 125 : 0.35 + 0.65 * f[k] / 100))));
    }
    return f;
}

export const CAPITULOS = [
    {
        id: 'sula', ano: '82 a.C.', idade: 18, titulo: 'A ordem de Sula', cena: 'forum', hora: 9.2,
        atores: [['jovem', -0.55, 0.3, 1.25], ['senador1', 0.95, 0.1, -1.45, 'manda'], ['legionario1', 2.1, -1.1, -0.9], ['legionario2', 2.7, 0.1, -1.2]],
        texto: 'Sula venceu a guerra civil e caça os aliados dos derrotados. Você tem 18 anos, é sobrinho da viúva de Mário e casou com Cornélia, filha de Cina. O ditador manda que se divorcie.',
        opcoes: [
            { t: 'Recusar e fugir de Roma', h: true, e: { povo: 10, senado: -8, ouro: -14 }, r: 'Você dorme cada noite numa casa diferente, doente de febre, e compra a liberdade de quem o encontra.' },
            { t: 'Obedecer e se divorciar', e: { senado: 14, povo: -10 }, r: 'Sula fica satisfeito. Os antigos partidários de Mário param de cumprimentar você na rua.' },
            { t: 'Pedir perdão em público', e: { senado: 6, povo: -4, ouro: 4 }, r: 'O ditador sorri, mas anota o seu nome. O pedido é lembrado por anos.' }
        ],
        real: 'César recusou, perdeu a herança e o dote da esposa e teve de se esconder. As vestais e parentes influentes conseguiram o perdão. Suetônio conta que Sula cedeu avisando que naquele rapaz havia muitos Mários.'
    },
    {
        id: 'piratas', ano: '75 a.C.', idade: 25, titulo: 'Refém dos piratas', cena: 'navio', hora: 16.6,
        atores: [['moco', -0.35, 0.5, 0.7], ['pirata1', 1.05, 0.2, -1.2, 'manda'], ['pirata2', -1.75, -0.7, 1.0]],
        texto: 'Piratas da Cilícia tomam seu navio perto da ilha de Farmacusa. Pedem 20 talentos pelo resgate. Eles não fazem ideia de quem capturaram.',
        opcoes: [
            { t: 'Rir e mandar pedir 50', h: true, e: { povo: 12, ouro: -8 }, r: 'Os piratas gargalham. Por 38 dias você os trata como criados e promete, em tom de brincadeira, que vai crucificá-los.' },
            { t: 'Pagar os 20 e calar', e: { ouro: -4, senado: 3 }, r: 'Você volta para casa inteiro e ninguém em Roma comenta o assunto.' },
            { t: 'Tentar tomar o navio à noite', e: { legioes: 8, povo: 3, ouro: -12 }, r: 'A tripulação reage. Dois remadores se ferem e o resgate sobe.' }
        ],
        real: 'Pago o resgate de 50 talentos, César armou navios em Mileto, voltou, prendeu os piratas e cumpriu a promessa. Suetônio acrescenta que ele mandou degolá-los antes, para abreviar o sofrimento.'
    },
    {
        id: 'mario', ano: '69 a.C.', idade: 31, titulo: 'O funeral de Júlia', cena: 'forum', hora: 10.4,
        atores: [['moco', 0, 0.6, 0, 'discursa'], ['senador2', -2.2, -0.9, 0.9], ['senador4', 2.3, -0.8, -0.9], ['senador3', 3.2, 0.4, -1.3]],
        texto: 'Morre sua tia Júlia, viúva de Mário. As imagens de Mário estão proibidas desde Sula. O Fórum está cheio para ouvir o seu discurso.',
        opcoes: [
            { t: 'Levar as imagens de Mário', h: true, e: { povo: 16, senado: -12, legioes: 4 }, r: 'Há um segundo de silêncio. Depois a praça aplaude como se Mário tivesse voltado dos mortos.' },
            { t: 'Falar só da família Júlia', e: { senado: 6, povo: 3 }, r: 'O discurso é elegante. Os senadores acenam com a cabeça.' },
            { t: 'Fazer uma cerimônia fechada', e: { senado: 4, povo: -6, ouro: 4 }, r: 'Ninguém se ofende e ninguém se lembra.' }
        ],
        real: 'César exibiu as imagens e, no discurso, lembrou que a família descendia da deusa Vênus e do rei Anco Márcio. Foi a primeira grande demonstração de que o partido de Mário tinha herdeiro.'
    },
    {
        id: 'jogos', ano: '65 a.C.', idade: 35, titulo: 'Os jogos do edil', cena: 'arena', hora: 14.4,
        atores: [['toga', -0.2, 0.9, 0.5], ['senador5', -1.25, -0.5, 0.7], ['prata1', 1.5, -1.5, -0.3], ['prata2', 2.7, -2.0, -0.6]],
        texto: 'Como edil, você paga os espetáculos da cidade. A memória de seu pai é o pretexto para combates de gladiadores. Seus inimigos temem tantos homens armados em Roma.',
        opcoes: [
            { t: 'Apresentar 320 pares em armadura de prata', h: true, custa: 8, e: { povo: 20, senado: -10, ouro: -20 }, r: 'A prata brilha de longe e o povo grita o seu nome. As dívidas também viram assunto na cidade.' },
            { t: 'Poucos pares e contas em dia', e: { senado: 8, povo: 2, ouro: 4 }, r: 'O Senado elogia a prudência. O povo já esqueceu os jogos no mês seguinte.' },
            { t: 'Trocar os combates por teatro', e: { senado: 4, povo: -8 }, r: 'Metade da arquibancada vai embora antes do segundo ato.' }
        ],
        real: 'O Senado, assustado, limitou o número de gladiadores que alguém podia manter em Roma. Ainda assim Plutarco fala em 320 pares, e Plínio cita o equipamento de prata.'
    },
    {
        id: 'pontifice', ano: '63 a.C.', idade: 37, titulo: 'Pontífice ou exílio', cena: 'forum', hora: 7.0,
        atores: [['toga', -0.4, 0.5, 0.4], ['senador3', 1.2, -0.2, -1.2], ['senador1', 2.4, -0.9, -0.9]],
        texto: 'O cargo de pontífice máximo está vago. Dois senadores muito mais velhos e ricos disputam. Um deles oferece dinheiro para você desistir. Suas dívidas já passam do que você consegue pagar.',
        opcoes: [
            { t: 'Pedir mais emprestado e disputar', h: true, e: { povo: 12, senado: -6, ouro: -14 }, r: 'De manhã você beija sua mãe e avisa que volta pontífice, ou não volta.' },
            { t: 'Aceitar o dinheiro e sair', e: { ouro: 20, povo: -10, senado: 4 }, r: 'Os credores dormem tranquilos. Os eleitores, nem tanto.' },
            { t: 'Apoiar Cátulo em troca de favores', e: { senado: 14, povo: -4 }, r: 'Cátulo agradece em público e demora a cumprir em particular.' }
        ],
        real: 'César venceu com folga, inclusive nas tribos dos dois rivais. O cargo era vitalício e dava direito a morar na residência oficial, no Fórum. Foi ele que anos depois permitiu reformar o calendário.'
    },
    {
        id: 'triunvirato', ano: '60 a.C.', idade: 40, titulo: 'O acordo dos três', cena: 'curia', hora: 11.6,
        atores: [['toga', 0, 0.9, 0], ['pompeu', -1.55, -0.3, 0.75], ['crasso', 1.55, -0.3, -0.75]],
        texto: 'Pompeu tem a glória militar. Crasso tem a maior fortuna de Roma. Os dois se detestam, e o Senado bloqueia os pedidos de ambos. Você quer ser cônsul.',
        opcoes: [
            { t: 'Reconciliar os dois numa aliança secreta', h: true, e: { senado: -14, ouro: 20, legioes: 10, povo: 4 }, r: 'Três homens combinam que nada será feito em Roma contra a vontade de nenhum deles.' },
            { t: 'Ficar só com Crasso', e: { ouro: 16, senado: -4, legioes: -4 }, r: 'O dinheiro chega. Pompeu passa a olhar você como rival.' },
            { t: 'Governar com o Senado', e: { senado: 16, povo: -4, ouro: -4 }, r: 'Catão aperta a sua mão sem sorrir. Seus projetos param em comissão.' }
        ],
        real: 'A aliança ficou conhecida como primeiro triunvirato. César foi cônsul em 59 a.C. e deu a filha, Júlia, em casamento a Pompeu. Varrão chamou o acordo de monstro de três cabeças.'
    },
    {
        id: 'helvecios', ano: '58 a.C.', idade: 41, titulo: 'Um povo em marcha', cena: 'rubicao', hora: 8.0,
        atores: [['general', -0.3, 0.7, 0.5, 'aponta'], ['legionario1', 1.3, -0.3, -0.3], ['legionario2', 2.2, 0.1, -0.4], ['gaules', -1.9, -0.2, 1.1]],
        texto: 'Os helvécios queimaram as próprias aldeias e querem atravessar a província romana para morar no oeste da Gália. Você tem uma legião por perto e uma ponte em Genebra.',
        opcoes: [
            { t: 'Derrubar a ponte e erguer um muro', h: true, e: { legioes: 16, povo: 6, senado: -6 }, r: 'Você pede alguns dias para pensar e usa esse tempo para levantar 19 milhas de muro e fosso.' },
            { t: 'Deixar passar com reféns', e: { senado: 6, legioes: -6, ouro: 6 }, r: 'As carroças cruzam a província por três semanas. Os aliados gauleses reclamam dos saques.' },
            { t: 'Atacar na hora', e: { legioes: 4, povo: 6, ouro: -6 }, r: 'Uma legião contra um povo inteiro. Você segura a margem, por pouco.' }
        ],
        real: 'Barrados, os helvécios tentaram outro caminho e foram derrotados em Bibracte. Era o começo de oito anos de guerra. Os números são do próprio César, que escrevia também para impressionar Roma.'
    },
    {
        id: 'reno', ano: '55 a.C.', idade: 45, titulo: 'A ponte sobre o Reno', cena: 'reno', hora: 15.6,
        atores: [['general', 0.3, 0.7, -0.5, 'aponta'], ['legionario3', -1.2, -0.2, 0.5], ['legionario1', -2.2, 0.3, 0.7]],
        texto: 'Tribos germânicas atravessam o Reno quando querem. Os úbios oferecem barcos para o seu exército. O rio é largo, fundo e rápido.',
        opcoes: [
            { t: 'Construir uma ponte', h: true, e: { legioes: 14, povo: 10, ouro: -6 }, r: 'Dez dias depois do primeiro tronco cortado, as legiões atravessam marchando em fila.' },
            { t: 'Aceitar os barcos', e: { legioes: 2, ouro: 4 }, r: 'A travessia leva dias, e o inimigo conta cada homem que desembarca.' },
            { t: 'Não atravessar', e: { senado: 8, povo: -6 }, r: 'Catão aprova. Os germanos também.' }
        ],
        real: 'César achou os barcos pouco seguros e indignos dele e do povo romano. A ponte ficou pronta em dez dias. Ele passou dezoito do outro lado, voltou e mandou destruí-la.'
    },
    {
        id: 'alesia', ano: '52 a.C.', idade: 48, titulo: 'Alésia', cena: 'noite', hora: 19.6,
        atores: [['general', -0.5, 0.2, 1.1], ['legionario2', -2.0, -0.4, 0.9], ['legionario3', 3.0, -0.4, -1.0], ['gaules', 3.9, 0.7, -1.2]],
        texto: 'Vercingetórix uniu a Gália e está cercado na colina de Alésia. Batedores avisam que um exército enorme vem salvá-lo. Você ficará entre dois inimigos.',
        opcoes: [
            { t: 'Erguer um segundo muro, virado para fora', h: true, e: { legioes: 20, povo: 12, ouro: -8 }, r: 'Onze milhas de muro para dentro, quatorze para fora. Suas legiões são cercadoras e cercadas.' },
            { t: 'Levantar o cerco e recuar', e: { legioes: -16, senado: 6, povo: -6 }, r: 'A Gália inteira comemora. Seus centuriões não olham para você.' },
            { t: 'Assaltar a colina', e: { legioes: -8, povo: 4 }, r: 'Gergóvia já tinha ensinado o preço disso. A subida custa caro outra vez.' }
        ],
        real: 'O exército de socorro atacou por dias e fracassou. Vercingetórix se entregou, passou seis anos preso e foi executado depois do triunfo de César, em 46 a.C.'
    },
    {
        id: 'rubicao', ano: '49 a.C.', idade: 50, titulo: 'O Rubicão', cena: 'rubicao', hora: 6.1,
        atores: [['general', 0, -0.9, S - 0.5], ['legionario1', 1.7, 0.6, S - 0.2], ['legionario3', 2.6, 0.2, S - 0.3], ['legionario2', -2.0, 0.7, S + 0.1]],
        texto: 'O Senado manda você dispensar o exército e voltar a Roma como cidadão comum, sujeito a processo. Este riacho é o limite da sua província. Cruzá-lo com uma legião é guerra civil.',
        opcoes: [
            { t: 'Atravessar', h: true, e: { legioes: 18, povo: 8, senado: -30 }, r: 'A Décima Terceira entra na água gelada atrás de você. Ninguém fala.' },
            { t: 'Obedecer e dispensar as legiões', e: { senado: 24, legioes: -26, povo: -8 }, r: 'Você chega a Roma sozinho. Na primeira semana, três acusações são abertas.' },
            { t: 'Propor que Pompeu também desarme', e: { senado: 4, povo: 6, legioes: -4 }, r: 'A proposta é lida no Senado. Vaias, aplausos, e nenhuma decisão.' }
        ],
        real: 'Em janeiro de 49 a.C., César cruzou o rio. Suetônio registra “a sorte está lançada”; para Plutarco, ele disse em grego “que o dado seja lançado”, frase que já aparecia numa comédia de Menandro. A proposta de desarmar os dois lados também existiu. Semanas antes, o Senado a apoiou por 370 votos a 22, mas o cônsul encerrou a sessão e nada mudou.'
    },
    {
        id: 'farsalia', ano: '48 a.C.', idade: 52, titulo: 'Farsália', cena: 'noite', hora: 17.9,
        atores: [['general', -0.2, 0.3, 0.5, 'aponta'], ['legionario1', -1.9, -0.4, 0.8], ['legionario2', 2.9, -0.2, -0.8]],
        texto: 'Pompeu tem o dobro de homens e sete vezes mais cavaleiros, todos reunidos na ala esquerda para dar a volta em você. Seus soldados estão com fome.',
        opcoes: [
            { t: 'Esconder uma quarta linha atrás da direita', h: true, e: { legioes: 18, povo: 8, senado: -6 }, r: 'Seis coortes esperam abaixadas. Quando a cavalaria vira, elas se levantam e apontam os pilos para o rosto dos cavaleiros.' },
            { t: 'Recuar e procurar comida', e: { legioes: -8, ouro: 4 }, r: 'O exército come. Pompeu ganha mais um mês e mais aliados.' },
            { t: 'Atacar pelo centro', e: { legioes: -6, povo: 4 }, r: 'O centro aguenta. A sua direita quase some debaixo dos cavalos.' }
        ],
        real: 'A cavalaria de Pompeu fugiu e a linha desabou. Pompeu escapou para o Egito e foi morto ao desembarcar. Plutarco conta que César chorou ao receber o anel dele.'
    },
    {
        id: 'calendario', ano: '46 a.C.', idade: 54, titulo: 'O ano de 445 dias', cena: 'curia', hora: 10.6,
        atores: [['ditador', -0.4, 0.8, 0.4], ['sosigenes', 1.2, 0.1, -1.1, 'mostra'], ['senador2', -2.1, -0.9, 0.8]],
        texto: 'O calendário romano está quase três meses adiantado em relação às estações. A festa da colheita cai antes da colheita. Sosígenes, astrônomo que teria vindo de Alexandria, tem uma proposta.',
        opcoes: [
            { t: 'Adotar o ano solar de 365 dias e um quarto', h: true, e: { povo: 10, senado: -4, ouro: -4 }, r: 'Este ano recebe meses extras para acertar as contas. Alguém o chama de último ano da confusão.' },
            { t: 'Só acrescentar um mês, como sempre', e: { senado: 8, povo: -4 }, r: 'Os pontífices continuam decidindo a duração do ano, e quem ganha com isso.' },
            { t: 'Deixar para depois', e: { senado: 2, povo: -6 }, r: 'A festa da vindima cai no verão.' }
        ],
        real: 'O ano de 46 a.C. teve 445 dias. O calendário juliano começou em 1º de janeiro de 45 a.C. e serviu à Europa por dezesseis séculos. O mês de julho tem o nome de César, que nasceu nele.'
    },
    {
        id: 'coroa', ano: '15 de fevereiro de 44 a.C.', idade: 55, titulo: 'A coroa', cena: 'forum', hora: 11.0,
        atores: [['ditador', 0, 0.2, 0.15], ['antonio', 1.35, 0.5, -1.5, 'oferece'], ['senador4', -2.3, -0.8, 0.9], ['senador5', 3.0, -0.7, -0.9]],
        texto: 'Na festa das Lupercais, Marco Antônio sobe aos rostros e estende um diadema de rei. Roma expulsou os reis há mais de 450 anos. Você já é ditador perpétuo. A praça espera.',
        opcoes: [
            { t: 'Recusar, duas vezes', h: true, e: { povo: 10, senado: -4 }, r: 'Cada recusa arranca mais aplausos que a oferta. Você manda o diadema para o templo de Júpiter.' },
            { t: 'Aceitar', e: { povo: -24, senado: -20, legioes: 6 }, r: 'O silêncio desce pela praça até as últimas filas.' },
            { t: 'Repreender Antônio em público', e: { senado: 10, povo: 4, legioes: -6 }, r: 'Antônio ri como se fosse brincadeira. Alguns senadores quase acreditam em você.' }
        ],
        real: 'César recusou e mandou registrar nos anais que não quis a coroa. A suspeita ficou. Um mês depois, mais de sessenta homens estavam na conspiração, entre eles Bruto e Cássio.'
    },
    {
        id: 'idos', ano: '15 de março de 44 a.C.', idade: 55, titulo: 'Os Idos de Março', cena: 'curia', hora: 11.3, fim: true,
        atores: [['ditador', 0, 1.1, S - 0.2], ['senador1', -1.7, -1.1, 0.5], ['senador2', -0.6, -1.9, 0.15], ['senador3', 0.7, -2.0, -0.2], ['senador4', 1.8, -1.0, -0.6], ['senador5', -2.6, 0.2, 1.1], ['pompeuEstatua', 0, -9.9, 0]],
        texto: 'Calpúrnia sonhou com a sua morte e pediu que ficasse em casa. Décimo Bruto veio buscá-lo. Na entrada, um homem pôs um bilhete na sua mão. Os senadores se levantam.',
        opcoes: [
            { t: 'Guardar o bilhete e entrar', h: true, e: {}, r: 'Você se senta. Um senador se ajoelha com um pedido e segura a sua toga. É o sinal.' },
            { t: 'Parar e ler o bilhete', e: { legioes: 6, senado: -10 }, r: 'Há nomes. Muitos nomes. Você ergue os olhos e ninguém na sala respira. Daqui em diante, esta história é sua.', muda: true },
            { t: 'Voltar para casa', e: { senado: -6 }, r: 'Calpúrnia chora de alívio. Os conspiradores guardam os punhais para outro dia. Daqui em diante, esta história é sua.', muda: true }
        ],
        real: 'César levou 23 golpes e caiu ao pé da estátua de Pompeu. O bilhete, que Plutarco atribui ao professor Artemidoro, estava fechado na mão dele. A reunião era no salão do teatro de Pompeu, porque a sede do Senado estava em obras.'
    }
];

/** Fecho, escolhido pela primeira condição verdadeira. `f` forças finais, `x` fidelidade de 0 a 1, `m` mudou os Idos. */
export const LEGADOS = [
    { id: 'historia', nome: 'Pela letra da história', se: (f, x) => x === 1, texto: 'Você refez todas as escolhas que as fontes atribuem a César. Inclusive a última.' },
    { id: 'sobrevivente', nome: 'O César que leu o bilhete', se: (f, x, m) => m && f.legioes >= 55, texto: 'Com as legiões do seu lado, a conspiração acaba antes de começar. A República também não volta.' },
    { id: 'republicano', nome: 'O homem do Senado', se: f => f.senado >= 60, texto: 'Você chega ao fim com o respeito dos senadores. Talvez nunca tivesse havido um Império.' },
    { id: 'popular', nome: 'O favorito do povo', se: f => f.povo >= 75, texto: 'O povo faz a sua pira no Fórum com bancos, mesas e tudo o que encontra pela frente.' },
    { id: 'general', nome: 'O general', se: f => f.legioes >= 75, texto: 'Os veteranos lembram cada marcha. Muitos se orgulham de contar quantas fizeram ao seu lado.' },
    { id: 'ditador', nome: 'O ditador', se: () => true, texto: 'Você chegou ao topo de Roma com aliados demais e amigos de menos.' }
];

export const EPILOGO = 'No testamento, César deixou 300 sestércios a cada cidadão e seus jardins ao público. Adotou o sobrinho-neto Otávio, de 18 anos. Dezessete anos depois, com o nome de Augusto, ele seria o primeiro imperador de Roma.';
