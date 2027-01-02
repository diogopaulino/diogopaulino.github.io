/**
 * Modo história: a ordem dos capítulos, o que cada missão explica antes de começar e o que a
 * fama na orla libera.
 *
 * Enredo (ficção): o avô do jogador deixou R$ 100, uma pistola e um quiosque perto do Canal 3.
 *   Brandão comprou a dívida do quiosque e cobra R$ 2.500.
 *
 * Atos: os capítulos de um ato podem ser jogados em qualquer ordem. O próximo ato abre quando
 *   todos os do anterior estão cumpridos. Os bicos ficam sempre abertos.
 * Fama = atos completos (0 a 4). Vida máxima 100 + 20 por nível e golpes 15% mais fortes por
 *   nível, até o terceiro (luta.js). Com o quiosque de volta, ele rende R$ 40 a cada 3 min.
 */
export const DEBT = 2500;
export const RENT = { every: 180, value: 40 };
/** Última balsa: tempo de jogo para as três paradas. */
export const FERRY = 200;
export const FERRY_TIME = Math.floor(FERRY / 60) + ' min ' + FERRY % 60 + ' s';

export const ACTS = [
    { name: 'Cem contos', ids: ['chegada', 'resgate', 'cobranca'] },
    { name: 'Nome na praça', ids: ['placa', 'expresso', 'mare', 'cola'] },
    { name: 'Contra a maré', ids: ['fita', 'perseguicao', 'baia', 'retreta'] },
    { name: 'Acerto de contas', ids: ['acerto'] }
];
export const JOBS = ['taxi', 'pedal', 'foto', 'bateria', 'marlimpo', 'remada', 'pesca'];
export const CHAPTERS = ACTS.flatMap((a) => a.ids);

export const RANKS = [
    { name: 'Recém-chegado', perk: '' },
    { name: 'Conhecido na orla', perk: 'Vida máxima 120 e golpes 15% mais fortes' },
    { name: 'Respeitado', perk: 'Vida máxima 140 e golpes 30% mais fortes' },
    { name: 'Lenda da orla', perk: 'Vida máxima 160 e golpes 45% mais fortes' },
    { name: 'Dono do quiosque', perk: 'O quiosque rende R$ 40 a cada 3 minutos' }
];

/** O porquê, o que fazer e uma dica, na ordem em que a ficha mostra. */
export const BRIEF = {
    chegada: {
        why: 'Seu avô deixou R$ 100, a pistola dele e um quiosque penhorado. Brandão quer R$ 2.500 até o fim da temporada. Dani, da rádio, sabe quem pode ajudar.',
        todo: ['Encontre Dani no calçadão do Gonzaga', 'Corra atrás de quem levar o gravador', 'Ganhe a briga e devolva o gravador'],
        tip: { keys: 'Shift corre · J ataca · recuar defende', touch: 'Segure Correr para disparar. O punho ataca: socos e chutes saem em sequência. Recuar defende.' }, prize: 'R$ 80'
    },
    resgate: {
        why: 'O mar puxou dois banhistas em frente ao Posto 3 e o salva-vidas está longe. Quem salva gente fica conhecido na praia.',
        todo: ['Entre na água até 27 m do banhista', 'Mire nele e lance a boia', 'Puxe até a areia seca e volte para buscar o outro'],
        tip: { keys: 'O fôlego deles acaba: corra com Shift · E lança a boia', touch: 'O fôlego deles acaba: corra. O botão de ação lança a boia.' }, prize: 'R$ 120'
    },
    cobranca: {
        why: 'Os cobradores de Brandão tomam dinheiro de quem vende na praia. Hoje é a vez do Tonho do pastel, amigo do seu avô.',
        todo: ['Fale com Tonho no calçadão do Boqueirão', 'Derrube os três cobradores', 'Aguente o reforço e fale com Tonho'],
        tip: { keys: 'Aperte J de novo no instante do impacto para bater mais forte', touch: 'Toque no punho de novo no instante do impacto para bater mais forte.' }, prize: 'R$ 150'
    },
    placa: {
        why: 'Dois táxis usam a mesma placa e o pai de Dani foi detido no lugar do outro. Uma foto prova onde ele estava.',
        todo: ['Saia da Concha com o táxi', 'Despiste a patrulha: fique fora de vista até as estrelas sumirem', 'Encontre Jô na Pinacoteca e escolha a foto certa'],
        tip: { keys: 'Transversais quebram a linha de visão. Siga a linha do radar', touch: 'Transversais quebram a linha de visão. Siga a linha do radar.' }, prize: 'R$ 220'
    },
    expresso: {
        why: 'A equipe de Dani grava na última balsa e o equipamento ficou pelo caminho. Brandão não quer essa reportagem no ar.',
        todo: ['Pare em frente ao Museu de Pesca e pegue a câmera', 'Pegue as lentes na Ponte dos Práticos', 'Pare no terminal de balsas antes da partida. Tempo total de ' + FERRY_TIME],
        tip: { keys: 'Cada batida custa 8 s · Espaço puxa o freio de mão', touch: 'Cada batida custa 8 s. Freie antes do círculo.' }, prize: 'R$ 180'
    },
    mare: {
        why: 'O caixa do torneio de tamboréu sumiu junto com o Beto. Lia ouviu a voz dele perto de uma barraca azul.',
        todo: ['Fale com Lia na quadra de areia', 'Escute Beto de longe, parado e sem arma na mão', 'Encontre Nina e decida o que fazer com o dinheiro'],
        tip: { keys: 'Fique de 9 a 20 m e olhe para a barraca', touch: 'Fique de 9 a 20 m e olhe para a barraca.' }, prize: 'Até R$ 260'
    },
    cola: {
        why: 'Um homem de Brandão leva o dinheiro das cobranças para alguém. Uma foto dos dois juntos muda o jogo.',
        todo: ['Siga o homem sem ser visto, de 10 a 30 m', 'Pare quando ele olhar para trás', 'Fotografe a entrega e saia inteiro da confusão'],
        tip: { keys: 'Andar com C chama menos atenção do que correr', touch: 'Empurre pouco o controle para andar devagar.' }, prize: 'R$ 200'
    },
    fita: {
        why: 'Uma fita de 1981 guarda a voz de uma menina. Brandão já tentou comprar o sebo só para calar essa história.',
        todo: ['Fale com Dani e leve a fita a Cris, na Concha', 'Restaure as três emendas', 'Escolha a pista e descubra de quem é a voz'],
        tip: { keys: 'B pega a bike: a Concha fica a 400 m', touch: 'A bike fica na pausa. A Concha está a 400 m.' }, prize: 'Até R$ 360'
    },
    perseguicao: {
        why: 'As notas promissórias da orla inteira, a do quiosque também, saíram do cofre num carro preto.',
        todo: ['Alcance o carro preto na avenida', 'Bata nele três vezes até parar', 'Desça, derrube os dois e pegue a pasta'],
        tip: { keys: 'H pede passagem. Bata de lado ou por trás', touch: 'A buzina pede passagem. Bata de lado ou por trás.' }, prize: 'R$ 260'
    },
    baia: {
        why: 'Uma canoa virou com a frente fria. Bia e o pai, Tião, estão no mar e a corrente leva os dois.',
        todo: ['Pilote o bote até Bia e pare ao lado dela', 'Decida se volta por Tião', 'Traga todos ao Gonzaga, entre as boias'],
        tip: { keys: 'Chegue a menos de 8 km/h. Em até 2 min há bônus', touch: 'Chegue a menos de 8 km/h. Em até 2 min há bônus.' }, prize: 'Até R$ 400'
    },
    retreta: {
        why: 'Uma partitura de 1907 vale mais que a dívida do quiosque. Brandão também sabe disso.',
        todo: ['Decifre três charadas pelos jardins', 'Alcance o homem que levar a folha', 'Leve a música à Concha ou venda a Brandão'],
        tip: { keys: 'Aos 45 s vem uma dica; aos 100 s, o lugar aparece no mapa', touch: 'Aos 45 s vem uma dica; aos 100 s, o lugar aparece no mapa.' }, prize: 'Até R$ 500'
    },
    acerto: {
        why: 'Brandão veio buscar a chave do quiosque e trouxe companhia. É hoje.',
        todo: ['Encontre Brandão em frente ao quiosque', 'Pague os R$ 2.500 ou enfrente o bando dele', 'Não deixe Brandão fugir com a escritura'],
        tip: { keys: 'Chegue com a vida cheia: comida recupera', touch: 'Chegue com a vida cheia: comida recupera.' }, prize: 'O quiosque'
    },
    taxi: {
        why: 'O táxi do Gonzaga está parado e a cidade não. Dinheiro honesto, corrida por corrida.',
        todo: ['Pare no círculo dourado para embarcar', 'Siga a linha do radar até o destino', 'Pare no círculo para receber'],
        tip: { keys: 'Sem batida e sem furar sinal: + R$ 4', touch: 'Sem batida e sem furar sinal: + R$ 4.' }, prize: 'Por corrida'
    },
    pedal: {
        why: 'A turma da ciclovia aposta que você não chega ao Canal 6 sem errar um arco.',
        todo: ['Pedale do Canal 1 ao Canal 6', 'Passe por dentro dos cinco arcos', 'Desvie de quem também usa a ciclovia'],
        tip: { keys: 'Shift acelera. Arco perdido soma 3 s', touch: 'Empurre para pedalar. Arco perdido soma 3 s.' }, prize: 'Até R$ 75'
    },
    foto: {
        why: 'Jô monta uma exposição sobre o surfe e paga por três fotos bem enquadradas do José Menino.',
        todo: ['Enquadre as Velas do Descobrimento', 'Enquadre o Monumento ao Surfista', 'Enquadre o Pioneiro do Surfe'],
        tip: { keys: 'A moldura acende quando a foto está no ponto', touch: 'A moldura acende quando a foto está no ponto.' }, prize: 'R$ 90'
    },
    bateria: {
        why: 'Entrou ondulação de sul no Quebra-Mar, o pico da cidade. A escola de surfe abriu uma bateria valendo dinheiro e falta um nome na lista.',
        todo: ['Reme para fora e fure a espuma', 'Vire para a praia e fique em pé quando a onda chegar', 'Some 6 pontos nas duas melhores ondas em 4 minutos'],
        tip: { keys: 'Espaço fica em pé · C bate na crista · Espaço no alto da onda voa', touch: 'O botão grande fica em pé. Manobra bate na crista. Aéreo, no alto da onda, voa.' }, prize: 'Até R$ 160'
    },
    marlimpo: {
        why: 'A maré trouxe garrafa, sacola e isopor para a Ponta da Praia. O pessoal da canoagem paga quem ajudar a tirar tudo de lá.',
        todo: ['Reme em pé até cada lixo que a seta mostrar', 'Passe por cima para recolher', 'Junte pelo menos quatro em 3 minutos. Os oito valem bônus'],
        tip: { keys: 'Shift rema forte · solte antes de virar', touch: 'Remar forte ganha tempo nas retas. Solte antes de virar.' }, prize: 'Até R$ 130'
    },
    pesca: {
        why: 'O pessoal do Deck quer registrar as tainhas que passam pela entrada do porto. Você ganha por três capturas com soltura e um bônus se acertar de primeira.',
        todo: ['Lance a linha no Deck do Pescador', 'Quando a boia afundar, fisgue antes que o tempo acabe', 'Solte três tainhas no mar'],
        tip: { keys: 'E lança a linha e fisga. Espere a boia afundar antes de apertar de novo.', touch: 'Toque em Lançar. Espere a boia afundar para tocar em Fisgar.' }, prize: 'Até R$ 120'
    },
    remada: {
        why: 'A turma do caiaque marcou uma volta com boias no mar calmo do Canal 6. O recorde deles é de 2 minutos e 10 segundos.',
        todo: ['Reme até o portão de boias verdes', 'Cruze os sete portões por dentro', 'Feche a volta em até 3 minutos'],
        tip: { keys: 'Shift rema forte · S freia para virar fechado', touch: 'Remar forte nas retas. Puxe o controle para frear e virar fechado.' }, prize: 'Até R$ 130'
    }
};

/** Atos completos, pela lista de missões cumpridas. */
export function rankOf(completed = {}) {
    let n = 0;
    while (n < ACTS.length && ACTS[n].ids.every((id) => completed[id])) n++;
    return n;
}

export const actOf = (id) => ACTS.findIndex((a) => a.ids.includes(id));
/** Um capítulo já cumprido pode ser repetido mesmo se o ato dele voltou a fechar. */
export const isOpen = (id, completed = {}) => !!completed[id] || actOf(id) <= rankOf(completed);
export const nextChapter = (completed = {}) => CHAPTERS.find((id) => !completed[id]) ?? null;
export const numberOf = (id) => CHAPTERS.indexOf(id) + 1;
