// Botões, chaves e pedais de expressão. Todos são sliders acessíveis: arraste na
// vertical, use a roda do mouse, as setas do teclado ou o toque duplo para voltar
// ao ajuste de fábrica.

import { fromKnob, show, toKnob } from '../dsp/catalog.js';
import { el } from './dom.js';

const bubble = el('div', { class: 'bubble', hidden: true });
document.body.append(bubble);
let hide = 0;
function tell(node, text) {
    const r = node.getBoundingClientRect();
    bubble.textContent = text; bubble.hidden = false;
    bubble.style.left = `${Math.min(innerWidth - 40, Math.max(40, r.left + r.width / 2))}px`;
    bubble.style.top = `${Math.max(34, r.top - 6)}px`;
    clearTimeout(hide);
    hide = setTimeout(() => { bubble.hidden = true; }, 900);
}

export function control(node, param, value, change, { travel = 170, invert = false } = {}) {
    let t = toKnob(param, value), start = null, last = 0;
    const steps = param.steps ? param.steps.length - 1 : 0, small = steps ? 1 / steps : param.round ? 1 / (param.max - param.min) : .02;
    node.setAttribute('role', 'slider'); node.tabIndex = 0;
    node.setAttribute('aria-label', param.label); node.setAttribute('aria-valuemin', 0); node.setAttribute('aria-valuemax', 100);
    const paint = () => {
        node.style.setProperty('--t', t); node.style.setProperty('--turn', `${-135 + 270 * t}deg`);
        node.setAttribute('aria-valuenow', Math.round(t * 100)); node.setAttribute('aria-valuetext', show(param, fromKnob(param, t)));
        node.paint?.(fromKnob(param, t));
    };
    const move = (next, quiet) => {
        next = Math.min(1, Math.max(0, next));
        const before = fromKnob(param, t), after = fromKnob(param, next);
        t = steps || param.round ? toKnob(param, after) : next;
        paint();
        if (!quiet) tell(node, show(param, after));
        if (before !== after) change(after);
    };
    node.addEventListener('pointerdown', e => {
        if (e.button) return;
        e.preventDefault(); e.stopPropagation(); node.focus({ preventScroll: true });
        if (e.timeStamp - last < 320 && !start) { last = 0; move(toKnob(param, param.value)); return; }
        last = e.timeStamp;
        start = { y: e.clientY, x: e.clientX, t, moved: false };
        node.setPointerCapture(e.pointerId); node.classList.add('held');
        tell(node, show(param, fromKnob(param, t)));
    });
    node.addEventListener('pointermove', e => {
        if (!start) return;
        const d = (start.y - e.clientY) * (invert ? -1 : 1) + (invert ? 0 : (e.clientX - start.x) * .5), fine = e.shiftKey ? .2 : 1;
        if (Math.abs(d) > 3) { start.moved = true; last = 0; }
        if (start.moved) move(start.t + d / travel * fine);
    });
    const end = () => {
        if (!start) return;
        // Um toque em chave passa para a próxima posição.
        if (!start.moved && steps) { last = 0; move(fromKnob(param, t) >= steps ? 0 : (fromKnob(param, t) + 1) / steps); }
        start = null; node.classList.remove('held');
    };
    node.addEventListener('pointerup', end); node.addEventListener('pointercancel', end);
    node.addEventListener('wheel', e => { if (document.activeElement !== node) return; e.preventDefault(); move(t - Math.sign(e.deltaY) * small * (e.shiftKey ? .25 : 1)); }, { passive: false });
    node.addEventListener('keydown', e => {
        const d = { ArrowUp: small, ArrowRight: small, ArrowDown: -small, ArrowLeft: -small, PageUp: .1, PageDown: -.1, Home: -2, End: 2 }[e.key];
        if (d === undefined) return;
        e.preventDefault(); e.stopPropagation(); move(t + d);
    });
    node.set = v => { t = toKnob(param, v); if (!start) paint(); };
    paint();
    return node;
}
