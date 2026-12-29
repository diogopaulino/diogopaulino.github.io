/**
 * controls — primeira pessoa no teclado, mouse e toque.
 *
 * Mouse: ao andar, um clique prende o ponteiro e a visão segue o mouse, como num jogo de tiro; Esc solta.
 * Toque: direcional que nasce sob o polegar esquerdo, olhar arrastando em qualquer outro ponto, botões de pular e agachar à direita.
 * Fora do modo de andar, arrastar gira a câmera e a roda ou a pinça aproximam.
 */
export function createControls(canvas, { stick, up, down, onTap, onUse, onKey }) {
    const keys = new Set();
    const drag = { x: 0, y: 0, zoom: 0 };
    const pad = { x: 0, z: 0 };
    const hold = { up: false, down: false, jump: false, crouch: false };
    const pointers = new Map();
    // embalo do olhar: solto o dedo ou o mouse no meio do gesto, o giro continua e se apaga em meio segundo
    const fling = { x: 0, y: 0, t: 0, on: false };
    const fine = matchMedia('(pointer: fine)').matches;
    let pinch = 0;
    let tap = null;
    let walking = false;

    const MOVE = { KeyW: 1, ArrowUp: 1, KeyS: 1, ArrowDown: 1, KeyA: 1, ArrowLeft: 1, KeyD: 1, ArrowRight: 1, KeyQ: 1, KeyE: 1, KeyC: 1, Space: 1, ShiftLeft: 1, ShiftRight: 1 };
    const locked = () => document.pointerLockElement === canvas;
    addEventListener('keydown', (e) => {
        if (e.target.closest?.('input, select, textarea, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
        if (!e.repeat && onKey(e.code, e.target)) { e.preventDefault(); return; }
        if (MOVE[e.code] && !(e.code === 'Space' && e.target.closest?.('button, a'))) {
            if (e.code === 'Space' && !e.repeat) hold.jump = true;
            keys.add(e.code);
            e.preventDefault();
        }
    });
    addEventListener('keyup', (e) => keys.delete(e.code));
    const clear = () => { fling.on = false; keys.clear(); pad.x = pad.z = 0; hold.up = hold.down = hold.jump = hold.crouch = false; down.setAttribute('aria-pressed', 'false'); };
    addEventListener('blur', clear);

    const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button) return;
        if (locked()) { onUse(); return; }
        canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        Object.assign(fling, { x: 0, y: 0, t: e.timeStamp, on: false });
        tap = pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
        if (pointers.size === 2) pinch = spread();
        canvas.classList.add('grabbing');
    });
    canvas.addEventListener('pointermove', (e) => {
        if (locked()) { if (Math.abs(e.movementX) < 300 && Math.abs(e.movementY) < 300) { drag.x += e.movementX * .7; drag.y += e.movementY * .7; } return; }
        const p = pointers.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pointers.size === 2 && !walking) { const d = spread(); drag.zoom += (pinch - d) * .004; pinch = d; return; }
        if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) tap = null;
        drag.x += dx;
        drag.y += dy;
        const span = Math.max(4, e.timeStamp - fling.t);
        const k = Math.min(1, span / 40);
        fling.x += (dx / span - fling.x) * k;
        fling.y += (dy / span - fling.y) * k;
        fling.t = e.timeStamp;
    });
    const release = (e) => {
        if (!pointers.delete(e.pointerId)) return;
        if (!pointers.size) { canvas.classList.remove('grabbing'); fling.on = !tap && e.timeStamp - fling.t < 70 && Math.hypot(fling.x, fling.y) > .08; fling.t = performance.now(); }
        if (e.type === 'pointerup' && tap && e.timeStamp - tap.t < 420) {
            // o navegador pode recusar a trava logo depois do Esc: nesse caso o arraste continua valendo
            if (walking && fine && e.pointerType === 'mouse' && canvas.requestPointerLock) Promise.resolve(canvas.requestPointerLock()).catch(() => {});
            else onTap(tap.x, tap.y);
        }
        tap = null;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); drag.zoom += Math.max(-60, Math.min(60, e.deltaY)) * .0022; }, { passive: false });

    const knob = stick.firstElementChild;
    // o direcional nasce onde o polegar encosta; toque curto na área dele vale como toque na cena
    const REACH = 46;
    const from = { x: 0, y: 0, t: 0, moved: false };
    const steer = (e) => {
        let x = (e.clientX - from.x) / REACH;
        let y = (e.clientY - from.y) / REACH;
        const l = Math.hypot(x, y);
        if (l > .2) from.moved = true;
        if (l > 1) { x /= l; y /= l; }
        pad.x = Math.abs(x) < .1 ? 0 : x;
        pad.z = Math.abs(y) < .1 ? 0 : -y;
        knob.style.transform = `translate(${x * REACH * .75}px, ${y * REACH * .75}px)`;
        stick.classList.toggle('run', l > .92);
    };
    const rest = (e) => {
        pad.x = pad.z = 0;
        knob.style.transform = '';
        stick.classList.remove('run', 'held');
        stick.style.cssText = '';
        if (e.type === 'pointerup' && !from.moved && e.timeStamp - from.t < 300) onTap(e.clientX, e.clientY);
    };
    stick.addEventListener('pointerdown', (e) => {
        const r = stick.getBoundingClientRect();
        Object.assign(from, { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false });
        stick.setPointerCapture(e.pointerId);
        stick.style.setProperty('--x', `${e.clientX - r.left}px`);
        stick.style.setProperty('--y', `${e.clientY - r.top}px`);
        stick.classList.add('held');
        steer(e);
    });
    stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) steer(e); });
    for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, rest);
    up.addEventListener('pointerdown', (e) => { up.setPointerCapture(e.pointerId); hold.up = true; hold.jump = true; });
    down.addEventListener('pointerdown', (e) => { down.setPointerCapture(e.pointerId); hold.down = true; if (walking) hold.crouch = !hold.crouch; down.setAttribute('aria-pressed', String(hold.crouch)); });
    for (const t of ['pointerup', 'pointercancel']) { up.addEventListener(t, () => { hold.up = false; }); down.addEventListener(t, () => { hold.down = false; }); }

    const input = { x: 0, y: 0, z: 0, dx: 0, dy: 0, zoom: 0, run: false, jump: false, crouch: false, active: false };
    return {
        clear, locked,
        unlock() { if (locked()) document.exitPointerLock(); },
        /** Liga o modo de andar: o clique passa a prender o mouse. */
        walk(on) { walking = on; if (!on) { if (locked()) document.exitPointerLock(); hold.crouch = false; down.setAttribute('aria-pressed', 'false'); } },
        /** Lê e zera o arraste acumulado. `sens` = radianos por pixel. */
        read(sens) {
            const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
            input.x = Math.max(-1, Math.min(1, k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + pad.x));
            input.z = Math.max(-1, Math.min(1, k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + pad.z));
            input.y = k('KeyE', 'Space') - k('KeyQ', 'KeyC') + hold.up - hold.down;
            const l = Math.hypot(input.x, input.z);
            if (l > 1) { input.x /= l; input.z /= l; }
            if (fling.on) {
                const t = performance.now();
                const dt = Math.min(50, t - fling.t);
                fling.t = t;
                drag.x += fling.x * dt;
                drag.y += fling.y * dt;
                const k = Math.exp(-dt / 170);
                fling.x *= k;
                fling.y *= k;
                fling.on = Math.hypot(fling.x, fling.y) > .02;
            }
            input.dx = drag.x * sens;
            input.dy = drag.y * sens;
            input.zoom = drag.zoom;
            input.run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(pad.x, pad.z) > .92;
            input.jump = hold.jump;
            input.crouch = keys.has('KeyC') || hold.crouch;
            input.active = l > .05 || Math.abs(input.dx) + Math.abs(input.dy) > .002;
            hold.jump = false;
            drag.x = drag.y = drag.zoom = 0;
            return input;
        }
    };
}
