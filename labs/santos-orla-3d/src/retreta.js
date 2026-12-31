/**
 * A Retreta do Canal. Trama e personagens são inventados. O que as charadas
 * usam é da cidade e vem das fichas do guia: a banda no barco iluminado de 27
 * de agosto de 1907 (canais), a onça chamada de leoa por décadas (onca), os
 * sapinhos músicos dos anos 1950 (fonte-sapo), os canhões do Forte Augusto
 * largados na areia (canhao) e a Concha Acústica de 1981 (concha).
 *
 * Etapas: 0 Nair · 1 onça · 2 fuga a pé · 3 sapo · 4 despiste · 5 canhão ·
 *   6 levar à Concha · 7 vender ao Brandão.
 * Charada: nada aparece no radar. Aos 45 s vem uma dica, aos 100 s o lugar é
 *   marcado. Procurar no ponto errado não custa nada.
 * Entrega: 330 s de jogo para 3,3 km. Chegar depois ainda vale, por menos.
 * O capítulo atual fica em `settings.retreta.stage`: a missão recomeça dele.
 */
import { SPOTS, spotById } from './catalogo.js';
import { worldGroundY } from './config.js';
import { Fuga, openRun } from './fuga.js';

const HINT = 45, MARK = 100, SHOW = 330;
const NAME = 'A Retreta do Canal';
const canal = spotById('canais');
export const LAST = 7;
export const RETRETA = {
    id: 'retreta', name: NAME, x: canal.x, z: canal.z,
    description: 'Uma partitura de 1907, rasgada em três e escondida na orla. Decifre as charadas, corra atrás de quem a roubou e decida quem fica com ela. Dois finais.'
};

const CLUES = {
    1: {
        id: 'onca', text: '“A leoa que nunca foi leoa”', hint: 'Dani · Tem um par de bichos de pedra no jardim, a caminho do Gonzaga. Um é leão mesmo.',
        wrong: { leao: 'Esse é leão de verdade. A do lado é que enganou todo mundo.' }
    },
    3: {
        id: 'fonte-sapo', text: '“A banda que mora na água”', hint: 'Dani · Nos anos 50 puseram uns sapinhos tocando instrumentos numa fonte lá na Aparecida.',
        wrong: { concha: 'Aqui tem palco, mas não tem água.', fonte9: 'Água tem. Banda, não.' }
    },
    5: {
        id: 'canhao', text: '“A boca de fogo largada na areia”', hint: 'Dani · Boca de fogo é canhão! O Forte Augusto ficava na Ponta da Praia.',
        wrong: { deck: 'Só pescador e robalo por aqui.', museuPesca: 'É por aqui. Procure do lado de fora.' }
    }
};
// De onde se retoma cada capítulo.
const FROM = ['canais', 'canais', 'onca', 'onca', 'fonte-sapo', 'fonte-sapo', 'canhao', 'canhao'];

export class Retreta {
    constructor(m) {
        this.m = m;
        this.app = m.app;
    }

    get saved() {
        const { stage } = this.app.settings.retreta ?? {};
        return Number.isInteger(stage) && stage > 0 && stage <= LAST ? stage : 0;
    }

    /** Antes de a missão valer: `goTo` encerra a que estiver aberta. */
    arrive() {
        const from = spotById(FROM[this.saved]);
        this.app.goTo(from.x - 4, from.z, Math.PI / 2);
    }

    start() { this.go(this.saved, true); }

    restore(stage, elapsed) {
        this.go(Math.max(0, Math.min(LAST, stage | 0)));
        this.m.elapsed = elapsed || 0;
    }

    /** `ride`: na entrega, deixa o jogador ao volante. */
    go(stage, ride = false) {
        const a = this.app, m = this.m;
        m.stage = stage;
        m.elapsed = this.clock = 0;
        this.hinted = this.placed = false;
        this.chase = this.target = a.player.pickup = null;
        this.action = '';
        a.actionT = 0;
        a.settings.retreta = { ...a.settings.retreta, stage: stage === 4 ? 5 : stage };
        a.saveSettings();
        if (!stage) this.meet('canais', 'Nair');
        if (stage === 2) {
            const dir = openRun(a.player.x) || 1;
            this.chase = new Fuga(a, { who: 'Capanga', name: 'Homem do tubo' }, dir, 12);
            this.target = this.chase.actor;
        }
        if (stage === 6) {
            this.meet('concha', 'Cris');
            if (ride && !a.driver.car) a.driver.enter(a.driver.traffic.startCar(a.player.x, -1));
        }
        if (stage === 7) this.meet('deck', 'Brandão');
        if (a.driver.car) a.driver.clock = 0;
    }

    meet(id, who) {
        const { x, z, short } = spotById(id);
        this.target = this.app.player.pickup = { x, z, who, name: who + ' · ' + short };
    }

    update(dt) {
        const a = this.app, m = this.m, p = a.player;
        const title = NAME + ' · ' + (Math.min(m.stage, 6) + 1) + '/7';
        const stars = a.patrol.active ? '★'.repeat(a.patrol.state.level) : '';
        this.clock += dt;
        this.action = '';
        const foot = !p.vehicle && !p.riding && !p.air;
        if (m.stage === 2) {
            const end = this.chase.update(dt);
            const d = Math.hypot(this.target.x - p.x, this.target.z - p.z);
            if (end === 'pego') return this.recover();
            if (end) {
                // Não se perde a história por uma corrida: ele para e a perseguição recomeça.
                a.ui.toast('Ele parou para respirar. Vá atrás!', 2400);
                this.go(2);
                return;
            }
            m.display(title, this.chase.down ? 'Pegue o tubo' : foot ? 'Alcance o homem do tubo' : 'Desça e alcance o homem', Math.ceil(d) + ' m');
            return;
        }
        if (stars && m.stage !== 6) {
            m.display(title, a.patrol.state.seen ? 'Saia da vista da patrulha' : 'Fique fora de vista', stars);
            return;
        }
        if (m.stage === 4) {
            this.go(5);
            a.audio.chime();
            a.ui.toast('Você sumiu do radar. A folha diz: ' + CLUES[5].text, 5200);
            return;
        }
        const clue = CLUES[m.stage];
        if (clue) return this.search(clue, title, foot);
        const t = this.target;
        const d = Math.hypot(t.x - p.x, t.z - p.z);
        if (!this.placed && d < 70) {
            [t.x, t.z] = p.space.nearest(t.x, t.z, 0.6, 8) || [t.x, t.z];
            t.y = worldGroundY(t.x, t.z);
            this.placed = true;
        }
        t.ry = Math.atan2(p.x - t.x, p.z - t.z);
        t.waving = d > 3 && d < 35;
        if (d < 6 && foot && !stars) this.action = m.stage === 6 ? 'Entregar a partitura' : 'Falar com ' + t.who;
        let clock = Math.ceil(d) + ' m';
        if (m.stage === 6) {
            m.elapsed += dt;
            const left = Math.max(0, Math.ceil(SHOW - m.elapsed));
            clock = left ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : 'Atrasado';
        }
        m.display(title, this.action || (stars && d < 40 ? 'Despiste a patrulha ' + stars : d < 12 && !foot ? 'Desça para falar' : t.name), clock);
    }

    search(clue, title, foot) {
        const a = this.app, p = a.player;
        const place = spotById(clue.id);
        if (!this.hinted && this.clock >= HINT) {
            this.hinted = true;
            a.ui.toast(clue.hint, 6500);
        }
        if (!this.target && this.clock >= MARK) {
            this.target = { x: place.x, z: place.z, name: place.short };
            if (a.driver.car) a.driver.clock = 0;
        }
        this.near = foot ? SPOTS.find(s => Math.min(Math.hypot(s.lx - p.x, s.lz - p.z), Math.hypot(s.x - p.x, s.z - p.z)) < 6.5) : null;
        // Dois pontos do guia podem dividir o mesmo canteiro. O certo tem preferência.
        if (foot && Math.min(Math.hypot(place.lx - p.x, place.lz - p.z), Math.hypot(place.x - p.x, place.z - p.z)) < 9) this.near = place;
        this.action = this.near ? 'Procurar aqui' : '';
        const wait = Math.ceil((this.hinted ? MARK : HINT) - this.clock);
        this.m.display(title, clue.text, this.target ? Math.ceil(Math.hypot(place.x - p.x, place.z - p.z)) + ' m' : 'Dica ' + wait + ' s');
    }

    say(id, speaker, text, options) {
        const { short, photo } = spotById(id);
        this.m.tape.say(speaker, text, options, { name: short, photo, story: NAME });
    }

    next(stage, ride) {
        this.m.tape.close();
        this.go(stage, ride);
    }

    act() {
        if (!this.action) return;
        const a = this.app, m = this.m;
        const clue = CLUES[m.stage];
        if (clue && this.near?.id !== clue.id) {
            a.ui.toast(clue.wrong[this.near.id] || 'Nada aqui. A charada fala de outro lugar.', 2600);
            return;
        }
        if (m.stage === 0) this.say('canais', 'Nair · neta de músico',
            'Meu avô Anselmo tocava bombardino no barco iluminado, na festa do primeiro canal, em agosto de 1907. Reformaram meu quiosque e achei a lata dele debaixo do piso. Tem o começo da música e um bilhete: “Pergunte à leoa que nunca foi leoa”. Um tal de Brandão já me ofereceu dinheiro demais por papel velho.',
            [['Procurar o resto da música', () => this.next(1)]]);
        else if (m.stage === 1) this.say('onca', 'Atrás da base',
            'Passou décadas sendo chamada de leoa, até um veterinário medir a cauda em 2008: é uma onça. Preso na pedra, um tubo de latão com a segunda folha. Você mal lê o verso, “A banda que mora na água”, e um homem arranca o tubo da sua mão.',
            [['Correr atrás dele', () => this.next(2)]]);
        else if (m.stage === 3) this.say('fonte-sapo', 'Fonte do Sapo',
            'Alunos do Escolástica Rosa esculpiram a fonte de 1943. A banda de sapinhos veio nos anos 50, e Anselmo ainda estava aqui para esconder a terceira folha atrás dela. No rádio, uma voz: “Atenção, furto de documento histórico na Aparecida”. Brandão ligou para a polícia.',
            [['Sumir daqui', () => {
                this.next(4);
                a.patrol.state.report(a.player, 'Denúncia de Brandão', 2, 'Central');
            }]]);
        else if (m.stage === 5) this.choose();
        else if (m.stage === 6) this.concert();
        else this.sell();
    }

    recover() {
        this.target.waving = false;
        this.say('onca', 'Homem do tubo',
            'Calma, calma! Foi o doutor Brandão que mandou. Ele coleciona o que não sabe tocar. Toma o tubo, que eu nem gosto de música. Só não conta pra ninguém que você me pegou na corrida.',
            [['Ler o verso da folha', () => {
                this.next(3);
                this.app.ui.toast(CLUES[3].text + ' · a pé é longe, arrume um carro ou uma bike', 5200);
            }]]);
    }

    choose() {
        const { concha, cofre } = this.app.settings.retreta;
        this.say('canhao', 'Nair · pelo telefone',
            'Você achou o fim da música! O forte virou ruína, os canhões ficaram anos na areia, e meu avô enfiou a última folha num deles. A Cris segura o som da Concha por cinco minutos e meio. E o Brandão acabou de ligar: paga R$ 500, na mão, no Deck do Pescador. Quem correu foi você. Decide.',
            [['Levar para a Concha' + (concha ? ' ✓' : ''), () => {
                this.next(6, true);
                this.app.ui.toast('Cris · A plateia já está na calçada. Vem!', 3600);
            }], ['Vender ao Brandão · R$ 500' + (cofre ? ' ✓' : ''), () => this.next(7)]]);
    }

    end(name, reward) {
        const a = this.app;
        if (this.m.id !== 'retreta') return;
        a.settings.retreta = { ...a.settings.retreta, stage: 0, [name]: true };
        this.m.finish(reward);
        if (name === 'concha') a.audio.concert();
    }

    concert() {
        const late = this.m.elapsed >= SHOW;
        const prize = late ? 240 : 380;
        this.say('concha', 'Cris · Concha Acústica', (late ?
            'Você demorou, metade da plateia foi embora. A outra metade sentou no chão. ' :
            'Chegou na hora! ') + 'A última vez que tocaram isso foi num barco, no canal, em 1907. O palco dá para a avenida, o som bate nos prédios e volta. Hoje os vizinhos vão reclamar com gosto. Nair está na primeira fila.',
        [['Ouvir a retreta · R$ ' + prize, () => this.end('concha', prize)]]);
    }

    sell() {
        this.say('deck', 'Brandão · colecionador',
            'Sábia decisão. Vai para um cofre climatizado, onde ninguém estraga. Nem escuta. O dinheiro está contado. Ah, a senhora do quiosque ligou. Disse que esperou até meia-noite e que não guarda mágoa de quem corre atrás.',
            [['Entregar a partitura · R$ 500', () => this.end('cofre', 500)]]);
    }

    stop() {
        this.m.tape.close();
        this.chase = this.target = this.app.player.pickup = null;
        this.action = '';
    }
}
