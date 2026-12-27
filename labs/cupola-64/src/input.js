/**
 * Teclado (WASD + câmera Q/E), mouse, stick virtual e os botões A (pular), B (atacar)
 * e Z (agachar). Cada aperto fica na fila até o quadro que o consome.
 */

const MOVE = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyQ: 'camL', KeyE: 'camR', Space: 'jump',
    KeyJ: 'action', KeyX: 'action', KeyC: 'center',
    ShiftLeft: 'crouch', ShiftRight: 'crouch', KeyZ: 'crouch', ControlLeft: 'crouch'
};
const QUEUED = new Set(['jump', 'action', 'crouch', 'center']);

export class Input {
    constructor(canvas) {
        this.canvas = canvas;
        this.keys = new Set();
        this.axisX = 0;
        this.axisY = 0;
        this.camX = 0;
        this.look = { dx: 0, dy: 0 };
        this.zoom = 0;
        this.queue = new Set();
        this.jumpDown = false;
        this.crouchHeld = false;
        this.touchX = 0;
        this.touchY = 0;
        this.resetHolds = [];
        this.sources = LabControls.sources((key, down) => {
            if (down) this.keys.add(key);
            else this.keys.delete(key);
            if (key === 'jump') this.jumpDown = down;
            if (down && QUEUED.has(key)) this.queue.add(key);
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
        return this.queue.delete('jump');
    }

    consumeAction() {
        return this.queue.delete('action');
    }

    consumeCrouch() {
        return this.queue.delete('crouch');
    }

    consumeCenter() {
        return this.queue.delete('center');
    }

    /** Descarta apertos feitos durante cenas em que Nico não obedece. */
    flush() {
        this.queue.clear();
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

    /**
     * `zone` é a metade esquerda da tela: o stick aparece onde o polegar encostar.
     * Tocar no próprio stick, em repouso, já conta como inclinação.
     */
    bindTouch({ zone, stick, knob, jump, action, crouch, center }) {
        this._knob = knob;
        this._stick = stick;
        for (const [el, name] of [[jump, 'jump'], [action, 'action'], [crouch, 'crouch'], [center, 'center']]) {
            if (el) this.resetHolds.push(LabControls.hold(el, down => this.sources.set(name, el, down)));
        }

        if (!zone || !stick) return;
        zone.addEventListener('pointerdown', (e) => {
            if (this.stickId !== null || e.button !== 0) return;
            e.preventDefault();
            // Best-effort: lança InvalidStateError se o ponteiro já terminou.
            try {
                zone.setPointerCapture(e.pointerId);
            } catch (err) {
                /* segue sem captura */
            }
            this.stickId = e.pointerId;
            const rect = stick.getBoundingClientRect();
            const half = rect.width * 0.5;
            let x = rect.left + half;
            let y = rect.top + rect.height * 0.5;
            if (Math.hypot(e.clientX - x, e.clientY - y) > half) {
                const area = zone.getBoundingClientRect();
                const nx = Math.min(Math.max(e.clientX, area.left + half), area.right - half);
                const ny = Math.min(Math.max(e.clientY, area.top + half), area.bottom - half);
                stick.style.transform = `translate(${nx - x}px, ${ny - y}px)`;
                x = nx;
                y = ny;
            }
            this.stickOrigin = { x, y, r: half * 0.84 };
            stick.classList.add('is-active');
            this._steer(e);
        });
        zone.addEventListener('pointermove', (e) => {
            if (this.stickId === e.pointerId) this._steer(e);
        });
        const end = (e) => {
            if (this.stickId === e.pointerId) this._releaseStick();
        };
        zone.addEventListener('pointerup', end);
        zone.addEventListener('pointercancel', end);
        zone.addEventListener('lostpointercapture', end);
    }

    _releaseStick() {
        this.stickId = null;
        this.touchX = this.touchY = 0;
        this._updateKnob(0, 0);
        if (!this._stick) return;
        this._stick.style.transform = '';
        this._stick.classList.remove('is-active');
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
        this.axisX = this.axisY = this.camX = 0;
        this.crouchHeld = false;
        this.flush();
        this.look.dx = this.look.dy = this.zoom = 0;
        this.lookId = this._lastLook = null;
        this.canvas.classList.remove('is-dragging');
        this._releaseStick();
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
            this.emit('keys');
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
