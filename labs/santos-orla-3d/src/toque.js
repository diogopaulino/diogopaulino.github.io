/**
 * Toque confiável sobre a cena.
 *
 * O navegador só gera `click` para um toque isolado: com o polegar no stick, o segundo dedo em
 * "Correr" ou "Sentar" não vira clique nenhum. Aqui cada dedo é seguido por conta própria e o
 * botão dispara quando aquele dedo sobe, desde que tenha andado menos de SLOP px. O alvo é o
 * botão em que o dedo desceu, então a placa que se move com a câmera também responde.
 */
const SLOP = 14;

export function bindTaps(root) {
    const held = new Map();
    root.addEventListener('touchstart', (e) => {
        for (const t of e.changedTouches) {
            const button = t.target.closest?.('button');
            if (button) held.set(t.identifier, { button, x: t.clientX, y: t.clientY });
        }
    }, { passive: true });
    root.addEventListener('touchmove', (e) => {
        for (const t of e.changedTouches) {
            const h = held.get(t.identifier);
            if (h && Math.hypot(t.clientX - h.x, t.clientY - h.y) > SLOP) held.delete(t.identifier);
        }
    }, { passive: true });
    root.addEventListener('touchend', (e) => {
        for (const t of e.changedTouches) {
            const h = held.get(t.identifier);
            held.delete(t.identifier);
            if (!h || h.button.disabled || h.button.closest('[inert]')) continue;
            // sem isto o clique nativo viria em seguida, repetido
            if (e.cancelable) e.preventDefault();
            h.button.click();
        }
    }, { passive: false });
    root.addEventListener('touchcancel', (e) => {
        for (const t of e.changedTouches) held.delete(t.identifier);
    }, { passive: true });
}

/** Distância em px do toque ao segmento AB da tela. */
export function toSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const k = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - ax - dx * k, py - ay - dy * k);
}
