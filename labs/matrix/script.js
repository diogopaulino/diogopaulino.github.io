/**
 * Matrix - chuva digital.
 *
 * Renderização: os glifos são pré-desenhados uma única vez num atlas offscreen
 * (com espelhamento horizontal opcional) e depois compostos
 * com drawImage, o que permite milhares de células por frame sem custo de texto.
 * Cada camada guarda os glifos numa grade fixa: os streams só controlam a
 * posição da cabeça, então glifos que já passaram continuam mutando no lugar.
 */
(function () {
    'use strict';

    const canvas = document.getElementById('matrix');
    const ctx = canvas.getContext('2d', { alpha: false });

    const STORAGE_KEY = 'labs:matrix:v1';
    const FONT_STACK = "'MS Gothic', 'Osaka-Mono', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', 'Noto Sans JP', monospace";
    const ATLAS_COLS = 12;
    const CELL_RATIO = 1.035;

    const GLYPH_SETS = {
        matrix: 'ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍｦｲｸｺｿﾁﾄﾉﾌﾔﾖﾙﾚﾛﾝ0123456789:"=*+<>¦',
        kana: 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ',
        binary: '01',
        latin: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
        terminal: '<>[]{}()/\\|=+-*#@$%&!?:;.,^~_'
    };

    const PRESETS = {
        matrix: { body: '#47ff80', head: '#e4fff2', glow: '#04ff63', bg: '#000000' },
        reloaded: { body: '#8fff2b', head: '#f4ffd8', glow: '#b6ff3d', bg: '#010400' },
        nabucodonosor: { body: '#ffb000', head: '#fff2cf', glow: '#ff8a00', bg: '#070300' },
        sentinela: { body: '#ff2d2d', head: '#ffdbdb', glow: '#ff0033', bg: '#080000' },
        pilulaazul: { body: '#2ea8ff', head: '#dcefff', glow: '#0077ff', bg: '#000308' },
        fantasma: { body: '#c8f7ff', head: '#ffffff', glow: '#9fe8ff', bg: '#000203' }
    };

    // Camadas de profundidade: as de trás são menores, mais lentas e mais fracas.
    const DEPTH_LAYERS = {
        1: [{ scale: 1, alpha: 1, speed: 1 }],
        2: [
            { scale: 0.69, alpha: 0.33, speed: 0.7 },
            { scale: 1, alpha: 1, speed: 1 }
        ],
        3: [
            { scale: 0.44, alpha: 0.18, speed: 0.52 },
            { scale: 0.72, alpha: 0.36, speed: 0.76 },
            { scale: 1, alpha: 1, speed: 1 }
        ]
    };

    const DEFAULTS = {
        preset: 'matrix',
        glyphSet: 'matrix',
        depth: 2,
        speed: 1,
        fontSize: 19,
        trail: 1,
        density: 100,
        mutation: 1,
        glow: 1,
        mirror: true,
        floor: false,
        flicker: true,
        scanlines: true,
        vignette: true,
        sound: false,
        message: ''
    };

    const settings = Object.assign({}, DEFAULTS, loadSettings());

    let dpr = 1;
    let width = 0;
    let height = 0;
    let glyphs = [];
    let layers = [];
    let pulses = [];
    let messageStreams = [];
    let messageTimer = 2;
    let paused = false;
    let needsDraw = true; // pausado, só repinta quando algo muda (bateria agradece)
    let lastTime = 0;
    // Qualidade adaptativa: se o frame não fecha em ~40 fps, a resolução interna
    // cai em degraus (nunca abaixo de 1 px de canvas por px de CSS).
    let qualityScale = 1;
    let perfAccum = 0;
    let perfFrames = 0;
    let perfStrikes = 0;

    // prefers-reduced-motion: sem abertura automática, sem cintilação e chuva
    // a 45% da velocidade (o efeito continua, só não agride).
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let motionScale = reducedMotionQuery.matches ? 0.45 : 1;
    if (reducedMotionQuery.addEventListener) {
        reducedMotionQuery.addEventListener('change', function (e) {
            motionScale = e.matches ? 0.45 : 1;
        });
    }
    let fpsAccum = 0;
    let fpsFrames = 0;
    const overlay = document.createElement('canvas');
    const background = document.createElement('canvas');
    const backCtx = background.getContext('2d', { alpha: false });
    let backgroundAge = 0;
    let projection = null;
    let floorPhase = 0;
    let horizonGlow;

    let shimmerTime = 0;
    const atlas = {
        sheet: document.createElement('canvas'),
        glow: document.createElement('canvas'),
        tile: 0, advance: 0, band: 0, distant: new Map()
    };

    // Queda do brilho ao longo do rastro, pré-calculada.
    const FALLOFF = new Float32Array(129);
    for (let i = 0; i <= 128; i++) {
        FALLOFF[i] = Math.pow(1 - i / 128, 1.02);
    }

    /* ------------------------------------------------------------------ */
    /* Persistência                                                        */
    /* ------------------------------------------------------------------ */

    function loadSettings() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return {};
            const data = JSON.parse(raw);
            const valid = {};
            for (const [key, fallback] of Object.entries(DEFAULTS)) {
                const value = data?.[key];
                if (typeof value !== typeof fallback) continue;
                if (key === 'depth' && ![1, 2, 3].includes(value)) continue;
                if (key === 'preset' && !Object.hasOwn(PRESETS, value)) continue;
                if (key === 'glyphSet' && !Object.hasOwn(GLYPH_SETS, value)) continue;
                if (typeof value === 'number' && key !== 'depth') {
                    const range = document.getElementById(key);
                    if (!(value >= +range.min && value <= +range.max)) continue;
                }
                valid[key] = key === 'message' ? value.slice(0, 42) : value;
            }
            return valid;
        } catch (err) {
            return {};
        }
    }

    function saveSettings() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        } catch (err) {
            /* localStorage pode estar indisponível em navegação privada. */
        }
        needsDraw = true;
    }

    /* ------------------------------------------------------------------ */
    /* Atlas de glifos                                                     */
    /* ------------------------------------------------------------------ */

    function preset() {
        return PRESETS[settings.preset] || PRESETS.matrix;
    }

    function randGlyph() {
        return (Math.random() * glyphs.length) | 0;
    }

    // Traços originais numa grade de 12 × 16. O desenho vetorial mantém o
    // mesmo peso e espaçamento mesmo sem uma fonte japonesa no dispositivo.
    const STROKES = {
        'ｱ': 'M1 2H11L8 8M5.5 6Q5.5 12 2 15',
        'ｲ': 'M1 10Q7 7 10 1M6.5 6V15',
        'ｳ': 'M6 1V4M1.5 8V4H10.5Q10 13 4 15',
        'ｴ': 'M2 3H10M6 3V13M1 13H11',
        'ｵ': 'M1 5H11M7.5 1V15L5 14M7 5Q5 10 1 12',
        'ｶ': 'M1 5H10.5L9.5 14H7M5 1Q5 11 1 15',
        'ｷ': 'M1 5L10 3.5M1 10.5L11 9M4.5 1L7 15',
        'ｸ': 'M5 1Q4 5 1 8M4.5 3H11Q9 12 3 15',
        'ｹ': 'M4 1L1 8M3 4H11M8 4Q8 12 4 15',
        'ｺ': 'M2 3H10V14M1 13H10',
        'ｻ': 'M1 5H11M3 2V9M8.5 1V7Q8.5 13 5 15',
        'ｼ': 'M2 1L5 3M1 6L4 8M2 14Q9 12 11 4',
        'ｽ': 'M2 2H10Q7 11 1 14M6.5 8.5L11 14',
        'ｾ': 'M1 7L11 4L8.5 9M4 1V12Q4 15 10 14',
        'ｿ': 'M1 2L4 7M10.5 2Q10 11 3 15',
        'ﾀ': 'M5 1Q4 5 1 8M4.5 3H11Q9 12 2 15M4 7L8 10',
        'ﾁ': 'M2 3L9 1M1 7H11M6.5 2Q7 12 3 15',
        'ﾂ': 'M1 3L2.5 7M5 2L6 6M11 3Q10 12 4 15',
        'ﾃ': 'M2 2H10M1 7H11M6.5 7Q6 13 3 15',
        'ﾄ': 'M4 1V15M4 6L10 10',
        'ﾅ': 'M1 6H11M7 1Q7 12 3 15',
        'ﾆ': 'M2 3H10M1 13H11',
        'ﾇ': 'M2 2H10Q8 11 1 15M3 6L10 13',
        'ﾈ': 'M5 1L7 2M1.5 5H10Q7 10 1 12M6 9V15M8 9L11 12',
        'ﾉ': 'M9 1Q8 11 2 15',
        'ﾊ': 'M4 3Q3 11 1 14M8 3Q10 8 11 14',
        'ﾋ': 'M2 1V12Q2 15 10 14M2 7L10 4',
        'ﾌ': 'M1 3H11Q10 12 3 15',
        'ﾍ': 'M1 9L4.5 3L11 13',
        'ﾎ': 'M1 5H11M6 1V15L4 14M3 9L1 13M9 9L11 13',
        'ﾏ': 'M1 3H11L6 11M3 8L8 15',
        'ﾐ': 'M2 1L10 4M3 7L9 9M2 12L10 15',
        'ﾑ': 'M7 1L1 14L10 12M8 8L11 15',
        'ﾒ': 'M10 1Q8 10 1 15M2 5L10 12',
        'ﾓ': 'M2 2H10M1 8H11M5 2V12Q5 15 10 14',
        'ﾔ': 'M1 7L11 4L9 9M3 1L6 15',
        'ﾕ': 'M2 4H9L8 13M1 13H11',
        'ﾖ': 'M2 2H10V14H1.5M3 8H10',
        'ﾗ': 'M2 2H10M1 6H11Q10 13 4 15',
        'ﾘ': 'M2.5 2V9M9 1V7Q9 13 4 15',
        'ﾙ': 'M4 3Q4 12 1 14M7 1V14Q10 12 11 8',
        'ﾚ': 'M3 1V14Q9 12 11 6',
        'ﾛ': 'M2 14V3H10V14M2 13H10',
        'ﾜ': 'M2 8V3H10.5Q10 13 4 15',
        'ﾝ': 'M1 2L5 5M2 14Q9 12 11 4',
        'ｦ': 'M1 2H11Q10 13 4 15M2 7H10',
        'ｰ': 'M1 7L2 8H11',
        '0': 'M2 4L4 1H8L10 4V12L8 15H4L2 12ZM3 12L9 4',
        '1': 'M3 4L6.5 1V15M3 15H10',
        '2': 'M2 4L4 1H8L10 3V6L2 13V15H10',
        '3': 'M2 1H10V2L5 7H8L10 9V13L8 15H4L2 13',
        '4': 'M8 15V1H7L1 10V11H11',
        '5': 'M10 1H2V7H8L10 9V13L8 15H4L2 13',
        '6': 'M9 1H6L2 6V13L4 15H8L10 13V9L8 7H2',
        '7': 'M2 4V1H10V3L5 15M5 8H9',
        '8': 'M4 1H8L10 3V6L8 8H4L2 6V3ZM4 8L2 10V13L4 15H8L10 13V10L8 8',
        '9': 'M10 9H4L2 7V3L4 1H8L10 3V10L6 15H3',
        ':': 'M6 4V5M6 11V12',
        '"': 'M3 1V5M8 1V5',
        '=': 'M1 5H11M1 11H11',
        '*': 'M6 2V14M1 5L11 11M1 11L11 5',
        '+': 'M6 3V13M1 8H11',
        '<': 'M9 2L2 8L9 14',
        '>': 'M3 2L10 8L3 14',
        '¦': 'M6 1V6M6 10V15'
    };

    // Mostra o mesmo desenho nos seletores, mesmo sem fontes orientais.
    function buildGlyphSamples() {
        const ns = 'http://www.w3.org/2000/svg';
        document.querySelectorAll('.glyph-sample').forEach(sample => {
            const chars = Array.from(sample.textContent);
            if (!chars.every(ch => STROKES[ch])) return;
            const svg = document.createElementNS(ns, 'svg');
            svg.setAttribute('viewBox', '0 0 ' + (chars.length * 14) + ' 18');
            chars.forEach((ch, i) => {
                const path = document.createElementNS(ns, 'path');
                path.setAttribute('transform', 'translate(' + (1 + i * 14) + ' 1)');
                path.setAttribute('d', STROKES[ch]);
                svg.append(path);
            });
            sample.replaceChildren(svg);
        });
    }

    function buildAtlas() {
        ui.controls.classList.toggle('mirrored', settings.mirror);
        glyphs = Array.from(GLYPH_SETS[settings.glyphSet] || GLYPH_SETS.matrix);
        const px = settings.fontSize * dpr;
        const tile = Math.ceil(px * .85) * 2;
        const rows = Math.ceil(glyphs.length / ATLAS_COLS);
        const colors = preset();

        atlas.distant.clear();
        atlas.tile = tile;
        atlas.advance = px * .715;
        // Um atlas único evita trocar a textura a cada cabeça. Cada faixa
        // guarda um estado do fósforo, da cauda verde até o núcleo branco.
        atlas.band = tile * rows;
        atlas.sheet.width = tile * ATLAS_COLS;
        atlas.sheet.height = atlas.band * 3;
        const c = atlas.sheet.getContext('2d');
        c.font = '600 ' + px + 'px monospace';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'bevel';
        c.lineCap = 'square';
        c.lineWidth = 1.66;
        c.shadowColor = colors.glow;

        const paths = glyphs.map(ch => STROKES[ch] ? new Path2D(STROKES[ch]) : null);
        for (let band = 0; band < 3; band++) {
            c.fillStyle = c.strokeStyle = band === 2 ? colors.head : colors.body;
            c.shadowBlur = px * [.16, .21, .30][band];
            for (let i = 0; i < glyphs.length; i++) {
                const x = (i % ATLAS_COLS) * tile;
                const y = Math.floor(i / ATLAS_COLS) * tile + band * atlas.band;
                const path = paths[i];
                c.save();
                c.beginPath();
                c.rect(x, y, tile, tile);
                c.clip();
                c.translate(x + tile / 2, y + tile / 2);
                if (settings.mirror) c.scale(-1, 1);
                if (path) {
                    c.scale(px / 20, px / 19);
                    c.translate(-6, -8);
                }
                if (path) c.stroke(path);
                else c.fillText(glyphs[i], 0, 0, atlas.advance * .9);
                if (band) {
                    c.globalAlpha = band === 2 ? 1 : .53;
                    c.shadowBlur = px * .13;
                    c.shadowColor = colors.head;
                    c.strokeStyle = c.fillStyle = band === 2 ? '#fff' : colors.head;
                    if (path) c.stroke(path);
                    else c.fillText(glyphs[i], 0, 0, atlas.advance * .9);
                }
                c.restore();
            }
        }

        // O halo largo acompanha cada coluna. A textura já sai desfocada,
        // então não precisamos reduzir e ampliar o quadro inteiro a cada ciclo.
        const glow = atlas.glow.getContext('2d');
        atlas.glow.width = 64;
        atlas.glow.height = 128;
        glow.scale(32, 112);
        const light = glow.createRadialGradient(1, 1, 0, 1, 1, 1);
        light.addColorStop(0, hexToRgba(colors.glow, .36));
        light.addColorStop(.32, hexToRgba(colors.glow, .14));
        light.addColorStop(.75, hexToRgba(colors.glow, .026));
        light.addColorStop(1, 'transparent');
        glow.fillStyle = light;
        glow.fillRect(0, 0, 2, 1);
        glow.setTransform(32, 0, 0, -16, 0, 128);
        glow.fillRect(0, 0, 2, 1);
    }

    /* ------------------------------------------------------------------ */
    /* Camadas e streams                                                   */
    /* ------------------------------------------------------------------ */

    // Pré-reduz e desfoca a camada distante uma só vez, em vez de
    // redimensionar milhares de glifos individuais a cada quadro.
    function atlasFor(scale) {
        if (scale === 1) return atlas;
        if (atlas.distant.has(scale)) return atlas.distant.get(scale);
        const tile = Math.ceil(atlas.tile * scale * .5) * 2;
        const sheet = document.createElement('canvas');
        sheet.width = tile * ATLAS_COLS;
        sheet.height = tile * (atlas.band / atlas.tile);
        const c = sheet.getContext('2d');
        c.filter = 'blur(' + Math.max(.65, tile * .041) + 'px)';
        c.drawImage(atlas.sheet, 0, 0, atlas.sheet.width, atlas.band, 0, 0, sheet.width, sheet.height);
        const distant = { tile, sheet, band: 0 };
        atlas.distant.set(scale, distant);
        return distant;
    }

    function startStream(layer, stream, spread) {
        // A cauda ocupa uma fração da tela, com limites em linhas para
        // preservar detalhes tanto no celular deitado quanto em monitores altos.
        const span = Math.min(52, Math.max(22, layer.rows * .83));
        stream.length = Math.round(span * (.44 + Math.random() * .97));
        stream.len = Math.max(3, Math.round(stream.length * settings.trail));
        stream.speed = 7 + Math.random() * 13;
        stream.bright = .57 + Math.random() * .64;
        stream.hot = Math.random() < .79;
        // Distribuir pela trajetória inteira evita uma onda de reinícios e
        // uma faixa vazia no topo alguns segundos depois de abrir a página.
        stream.y = spread ? Math.random() * (layer.rows + stream.len) : -Math.random() * 4;
    }

    function seedStreams(layer) {
        const count = Math.max(1, Math.round(layer.cols * layer.scale * settings.density * .0108));
        const streams = layer.streams;
        if (count < streams.length) streams.length = count;
        for (const stream of streams) {
            stream.len = Math.max(3, Math.round(stream.length * settings.trail));
        }

        // Um sorteio sem reposição na primeira passagem evita amontoar as
        // colunas no mesmo pixel. As passagens seguintes preenchem intervalos.
        const order = layer.order;
        while (streams.length < count) {
            const i = streams.length % layer.cols;
            const j = i + Math.floor(Math.random() * (layer.cols - i));
            [order[i], order[j]] = [order[j], order[i]];
            const stream = { x: order[i] };
            startStream(layer, stream, true);
            streams.push(stream);
        }
    }

    function buildLayers() {
        const configs = DEPTH_LAYERS[settings.depth] || DEPTH_LAYERS[2];
        const previous = layers;
        layers = configs.map(function (cfg) {
            const cellW = Math.max(3, atlas.advance * cfg.scale);
            const cellH = Math.max(4, settings.fontSize * dpr * CELL_RATIO * cfg.scale);
            const cols = Math.max(1, Math.ceil(width / cellW));
            const rows = Math.max(1, Math.ceil(height / cellH));
            // Reuso em tela cheia, ao alternar profundidade ou reduzir o DPR.
            const old = previous.find(l => l.scale === cfg.scale && l.cols === cols &&
                l.rows === rows && l.glyphSet === settings.glyphSet);
            if (old) {
                old.cellW = cellW;
                old.cellH = cellH;
                seedStreams(old);
                return old;
            }

            const grid = new Uint8Array(cols * rows);
            const energy = new Float32Array(grid.length);
            for (let i = 0; i < grid.length; i++) {
                grid[i] = randGlyph();
                energy[i] = Math.random();
            }
            const layer = {
                scale: cfg.scale, alpha: cfg.alpha, speedMul: cfg.speed,
                cellW, cellH, cols, rows, grid, energy,
                glyphSet: settings.glyphSet, mutations: 0, streams: [],
                order: Array.from({ length: cols }, (_, i) => i)
            };
            seedStreams(layer);
            return layer;
        });
        for (const message of messageStreams) message.x %= front().cols;
    }

    function front() {
        return layers[layers.length - 1];
    }

    /* ------------------------------------------------------------------ */
    /* Dimensionamento                                                     */
    /* ------------------------------------------------------------------ */

    function resize() {
        const ratio = window.LabRuntime?.canvasRatio?.() ?? Math.min(window.devicePixelRatio || 1, 2);
        dpr = Math.min(ratio, Math.max(1, ratio * qualityScale));
        width = Math.max(1, Math.round(window.innerWidth * dpr));
        height = Math.max(1, Math.round(window.innerHeight * dpr));

        canvas.width = width;
        canvas.height = height;
        background.width = width;
        background.height = height;
        canvas.style.width = window.innerWidth + 'px';
        canvas.style.height = window.innerHeight + 'px';

        buildAtlas();
        buildLayers();
        buildOverlays();
        needsDraw = true;
    }

    function buildOverlays() {
        // A vinheta e a trama CRT são estáticas. Uma camada pré-composta
        // substitui o cálculo do gradiente e do padrão em milhões de pixels.
        overlay.width = width;
        overlay.height = height;
        const screen = overlay.getContext('2d');
        if (settings.scanlines) {
            const unit = Math.max(1, Math.round(dpr));
            screen.fillStyle = 'rgba(0, 0, 0, .12)';
            for (let y = 0; y < height; y += unit * 3) screen.fillRect(0, y, width, unit);
        }
        if (settings.vignette) {
            const radius = Math.max(width, height) * .75;
            const edge = screen.createRadialGradient(
                width / 2, height / 2, radius * .32,
                width / 2, height / 2, radius
            );
            edge.addColorStop(0, 'transparent');
            edge.addColorStop(.65, 'rgba(0, 0, 0, .18)');
            edge.addColorStop(1, 'rgba(0, 0, 0, .72)');
            screen.fillStyle = edge;
            screen.fillRect(0, 0, width, height);
        }
        horizonGlow = ctx.createLinearGradient(0, height * .66, 0, height);
        horizonGlow.addColorStop(0, 'transparent');
        horizonGlow.addColorStop(.47, hexToRgba(preset().glow, .04));
        horizonGlow.addColorStop(.53, hexToRgba(preset().glow, .26));
        horizonGlow.addColorStop(.7, hexToRgba(preset().glow, .06));
        horizonGlow.addColorStop(1, 'transparent');
    }

    /* ------------------------------------------------------------------ */
    /* Atualização                                                         */
    /* ------------------------------------------------------------------ */

    function update(dt) {
        shimmerTime += dt * 5;
        backgroundAge += dt;
        for (const layer of layers) {
            const step = layer.speedMul * settings.speed * motionScale * dt;
            for (const stream of layer.streams) {
                const prev = Math.floor(stream.y);
                stream.y += stream.speed * step;
                // Preenche também as linhas atravessadas entre dois frames.
                for (let row = Math.max(0, prev + 1); row <= stream.y && row < layer.rows; row++) {
                    const index = row * layer.cols + stream.x;
                    layer.grid[index] = randGlyph();
                    layer.energy[index] = Math.random();
                }
                if (stream.y - stream.len > layer.rows) startStream(layer, stream, false);
            }

            // Acumular a parte fracionária independe do FPS até em grades pequenas.
            layer.mutations += layer.grid.length * .66 * settings.mutation * dt * motionScale;
            while (layer.mutations >= 1) {
                const index = Math.floor(Math.random() * layer.grid.length);
                layer.grid[index] = randGlyph();
                layer.energy[index] = Math.random();
                layer.mutations--;
            }
        }

        for (let i = pulses.length - 1; i >= 0; i--) {
            const pulse = pulses[i];
            pulse.r += pulse.speed * dt;
            pulse.life -= dt;
            if (pulse.life <= 0) pulses.splice(i, 1);
        }

        floorPhase = (floorPhase + dt * settings.speed * motionScale * .9) % 1;
        if (projection && (projection.age += dt) >= 4) projection = null;
        updateMessages(dt);
    }

    function updateMessages(dt) {
        const layer = front();

        if (settings.message) {
            messageTimer -= dt;
            if (messageTimer <= 0) {
                spawnMessage();
                messageTimer = 4 + Math.random() * 5;
            }
        }

        for (let i = messageStreams.length - 1; i >= 0; i--) {
            const stream = messageStreams[i];
            stream.y += stream.speed * settings.speed * motionScale * dt;
            if (stream.y - stream.chars.length > layer.rows) {
                messageStreams.splice(i, 1);
            }
        }
    }

    function spawnMessage() {
        const text = settings.message.trim().toUpperCase();
        if (!text) return;

        const layer = front();
        messageStreams.push({
            x: (Math.random() * layer.cols) | 0,
            y: -text.length - 2,
            speed: 5 + Math.random() * 4,
            chars: Array.from(text)
        });

        if (messageStreams.length > 4) messageStreams.shift();
    }

    /* ------------------------------------------------------------------ */
    /* Desenho                                                             */
    /* ------------------------------------------------------------------ */

    function draw() {
        const colors = preset();

        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        // Os planos desfocados levam mais tempo para avançar uma linha.
        // Reaproveita o fundo por até 1/18 s, exceto em interações, troca de
        // ajustes ou velocidades altas. A simulação continua em todos os frames.
        if (layers.length > 1) {
            if (needsDraw || pulses.length || backgroundAge * Math.max(1, settings.speed) >= 1 / 18) {
                backCtx.globalAlpha = 1;
                backCtx.fillStyle = colors.bg;
                backCtx.fillRect(0, 0, width, height);
                for (let l = 0; l < layers.length - 1; l++) drawLayer(layers[l], backCtx);
                backgroundAge = 0;
            }
            ctx.drawImage(background, 0, 0);
        } else {
            ctx.fillStyle = colors.bg;
            ctx.fillRect(0, 0, width, height);
        }
        drawLayer(front(), ctx);

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'lighter';
        if (settings.floor) drawFloor(colors);
        drawPulses(colors);
        drawMessages(colors);

        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;

        if (settings.scanlines || settings.vignette) ctx.drawImage(overlay, 0, 0);
        if (projection) drawProjection(colors);
    }

    // Plano em perspectiva. As faixas aceleram conforme se aproximam
    // da câmera (z²). Os reflexos usam os mesmos glifos da camada frontal.
    function drawFloor(colors) {
        const y = height * .84;
        ctx.globalAlpha = 1;
        ctx.fillStyle = horizonGlow;
        ctx.fillRect(0, height * .66, width, height * .34);
        ctx.strokeStyle = colors.body;
        ctx.lineWidth = dpr;
        ctx.beginPath();
        const cx = width / 2;
        const n = Math.ceil(width / (74 * dpr));
        for (let i = -n; i <= n; i++) {
            const offset = cx * i / (n / 2);
            ctx.moveTo(cx + offset * .24, y);
            ctx.lineTo(cx + offset, height);
        }
        for (let i = 0; i < 9; i++) {
            const z = (i + (reducedMotionQuery.matches ? 0 : floorPhase)) / 9;
            const row = y + (height - y) * z * z;
            ctx.moveTo(0, row);
            ctx.lineTo(width, row);
        }
        ctx.globalAlpha = .22;
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    function drawPulses(colors) {
        ctx.lineWidth = 1.3 * dpr;
        ctx.strokeStyle = colors.head;
        for (const pulse of pulses) {
            ctx.globalAlpha = pulse.life * .6;
            ctx.beginPath();
            ctx.arc(pulse.x, pulse.y, pulse.r + 4 * dpr, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    function drawProjection(colors) {
        const { chars, age } = projection;
        const still = paused || reducedMotionQuery.matches;
        const visible = still ? chars.length : Math.floor(chars.length * Math.min(1, age / 1.1));
        const message = chars.map((c, i) => i < visible ? c : glyphs[(i + Math.floor(age * 20)) % glyphs.length]).join('');
        ctx.save();
        ctx.globalAlpha = Math.min(1, (4 - age) / .7);
        ctx.fillStyle = 'rgba(0, 0, 0, .84)';
        const font = Math.max(16 * dpr, Math.min(44 * dpr, width / (chars.length * .74)));
        const half = Math.ceil(chars.length / 2);
        const lines = chars.length * font * .65 > width * .92
            ? [Array.from(message).slice(0, half).join(''), Array.from(message).slice(half).join('')] : [message];
        const h = font * (lines.length + 1.3);
        ctx.fillRect(0, (height - h) / 2, width, h);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 ' + font + 'px monospace';
        ctx.fillStyle = colors.head;
        ctx.shadowColor = colors.glow;
        ctx.shadowBlur = 14 * dpr;
        lines.forEach((line, i) => ctx.fillText(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * font * 1.2, width * .94));
        ctx.restore();
    }

    function drawLayer(layer, ctx) {
        const { tile, sheet, band: stride } = atlasFor(layer.scale);
        const half = tile / 2;
        const { cellW, cellH, cols, rows, grid, energy } = layer;
        // Recorta a margem transparente da célula durante a composição.
        const padX = Math.max(0, Math.floor(half - cellW * .78));
        const padY = Math.max(0, Math.floor(half - cellH * .71));
        const w = tile - padX * 2;
        const h = tile - padY * 2;
        const hasPulses = pulses.length > 0;
        const horizon = settings.floor ? height * .84 : Infinity;
        const reflect = settings.floor && layer === front();
        const flicker = settings.flicker && motionScale === 1;

        for (const stream of layer.streams) {
            const head = Math.floor(stream.y);
            if (head < 0) continue;
            const fraction = stream.y - head;
            const cx = Math.round((stream.x + .5) * cellW);
            const base = stream.bright * layer.alpha;
            const len = stream.len;
            const hot = stream.hot && layer === front();
            const lead = (stream.y + .18) * cellH;

            if (settings.glow && lead < horizon && layer === front()) {
                const span = Math.min(14, len * .60) * cellH;
                const radius = cellW * (hot ? 2.7 : 1.65);
                ctx.globalAlpha = Math.min(1, base * settings.glow * (hot ? .94 : .52));
                ctx.drawImage(atlas.glow, cx - radius, lead - span, radius * 2, span * 8 / 7);
            }

            for (let i = Math.max(0, head - rows + 1); i <= len && i <= head; i++) {
                const row = head - i;
                const cy = Math.round((row + .5) * cellH);
                if (cy > horizon) continue;
                const index = row * cols + stream.x;
                const charge = energy[index];
                // O glifo fica preso à grade. A frente avança uma linha por
                // vez, enquanto a luz e a exposição da cauda decaem sem saltos.
                let a = FALLOFF[Math.min(128, ((i + fraction) / len * 128) | 0)] * base;
                if (i > 1) {
                    a *= .44 + .82 * charge;
                    if (flicker) a *= .96 + .12 * Math.sin(shimmerTime + 54 * charge);
                }
                if (hasPulses) a += pulseBoost(cx, cy, index, grid);
                if (a <= .024) continue;

                const gi = grid[index];
                const band = hot && i < 2 ? 2 - i : 0;
                const sx = (gi % ATLAS_COLS) * tile;
                const sy = Math.floor(gi / ATLAS_COLS) * tile;
                // Enquanto uma célula acende, a anterior continua quente
                // por uma fração de passo. A 7 linhas/s o brilho persiste
                // mais tempo do que a 20 linhas/s, sem deslocar a tipografia.
                const rise = band === 2 ? .55 + .45 * Math.min(1, fraction * 3) : 1;
                ctx.globalAlpha = Math.min(1, band ? a * 1.48 : a) * rise;
                ctx.drawImage(sheet, sx + padX, sy + padY + band * stride, w, h,
                    cx - w / 2, cy - h / 2, w, h);
                if (band === 1) {
                    ctx.globalAlpha = (1 - fraction) * .84;
                    ctx.drawImage(sheet, sx + padX, sy + padY + 2 * stride, w, h,
                        cx - w / 2, cy - h / 2, w, h);
                }
                if (reflect && cy > height * .60) {
                    const depth = (horizon - cy) / (height * .24);
                    const stretch = (cx - width * .5) * .34 * depth;
                    ctx.globalAlpha = Math.min(1, a * .72 * (1 - depth));
                    ctx.drawImage(atlas.sheet, sx, sy, tile, tile,
                        cx + stretch - half, horizon + depth * height * .16 - half * .7, tile, tile * .7);
                }
            }
        }
    }

    function pulseBoost(cx, cy, index, grid) {
        let boost = 0;
        for (let p = 0; p < pulses.length; p++) {
            const pulse = pulses[p];
            const dx = cx - pulse.x;
            const dy = cy - pulse.y;
            const d = Math.sqrt(dx * dx + dy * dy);
            const k = 1 - Math.abs(d - pulse.r) / pulse.band;
            if (k > 0) {
                boost += k * pulse.life * 0.9;
                if (k > 0.55 && Math.random() < 0.25) grid[index] = randGlyph();
            }
        }
        return boost;
    }

    function drawMessages(colors) {
        if (!messageStreams.length) return;

        const layer = front();
        const fontPx = Math.round(settings.fontSize * dpr);

        ctx.font = fontPx + 'px ' + FONT_STACK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = colors.glow;
        ctx.shadowBlur = fontPx * 0.5;

        for (let m = 0; m < messageStreams.length; m++) {
            const stream = messageStreams[m];
            const headRow = Math.floor(stream.y);
            const cx = (stream.x + 0.5) * layer.cellW;
            const total = stream.chars.length;

            for (let i = 0; i < total; i++) {
                const row = headRow - i;
                if (row < 0) break;
                if (row >= layer.rows) continue;

                const a = Math.max(0, 1 - i / (total * 1.35));
                if (a <= 0.03) continue;

                ctx.globalAlpha = a;
                ctx.fillStyle = i === 0 ? colors.head : colors.body;
                // Invertido para a frase ser lida de cima para baixo.
                ctx.fillText(stream.chars[total - 1 - i], cx, (row + 0.5) * layer.cellH);
            }
        }

        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    }

    /* ------------------------------------------------------------------ */
    /* Loop                                                                */
    /* ------------------------------------------------------------------ */

    function frame(now) {
        if (!lastTime) lastTime = now;
        const raw = (now - lastTime) / 1000;
        const dt = Math.min(raw, 0.1);
        lastTime = now;

        // Pausado: nada muda, então nada é desenhado (antes repintava 60×/s).
        if (paused && !needsDraw) return;

        fpsAccum += raw;
        fpsFrames++;
        if (fpsAccum >= 0.5) {
            ui.fps.textContent = paused ? '—' : Math.round(fpsFrames / fpsAccum);
            fpsAccum = 0;
            fpsFrames = 0;
        }

        if (!paused) {
            update(dt);
            adaptQuality(raw);
        }
        draw();
        needsDraw = false;
    }

    /** Mede ~2 s de frames; três janelas seguidas abaixo de 40 fps baixam a resolução. */
    function adaptQuality(raw) {
        if (raw > 0.25 || qualityScale <= 0.5 || dpr <= 1) return; // ignora voltas de aba
        perfAccum += raw;
        perfFrames++;
        if (perfAccum < 2) return;
        const fps = perfFrames / perfAccum;
        perfAccum = 0;
        perfFrames = 0;
        perfStrikes = fps < 40 ? perfStrikes + 1 : 0;
        if (perfStrikes >= 3) {
            perfStrikes = 0;
            qualityScale = Math.max(0.5, qualityScale - 0.25);
            resize();
        }
    }

    /* ------------------------------------------------------------------ */
    /* Áudio                                                               */
    /* ------------------------------------------------------------------ */

    const Sound = (function () {
        let actx = null;
        let master = null;
        let nodes = [];

        function ensure() {
            if (actx) return actx;
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            actx = new AC();
            master = actx.createGain();
            master.gain.value = 0;
            master.connect(actx.destination);
            return actx;
        }

        function start() {
            if (!ensure()) return;
            if (actx.state === 'suspended') actx.resume();
            if (nodes.length) {
                master.gain.setTargetAtTime(0.09, actx.currentTime, 0.6);
                return;
            }

            const filter = actx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 240;
            filter.Q.value = 0.7;
            filter.connect(master);

            [55, 82.5, 110].forEach(function (freq, i) {
                const osc = actx.createOscillator();
                const gain = actx.createGain();
                osc.type = i === 2 ? 'triangle' : 'sawtooth';
                osc.frequency.value = freq;
                osc.detune.value = (i - 1) * 7;
                gain.gain.value = 0.35 / (i + 1);
                osc.connect(gain);
                gain.connect(filter);
                osc.start();
                nodes.push(osc);
            });

            // Respiração lenta do zumbido, para não soar estático.
            const lfo = actx.createOscillator();
            const lfoGain = actx.createGain();
            lfo.frequency.value = 0.07;
            lfoGain.gain.value = 90;
            lfo.connect(lfoGain);
            lfoGain.connect(filter.frequency);
            lfo.start();
            nodes.push(lfo);

            master.gain.setTargetAtTime(0.09, actx.currentTime, 1.2);
        }

        function stop() {
            if (!actx || !master) return;
            master.gain.setTargetAtTime(0, actx.currentTime, 0.4);
        }

        function blip() {
            if (!actx || !settings.sound) return;
            const t = actx.currentTime;
            const osc = actx.createOscillator();
            const gain = actx.createGain();
            osc.type = 'square';
            osc.frequency.value = 620 + Math.random() * 900;
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(0.04, t + 0.004);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
            osc.connect(gain);
            gain.connect(master);
            osc.start(t);
            osc.stop(t + 0.07);
        }

        // Aba oculta: o zumbido não continua tocando em segundo plano.
        document.addEventListener('visibilitychange', function () {
            if (!actx) return;
            const change = document.hidden ? actx.suspend() : settings.sound && actx.resume();
            if (change) change.catch(function () { });
        });

        return { start: start, stop: stop, blip: blip };
    })();

    /* ------------------------------------------------------------------ */
    /* Sequência de abertura                                               */
    /* ------------------------------------------------------------------ */

    const BOOT_SEQUENCE = ['Sinal detectado.', 'Conexão estabelecida.'];
    const boot = {
        el: document.getElementById('boot'),
        text: document.getElementById('bootText'),
        skip: document.getElementById('bootSkip'),
        timer: 0,
        active: false
    };

    function endBoot() {
        if (!boot.active) return;
        boot.active = false;
        clearTimeout(boot.timer);
        boot.el.classList.add('fading');
        boot.timer = setTimeout(function () {
            boot.el.close();
            boot.el.hidden = true;
            boot.el.classList.remove('fading');
            markPointerActive();
        }, reducedMotionQuery.matches ? 0 : 200);
    }

    function runBoot() {
        clearTimeout(boot.timer);
        boot.active = true;
        boot.el.hidden = false;
        boot.el.classList.remove('fading');
        boot.el.showModal();

        // O tempo da abertura independe da taxa de quadros e do custo do efeito.
        const start = performance.now();
        function type() {
            const elapsed = performance.now() - start;
            const second = elapsed >= 700;
            const line = BOOT_SEQUENCE[second ? 1 : 0];
            const age = second ? elapsed - 700 : elapsed;
            const count = reducedMotionQuery.matches ? line.length : 1 + Math.floor(age / 21);
            if (count <= line.length && line[count - 1] !== ' ') Sound.blip();
            boot.text.textContent = line.slice(0, count);
            if (elapsed >= 1700) endBoot();
            else boot.timer = setTimeout(type, count < line.length ? 21 : Math.max(0, (second ? 1700 : 700) - elapsed));
        }
        type();
    }

    boot.el.addEventListener('cancel', function (event) {
        event.preventDefault();
        endBoot();
    });
    boot.skip.addEventListener('click', endBoot);

    /* ------------------------------------------------------------------ */
    /* Interface                                                           */
    /* ------------------------------------------------------------------ */

    const ui = {
        fps: document.getElementById('fps'),
        streamCount: document.getElementById('streamCount'),
        controls: document.getElementById('controls'),
        toggleControls: document.getElementById('toggleControls'),
        closeControls: document.getElementById('closeControls'),
        cinema: document.getElementById('cinema'),
        cinemaTools: document.getElementById('cinemaTools'),
        cinemaPause: document.getElementById('cinemaPause'),
        cinemaExit: document.getElementById('cinemaExit'),
        fullscreen: document.getElementById('fullscreen'),
        message: document.getElementById('message')
    };

    const SLIDERS = {
        speed: function (v) { return v.toFixed(1) + 'x'; },
        fontSize: function (v) { return Math.round(v) + 'px'; },
        trail: function (v) { return v.toFixed(1) + 'x'; },
        density: function (v) { return Math.round(v) + '%'; },
        mutation: function (v) { return v.toFixed(1) + 'x'; },
        glow: function (v) { return v.toFixed(2) + 'x'; }
    };

    const SWITCHES = ['floor', 'mirror', 'flicker', 'scanlines', 'vignette', 'sound'];

    function selectGroup(selector, attr, value) {
        document.querySelectorAll(selector).forEach(function (btn) {
            const selected = btn.dataset[attr] === String(value);
            btn.classList.toggle('is-active', selected);
            btn.setAttribute('aria-pressed', String(selected));
        });
    }

    function applyPresetColors() {
        const colors = preset();
        const root = document.documentElement.style;
        root.setProperty('--mx', colors.body);
        root.setProperty('--mx-glow', hexToRgba(colors.glow, 0.28));
        root.setProperty('--panel-border', hexToRgba(colors.body, 0.16));

        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = colors.bg;
    }

    function hexToRgba(hex, alpha) {
        const value = parseInt(hex.slice(1), 16);
        const r = (value >> 16) & 255;
        const g = (value >> 8) & 255;
        const b = value & 255;
        return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
    }

    function syncUI() {
        selectGroup('.preset-btn', 'preset', settings.preset);
        selectGroup('.glyph-btn', 'glyphs', settings.glyphSet);
        selectGroup('.depth-btn', 'depth', settings.depth);

        Object.keys(SLIDERS).forEach(function (key) {
            const input = document.getElementById(key);
            const label = document.getElementById(key + 'Value');
            input.value = settings[key];
            label.textContent = SLIDERS[key](Number(settings[key]));
        });

        SWITCHES.forEach(function (key) {
            document.getElementById(key).checked = Boolean(settings[key]);
        });

        ui.message.value = settings.message;
        document.getElementById('injectMessage').disabled = !settings.message.trim();
        applyPresetColors();
    }

    document.querySelectorAll('.preset-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
            settings.preset = btn.dataset.preset;
            selectGroup('.preset-btn', 'preset', settings.preset);
            applyPresetColors();
            buildOverlays();
            buildAtlas();
            saveSettings();
        });
    });

    document.querySelectorAll('.glyph-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
            settings.glyphSet = btn.dataset.glyphs;
            selectGroup('.glyph-btn', 'glyphs', settings.glyphSet);
            buildAtlas();
            // Os índices da grade pertencem ao alfabeto selecionado.
            buildLayers();
            saveSettings();
        });
    });

    document.querySelectorAll('.depth-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
            settings.depth = Number(btn.dataset.depth);
            selectGroup('.depth-btn', 'depth', settings.depth);
            buildLayers();
            saveSettings();
        });
    });

    Object.keys(SLIDERS).forEach(function (key) {
        const input = document.getElementById(key);
        const label = document.getElementById(key + 'Value');

        input.addEventListener('input', function () {
            const value = Number(input.value);
            settings[key] = value;
            label.textContent = SLIDERS[key](value);

            if (key === 'fontSize') {
                buildAtlas();
                buildLayers();
            } else if (key === 'density' || key === 'trail') {
                layers.forEach(seedStreams);
            }

            saveSettings();
        });
    });

    SWITCHES.forEach(function (key) {
        const input = document.getElementById(key);
        input.addEventListener('change', function () {
            settings[key] = input.checked;

            if (key === 'mirror') buildAtlas();
            if (key === 'scanlines' || key === 'vignette') buildOverlays();
            if (key === 'sound') {
                if (input.checked) Sound.start();
                else Sound.stop();
            }

            saveSettings();
        });
    });

    ui.message.addEventListener('input', function () {
        settings.message = ui.message.value;
        document.getElementById('injectMessage').disabled = !settings.message.trim();
        if (!settings.message.trim()) {
            projection = null;
            messageStreams.length = 0;
        }
        saveSettings();
    });

    ui.message.addEventListener('keydown', function (event) {
        if (event.isComposing || event.key !== 'Enter') return;
        // O foco volta para o botão de ajustes. O mesmo Enter não deve reabri-lo.
        event.preventDefault();
        projectMessage();
    });

    function projectMessage() {
        const message = settings.message.trim();
        if (!message) return;
        setControls(false);
        projection = { chars: Array.from(message.toUpperCase()), age: 0 };
        messageTimer = 4;
        if (paused) setPaused(false);
        needsDraw = true;
    }
    document.getElementById('injectMessage').addEventListener('click', projectMessage);
    document.getElementById('replayIntro').addEventListener('click', function () {
        setControls(false);
        runBoot();
    });

    // O canvas já tem a composição final, sem o painel e os botões sobrepostos.
    const capture = document.getElementById('capture');
    const captureStatus = document.getElementById('captureStatus');
    capture.addEventListener('click', function () {
        if (capture.getAttribute('aria-busy') === 'true') return;
        const size = canvas.width + ' × ' + canvas.height;
        capture.setAttribute('aria-busy', 'true');
        canvas.toBlob(function (blob) {
            capture.removeAttribute('aria-busy');
            if (!blob) {
                captureStatus.textContent = 'Não foi possível criar a imagem. Tente novamente.';
                return;
            }
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = 'matrix-' + Date.now() + '.png';
            link.click();
            captureStatus.textContent = 'PNG gerado · ' + size + ' px';
            setTimeout(function () { URL.revokeObjectURL(link.href); }, 30000);
        }, 'image/png');
    });

    document.getElementById('random').addEventListener('click', function () {
        const presetKeys = Object.keys(PRESETS);
        const glyphKeys = Object.keys(GLYPH_SETS);

        settings.preset = presetKeys[(Math.random() * presetKeys.length) | 0];
        settings.glyphSet = glyphKeys[(Math.random() * glyphKeys.length) | 0];
        settings.depth = 1 + ((Math.random() * 3) | 0);
        settings.speed = Number((0.4 + Math.random() * 2).toFixed(1));
        settings.fontSize = 10 + ((Math.random() * 20) | 0);
        settings.trail = Number((0.5 + Math.random() * 1.8).toFixed(1));
        settings.density = 40 + 5 * Math.floor(Math.random() * 29);
        settings.mutation = Number((Math.random() * 3).toFixed(1));
        settings.glow = (6 + Math.floor(Math.random() * 31)) / 20;

        rebuildAll();
    });

    document.getElementById('reset').addEventListener('click', function () {
        const message = settings.message;
        if (settings.sound) Sound.stop();
        messageStreams.length = 0;
        projection = null;
        pulses.length = 0;
        Object.assign(settings, DEFAULTS, { message: message });
        rebuildAll();
    });

    function rebuildAll() {
        syncUI();
        buildOverlays();
        buildAtlas();
        buildLayers();
        saveSettings();
    }

    /* Painel */

    function setControls(open) {
        if (open && document.body.classList.contains('cinema')) leaveImmersive();
        if (open === ui.controls.classList.contains('visible')) return;
        ui.controls.classList.toggle('visible', open);
        ui.controls.inert = !open;
        ui.toggleControls.classList.toggle('hidden', open);
        ui.toggleControls.inert = open;
        ui.toggleControls.setAttribute('aria-expanded', String(open));
        markPointerActive();
        (open ? ui.closeControls : ui.toggleControls).focus({ preventScroll: true });
    }

    ui.toggleControls.addEventListener('click', function () { setControls(true); });
    ui.closeControls.addEventListener('click', function () { setControls(false); });

    /* Modo cinema */

    let cinemaTrigger;
    function setCinema(on) {
        if (on === document.body.classList.contains('cinema')) return;
        if (on) {
            setControls(false);
            cinemaTrigger = document.activeElement;
        }
        document.body.classList.toggle('cinema', on);
        ui.cinemaTools.inert = !on;
        ui.toggleControls.inert = on;
        document.querySelector('header').inert = on;
        document.querySelector('footer').inert = on;
        markPointerActive();
        if (on) {
            (paused ? pauseBadge : ui.cinemaPause).focus({ preventScroll: true });
        } else {
            cinemaTrigger?.focus({ preventScroll: true });
        }
    }

    function toggleCinema() {
        if (document.body.classList.contains('cinema')) leaveImmersive();
        else setCinema(true);
    }

    ui.cinema.addEventListener('click', toggleCinema);
    ui.cinemaExit.addEventListener('click', leaveImmersive);

    /* Tela cheia */

    function isFullscreen() {
        return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    }

    function exitFullscreen() {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) Promise.resolve(exit.call(document)).catch(function () { });
    }

    function leaveImmersive() {
        if (isFullscreen()) exitFullscreen();
        setCinema(false);
    }

    async function toggleFullscreen() {
        if (isFullscreen()) {
            exitFullscreen();
            return;
        }
        const root = document.documentElement;
        const request = root.requestFullscreen || root.webkitRequestFullscreen;
        if (!request) return toggleCinema();
        try {
            await request.call(root);
        } catch {
            // Em páginas incorporadas o navegador pode bloquear a tela cheia.
            toggleCinema();
        }
    }

    function onFullscreenChange() {
        syncFullscreenIcon();
        // Tela cheia aqui significa só o código na tela, sem cromo em volta.
        setCinema(isFullscreen());
        // Alguns navegadores só reportam o novo tamanho no frame seguinte.
        requestAnimationFrame(resize);
    }

    function syncFullscreenIcon() {
        const on = isFullscreen();
        ui.fullscreen.querySelector('.fs-enter').toggleAttribute('hidden', on);
        ui.fullscreen.querySelector('.fs-exit').toggleAttribute('hidden', !on);
        ui.fullscreen.classList.toggle('is-active', on);
    }

    ui.fullscreen.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    /* Pausa (Espaço, botão do header ou toque no selo) */

    const pauseBtn = document.getElementById('pauseBtn');
    const pauseBadge = document.getElementById('pauseBadge');

    function setPaused(on) {
        paused = on;
        needsDraw = true;
        lastTime = 0;
        document.body.classList.toggle('is-paused', on);
        pauseBadge.hidden = !on;
        ui.cinemaPause.hidden = on;
        if (on) ui.fps.textContent = '—';
        markPointerActive();
        pauseBtn.setAttribute('aria-pressed', String(on));
        pauseBtn.setAttribute('aria-label', on ? 'Continuar a chuva' : 'Pausar a chuva');
        pauseBtn.title = on ? 'Continuar (Espaço)' : 'Pausar (Espaço)';
        pauseBtn.classList.toggle('is-active', on);
        pauseBtn.querySelector('.ic-pause').toggleAttribute('hidden', on);
        pauseBtn.querySelector('.ic-play').toggleAttribute('hidden', !on);
    }

    pauseBtn.addEventListener('click', function () { setPaused(!paused); });
    ui.cinemaPause.addEventListener('click', function () { setPaused(true); });
    pauseBadge.addEventListener('click', function () { setPaused(false); });

    /* Pulso ao clicar */

    function addPulse(clientX, clientY) {
        pulses.push({
            x: clientX * dpr,
            y: clientY * dpr,
            r: 0,
            speed: reducedMotionQuery.matches ? 12 * dpr : Math.max(width, height) * 0.8,
            band: 90 * dpr,
            life: 1
        });
        if (pulses.length > 5) pulses.shift();
        needsDraw = true;
    }

    let lastPulse = 0;
    canvas.addEventListener('pointerdown', function (event) {
        if (!ui.controls.inert) {
            setControls(false);
            return;
        }
        if (paused) return;
        if (projection) projection = null;
        lastPulse = event.timeStamp;
        addPulse(event.clientX, event.clientY);
    });
    // O toque que fecha o painel devolve o botão de ajustes embaixo do dedo:
    // sem isto, o clique sintético abriria o painel de novo.
    canvas.addEventListener('touchend', function (event) {
        if (event.cancelable) event.preventDefault();
    });
    canvas.addEventListener('pointermove', function (event) {
        if (!event.buttons || paused || reducedMotionQuery.matches || event.timeStamp - lastPulse < 120) return;
        lastPulse = event.timeStamp;
        addPulse(event.clientX, event.clientY);
    });

    /* Teclado */

    document.addEventListener('keydown', function (event) {
        if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
        markPointerActive();
        const key = event.key.toLowerCase();
        if (boot.el.open) {
            if (key === 'escape' || key === ' ') {
                event.preventDefault();
                endBoot();
            }
            return;
        }
        if (key === 'escape') {
            if (document.body.classList.contains('cinema')) leaveImmersive();
            else if (!ui.controls.inert) setControls(false);
            return;
        }
        if (event.repeat) return;
        // Sliders e chaves só usam o Espaço; as letras seguem valendo como atalho.
        if (event.target instanceof HTMLInputElement && (event.target.type === 'text' || key === ' ')) return;
        // Espaço e Enter em um botão acionam o próprio botão.
        if ((key === ' ' || key === 'enter') && event.target.closest('button')) return;

        switch (key) {
            case 'c':
                setControls(!ui.controls.classList.contains('visible'));
                break;
            case 'h':
                toggleCinema();
                break;
            case 'f':
                toggleFullscreen();
                break;
            case 'r':
                document.getElementById('random').click();
                break;
            case ' ':
            case 'p':
                setPaused(!paused);
                event.preventDefault();
                break;
            default:
                break;
        }
    });

    /* Um toque também revela os controles, sem exigir que o dedo se mova. */

    let idleTimer;
    function markPointerActive() {
        document.body.classList.remove('pointer-idle');
        clearTimeout(idleTimer);
        if (!ui.controls.inert || boot.el.open) return;
        idleTimer = setTimeout(function () {
            document.body.classList.add('pointer-idle');
        }, document.body.classList.contains('cinema') ? 1800 : 4000);
    }

    document.addEventListener('pointerdown', markPointerActive);
    document.addEventListener('pointermove', markPointerActive);
    document.addEventListener('focusin', markPointerActive);

    /* Ciclo de vida */

    if (window.LabRuntime) LabRuntime.debounceResize(resize);
    else window.addEventListener('resize', resize);

    // O contador de streams muda pouco; atualizar fora do loop evita layout a 60fps.
    const streamCounter = window.LabRuntime
        ? LabRuntime.createInterval(function () {
            const total = layers.reduce(function (sum, layer) { return sum + layer.streams.length; }, 0);
            ui.streamCount.textContent = total;
        }, 500)
        : null;
    if (streamCounter) streamCounter.start();
    else {
        setInterval(function () {
            const total = layers.reduce(function (sum, layer) { return sum + layer.streams.length; }, 0);
            ui.streamCount.textContent = total;
        }, 500);
    }

    buildGlyphSamples();
    syncUI();
    resize();

    // Áudio só depois de um gesto (política de autoplay): arma o zumbido salvo.
    if (settings.sound) {
        const armSound = function () {
            window.removeEventListener('pointerdown', armSound);
            window.removeEventListener('keydown', armSound);
            if (settings.sound) Sound.start();
        };
        window.addEventListener('pointerdown', armSound);
        window.addEventListener('keydown', armSound);
    }

    let introSeen = false;
    try {
        introSeen = sessionStorage.getItem('labs:matrix:intro') === '1';
        sessionStorage.setItem('labs:matrix:intro', '1');
    } catch (err) {
        /* sessionStorage pode estar indisponível. */
    }

    if (!introSeen && !reducedMotionQuery.matches) runBoot();
    else markPointerActive();

    if (window.LabRuntime) {
        window.LabVisibility?.whenVisible(() => { lastTime = 0; });
        LabRuntime.createLoop(frame).start();
    } else {
        const fallbackLoop = (now) => {
            frame(now);
            requestAnimationFrame(fallbackLoop);
        };
        requestAnimationFrame(fallbackLoop);
    }
})();
