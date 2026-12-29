/*
 * Efeitos curtos com Web Animations, sem partículas: uma onda de luz que sai do acerto
 * e uma estrela que leva o XP até a barra. Com "reduzir movimento" nada é desenhado.
 */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => reduce.matches;

const centre = (el) => {
    const box = el.getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2, box];
};

function floating(cls, html = '') {
    const el = document.createElement('span');
    el.className = `fx ${cls}`;
    el.innerHTML = html;
    document.body.append(el);
    return el;
}

/** Onda de luz com o contorno do próprio elemento. */
export function pulse(el, color = 'var(--right)') {
    if (calm() || !el?.isConnected) return;
    const [, , box] = centre(el);
    const wave = floating('wave-out');
    const round = getComputedStyle(el).borderRadius;
    Object.assign(wave.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, borderRadius: round === '0px' ? '50%' : round, color });
    wave.animate([{ transform: 'none', opacity: 0.75 }, { transform: `scale(${1 + 44 / box.width}, ${1 + 44 / box.height})`, opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.1,.7,.3,1)' }).finished.then(() => wave.remove(), () => wave.remove());
}

/** Leva um objeto em arco de um elemento até outro, que responde ao toque. */
export function fly(from, to, html) {
    if (calm() || !from?.isConnected || !to?.isConnected) return;
    const [x0, y0] = centre(from);
    const [x1, y1] = centre(to);
    const el = floating('flyer', html);
    const frames = Array.from({ length: 13 }, (_, i) => {
        const t = i / 12;
        const lift = Math.sin(t * Math.PI) * -70;
        return { transform: `translate(${x0 + (x1 - x0) * t}px, ${y0 + (y1 - y0) * t + lift}px) scale(${0.5 + Math.sin(t * Math.PI) * 0.7}) rotate(${t * 220}deg)`, opacity: i ? 1 : 0 };
    });
    el.animate(frames, { duration: 760, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'both' }).finished.then(() => {
        el.remove();
        to.animate?.([{ transform: 'none' }, { transform: 'scale(1, 1.6)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    }, () => el.remove());
}

/** Tira da tela o que ainda estiver no ar. */
export const clearFx = () => document.querySelectorAll('.fx').forEach((el) => el.remove());

/** Número que conta até o valor final. */
export function countUp(el, value, suffix = '') {
    if (calm()) { el.textContent = value + suffix; return; }
    const start = performance.now();
    const tick = (now) => {
        const t = Math.min(1, Math.max(0, (now - start) / 900));
        el.textContent = Math.round(value * (1 - (1 - t) ** 3)) + suffix;
        if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}
