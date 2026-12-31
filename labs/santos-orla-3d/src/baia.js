/** Sinal na chuva. A canoa, a família e o incidente são fictícios. A história
 * das torres de alinhamento vem da ficha "Faróis e sinais do canal do porto". */
import { spotById } from './catalogo.js';
import { warpZ, shoreline } from './config.js';
import { Bote } from './bote.js';
import { BASE, bearing, drift, launch, navigate, survivors } from './navegacao.js';

const finish = spotById('farois');
export const BAIA = {
    ...BASE, name: 'Sinal na chuva', id: 'baia',
    description: 'Uma canoa virou no Gonzaga. Pilote o bote, resgate Bia e decida se volta por Tião. Bônus por chegar em 2 min. Até R$ 400.'
};
const $ = id => document.getElementById(id);
const set = (id, value) => { const el = $(id); if (el.textContent !== value) el.textContent = value; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Baia {
    constructor(missions) {
        this.m = missions;
        this.app = missions.app;
    }

    get target() {
        if (this.free) return this.app.pinned;
        return this.m.stage === 2 ? BASE : this.crew[this.m.stage];
    }

    get free() { return this.m.stage === 3; }

    start(save) {
        const a = this.app, p = a.player;
        this.crew = survivors();
        this.m.stage = save?.task.stage ?? 0;
        this.count = save?.task.count ?? 0;
        this.elapsed = save?.task.elapsed ?? 0;
        this.delay = save?.task.delay ?? 0;
        this.wait = 0;
        this.craft = launch();
        if (save) {
            Object.assign(this.craft, { x: save.x, z: save.z, yaw: save.task.heading });
            if (this.free) a.pinned = save.target;
        }
        a.world.arrive(this.craft.x);
        a.rig.phase = 'walk';
        if (p.bather && a.outfit) p.wear(a.outfit, false);
        p.reset(this.craft.x, this.craft.z, this.craft.yaw);
        this.view ??= new Bote(a.scene, a.world.parts?.life?.cast);
        this.m.hud.classList.add('driving');
        this.m.panel.hidden = true;
        this.step(.001, {});
        a.syncBikeUi();
        a.rig.pitch = .22;
        a.rig.zoom = 1;
        a.rig.snap(p);
        this.display();
        if (!save || save.task.radio) this.radio();
    }

    talk(name, text, choices) {
        this.m.tape.say(name, text, choices, { name: finish.short, photo: finish.photo, story: BAIA.name });
    }

    radio() {
        const close = () => this.m.tape.close();
        const dock = () => { close(); this.m.stop(); };
        if (this.free) {
            this.talk('Dani · rádio da orla', 'Você está na área de treino, entre o Gonzaga e o Boqueirão. Marque um ponto no mar pelo mapa ou use o rádio para voltar à praia.',
                [['Continuar navegando', close], ['Voltar à areia', dock]]);
        } else if (!this.m.stage) {
            const choices = [['Atender o chamado', close]];
            if (this.elapsed < 1) choices.push(['Só navegar', () => { this.m.stage = 3; close(); }]);
            this.talk('Dani · rádio da orla',
                'É a Bia, do pessoal da canoa! A frente fria pegou ela e o pai no treino. Só vejo um colete amarelo. Siga o sinal, freie perto dela e mantenha o bote parado. A corrente já está levando os dois.', choices);
        } else if (this.m.stage === 1) {
            this.talk('Bia · a bordo',
                'Meu pai foi prático em Santos. Ele me contava que, quando as duas torres do Canal 6 pareciam uma só, o navio estava no rumo certo. Hoje ele sumiu da minha vista. Olha lá, o colete vermelho! A outra equipe já saiu. Dá pra gente chegar antes?',
                [['Buscar Tião', close], ['Chamar a outra equipe e voltar', () => { this.m.stage = 2; close(); }]]);
        } else {
            this.talk(this.count === 2 ? 'Tião · a bordo' : 'Dani · rádio da orla', this.count === 2 ?
                'Essa canoa fui eu que fiz com a Bia. Pode deixar a madeira pro mar. A gente faz outra, nós dois. Volte entre as duas boias do Gonzaga e reduza a velocidade.' :
                'A equipe do canal achou o Tião. Traga a Bia até o Gonzaga. Pare entre as duas boias e eu encontro vocês na areia.',
            [['Voltar ao Gonzaga', close]]);
        }
    }

    step(dt, input) {
        const a = this.app, b = this.craft;
        this.elapsed += dt;
        b.squall = this.free ? 0 : Math.min(.92, .23 + this.elapsed / 65);
        b.current = Math.max(b.squall, a.world.climate.rain);
        this.thrust = Math.abs(input.forward || 0) > .1 && !input.jump;
        drift(this.crew, this.elapsed);
        navigate(b, input, dt, a.time, this.crew, this.free ? 2 : this.count);
        if (b.impact) {
            a.audio.bump(b.impact);
            if (!this.free) {
                this.delay += 5;
                a.ui.toast('Impacto · 5 s de penalidade', 1600);
            }
        }
        this.view.steer(a, b, this.crew, this.count, this.free);
        a.player.drive(b, dt);
        if (Math.abs(b.steer) > .04 && a.player.freeLook <= 0 && Math.abs(b.v) <= .2) a.player.look = b.yaw;
    }

    display() {
        const b = this.craft, t = this.target;
        const d = t && dist(b, t);
        const seconds = Math.max(0, 120 - Math.ceil(this.elapsed + this.delay));
        const timer = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
        const label = this.free ? 'Navegação livre' : 'Sinal na chuva · ' + (this.m.stage + 1) + '/3';
        const hint = !t ? 'Marque o mar no mapa' : this.wait > 0 ? 'Aguarde · ' + Math.min(100, Math.round(this.wait * 100 / 1.45)) + '%' :
            d < 9 ? 'Pare o bote' : d < 29 && Math.abs(b.v) > 3 ? 'Reduza a velocidade' : bearing(b, t) + ' · ' + Math.ceil(d) + ' m';
        set('driveTask', label);
        set('driveGoal', b.edge ? 'Limite · vire o bote' : hint);
        set('drivePlace', t?.name || 'Baía de Santos');
        $('driveLight').hidden = true;
        set('meterCash', this.free ? 'Gonzaga · Boqueirão' : seconds ? 'Bônus · ' + timer : 'A bordo · ' + this.count);
        set('gear', b.v < -.05 ? 'R' : b.v > .05 ? 'D' : 'N');
        set('kmh', String(Math.round(Math.abs(b.v) * 3.6)));
        $('speedBar').style.transform = 'scaleX(' + Math.abs(b.v) / 15 + ')';
    }

    update(dt) {
        this.display();
        const t = this.target;
        if (!t) return;
        const close = dist(this.craft, t) < 9;
        if (this.free) {
            if (close) {
                this.app.ui.toast('Destino alcançado');
                this.app.pinned = this.app.target = null;
            }
            return;
        }
        this.wait = close && !this.thrust && Math.abs(this.craft.v) < 2.2 ? this.wait + dt : 0;
        if (this.wait < 1.45) return;
        this.wait = 0;
        if (this.m.stage < 2) {
            this.count = ++this.m.stage;
            this.app.audio.chime(false);
            this.step(.001, { jump: true });
            this.display();
            this.radio();
            return;
        }
        const bonus = this.elapsed + this.delay <= 120 ? 80 : 0;
        const prize = (this.count === 2 ? 320 : 180) + bonus;
        const settings = this.app.settings;
        settings.baia = { ...settings.baia, [this.count === 2 ? 'familia' : 'equipe']: true };
        this.m.finish(prize);
    }

    stop() {
        const a = this.app;
        this.m.tape.close();
        this.view.hide();
        this.m.hud.classList.remove('driving');
        this.craft = null;
        a.pinned = a.target = null;
        a.world.arrive(BASE.x);
        const z = warpZ(BASE.x, shoreline(BASE.x) - 9);
        const [x, shore] = a.player.space.nearest(BASE.x, z, .45, 8) || [BASE.x, z];
        a.player.root.quaternion.identity();
        a.player.reset(x, shore, Math.PI);
        a.syncBikeUi();
        a.rig.snap(a.player);
        a.input.clear();
        a.actionT = 0;
    }
}
