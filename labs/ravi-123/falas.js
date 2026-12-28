/* ==========================================================================
   Ravi 1·2·3 — tudo que o jogo fala
   --------------------------------------------------------------------------
   Cada frase tem um áudio gravado em voz/<slug>.mp3, com o mesmo texto da
   legenda. Mudou ou criou uma frase aqui? Grave o arquivo correspondente;
   `node --test tests/ravi-voice.mjs` aponta o que falta.
   Voz sintética em português do Brasil, feita com o Kokoro-82M (Apache 2.0),
   voz pf_dora: não imita ninguém.
   Este módulo não toca no navegador, para o teste poder lê-lo.
   ========================================================================== */

export const NUM = ['Zero', 'Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove'];
const FEM = { 1: 'Uma', 2: 'Duas' };
const N19 = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/* Convidados, brinquedos, comidas, máquinas e veículos, na ordem dos números. */
export const SUIT_NAMES = ['Camiseta do Ravi', 'Hulk', 'Homem de Ferro', 'Superman', 'Homem-Aranha', 'Batman'];
export const NAMES = ['Leo', 'Mia', 'Luna', 'Draco', 'Bela', 'Max', 'Lili', 'Ken', 'Tom'];
export const KINDS = ['o cavaleiro', 'a ninja', 'a maga', 'o dragão', 'a princesa', 'o robô', 'a fada', 'o samurai', 'o arqueiro'];
export const TOY_NAMES = ['Um ursinho', 'Uma boneca', 'Um dinossauro', 'Um foguete', 'Um trenzinho', 'Um robô', 'Uma corneta', 'Uma bola', 'Um patinho'];
export const TOOL_NAMES = ['Torradeira', 'Cutelo', 'Espátula', 'Peso', 'Prensa', 'Chuveiro', 'Dragão', 'Escova', 'Pintura'];
export const RIDES = ['Monociclo', 'Motocicleta', 'Triciclo', 'Carro', 'Carro com estepe', 'Caminhão', 'Caminhão com estepe', 'Patins', 'Trenzinho'];
/* [singular, plural, feminino] */
export const THINGS = {
  sheep: ['ovelhinha', 'ovelhinhas', true], wheel: ['roda', 'rodas', true], candle: ['velinha', 'velinhas', true],
  food: [['coxinha', 'coxinhas', true], ['brigadeiro', 'brigadeiros'], ['maçã', 'maçãs', true], ['suco', 'sucos'], ['balão', 'balões']]
};
const girl = (i) => KINDS[i][0] === 'a';
const the = (i) => (girl(i) ? 'A' : 'O');

/** "Duas maçãs!", "Um balão!" */
export const qty = (n, [one, many, fem]) => `${(fem && FEM[n]) || NUM[n]} ${n === 1 ? one : many}!`;

export const F = {
  suitAsk: 'Que fantasia você quer?', suitCool: 'Que fantasia legal!', nap: 'Hora de dormir e contar ovelhinhas!',
  sheepAsk: 'Quantas ovelhinhas?', sheepGo: 'Vamos contar!', morning: 'Bom dia, Ravi!', partyIdea: 'Vamos fazer uma festa surpresa!', ninaToo: 'Vem, Nina!',
  where: 'Aonde vamos agora?', ready: 'Tudo pronto! Vamos para a festa!',
  goTo: (i) => ['Vamos para a fábrica!', 'Vamos para o mercado!', 'Vamos para o correio!', 'Vamos para a festa!'][i],
  arrived: (i) => ['Chegamos na fábrica!', 'Chegamos no mercado!', 'Chegamos no correio!'][i],
  wheelsAsk: 'Quantas rodas?', onFoot: 'Vamos a pé!', letsGo: 'Lá vamos nós!',
  toyAsk: 'Que presente vamos fazer?', build: 'Vamos montar!', toolAsk: 'Que máquina vamos ligar?', toolMore: 'Mais uma máquina?',
  making: 'Montando o brinquedo!', wrap: 'Agora, o papel de presente!', giftDone: 'O presente está pronto!',
  hiTromba: 'Oi, seu Tromba!', tuca: 'A dona Tuca vai somar tudo!', yummy: 'Quanta coisa gostosa!', byeTuca: 'Obrigado! Tchau, dona Tuca!',
  guestAsk: 'Quem vem para a festa?', guestMore: 'Quem mais vem?', allCame: 'Todo mundo foi convidado!', secret: 'Shh! A festa é surpresa!', already: 'Esse amigo já recebeu o convite!',
  store: 'Vamos guardar a comida!', decor: 'Agora, a decoração!', flag: 'Primeiro, a faixa!', balloons: 'Agora, os balões!', friends: 'Os convidados chegaram!',
  lights: 'Shh! Apaga a luz!', coming: 'Tem alguém chegando!', surprise: 'Surpresa!', open: 'Hora de abrir o presente!', cool: 'Que presente legal!',
  snack: 'Hora do lanche!', thanksHer: 'Obrigada, Ravi!', thanksHim: 'Obrigado, Ravi!',
  candleAsk: 'Quantas velinhas no bolo?', hooray: 'Viva!', music: 'Aperte os números e faça música!', smile: 'Olha o passarinho!',
  lolly: 'Um pirulito para cada um!', bye: 'Todo mundo feliz! Tchau!', nice: 'Que festa legal!', night: 'Boa noite, Ravi!', again: 'Vamos fazer outra festa?',
  touch: 'Escolhe um número!', chosen: 'O Ravi escolheu!',
  praise: ['Muito bem!', 'É isso aí, viu!', 'Uau!', 'Que legal!'],
  suit: (i) => `${SUIT_NAMES[i]}!`,
  birthday: (i) => `Hoje é aniversário ${girl(i) ? 'da' : 'do'} ${NAMES[i]}!`,
  toy: (i) => `${TOY_NAMES[i]}!`, tool: (n) => `${TOOL_NAMES[n - 1]}!`, ride: (n) => `${RIDES[n - 1]}!`,
  invite: (i) => `Convite para ${the(i).toLowerCase()} ${NAMES[i]}!`, comes: (i) => `${the(i)} ${NAMES[i]} vem para a festa!`,
  house: (n) => `Vamos até a casa ${NUM[n].toLowerCase()}!`,
  guests: (n) => (n === 1 ? 'Um convidado vem para a festa!' : `${NUM[n]} convidados vêm para a festa!`),
  congrats: (i) => `Parabéns, ${NAMES[i]}!`, wish: (i) => `Faz um pedido, ${NAMES[i]}!`,
  howMany: (i) => (i === 0 || i === 2 ? `Quantas ${THINGS.food[i][1]}?` : `Quantos ${THINGS.food[i][1]}?`),
  wants: (i, f) => `${the(i)} ${NAMES[i]} quer ${THINGS.food[f][1]}! ${f === 0 || f === 2 ? 'Quantas?' : 'Quantos?'}`
};

/** Nome do arquivo de áudio de uma frase. */
export const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const all = (f, list) => list.map((n) => f(n));
const I9 = N19.map((n) => n - 1);
const upTo = (max) => N19.filter((n) => n <= max);
/** Falas de cada cena, para baixar antes que ela comece. `max` é o maior número em jogo. */
export const LINES = {
  closet: () => [F.suitAsk, F.suitCool, F.touch, F.chosen, ...upTo(6).flatMap((n) => [NUM[n], F.suit(n - 1)])],
  room: (m) => [F.nap, F.sheepAsk, F.sheepGo, F.morning, F.partyIdea, F.ninaToo, F.touch, F.chosen, ...F.praise, ...upTo(m).flatMap((n) => [NUM[n], qty(n, THINGS.sheep), F.birthday(n - 1)])],
  corner: () => [F.where, F.ready, ...all(F.goTo, [0, 1, 2, 3])],
  travel: (m) => [F.wheelsAsk, F.onFoot, F.letsGo, ...all(F.arrived, [0, 1, 2]), ...upTo(m).flatMap((n) => [qty(n, THINGS.wheel), F.ride(n)])],
  shelf: (m) => [F.toyAsk, F.build, ...upTo(m).map((n) => F.toy(n - 1))],
  machine: (m) => [F.toolAsk, F.toolMore, F.making, F.wrap, F.giftDone, ...upTo(m).map(F.tool)],
  market: (m) => [F.hiTromba, ...THINGS.food.flatMap((f, i) => [F.howMany(i), ...upTo(m).map((n) => qty(n, f))])],
  checkout: () => [F.tuca, F.yummy, F.byeTuca],
  post: (m) => [F.guestAsk, F.guestMore, F.allCame, F.secret, F.already, ...upTo(m).map((n) => F.invite(n - 1)), ...upTo(Math.min(8, m)).map(F.guests)],
  map: (m) => upTo(m).flatMap((n) => [F.house(n), F.comes(n - 1)]),
  kitchen: () => [F.store, F.decor],
  decorate: (m) => [F.flag, F.balloons, F.friends, F.lights, F.coming, F.surprise, F.open, F.cool, ...upTo(m).map((n) => F.congrats(n - 1))],
  serve: (m) => [F.snack, F.thanksHer, F.thanksHim, ...upTo(m).flatMap((n) => [0, 1, 2, 3].map((f) => F.wants(n - 1, f)))],
  dance: (m) => [F.candleAsk, F.hooray, F.music, F.smile, ...upTo(m).flatMap((n) => [qty(n, THINGS.candle), F.wish(n - 1)])],
  bye: () => [F.lolly, F.bye],
  rest: () => [F.nice, F.night, F.again]
};
export const everyLine = () => [...new Set([NUM[0], ...Object.values(LINES).flatMap((f) => f(9)), ...all(F.toy, I9)])];
