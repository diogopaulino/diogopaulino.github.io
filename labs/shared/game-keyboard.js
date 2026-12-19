// Cada tecla física mantém a ação ativa até a última tecla equivalente ser solta.
export function bindGameKeyboard({ moves, actions, held, enabled, onAction, onPress, onRelease, onReset }) {
    const down = new Set();
    const controls = LabControls.sources((move, pressed) => {
        if (pressed) {
            held.add(move);
            onPress(move);
        } else {
            held.delete(move);
            onRelease?.(move);
        }
    });
    function keydown(event) {
        if (!enabled() || event.ctrlKey || event.metaKey || event.altKey) return;
        const target = event.target;
        if (target instanceof Element) {
            if (target.closest('input, select, textarea, [contenteditable="true"]')) return;
            if (['Enter', 'Space'].includes(event.code) && target.closest('button, a, summary')) return;
        }
        const move = moves[event.code];
        const action = actions[event.code];
        if (!move && !action) return;
        event.preventDefault();
        if (event.repeat || down.has(event.code)) return;
        down.add(event.code);
        if (action) onAction(action);
        if (move) controls.set(move, event.code, true);
    }

    function keyup(event) {
        if (!down.delete(event.code)) return;
        const move = moves[event.code];
        if (move) controls.set(move, event.code, false);
    }

    function clear() {
        down.clear();
        controls.clear();
        held.clear();
    }

    function reset() {
        clear();
        onReset();
    }

    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', reset);
    // Trocar de aba (Cmd+Tab, gesto no celular) nem sempre dispara blur: solta as teclas também.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) reset();
    });
    return { set: controls.set, clear };
}

// Zona morta radial e resposta progressiva. Mantém precisão ao manobrar
// devagar e impede que diagonais aumentem a velocidade máxima.
function gain(x, y) {
    const radius = Math.hypot(x, y);
    if (radius <= .16) return 0;
    const travel = (Math.min(1, radius) - .16) / .84;
    return travel * (.55 + .45 * travel) / radius;
}

export function bindAdventurePad(game, buttons) {
    const input = game.input;
    const inWorld = () => game.state === 'playing' || game.state === 'play';
    const mapping = { ...buttons, camera: 3, pause: 9 };
    if (!buttons.handbrake) mapping.sprint = 5;
    LabControls.pad(mapping, (key, down) => {
        if (!down) {
            input.controls.set(key, 'pad', false);
            return;
        }
        if (key === 'pause' || (game.state === 'pause' && mapping[key] === 0)) {
            input.emit('pause');
        } else if (game.state === 'menu' && mapping[key] === 0) {
            document.getElementById('startButton')?.click();
        } else if (game.state === 'dialogue' && (mapping[key] === 0 || key === 'interact')) {
            input.emit('confirm');
        } else if (input.enabled && inWorld()) {
            if (key === 'camera' || key === 'lights') input.emit(key);
            else input.controls.set(key, 'pad', true);
        }
    }, (pad, dt) => {
        if (!pad || !input.enabled || !inWorld()) {
            input.padX = input.padZ = 0;
            return;
        }
        const [x = 0, y = 0, rx = 0, ry = 0] = pad.axes;
        const motion = gain(x, y);
        const dpad = i => pad.buttons[i]?.pressed ? 1 : 0;
        input.padX = (dpad(15) - dpad(14)) || x * motion;
        const pedals = buttons.handbrake ? (pad.buttons[7]?.value || 0) - (pad.buttons[6]?.value || 0) : 0;
        input.padZ = (dpad(12) - dpad(13)) || pedals || -y * motion;
        // As câmeras consomem deslocamento em pixels, como o mouse.
        const pan = gain(rx, ry) * dt * 1050;
        input.lookX += rx * pan;
        input.lookY += ry * pan * .78;
    });
}
