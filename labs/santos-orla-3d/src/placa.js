/**
 * História de ficção. As referências à Concha, ao casarão e ao Núncio
 * Malzoni vêm das fichas concha, pinacoteca e predios do guia de Santos.
 */
import { spotById } from './catalogo.js';
import { worldGroundY } from './config.js';

const concha = spotById('concha');
const pinacoteca = spotById('pinacoteca');
export const PLATE = {
    id: 'placa', name: 'Placa fria', x: concha.x, z: concha.z,
    description: 'Dois táxis, uma só placa. Despiste a patrulha e encontre a foto que pode inocentar o pai de Dani. R$ 220.'
};

export class Placa {
    constructor(missions) {
        this.m = missions;
        this.app = missions.app;
    }

    start() {
        const a = this.app;
        a.world.arrive(concha.x);
        a.driver.enter(a.driver.traffic.startCar(concha.x));
        if (!a.driver.car) return false;
        a.driver.clock = 0;
        this.target = null;
        this.action = '';
        this.ready = false;
        this.say('Dani · chamada da rádio',
            'Meu pai vive desse táxi há vinte anos. Hoje chamaram ele na delegacia. A câmera da Concha pegou um carro com a placa dele, SAN7O26, às 17h42. Mas ele tava deixando uma encomenda na molduraria da Jô. Se a gente achar uma foto dos dois carros no mesmo minuto…',
            [['Procurar a foto', () => this.m.tape.close()]], concha);
        return true;
    }

    say(who, message, options, place = pinacoteca) {
        this.m.tape.say(who, message, options, { name: place.short, photo: place.photo });
    }

    update() {
        const a = this.app;
        const p = a.player;
        if (!this.m.stage) {
            if (a.driver.car && Math.abs(a.driver.car.v) < .8) {
                this.m.display('Placa fria · 1/3', 'Saia da Concha', 'SAN7O26');
                return;
            }
            this.m.stage = 1;
            a.patrol.state.report(p, 'Placa clonada', 2, 'Central');
        }
        if (a.patrol.active) {
            this.target = p.pickup = null;
            this.action = '';
            this.m.stage = 1;
            this.m.display('Placa fria · 2/3', a.patrol.state.seen ? 'Saia do campo de visão' : 'Fique fora de vista', '★'.repeat(a.patrol.state.level));
            return;
        }
        if (!this.target) {
            this.m.stage = 2;
            this.ready = false;
            this.target = p.pickup = { x: pinacoteca.x, z: pinacoteca.z, name: 'Jô · Pinacoteca' };
            a.driver.clock = 0;
            a.ui.toast('Dani · Jô te espera em frente à Pinacoteca. Procure o casarão branco.', 4400);
        }
        const t = this.target;
        const d = Math.hypot(p.x - t.x, p.z - t.z);
        if (!this.ready && d < 70) {
            [t.x, t.z] = p.space.nearest(t.x, t.z, .6, 8) || [t.x, t.z];
            t.y = worldGroundY(t.x, t.z);
            this.ready = true;
        }
        t.ry = Math.atan2(p.x - t.x, p.z - t.z);
        t.waving = d > 3 && d < 35;
        this.action = d < 6 && !a.driver.car && !p.riding && !p.air ? 'Comparar fotos' : '';
        this.m.display('Placa fria · 3/3', this.action || (d < 12 ? 'Fale com Jô a pé' : t.name), Math.ceil(d) + ' m');
    }

    act() {
        if (!this.action || this.app.patrol.active) return;
        const back = [['Rever as fotos', () => this.act()]];
        this.say('Jô · molduraria do Boqueirão',
            'Eu tava fotografando o Núncio Malzoni, aquele prédio que endireitaram com macacos hidráulicos aqui do lado. Três táxis passaram na frente da lente. A Concha registrou SAN7O26 às 17h42. Qual foto mando pra Dani?',
            [['17h42 · SAN7O62', () => this.say('Jô', 'O horário bate. Dá outra olhada nos dois últimos números.', back), 'troca'],
                ['17h42 · SAN7O26', () => this.reveal(), 'pai'],
                ['18h12 · SAN7O26', () => this.say('Jô', 'Opa, esse aí é o clone! Até a faixa verde o malandro copiou. Em meia hora dava tempo de vir da Concha. Preciso mostrar que o pai da Dani já estava aqui.', back), 'clone']]);
    }

    reveal() {
        this.say('Dani · ao vivo do Gonzaga',
            'Duas câmeras, a mesma placa e quase oitocentos metros de distância no mesmo minuto. O táxi do meu pai já estava no Boqueirão quando o gêmeo passou na Concha. Meu pai já tá na praça de novo. A primeira corrida de hoje é por minha conta!',
            [['Enviar a prova · R$ 220', () => {
                if (this.m.id === 'placa' && this.action && !this.app.patrol.active) this.m.finish(220);
            }]]);
    }

    stop() {
        this.m.tape.close();
        this.target = this.app.player.pickup = null;
        this.action = '';
    }
}
