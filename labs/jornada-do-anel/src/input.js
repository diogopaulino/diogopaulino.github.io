/**
 * Teclado, mouse (pointer lock), toque e atalhos de HUD.
 *
 * Mapa:  WASD/setas andar · Shift correr · Espaço pular · E usar e falar · F defender
 *        clique/J atacar · K golpe forte · Q/botão direito esquivar · P/Esc pausa · M som · C distância da câmera
 *
 * Pulo: `jumpPressed` é a borda de descida (consumida pelo Player com buffer
 * de 0,12 s); `jumpHeld` diz se o botão segue apertado (pulo variável: soltar
 * cedo corta a subida). Nada aqui aloca por quadro: `move` e `consumeLook`
 * devolvem sempre o mesmo objeto.
 */

import { bindGameKeyboard } from '../../shared/game-keyboard.js?v=2';
import { clamp } from './utils.js?v=41';

const MOVE = {
    KeyW: 'forward',
    ArrowUp: 'forward',
    KeyS: 'back',
    ArrowDown: 'back',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    ShiftLeft: 'sprint',
    ShiftRight: 'sprint',
    Space: 'jump',
    KeyJ: 'attack',
    KeyK: 'heavy',
    KeyQ: 'dodge',
    KeyE: 'interact',
    KeyF: 'guard'
};

const ACTIONS = {
    KeyP: 'pause',
    Escape: 'pause',
    KeyM: 'mute',
    KeyC: 'camera',
    Enter: 'confirm'
};

export class Input {
    constructor(canvas) {
        this.canvas = canvas;
        this.keys = new Set();
        this.padX = this.padZ = 0;
        this.lookX = 0;
        this.lookY = 0;
        this.zoomDelta = 0;
        this.locked = false;
        this.enabled = true;
        this.canGuard = false;
        this.listeners = new Map();
        this.touchMove = { x: 0, y: 0 };
        this.touchJump = false;
        this.interactPressed = false;
        this.attackPressed = false;
        this.dodgePressed = this.heavyPressed = false;
        this.jumpPressed = false;
        this._move = { x: 0, z: 0, sprint: false };
        this._look = { x: 0, y: 0 };
        this._bind();
    }

    on(action, handler) {
        if (!this.listeners.has(action)) this.listeners.set(action, new Set());
        this.listeners.get(action).add(handler);
        return () => this.listeners.get(action).delete(handler);
    }

    emit(action, payload) {
        this.listeners.get(action)?.forEach((fn) => fn(payload));
    }

    /** Soma de movimento do mouse/toque desde o último quadro (objeto reaproveitado). */
    consumeLook() {
        const o = this._look;
        o.x = this.lookX;
        o.y = this.lookY;
        this.lookX = 0;
        this.lookY = 0;
        return o;
    }

    consumeZoom() {
        const z = this.zoomDelta;
        this.zoomDelta = 0;
        return z;
    }

    consumeInteract() {
        const v = this.interactPressed;
        this.interactPressed = false;
        return v;
    }

    consumeDodge() {
        const v = this.dodgePressed;
        this.dodgePressed = false;
        return v;
    }

    consumeHeavy() {
        const v = this.heavyPressed;
        this.heavyPressed = false;
        return v;
    }

    get attackHeld() {
        return this.keys.has('attack');
    }

    get guardHeld() {
        return this.canGuard && this.keys.has('guard');
    }

    consumeAttack() {
        const v = this.attackPressed;
        this.attackPressed = false;
        return v;
    }

    consumeJump() {
        const v = this.jumpPressed;
        this.jumpPressed = false;
        return v;
    }

    get jumpHeld() {
        return this.keys.has('jump') || this.touchJump;
    }

    /** Direção pedida (−1…1 em x/z, comprimento ≤ √2 antes de normalizar no Player). */
    get move() {
        const f = this.keys.has('forward') ? 1 : 0;
        const b = this.keys.has('back') ? 1 : 0;
        const r = this.keys.has('right') ? 1 : 0;
        const l = this.keys.has('left') ? 1 : 0;
        const m = this._move;
        m.x = clamp(r - l + this.touchMove.x + this.padX, -1, 1);
        m.z = clamp(f - b + this.touchMove.y + this.padZ, -1, 1);
        m.sprint = this.keys.has('sprint') || Math.hypot(this.touchMove.x, this.touchMove.y) > .94;
        return m;
    }

    /** Solta tudo (pausa, blur, troca de capítulo): nada fica "apertado" ao voltar. */
    release() {
        this.controls.clear();
        this.interactPressed = false;
        this.attackPressed = false;
        this.dodgePressed = this.heavyPressed = false;
        this.jumpPressed = false;
        this.touchJump = false;
        this.touchMove.x = this.touchMove.y = 0;
        this.lookX = this.lookY = this.zoomDelta = 0;
        this.emit('released');
    }

    requestLock() {
        if (this.locked) return;
        try {
            const result = this.canvas.requestPointerLock?.();
            if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch { /* navegador recusou (sem gesto): segue sem trava */ }
    }

    exitLock() {
        if (document.pointerLockElement) document.exitPointerLock?.();
    }

    _bind() {
        this.controls = bindGameKeyboard({
            moves: MOVE, actions: ACTIONS, held: this.keys,
            enabled: () => this.enabled,
            onAction: action => this.emit(action),
            onPress: key => {
                if (key === 'interact' || (key === 'guard' && !this.canGuard)) this.interactPressed = true;
                if (key === 'attack') this.attackPressed = true;
                if (key === 'heavy') this.heavyPressed = true;
                if (key === 'dodge') this.dodgePressed = true;
                if (key === 'jump') this.jumpPressed = true;
            },
            onReset: () => {
                this.interactPressed = false;
                this.attackPressed = false;
                this.dodgePressed = this.heavyPressed = false;
                this.jumpPressed = false;
                this.touchJump = false;
                this.touchMove.x = this.touchMove.y = 0;
                this.lookX = this.lookY = this.zoomDelta = 0;
                this.emit('released');
            }
        });

        this._onMouseMove = (e) => {
            if (!this.enabled || !this.locked) return;
            this.lookX += e.movementX;
            this.lookY += e.movementY;
        };

        this._onMouseDown = (e) => {
            if (!this.enabled) return;
            // Mesmo o primeiro clique responde. O mouse segue ativo se a
            // plataforma recusar a captura, e soltar fora do canvas também vale.
            if (e.button === 0) {
                this.controls.set('attack', 'mouse', true);
                this.emit('pointerdown');
            }
            if (e.button === 2) this.controls.set('dodge', 'mouse', true);
        };

        window.addEventListener('mouseup', e => {
            if (e.button === 0) this.controls.set('attack', 'mouse', false);
            if (e.button === 2) this.controls.set('dodge', 'mouse', false);
        });
        this._onWheel = (e) => {
            if (!this.enabled) return;
            this.zoomDelta += Math.sign(e.deltaY);
            e.preventDefault();
        };

        this._onLock = () => {
            this.locked = document.pointerLockElement === this.canvas;
        };

        this._onContext = (e) => e.preventDefault();

        window.addEventListener('mousemove', this._onMouseMove);
        this.canvas.addEventListener('mousedown', this._onMouseDown);
        this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
        this.canvas.addEventListener('contextmenu', this._onContext);
        document.addEventListener('pointerlockchange', this._onLock);
    }
}
