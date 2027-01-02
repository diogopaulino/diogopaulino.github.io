/**
 * A fita do Canal 3. Personagens e gravação são fictícios. Locais, datas e
 * curiosidades vêm das fichas fonte9, concha, pinacoteca e farois do guia.
 * Cada ramificação tem uma testemunha, um caminho e um desfecho próprios.
 */
import { spotById } from './catalogo.js';
import { worldGroundY } from './config.js';

const visit = (id, who) => {
    const { x, z, short, photo } = spotById(id);
    return { id, x, z, name: short, photo, who };
};
const FOUNTAIN = visit('fonte9', 'Dani');
const SHELL = visit('concha', 'Cris');
const MANSION = visit('pinacoteca', 'Jô');
const LIGHT = visit('farois', 'Duda');
export const TAPE = {
    ...FOUNTAIN, id: 'fita', name: 'A fita do Canal 3',
    description: 'Uma voz sem nome, gravada em 1981. Restaure a fita de uma rádio do Gonzaga e escolha qual pista seguir. Dois finais.'
};

const steps = [
    '“Mãe, hoje eu consegui… consegui falar sem travar.”',
    '“Te desenhei na janela do casarão do café.”',
    '“O pai só volta quando as duas torres viram uma.”'
];
const options = [MANSION, LIGHT];

export class Tape {
    constructor(missions) {
        this.m = missions;
        this.app = missions.app;
        this.el = document.getElementById('tape');
        this.listen = this.el.querySelector('[data-listen]');
        this.listen.onclick = () => {
            const { voice } = this.app.city;
            if (voice.active) this.silence();
            else if (voice.speak(this.el.querySelector('p').textContent, () => this.silence())) {
                this.listen.textContent = 'Parar';
            }
        };
        this.el.querySelector('[data-dismiss]').onclick = () => this.close();
        this.el.addEventListener('cancel', e => { e.preventDefault(); this.close(); });
        this.el.addEventListener('keydown', e => { if (this.el.open) e.stopPropagation(); });
        this.endings = new Set(options.map(p => p.id).filter(id => this.app.settings.tape?.[id]));
    }

    start() {
        this.part = 0;
        this.targetAt(FOUNTAIN);
        const a = this.app;
        a.goTo(this.target.x - 4, this.target.z, Math.PI / 2);
    }

    restore(id, part) {
        this.part = Math.max(0, Math.min(steps.length, part | 0));
        this.targetAt([FOUNTAIN, SHELL, MANSION, LIGHT].find(p => p.id === id) || FOUNTAIN);
    }

    targetAt(place) {
        const p = this.app.player;
        this.target = { ...place };
        if (this.app.driver.car) this.app.driver.clock = 0;
        this.located = false;
        p.pickup = this.target;
        this.m.stage = place === FOUNTAIN ? 0 : place === SHELL ? 1 : 2;
    }

    update() {
        const { player: p, driver } = this.app;
        const t = this.target;
        const d = Math.hypot(t.x - p.x, t.z - p.z);
        // O setor já está carregado a essa distância. Ajuste o encontro para
        // fora de bancos, árvores e outras peças do mobiliário urbano.
        if (d < 70 && !this.located) {
            [t.x, t.z] = p.space.nearest(t.x, t.z, 0.6, 8) || [t.x, t.z];
            t.y = worldGroundY(t.x, t.z);
            this.located = true;
        }
        t.ry = Math.atan2(p.x - t.x, p.z - t.z);
        t.waving = d > 3 && d < 35;
        this.action = d <= 6 && !driver.car ? 'Falar com ' + t.who : '';
        this.m.display('A fita do Canal 3 · ' + (this.m.stage + 1) + '/3',
            this.action || t.name, Math.ceil(d) + ' m');
    }

    silence() {
        if (this.app.city.voice.active) this.app.city.voice.stop();
        this.listen.textContent = 'Ouvir';
    }

    close() {
        this.silence();
        this.el.close();
        this.app.canvas?.focus({ preventScroll: true });
        this.app.input.clear();
        this.app.actionT = 0;
    }

    stop() {
        this.close();
        this.app.player.pickup = null;
    }

    say(speaker, message, answers, place = null) {
        this.silence();
        this.listen.hidden = !this.app.city.voice.voice;
        const el = this.el;
        el.classList.remove('editing');
        el.classList.toggle('plate', !!place);
        el.querySelector('small').textContent = (place ? place.story || 'Placa fria' : 'A fita do Canal 3') + ' · Ficção';
        const t = place || this.target;
        const photo = el.querySelector('img');
        photo.src = t.photo;
        photo.alt = t.name;
        el.querySelector('h2').textContent = speaker;
        el.querySelector('p').textContent = message;
        el.querySelector('figure span').textContent = t.name;
        el.querySelector('fieldset').hidden = true;
        const choices = el.querySelector('[data-answers]');
        choices.replaceChildren();
        for (const [label, action, image] of answers) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            if (image) {
                const thumb = document.createElement('img');
                thumb.src = 'assets/placa/' + image + '.webp';
                thumb.alt = 'Táxi prata de faixa verde, ' + ({ pai: 'visto de trás', troca: 'de lado, em frente à Pinacoteca', clone: 'visto de frente' })[image];
                button.className = 'photo-choice';
                button.prepend(thumb);
            }
            button.onclick = action;
            choices.append(button);
        }
        this.app.input.clear();
        if (!el.open) el.showModal();
        el.scrollTop = 0;
        choices.firstChild.focus({ preventScroll: true });
    }

    act() {
        if (!this.action) return;
        if (!this.m.stage) {
            this.say('Dani · rádio do Gonzaga',
                'Achei uma fita no sebo da Ana Costa. Tem uma criança chamando a mãe, com um eco danado. Na etiqueta, 21 de junho de 1981. A Cris cuidava do som na inauguração de um palco aqui perto. Será que ela lembra?',
                [['Procurar Cris na Concha', () => {
                    this.close();
                    this.targetAt(SHELL);
                    this.app.ui.toast('Siga o radar até o Canal 3. De bike é mais rápido.', 4200);
                }]]);
        } else if (this.m.stage === 1) {
            if (this.part === steps.length) return this.choose();
            this.say('Cris · técnica de som',
                'O palco dá pra avenida. O som batia na fachada dos prédios e voltava até aqui. Naquela estreia, deixei uma menina experimentar o microfone. Olha o estado da fita… Vamos juntar os pedaços?',
                [['Restaurar a gravação', () => this.repair()]]);
        } else this.interview();
    }

    repair() {
        const i = this.part;
        const panel = this.el.querySelector('fieldset');
        const knob = panel.querySelector('input');
        const goal = [69, 23, 82][i];
        const error = () => Math.abs(Number(knob.value) - goal);
        this.say('Emenda ' + (i + 1) + ' de 3',
            i ? steps.slice(0, i).join(' ') : 'Deslize a faixa até alinhar as duas marcas. Cada emenda recupera uma frase.',
            [['Unir os trechos', () => {
                if (error() > 3) {
                    panel.querySelector('output').textContent = 'Ainda há ruído. Ajuste um pouco mais.';
                    knob.focus();
                    return;
                }
                this.app.audio.chime();
                if (++this.part < steps.length) this.repair();
                else this.choose();
            }]]);
        this.el.classList.add('editing');
        panel.hidden = false;
        panel.style.setProperty('--mark', goal + '%');
        knob.value = 50;
        knob.oninput = () => {
            const ready = error() <= 3;
            this.el.style.setProperty('--wheel', Number(knob.value) * 8 + 'deg');
            panel.classList.toggle('aligned', ready);
            panel.querySelector('output').textContent = ready ? 'Sinal limpo · pode unir' :
                (Number(knob.value) < goal ? 'Ajuste para a direita →' : '← Ajuste para a esquerda');
        };
        knob.oninput();
        knob.focus({ preventScroll: true });
    }

    choose() {
        this.say('Lado B · 21 de junho de 1981', steps.join(' ') + ' Quem pode reconhecer essa voz?',
            options.map((place, i) => [
                (i ? 'Ir de carro ao Canal 6' : 'Investigar a Pinacoteca') + (this.endings.has(place.id) ? ' ✓' : ''),
                () => {
                    this.close();
                    if (place === LIGHT) {
                        const a = this.app;
                        a.driver.enter(a.driver.traffic.startCar(a.player.x, 1));
                    }
                    this.targetAt(place);
                    this.app.ui.setHint('');
                    this.app.ui.toast(this.app.driver.car ? 'Pare perto do Canal 6 e desça para falar com Duda' : 'Jô espera em frente ao casarão branco', 4000);
                }
            ]));
    }

    interview() {
        const harbor = this.target.id === LIGHT.id;
        const right = () => this.reveal(harbor);
        const hint = () => this.say('Dani · pelo rádio', harbor
            ? 'Não era uma questão de hora. Tinha uma torre na areia e outra no mar. Volta na última frase da fita.'
            : 'Cris disse que a menina olhava para o outro lado da avenida. E o que tem no papel é um lugar onde se morava.',
        [['Ouvir a pista de novo', () => this.interview()]]);
        if (harbor) this.say('Duda · filho de prático',
            'Todo mundo aqui no Seis cresceu vendo a torre no mar. Meu pai levava os navios pela entrada do porto. “Quando as duas torres viram uma…” O que a menina viu da praia?',
            [['O farol apagou ao amanhecer', hint], ['O navio entrou no alinhamento', right]]);
        else this.say('Jô · molduraria do Boqueirão',
            'Essa menina vinha esperar a mãe no meu balcão. Guardei dois desenhos sem nome. Na fita, ela diz “Te desenhei na janela do casarão do café”. Qual deles você quer ver?',
            [['A casa branca da orla', right], ['O hotel do Gonzaga', hint]]);
    }

    reveal(harbor) {
        const bonus = !this.endings.has(this.target.id) && this.endings.size === 1;
        const reward = (harbor ? 260 : 160) + (bonus ? 100 : 0);
        this.say(harbor ? 'Final · Rumo de casa' : 'Final · A janela',
            (harbor
                ? 'Era minha irmã, Lúcia. As torres alinhadas davam o rumo pro navio do pai. Ela decorou o caminho e foi contar pra mãe no microfone. Hoje a filha dela apresenta um programa no Gonzaga. Você veio a pedido da Dani, né?'
                : 'A casa de 1900 virou a Pinacoteca. Atrás do desenho está escrito “Lúcia, pra mãe, 1981”. Mandei a foto pra Dani. Ela respondeu chorando. A mãe dela sempre disse que nunca teve coragem de falar no rádio.') +
                (bonus ? ' Com as duas versões, Dani fechou a reportagem de família. Bônus de R$ 100.' : ''),
            [['Entregar a fita a Dani · R$ ' + reward, () => {
                this.endings.add(this.target.id);
                const a = this.app;
                a.settings.tape = { ...a.settings.tape, [this.target.id]: true };
                this.m.finish(reward);
            }]]);
    }
}
