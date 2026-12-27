/**
 * Gerenciador de diálogos contextuais discretos na parte inferior da tela.
 * Com a narração ligada, a fala só troca depois que a voz termina de ler.
 */

export class DialogueManager {
    constructor(game) {
        this.game = game;
        this.queue = [];
        this.history = [];
        this.current = null;
        this.timer = 0;
        this.blocking = false;
        this.onDone = null;
    }

    get active() {
        return Boolean(this.current);
    }

    say(speaker, text, duration = 3.4) {
        this.queue.push({ speaker, text, duration });
        if (!this.current) this._next();
    }

    play(lines, onDone) {
        this.queue.push(...lines);
        this.onDone = onDone || null;
        this.blocking = true;
        if (!this.current) this._next();
    }

    _next() {
        this.current = this.queue.shift() || null;
        this.timer = this.current ? this.current.duration : 0;
        if (this.game && this.game.hud) {
            this.game.hud.setDialogue(this.current);
        }
        if (this.current) {
            // Só as falas já ouvidas desta fase. Não revele a fila futura.
            this.history.push(this.current);
            if (this.history.length > 6) this.history.shift();
            this.game.audio?.play('speech');
            this.game.narrator?.say(this.current.speaker, this.current.text);
        } else {
            this.blocking = false;
            const cb = this.onDone;
            this.onDone = null;
            cb?.();
        }
    }

    /** Esvazia a fila (troca de fase, reinício de checkpoint). */
    clear() {
        this.queue.length = 0;
        this.history.length = 0;
        this.current = null;
        this.onDone = null;
        this.blocking = false;
        this.game.hud?.setDialogue(null);
    }

    advance() {
        if (!this.current) return;
        this.game.narrator?.stop();
        this._next();
    }

    update(dt) {
        if (!this.current) return;
        this.timer -= dt;
        if (this.timer <= 0 && !this.game.narrator?.busy) this._next();
    }
}
