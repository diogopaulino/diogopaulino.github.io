// Mapeamento padrão da Gamepad API. Cada consumidor mantém suas próprias
// bordas de pressão e lê os analógicos uma vez por quadro, antes da física.
export function createPad(mapping, onChange, slot = 0) {
    const entries = Object.entries(mapping);
    const held = new Set();
    let unavailable = false;
    function reset() {
        for (const action of held) {
            held.delete(action);
            onChange(action, false);
        }
    }
    function poll() {
        if (unavailable || !navigator.getGamepads) return;
        if (document.hidden || !document.hasFocus()) return reset();
        let pad;
        try {
            let index = 0;
            for (const device of navigator.getGamepads()) {
                if (device?.connected && device.mapping === 'standard' && index++ === slot) {
                    pad = device;
                    break;
                }
            }
        } catch {
            // A API pode estar bloqueada pela política de um iframe.
            unavailable = true;
        }
        if (!pad) return reset();
        for (const [action, button] of entries) {
            const was = held.has(action);
            // Duas zonas mortas para não repetir comandos junto ao limiar.
            const threshold = was ? 0.32 : 0.52;
            const axis = button === 14 ? -pad.axes[0] : button === 15 ? pad.axes[0]
                : button === 12 ? -pad.axes[1] : button === 13 ? pad.axes[1] : 0;
            const pressed = Boolean(pad.buttons[button]?.pressed || axis > threshold);
            if (pressed === was) continue;
            if (pressed) held.add(action);
            else held.delete(action);
            onChange(action, pressed);
        }
        return pad;
    }
    return { poll, reset, held };
}
