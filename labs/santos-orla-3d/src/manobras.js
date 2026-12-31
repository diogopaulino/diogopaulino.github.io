/** Placar, som e prêmio do skate. A física e a pontuação ficam em skate.js. */
import { transact } from './caderno.js';

const $ = (id) => document.getElementById(id);

export class Manobras {
    constructor(app) {
        this.app = app;
        this.el = $('combo');
        this.lines = this.el.children;
        this.t = 0;
        this.scrape = 0;
        app.player.skate.onEvent = (type, data = {}) => this[type]?.(data);
        const button = $('trickButton');
        const release = () => { app.input.tricking = false; };
        button.addEventListener('pointerdown', (e) => {
            if (app.paused) return;
            button.setPointerCapture(e.pointerId);
            app.input.tricking = true;
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, release);
        // No skate o pulo sai no toque do dedo, não ao soltar.
        $('jumpButton').addEventListener('pointerdown', () => { if (app.player.skate.on || app.training?.active) app.input.tapJump(); });
    }

    show(title, detail, seconds) {
        this.lines[0].textContent = title;
        this.lines[1].textContent = detail;
        this.el.hidden = false;
        this.t = seconds;
    }

    trick({ name, points, count }) {
        this.el.dataset.state = 'run';
        this.show(name, `${points.toLocaleString('pt-BR')}${count > 1 ? ` × ${count}` : ''}`, 3);
    }

    line({ combo, score, cash }) {
        const { settings } = this.app;
        if (score < 150) { this.el.hidden = true; return; }
        const best = score > (settings.skateBest || 0);
        if (best) settings.skateBest = score;
        this.el.dataset.state = 'done';
        this.show(`${score.toLocaleString('pt-BR')} pontos${best ? ' · melhor linha' : ''}`, combo.slice(-4).join(' + ') + (cash ? ` · + R$ ${cash}` : ''), 3.2);
        if (cash) transact(this.app, 'Linha no Skatepark Chorão', cash);
        else if (best) this.app.saveSettings();
        if (cash || best) this.app.audio.chime(true);
    }

    bail({ lost }) {
        this.app.audio.bump(5);
        this.app.syncBikeUi();
        if (!lost) return;
        this.el.dataset.state = 'bail';
        this.show('Caiu', 'A linha foi embora', 1.8);
    }

    stuck() {
        this.app.audio.bump(1.5);
        this.app.syncBikeUi();
        this.app.ui.setHint('A rodinha afundou na areia. Skate debaixo do braço', 2400);
    }

    pop() { this.app.audio.board('pop'); }
    land({ hard }) { this.app.audio.board('land', hard); }
    push() { this.app.audio.board('push'); }
    catch() { this.app.audio.board('catch'); }
    flip() { this.app.audio.board('flip'); }
    grind() { this.app.audio.board('grind'); }

    slide() { this.rasp(); }

    rasp() {
        if (this.app.time < this.scrape) return;
        this.scrape = this.app.time + 0.07;
        this.app.audio.board('scrape');
    }

    update(dt) {
        const { skate } = this.app.player;
        if (skate.on && skate.grind) this.rasp();
        if (this.el.hidden) return;
        this.t -= dt;
        if (skate.on && skate.combo.length && this.el.dataset.state === 'run') {
            this.t = Math.max(this.t, 0.4);
            const n = skate.combo.length;
            this.lines[1].textContent = `${Math.round(skate.points).toLocaleString('pt-BR')}${n > 1 ? ` × ${n}` : ''}`;
        }
        if (this.t <= 0) this.el.hidden = true;
    }
}
