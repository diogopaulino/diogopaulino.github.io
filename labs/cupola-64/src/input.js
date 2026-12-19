/**
 * Teclado (WASD + câmera Q/E), mouse, stick virtual e botões de pulo/agachar.
 */

const MOVE = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyQ: 'camL', KeyE: 'camR', Space: 'jump',
    ShiftLeft: 'crouch', ShiftRight: 'crouch', KeyZ: 'crouch', ControlLeft: 'crouch'
};

export class Input {
    constructor(canvas) {
        this.canvas = canvas;
        this.keys = new Set();
        this.axisX = 0;
        this.axisY = 0;
        this.camX = 0;
        this.look = { dx: 0, dy: 0 };
        this.zoom = 0;
        this.jumpQueued = false;
        this.jumpDown = false;
        this.crouchHeld = false;
        this.touchX = 0;
        this.touchY = 0;
        this.resetHolds = [];
        this.sources = LabControls.sources((key, down) => {
            if (down) this.keys.add(key);
            else this.keys.delete(key);
            if (key === 'jump') {
                this.jumpDown = down;
                if (down) this.jumpQueued = true;
            }
        });
        this.listeners = new Map();
        this.enabled = true;
        this.stickId = null;
        this.stickOrigin = null;
        this.lookId = null;
        this._bind();
    }

    on(name, fn) {
        if (!this.listeners.has(name)) this.listeners.set(name, new Set());
        this.listeners.get(name).add(fn);
    }

    emit(name) {
        this.listeners.get(name)?.forEach((fn) => fn());
    }

    consumeJump() {
        const v = this.jumpQueued;
        this.jumpQueued = false;
        return v;
    }

    consumeLook() {
        const out = { dx: this.look.dx, dy: this.look.dy, zoom: this.zoom };
        this.look.dx = this.look.dy = 0;
        this.zoom = 0;
        return out;
    }

    sample() {
        let x = this.touchX;
        let y = this.touchY;
        if (this.keys.has('left')) x -= 1;
        if (this.keys.has('right')) x += 1;
        if (this.keys.has('up')) y += 1;
        if (this.keys.has('down')) y -= 1;
        const mag = Math.hypot(x, y);
        if (mag > 1) {
            x /= mag;
            y /= mag;
        }
        this.axisX = x;
        this.axisY = y;

        let cam = 0;
        if (this.keys.has('camL')) cam -= 1;
        if (this.keys.has('camR')) cam += 1;
        this.camX = cam;
        this.crouchHeld = this.keys.has('crouch');
        return this;
    }

    bindTouch({ stick, knob, jump, crouch, camL, camR }) {
        this._knob = knob;
        for (const [el, action] of [[jump, 'jump'], [crouch, 'crouch'], [camL, 'camL'], [camR, 'camR']]) {
            if (el) this.resetHolds.push(LabControls.hold(el, down => this.sources.set(action, el, down)));
        }

        if (!stick) return;
        stick.addEventListener('pointerdown', (e) => {
            if (this.stickId !== null || e.button !== 0) return;
            e.preventDefault();
            // Best-effort: lança InvalidStateError se o ponteiro já terminou.
            try {
                stick.setPointerCapture(e.pointerId);
            } catch (err) {
                /* segue sem captura */
            }
            this.stickId = e.pointerId;
            const rect = stick.getBoundingClientRect();
            this.stickOrigin = {
                x: rect.left + rect.width * 0.5,
                y: rect.top + rect.height * 0.5,
                r: Math.min(rect.width, rect.height) * 0.42
            };
            this._steer(e);
        });
        stick.addEventListener('pointermove', (e) => {
            if (this.stickId === e.pointerId) this._steer(e);
        });
        const end = (e) => {
            if (this.stickId !== e.pointerId) return;
            this.stickId = null;
            this.touchX = this.touchY = 0;
            this._updateKnob(0, 0);
        };
        stick.addEventListener('pointerup', end);
        stick.addEventListener('pointercancel', end);
        stick.addEventListener('lostpointercapture', end);
    }

    _steer(e) {
        if (!this.stickOrigin) return;
        let x = (e.clientX - this.stickOrigin.x) / this.stickOrigin.r;
        let y = -(e.clientY - this.stickOrigin.y) / this.stickOrigin.r;
        const mag = Math.hypot(x, y);
        if (mag > 1) {
            x /= mag;
            y /= mag;
        }
        this.touchX = x;
        this.touchY = y;
        this._updateKnob(x, -y);
    }

    _updateKnob(x, y) {
        if (!this._knob) return;
        this._knob.style.transform = `translate(${x * 28}px, ${y * 28}px)`;
    }

    reset() {
        for (const reset of this.resetHolds) reset();
        this.sources.clear();
        this.touchX = this.touchY = this.axisX = this.axisY = this.camX = 0;
        this.jumpQueued = this.crouchHeld = false;
        this.look.dx = this.look.dy = this.zoom = 0;
        this.stickId = this.lookId = this._lastLook = null;
        this.canvas.classList.remove('is-dragging');
        this._updateKnob(0, 0);
    }

    _bind() {
        window.addEventListener('keydown', (e) => {
            if (e.repeat || e.metaKey || e.altKey || (e.ctrlKey && e.code !== 'ControlLeft')) return;
            if (e.target.closest?.('input, select, textarea, [contenteditable]')) return;
            if (e.code === 'KeyP' || e.code === 'Escape') this.emit('pause');
            if (e.code === 'KeyM') this.emit('mute');
            const move = MOVE[e.code];
            if (!move || document.body.dataset.state !== 'play') return;
            if (e.code === 'Space' && e.target.closest?.('button, a, summary')) return;
            e.preventDefault();
            this.sources.set(move, e.code, true);
        });

        window.addEventListener('keyup', (e) => {
            if (MOVE[e.code]) this.sources.set(MOVE[e.code], e.code, false);
        });

        const el = this.canvas;
        el.addEventListener('pointerdown', (e) => {
            if (this.lookId !== null || e.button !== 0) return;
            if (e.target.closest?.('.touch-controls, .hud-actions, header, .overlay')) return;
            // Best-effort: lança InvalidStateError se o ponteiro já terminou.
            try {
                el.setPointerCapture(e.pointerId);
            } catch (err) {
                /* segue sem captura */
            }
            this.lookId = e.pointerId;
            this._lastLook = { x: e.clientX, y: e.clientY };
            el.classList.add('is-dragging');
        });
        el.addEventListener('pointermove', (e) => {
            if (this.lookId !== e.pointerId || !this._lastLook) return;
            this.look.dx += e.clientX - this._lastLook.x;
            this.look.dy += e.clientY - this._lastLook.y;
            this._lastLook = { x: e.clientX, y: e.clientY };
        });
        const up = (e) => {
            if (this.lookId === e.pointerId) {
                this.lookId = null;
                el.classList.remove('is-dragging');
            }
        };
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        el.addEventListener('lostpointercapture', up);
        el.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.zoom += e.deltaY;
        }, { passive: false });

        window.addEventListener('blur', () => this.reset());
    }
}
