/**
 * "A Retreta do Canal": a história do jogo, em oito capítulos, e os bicos.
 *
 * Personagens e trama são inventados. O que eles contam da cidade não é: cada fato sai do catálogo
 * (catalogo.js, com as fontes): os canais de Saturnino de Brito e a banda no barco de 1907, a onça
 * que passou décadas sendo chamada de leoa, a fonte do sapo, os prédios inclinados, a baleia
 * confundida com submarino, o canhão do Forte Augusto, os práticos da Ponte Edgard Perdigão, a
 * Concha Acústica. Quem presta atenção resolve os enigmas.
 *
 * Escolhas ficam em `flags`: `tiao` (contou a verdade ao pescador: ele ajuda no capítulo 7) e
 * `vendeu` (o fim). O capítulo 8 pode ser refeito pelo mapa para ver o outro final.
 */
import { spotById } from './catalogo.js';
import { warpZ, ZONES } from './config.js';
import { kerb } from './missoes.js';
import { SAND } from './areia.js';

const at = (id) => {
    const s = spotById(id);
    return { x: s.x, z: s.z, name: s.name };
};
const thing = (id) => {
    const s = spotById(id);
    return { x: s.lx, z: s.lz, name: s.name, view: { x: s.x, z: s.z } };
};
const walk = (x) => ({ x, z: warpZ(x, (ZONES.promenade[0] + ZONES.promenade[1]) / 2) });
const beside = (p, dx = 2.2, dz = 0) => ({ x: p.x + dx, z: p.z + dz });

const NAIR = { id: 'nair', name: 'Dona Nair', kinds: ['m7', 'm3', 'm6'], who: 11, ...walk(-1296), yaw: Math.PI };
const JUBA = { id: 'juba', name: 'Juba', kinds: ['h5'], who: 23, ...beside(at('surfista'), 3), yaw: Math.PI };
const LIA = { id: 'lia', name: 'Lia', kinds: ['m4', 'm2'], who: 31, ...beside(at('basilica'), 3), yaw: Math.PI / 2 };
const KELVIN = { id: 'kelvin', name: 'Kelvin', kinds: ['h7', 'h1'], who: 41, ...walk(-3170 + 420), yaw: Math.PI };
const TIAO = { id: 'tiao', name: 'Seu Tião', kinds: ['h4', 'h3'], who: 53, ...at('deck'), yaw: 0 };
const VALDEMAR = { id: 'valdemar', name: 'Valdemar', kinds: ['h3'], who: 61, ...at('perdigao'), yaw: Math.PI / 2 };
const BRANDAO = { id: 'brandao', name: 'Brandão', kinds: ['h2', 'h1'], who: 71 };
const BLACK = 0x101215;

/** Vaga livre junto ao calçadão perto de `x`. */
export function parkNear(s, x, kind, options) {
    for (const d of [0, 7, -7, 14, -14, 21, -21, 28]) {
        const p = kerb(x + d);
        if (!s.game.traffic.nearest(p.x, p.z, 3.4)) return s.car(kind, p.x, p.z, 1, options);
    }
    const p = kerb(x);
    return s.car(kind, p.x, p.z, 1, options);
}
/** Perseguidores que entram pela avenida, atrás do visitante. */
export function goons(s, n, { speed = 27, ram = false } = {}) {
    const { player } = s;
    const heading = Math.sign(player.vx) || 1;
    return Array.from({ length: n }, (_, i) => {
        const p = s.lane(player.x - heading * (75 + i * 16), heading);
        const car = s.car(1 + (i % 2), p.x, p.z, heading, { tint: BLACK, crew: 1 });
        car.v.u = 16;
        return s.drive(car, { speed, hunt: true, ram });
    });
}

const caixa = {
    id: 'caixa', chapter: 1, title: 'A caixa de lata', giver: NAIR, pay: 120,
    stages: [
        function* (s) {
            const nair = s.actor(NAIR, NAIR.x, NAIR.z, NAIR.yaw);
            yield s.talk(nair, [
                ['Dona Nair', 'Chega mais. Você tem cara de quem ainda não sabe a encrenca que vai arrumar.'],
                ['Dona Nair', 'Trocaram o piso do meu quiosque e apareceu isto aqui debaixo: uma caixa de lata, de 1907.'],
                ['Você', 'O que tem dentro?'],
                ['Dona Nair', 'Meia folha de partitura e um bilhete assinado por um tal Anselmo, da banda do canal.'],
                ['Dona Nair', 'Ontem veio um sujeito de carro preto oferecendo dinheiro. Dinheiro demais por papel velho.'],
                ['Dona Nair', 'Leva pro Juba, lá na estátua do Surfista. Ele conhece história desta praia melhor que a Prefeitura. Pega meu carro.']
            ]);
            const car = s.data.car = parkNear(s, NAIR.x + 14, 0, { tint: 0x2b5c54 });
            s.game.panel.help('|F| entra no carro. No celular, toque em |Entrar|.');
            yield s.enter(car, 'Entre no *carro da Dona Nair*.');
        },
        function* (s) {
            let { car } = s.data;
            if (!car?.on) car = s.data.car = s.player.car || parkNear(s, s.player.x + 10, 0, { tint: 0x2b5c54 });
            if (s.player.car !== car) yield s.enter(car, 'Entre no *carro da Dona Nair*.');
            s.game.panel.help('|W| acelera, |S| freia e dá ré, |Espaço| é o freio de mão. |Q| troca o rádio.', 9000);
            const goal = kerb(JUBA.x);
            s.voice([['Dona Nair', 'E cuidado com a embreagem, que esse carro é mais velho que a sua carteira.']]);
            const half = -1750;
            yield s.until(() => s.player.x < half + 40 || Math.abs(s.player.x - goal.x) < 260, 'Leve a caixa até a *estátua do Surfista*.', { ...goal, kind: 'alvo', ring: 5 });
            s.voice([['Você', 'Carro preto no retrovisor. O tal sujeito não aceitou o não.']]);
            const chasing = goons(s, 1, { speed: 24 });
            s.game.panel.help('|C| olha para trás. Entre nas ruas do bairro para sumir da vista.', 9000);
            yield s.evade(chasing, 'Despiste o *carro preto*.', 115);
            yield s.go(goal, 'Leve a caixa até a *estátua do Surfista*.', { car });
        },
        function* (s) {
            const juba = s.actor(JUBA, JUBA.x, JUBA.z, JUBA.yaw);
            yield s.go(JUBA, 'Fale com o *Juba*, ao lado da estátua.', { foot: true, r: 3 });
            yield s.talk(juba, [
                ['Juba', 'Fala, mestre. A Nair ligou. Deixa eu ver essa lata.'],
                ['Juba', 'Mil novecentos e sete. Vinte e sete de agosto: entregaram o primeiro canal e fizeram festa na água, barco iluminado e banda tocando a bordo.'],
                ['Juba', 'Esse Anselmo devia ser músico do barco. Só que a partitura está rasgada no meio.'],
                ['Você', 'E a outra metade?'],
                ['Juba', 'O bilhete diz onde começar. Mas está em charada. Volta aqui que a gente resolve com calma.']
            ]);
        }
    ]
};

const leoa = {
    id: 'leoa', chapter: 2, title: 'A leoa que nunca foi', giver: JUBA, pay: 180,
    stages: [
        function* (s) {
            const juba = s.actor(JUBA, JUBA.x, JUBA.z, JUBA.yaw);
            yield s.talk(juba, [
                ['Juba', 'Escuta só: "Pergunte à leoa que nunca foi leoa. Ela guarda o que o rabo entregou."'],
                ['Você', 'Isso é poesia ou é endereço?'],
                ['Juba', 'Em Santos é a mesma coisa. Tem um par de bichos de pedra no jardim do Gonzaga. Um é leão de verdade. O outro, não.']
            ]);
            yield s.search(thing('onca'), 'Encontre a *leoa que nunca foi leoa* no jardim.', {
                hints: ['fica no jardim, do lado do Gonzaga, a poucos metros de um leão branco.', 'em 2008 um veterinário examinou a cauda e viu que era uma onça.']
            });
            s.game.panel.help('Durante décadas ela foi chamada de leoa. A cauda, de 1,20 m, provou que é um jaguar, a onça brasileira.', 10000);
            s.voice([['Você', 'Tem um tubinho de latão preso atrás da base. "O barco sai do primeiro. A música fica no quarto."']]);
            yield s.wait(3.5);
        },
        function* (s) {
            const { player } = s;
            const p = s.lane(player.x - 34, 1);
            const car = s.car(1, p.x, p.z, 1, { tint: BLACK, crew: 1 });
            car.v.u = 12;
            const thief = s.drive(car, { speed: 23, to: kerb(1500) });
            s.voice([['Você', 'Ei! Ele arrancou o tubo da minha mão!'], ['Você', 'Preciso de um carro. Qualquer um.']]);
            s.game.panel.help('|F| também pega carro na rua, mas o dono e a Guarda não vão gostar.', 8000);
            yield s.ram(thief, 'Bata no *carro preto* até ele parar.', { hits: 0.42, max: 330 });
            s.voice([['Capanga', 'Tá bom, tá bom! O doutor Brandão que mandou! Toma essa porcaria!']]);
            yield s.go({ x: car.v.x, z: car.v.z }, 'Pegue o *tubo de latão*.', { r: 7 });
            if (s.game.police.level) yield s.shake('Despiste a *Guarda* antes de seguir.');
            s.voice([['Você', 'Brandão. Pelo menos agora ele tem nome.']]);
            yield s.wait(3);
        }
    ]
};

const embare = {
    id: 'embare', chapter: 3, title: 'O homem do carro preto', giver: LIA, pay: 220,
    stages: [
        function* (s) {
            const lia = s.actor(LIA, LIA.x, LIA.z, LIA.yaw);
            yield s.talk(lia, [
                ['Lia', 'Você é quem está com a caixa? Eu sou a Lia. Toco órgão aqui na basílica quando deixam.'],
                ['Lia', 'O Anselmo era meu bisavô. Tocava bombardino. Dizia que a melhor música da vida dele foi ouvida só pela água do canal.'],
                ['Você', 'Então a partitura é sua.'],
                ['Lia', 'É da cidade. Mas o Brandão coleciona o que não sabe tocar, e hoje de manhã um carro dele parou no Gonzaga.'],
                ['Lia', 'Segue o sujeito. Sem ele te ver. Quero saber onde o Brandão se esconde.']
            ]);
            yield s.enter(null, 'Arrume um *carro*.');
        },
        function* (s) {
            const p = s.lane(s.player.x + 90, 1);
            const car = s.car(2, p.x, p.z, 1, { tint: BLACK, crew: 1 });
            const target = s.drive(car, { speed: 12.5, to: kerb(1240), polite: true });
            s.voice([
                ['Lia', 'É aquele. Deixa uns carros no meio e respira.'],
                ['Lia', 'Repara nos prédios tortos à sua esquerda. Foram erguidos sobre areia com argila mole embaixo. A cidade aprendeu a morar inclinada.'],
                ['Lia', 'Um só foi endireitado de vez, com macaco hidráulico. O resto a Prefeitura acompanha.']
            ]);
            yield s.tail(target, 'Siga o *carro preto* sem chegar perto demais.', { min: 20, max: 140 });
            const boss = s.actor(BRANDAO, 1246, warpZ(1246, ZONES.promenade[0] + 1.6), Math.PI);
            yield s.go({ x: 1262, z: warpZ(1262, ZONES.promenade[0] + 2.4) }, 'Desça e chegue *perto, a pé*, para ouvir.', { foot: true, r: 9 });
            boss.face = car.v;
            yield s.talk(null, [
                ['Brandão', 'Não quero saber do canal. Quero o quarto. O quarto sapo da fonte, animal!'],
                ['Brandão', 'A polícia é minha amiga. Se o turista aparecer, ligo e digo que ele roubou a caixa.'],
                ['Você', 'Quarto sapo. "A música fica no quarto."']
            ]);
            s.dismiss(boss);
        }
    ]
};

const sapo = {
    id: 'sapo', chapter: 4, title: 'O quarto sapo', giver: { ...LIA, id: 'lia-sapo', ...walk(980), yaw: Math.PI }, pay: 260,
    stages: [
        function* (s) {
            const lia = s.actor(sapo.giver, sapo.giver.x, sapo.giver.z, sapo.giver.yaw);
            yield s.talk(lia, [
                ['Lia', 'Antigamente isto era a Lagoa do Sapo. Quem fez as esculturas foram os alunos do Escolástica Rosa, uma escola de ofícios.'],
                ['Lia', 'Nos anos 50 puseram sapinhos menores. Adivinha o que eles fazem.'],
                ['Você', 'Tocam instrumento.'],
                ['Lia', 'Uma banda inteira. Procura o quarto músico.']
            ]);
            yield s.search(thing('fonte-sapo'), 'Procure o *quarto sapo* na fonte.', { area: 60, reach: 9, hints: ['a fonte fica no calçadão da Aparecida.'] });
            s.voice([['Você', 'Atrás do sapo tem outra folha! É a segunda metade... e falta o final.'], ['Lia', 'Ouviu isso? Sirene. O Brandão cumpriu a ameaça.']]);
            yield s.wait(2.5);
            s.game.police.set(2);
            s.game.panel.help('Estrelas piscando: ninguém está vendo você. Continue escondido até elas sumirem.', 10000);
            yield s.shake('Suma da vista da *Guarda*.');
            s.voice([['Lia', 'Conseguiu! O verso diz: "O fim está com quem confundiu o inimigo." Isso é conversa de pescador. Procura o Seu Tião, no Deck.']]);
            yield s.wait(6);
        }
    ]
};

const racha = {
    id: 'racha', chapter: 5, title: 'Quatro canais', giver: KELVIN, pay: 400,
    stages: [
        function* (s) {
            const kelvin = s.actor(KELVIN, KELVIN.x, KELVIN.z, KELVIN.yaw);
            yield s.talk(kelvin, [
                ['Kelvin', 'O Juba falou de você. Eu dirigia pro Brandão. Sei onde ele guarda as coisas.'],
                ['Você', 'E vai me contar de graça?'],
                ['Kelvin', 'De graça, só o pôr do sol no emissário. Ganha de mim e dos meus dois amigos até o Embaré e eu conto.'],
                ['Kelvin', 'Pega o prata. Eu mexi nele.']
            ]);
            const car = s.data.car = parkNear(s, KELVIN.x + 12, 1, { tint: 0xc9ced4 });
            Object.assign(car.v, { power: 150e3, mu: 1.12, top: 54 });
            yield s.enter(car, 'Entre no *sedã prata*.');
        },
        function* (s) {
            const { car } = s.data;
            if (s.player.car !== car) {
                if (!car?.on) s.fail('O sedã do Kelvin sumiu.');
                yield s.enter(car, 'Entre no *sedã prata*.');
            }
            const x0 = car.v.x + 30;
            const grid = s.lane(x0, 1);
            car.v.reset(car.kind, grid.x, grid.z - 1.7, Math.PI / 2);
            Object.assign(car.v, { power: 150e3, mu: 1.12, top: 54, off: false });
            s.player.look = Math.PI / 2;
            const rivals = [['Kelvin', 0, 1.7, 0xa6221c, 34], ['Rato', -8, -1.7, 0x1d437c, 32], ['Mônica', -8, 1.7, 0xe8a21c, 32.5]].map(([name, dx, dz, tint, speed], i) => {
                const f = s.car(i === 1 ? 0 : 1, grid.x + dx, grid.z + dz, 1, { tint, crew: 1 });
                Object.assign(f.v, { power: 140e3, mu: 1.14, top: 52 });
                return { name, car: f, speed };
            });
            const canals = [-1930, -1000, -40, 120].map((x) => s.lane(x, 1));
            yield s.race(canals, rivals, 'Chegue ao *Embaré* em primeiro.');
            if (s.game.police.level) yield s.shake();
            s.voice([
                ['Kelvin', 'Tá, você ganhou. O Brandão tem uma lancha no terminal da balsa. Quando ele tiver a partitura inteira, some pro Guarujá e vende.'],
                ['Kelvin', 'E ó: quem confundiu o inimigo foi o pessoal do Deck, na guerra. Pergunta da baleia.']
            ]);
            yield s.wait(9);
        }
    ]
};

const baleia = {
    id: 'baleia', chapter: 6, title: 'O submarino que era baleia', giver: TIAO, pay: 260,
    stages: [
        function* (s) {
            const tiao = s.actor(TIAO, TIAO.x, TIAO.z, TIAO.yaw);
            yield s.talk(tiao, [
                ['Seu Tião', 'Fala baixo que espanta o robalo.'],
                ['Você', 'Dizem que aqui confundiram o inimigo.'],
                ['Seu Tião', 'Ah. Mil novecentos e quarenta e dois. Os pescadores viram um bicho enorme boiando e juraram que era submarino.']
            ]);
            const pick = yield s.choose('Seu Tião testa você: de quem era o submarino?', ['Alemão', 'Inglês', 'Não era submarino, era baleia']);
            yield s.talk(tiao, pick === 2 ? [['Seu Tião', 'Esperto. Acharam que era alemão, e era baleia morta. O esqueleto está aí no Museu de Pesca.']]
                : pick === 0 ? [['Seu Tião', 'Foi o que eles acharam. Era uma baleia morta. O esqueleto está aí no Museu de Pesca.']]
                    : [['Seu Tião', 'Inglês é do tempo do corsário Cavendish, rapaz. Acharam que era alemão. E era baleia morta.']]);
            const honest = yield s.choose('O que você conta para o Seu Tião?', ['A verdade: a caixa, a Lia e o Brandão', 'Que é pesquisa de faculdade']);
            s.flags.tiao = honest === 0;
            yield s.talk(tiao, s.flags.tiao
                ? [['Seu Tião', 'Brandão? Esse homem quis comprar o Deck. Conta comigo, e com o meu rádio.'], ['Seu Tião', 'Mas antes me faz um favor: o gelo derreteu, e três quiosques esperam peixe.']]
                : [['Seu Tião', 'Faculdade. Sei. Então trabalha um pouco: três quiosques esperam peixe e o gelo está acabando.']]);
            const van = s.data.car = parkNear(s, TIAO.x - 26, 2, { tint: 0xeeeeea });
            yield s.enter(van, 'Entre na *caminhonete do Seu Tião*.');
        },
        function* (s) {
            const { car } = s.data;
            if (!car?.on) s.fail('A caminhonete ficou para trás.');
            s.timer(190, 'O gelo derreteu e o peixe estragou.');
            s.voice([['Seu Tião', 'Vai rápido, mas não me amassa essa lataria. Peixe batido vira ração.']]);
            const start = car.v.damage;
            const guard = { tick: () => { if (car.v.damage - start > 0.4) s.fail('O peixe chegou batido. Dirija com mais cuidado.'); } };
            const stops = [1500, 1010, 480].map((x) => kerb(x));
            for (const [i, stop] of stops.entries()) {
                const step = s.go(stop, `Entregue o peixe: *${i + 1} de 3*.`, { car, r: 6 });
                const { update } = step;
                step.update = (dt) => {
                    guard.tick();
                    return update.call(step, dt);
                };
                yield step;
                s.game.sound.cash();
                s.game.earn(40);
            }
            s.timer(0);
            s.voice([
                ['Seu Tião', 'Chegou tudo gelado. Agora escuta: meu avô pescava com um músico velho que escondeu o fim da música "na boca que nunca acertou ninguém".'],
                ['Seu Tião', 'Boca, na Ponta da Praia, é boca de fogo. Procura de noite, que de dia o Brandão tem olho em tudo.']
            ]);
            yield s.wait(8);
        }
    ]
};

const canhao = {
    id: 'canhao', chapter: 7, title: 'Boca de fogo', giver: VALDEMAR, pay: 500,
    stages: [
        function* (s) {
            const val = s.actor(VALDEMAR, VALDEMAR.x, VALDEMAR.z, VALDEMAR.yaw);
            s.game.setNight();
            yield s.talk(val, [
                ['Valdemar', 'Trinta anos pondo navio dentro deste canal. Prático é isso: conhecer o fundo que ninguém vê.'],
                ['Você', 'E a boca que nunca acertou ninguém?'],
                ['Valdemar', 'Tinha um forte aqui na ponta, de 1734. Cruzava fogo com a fortaleza da outra margem. Tinha nome demais e canhão de menos.'],
                ['Valdemar', 'O forte virou ruína e as peças ficaram anos largadas na areia. Uma ainda está por aí, perto do Museu de Pesca.']
            ]);
            yield s.search(thing('canhao'), 'Ache a *boca de fogo* perto do Museu de Pesca.', { area: 90, reach: 5, label: 'Enfiar a mão no cano', hints: ['é um canhão, ao lado do museu.'] });
            s.voice([['Você', 'O final da música. Anselmo, seu danado.'], ['Brandão', 'Muito obrigado pelo serviço, turista.'], ['Você', 'Ele levou a pasta inteira! Está indo para a balsa!']]);
            yield s.wait(3);
        },
        function* (s) {
            const { player } = s;
            const p = s.lane(player.x - 260, 1);
            const car = s.car(1, p.x, p.z, 1, { tint: 0x4a0f12, crew: 1 });
            Object.assign(car.v, { power: 150e3, top: 48 });
            const near = s.player.car ? null : parkNear(s, player.x + 6, 1, { tint: 0xd8dce0 });
            if (near) {
                s.voice([['Valdemar', 'Leva o meu, está na porta! Corre!']]);
                yield s.enter(near, 'Entre no *carro do Valdemar*.');
            }
            // o Brandão dá a volta para despistar e só depois segue para o terminal
            const boss = s.drive(car, { speed: s.flags.tiao ? 23 : 26, to: kerb(-700, -1) });
            if (s.flags.tiao) s.voice([['Seu Tião', 'Aqui é o Tião no rádio! Os barcos fecharam a rampa. Ele vai ter que voltar pela avenida, e está com o pneu ruim.']]);
            else s.voice([['Você', 'A rampa está cheia. Ele desistiu da balsa e voltou para a avenida.']]);
            const pals = goons(s, 1, { speed: 26, ram: true });
            yield s.ram(boss, 'Pare o carro do *Brandão*.', { hits: s.flags.tiao ? 0.38 : 0.55, max: 420, far: 'O Brandão sumiu com a partitura.' });
            for (const g of pals) g.pilot.done = true;
            s.voice([['Brandão', 'Você não entende! Isso vale uma fortuna!'], ['Você', 'Vale mais tocado.']]);
            yield s.go({ x: car.v.x, z: car.v.z }, 'Recupere a *partitura*.', { r: 7 });
            if (s.game.police.level) yield s.shake();
        }
    ]
};

const retreta = {
    id: 'retreta', chapter: 8, title: 'A Retreta do Canal', giver: { ...NAIR, id: 'nair-fim' }, pay: 0,
    stages: [
        function* (s) {
            const nair = s.actor(retreta.giver, NAIR.x, NAIR.z, NAIR.yaw);
            s.game.setNight();
            yield s.talk(nair, [
                ['Dona Nair', 'Inteirinha. Mais de cem anos debaixo do meu balcão, de um sapo e de um canhão.'],
                ['Dona Nair', 'A Lia juntou uns músicos na Concha Acústica para hoje à noite. E o advogado do Brandão ligou: dobra a oferta.'],
                ['Dona Nair', 'A caixa apareceu no meu quiosque, mas quem correu atrás foi você. Decide.']
            ]);
            const sell = yield s.choose('O que você faz com a partitura?', ['Levar para a Lia tocar', 'Vender por R$ 8.000']);
            s.flags.vendeu = sell === 1;
            yield s.talk(nair, s.flags.vendeu ? [['Dona Nair', 'É. Papel velho vale isso, pelo visto. O homem está esperando no Gonzaga.']] : [['Dona Nair', 'Sabia. Corre, que o público de Santos vai embora se atrasar.']]);
        },
        function* (s) {
            if (s.flags.vendeu) {
                const x = -1560;
                const p = { x, z: warpZ(x, ZONES.promenade[0] + 2) };
                const boss = s.actor(BRANDAO, p.x, p.z, Math.PI);
                yield s.go(p, 'Encontre o *Brandão* no Gonzaga.', { r: 3, foot: true });
                yield s.talk(boss, [['Brandão', 'Sábia decisão. Vai para um cofre, onde ninguém estraga.'], ['Você', 'Nem escuta.'], ['Brandão', 'Exatamente.']]);
                s.game.earn(8000);
                s.voice([['Lia', 'Esperamos até meia-noite. Tudo bem. Música, a gente inventa outra.']]);
                yield s.wait(5);
                s.game.panel.splash('Fim', 'A música continua guardada. Refaça o capítulo pelo mapa para ouvir o outro final.', 'plain', 9000);
                yield s.wait(8);
                return;
            }
            s.timer(170, 'O público foi embora.');
            const goal = kerb(-938);
            const stop = goons(s, 2, { speed: 25, ram: true });
            s.voice([['Você', 'Ele não desiste. Dois carros.'], ['Lia', 'O palco é voltado para a avenida, você não tem como errar. Vem!']]);
            yield s.go(goal, 'Leve a partitura até a *Concha Acústica*.', { r: 7, stop: true });
            for (const g of stop) g.pilot.done = true;
            s.timer(0);
        },
        function* (s) {
            if (s.flags.vendeu) return;
            const stage = at('concha');
            const lia = s.actor(LIA, stage.x, stage.z, Math.PI);
            const crowd = ['juba', 'tiao', 'nair', 'kelvin'].map((id, i) => {
                const who = { juba: JUBA, tiao: TIAO, nair: NAIR, kelvin: KELVIN }[id];
                const a = s.actor({ ...who, id: `${id}-show` }, stage.x - 3 + i * 2, stage.z - 5, 0);
                if (a) a.face = lia;
                return a;
            });
            yield s.go(beside(stage, 0, -3), 'Entregue a partitura para a *Lia*.', { foot: true, r: 3.4 });
            yield s.talk(lia, [
                ['Lia', 'Meu bisavô tocou isto uma vez só, num barco, no canal, em agosto de 1907.'],
                ['Lia', 'Hoje é a segunda.'],
                ['Seu Tião', 'Toca logo, menina, que eu vou chorar.']
            ]);
            s.game.sound.concert();
            s.game.earn(1500);
            yield s.talk(crowd[0], [['Juba', 'Tá ouvindo? É o som da água saindo da cidade.'], ['Dona Nair', 'Cem anos de atraso. Em Santos, até que foi rápido.']]);
            yield s.wait(6);
            s.game.panel.splash('A Retreta do Canal', 'Fim. A orla é toda sua.', 'won', 9000);
            yield s.wait(8);
        }
    ]
};

const DROPS = [-2700, -2350, -1900, -1500, -1050, -600, -150, 300, 750, 1200, 1650, 2050].map((x) => kerb(x));
/** Destino a uma distância jogável do visitante. */
const drop = (s, lo, hi) => {
    const fit = DROPS.filter((p) => Math.abs(p.x - s.player.x) > lo && Math.abs(p.x - s.player.x) < hi);
    return (fit.length ? fit : DROPS)[Math.floor(Math.random() * (fit.length || DROPS.length))];
};

const entrega = {
    id: 'entrega', after: 'caixa', title: 'Pastel quente', kind: 'entrega', fresh: true,
    giver: { id: 'pastel', name: 'Pastelaria', kinds: ['m3', 'm1'], who: 81, ...walk(-420), yaw: Math.PI },
    stages: [function* (s) {
        s.voice([['Pastelaria', 'Três pedidos na sua mão. Pastel frio volta, hein!']]);
        yield s.enter(null, 'Arrume um *carro* para a entrega.');
        const { car } = s.player;
        const start = car.v.damage;
        for (let i = 0; i < 3; i++) {
            const to = drop(s, 300, 1100);
            s.timer(24 + s.distance(s.player, to) / 11, 'O pastel esfriou.');
            yield s.go(to, `Entrega *${i + 1} de 3*.`, { car: true, r: 6 });
            const bonus = Math.max(0, Math.round(30 * (1 - (car.v.damage - start) * 2)));
            s.game.sound.cash();
            s.game.earn(35 + bonus);
        }
        s.timer(0);
    }]
};

const TRIPS = [
    ['Passageira', 'm1', ['Tô atrasada, mas não precisa me matar.', 'Você sabia que o jardim da orla está no Guinness? Mais de cinco quilômetros.']],
    ['Turista', 'h1', ['Primeira vez em Santos. Os prédios são tortos mesmo ou sou eu?', 'Disseram que são 319 com alguma inclinação. Que loucura.']],
    ['Aposentado', 'h4', ['Vai pela avenida, meu filho. Eu vi bonde passar aqui até 1971.', 'O do Gonzaga voltou a andar uns anos, em 84. Eu fui no primeiro dia.']],
    ['Estudante', 'm2', ['Pode aumentar o rádio.', 'Meu trabalho é sobre a mureta. Desenhada em 1941, art déco. Tem gente que tatua.']]
];
const corrida = {
    id: 'corrida', after: 'leoa', title: 'Corrida por aplicativo', kind: 'entrega', fresh: true,
    giver: { id: 'ponto', name: 'Ponto de corridas', kinds: ['h1', 'h2'], who: 91, ...walk(620), yaw: Math.PI },
    stages: [function* (s) {
        yield s.enter(null, 'Arrume um *carro* de passeio.');
        const [name, kind, lines] = TRIPS[Math.floor(Math.random() * TRIPS.length)];
        const from = drop(s, 90, 500);
        const spot = { x: from.x, z: warpZ(from.x, ZONES.promenade[0] + 0.8) };
        const rider = s.actor({ id: 'rider', name, kinds: [kind], who: Math.floor(Math.random() * 999) }, spot.x, spot.z, Math.PI);
        yield s.go(from, `Busque *${name}*.`, { car: true, r: 6 });
        if (rider) {
            s.game.life.actors.release(rider);
            s.game.sound.door();
        }
        const to = drop(s, 500, 1700);
        const time = 30 + s.distance(s.player, to) / 10;
        const { car } = s.player;
        const before = car.v.damage;
        s.voice(lines.map((text) => [name, text]));
        const t0 = s.game.time;
        yield s.go(to, `Leve *${name}* até o destino.`, { car: true, r: 6 });
        const stars = Math.max(1, 5 - Math.floor((car.v.damage - before) * 12) - (s.game.time - t0 > time ? 1 : 0));
        const fare = Math.round(12 + s.distance(from, to) / 55) + stars * 6;
        s.voice([[name, stars > 4 ? 'Cinco estrelas. Dirige que é uma beleza.' : stars > 2 ? 'Valeu. Quase tranquilo.' : 'Uma estrela, e olhe lá.']]);
        s.game.sound.door();
        s.game.earn(fare);
        yield s.wait(2.5);
    }]
};

export const STORY = [caixa, leoa, embare, sapo, racha, baleia, canhao, retreta, ...SAND, entrega, corrida];
