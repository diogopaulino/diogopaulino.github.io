/* Controles contínuos para os jogos com teclado, ponteiro e controle físico.
   Cada ação muda de estado na primeira pressão e na última soltura. */
window.LabControls = (() => {
    function sources(change) {
        const active = new Map();
        function set(action, source, down) {
            let owners = active.get(action);
            if (down) {
                if (!owners) {
                    owners = new Set([source]);
                    active.set(action, owners);
                    change(action, true);
                } else owners.add(source);
            } else if (owners?.delete(source) && !owners.size) {
                active.delete(action);
                change(action, false);
            }
        }
        function clear() {
            for (const action of active.keys()) {
                active.delete(action);
                change(action, false);
            }
        }
        return { set, clear };
    }

    // Captura por dedo. Se o navegador recusar a captura, a saída do botão
    // ainda solta o comando. Um evento perdido não atravessa uma troca de aba.
    function hold(element, change, enabled = () => true) {
        const ids = new Set();
        function reset() {
            if (!ids.size) return;
            ids.clear();
            change(false);
        }
        element.addEventListener('pointerdown', event => {
            if (event.button !== 0 || !enabled(event) || ids.has(event.pointerId)) return;
            event.preventDefault();
            ids.add(event.pointerId);
            try { element.setPointerCapture(event.pointerId); } catch { /* toque já encerrado */ }
            if (ids.size === 1) change(true);
        });
        const release = event => {
            if (ids.delete(event.pointerId) && !ids.size) change(false);
        };
        element.addEventListener('pointerleave', event => {
            if (!element.hasPointerCapture?.(event.pointerId)) release(event);
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            element.addEventListener(type, release);
        }
        element.addEventListener('contextmenu', event => event.preventDefault());
        window.addEventListener('blur', reset);
        document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
        return reset;
    }

    // Sem controle, não há importação nem laço extra. O botão Start continua
    // funcionando mesmo nos jogos que suspendem o próprio loop durante a pausa.
    function pad(mapping, change, axes) {
        if (!navigator.getGamepads) return;
        let input, loading = false, frame = 0, afterBlur = false;
        const blocked = new Set();
        // Ao voltar à aba, Start ainda pressionado não deve retirar a pausa.
        function onChange(action, down) {
            if (afterBlur && down) blocked.add(action);
            if (!blocked.has(action)) change(action, down);
            if (!down) blocked.delete(action);
        }
        const connected = () => {
            try {
                for (const device of navigator.getGamepads()) {
                    if (device?.connected && device.mapping === 'standard') return true;
                }
            } catch { /* permissão do iframe */ }
            return false;
        };
        let lastSample = 0;
        function stop() {
            cancelAnimationFrame(frame);
            frame = 0;
            input?.reset();
            afterBlur = !!input;
            lastSample = 0;
            axes?.(null, 0);
        }
        function tick(now) {
            const device = input.poll();
            // O primeiro quadro após recuperar o foco não acumula movimento.
            const dt = lastSample ? Math.min(.05, (now - lastSample) / 1000) : 0;
            lastSample = now;
            axes?.(device, dt);
            afterBlur = false;
            frame = requestAnimationFrame(tick);
        }
        async function wake() {
            if (loading || frame || document.hidden || !document.hasFocus() || !connected()) return;
            if (!input) {
                loading = true;
                try {
                    const { createPad } = await import('./gamepad.js?v=2');
                    input = createPad(mapping, onChange);
                } catch { return; }
                finally { loading = false; }
            }
            if (!document.hidden && document.hasFocus() && connected()) frame = requestAnimationFrame(tick);
        }
        window.addEventListener('gamepadconnected', wake);
        window.addEventListener('gamepaddisconnected', () => { stop(); wake(); });
        window.addEventListener('focus', wake);
        window.addEventListener('blur', stop);
        window.addEventListener('pageshow', wake);
        window.addEventListener('pagehide', stop);
        document.addEventListener('visibilitychange', () => document.hidden ? stop() : wake());
        wake();
    }

    return { hold, sources, pad };
})();
