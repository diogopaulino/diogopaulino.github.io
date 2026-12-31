/**
 * "Areia quente": a segunda linha de missões, depois do capítulo 2. Nando aluga cadeira na praia e o irmão, Caio,
 * guardou o isopor errado para a turma do Brandão. Tudo inventado: pessoas, pontos e a venda na areia.
 *
 * Escolhas em `flags`: `caio` (o dinheiro foi para ele ir embora) e o destino dos pontos (pontos.js).
 */
import { warpZ, ZONES } from './config.js';
import { kerb } from './missoes.js';
import { parkNear, goons } from './historia.js';

const sand = (x, zc = 70) => ({ x, z: warpZ(x, zc) });
const walk = (x) => ({ x, z: warpZ(x, (ZONES.promenade[0] + ZONES.promenade[1]) / 2) });
const NANDO = { id: 'nando', name: 'Nando', kinds: ['h2', 'h1'], who: 111, ...walk(-690), yaw: Math.PI };
const CAIO = { id: 'caio', name: 'Caio', kinds: ['h1', 'h7'], who: 123 };
const MARRETA = 'Marreta';

const isopor = {
    id: 'isopor', after: 'leoa', line: 'Areia quente', once: true, kind: 'areia', title: 'O isopor errado', giver: NANDO, pay: 160,
    stages: [
        function* (s) {
            const nando = s.actor(NANDO, NANDO.x, NANDO.z, NANDO.yaw);
            yield s.talk(nando, [
                ['Nando', 'Você que resolveu o rolo da Dona Nair? Então me escuta.'],
                ['Nando', 'Meu irmão Caio tem dezenove anos e guarda cadeira comigo. Pagaram pra ele tomar conta de um isopor. Não era sorvete.'],
                ['Você', 'Da turma do Brandão?'],
                ['Nando', 'Eles vendem na areia, em três pontos. O Caio se assustou, enterrou o isopor e sumiu. Se acharem antes, a conta é dele.']
            ]);
            yield s.search(sand(-820, 92), 'Ache o *isopor* enterrado na areia.', { area: 60, reach: 4, label: 'Desenterrar', hints: ['fica entre as barracas e a água.', 'o Caio marcou com um chinelo.'] });
        },
        function* (s) {
            const gang = s.gang(3, { x: s.player.x + 16, z: s.player.z - 6 }, { guns: 0, hostile: true });
            s.voice([['Capanga', 'Olha quem achou pra gente. Larga o isopor.'], ['Você', 'Vem buscar.']]);
            s.game.panel.help('|X| ou o botão do punho soca. |1| a |4| trocam de arma.', 6000);
            yield s.fight(gang, 'Derrube a *turma*.');
        },
        function* (s) {
            const p = walk(-560);
            const caio = s.actor(CAIO, p.x, p.z, Math.PI);
            yield s.go(p, 'Encontre o *Caio* no calçadão.', { foot: true, r: 3 });
            yield s.talk(caio, [
                ['Caio', 'Eu achei que era gelo e cerveja. Juro.'],
                ['Você', 'Tinha dinheiro no fundo. Dá pra você sumir por um tempo.'],
                ['Caio', 'Ou dá pra você. Foi você que apanhou por mim.']
            ]);
            const kept = yield s.choose('O que fazer com o dinheiro do isopor?', ['Dar para o Caio ir para a casa da tia', 'Ficar com ele · R$ 400']);
            s.flags.caio = kept === 0;
            if (kept) s.game.earn(400);
            yield s.talk(caio, kept ? [['Caio', 'Justo. Fico por aqui, então. De olho aberto.']] : [['Caio', 'Pego a balsa ainda hoje. Fala pro Nando que eu volto.']]);
        }
    ]
};

const fornecedor = {
    id: 'fornecedor', after: 'isopor', line: 'Areia quente', once: true, kind: 'areia', title: 'Atrás do fornecedor', giver: NANDO, pay: 320,
    stages: [
        function* (s) {
            const nando = s.actor(NANDO, NANDO.x, NANDO.z, NANDO.yaw);
            yield s.talk(nando, [
                ['Nando', 'Toda tarde passa um carro cinza e abastece os três pontos. Quem dirige é o contador deles.'],
                ['Nando', 'Segue de longe. Onde ele parar é onde fica o caderno com os nomes.']
            ]);
            yield s.enter(null, 'Arrume um *carro* discreto.');
        },
        function* (s) {
            if (!s.player.car) yield s.enter(null, 'Arrume um *carro* discreto.');
            const p = s.lane(s.player.x + 60, 1);
            const car = s.car(1, p.x, p.z, 1, { tint: 0x7c8288, crew: 1 });
            const van = s.drive(car, { speed: 12.5, to: kerb(620), polite: true });
            s.voice([['Você', 'É esse. Nem perto demais, nem longe demais.']]);
            yield s.tail(van, 'Siga o *carro cinza* sem ser visto.', { min: 18, max: 140 });
        },
        function* (s) {
            const at = sand(650, 66);
            const gang = s.gang(4, at, { guns: 1 });
            yield s.go({ x: at.x, z: warpZ(at.x, ZONES.promenade[1]) }, 'Desça até a *areia*.', { r: 9, foot: true });
            s.voice([['Você', 'Quatro. Um deles armado. O caderno está com o de trás.']]);
            yield s.fight(gang, 'Derrube a *turma* e pegue o caderno.');
            yield s.search(at, 'Pegue o *caderno*.', { area: 8, reach: 6, label: 'Pegar o caderno' });
            s.voice([['Você', 'Datas, valores e um carro que recolhe tudo na sexta. Um blindado.']]);
            if (s.game.police.level) yield s.shake();
            yield s.wait(4);
        }
    ]
};

const blindado = {
    id: 'blindado', after: 'fornecedor', line: 'Areia quente', once: true, kind: 'areia', title: 'O blindado', giver: NANDO, pay: 0,
    stages: [
        function* (s) {
            const nando = s.actor(NANDO, NANDO.x, NANDO.z, NANDO.yaw);
            yield s.talk(nando, [
                ['Nando', 'O caderno batia. Hoje o blindado recolhe a semana inteira dos três pontos.'],
                ['Você', 'Assalto na avenida, no meio do dia.'],
                ['Nando', 'Eles não vão dar queixa. Mas a Guarda não sabe de quem é o dinheiro, então corre.'],
                ['Nando', 'Tenho um carro pesado parado ali. Bate atrás, no eixo, que ele roda.']
            ]);
            const car = parkNear(s, NANDO.x + 12, 2, { tint: 0x2f3a33 });
            Object.assign(car.v, { power: 165e3, top: 52 });
            yield s.enter(car, 'Entre no *carro do Nando*.');
        },
        function* (s) {
            const p = s.lane(s.player.x - 140, 1);
            const car = s.car(2, p.x, p.z, 1, { tint: 0x3a3d40, crew: 1 });
            Object.assign(car.v, { power: 190e3, top: 44, tough: 0.55, mass: 2600 });
            const van = s.drive(car, { speed: 21, to: kerb(1750) });
            const guard = goons(s, 1, { speed: 25, ram: true });
            yield s.ram(van, 'Pare o *blindado*.', { hits: 0.75, max: 420, far: 'O blindado escapou com o dinheiro.' });
            for (const g of guard) g.pilot.done = true;
            s.game.police.crime('assalto', car.v.x, car.v.z);
            const gang = s.gang(2, { x: car.v.x, z: car.v.z + 4 }, { guns: 2, hostile: true });
            yield s.fight(gang, 'Os seguranças desceram. *Derrube os dois*.');
            yield s.go({ x: car.v.x, z: car.v.z }, 'Pegue os *malotes*.', { r: 4.5 });
            s.game.earn(1800, 'Malotes');
        },
        function* (s) {
            if (s.game.police.level < 3) s.game.police.set(3);
            s.voice([['Nando', 'Tá no rádio da Guarda inteira! Sai da avenida, entra nos bairros!']]);
            yield s.shake('Despiste a *Guarda* com o dinheiro.');
            yield s.go(kerb(NANDO.x), 'Leve a parte do *Nando*.', { r: 6 });
            s.game.earn(-600);
            s.voice([['Nando', 'Seiscentos cobrem as cadeiras que eles quebraram. O resto é seu.'], ['Nando', 'Agora o Marreta sabe seu nome. Hoje à noite ele vai estar na areia.']]);
            yield s.wait(7);
        }
    ]
};

const dono = {
    id: 'dono', after: 'blindado', line: 'Areia quente', once: true, kind: 'areia', title: 'Dono da areia', giver: NANDO, pay: 0,
    stages: [
        function* (s) {
            const nando = s.actor(NANDO, NANDO.x, NANDO.z, NANDO.yaw);
            s.game.setNight();
            yield s.talk(nando, [
                ['Nando', 'Sem o dinheiro da semana, metade da turma não apareceu. É hoje ou nunca.'],
                ['Nando', 'Limpa os três pontos. O Marreta vai pro último, ele não larga o osso.'],
                ['Você', 'E depois?'],
                ['Nando', 'Depois a areia fica sem dono. Ou com dono novo. Isso é com você.']
            ]);
        },
        ...[0, 1].map((i) => function* (s) {
            const p = s.game.turf.points[i ? 0 : 1];
            yield s.go({ x: p.x, z: warpZ(p.x, ZONES.promenade[0] + 2) }, `Vá até o *${p.name}*.`, { r: 12 });
            yield s.fight(s.gang(3 + i, p, { guns: 1 + i, hostile: true }), 'Limpe o *ponto*.');
            s.game.panel.splash(`${2 - i > 1 ? 'Faltam dois' : 'Falta um'}`, '', 'plain', 1800);
        }),
        function* (s) {
            const p = s.game.turf.points[2];
            yield s.go({ x: p.x, z: warpZ(p.x, ZONES.promenade[0] + 2) }, `O último: *${p.name}*.`, { r: 12 });
            const gang = s.gang(4, p, { guns: 2, hostile: true, boss: 320 });
            s.voice([[MARRETA, 'Cadeira de praia, isopor, sorvete. Eu mando em tudo que fica de pé nesta areia.'], ['Você', 'Então senta.']]);
            yield s.fight(gang, 'Derrube o *Marreta* e a turma dele.');
        },
        function* (s) {
            const { turf } = s.game;
            const p = turf.points[2];
            yield s.go(p, 'Vá até o *isopor*.', { r: 4, foot: true });
            const n = yield s.choose('Os três pontos estão na sua mão.', ['Fechar tudo e chamar a Guarda', 'Ficar com a areia']);
            for (const q of turf.points) turf.claim(q, n ? 'meu' : 'fechado');
            if (n) {
                s.voice([['Nando', 'Então é isso. Trocou o nome na porta e só.'], ['Você', 'Pelo menos ninguém mais usa o seu irmão.']]);
                yield s.wait(6);
                s.game.panel.help('Os três pontos rendem para você. O caixa fica em cada isopor.', 7000);
            } else {
                s.game.police.clear();
                s.game.earn(1500, 'Recompensa');
                s.voice([[s.flags.caio ? 'Caio' : 'Nando', s.flags.caio ? 'Voltei na primeira balsa. Bota cadeira, que amanhã dá sol.' : 'Amanhã eu abro cedo. Cadeira por minha conta, a vida inteira.'], ['Você', 'Guarda-sol também?'], ['Nando', 'Aí é dez reais.']]);
                yield s.wait(8);
            }
        }
    ]
};

export const SAND = [isopor, fornecedor, blindado, dono];
