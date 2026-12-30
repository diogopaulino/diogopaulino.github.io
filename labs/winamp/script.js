import { cover } from "./art.js";
import { THEMES, paintSkin, readWsz, textCell } from "./skin.js";
import { openMenu, isMenuOpen } from "./menu.js";
import { createWindows, track } from "./windows.js?v=2";

/**
 * Winamp 2.91 — recriação 100% vanilla (HTML + CSS + Web Audio API).
 *
 * A interface funciona como a do original: cada peça é um recorte das folhas
 * da skin (skin.js), nas medidas do formato .wsz. As faixas demo são *chiptune*
 * sintetizado no navegador. Cada música é descrita como um mini "tracker"
 * (padrões de 16 passos por compasso) e renderizada para um AudioBuffer PCM
 * com osciladores calculados à mão (pulse / triangle / ruído + bateria).
 */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

/* ==========================================================================
   2. TRILHA — definição das músicas (tracker de 16 passos por compasso)
   ========================================================================== */

const SONGS = [
    {
        title: "Neon Boulevard",
        artist: "Chiptune Engine",
        bpm: 128,
        bars: 20,
        chords: ["Am", "Am", "F", "F", "C", "C", "G", "G"],
        lead: [
            "a4 . c5 . e5 - - . d5 . c5 - b4 - - .",
            "a4 . . . f4 - g4 - a4 - - - . . . .",
            "c5 . b4 . g4 - a4 . c5 - - - . . . .",
            "g4 . a4 . b4 - c5 - d5 - - - - . . ."
        ],
        arpOctave: 4,
        bassOctave: 2,
        drums: "four",
        introBars: 2,
        leadFrom: 4
    },
    {
        title: "Crystal Cave",
        artist: "Chiptune Engine",
        bpm: 96,
        bars: 16,
        chords: ["Dm", "Am", "Bb", "F"],
        lead: [
            "d5 - - . f5 - - . a5 - - - - . . .",
            "e5 - - . c5 - - . a4 - - - - . . .",
            "f5 . e5 . d5 - c5 - d5 - - - - . . .",
            ". . a4 . c5 - d5 - f5 - - - - - . ."
        ],
        arpOctave: 4,
        bassOctave: 2,
        drums: "soft",
        introBars: 2,
        leadFrom: 2
    },
    {
        title: "Turbo Circuit",
        artist: "Chiptune Engine",
        bpm: 152,
        bars: 24,
        chords: ["Em", "Em", "C", "C", "G", "G", "D", "D"],
        lead: [
            "e5 . e5 . g5 . e5 . d5 . b4 - - . . .",
            "e5 . g5 . b5 - a5 . g5 - e5 - - . . .",
            "c5 . d5 . e5 - g5 - a5 - - . g5 . e5 .",
            "d5 . e5 . f#5 - a5 - b5 - - - - . . ."
        ],
        arpOctave: 4,
        bassOctave: 2,
        drums: "break",
        introBars: 2,
        leadFrom: 4
    },
    {
        title: "Pixel Sunrise",
        artist: "Chiptune Engine",
        bpm: 112,
        bars: 18,
        chords: ["C", "G", "Am", "F"],
        lead: [
            "g4 . a4 . c5 - - . e5 - d5 - c5 - - .",
            "b4 . c5 . d5 - - . g5 - - - - . . .",
            "e5 . d5 . c5 - a4 - g4 - - - - . . .",
            "f4 . g4 . a4 - c5 - e5 - d5 - c5 - - ."
        ],
        arpOctave: 4,
        bassOctave: 2,
        drums: "rock",
        introBars: 2,
        leadFrom: 2
    },
    {
        title: "Midnight Modem",
        artist: "Chiptune Engine",
        bpm: 104,
        bars: 16,
        chords: ["Am7", "Dm7", "G7", "Cmaj7"],
        lead: [
            ". . e4 . g4 - a4 - c5 - - . b4 - - .",
            ". . d4 . f4 - a4 - d5 - - - - . . .",
            "b4 . d5 . f5 - e5 - d5 - - . b4 . g4 .",
            "e4 - - . g4 - b4 - e5 - - - - - . ."
        ],
        arpOctave: 4,
        bassOctave: 2,
        drums: "soft",
        introBars: 2,
        leadFrom: 2
    }
];

/* Compassos de 16 semicolcheias mais a cauda de 1,8 s que o worker deixa soar. */
const songDuration = (song) => (song.bars * 16 * 60) / song.bpm / 4 + 1.8;

/* ==========================================================================
   4. ÁUDIO — contexto criado só depois do primeiro gesto do usuário
   ========================================================================== */

const EQ_BANDS = [
    { freq: 60, label: "60Hz" },
    { freq: 170, label: "170Hz" },
    { freq: 310, label: "310Hz" },
    { freq: 600, label: "600Hz" },
    { freq: 1000, label: "1kHz" },
    { freq: 3000, label: "3kHz" },
    { freq: 6000, label: "6kHz" },
    { freq: 12000, label: "12kHz" },
    { freq: 14000, label: "14kHz" },
    { freq: 16000, label: "16kHz" }
];

/* Presets de fábrica na escala do arquivo .eqf (1 a 64, com 33 em 0 dB),
   convertidos para dB: g = (v − 33) / 31 · 12. */
const EQ_PRESETS = Object.fromEntries(Object.entries({
    Classical: [33, 33, 33, 33, 33, 33, 20, 20, 20, 16],
    Club: [33, 33, 38, 42, 42, 42, 38, 33, 33, 33],
    Dance: [48, 44, 36, 32, 32, 22, 20, 20, 32, 32],
    "Full Bass": [48, 48, 48, 42, 35, 25, 18, 15, 14, 14],
    "Full Bass & Treble": [44, 42, 33, 20, 24, 35, 46, 50, 52, 52],
    "Full Treble": [16, 16, 16, 25, 37, 50, 58, 58, 58, 60],
    "Laptop speakers/headphones": [40, 50, 41, 26, 28, 35, 40, 48, 53, 56],
    "Large hall": [49, 49, 42, 42, 33, 24, 24, 24, 33, 33],
    Live: [24, 33, 39, 41, 42, 42, 39, 37, 37, 36],
    Party: [44, 44, 33, 33, 33, 33, 33, 33, 44, 44],
    Pop: [29, 40, 44, 45, 41, 30, 28, 28, 29, 29],
    Reggae: [33, 33, 31, 22, 33, 43, 43, 33, 33, 33],
    Rock: [45, 40, 23, 19, 26, 39, 47, 50, 50, 50],
    Ska: [28, 24, 25, 31, 39, 42, 47, 48, 50, 48],
    Soft: [40, 35, 30, 28, 30, 39, 46, 48, 50, 52],
    "Soft Rock": [39, 39, 36, 31, 25, 23, 26, 31, 37, 47],
    Techno: [45, 42, 33, 23, 24, 33, 45, 48, 48, 47]
}).map(([name, values]) => [name, values.map((v) => ((v - 33) / 31) * 12)]));

const audio = {
    ctx: null,
    input: null,
    preamp: null,
    filters: [],
    panner: null,
    master: null,
    limiter: null,
    analyser: null,
    source: null,
    everRan: false
};

/* Cadeia: fonte → preamp → 10 peaking (EQ) → balanço → volume → limiter →
   analyser → saída. O limiter (compressor com ratio 20:1, ataque 1 ms,
   limiar −1,5 dBFS) segura o +12 dB do EQ sem clipar; o analyser fica depois
   dele para o espectro mostrar exatamente o que sai na caixa de som.
   Toda mudança de parâmetro usa setTargetAtTime (τ ≈ 20 ms): sem "zipper
   noise" ao arrastar sliders. */
function ensureAudio() {
    if (audio.ctx) {
        if (audio.ctx.state !== "running" && audio.ctx.state !== "closed") {
            const p = audio.ctx.resume();
            if (p && p.catch) p.catch(() => {});
        }
        return audio.ctx;
    }

    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;

    let ctx;
    try {
        // Player de música: buffer maior (latencyHint "playback") = menos
        // estalos em celular fraco; latência não importa para ouvir faixas.
        ctx = new Ctor({ latencyHint: "playback" });
    } catch (error) {
        try { ctx = new Ctor(); } catch (error2) { return null; }
    }
    try {
        // iOS 17+: toca mesmo com a chave de silencioso ligada.
        if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch (error) {
        /* opcional */
    }
    audio.ctx = ctx;
    audio.preamp = ctx.createGain();
    let previous = audio.preamp;
    audio.filters = EQ_BANDS.map((band) => {
        const filter = ctx.createBiquadFilter();
        filter.type = "peaking";
        filter.frequency.value = band.freq;
        filter.Q.value = 1.1;
        filter.gain.value = 0;
        previous.connect(filter);
        previous = filter;
        return filter;
    });
    audio.panner = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    audio.master = ctx.createGain();
    audio.limiter = ctx.createDynamicsCompressor();
    audio.limiter.threshold.value = -1.5;
    audio.limiter.knee.value = 0;
    audio.limiter.ratio.value = 20;
    audio.limiter.attack.value = 0.001;
    audio.limiter.release.value = 0.12;
    audio.analyser = ctx.createAnalyser();
    audio.analyser.fftSize = 2048;
    audio.analyser.smoothingTimeConstant = 0.6;
    audio.analyser.minDecibels = -90;
    audio.analyser.maxDecibels = -12;

    audio.input = audio.preamp;
    audio.filters[audio.filters.length - 1].connect(audio.panner);
    audio.panner.connect(audio.master);
    audio.master.connect(audio.limiter);
    audio.limiter.connect(audio.analyser);
    audio.analyser.connect(ctx.destination);

    ctx.onstatechange = handleContextState;

    applyVolume(true);
    applyBalance(true);
    applyEq(true);
    return ctx;
}

/* O sistema pode suspender o áudio (ligação no iPhone, fone desconectado,
   Safari em segundo plano). O player não finge que está tocando: pausa no
   ponto exato e explica como retomar. */
function handleContextState() {
    const ctx = audio.ctx;
    if (!ctx) return;
    if (ctx.state === "running") {
        audio.everRan = true;
        return;
    }
    if ((ctx.state === "suspended" || ctx.state === "interrupted") && state.playing) {
        state.position = currentPosition();
        stopSource();
        state.playing = false;
        state.paused = true;
        updateTransportUi();
        stopVisualizer();
        updateMediaSession();
        showTip("O sistema pausou o áudio. Toque Play (ou X) para continuar de onde parou.", 7000);
    }
}

/* ==========================================================================
   5. ESTADO DO PLAYER
   ========================================================================== */

const state = {
    tracks: [],
    index: 0,
    selection: new Set(),
    cursor: 0,
    anchor: 0,
    playing: false,
    paused: false,
    position: 0,
    startedAt: 0,
    startOffset: 0,
    shuffle: false,
    repeat: false,
    volume: 78,
    balance: 0,
    eqOn: true,
    eqAuto: false,
    autoPresets: {},
    preamp: 0,
    bands: Array(10).fill(0),
    timeMode: "elapsed",
    vis: { mode: "bars", style: "normal", scope: "lines", thin: false, peaks: true },
    onTop: false,
    skin: "classic",
    seeking: false,
    pendingPlayback: null
};

let trackSeq = 0;
const bufferOrder = [];
const MAX_CACHED_BUFFERS = 3;

function makeSongTrack(song) {
    return {
        id: `song-${++trackSeq}`,
        kind: "song",
        title: song.title,
        artist: song.artist,
        duration: songDuration(song),
        song,
        buffer: null
    };
}

function makeFileTrack(file) {
    return {
        id: `file-${++trackSeq}`,
        kind: "file",
        title: file.name.replace(/\.[^.]+$/, ""),
        artist: "",
        duration: 0,
        file,
        buffer: null
    };
}

function makeUrlTrack(url) {
    let name = new URL(url).pathname.split("/").pop();
    try {
        name = decodeURIComponent(name);
    } catch (error) {
        /* "%" solto no endereço: fica como veio */
    }
    name = name.replace(/\.[^.]+$/, "");
    return {
        id: `url-${++trackSeq}`,
        kind: "url",
        title: name || new URL(url).hostname,
        artist: "",
        duration: 0,
        url,
        buffer: null
    };
}

const trackLabel = (track) => (track.artist ? `${track.artist} - ${track.title}` : track.title);

function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
    const total = Math.floor(seconds);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function rememberBuffer(track) {
    const existing = bufferOrder.indexOf(track);
    if (existing !== -1) bufferOrder.splice(existing, 1);
    bufferOrder.push(track);
    while (bufferOrder.length > MAX_CACHED_BUFFERS) {
        const evicted = bufferOrder.shift();
        if (evicted !== state.tracks[state.index]) evicted.buffer = null;
    }
}

function renderDemo(song, ctx, signal) {
    return new Promise((resolve, reject) => {
        const worker = new Worker(new URL("./synth-worker.js", import.meta.url));
        const cancel = () => {
            worker.terminate();
            reject(new DOMException("Reprodução cancelada", "AbortError"));
        };
        signal.addEventListener("abort", cancel, { once: true });
        worker.onerror = event => {
            signal.removeEventListener("abort", cancel);
            worker.terminate();
            reject(new Error(event.message));
        };
        worker.onmessage = ({ data: channels }) => {
            signal.removeEventListener("abort", cancel);
            worker.terminate();
            try {
                const buffer = ctx.createBuffer(2, channels[0].length, ctx.sampleRate);
                channels.forEach((channel, index) => buffer.copyToChannel(channel, index));
                resolve(buffer);
            } catch (error) {
                reject(error);
            }
        };
        worker.postMessage({ song, sampleRate: ctx.sampleRate });
    });
}

async function fetchTrack(track, signal) {
    const response = await fetch(track.url, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.arrayBuffer();
    track.size = data.byteLength;
    return data;
}

async function getBuffer(track, signal) {
    if (track.buffer) {
        rememberBuffer(track);
        return track.buffer;
    }
    const ctx = ensureAudio();
    if (!ctx) throw new Error("Web Audio indisponível");

    if (track.kind === "song") {
        track.buffer = await renderDemo(track.song, ctx, signal);
    } else {
        const data = track.file ? await track.file.arrayBuffer() : await fetchTrack(track, signal);
        track.buffer = await ctx.decodeAudioData(data);
    }

    signal.throwIfAborted();
    track.duration = track.buffer.duration;
    rememberBuffer(track);
    renderPlaylist();
    return track.buffer;
}

/* ==========================================================================
   6. ELEMENTOS DA INTERFACE
   ========================================================================== */

const ui = {
    stage: $("#winamp-stage"),
    workspace: $("#player-workspace"),
    desktop: $("#desktop"),
    tip: $("#desktop-tip"),
    clock: $("#system-clock"),
    fileInput: $("#audio-file-input"),
    folderInput: $("#audio-folder-input"),
    playlistInput: $("#playlist-file-input"),
    skinInput: $("#skin-file-input"),
    dropOverlay: $("#drop-overlay"),
    startButton: $("#start-button"),
    taskButton: $("#winamp-task"),
    taskLabel: $("#winamp-task-label"),
    skinsDialog: $("#skins-dialog"),
    helpDialog: $("#help-dialog"),
    infoDialog: $("#info-dialog"),
    jumpDialog: $("#jump-dialog"),
    urlDialog: $("#url-dialog"),
    main: $("#wa-main"),
    timeButton: $("#wa-time"),
    digits: $$("#wa-time .wa-digit"),
    lamps: {
        play: $("#wa-lamp-play"),
        pause: $("#wa-lamp-pause"),
        stop: $("#wa-lamp-stop")
    },
    work: $("#wa-work"),
    marqueeBox: $("#wa-marquee"),
    marquee: $("#wa-marquee canvas").getContext("2d"),
    kbps: $("#wa-kbps"),
    khz: $("#wa-khz"),
    mono: $("#wa-mono"),
    stereo: $("#wa-stereo"),
    canvas: $("#wa-vis"),
    miniVis: $("#wa-mini-vis").getContext("2d"),
    footVis: $("#wa-pl-foot-vis"),
    visButton: $("#wa-vis-btn"),
    seek: $("#wa-seek"),
    miniSeek: $("#wa-mini-seek"),
    shuffle: $("#wa-shuffle"),
    repeat: $("#wa-repeat"),
    eqOn: $("#wa-eq-on"),
    eqAuto: $("#wa-eq-auto"),
    eqBands: $("#wa-eq-bands"),
    eqGraph: $("#wa-eq-graph").getContext("2d"),
    eqPresets: $("#wa-eq-presets"),
    playlist: $("#wa-pl-list"),
    playlistHandle: $("#wa-pl-handle"),
    playlistTotal: $("#wa-pl-total"),
    playlistStrip: $("#wa-pl-strip")
};

const canvasCtx = ui.canvas.getContext("2d");
const coarseQuery = window.matchMedia("(pointer: coarse)");
const compactQuery = window.matchMedia("(max-width: 760px), (max-height: 520px) and (orientation: landscape)");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let skin = paintSkin("classic");

const windows = createWindows({
    workspace: ui.workspace,
    stage: ui.stage,
    elements: { main: ui.main, eq: $("#wa-eq"), pl: $("#wa-pl") },
    compactQuery,
    onLayout: syncWindows
});

function showTip(message, duration = 4200) {
    ui.tip.textContent = message;
    ui.tip.classList.remove("is-hidden");
    window.clearTimeout(showTip.timeoutId);
    showTip.timeoutId = window.setTimeout(() => ui.tip.classList.add("is-hidden"), duration);
}

const every = (fn, ms) => {
    if (window.LabRuntime) LabRuntime.createInterval(fn, ms).start();
    else window.setInterval(fn, ms);
};

/* ==========================================================================
   7. DISPLAY — letreiro, tempo, lâmpadas, metadados
   ========================================================================== */

/* Texto na fonte 5 × 6 da skin (text.bmp). */
function drawText(g, text, x = 0) {
    for (const char of text) {
        if (x > -5 && x < g.canvas.width) {
            const [col, row] = textCell(char);
            g.drawImage(skin.sheets.text, col * 5, row * 6, 5, 6, x, 0, 5, 6);
        }
        x += 5;
    }
}

function printText(canvas, text, align = "left") {
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, canvas.width, canvas.height);
    drawText(g, text, align === "right" ? canvas.width - text.length * 5 : 0);
}

/* Letreiro: até 30 letras fica parado; maior que isso, anda 5 px (uma letra)
   a cada 220 ms em laço, com "  ***  " entre as voltas. Avisos passageiros
   ("VOLUME: 78%") entram por cima e somem sozinhos. */
const MARQUEE_LETTERS = 30;
const marquee = { text: "Winamp 2.91", offset: 0, note: "", noteTimer: 0, held: false };

function paintMarquee() {
    const g = ui.marquee;
    g.clearRect(0, 0, 154, 6);
    if (marquee.note || marquee.text.length <= MARQUEE_LETTERS) {
        drawText(g, marquee.note || marquee.text);
        return;
    }
    const loop = `${marquee.text}  ***  `;
    const width = loop.length * 5;
    const start = ((marquee.offset % width) + width) % width;
    for (let x = -start; x < 154; x += width) drawText(g, loop, x);
}

function setMarquee(text) {
    if (text === marquee.text) return;
    marquee.text = text;
    marquee.offset = 0;
    ui.marqueeBox.setAttribute("aria-label", text);
    paintMarquee();
}

function flashMarquee(text, duration = 1200) {
    window.clearTimeout(marquee.noteTimer);
    marquee.note = text;
    marquee.noteTimer = window.setTimeout(() => {
        marquee.note = "";
        paintMarquee();
    }, duration);
    paintMarquee();
}

function tickMarquee() {
    if (marquee.held || marquee.note || reduceMotion.matches || marquee.text.length <= MARQUEE_LETTERS) return;
    marquee.offset += 5;
    paintMarquee();
}

const trackLine = (index) => `${index + 1}. ${trackLabel(state.tracks[index])}`;

/* Letreiro, botão da barra de tarefas e faixa do modo compacto. */
function showCurrentTrack() {
    const track = currentTrack();
    if (!track) {
        setMarquee("Winamp 2.91");
        ui.taskLabel.textContent = "Winamp 2.91";
    } else {
        const time = track.duration ? ` (${formatTime(track.duration)})` : "";
        setMarquee(`${trackLine(state.index)}${time}`);
        ui.taskLabel.textContent = `${trackLine(state.index)} - Winamp`;
    }
    paintStrip();
}

function paintStrip() {
    if (!windows.isShaded("pl")) return;
    const width = windows.width() - 50;
    if (ui.playlistStrip.width !== width) ui.playlistStrip.width = width;
    const track = currentTrack();
    const time = track?.duration ? formatTime(track.duration) : "";
    const room = Math.floor(width / 5) - time.length - 2;
    const line = track ? trackLine(state.index) : "";
    const g = ui.playlistStrip.getContext("2d");
    g.clearRect(0, 0, width, 6);
    drawText(g, line.length > room ? `${line.slice(0, room - 1)}…` : line);
    drawText(g, time, width - time.length * 5);
    ui.playlistStrip.setAttribute("aria-label", line || "Playlist vazia");
}

function currentPosition() {
    if (state.playing && audio.ctx) {
        return Math.min(currentTrack()?.duration || 0, state.startOffset + (audio.ctx.currentTime - state.startedAt));
    }
    return state.position;
}

const currentTrack = () => state.tracks[state.index] || null;
const isActive = () => state.playing || state.paused || !!state.pendingPlayback;

let blinkOff = false;
function updateTimeDisplay() {
    const duration = currentTrack()?.duration || 0;
    const position = state.seeking ? state.position : currentPosition();
    const remaining = state.timeMode === "remaining" && duration > 0;
    const shown = Math.floor(remaining ? Math.max(0, duration - position) : position);
    const minutes = Math.min(99, Math.floor(shown / 60));
    const digits = [Math.floor(minutes / 10), minutes % 10, Math.floor((shown % 60) / 10), shown % 10];

    /* Parado não mostra nada; em pausa pisca a cada segundo. */
    const off = !isActive() || (state.paused && blinkOff);
    ui.timeButton.classList.toggle("is-off", off);
    ui.timeButton.classList.toggle("has-minus", remaining);
    ui.digits[0].style.setProperty("--digit", 11);
    digits.forEach((digit, i) => ui.digits[i + 1].style.setProperty("--digit", digit));
    ui.timeButton.setAttribute("aria-label", `Tempo da faixa: ${formatTime(position)} de ${formatTime(duration)}`);
    for (const canvas of $$("[data-mini-time]")) {
        const g = canvas.getContext("2d");
        g.clearRect(0, 0, 33, 6);
        if (off) continue;
        if (remaining) drawText(g, "-", 1);
        [6, 12, 22, 28].forEach((x, i) => drawText(g, String(digits[i]), x));
    }

    for (const slider of [ui.seek, ui.miniSeek]) {
        slider.disabled = !isActive() || !duration;
        if (!state.seeking && duration > 0) slider.value = String(Math.round((position / duration) * 1000));
        slider.setAttribute("aria-valuetext", `${formatTime(position)} de ${formatTime(duration)}`);
    }
    miniThumb(ui.miniSeek, [-17, -20, -23]);
}

/* No modo compacto o cursor de 3 px muda de desenho conforme o terço. */
function miniThumb(slider, offsets) {
    const t = (slider.value - slider.min) / (slider.max - slider.min);
    slider.style.setProperty("--thumb-x", `${offsets[t < 0.34 ? 0 : t < 0.67 ? 1 : 2]}px`);
}

function updateTransportUi() {
    const loading = !!state.pendingPlayback;
    ui.lamps.play.classList.toggle("is-lit", state.playing);
    ui.lamps.pause.classList.toggle("is-lit", state.paused);
    ui.lamps.stop.classList.toggle("is-lit", !state.playing && !state.paused);
    /* Luz de trabalho: verde tocando, vermelha enquanto a faixa carrega. */
    ui.work.hidden = !state.playing && !loading;
    ui.work.classList.toggle("is-busy", loading);
    ui.canvas.style.visibility = isActive() ? "" : "hidden";
    updateTimeDisplay();
    updateTrackMeta();
}

function updateTrackMeta() {
    const track = currentTrack();
    if (!track || !isActive()) {
        printText(ui.kbps, "");
        printText(ui.khz, "");
        ui.mono.classList.remove("is-lit");
        ui.stereo.classList.remove("is-lit");
        return;
    }
    const rate = audio.ctx ? audio.ctx.sampleRate : 44100;
    const size = track.file?.size || track.size;
    const kbps = size && track.duration
        ? Math.round((size * 8) / track.duration / 1000)
        : Math.round((rate * 16 * 2) / 1000);
    /* Só cabem três letras: acima de 999 o Winamp mostra em centenas ("14H"). */
    printText(ui.kbps, kbps > 999 ? `${Math.floor(kbps / 100)}H` : String(kbps), "right");
    ui.kbps.setAttribute("aria-label", `${kbps} kbps`);
    printText(ui.khz, String(Math.round(rate / 1000)), "right");
    ui.khz.setAttribute("aria-label", `${Math.round(rate / 1000)} kHz`);
    const mono = track.buffer?.numberOfChannels === 1;
    ui.mono.classList.toggle("is-lit", mono);
    ui.stereo.classList.toggle("is-lit", !mono);
}

/* ==========================================================================
   8. TRANSPORTE
   ========================================================================== */

function stopSource() {
    if (!audio.source) return;
    audio.source.__manual = true;
    try {
        audio.source.stop();
    } catch (error) {
        /* já parado */
    }
    audio.source.disconnect();
    audio.source = null;
}

let retryTimer = 0;
function cancelPendingPlayback() {
    clearTimeout(retryTimer);
    state.pendingPlayback?.controller.abort();
    state.pendingPlayback = null;
}

let failedInARow = 0;

async function play(offset = state.position) {
    const track = currentTrack();
    if (!track || state.pendingPlayback?.track === track && state.pendingPlayback.offset === offset) return;

    const ctx = ensureAudio();
    if (!ctx) {
        showTip("Seu navegador não suporta a Web Audio API.");
        return;
    }

    cancelPendingPlayback();
    applyAutoEq();
    showCurrentTrack();
    const request = { track, offset, controller: new AbortController() };
    state.pendingPlayback = request;
    stopSource();
    state.playing = false;
    state.paused = false;
    updateTransportUi();
    try {
        const buffer = await getBuffer(track, request.controller.signal);
        if (state.pendingPlayback !== request) return;
        if (ctx.state !== "running") {
            await Promise.race([ctx.resume(), new Promise((resolve) => window.setTimeout(resolve, 1500))]);
        }
        if (state.pendingPlayback !== request) return;
        if (ctx.state !== "running") {
            state.position = offset;
            state.paused = true;
            updateTransportUi();
            showTip("O navegador ainda não liberou o som. Toque Play de novo (no iPhone, confira o volume e o modo silencioso).", 7000);
            return;
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(audio.input);
        source.onended = () => {
            if (source.__manual) return;
            handleTrackEnd();
        };
        const safeOffset = Math.max(0, Math.min(offset, Math.max(0, buffer.duration - 0.05)));
        source.start(0, safeOffset);

        audio.source = source;
        state.startOffset = safeOffset;
        state.startedAt = ctx.currentTime;
        state.position = safeOffset;
        state.playing = true;
        state.paused = false;
        track.broken = false;

        showCurrentTrack();
        renderPlaylist();
        updateTransportUi();
        startVisualizer();
        failedInARow = 0;
        updateMediaSession();
    } catch (error) {
        if (state.pendingPlayback !== request) return;
        state.playing = false;
        updateTransportUi();
        if (error && error.name === "AbortError") return;
        failedInARow += 1;
        track.broken = true;
        renderPlaylist();
        // Arquivo corrompido/formato sem suporte: avisa e segue para a próxima,
        // sem entrar em laço se a playlist inteira falhar.
        if (failedInARow < state.tracks.length) {
            showTip(`Não deu para tocar “${track.title}” (formato sem suporte?). Pulando para a próxima.`, 6000);
            state.pendingPlayback = null;
            state.index = pickNextIndex(1);
            state.position = 0;
            retryTimer = window.setTimeout(() => play(0), 300);
        } else {
            showTip("Nenhuma faixa da playlist pôde ser tocada. Abra demo.m3u ou tente outro arquivo.", 8000);
            failedInARow = 0;
        }
    } finally {
        if (state.pendingPlayback === request) {
            state.pendingPlayback = null;
            updateTransportUi();
        }
    }
}

function pause() {
    if (state.pendingPlayback) {
        state.position = state.pendingPlayback.offset;
        cancelPendingPlayback();
        state.paused = true;
        updateTransportUi();
        stopVisualizer();
        return;
    }
    if (!state.playing) {
        if (state.paused) play(state.position);
        return;
    }
    state.position = currentPosition();
    stopSource();
    state.playing = false;
    state.paused = true;
    updateTransportUi();
    stopVisualizer();
    updateMediaSession();
}

function stop() {
    cancelPendingPlayback();
    stopSource();
    state.playing = false;
    state.paused = false;
    state.position = 0;
    updateTransportUi();
    stopVisualizer();
    updateMediaSession();
}

// Embaralha uma vez por ciclo. Voltar refaz o percurso da fila já ouvida.
let shuffleOrder = [];
let shufflePos = 0;

function resetShuffle() {
    shuffleOrder = [];
    shufflePos = 0;
}

function shuffleCycle(allowCurrent) {
    const order = state.tracks.map((_, i) => i).filter(i => i !== state.index);
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    // Na virada de ciclo a última faixa também entra, mas nunca na primeira posição.
    if (allowCurrent) order.splice(1 + Math.floor(Math.random() * order.length), 0, state.index);
    else order.unshift(state.index);
    shuffleOrder = order;
    shufflePos = 0;
}

function pickNextIndex(step) {
    if (!state.tracks.length) return 0;
    if (state.shuffle && state.tracks.length > 1) {
        if (!shuffleOrder.length) shuffleCycle(false);
        if (step < 0) shufflePos = Math.max(0, shufflePos - 1);
        else if (++shufflePos === shuffleOrder.length) shuffleCycle(true);
        return shuffleOrder[shufflePos];
    }
    return (state.index + step + state.tracks.length) % state.tracks.length;
}

function skip(step) {
    if (!state.tracks.length) return;
    const wasPlaying = state.playing || !!state.pendingPlayback;
    state.index = pickNextIndex(step);
    state.position = 0;
    stopSource();
    state.playing = false;
    state.paused = false;
    renderPlaylist();
    updateTransportUi();
    showCurrentTrack();
    if (wasPlaying) play(0);
    else stopVisualizer();
}

function handleTrackEnd() {
    const isLast = state.shuffle
        ? state.tracks.length < 2 || shufflePos === shuffleOrder.length - 1
        : state.index === state.tracks.length - 1;
    state.position = 0;
    if (!state.repeat && isLast) {
        resetShuffle();
        state.playing = false;
        stop();
        return;
    }
    state.index = pickNextIndex(1);
    play(0);
}

function playIndex(index) {
    if (index < 0 || index >= state.tracks.length) return;
    resetShuffle();
    state.index = index;
    state.position = 0;
    play(0);
}

/* ==========================================================================
   9. VISUALIZADOR
   ========================================================================== */

const VIS_MODES = ["bars", "scope", "off"];
const VIS_WIDTH = 76;
const VIS_HEIGHT = 16;
const MAX_BARS = 75;
let visFrame = 0;
let freqData = null;
let timeData = null;
const barLevel = new Float32Array(MAX_BARS);
const peakLevel = new Float32Array(MAX_BARS);
const peakVel = new Float32Array(MAX_BARS);
const peakHold = new Float32Array(MAX_BARS);
let barBins = null;
let lastVisAt = 0;

/* Largas: 19 colunas de 3 px com 1 px de vão. Finas: 75 colunas de 1 px. */
const barCount = () => (state.vis.thin ? MAX_BARS : 19);

/* Mapeamento logarítmico em Hz: a coluna i cobre de f(i) a f(i+1), com
   f(x) = 40 Hz · (16 000 / 40)^(x / N). Cada coluna lê os bins da FFT
   nesse intervalo (bin = f · fftSize / sampleRate) — os graves ganham o
   mesmo espaço que os agudos, como no ouvido e no Winamp. */
function computeBarBins() {
    const count = barCount();
    if (barBins?.length === count + 1) return;
    const n = audio.analyser.frequencyBinCount;
    const hzPerBin = audio.ctx.sampleRate / audio.analyser.fftSize;
    barBins = new Uint16Array(count + 1);
    for (let i = 0; i <= count; i++) {
        const f = 40 * Math.pow(16000 / 40, i / count);
        barBins[i] = Math.min(n - 1, Math.max(1, Math.round(f / hzPerBin)));
    }
    for (let i = 1; i <= count; i++) if (barBins[i] <= barBins[i - 1]) barBins[i] = Math.min(n - 1, barBins[i - 1] + 1);
}

/* Fundo do viscolor.txt: cor 0 chapada e a cor 1 nos pixels de ordem par,
   alinhada com a malha do visor ao redor. */
function paintVisBackground(g) {
    g.fillStyle = skin.vis[0];
    g.fillRect(0, 0, VIS_WIDTH, VIS_HEIGHT);
    g.fillStyle = skin.vis[1];
    for (let y = 1; y < VIS_HEIGHT; y += 2) for (let x = 0; x < VIS_WIDTH; x += 2) g.fillRect(x, y, 1, 1);
}

/* Física das barras (por segundo, independente do refresh):
     subida instantânea, queda da barra 3,2 alturas/s;
     pico ("cap") segura 0,35 s e cai com gravidade g = 2,2 alturas/s².
   Zero alocação por frame: tudo em typed arrays reaproveitados. */
function stepBars(dt, live) {
    if (!freqData) freqData = new Uint8Array(audio.analyser.frequencyBinCount);
    computeBarBins();
    if (live) audio.analyser.getByteFrequencyData(freqData);
    let moving = false;
    for (let i = 0; i < barCount(); i++) {
        let target = 0;
        if (live) {
            let max = 0;
            for (let j = barBins[i]; j < barBins[i + 1]; j++) if (freqData[j] > max) max = freqData[j];
            target = max / 255;
        }
        const fall = barLevel[i] - 3.2 * dt;
        barLevel[i] = target > fall ? target : Math.max(0, fall);
        if (barLevel[i] >= peakLevel[i]) {
            peakLevel[i] = barLevel[i];
            peakVel[i] = 0;
            peakHold[i] = 0.35;
        } else if (peakHold[i] > 0) {
            peakHold[i] -= dt;
        } else {
            peakVel[i] += 2.2 * dt;
            peakLevel[i] = Math.max(barLevel[i], peakLevel[i] - peakVel[i] * dt);
        }
        if (peakLevel[i] > 0.002) moving = true;
    }
    return moving;
}

/* Cores 2 a 17 do viscolor.txt, uma por linha. Normal: a cor é da altura na
   tela. Fire: o topo de cada barra é sempre a cor mais quente. Line: a barra
   inteira usa a cor do próprio topo. */
function drawBars(g) {
    const thin = state.vis.thin;
    const width = thin ? 1 : 3;
    const pitch = thin ? 1 : 4;
    const { style, peaks } = state.vis;
    for (let i = 0; i < barCount(); i++) {
        const h = Math.round(barLevel[i] * VIS_HEIGHT);
        const top = VIS_HEIGHT - h;
        for (let y = top; y < VIS_HEIGHT; y++) {
            const row = style === "fire" ? y - top : style === "line" ? top : y;
            g.fillStyle = skin.vis[2 + row];
            g.fillRect(i * pitch, y, width, 1);
        }
        const peak = Math.round(peakLevel[i] * VIS_HEIGHT);
        if (peaks && peak > 0) {
            g.fillStyle = skin.vis[23];
            g.fillRect(i * pitch, Math.max(0, VIS_HEIGHT - peak - 1), width, 1);
        }
    }
}

/* Osciloscópio: 75 amostras; as cores 18 a 22 clareiam do meio para fora. */
function drawScope(g) {
    if (!timeData) timeData = new Uint8Array(audio.analyser.fftSize);
    audio.analyser.getByteTimeDomainData(timeData);
    const step = Math.floor(timeData.length / 2 / MAX_BARS);
    let last = null;
    for (let x = 0; x < MAX_BARS; x++) {
        const y = Math.max(0, Math.min(VIS_HEIGHT - 1, Math.round(7.5 - ((timeData[x * step] - 128) / 128) * 9)));
        let from = y;
        let to = y;
        if (state.vis.scope === "solid") [from, to] = y < 8 ? [y, 7] : [8, y];
        else if (state.vis.scope === "lines" && last !== null && last !== y) [from, to] = y > last ? [last + 1, y] : [y, last - 1];
        g.fillStyle = skin.vis[18 + Math.min(4, Math.floor(Math.abs(y - 7.5) / 1.6))];
        g.fillRect(x, from, 1, to - from + 1);
        last = y;
    }
}

/* Versões reduzidas: 38 × 5 no modo compacto e o quadro da playlist larga. */
function drawMiniVis() {
    if (windows.isShaded("main")) {
        const g = ui.miniVis;
        g.clearRect(0, 0, 38, 5);
        if (isActive() && state.vis.mode !== "off") g.drawImage(ui.canvas, 0, 0, VIS_WIDTH, VIS_HEIGHT, 0, 0, 38, 5);
    }
    if (!ui.footVis.hidden) {
        const g = $("canvas", ui.footVis).getContext("2d");
        g.clearRect(0, 0, 72, 16);
        if (isActive() && (!windows.isOpen("main") || windows.isShaded("main"))) g.drawImage(ui.canvas, 0, 0);
    }
}

function drawVisualizer(now) {
    visFrame = requestAnimationFrame(drawVisualizer);
    if (!audio.analyser) return;
    // Movimento reduzido: 15 fps bastam e cansam menos a vista.
    if (reduceMotion.matches && now - lastVisAt < 66) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - (lastVisAt || now - 16)) / 1000));
    lastVisAt = now;
    let moving = state.playing;
    if (state.vis.mode === "bars") moving = stepBars(dt, state.playing) || moving;
    paintVisBackground(canvasCtx);
    if (state.vis.mode === "bars") drawBars(canvasCtx);
    else if (state.playing) drawScope(canvasCtx);
    drawMiniVis();
    // Pausado: deixa as barras caírem e então desliga o laço.
    if (!moving) haltVisualizer();
}

function haltVisualizer() {
    cancelAnimationFrame(visFrame);
    visFrame = 0;
}

function startVisualizer() {
    if (visFrame || state.vis.mode === "off" || document.hidden) return;
    lastVisAt = 0;
    visFrame = requestAnimationFrame(drawVisualizer);
}

/* Ao parar de vez o visor apaga; em pausa o próprio laço baixa as barras. */
function stopVisualizer() {
    if (isActive() && state.vis.mode !== "off") return;
    haltVisualizer();
    barLevel.fill(0);
    peakLevel.fill(0);
    canvasCtx.clearRect(0, 0, VIS_WIDTH, VIS_HEIGHT);
    drawMiniVis();
}

function setVis(change) {
    Object.assign(state.vis, change);
    barBins = null;
    barLevel.fill(0);
    peakLevel.fill(0);
    const names = { bars: "espectro", scope: "osciloscópio", off: "desligado" };
    ui.canvas.setAttribute("aria-label", `Visualizador de áudio: ${names[state.vis.mode]}`);
    if (state.vis.mode === "off") stopVisualizer();
    else if (isActive()) startVisualizer();
    savePrefs();
}

/* ==========================================================================
   9b. MEDIA SESSION — controles na tela de bloqueio, fones e teclas de mídia
   ========================================================================== */

let mediaSessionBound = false;
function bindMediaSession() {
    if (mediaSessionBound || !("mediaSession" in navigator)) return;
    mediaSessionBound = true;
    const ms = navigator.mediaSession;
    const handlers = {
        play: () => play(state.paused ? state.position : state.position),
        pause: () => pause(),
        stop: () => stop(),
        previoustrack: () => skip(-1),
        nexttrack: () => skip(1),
        seekbackward: (d) => seekBy(-(d && d.seekOffset ? d.seekOffset : 10)),
        seekforward: (d) => seekBy(d && d.seekOffset ? d.seekOffset : 10),
        seekto: (d) => {
            if (!d || !Number.isFinite(d.seekTime)) return;
            seekTo(d.seekTime);
        }
    };
    Object.entries(handlers).forEach(([action, fn]) => {
        try {
            ms.setActionHandler(action, fn);
        } catch (error) {
            /* ação sem suporte neste navegador */
        }
    });
}

function updateMediaSession() {
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const track = currentTrack();
    try {
        if (track && (state.playing || state.paused) && "MediaMetadata" in window) {
            const art = cover(SONGS.indexOf(track.song));
            ms.metadata = new MediaMetadata({
                title: track.title,
                artist: track.artist || "Arquivo local",
                album: "Winamp JS · Diogo Paulino",
                artwork: art ? [{ src: art, sizes: "256x256", type: "image/png" }] : []
            });
        }
        ms.playbackState = state.playing ? "playing" : state.paused ? "paused" : "none";
        if (track && track.duration > 0 && ms.setPositionState) {
            ms.setPositionState({
                duration: track.duration,
                playbackRate: 1,
                position: Math.min(track.duration, Math.max(0, currentPosition()))
            });
        }
    } catch (error) {
        /* Media Session é opcional */
    }
}

function seekTo(seconds) {
    const track = currentTrack();
    if (!track || !track.duration) return;
    const target = Math.max(0, Math.min(track.duration - 0.05, seconds));
    state.position = target;
    if (state.playing || state.pendingPlayback) play(target);
    else {
        state.paused = target > 0;
        updateTransportUi();
    }
    updateMediaSession();
}

function seekBy(delta) {
    const track = currentTrack();
    if (!track || !track.duration) return;
    seekTo((state.playing ? currentPosition() : state.position) + delta);
}

/* ==========================================================================
   10. PLAYLIST
   ========================================================================== */

function renderPlaylist() {
    const fragment = document.createDocumentFragment();
    const digits = String(state.tracks.length).length;
    state.tracks.forEach((track, index) => {
        const item = document.createElement("li");
        item.className = "wa-pl-item";
        item.dataset.index = String(index);
        item.setAttribute("role", "option");
        item.id = `wa-pl-item-${index}`;
        item.classList.toggle("is-current", index === state.index);
        item.classList.toggle("is-broken", !!track.broken);

        const name = document.createElement("span");
        name.className = "wa-pl-name";
        /* Números alinhados à direita: o espaço de figura tem a largura do algarismo. */
        name.textContent = `${String(index + 1).padStart(digits, "\u2007")}. ${trackLabel(track)}`;

        const time = document.createElement("span");
        time.className = "wa-pl-time";
        time.textContent = track.duration ? formatTime(track.duration) : "";

        item.append(name, time);
        fragment.appendChild(item);
    });
    const top = ui.playlist.scrollTop;
    ui.playlist.replaceChildren(fragment);
    ui.playlist.scrollTop = top;
    paintSelection();
    syncScroll();
    paintStrip();
}

/* Atualiza só as classes: recriar as linhas no meio de um clique mataria o
   duplo clique e o arraste. */
function paintSelection() {
    [...ui.playlist.children].forEach((item, index) => {
        const selected = state.selection.has(state.tracks[index]);
        item.classList.toggle("is-selected", selected);
        item.classList.toggle("is-cursor", index === state.cursor);
        item.setAttribute("aria-selected", String(selected));
    });
    ui.playlist.setAttribute("aria-activedescendant", state.tracks.length ? `wa-pl-item-${state.cursor}` : "");
    paintTotal();
}

/* Rodapé: tempo das selecionadas / tempo de todas. O "+" avisa que ainda há
   faixa com duração desconhecida. */
function paintTotal() {
    const sum = (tracks) => {
        const seconds = tracks.reduce((total, track) => total + Math.floor(track.duration || 0), 0);
        return `${formatTime(seconds)}${tracks.some((track) => !track.duration) ? "+" : ""}`;
    };
    const text = `${sum(state.tracks.filter((track) => state.selection.has(track)))}/${sum(state.tracks)}`;
    printText(ui.playlistTotal, text);
    ui.playlistTotal.setAttribute("aria-label", `Selecionadas e total: ${text}`);
}

/* Alça da rolagem: percurso = altura da lista − 18 px da alça. */
function syncScroll() {
    const { scrollTop, scrollHeight, clientHeight } = ui.playlist;
    const range = scrollHeight - clientHeight;
    const travel = clientHeight - 18;
    ui.playlistHandle.style.top = `${range > 0 ? Math.round((scrollTop / range) * travel) : 0}px`;
}

const rowHeight = () => ui.playlist.firstElementChild?.offsetHeight || 13;

function revealCursor() {
    const item = ui.playlist.children[state.cursor];
    if (!item) return;
    const top = item.offsetTop - 3;
    if (top < ui.playlist.scrollTop) ui.playlist.scrollTop = top;
    const bottom = item.offsetTop + item.offsetHeight - ui.playlist.clientHeight;
    if (bottom > ui.playlist.scrollTop) ui.playlist.scrollTop = bottom;
}

function select(tracks, cursor = state.cursor) {
    state.selection = new Set(tracks);
    state.cursor = Math.max(0, Math.min(cursor, state.tracks.length - 1));
    paintSelection();
}

function loadFiles(fileList, { playNow = true } = {}) {
    const files = Array.from(fileList);
    const wsz = files.find((file) => /\.(wsz|zip)$/i.test(file.name));
    if (wsz) return loadSkinFile(wsz);
    const list = files.find((file) => /\.(m3u8?|pls)$/i.test(file.name));
    if (list) return loadPlaylistFile(list, files);

    const songs = files.filter(
        (file) => file.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|aac|flac|opus|weba)$/i.test(file.name)
    );
    if (!songs.length) {
        showTip("Nenhum arquivo de áudio compatível foi encontrado.");
        return;
    }
    const firstNew = state.tracks.length;
    addTracks(songs.map(makeFileTrack));
    if (playNow) playIndex(firstNew);
}

function addTracks(tracks) {
    state.tracks.push(...tracks);
    resetShuffle();
    renderPlaylist();
    tracks.filter((track) => track.kind !== "song").forEach(probeDuration);
}

/* Lê a duração sem decodificar o arquivo inteiro. */
function probeDuration(track) {
    const probe = new Audio();
    const url = track.file ? URL.createObjectURL(track.file) : track.url;
    const done = () => {
        if (track.file) URL.revokeObjectURL(url);
        probe.removeAttribute("src");
    };
    probe.preload = "metadata";
    probe.addEventListener("loadedmetadata", () => {
        if (!track.duration && Number.isFinite(probe.duration)) {
            track.duration = probe.duration;
            renderPlaylist();
            if (track === currentTrack()) showCurrentTrack();
        }
        done();
    }, { once: true });
    probe.addEventListener("error", done, { once: true });
    probe.src = url;
}

function replacePlaylist(tracks) {
    cancelPendingPlayback();
    stopSource();
    resetShuffle();
    bufferOrder.length = 0;
    state.tracks = [];
    state.selection = new Set();
    state.index = 0;
    state.cursor = 0;
    state.position = 0;
    state.playing = false;
    state.paused = false;
    addTracks(tracks);
    updateTransportUi();
    stopVisualizer();
    showCurrentTrack();
}

const restoreDemoPlaylist = () => replacePlaylist(SONGS.map(makeSongTrack));

function removeTracks(doomed) {
    if (!doomed.size) return;
    const current = currentTrack();
    const wasPlaying = state.playing || !!state.pendingPlayback;
    const before = state.tracks.slice(0, state.index).filter((track) => !doomed.has(track)).length;
    resetShuffle();
    state.tracks = state.tracks.filter((track) => !doomed.has(track));
    for (const track of doomed) if (bufferOrder.includes(track)) bufferOrder.splice(bufferOrder.indexOf(track), 1);
    state.selection = new Set();

    if (doomed.has(current)) {
        stop();
        state.index = Math.max(0, Math.min(before, state.tracks.length - 1));
        if (wasPlaying && state.tracks.length) play(0);
    } else {
        state.index = Math.max(0, state.tracks.indexOf(current));
    }
    state.cursor = Math.max(0, Math.min(state.cursor, state.tracks.length - 1));
    renderPlaylist();
    showCurrentTrack();
}

const removeSelected = () => removeTracks(new Set(state.selection));
const cropSelected = () => removeTracks(new Set(state.tracks.filter((track) => !state.selection.has(track))));

/* Reordena mantendo a faixa atual e a seleção. */
function reorder(tracks) {
    const current = currentTrack();
    const cursor = state.tracks[state.cursor];
    state.tracks = tracks;
    state.index = Math.max(0, tracks.indexOf(current));
    state.cursor = Math.max(0, tracks.indexOf(cursor));
    resetShuffle();
    renderPlaylist();
    showCurrentTrack();
}

/* Move o bloco selecionado `step` posições, sem deixar sair das pontas. */
function moveSelected(step) {
    const tracks = [...state.tracks];
    const chosen = tracks.map((track, i) => (state.selection.has(track) ? i : -1)).filter((i) => i >= 0);
    if (!chosen.length || !step) return false;
    if (step < 0 ? chosen[0] + step < 0 : chosen.at(-1) + step >= tracks.length) return false;
    for (const from of step > 0 ? chosen.reverse() : chosen) tracks.splice(from + step, 0, ...tracks.splice(from, 1));
    reorder(tracks);
    return true;
}

function shuffled(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

/* M3U: "#EXTINF:segundos,Artista - Título" e, na linha seguinte, a origem. As
   demos usam "demo:<n>" e voltam ao abrir a lista de novo. */
function savePlaylist() {
    const lines = ["#EXTM3U"];
    for (const track of state.tracks) {
        lines.push(`#EXTINF:${Math.round(track.duration || -1)},${trackLabel(track)}`);
        lines.push(track.song ? `demo:${SONGS.indexOf(track.song)}` : track.url || track.file.name.replace(/^#/, "./#"));
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([`${lines.join("\r\n")}\r\n`], { type: "audio/x-mpegurl" }));
    link.download = "playlist.m3u";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function loadPlaylistFile(list, siblings = []) {
    const text = await list.text();
    const local = new Map(siblings.map((file) => [file.name, file]));
    const known = new Map(state.tracks.filter((track) => track.file).map((track) => [track.file.name, track.file]));
    let lines = text.split(/\r?\n/).map((line) => line.trim());
    if (/\.pls$/i.test(list.name) || /^\s*\[playlist\]/i.test(text)) {
        lines = lines.map((line) => line.match(/^File(\d+)\s*=\s*(.+)$/i))
            .filter(Boolean)
            .sort((a, b) => Number(a[1]) - Number(b[1]))
            .map((entry) => entry[2]);
    } else {
        // Listas antigas gravavam "#1 Hit.mp3" sem "./": só é comentário o que não é arquivo conhecido.
        lines = lines.filter((line) => line && (!line.startsWith("#") || local.has(line) || known.has(line)));
    }
    let missing = 0;
    const tracks = [];
    for (const line of lines) {
        const demo = line.match(/^demo:(\d)$/);
        const name = line.split(/[\\/]/).pop();
        const file = local.get(name) || known.get(name);
        if (demo && SONGS[demo[1]]) tracks.push(makeSongTrack(SONGS[demo[1]]));
        else if (/^https?:\/\//i.test(line)) tracks.push(makeUrlTrack(line));
        else if (file) tracks.push(makeFileTrack(file));
        else if (/\.(mp3|wav|ogg|m4a|aac|flac|opus|weba)$/i.test(line)) missing++;
    }
    if (tracks.length) replacePlaylist(tracks);
    if (missing) showTip(`${missing} ${missing === 1 ? "faixa ficou" : "faixas ficaram"} de fora: o navegador não abre arquivos do computador pela lista. Solte a playlist junto com as músicas.`, 8000);
    else if (!tracks.length) showTip("Não há faixas nessa playlist.");
}

/* ==========================================================================
   11. MIXER — volume, balanço e equalizador
   ========================================================================== */

function smoothParam(param, value, immediate) {
    if (!audio.ctx) return;
    if (immediate) param.value = value;
    else param.setTargetAtTime(value, audio.ctx.currentTime, 0.02);
}

function applyVolume(immediate) {
    if (!audio.master) return;
    const value = state.volume / 100;
    smoothParam(audio.master.gain, value * value * 0.9, immediate); // curva perceptual
}

function applyBalance(immediate) {
    if (!audio.panner || !("pan" in audio.panner)) return;
    smoothParam(audio.panner.pan, state.balance / 100, immediate);
}

function applyEq(immediate) {
    if (!audio.filters.length) return;
    state.bands.forEach((gain, index) => {
        smoothParam(audio.filters[index].gain, state.eqOn ? gain : 0, immediate);
    });
    const preamp = state.eqOn ? state.preamp : 0;
    smoothParam(audio.preamp.gain, Math.pow(10, preamp / 20), immediate); // dB → ganho linear
}

/* O trilho tem 28 quadros, do verde ao vermelho: quadro = nível · 27. No
   balanço o nível é a distância do centro. */
function paintLevels() {
    for (const slider of $$("[data-level]")) {
        const volume = slider.dataset.level === "volume";
        const value = volume ? state.volume : state.balance;
        slider.value = String(value);
        slider.style.setProperty("--frame", Math.round((Math.abs(value) / 100) * 27));
        slider.setAttribute("aria-valuetext", volume ? `${value}%` : balanceText());
    }
    miniThumb($(".wa-mini-volume"), [-1, -4, -7]);
    miniThumb($(".wa-mini-balance"), [-11, -14, -17]);
}

const balanceText = () => (state.balance === 0 ? "centro" : `${Math.abs(state.balance)}% ${state.balance < 0 ? "à esquerda" : "à direita"}`);

function setVolume(value) {
    state.volume = Math.max(0, Math.min(100, Math.round(value)));
    ensureAudio();
    applyVolume();
    paintLevels();
    flashMarquee(`Volume: ${state.volume}%`);
    savePrefs();
}

function setBalance(value) {
    state.balance = Math.abs(value) < 12 ? 0 : Math.round(value); // encaixa no centro
    ensureAudio();
    applyBalance();
    paintLevels();
    flashMarquee(state.balance === 0 ? "Balance: Center" : `Balance: ${Math.abs(state.balance)}% ${state.balance < 0 ? "Left" : "Right"}`);
    savePrefs();
}

const bandName = (index) => (index < 0 ? "Preamp" : EQ_BANDS[index].label);

function buildEqBands() {
    const fragment = document.createDocumentFragment();
    for (let index = -1; index < EQ_BANDS.length; index++) {
        const band = document.createElement("label");
        band.className = "wa-band";
        band.style.left = `${index < 0 ? 21 : 78 + index * 18}px`;
        const track = document.createElement("span");
        track.className = "wa-band-track";
        const thumb = document.createElement("span");
        thumb.className = "wa-band-thumb";
        track.append(thumb);

        const input = document.createElement("input");
        input.type = "range";
        input.min = "-12";
        input.max = "12";
        input.step = "0.4";
        input.dataset.band = String(index);
        input.setAttribute("aria-label", index < 0 ? "Pré-amplificação" : `Banda de ${bandName(index)}`);
        band.append(track, input);
        fragment.appendChild(band);
    }
    ui.eqBands.replaceChildren(fragment);
}

/* Posição do cursor: 51 px de percurso para 24 dB. Quadro do trilho: 28
   cores, −12 dB no verde e +12 dB no vermelho. */
function paintEq() {
    for (const input of $$("input[data-band]", ui.eqBands)) {
        const index = Number(input.dataset.band);
        const gain = index < 0 ? state.preamp : state.bands[index];
        const level = (gain + 12) / 24;
        const frame = Math.round(level * 27);
        const [track] = input.parentElement.children;
        track.style.backgroundPosition = `${-13 - (frame % 14) * 15}px ${-164 - Math.floor(frame / 14) * 65}px`;
        track.firstElementChild.style.top = `${Math.floor((1 - level) * 51)}px`;
        input.value = String(gain);
        input.setAttribute("aria-valuetext", `${gain.toFixed(1).replace(".", ",")} dB`);
    }
    ui.eqOn.setAttribute("aria-pressed", String(state.eqOn));
    ui.eqAuto.setAttribute("aria-pressed", String(state.eqAuto));
    paintEqGraph();
}

/* Curva do gráfico: spline cúbica natural pelas dez bandas, com os pontos em
   x = 2 + 12·i e y = (1 − nível) · 18. */
function paintEqGraph() {
    const g = ui.eqGraph;
    const sheet = skin.sheets.eqmain;
    g.clearRect(0, 0, 113, 19);
    g.drawImage(sheet, 0, 294, 113, 19, 0, 0, 113, 19);
    const rowOf = (gain) => Math.max(0, Math.min(18, Math.round((1 - (gain + 12) / 24) * 18)));
    g.drawImage(sheet, 0, 314, 113, 1, 0, rowOf(state.preamp), 113, 1);

    const n = state.bands.length;
    const second = new Float64Array(n);
    const upper = new Float64Array(n);
    for (let i = 1; i < n - 1; i++) {
        const p = 0.5 * second[i - 1] + 2;
        second[i] = -0.5 / p;
        upper[i] = (3 * (state.bands[i + 1] - 2 * state.bands[i] + state.bands[i - 1]) - 0.5 * upper[i - 1]) / p;
    }
    second[n - 1] = 0;
    for (let i = n - 2; i >= 0; i--) second[i] = second[i] * second[i + 1] + upper[i];
    let last = null;
    for (let x = 0; x <= (n - 1) * 12; x++) {
        const i = Math.min(n - 2, Math.floor(x / 12));
        const b = x / 12 - i;
        const a = 1 - b;
        const y = rowOf(a * state.bands[i] + b * state.bands[i + 1]
            + ((a ** 3 - a) * second[i] + (b ** 3 - b) * second[i + 1]) / 6);
        const from = last === null ? y : Math.min(y, last < y ? last + 1 : y);
        const to = last === null ? y : Math.max(y, last > y ? last - 1 : y);
        for (let row = from; row <= to; row++) g.drawImage(sheet, 115, 294 + row, 1, 1, 2 + x, row, 1, 1);
        last = y;
    }
}

function setBand(index, gain) {
    if (index < 0) state.preamp = gain;
    else state.bands[index] = gain;
    ensureAudio();
    applyEq();
    paintEq();
    flashMarquee(`EQ: ${bandName(index)} ${gain >= 0 ? "+" : ""}${gain.toFixed(1)} dB`);
    savePrefs();
}

function setEq({ bands = state.bands, preamp = state.preamp }) {
    state.bands = [...bands];
    state.preamp = preamp;
    applyEq();
    paintEq();
    savePrefs();
}

/* Com AUTO aceso, cada faixa carrega o preset salvo para ela. */
const eqKey = (track) => (track ? trackLabel(track).toLowerCase() : "");
function applyAutoEq() {
    const saved = state.eqAuto && state.autoPresets[eqKey(currentTrack())];
    if (saved) setEq(saved);
}

/* ==========================================================================
   12. MENUS
   ========================================================================== */

const sampleClick = (input) => () => input.click();

const playbackItems = () => [
    { label: "&Previous", hotkey: "Z", action: () => skip(-1) },
    { label: "P&lay", hotkey: "X", action: () => command("play") },
    { label: "P&ause", hotkey: "C", action: pause },
    { label: "&Stop", hotkey: "V", action: stop },
    { label: "&Next", hotkey: "B", action: () => skip(1) },
    "-",
    { label: "&Back 5 seconds", hotkey: "Left", action: () => seekBy(-5) },
    { label: "&Fwd 5 seconds", hotkey: "Right", action: () => seekBy(5) },
    "-",
    { label: "S&tart of list", hotkey: "Ctrl+Z", action: () => playIndex(0) },
    { label: "&Jump to file", hotkey: "J", action: openJump }
];

const skinItems = () => [
    { label: "&Skin browser...", hotkey: "Alt+S", action: () => ui.skinsDialog.showModal() },
    { label: "&Load skin (.wsz)...", action: sampleClick(ui.skinInput) },
    "-",
    ...$$(".skin-choice:not([hidden])").map((choice) => ({
        label: choice.textContent, radio: true, checked: choice.dataset.skin === state.skin, action: () => applySkin(choice.dataset.skin)
    }))
];

const optionItems = () => [
    { label: "&Skins", items: skinItems() },
    "-",
    { label: "Time &elapsed", radio: true, checked: state.timeMode === "elapsed", action: () => setTimeMode("elapsed") },
    { label: "Time re&maining", radio: true, checked: state.timeMode === "remaining", action: () => setTimeMode("remaining") },
    "-",
    { label: "&Always on top", hotkey: "Ctrl+A", checked: state.onTop, action: () => command("on-top") },
    { label: "&Double size", hotkey: "Ctrl+D", checked: windows.isZoomed(), action: () => command("double-size") },
    "-",
    { label: "&Repeat", hotkey: "R", checked: state.repeat, action: toggleRepeat },
    { label: "S&huffle", hotkey: "S", checked: state.shuffle, action: toggleShuffle }
];

const visItems = () => {
    const mode = (label, value) => ({ label, radio: true, checked: state.vis.mode === value, action: () => setVis({ mode: value }) });
    const style = (label, value) => ({ label, radio: true, checked: state.vis.style === value, action: () => setVis({ style: value }) });
    const scope = (label, value) => ({ label, radio: true, checked: state.vis.scope === value, action: () => setVis({ scope: value }) });
    return [
        { label: "&Visualization mode", items: [mode("&Spectrum analyzer", "bars"), mode("&Oscilloscope", "scope"), mode("O&ff", "off")] },
        {
            label: "&Analyzer mode", items: [
                style("&Normal style", "normal"), style("&Fire style", "fire"), style("&Line style", "line"), "-",
                { label: "&Peaks", checked: state.vis.peaks, action: () => setVis({ peaks: !state.vis.peaks }) }, "-",
                { label: "&Thin bands", radio: true, checked: state.vis.thin, action: () => setVis({ thin: true }) },
                { label: "Thi&ck bands", radio: true, checked: !state.vis.thin, action: () => setVis({ thin: false }) }
            ]
        },
        { label: "&Scope mode", items: [scope("&Dot scope", "dots"), scope("&Line scope", "lines"), scope("&Solid scope", "solid")] }
    ];
};

const windowItems = () => [
    { label: "&Main Window", hotkey: "Alt+W", checked: windows.isOpen("main"), action: () => windows.toggle("main") },
    { label: "Playlist &Editor", hotkey: "Alt+E", checked: windows.isOpen("pl"), action: () => windows.toggle("pl") },
    { label: "Graphical E&Q", hotkey: "Alt+G", checked: windows.isOpen("eq"), action: () => windows.toggle("eq") }
];

const addItems = () => [
    { label: "&File...", hotkey: "L", action: sampleClick(ui.fileInput) },
    { label: "&Location...", hotkey: "Ctrl+L", action: () => ui.urlDialog.showModal() },
    { label: "&Directory...", hotkey: "Shift+L", action: sampleClick(ui.folderInput) }
];

const mainItems = () => [
    { label: "Nullsoft &Winamp...", action: () => ui.helpDialog.showModal() },
    "-",
    { label: "&Play", items: addItems() },
    "-",
    ...windowItems(),
    "-",
    { label: "&Options", items: optionItems() },
    { label: "Play&back", items: playbackItems() },
    { label: "&Visualization", items: visItems() },
    "-",
    { label: "&View file info...", hotkey: "Alt+3", action: openInfo },
    { label: "E&xit", hotkey: "Alt+F4", action: () => command("exit") }
];

const presetItems = () => [
    {
        label: "&Load", items: [
            ...Object.keys(EQ_PRESETS).map((name) => ({ label: name.replace("&", "+"), action: () => setEq({ bands: EQ_PRESETS[name], preamp: 0 }) })),
            "-",
            { label: "&Default", action: () => setEq({ bands: Array(10).fill(0), preamp: 0 }) }
        ]
    },
    {
        label: "&Save", items: [{
            label: "&Auto-load preset for this track", disabled: !currentTrack(), action() {
                state.autoPresets[eqKey(currentTrack())] = { bands: [...state.bands], preamp: state.preamp };
                savePrefs();
                flashMarquee("Auto preset saved");
            }
        }]
    },
    {
        label: "&Delete", items: [{
            label: "&Auto-load preset for this track", disabled: !state.autoPresets[eqKey(currentTrack())], action() {
                delete state.autoPresets[eqKey(currentTrack())];
                savePrefs();
            }
        }]
    }
];

const byTitle = (a, b) => trackLabel(a).localeCompare(trackLabel(b), "pt-BR", { numeric: true });
const sortItems = () => [
    { label: "Sort list by &title", action: () => reorder([...state.tracks].sort(byTitle)) },
    { label: "Sort list by &length", action: () => reorder([...state.tracks].sort((a, b) => (a.duration || 0) - (b.duration || 0))) },
    "-",
    { label: "&Reverse list", action: () => reorder([...state.tracks].reverse()) },
    { label: "R&andomize list", action: () => reorder(shuffled(state.tracks)) }
];

const optsItems = () => [
    { label: "Move selection &up", hotkey: "Alt+Up", disabled: !state.selection.size, action: () => moveSelected(-1) },
    { label: "Move selection &down", hotkey: "Alt+Down", disabled: !state.selection.size, action: () => moveSelected(1) }
];

/* Colunas de pledit.bmp: x do botão, x da régua e os itens de cima para baixo. */
const PLAYLIST_MENUS = {
    add: { col: 0, bar: 48, items: [["Add URL", () => ui.urlDialog.showModal()], ["Add dir", sampleClick(ui.folderInput)], ["Add file", sampleClick(ui.fileInput)]] },
    rem: {
        col: 54, bar: 100, items: [
            ["Remove all", () => removeTracks(new Set(state.tracks))], ["Crop selected", cropSelected], ["Remove selected", removeSelected],
            ["Remove dead files", () => removeTracks(new Set(state.tracks.filter((track) => track.broken)))]
        ]
    },
    sel: {
        col: 104, bar: 150, items: [
            ["Invert selection", () => select(state.tracks.filter((track) => !state.selection.has(track)))],
            ["Select none", () => select([])], ["Select all", () => select(state.tracks)]
        ]
    },
    misc: { col: 154, bar: 200, items: [["Sort list", sortItems], ["File info", openInfo], ["Misc options", optsItems]] },
    list: { col: 204, bar: 250, items: [["New list", () => removeTracks(new Set(state.tracks))], ["Save list", savePlaylist], ["Load list", sampleClick(ui.playlistInput)]] }
};
const NESTED = new Set([sortItems, optsItems]);

let popup = null;
function closePopup() {
    popup?.remove();
    popup = null;
    document.removeEventListener("pointerdown", onPopupOutside, true);
}
function onPopupOutside(event) {
    if (popup && !popup.contains(event.target) && !event.target.closest(`[data-pl-menu="${popup.dataset.menu}"]`)) closePopup();
}

function openPlaylistMenu(button) {
    const name = button.dataset.plMenu;
    const wasOpen = popup?.dataset.menu === name;
    closePopup();
    if (wasOpen) return;
    const { col, bar, items } = PLAYLIST_MENUS[name];
    const anchor = button.getBoundingClientRect();
    /* No dedo, o mesmo menu em linhas de 44 px. */
    if (coarseQuery.matches) {
        openMenu(items.map(([label, action]) => (NESTED.has(action) ? { label, items: action() } : { label, action })),
            { x: anchor.left, y: anchor.top, up: true, from: button, label: button.getAttribute("aria-label") });
        return;
    }
    popup = document.createElement("div");
    popup.className = "wa-pl-popup";
    popup.dataset.menu = name;
    popup.dataset.noDrag = "";
    popup.setAttribute("role", "menu");
    popup.style.cssText = `--col:${col};--bar:${bar};height:${items.length * 18}px;bottom:12px;${name === "list" ? "right:22px" : `left:${button.offsetLeft}px`}`;
    items.forEach(([label, action], row) => {
        const item = document.createElement("button");
        item.type = "button";
        item.title = label;
        item.setAttribute("role", "menuitem");
        item.setAttribute("aria-label", label);
        item.style.cssText = `--row:${row};top:${row * 18}px`;
        item.addEventListener("click", () => {
            const { right, top } = item.getBoundingClientRect();
            closePopup();
            if (NESTED.has(action)) openMenu(action(), { x: right, y: top, from: button, label });
            else action();
        });
        popup.append(item);
    });
    popup.addEventListener("keydown", (event) => {
        const rows = [...popup.children];
        const at = rows.indexOf(document.activeElement);
        if (event.key === "ArrowDown") rows[(at + 1) % rows.length].focus();
        else if (event.key === "ArrowUp") rows[(at - 1 + rows.length) % rows.length].focus();
        else if (event.key === "Escape" || event.key === "Tab") {
            closePopup();
            button.focus();
        } else return;
        event.preventDefault();
        event.stopPropagation();
    });
    button.parentElement.append(popup);
    popup.lastElementChild.focus({ preventScroll: true });
    document.addEventListener("pointerdown", onPopupOutside, true);
}

function openUnder(items, button, label) {
    const { left, bottom } = button.getBoundingClientRect();
    openMenu(items, { x: left, y: bottom, from: button, label });
}

/* ==========================================================================
   13. DIÁLOGOS, SKINS E COMANDOS
   ========================================================================== */

function openInfo() {
    const track = state.tracks[state.selection.size ? state.tracks.findIndex((item) => state.selection.has(item)) : state.index];
    const rate = audio.ctx?.sampleRate || 44100;
    const rows = !track ? [["Playlist", "vazia"]] : [
        ["Título", track.title],
        track.artist && ["Artista", track.artist],
        ["Duração", track.duration ? formatTime(track.duration) : "desconhecida"],
        ["Origem", track.song ? "chiptune sintetizado no navegador" : track.url || track.file.name],
        track.song && ["Andamento", `${track.song.bpm} BPM, ${track.song.bars} compassos`],
        track.file && ["Tamanho", `${Math.round(track.file.size / 1024).toLocaleString("pt-BR")} KB`],
        track.file?.type && ["Formato", track.file.type],
        ["Saída", `${rate.toLocaleString("pt-BR")} Hz, ${track.buffer?.numberOfChannels === 1 ? "mono" : "estéreo"}`]
    ].filter(Boolean);
    $("#info-list").replaceChildren(...rows.flatMap(([term, value]) => {
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");
        dt.textContent = term;
        dd.textContent = value;
        return [dt, dd];
    }));
    ui.infoDialog.showModal();
}

function fillJump() {
    const query = $("#jump-input").value.trim().toLowerCase().split(/\s+/);
    const options = state.tracks.map((track, index) => new Option(trackLine(index), String(index)))
        .filter((option) => query.every((word) => option.text.toLowerCase().includes(word)));
    $("#jump-list").replaceChildren(...options);
    if (options.length) options[0].selected = true;
}

function openJump() {
    $("#jump-input").value = "";
    fillJump();
    ui.jumpDialog.showModal();
    $("#jump-input").focus();
}

/* Peças que se repetem não podem sair direto da folha: viram imagens soltas. */
const TILES = {
    "pl-fill-on": [127, 0, 25, 20], "pl-fill-off": [127, 21, 25, 20], "pl-side-l": [0, 42, 12, 29],
    "pl-side-r": [31, 42, 20, 29], "pl-foot": [179, 0, 25, 38], "pl-strip": [72, 57, 25, 14]
};

/* As folhas vão para o CSS com cada pixel já em 4×4. Em escala quebrada
   (celular) o navegador reduz essa cópia, e os pixels saem todos do mesmo
   tamanho em vez de alternar entre finos e grossos. */
const DENSE = 4;
const imageSet = ["image-set", "-webkit-image-set"].find((name) => CSS.supports("background-image", `${name}(url("a.png") ${DENSE}x)`));

function cssImage(sheet) {
    if (!imageSet) return `url(${sheet.toDataURL()})`;
    const dense = document.createElement("canvas");
    dense.width = sheet.width * DENSE;
    dense.height = sheet.height * DENSE;
    const g = dense.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.drawImage(sheet, 0, 0, dense.width, dense.height);
    return `${imageSet}(url(${dense.toDataURL()}) ${DENSE}x)`;
}

function wearSkin(next) {
    skin = next;
    const style = ui.desktop.style;
    ui.desktop.classList.toggle("has-dense-skin", Boolean(imageSet));
    for (const [name, sheet] of Object.entries(skin.sheets)) style.setProperty(`--sk-${name}`, cssImage(sheet));
    const tile = document.createElement("canvas");
    for (const [name, [x, y, w, h]] of Object.entries(TILES)) {
        tile.width = w;
        tile.height = h;
        tile.getContext("2d").drawImage(skin.sheets.pledit, x, y, w, h, 0, 0, w, h);
        style.setProperty(`--sk-${name}`, cssImage(tile));
    }
    style.setProperty("--pl-normal", skin.playlist.normal);
    style.setProperty("--pl-current", skin.playlist.current);
    style.setProperty("--pl-bg", skin.playlist.normalbg);
    style.setProperty("--pl-selected", skin.playlist.selectedbg);
    paintMarquee();
    paintEq();
    paintSelection();
    paintStrip();
    updateTransportUi();
    if (isActive()) startVisualizer();
}

let customSkin = null;
function applySkin(name) {
    const known = name in THEMES || (name === "custom" && customSkin);
    state.skin = known ? name : "classic";
    wearSkin(state.skin === "custom" ? customSkin : paintSkin(state.skin));
    $$(".skin-choice").forEach((choice) => {
        const checked = choice.dataset.skin === state.skin;
        choice.setAttribute("aria-checked", String(checked));
        choice.tabIndex = checked ? 0 : -1;
    });
    if (state.skin === "custom") return;
    try {
        localStorage.setItem("winamp-skin", state.skin);
    } catch (error) {
        /* armazenamento indisponível */
    }
}

async function loadSkinFile(file) {
    try {
        customSkin = await readWsz(file);
    } catch (error) {
        showTip(error instanceof RangeError ? "O arquivo não é um .wsz válido." : error.message, 6000);
        return;
    }
    const choice = $('.skin-choice[data-skin="custom"]');
    choice.textContent = file.name.replace(/\.[^.]+$/, "");
    choice.hidden = false;
    applySkin("custom");
}

function setTimeMode(mode) {
    state.timeMode = mode;
    updateTimeDisplay();
    savePrefs();
}

function toggleShuffle() {
    resetShuffle();
    state.shuffle = !state.shuffle;
    paintToggles();
    savePrefs();
}

function toggleRepeat() {
    state.repeat = !state.repeat;
    paintToggles();
    savePrefs();
}

function paintToggles() {
    ui.shuffle.setAttribute("aria-pressed", String(state.shuffle));
    ui.repeat.setAttribute("aria-pressed", String(state.repeat));
    ui.workspace.classList.toggle("is-on-top", state.onTop);
    $(".wa-clutter-a").setAttribute("aria-pressed", String(state.onTop));
    $(".wa-clutter-d").setAttribute("aria-pressed", String(windows.isZoomed()));
}

/* Chamado a cada mudança de tamanho, posição ou visibilidade das janelas. */
function syncWindows() {
    ui.stage.style.setProperty("--stage-scale", windows.scale());
    ui.stage.style.setProperty("--pl-fill", `${Math.floor((windows.width() - 150) / 2)}px`);
    for (const name of ["eq", "pl"]) $(`[data-window-toggle="${name}"]`).setAttribute("aria-pressed", String(windows.isOpen(name)));
    ui.footVis.hidden = windows.width() < 350;
    syncScroll();
    paintStrip();
    paintToggles();
    drawMiniVis();
}

function command(name, button) {
    switch (name) {
        case "play":
            /* Tocando, o play recomeça a faixa; em pausa, continua; com a
               playlist vazia, abre a escolha de arquivos. */
            if (state.tracks.length) play(state.paused ? state.position : 0);
            else ui.fileInput.click();
            break;
        case "pause": pause(); break;
        case "stop": stop(); break;
        case "next": skip(1); break;
        case "prev": skip(-1); break;
        case "eject":
        case "open-files": ui.fileInput.click(); break;
        case "load-skin": ui.skinInput.click(); break;
        case "main-menu": openUnder(mainItems(), button, "Menu do Winamp"); break;
        case "options-menu": openUnder(optionItems(), button, "Opções"); break;
        case "vis-menu": openUnder(visItems(), button, "Visualização"); break;
        case "file-info": openInfo(); break;
        case "open-help": ui.helpDialog.showModal(); break;
        case "minimize": windows.minimize(true); paintTask(); break;
        case "exit":
            stop();
            windows.minimize(true);
            paintTask(true);
            break;
        case "open-winamp":
            if (!windows.isOpen("main")) windows.toggle("main", true);
            windows.minimize(false);
            windows.activate("main");
            paintTask();
            break;
        case "restore-demo":
            restoreDemoPlaylist();
            command("open-winamp");
            showTip("Playlist demo carregada.");
            break;
        case "on-top":
            state.onTop = !state.onTop;
            paintToggles();
            savePrefs();
            break;
        case "double-size":
            windows.zoom();
            break;
        default: break;
    }
}

function paintTask(closed = false) {
    const minimized = windows.isMinimized();
    ui.taskButton.hidden = closed;
    ui.taskButton.classList.toggle("is-active", !minimized);
    ui.taskButton.setAttribute("aria-label", minimized ? "Restaurar Winamp" : "Minimizar Winamp");
}

function startMenu() {
    const { left, top } = ui.startButton.getBoundingClientRect();
    openMenu([
        { label: "&Winamp", action: () => command("open-winamp") },
        ...(windows.isMinimized() ? [] : windowItems()),
        { label: "&Restaurar janelas", action: () => { windows.reset(); paintTask(); } },
        "-",
        { label: "&Minhas músicas...", action: () => command("open-files") },
        { label: "&Playlist demo", action: () => command("restore-demo") },
        { label: "&Skins", items: skinItems() },
        { label: "&Leia-me", action: () => command("open-help") },
        "-",
        { label: "&Todos os labs", href: "/labs/" },
        { label: "&Diogo Paulino", href: "/" }
    ], { x: left, y: top, up: true, from: ui.startButton, label: "Menu Iniciar" });
}

function updateClock() {
    ui.clock.textContent = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date());
}

/* ==========================================================================
   14. PREFERÊNCIAS
   ========================================================================== */

/* Preferências do player (volume, balanço, EQ, modos, visualizador). */
const PREFS_KEY = "winamp-prefs-v1";
let prefsTimer = 0;
function savePrefs() {
    window.clearTimeout(prefsTimer);
    prefsTimer = window.setTimeout(() => {
        try {
            localStorage.setItem(PREFS_KEY, JSON.stringify({
                volume: state.volume,
                balance: state.balance,
                eqOn: state.eqOn,
                eqAuto: state.eqAuto,
                autoPresets: state.autoPresets,
                preamp: state.preamp,
                bands: state.bands,
                shuffle: state.shuffle,
                repeat: state.repeat,
                visMode: state.vis.mode,
                vis: state.vis,
                timeMode: state.timeMode,
                onTop: state.onTop
            }));
        } catch (error) {
            /* armazenamento indisponível */
        }
    }, 250);
}

function loadPrefs() {
    let data = null;
    try {
        data = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    } catch (error) {
        data = null;
    }
    if (!data || typeof data !== "object") return;
    const clampNum = (v, a, b, d) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
    const bandsOf = (list) => EQ_BANDS.map((_, i) => clampNum(Array.isArray(list) ? list[i] : 0, -12, 12, 0));
    state.volume = Math.round(clampNum(data.volume, 0, 100, 78));
    state.balance = Math.round(clampNum(data.balance, -100, 100, 0));
    state.preamp = clampNum(data.preamp, -12, 12, 0);
    state.bands = bandsOf(data.bands);
    state.eqOn = data.eqOn !== false;
    state.eqAuto = data.eqAuto === true;
    for (const [name, preset] of Object.entries(data.autoPresets || {})) {
        state.autoPresets[name] = { bands: bandsOf(preset?.bands), preamp: clampNum(preset?.preamp, -12, 12, 0) };
    }
    state.shuffle = data.shuffle === true;
    state.repeat = data.repeat === true;
    state.onTop = data.onTop === true;
    const vis = data.vis || {};
    if (VIS_MODES.includes(data.visMode)) state.vis.mode = data.visMode;
    if (["normal", "fire", "line"].includes(vis.style)) state.vis.style = vis.style;
    if (["dots", "lines", "solid"].includes(vis.scope)) state.vis.scope = vis.scope;
    state.vis.thin = vis.thin === true;
    state.vis.peaks = vis.peaks !== false;
    if (data.timeMode === "remaining") state.timeMode = "remaining";
}

/* ==========================================================================
   15. LIGAÇÃO DE EVENTOS
   ========================================================================== */

function bindTransport() {
    document.addEventListener("click", (event) => {
        const button = event.target.closest("[data-cmd]");
        if (button) command(button.dataset.cmd, button);
    });

    ui.timeButton.addEventListener("click", () => setTimeMode(state.timeMode === "elapsed" ? "remaining" : "elapsed"));
    ui.visButton.addEventListener("click", () => {
        setVis({ mode: VIS_MODES[(VIS_MODES.indexOf(state.vis.mode) + 1) % VIS_MODES.length] });
    });
    ui.shuffle.addEventListener("click", toggleShuffle);
    ui.repeat.addEventListener("click", toggleRepeat);

    document.addEventListener("input", (event) => {
        const { level } = event.target.dataset;
        if (level === "volume") setVolume(Number(event.target.value));
        else if (level === "balance") setBalance(Number(event.target.value));
    });

    /* Enquanto a letra do OAIDV está pressionada, o letreiro diz o que ela faz. */
    $(".wa-clutter").addEventListener("pointerdown", (event) => {
        const { hint } = event.target.dataset;
        if (hint) flashMarquee(hint);
    });

    for (const slider of [ui.seek, ui.miniSeek]) {
        slider.addEventListener("input", () => {
            const track = currentTrack();
            if (!track?.duration) return;
            state.seeking = true;
            state.position = Number(slider.value) * track.duration / 1000;
            updateTimeDisplay();
            flashMarquee(`Seek to: ${formatTime(state.position)}/${formatTime(track.duration)} (${Math.round(slider.value / 10)}%)`);
        });
        const commit = () => {
            if (!state.seeking) return;
            state.seeking = false;
            seekTo(state.position);
        };
        slider.addEventListener("change", commit);
        slider.addEventListener("pointercancel", commit);
        slider.addEventListener("blur", commit);
    }

    ui.marqueeBox.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        windows.activate("main");
        const from = event.clientX;
        const start = marquee.offset;
        marquee.held = true;
        track(ui.marqueeBox, event, (move) => {
            marquee.offset = start - Math.round((move.clientX - from) / windows.scale());
            paintMarquee();
        }, () => { marquee.held = false; });
    });
}

function bindEqualizer() {
    buildEqBands();
    ui.eqBands.addEventListener("input", (event) => setBand(Number(event.target.dataset.band), Number(event.target.value)));
    ui.eqBands.addEventListener("dblclick", (event) => {
        if (event.target.dataset.band) setBand(Number(event.target.dataset.band), 0);
    });
    ui.eqOn.addEventListener("click", () => {
        state.eqOn = !state.eqOn;
        ensureAudio();
        applyEq();
        paintEq();
        savePrefs();
    });
    ui.eqAuto.addEventListener("click", () => {
        state.eqAuto = !state.eqAuto;
        applyAutoEq();
        paintEq();
        savePrefs();
    });
    ui.eqPresets.addEventListener("click", () => openUnder(presetItems(), ui.eqPresets, "Presets"));
    $$("[data-eq-all]").forEach((button) => {
        button.addEventListener("click", () => setEq({ bands: Array(10).fill(Number(button.dataset.eqAll)) }));
    });
}

function bindPlaylist() {
    const list = ui.playlist;
    const indexAt = (event) => {
        const item = event.target.closest(".wa-pl-item");
        return item ? Number(item.dataset.index) : -1;
    };
    const range = (from, to) => state.tracks.slice(Math.min(from, to), Math.max(from, to) + 1);

    list.addEventListener("pointerdown", (event) => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        const index = indexAt(event);
        if (index < 0) return select([]);
        const track0 = state.tracks[index];
        if (event.shiftKey) return select(range(state.anchor, index), index);
        state.anchor = index;
        if (event.ctrlKey || event.metaKey) {
            const next = new Set(state.selection);
            if (!next.delete(track0)) next.add(track0);
            return select(next, index);
        }
        if (!state.selection.has(track0)) select([track0], index);
        else select(state.selection, index);

        /* Arrastar leva a seleção junto, uma linha por vez. */
        let from = event.clientY;
        let dragged = false;
        track(list, event, (move) => {
            const step = Math.trunc((move.clientY - from) / (rowHeight() * windows.scale()));
            if (!step) return;
            dragged = true;
            if (moveSelected(Math.sign(step))) from += Math.sign(step) * rowHeight() * windows.scale();
        }, () => {
            if (!dragged) select([track0], index);
        });
    });

    /* No dedo, um toque já toca a faixa. */
    list.addEventListener("click", (event) => {
        if (!coarseQuery.matches && event.pointerType !== "touch") return;
        const index = indexAt(event);
        if (index < 0) return;
        select([state.tracks[index]], index);
        playIndex(index);
    });

    list.addEventListener("dblclick", (event) => {
        const index = indexAt(event);
        if (index >= 0 && !coarseQuery.matches) playIndex(index);
    });

    list.addEventListener("scroll", syncScroll, { passive: true });

    list.addEventListener("keydown", (event) => {
        const last = state.tracks.length - 1;
        if (last < 0) return;
        const ctrl = event.ctrlKey || event.metaKey;
        const page = Math.max(1, Math.floor(list.clientHeight / rowHeight()) - 1);
        const go = { ArrowDown: state.cursor + 1, ArrowUp: state.cursor - 1, Home: 0, End: last, PageDown: state.cursor + page, PageUp: state.cursor - page }[event.key];
        if (event.altKey && ["ArrowUp", "ArrowDown"].includes(event.key)) moveSelected(event.key === "ArrowUp" ? -1 : 1);
        else if (go !== undefined) {
            const to = Math.max(0, Math.min(last, go));
            if (event.shiftKey) select(range(state.anchor, to), to);
            else {
                state.anchor = to;
                select([state.tracks[to]], to);
            }
            revealCursor();
        } else if (event.key === "Enter") playIndex(state.cursor);
        else if (event.key === " ") select([state.tracks[state.cursor]]);
        else if (ctrl && event.key.toLowerCase() === "a") select(state.tracks);
        else if (ctrl && event.key.toLowerCase() === "i") select(state.tracks.filter((item) => !state.selection.has(item)));
        else if (event.key === "Delete" || event.key === "Backspace") {
            if (ctrl && event.shiftKey) removeTracks(new Set(state.tracks));
            else if (ctrl) cropSelected();
            else removeSelected();
        } else return;
        event.preventDefault();
        event.stopPropagation();
    });

    ui.playlistHandle.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const from = event.clientY;
        const start = list.scrollTop;
        const travel = (list.clientHeight - 18) * windows.scale();
        ui.playlistHandle.classList.add("is-held");
        track(ui.playlistHandle, event, (move) => {
            list.scrollTop = start + ((move.clientY - from) / travel) * (list.scrollHeight - list.clientHeight);
        }, () => ui.playlistHandle.classList.remove("is-held"));
    });

    $$("[data-pl-scroll]").forEach((button) => {
        button.addEventListener("click", () => { list.scrollTop += Number(button.dataset.plScroll) * rowHeight(); });
    });
    $$("[data-pl-menu]").forEach((button) => button.addEventListener("click", () => openPlaylistMenu(button)));
    for (const grip of [$("#wa-pl-resize"), $(".wa-pl-stretch")]) {
        grip.addEventListener("pointerdown", (event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            windows.resize(event);
        });
    }
}

function bindWindowChrome() {
    $$("[data-window-toggle]").forEach((button) => {
        button.addEventListener("click", () => windows.toggle(button.dataset.windowToggle));
    });
    $$("[data-window-close]").forEach((button) => {
        button.addEventListener("click", () => windows.toggle(button.dataset.windowClose, false));
    });
    $$("[data-shade]").forEach((button) => {
        button.addEventListener("click", () => windows.shade(button.dataset.shade));
    });

    ui.stage.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        const at = { x: event.clientX, y: event.clientY };
        if (event.target.closest(".wa-vis")) return openMenu(visItems(), { ...at, label: "Visualização" });
        const item = event.target.closest(".wa-pl-item");
        if (!item) return openMenu(mainItems(), { ...at, label: "Menu do Winamp" });
        const index = Number(item.dataset.index);
        if (!state.selection.has(state.tracks[index])) select([state.tracks[index]], index);
        openMenu([
            { label: "&Play item", hotkey: "Enter", action: () => playIndex(index) },
            "-",
            { label: "&Remove item(s)", hotkey: "Del", action: removeSelected },
            { label: "&Crop item(s)", hotkey: "Ctrl+Del", action: cropSelected },
            "-",
            ...optsItems(),
            "-",
            { label: "&View file info...", hotkey: "Alt+3", action: openInfo }
        ], { ...at, label: "Faixa" });
    });
}

function bindDesktop() {
    ui.startButton.addEventListener("click", startMenu);
    ui.taskButton.addEventListener("click", () => {
        windows.minimize();
        paintTask();
    });

    $$("[data-close-dialog]").forEach((button) => {
        button.addEventListener("click", () => button.closest("dialog")?.close());
    });

    const choices = $$(".skin-choice");
    choices.forEach((button) => button.addEventListener("click", () => applySkin(button.dataset.skin)));
    $("#skin-list").addEventListener("keydown", (event) => {
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const visible = choices.filter((choice) => !choice.hidden);
        const next = visible[(visible.indexOf(document.activeElement) + step + visible.length) % visible.length];
        applySkin(next.dataset.skin);
        next.focus();
    });

    $("#jump-input").addEventListener("input", fillJump);
    $("#jump-input").addEventListener("keydown", (event) => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        const options = $("#jump-list");
        if (!step || !options.length) return;
        event.preventDefault();
        options.selectedIndex = Math.max(0, Math.min(options.length - 1, options.selectedIndex + step));
    });
    $("#jump-list").addEventListener("dblclick", () => $("#jump-form").requestSubmit());
    $("#jump-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const { value } = $("#jump-list");
        ui.jumpDialog.close();
        if (value) playIndex(Number(value));
    });
    $("#url-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const { value } = $("#url-input");
        if (!/^https?:\/\//i.test(value)) return;
        ui.urlDialog.close();
        addTracks([makeUrlTrack(value)]);
        playIndex(state.tracks.length - 1);
    });

    for (const [input, open] of [
        [ui.fileInput, (files) => loadFiles(files)], [ui.folderInput, (files) => loadFiles(files, { playNow: !isActive() })],
        [ui.playlistInput, ([file]) => loadPlaylistFile(file)], [ui.skinInput, ([file]) => loadSkinFile(file)]
    ]) {
        input.addEventListener("change", () => {
            const files = [...input.files];
            input.value = "";
            if (files.length) open(files);
        });
    }
}

function bindFileDrop() {
    let dragDepth = 0;
    const hide = () => {
        dragDepth = 0;
        ui.dropOverlay.classList.remove("is-visible");
        ui.dropOverlay.setAttribute("aria-hidden", "true");
    };

    window.addEventListener("dragenter", (event) => {
        if (!event.dataTransfer?.types.includes("Files")) return;
        event.preventDefault();
        dragDepth += 1;
        ui.dropOverlay.classList.add("is-visible");
        ui.dropOverlay.setAttribute("aria-hidden", "false");
    });

    window.addEventListener("dragover", (event) => {
        if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    });

    window.addEventListener("dragleave", (event) => {
        if (!event.dataTransfer?.types.includes("Files")) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) hide();
    });

    window.addEventListener("drop", (event) => {
        if (!event.dataTransfer?.files.length) return;
        event.preventDefault();
        hide();
        loadFiles(event.dataTransfer.files);
    });
}

/* Atalhos do Winamp. Ctrl+W, Ctrl+T e Ctrl+R ficam de fora porque são do
   navegador, e no Mac a tecla Cmd também continua com ele. */
const HOTKEYS = {
    z: () => skip(-1),
    x: () => command("play"),
    c: () => pause(),
    v: () => stop(),
    b: () => skip(1),
    l: () => ui.fileInput.click(),
    j: () => openJump(),
    s: () => toggleShuffle(),
    r: () => toggleRepeat(),
    "shift+l": () => ui.folderInput.click(),
    "ctrl+l": () => ui.urlDialog.showModal(),
    "ctrl+z": () => playIndex(0),
    "ctrl+d": () => command("double-size"),
    "ctrl+a": () => command("on-top"),
    "alt+w": () => windows.toggle("main"),
    "alt+e": () => windows.toggle("pl"),
    "alt+g": () => windows.toggle("eq"),
    "alt+s": () => ui.skinsDialog.showModal(),
    "alt+f": () => openUnder(mainItems(), $(".wa-option"), "Menu do Winamp"),
    "alt+3": () => openInfo()
};

let typed = "";
function bindHotkeys() {
    window.addEventListener("keydown", (event) => {
        const target = event.target;
        // Num slider, só as setas são dele: Z X C V B seguem valendo depois de mexer no volume.
        const onSlider = target instanceof HTMLElement && target.matches("input[type=range]") && !event.key.startsWith("Arrow");
        if (!onSlider && target instanceof HTMLElement && target.matches("input, select, textarea, [contenteditable]")) return;
        if (event.metaKey || document.querySelector("dialog[open]") || isMenuOpen()) return;

        const letter = event.altKey && /^(Key|Digit)/.test(event.code) ? event.code.replace(/^Key|^Digit/, "").toLowerCase() : event.key.toLowerCase();
        const bare = !event.ctrlKey && !event.altKey;

        /* O segredo do 2.x: digitar "nullsoft" troca o título das janelas. */
        if (bare && /^[a-z]$/.test(letter) && !event.repeat) {
            typed = (typed + letter).slice(-8);
            if (typed === "nullsoft") ui.main.classList.toggle("is-llama");
            const secret = typed.lastIndexOf("nul");
            if (secret >= 0 && "nullsoft".startsWith(typed.slice(secret))) {
                event.preventDefault();
                return;
            }
        }

        // Uma tecla mantida só repete ajustes contínuos de posição e volume.
        if (event.repeat && !event.key.startsWith("Arrow")) return;
        if (bare && letter === " ") {
            if (target instanceof HTMLElement && target.matches("button, a")) return;
            event.preventDefault();
            if (state.playing) pause();
            else command("play");
            return;
        }
        if (bare && letter.startsWith("arrow")) {
            event.preventDefault();
            if (letter === "arrowleft" || letter === "arrowright") seekBy(letter === "arrowleft" ? -5 : 5);
            else setVolume(state.volume + (letter === "arrowup" ? 2 : -2));
            return;
        }
        const name = `${event.ctrlKey ? "ctrl+" : ""}${event.altKey ? "alt+" : ""}${event.shiftKey ? "shift+" : ""}${letter}`;
        const run = HOTKEYS[name];
        if (!run) return;
        event.preventDefault();
        run();
    });
}

/* ==========================================================================
   16. INICIALIZAÇÃO
   ========================================================================== */

function init() {
    updateClock();
    bindTransport();
    bindEqualizer();
    bindPlaylist();
    bindWindowChrome();
    bindDesktop();
    bindFileDrop();
    bindHotkeys();

    loadPrefs();
    windows.restore();
    let savedSkin = "classic";
    try {
        savedSkin = localStorage.getItem("winamp-skin") || "classic";
    } catch (error) {
        /* armazenamento indisponível */
    }
    applySkin(savedSkin);
    bindMediaSession();
    restoreDemoPlaylist();
    paintLevels();
    paintToggles();
    windows.layout();

    const handleResize = () => {
        closePopup();
        windows.layout();
    };
    if (window.LabRuntime) LabRuntime.debounceResize(handleResize);
    else window.addEventListener("resize", handleResize, { passive: true });
    compactQuery.addEventListener("change", handleResize);

    // A música segue tocando com a aba oculta (é um player); só o desenho para.
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) haltVisualizer();
        else if (isActive()) startVisualizer();
    });
    // Gesto do usuário destrava o áudio que o sistema suspendeu.
    const wake = () => {
        if (audio.ctx && audio.ctx.state !== "running" && audio.ctx.state !== "closed") {
            const p = audio.ctx.resume();
            if (p && p.catch) p.catch(() => {});
        }
    };
    window.addEventListener("pointerdown", wake, true);

    every(updateClock, 30000);
    every(tickMarquee, 220);
    every(() => {
        if (state.playing || state.seeking) updateTimeDisplay();
    }, 250);
    every(() => {
        blinkOff = !blinkOff;
        if (state.paused) updateTimeDisplay();
    }, 1000);
}

init();
