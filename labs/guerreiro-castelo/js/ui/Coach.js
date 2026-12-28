/**
 * Primeira aula, no convés e só no modo Fácil: três dicas curtas, uma de cada vez, que somem
 * quando a criança faz o que pedem.
 *   walk  andar 1,2 m · go  chegar perto do objetivo · use  apertar o botão de ação
 * A voz lê cada dica. Feita uma vez, não volta (fica nas configurações salvas).
 */
const STEPS = {
    walk: { touch: 'Arraste o dedo para andar', desk: 'Ande com as setas do teclado' },
    go: { touch: 'Toque no brilho dourado: Dico vai sozinho', desk: 'Clique no brilho dourado: Dico vai sozinho' },
    use: { touch: 'Agora aperte o botão grande!', desk: 'Agora aperte Espaço!' }
};

export class Coach {
    constructor(game, done = false) {
        this.game = game;
        this.done = Boolean(done);
        this.el = document.getElementById('coach');
        this.text = document.getElementById('coachText');
        this.step = null;
    }

    start() {
        if (this.done || !this.game.mode.easy) return;
        const p = this.game.player.position;
        this.x = p.x;
        this.z = p.z;
        this._show('walk');
    }

    _show(step) {
        this.step = step;
        if (!this.el) return;
        this.el.hidden = !step;
        if (!step) return;
        const text = STEPS[step][this.game.hud.isTouch ? 'touch' : 'desk'];
        this.el.dataset.step = step;
        document.body.dataset.coach = step;
        this.text.textContent = text;
        this.game.narrator.say(null, text);
    }

    _finish() {
        this._show(null);
        delete document.body.dataset.coach;
        this.done = true;
        this.game.menu._saveSettings();
        this.game.hud.showToast('Agora siga as estrelas!', 3);
    }

    update() {
        if (!this.step) return;
        const g = this.game;
        /* saiu do navio pelo menu no meio da aula: some sem contar como feita */
        if (g.stageId !== 'ship') {
            delete document.body.dataset.coach;
            return this._show(null);
        }
        if (!g.mode.easy || g.story.flags.talkedFriends) return this._finish();
        const near = g.interact.prompt && g.interact.prompt === g.marker.item;
        const p = g.player.position;
        if (this.step === 'walk') {
            if (Math.hypot(p.x - this.x, p.z - this.z) > 1.2) this._show(near ? 'use' : 'go');
        } else if (this.step === 'go') {
            if (near && !g.pilot.active) this._show('use');
        } else if (!near) {
            this._show('go');
        }
    }
}
