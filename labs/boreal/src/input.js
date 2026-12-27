/**
 * Teclado, toque, arrasto do mouse e controle físico no mesmo estado.
 * sample() → { x, y } em −1…1 (direita e subir positivos) e { boost, pulse, field, hover }.
 * tap(a) devolve true uma única vez por aperto. Teclas configuráveis em KEYS; setas são fixas.
 */
export const KEYS = {
    up: ['KeyW', 'Subir'], down: ['KeyS', 'Descer'], left: ['KeyA', 'Esquerda'], right: ['KeyD', 'Direita'],
    boost: ['ShiftLeft', 'Turbo'], pulse: ['Space', 'Pulso'], field: ['KeyE', 'Campo e carga'], hover: ['KeyQ', 'Pairar'],
    strike: ['KeyF', 'Golpe'], dodge: ['KeyR', 'Esquiva']
};
/** Nome curto do código físico da tecla. */
export const codeName = (c) => ({ Space: 'Espaço', ShiftLeft: 'Shift', ShiftRight: 'Shift dir.', ControlLeft: 'Ctrl', ControlRight: 'Ctrl dir.', AltLeft: 'Alt', AltRight: 'AltGr', Backspace: 'Apagar' }[c] || c.replace(/^(Key|Digit|Numpad)/, ''));
const FIXED = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const MOVES = {};
export const ACTIONS = { Escape: 'pause', KeyP: 'pause', KeyM: 'mute', KeyC: 'camera', KeyO: 'photo', Enter: 'confirm' };
const STICK = 56;

export class Input {
    constructor(stage) {
        this.held = new Set();
        this.taps = new Set();
        this.sens = 1;
        this.map({});
        this.listeners = {};
        this.enabled = false;
        this.stick = { x: 0, y: 0 };
        this.pad = { x: 0, y: 0 };
        this.x = this.y = 0;
        this.invert = false;
        this.controls = window.LabControls.sources((a, down) => {
            if (down && !this.held.has(a)) this.taps.add(a);
            if (down) this.held.add(a); else this.held.delete(a);
        });
        const down = new Set();
        window.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const t = e.target instanceof Element ? e.target : null;
            if (t?.closest('input, select, textarea')) return;
            const press = t?.closest('button, a, summary') && ['Enter', 'Space'].includes(e.code);
            if (press && !this.enabled) return;
            const act = ACTIONS[e.code], mv = MOVES[e.code];
            if (!act && !mv) return;
            if (mv && !this.enabled && !act) return;
            e.preventDefault();
            if (e.repeat || down.has(e.code)) return;
            down.add(e.code);
            if (act) this.emit(act);
            if (mv) this.controls.set(mv, e.code, true);
        });
        window.addEventListener('keyup', (e) => {
            if (down.delete(e.code) && MOVES[e.code]) this.controls.set(MOVES[e.code], e.code, false);
        });
        const clear = () => { down.clear(); this.clear(); };
        window.addEventListener('blur', clear);
        document.addEventListener('visibilitychange', () => document.hidden && clear());

        this.bindStick(stage);
        for (const b of document.querySelectorAll('[data-hold]')) {
            window.LabControls.hold(b, (v) => {
                this.controls.set(b.dataset.hold, 'touch', v);
                b.toggleAttribute('data-on', v);
            }, () => this.enabled);
        }
        window.LabControls.pad({ pulse: 0, field: 2, boost: 7, hover: 6, strike: 1, dodge: 5, camera: 3, pause: 9 }, (a, v) => {
            if (a === 'pause' || a === 'camera') return v && this.emit(a);
            if (!this.enabled) return v && a === 'pulse' && this.emit('confirm');
            this.controls.set(a, 'pad', v);
        }, (pad) => {
            const [x = 0, y = 0] = pad?.axes || [];
            const d = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
            this.pad.x = d(x);
            this.pad.y = -d(y);
        });
    }

    /** Manche virtual: nasce onde o dedo (ou o botão do mouse) toca. */
    bindStick(stage) {
        const base = document.getElementById('stickBase'), knob = document.getElementById('stickKnob');
        let id = null, ox = 0, oy = 0;
        const end = (e) => {
            if (e && e.pointerId !== id) return;
            id = null;
            this.stick.x = this.stick.y = 0;
            base.hidden = true;
        };
        this.endStick = () => end();
        stage.addEventListener('pointerdown', (e) => {
            if (!this.enabled || id !== null || e.button) return;
            id = e.pointerId;
            try { stage.setPointerCapture(id); } catch { /* toque já encerrado */ }
            const r = stage.getBoundingClientRect();
            ox = e.clientX; oy = e.clientY;
            base.style.transform = `translate(${ox - r.left}px, ${oy - r.top}px)`;
            knob.style.transform = '';
            base.hidden = false;
        });
        stage.addEventListener('pointermove', (e) => {
            if (e.pointerId !== id) return;
            let dx = e.clientX - ox, dy = e.clientY - oy;
            const l = Math.hypot(dx, dy), k = l > STICK ? STICK / l : 1;
            dx *= k; dy *= k;
            knob.style.transform = `translate(${dx}px, ${dy}px)`;
            const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.3);
            this.stick.x = curve(dx / STICK);
            this.stick.y = curve(-dy / STICK);
        });
        for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, end);
        stage.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    /** codes: { ação: código } escolhido pelo jogador; o que falta usa o padrão. */
    map(codes) {
        for (const k of Object.keys(MOVES)) delete MOVES[k];
        Object.assign(MOVES, FIXED);
        for (const a of Object.keys(KEYS)) MOVES[codes[a] || KEYS[a][0]] = a;
        if (!codes.boost) MOVES.ShiftRight ??= 'boost';
    }

    tap(a) { return this.enabled && this.taps.delete(a); }

    on(a, fn) { (this.listeners[a] ??= []).push(fn); }
    emit(a) { this.listeners[a]?.forEach((f) => f()); }

    clear() {
        this.controls.clear();
        this.held.clear();
        this.taps.clear();
        this.endStick?.();
        this.pad.x = this.pad.y = this.x = this.y = 0;
        document.querySelectorAll('[data-hold][data-on]').forEach((b) => b.removeAttribute('data-on'));
    }

    sample(dt) {
        const h = this.held, on = this.enabled;
        const kx = on ? (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0) : 0;
        const ky = on ? (h.has('up') ? 1 : 0) - (h.has('down') ? 1 : 0) : 0;
        const c = (v) => Math.max(-1, Math.min(1, v));
        const tx = on ? c(kx + this.stick.x + this.pad.x) : 0;
        const ty = on ? c(ky + this.stick.y + this.pad.y) * (this.invert ? -1 : 1) : 0;
        // rampa curta: a tecla é digital, a curva não pode ser
        const k = 1 - Math.exp(-9 * dt);
        this.x += (tx - this.x) * k;
        this.y += (ty - this.y) * k;
        this.boost = on && h.has('boost');
        this.pulse = on && h.has('pulse');
        this.field = on && h.has('field');
        this.hover = on && h.has('hover');
        return this;
    }
}
