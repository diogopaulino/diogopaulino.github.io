/**
 * Janelas do Winamp: posição, encaixe, modo compacto e tamanho.
 *
 * Tudo aqui é medido em pixels da skin (a janela principal tem 275 × 116) e o
 * palco inteiro é ampliado por `scale`. Regras do original:
 *   - a janela encosta nas outras e nas bordas quando chega a 10 px;
 *   - arrastar a principal leva junto as que estão encaixadas nela;
 *   - encolher uma janela para 14 px puxa as que estavam embaixo;
 *   - a playlist cresce em passos de 25 × 29 px a partir de 275 × 116.
 */

const SNAP = 10;
const WIDTH = 275;
const HEIGHT = 116;
const SHADE_HEIGHT = 14;
const STEP_X = 25;
const STEP_Y = 29;
const DEFAULT_BOXES = {
    main: { x: 0, y: 0, w: WIDTH, h: HEIGHT },
    eq: { x: 0, y: HEIGHT, w: WIDTH, h: HEIGHT },
    pl: { x: WIDTH, y: 0, w: WIDTH, h: HEIGHT * 2 }
};
const STORE = "winamp-windows-v1";

export function createWindows({ workspace, stage, elements, compactQuery, onLayout }) {
    const names = Object.keys(elements);
    const boxes = structuredClone(DEFAULT_BOXES);
    const shaded = { main: false, eq: false, pl: false };
    const open = { main: true, eq: true, pl: true };
    let minimized = false;
    let moved = false;
    let zoomed = true;
    let scale = 1;
    let active = "main";
    let top = 3;

    const heightOf = (name) => (shaded[name] ? SHADE_HEIGHT : boxes[name].h);
    const rect = (name) => ({ x: boxes[name].x, y: boxes[name].y, w: boxes[name].w, h: heightOf(name) });
    const visible = () => names.filter((name) => open[name]);
    const area = () => ({ w: workspace.clientWidth / scale, h: workspace.clientHeight / scale });
    const overlap = (a, b, axis, size) => a[axis] < b[axis] + b[size] && b[axis] < a[axis] + a[size];
    const touching = (a, b) => (overlap(a, b, "x", "w") && (a.y + a.h === b.y || b.y + b.h === a.y))
        || (overlap(a, b, "y", "h") && (a.x + a.w === b.x || b.x + b.w === a.x));
    const below = (a, b) => overlap(a, b, "x", "w") && a.y + a.h === b.y;

    /* Janelas ligadas à de partida, direta ou indiretamente. */
    function docked(name, near = touching) {
        const group = [name];
        for (const from of group) {
            for (const other of visible()) if (!group.includes(other) && near(rect(from), rect(other))) group.push(other);
        }
        return group;
    }

    /* Escala: o maior múltiplo inteiro de pixels físicos que cabe, para a skin
       não borrar. Se o arredondamento desperdiçar mais de 15% do espaço (tela
       estreita), usa o encaixe exato. */
    function computeScale() {
        const compact = compactQuery.matches;
        const portrait = compact && workspace.clientHeight > workspace.clientWidth;
        // No celular a coluna rola: a largura decide, em pé ou deitado.
        const fit = Math.min(
            workspace.clientWidth / (portrait ? WIDTH : WIDTH * 2),
            compact ? Infinity : workspace.clientHeight / (HEIGHT * 2)
        );
        if (!zoomed) return Math.min(1, fit);
        const limit = compact || (innerWidth >= 2200 && innerHeight >= 1200) ? 3 : 2;
        const wanted = Math.min(limit, fit);
        const unit = 1 / (window.devicePixelRatio || 1);
        const snapped = Math.floor(wanted / unit + 1e-6) * unit;
        return Math.max(0.5, snapped >= wanted * 0.85 ? snapped : wanted);
    }

    function layoutCompact() {
        const room = area();
        if (room.h <= room.w) {
            const left = Math.max(0, Math.floor((room.w - WIDTH * (open.pl ? 2 : 1)) / 2));
            const y = Math.max(0, Math.floor((room.h - HEIGHT * 2) / 2));
            Object.assign(boxes.main, { x: left, y });
            Object.assign(boxes.eq, { x: left, y: y + (open.main ? heightOf("main") : 0) });
            Object.assign(boxes.pl, { x: left + (open.main || open.eq ? WIDTH : 0), y, w: WIDTH, h: HEIGHT * 2 });
            return;
        }
        const x = Math.max(0, Math.floor((room.w - WIDTH) / 2));
        const others = ["main", "eq"].filter((name) => open[name]).reduce((sum, name) => sum + heightOf(name), 0);
        const steps = Math.floor((room.h - others - HEIGHT) / STEP_Y);
        boxes.pl.w = WIDTH;
        boxes.pl.h = HEIGHT + Math.max(1, Math.min(12, steps)) * STEP_Y;
        let y = Math.max(0, Math.floor((room.h - others - (open.pl ? heightOf("pl") : 0)) / 2));
        for (const name of names) {
            Object.assign(boxes[name], { x, y });
            if (open[name]) y += heightOf(name);
        }
    }

    function layoutDesktop() {
        const room = area();
        if (!moved) {
            const dx = Math.max(0, Math.floor((room.w - WIDTH - boxes.pl.w) / 2));
            const dy = Math.max(0, Math.floor((room.h - Math.max(HEIGHT * 2, boxes.pl.h)) / 2));
            for (const name of names) {
                boxes[name].x = DEFAULT_BOXES[name].x + dx;
                boxes[name].y = DEFAULT_BOXES[name].y + dy;
            }
            if (shaded.main) boxes.eq.y = dy + SHADE_HEIGHT;
            return;
        }
        /* Depois de arrastadas, só garante que a barra de título fique à mão. */
        for (const name of names) {
            boxes[name].x = Math.max(24 - boxes[name].w, Math.min(boxes[name].x, Math.floor(room.w - 24)));
            boxes[name].y = Math.max(0, Math.min(boxes[name].y, Math.floor(room.h - SHADE_HEIGHT)));
        }
    }

    function paint() {
        stage.style.transform = `scale(${scale})`;
        const device = scale * (window.devicePixelRatio || 1);
        stage.classList.toggle("is-uneven", Math.abs(device - Math.round(device)) > 0.01);
        stage.hidden = minimized;
        let bottom = 0;
        for (const name of names) {
            const element = elements[name];
            const { x, y, w, h } = rect(name);
            element.hidden = !open[name];
            element.classList.toggle("is-shade", shaded[name]);
            element.classList.toggle("is-active", name === active);
            Object.assign(element.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
            if (open[name]) bottom = Math.max(bottom, y + h);
        }
        /* A transformação não ocupa espaço no fluxo: esta altura faz a coluna
           do celular rolar quando não cabe. */
        workspace.style.setProperty("--stage-extent", `${Math.floor(bottom * scale)}px`);
    }

    function layout() {
        scale = computeScale();
        if (compactQuery.matches) layoutCompact();
        else layoutDesktop();
        paint();
        onLayout();
    }

    function save() {
        if (compactQuery.matches) return;
        try {
            localStorage.setItem(STORE, JSON.stringify({
                moved, zoomed, shaded, open,
                size: [boxes.pl.w, boxes.pl.h],
                positions: names.map((name) => [boxes[name].x, boxes[name].y])
            }));
        } catch (error) {
            /* armazenamento indisponível */
        }
    }

    function restore() {
        let data = null;
        try {
            data = JSON.parse(localStorage.getItem(STORE) || "null");
        } catch (error) {
            data = null;
        }
        if (!data || typeof data !== "object" || compactQuery.matches) return;
        const pair = (list) => Array.isArray(list) && list.length === 2 && list.every(Number.isFinite);
        zoomed = data.zoomed !== false;
        for (const name of names) {
            shaded[name] = data.shaded?.[name] === true;
            open[name] = data.open?.[name] !== false;
        }
        if (pair(data.size)) resizeTo(...data.size);
        if (data.moved === true && Array.isArray(data.positions) && data.positions.length === names.length && data.positions.every(pair)) {
            moved = true;
            names.forEach((name, i) => {
                boxes[name].x = Math.round(data.positions[i][0]);
                boxes[name].y = Math.round(data.positions[i][1]);
            });
        }
    }

    function resizeTo(width, height) {
        const snap = (value, min, step) => min + Math.max(0, Math.min(40, Math.round((value - min) / step))) * step;
        boxes.pl.w = snap(width, WIDTH, STEP_X);
        boxes.pl.h = snap(height, HEIGHT, STEP_Y);
    }

    function activate(name) {
        if (active !== name) elements[name].style.zIndex = String(++top);
        active = name;
        for (const other of names) elements[other].classList.toggle("is-active", other === name);
    }

    function toggle(name, force) {
        const next = typeof force === "boolean" ? force : !open[name];
        if (open[name] === next) return;
        open[name] = next;
        if (next) minimized = false;
        layout();
        if (next) activate(name);
        save();
    }

    function shade(name) {
        const before = heightOf(name);
        const followers = docked(name, below).slice(1);
        shaded[name] = !shaded[name];
        for (const other of followers) boxes[other].y += heightOf(name) - before;
        if (compactQuery.matches) layout();
        else {
            moved = true;
            paint();
            onLayout();
        }
        save();
    }

    /* Menor ajuste que encosta alguma janela do grupo em outra ou na borda. */
    function snapDelta(group, start, dx, dy) {
        const room = area();
        const others = visible().filter((name) => !group.includes(name)).map(rect);
        const best = { x: SNAP + 1, y: SNAP + 1 };
        const consider = (axis, gap) => {
            if (Math.abs(gap) < Math.abs(best[axis])) best[axis] = gap;
        };
        for (const name of group) {
            const { w, h } = rect(name);
            const a = { x: start[name].x + dx, y: start[name].y + dy, w, h };
            for (const [axis, size, limit] of [["x", "w", room.w], ["y", "h", room.h]]) {
                consider(axis, -a[axis]);
                consider(axis, Math.floor(limit) - a[axis] - a[size]);
            }
            for (const b of others) {
                const near = { x: b.x - SNAP, y: b.y - SNAP, w: b.w + SNAP * 2, h: b.h + SNAP * 2 };
                for (const [axis, size, cross, span] of [["x", "w", "y", "h"], ["y", "h", "x", "w"]]) {
                    if (!overlap(a, near, cross, span)) continue;
                    for (const edge of [b[axis], b[axis] + b[size]]) {
                        consider(axis, edge - a[axis]);
                        consider(axis, edge - a[axis] - a[size]);
                    }
                }
            }
        }
        return [Math.abs(best.x) <= SNAP ? best.x : 0, Math.abs(best.y) <= SNAP ? best.y : 0];
    }

    function drag(name, event) {
        const group = name === "main" ? docked("main") : [name];
        const start = Object.fromEntries(group.map((other) => [other, { ...boxes[other] }]));
        const from = [event.clientX, event.clientY];
        let dragged = false;
        track(elements[name], event, (move) => {
            const dx = Math.round((move.clientX - from[0]) / scale);
            const dy = Math.round((move.clientY - from[1]) / scale);
            if (!dragged && !dx && !dy) return;
            dragged = moved = true;
            const [sx, sy] = snapDelta(group, start, dx, dy);
            for (const other of group) {
                boxes[other].x = start[other].x + dx + sx;
                boxes[other].y = start[other].y + dy + sy;
            }
            paint();
        }, () => {
            if (!dragged) return;
            layoutDesktop();
            paint();
            save();
        });
    }

    function resize(event) {
        if (compactQuery.matches) return;
        const { w, h } = boxes.pl;
        const from = [event.clientX, event.clientY];
        track(elements.pl, event, (move) => {
            const before = [boxes.pl.w, boxes.pl.h].join();
            resizeTo(w + (move.clientX - from[0]) / scale, shaded.pl ? h : h + (move.clientY - from[1]) / scale);
            if (before === [boxes.pl.w, boxes.pl.h].join()) return;
            moved = true;
            paint();
            onLayout();
        }, save);
    }

    for (const name of names) {
        const element = elements[name];
        element.addEventListener("pointerdown", (event) => {
            activate(name);
            if (event.button !== 0 || compactQuery.matches) return;
            if (event.target.closest("button, input, a, canvas, [data-no-drag]")) return;
            event.preventDefault();
            drag(name, event);
        });
        element.addEventListener("focusin", () => activate(name));
        /* Duplo clique na barra de título encolhe a janela. */
        element.addEventListener("dblclick", (event) => {
            if (event.target.closest(".wa-titlebar") && !event.target.closest("button, input, canvas")) shade(name);
        });
    }

    return {
        layout, restore, activate, toggle, shade, resize,
        isOpen: (name) => open[name],
        isShaded: (name) => shaded[name],
        isMinimized: () => minimized,
        isZoomed: () => zoomed,
        scale: () => scale,
        width: () => boxes.pl.w,
        minimize(force = !minimized) {
            minimized = force;
            paint();
        },
        zoom() {
            zoomed = !zoomed;
            moved = false;
            layout();
            save();
        },
        reset() {
            Object.assign(open, { main: true, eq: true, pl: true });
            Object.assign(shaded, { main: false, eq: false, pl: false });
            resizeTo(DEFAULT_BOXES.pl.w, DEFAULT_BOXES.pl.h);
            zoomed = true;
            moved = minimized = false;
            layout();
            save();
        }
    };
}

/** Acompanha um arraste até soltar, com captura do ponteiro. */
export function track(element, event, onMove, onEnd = () => {}) {
    const id = event.pointerId;
    const from = [event.clientX, event.clientY];
    let held = false;
    const move = (next) => {
        if (next.pointerId !== id) return;
        /* Capturar já no toque desviaria o clique e o duplo clique para
           `element`; por isso a captura espera o primeiro movimento. */
        if (!held) {
            if (next.clientX === from[0] && next.clientY === from[1]) return;
            held = true;
            try {
                element.setPointerCapture(id);
            } catch (error) {
                /* ponteiro sintético */
            }
        }
        onMove(next);
    };
    const end = (next) => {
        if (next.pointerId !== id) return;
        for (const type of ["pointerup", "pointercancel"]) window.removeEventListener(type, end);
        window.removeEventListener("pointermove", move);
        onEnd(next);
    };
    window.addEventListener("pointermove", move);
    for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, end);
}
