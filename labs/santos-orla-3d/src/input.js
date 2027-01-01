/**
 * Input teclado + toque (os dedos chegam por mira.js).
 *
 * Teclado: WASD ou setas andam para onde apontam na tela (na bike: pedal, freio e guidão)
 *          Em primeira pessoa A/D dão passo lateral e ←/→ viram.
 *          R/F inclinar a câmera · Espaço pula · Shift dispara (na bike: sprint) · C caminha.
 * Sem teclas presas: `blur`, aba oculta, menu de contexto e perda de foco limpam tudo (clear()).
 * Sem botões de toque presos: sem nenhum dedo na tela, release() solta pedais, setas e gatilho.
 */

const BLOCK_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

/** O pulo do botão vale por este tempo, para quem aperta um instante antes de pousar (ms). */
const JUMP_BUFFER = 120;

/** Em terceira pessoa, andar de lado puxa a câmera para trás do corpo: fração do giro do teclado. */
const FOLLOW = 0.38;

export class Input {
    constructor() {
        this.forward = 0;
        this.strafe = 0;
        this.turn = 0;
        this.lookY = 0;
        this.run = false;
        this.walk = false;
        this.jump = false;
        this.trick = false;
        this.braking = false;
        this.accelerating = false;
        this.reversing = false;
        this.steering = 0;      // setas de direção do toque: −1, 0 ou 1
        this.sprinting = false; // dedo no botão de corrida
        this.tricking = false;  // dedo no botão de manobra
        this.runToggle = false; // botão "Correr" do toque
        this.keys = new Set();
        this.touch = { active: false, x: 0, y: 0, sprint: false, jumpAt: -JUMP_BUFFER };
        this._bound = false;
    }

    bind() {
        if (this._bound) return;
        this._bound = true;
        window.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('keyup', this.onKeyUp);
        window.addEventListener('blur', this.clear);
        window.addEventListener('contextmenu', this.clear);
        document.addEventListener('visibilitychange', this.onVisibility);
    }

    unbind() {
        window.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('keyup', this.onKeyUp);
        window.removeEventListener('blur', this.clear);
        window.removeEventListener('contextmenu', this.clear);
        document.removeEventListener('visibilitychange', this.onVisibility);
        this._bound = false;
    }

    /** Solta tudo (troca de aba, perda de foco, pausa). */
    clear = () => {
        this.release();
        this.keys.clear();
        this.onClear?.();
        this.setTouchMove(0, 0);
        this.touch.jumpAt = -JUMP_BUFFER;
        this.forward = this.strafe = this.turn = this.lookY = 0;
        this.run = this.walk = this.jump = false;
    };

    /** Nenhum dedo na tela: nada que se segura com o dedo continua valendo. */
    release() {
        this.braking = this.accelerating = this.reversing = this.sprinting = this.tricking = false;
        this.steering = 0;
        globalThis.dispatchEvent?.(new Event('soltar'));
    }

    onVisibility = () => {
        if (document.hidden) this.clear();
    };

    onKeyDown = (e) => {
        const tag = e.target?.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        if (e.metaKey || e.ctrlKey || document.querySelector('dialog[open]')) return;
        this.keys.add(e.code);
        // nas janelas, no menu e na pausa, espaço aciona o botão em foco e as setas rolam o texto
        if (BLOCK_DEFAULT.has(e.code) && !e.target?.closest?.('dialog, .overlay, .menu-overlay')) e.preventDefault();
    };

    onKeyUp = (e) => {
        this.keys.delete(e.code);
        // macOS não envia keyup das outras teclas enquanto Cmd está pressionado
        if (e.key === 'Meta') this.keys.clear();
    };

    setTouchMove(x, y, sprint = false) {
        this.touch.active = Math.hypot(x, y) > 0.08;
        this.touch.x = x;
        this.touch.y = y;
        this.touch.sprint = sprint;
    }

    tapJump() {
        this.touch.jumpAt = performance.now();
    }

    /**
     * @param {boolean} riding na bike o stick tem folga lateral: empurrar para cima não vira o guidão
     * @param {boolean} inside primeira pessoa
     */
    poll(riding = false, inside = false) {
        const k = this.keys;
        let forward = 0;
        let strafe = 0;
        let turn = 0;
        let lookY = 0;

        if (k.has('KeyW') || k.has('ArrowUp')) forward += 1;
        if (k.has('KeyS') || k.has('ArrowDown')) forward -= 1;
        if (k.has('KeyA')) strafe -= 1;
        if (k.has('KeyD')) strafe += 1;
        const arrow = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
        if (inside && !riding) turn -= arrow;
        else strafe += arrow;
        if (k.has('KeyR')) lookY += 1;
        if (k.has('KeyF')) lookY -= 1;

        if (this.touch.active) {
            const { x, y } = this.touch;
            const slack = riding ? 0.28 : 0;
            forward -= y;
            strafe += (Math.sign(x) * Math.max(0, Math.abs(x) - slack)) / (1 - slack);
        }
        // Independentes do dedo que esterça e dos comandos de teclado.
        if (this.accelerating) forward++;
        if (this.reversing) forward--;
        strafe += this.steering;

        this.forward = Math.max(-1, Math.min(1, forward));
        this.strafe = Math.max(-1, Math.min(1, strafe));
        this.turn = inside || riding ? turn : -this.strafe * Math.abs(this.strafe) * FOLLOW;
        this.lookY = lookY;
        this.run = k.has('ShiftLeft') || k.has('ShiftRight') || this.runToggle || this.sprinting || this.touch.sprint;
        this.walk = k.has('KeyC') && !this.run;
        this.trick = this.tricking || k.has('KeyC');
        this.jump = this.braking || (this.accelerating && this.reversing) || k.has('Space') || performance.now() - this.touch.jumpAt < JUMP_BUFFER;

        return this;
    }
}
