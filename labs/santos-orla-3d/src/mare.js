/**
 * Trama fictícia. As duas barracas só existem durante esta história.
 * O jogo não associa locais ou pessoas reais à venda de drogas.
 */
import { spotById } from './catalogo.js';
import { warpZ, worldGroundY } from './config.js';

function point(name, x, cz, who) {
    const z = warpZ(x, cz);
    return { name, x, z, y: worldGroundY(x, z), who };
}
const LIA = point('Lia · quadra de areia', -1300, 87, 'Lia');
const BLUE = point('Barraca azul', -1260, 83.6, 'Beto');
const YELLOW = point('Barraca amarela', -1030, 86.6, 'Nina');
const END = point('Lia · perto da Concha', -935, 65, 'Lia');
export const MARE = { ...LIA, id: 'mare', name: 'Maré de vidro',
    description: 'Dois pontos de venda de drogas na areia. Descubra por que sumiu o caixa do torneio de tamboréu. Duas escolhas, dois finais. Ficção.' };

export class Mare {
    constructor(m) {
        this.m = m;
        this.app = m.app;
    }

    start() {
        this.app.goTo(LIA.x - 4, LIA.z, Math.PI / 2);
        this.take = false;
        this.go(0);
    }

    go(stage) {
        const a = this.app;
        this.m.stage = stage;
        this.action = '';
        this.listen = 0;
        this.target = a.player.pickup = { ...[LIA, BLUE, YELLOW, END][stage] };
        a.actionT = 0;
        a.aim.clear();
    }

    update(dt) {
        const a = this.app;
        const p = a.player, t = this.target;
        const d = Math.hypot(p.x - t.x, p.z - t.z);
        const stage = this.m.stage;
        t.ry = Math.atan2(p.x - t.x, p.z - t.z);
        t.waving = t.who === 'Lia' && d > 4 && d < 35;
        let goal = t.name, detail = Math.ceil(d) + ' m';
        this.action = '';
        if (a.patrol.active) goal = 'Despiste a patrulha';
        else if (p.riding) goal = 'Desça da bike';
        else if (stage === 1) {
            // A voz se perde no vento de longe. De perto, Beto se cala.
            const facing = (t.x - p.x) * Math.sin(p.look) + (t.z - p.z) * Math.cos(p.look) > d * .7;
            const quiet = p.speed < 1 && !a.actionKit?.armed;
            const good = facing && quiet && d >= 9 && d <= 20;
            this.listen = good ? Math.min(4, this.listen + dt) : Math.max(0, this.listen - dt * 1.8);
            goal = d > 20 ? 'Chegue a 20 m da azul' : d < 9 ? 'Beto te viu! Recue' :
                !quiet ? 'Pare e guarde a arma' : !facing ? 'Olhe para a azul' : 'Ouvindo a conversa';
            if (good) detail = Math.ceil(this.listen * 25) + '%';
            if (this.listen >= 4) {
                a.audio.chime();
                this.go(2);
                a.ui.toast('Beto · A Nina tá com o caixa! Manda ela me esperar na barraca amarela.', 5500);
                return;
            }
        } else if (d < 6 && !p.air) {
            this.action = 'Falar com ' + t.who;
            goal = this.action;
        }
        this.m.display('Maré de vidro · ' + (stage + 1) + '/4', goal, detail);
    }

    act() {
        if (!this.action || this.app.patrol.active) return;
        const m = this.m;
        const close = () => m.tape.close();
        const advance = i => { close(); this.go(i); };
        const say = (name, text, answers) => m.tape.say(name, text, answers,
            { name: this.target.name, photo: spotById(m.stage === 3 ? 'concha' : 'jardins').photo, story: MARE.name });
        if (!m.stage) {
            say('Lia · professora de tamboréu',
                'Meu pai jogava debaixo de chuva aqui no Gonzaga. Hoje é a primeira final sem ele. O Beto sumiu com o dinheiro do torneio. Foi atrás da irmã em uma das duas barracas que vendem droga na areia. Ouvi a voz dele perto da azul. Consegue escutar o que ele tá dizendo?',
                [['Procurar Beto', () => advance(1)]]);
        } else if (m.stage === 2) {
            say('Nina · irmã de Beto',
                'Meu irmão usou o caixa pra pagar minha dívida. Arrumei o dinheiro pra devolver. Mas se eu sair da barraca com essa bolsa, vão me seguir. Você escolhe. A gente chama a Lia ou você toma a bolsa e vai embora?',
                [['Chamar Lia e proteger Nina', () => advance(3)],
                    ['Assaltar a barraca', () => {
                        this.take = true;
                        advance(3);
                        this.app.world.parts.life.startle(this.app.player.x, this.app.player.z);
                        this.app.patrol.state.report(this.app.player, 'Assalto na praia', 2, 'Testemunha');
                    }]]);
        } else if (m.stage === 3) {
            const prize = this.take ? 140 : 260;
            say('Lia · perto da Concha', this.take ?
                'O Beto me contou. Você pegou a bolsa e largou a Nina sozinha. A turma fez uma vaquinha pra salvar o torneio. Amanhã a gente resolve o resto.' :
                'A Nina veio comigo até a rádio da Dani. O dinheiro voltou e a nossa final vai acontecer. A turma separou a verba de apoio pra você. Hoje eu jogo com a raquete do meu pai.',
            [[(this.take ? 'Ficar com a bolsa' : 'Receber a recompensa') + ' · R$ ' + prize, () => {
                if (m.id !== 'mare' || m.stage !== 3) return;
                const s = this.app.settings;
                s.mare = { ...s.mare, [this.take ? 'bolsa' : 'torneio']: true };
                m.finish(prize);
            }]]);
        }
    }

    stop() {
        this.m.tape.close();
        this.target = this.app.player.pickup = null;
        this.action = '';
    }
}
