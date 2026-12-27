/** controls — teclado, arraste, toque no chão, direcional de toque e profundidade. */
export function createControls(canvas, { stick, up, down, onTap, onKey }) {
    const keys = new Set();
    const drag = { x: 0, y: 0, zoom: 0 };
    const pad = { x: 0, z: 0 };
    const lift = { y: 0 };
    const pointers = new Map();
    let pinch = 0;
    let tap = null;

    const MOVE = { KeyW: 1, ArrowUp: 1, KeyS: 1, ArrowDown: 1, KeyA: 1, ArrowLeft: 1, KeyD: 1, ArrowRight: 1, KeyQ: 1, KeyE: 1, ShiftLeft: 1, ShiftRight: 1 };
    addEventListener('keydown', (e) => {
        if (e.target.closest?.('input, select, textarea, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
        if (!e.repeat && onKey(e.code, e.target)) { e.preventDefault(); return; }
        if (MOVE[e.code]) { keys.add(e.code); e.preventDefault(); }
    });
    addEventListener('keyup', (e) => keys.delete(e.code));
    const clear = () => { keys.clear(); pad.x = pad.z = lift.y = 0; };
    addEventListener('blur', clear);

    const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button) return;
        canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        tap = pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
        if (pointers.size === 2) pinch = spread();
        canvas.classList.add('grabbing');
    });
    canvas.addEventListener('pointermove', (e) => {
        const p = pointers.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pointers.size === 2) { const d = spread(); drag.zoom += (pinch - d) * .004; pinch = d; return; }
        if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) tap = null;
        drag.x += dx;
        drag.y += dy;
    });
    const release = (e) => {
        if (!pointers.delete(e.pointerId)) return;
        if (!pointers.size) canvas.classList.remove('grabbing');
        if (e.type === 'pointerup' && tap && e.timeStamp - tap.t < 420) onTap(tap.x, tap.y);
        tap = null;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); drag.zoom += Math.max(-60, Math.min(60, e.deltaY)) * .0022; }, { passive: false });

    const knob = stick.firstElementChild;
    const steer = (e) => {
        const r = stick.getBoundingClientRect();
        let x = (e.clientX - r.left) / r.width * 2 - 1;
        let y = (e.clientY - r.top) / r.height * 2 - 1;
        const l = Math.hypot(x, y);
        if (l > 1) { x /= l; y /= l; }
        pad.x = Math.abs(x) < .12 ? 0 : x;
        pad.z = Math.abs(y) < .12 ? 0 : -y;
        knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
    };
    const rest = () => { pad.x = pad.z = 0; knob.style.transform = ''; };
    stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); steer(e); });
    stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) steer(e); });
    for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, rest);
    for (const [b, v] of [[up, 1], [down, -1]]) {
        b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); lift.y = v; });
        for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { lift.y = 0; });
    }

    const input = { x: 0, y: 0, z: 0, dx: 0, dy: 0, zoom: 0, run: false, active: false };
    return {
        clear,
        /** Lê e zera o arraste acumulado. `sens` = radianos por pixel. */
        read(sens) {
            const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
            input.x = Math.max(-1, Math.min(1, k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + pad.x));
            input.z = Math.max(-1, Math.min(1, k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + pad.z));
            input.y = k('KeyE') - k('KeyQ') + lift.y;
            const l = Math.hypot(input.x, input.z);
            if (l > 1) { input.x /= l; input.z /= l; }
            input.dx = drag.x * sens;
            input.dy = drag.y * sens;
            input.zoom = drag.zoom;
            input.run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(pad.x, pad.z) > .96;
            input.active = l > .05 || Math.abs(input.dx) + Math.abs(input.dy) > .002;
            drag.x = drag.y = drag.zoom = 0;
            return input;
        }
    };
}
