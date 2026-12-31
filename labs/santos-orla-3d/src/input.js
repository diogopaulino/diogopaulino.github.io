/**
 * Input teclado + toque (os dedos chegam por mira.js).
 *
 * Teclado: WASD ou setas andam para onde apontam na tela (na bike: pedal, freio e guidão)
 *          Em primeira pessoa A/D dão passo lateral e ←/→ viram.
 *          PgUp/PgDn inclinar a câmera · Espaço pula · Shift dispara (na bike: sprint) · C caminha.
 *          Dirigindo: W/S acelera e freia (parado, ré), A/D volante, Espaço freio de mão, C olha
 *          para trás. No toque o stick é o volante e os pedais são botões (`pedals`).
 * Controle: analógico esquerdo anda ou esterça, direito olha, gatilhos aceleram e freiam (a pé, miram e atiram).
 * Sem teclas presas: `blur`, aba oculta e perda de foco limpam tudo (clear()).
 */

const BLOCK_DEFAULT = new Set(['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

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
        this.runToggle = false; // botão "Correr" do toque
        this.keys = new Set();
        this.pedals = { gas: false, brake: false, hand: false, left: false, right: false };
        this.pad = null;        // { x, y, gas, brake, hand, back, run, jump } do controle
        this.car = { throttle: 0, steer: 0, handbrake: false, back: false };
        this.touch = { active: false, x: 0, y: 0, sprint: false, jumpAt: -JUMP_BUFFER };
        this._bound = false;
    }

    bind() {
        if (this._bound) return;
        this._bound = true;
        window.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('keyup', this.onKeyUp);
        window.addEventListener('blur', this.clear);
        document.addEventListener('visibilitychange', this.onVisibility);
    }

    unbind() {
        window.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('keyup', this.onKeyUp);
        window.removeEventListener('blur', this.clear);
        document.removeEventListener('visibilitychange', this.onVisibility);
        this._bound = false;
    }

    /** Solta tudo (troca de aba, perda de foco, pausa). */
    clear = () => {
        this.keys.clear();
        this.setTouchMove(0, 0);
        this.pedals.gas = this.pedals.brake = this.pedals.hand = this.pedals.left = this.pedals.right = false;
        this.runToggle = false;
        this.pad = null;
        this.touch.jumpAt = -JUMP_BUFFER;
        this.forward = this.strafe = this.turn = this.lookY = 0;
        this.run = this.walk = this.jump = false;
    };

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
        if (k.has('PageUp')) lookY += 1;
        if (k.has('PageDown')) lookY -= 1;

        if (this.touch.active) {
            const { x, y } = this.touch;
            const slack = riding ? 0.28 : 0;
            forward -= y;
            strafe += (Math.sign(x) * Math.max(0, Math.abs(x) - slack)) / (1 - slack);
        }

        if (this.pad) {
            forward -= this.pad.y;
            strafe += this.pad.x;
        }

        this.forward = Math.max(-1, Math.min(1, forward));
        this.strafe = Math.max(-1, Math.min(1, strafe));
        this.turn = inside || riding ? turn : -this.strafe * Math.abs(this.strafe) * FOLLOW;
        this.lookY = lookY;
        this.run = k.has('ShiftLeft') || k.has('ShiftRight') || this.runToggle || this.touch.sprint || !!this.pad?.run;
        this.walk = k.has('KeyC') && !this.run;
        this.jump = k.has('Space') || !!this.pad?.jump || performance.now() - this.touch.jumpAt < JUMP_BUFFER;

        return this;
    }

    /** Comandos do carro: { throttle −1 … 1, steer + = esquerda, handbrake, back }. */
    drive() {
        const k = this.keys;
        const { car, pedals, pad, touch } = this;
        const gas = k.has('KeyW') || k.has('ArrowUp') || pedals.gas ? 1 : pad?.gas || 0;
        const brake = k.has('KeyS') || k.has('ArrowDown') || pedals.brake ? 1 : pad?.brake || 0;
        car.throttle = brake > 0.05 ? -brake : gas;
        const side = (k.has('KeyA') || k.has('ArrowLeft') || pedals.left ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') || pedals.right ? 1 : 0);
        // no analógico e no toque a resposta é quadrática: fina no centro, cheia na borda
        const stick = -(touch.active ? touch.x : pad?.x || 0);
        car.steer = side || stick * Math.abs(stick);
        car.handbrake = k.has('Space') || pedals.hand || !!pad?.hand;
        car.back = k.has('KeyC') || !!pad?.back;
        return car;
    }
}
