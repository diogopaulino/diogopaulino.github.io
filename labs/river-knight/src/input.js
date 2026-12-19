/**
 * Entrada unificada: teclado, mouse, toque e gamepad.
 *
 * O jogo lê `input.steer` (leme, −1…1), `input.consumeGear()` (telégrafo de remo:
 * +1 / −1 por toque) e `input.consumeFire()` — de onde veio o comando é problema
 * deste módulo. `boost`/`brake` seguem disponíveis por compatibilidade.
 */

import { clamp } from './utils.js?v=60';

const KEY_MAP = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowUp: 'boost',
    KeyW: 'boost',
    ArrowDown: 'brake',
    KeyS: 'brake',
    Space: 'fire',
    KeyJ: 'fire'
};

const ACTION_KEYS = {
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
        this.touchSteer = 0;
        this.touchBoost = false;
        this.firePressed = false;
        this.fireHeld = false;
        this.pointerFire = false;
        this.listeners = new Map();
        this.enabled = true;
        this.touchOrigin = null;
        this.resetHolds = [];
        this.sources = LabControls.sources((key, down) => {
            if (down) this.keys.add(key);
            else this.keys.delete(key);
            if (key === 'fire') this.fireHeld = down;
        });
        this.fireBuffer = 0;
        /** Toques acumulados no telégrafo desde o último quadro. */
        this.gearQueue = 0;
        this._padGear = { up: false, down: false };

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

    _bind() {
        this._onKeyDown = (e) => {
            if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.target.closest?.('input, select, textarea, [contenteditable]')) return;
            if (e.code === 'Space' && e.target.closest?.('button, a, summary')) return;
            const action = ACTION_KEYS[e.code];
            if (action) {
                // Enter só interessa quando o foco não está num botão.
                if (action === 'confirm' && document.activeElement?.tagName === 'BUTTON') return;
                this.emit(action);
                if (action !== 'confirm') e.preventDefault();
            }
            const key = KEY_MAP[e.code];
            if (!key) return;
            e.preventDefault();
            this.sources.set(key, e.code, true);
            if (key === 'boost') this.gearQueue = Math.min(3, this.gearQueue + 1);
            else if (key === 'brake') this.gearQueue = Math.max(-3, this.gearQueue - 1);
            if (key === 'fire') this.firePressed = true;
        };

        this._onKeyUp = (e) => {
            const key = KEY_MAP[e.code];
            if (key) this.sources.set(key, e.code, false);
        };

        this._onBlur = () => this.reset();

        this._onPointerDown = (e) => {
            if (e.pointerType === 'touch') return;
            if (e.button !== 0) return;
            this.firePressed = true;
            this.firePointer = e.pointerId;
            this.pointerFire = true;
        };

        this._onPointerUp = (e) => {
            if (e.pointerId !== this.firePointer) return;
            this.pointerFire = false;
        };

        window.addEventListener('keydown', this._onKeyDown, { passive: false });
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
        this.canvas.addEventListener('pointerdown', this._onPointerDown);
        window.addEventListener('pointerup', this._onPointerUp);
        window.addEventListener('pointercancel', this._onPointerUp);
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    /** Liga a área de arraste e os botões da interface de toque. */
    bindTouch({ steerZone, buttons }) {
        if (!steerZone) return;

        const start = (e) => {
            if (this.touchOrigin || e.button !== 0) return;
            this.touchOrigin = { id: e.pointerId, x: e.clientX };
            try { steerZone.setPointerCapture(e.pointerId); } catch { /* gesto já encerrado */ }
            e.preventDefault();
        };

        const move = (e) => {
            if (!this.touchOrigin || this.touchOrigin.id !== e.pointerId) return;
            const dx = e.clientX - this.touchOrigin.x;
            this.touchSteer = clamp(dx / 80, -1, 1);
            e.preventDefault();
        };

        const end = (e) => {
            if (this.touchOrigin && this.touchOrigin.id !== e.pointerId) return;
            this.touchOrigin = null;
            this.touchSteer = 0;
        };

        steerZone.addEventListener('pointerdown', start);
        steerZone.addEventListener('pointermove', move);
        steerZone.addEventListener('pointerup', end);
        steerZone.addEventListener('pointercancel', end);
        steerZone.addEventListener('lostpointercapture', end);

        buttons?.forEach((btn) => {
            const control = btn.dataset.control;
            this.resetHolds.push(LabControls.hold(btn, down => {
                btn.dataset.active = String(down);
                if (control === 'throw') {
                    this.sources.set('fire', btn, down);
                    if (down) this.firePressed = true;
                } else if (control === 'boost') this.touchBoost = down;
                else if (down && (control === 'gearUp' || control === 'gearDown')) {
                    this.gearQueue = clamp(this.gearQueue + (control === 'gearUp' ? 1 : -1), -3, 3);
                    try { navigator.vibrate?.(8); } catch { /* sem vibração */ }
                }
            }));
        });
    }

    _gamepad() {
        if (this.padBlocked || document.hidden || !document.hasFocus()) return null;
        try {
            return navigator.getGamepads?.().find(pad => pad?.connected && pad.mapping === 'standard') || null;
        } catch {
            this.padBlocked = true;
            return null;
        }
    }

    /** Direção lateral desejada, de -1 (bombordo) a 1 (boreste). */
    get steer() {
        let value = 0;
        if (this.keys.has('left')) value -= 1;
        if (this.keys.has('right')) value += 1;
        value += this.touchSteer;

        const pad = this._gamepad();
        if (pad) {
            const axis = pad.axes[0] || 0;
            if (Math.abs(axis) > 0.16) value += axis;
            if (pad.buttons[14]?.pressed) value -= 1;
            if (pad.buttons[15]?.pressed) value += 1;
        }

        return clamp(value, -1, 1);
    }

    get boost() {
        const pad = this._gamepad();
        return this.keys.has('boost') || this.touchBoost || Boolean(pad?.buttons[7]?.pressed);
    }

    get brake() {
        const pad = this._gamepad();
        return this.keys.has('brake') || Boolean(pad?.buttons[6]?.pressed);
    }

    /**
     * Mudança de marcha pendente (−1, 0 ou +1 por quadro; toques extras ficam na fila).
     * Gamepad: RB / D-pad ↑ sobe, LB / D-pad ↓ desce (detecção de borda).
     */
    consumeGear() {
        const pad = this._gamepad();
        if (pad) {
            const up = Boolean(pad.buttons[5]?.pressed || pad.buttons[12]?.pressed);
            const down = Boolean(pad.buttons[4]?.pressed || pad.buttons[13]?.pressed);
            if (up && !this._padGear.up) this.gearQueue += 1;
            if (down && !this._padGear.down) this.gearQueue -= 1;
            this._padGear.up = up;
            this._padGear.down = down;
        } else this._padGear.up = this._padGear.down = false;
        if (!this.gearQueue) return 0;
        const step = Math.sign(this.gearQueue);
        this.gearQueue -= step;
        return step;
    }

    /** Verdadeiro apenas uma vez por toque/clique/tecla. */
    consumeFire() {
        const pad = this._gamepad();
        const held = Boolean(pad?.buttons[0]?.pressed || pad?.buttons[2]?.pressed);
        const pressed = this.firePressed || (held && !this._padFireHeld);
        this._padFireHeld = held;
        this.firePressed = false;
        return pressed;
    }

    // Um único disparo até 120 ms antes da recarga. Nunca altera a cadência.
    wantsShot(dt) {
        this.fireBuffer = this.consumeFire() ? 0.12 : Math.max(0, this.fireBuffer - dt);
        return this.fireBuffer > 0;
    }

    /** Disparo contínuo (usado no modo fúria). */
    get firing() {
        return this.fireHeld || this.pointerFire || this._padFireHeld;
    }

    reset() {
        for (const reset of this.resetHolds) reset();
        this.sources.clear();
        this.fireBuffer = 0;
        this.touchOrigin = null;
        this._padFireHeld = this._padGear.up = this._padGear.down = false;
        this.gearQueue = 0;
        this.firePressed = false;
        this.fireHeld = false;
        this.pointerFire = false;
        this.touchSteer = 0;
        this.touchBoost = false;
    }

    dispose() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
        window.removeEventListener('pointerup', this._onPointerUp);
        window.removeEventListener('pointercancel', this._onPointerUp);
        this.canvas.removeEventListener('pointerdown', this._onPointerDown);
        this.listeners.clear();
    }
}
