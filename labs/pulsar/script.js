(function () {
    'use strict';

    /**
     * Pulsar — instrumento musical em forma de constelação.
     *
     * Campo = grade de 16 passos (X) por 11 notas (Y):
     *   passo  = meio tempo; a volta completa tem 16 × ½ = 8 tempos
     *   linha  → grau da escala (topo = agudo)
     *            midi = tônica + oitava·12 + escala[linha % 5]
     *   coluna → pan estéreo e instante em que a nota soa
     *
     * Um feixe varre o campo da esquerda para a direita e toca as notas da
     * coluna exatamente quando cruza o centro dela:
     *   x(beat) = campo.x + ((beat / ½ + ½) mod 16) · largura da coluna
     *
     * As escalas têm cinco notas e nenhum semitom. Por isso qualquer desenho
     * soa consonante, inclusive com o drone de tônica + quinta.
     *
     * Dueto (cânone): um segundo feixe anda 8 passos atrás do primeiro e
     * responde uma oitava acima, com metade da intensidade.
     *
     * Remaster — timing de verdade ("A Tale of Two Clocks", C. Wilson):
     *   O relógio musical é o do áudio (AudioContext.currentTime), não o rAF.
     *   Um agendador roda a cada 25 ms e marca notas até 120 ms à frente com
     *   precisão de amostra; o desenho só reage quando o áudio chega lá.
     *     tempo(beat) = âncora_t + (beat − âncora_beat) · 60/BPM
     *   Sem Web Audio, o mesmo agendador usa performance.now().
     *   Mudar BPM/modo reancora a grade no beat atual (sem salto).
     *
     * Desempenho: brilhos são sprites pré-renderizados por linha da grade, o
     * fundo (nebulosa) é cacheado num canvas e só as estrelas piscam por
     * frame — nada de createRadialGradient no laço.
     */

    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });

    const COLS = 16;
    const ROWS = 11;
    const STEP = 0.5;            // tempos por coluna
    const LINK_COLS = 4;         // alcance de uma linha da constelação
    const LINK_ROWS = 4;
    const MIN_BPM = 40;
    const MAX_BPM = 200;

    const NOTE_MIDI = { C: 48, D: 50, E: 52, F: 53, G: 55, A: 57, B: 59 };
    const SCALES = {
        major: [0, 2, 4, 7, 9],
        airy: [0, 2, 5, 7, 9],
        suspended: [0, 2, 5, 7, 10],
        minor: [0, 3, 5, 7, 10]
    };
    const MAX_ORBS = 64;
    const MAX_VOICES = window.matchMedia('(pointer: coarse)').matches ? 14 : 22;
    const MAX_STARS = 160;
    const STORAGE_KEY = 'pulsar-state-v4';
    const OLD_STORAGE_KEY = 'pulsar-state-v3';
    const DPR_CAP = 2;
    const LOOKAHEAD = 0.12;      // s de antecedência no agendamento
    const SCHED_EVERY = 25;      // ms entre rodadas do agendador

    // [coluna, linha]: duas frases em arco sobre um baixo espaçado.
    const DEFAULT_SCORE = [
        [0, 0], [6, 3], [8, 1], [14, 3],
        [0, 5], [2, 7], [3, 8], [5, 7], [7, 5],
        [8, 6], [10, 8], [11, 9], [13, 8], [15, 6]
    ];

    const THEMES = {
        nebula: ['#22d3ee', '#a855f7', '#f472b6'],
        aurora: ['#34d399', '#22d3ee', '#818cf8'],
        sunset: ['#fb7185', '#fbbf24', '#f472b6'],
        deep: ['#60a5fa', '#818cf8', '#22d3ee']
    };

    const PRESETS = [
        { name: 'Nebula', themeKey: 'nebula', scale: 'major', root: 'E', waveform: 'sine', bpm: 96, reverbMix: 0.42 },
        { name: 'Aurora', themeKey: 'aurora', scale: 'airy', root: 'C', waveform: 'triangle', bpm: 112, reverbMix: 0.38 },
        { name: 'Sunset', themeKey: 'sunset', scale: 'suspended', root: 'D', waveform: 'warm', bpm: 84, reverbMix: 0.5 },
        { name: 'Deep', themeKey: 'deep', scale: 'minor', root: 'A', waveform: 'sine', bpm: 72, reverbMix: 0.58 }
    ];

    const state = {
        presetIndex: 0,
        volume: 0.82,
        bpm: 0,                  // 0 = andamento original do modo
        droneOn: false,
        duet: false,
        started: false,
        playing: false
    };

    const reduceMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion = reduceMotionMq.matches;

    let width = 0;
    let height = 0;
    let field = { x: 0, y: 0, w: 1, h: 1, cw: 1, ch: 1 };
    let orbs = [];
    const orbsById = new Map();
    let idCounter = 1;
    let links = [];
    let linksDirty = true;
    let visuals = [];  // eventos visuais aguardando o áudio: { kind, id, at }
    let ripples = [];
    let stars = [];
    const rowGlow = new Array(ROWS).fill(-10);
    let downbeatFlash = 0;
    let ghost = null;  // célula sob o mouse ou sob o cursor do teclado
    let drag = null;
    let saveTimer = 0;
    let lastFrame = 0;
    let bgLayer = null;
    let bgDirty = true;
    let sprites = null;

    const hudMeta = document.getElementById('hudMeta');
    const presetNameEl = document.getElementById('presetName');
    const startCard = document.getElementById('startCard');
    const announcer = document.getElementById('announce');

    function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }
    function mod(v, n) { return ((v % n) + n) % n; }
    function perfNow() { return performance.now() * 0.001; }
    // Um respiro antes da coluna 1, para a primeira nota não sair cortada.
    let pausedBeat = -STEP / 2;
    function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
    function getPreset() { return PRESETS[state.presetIndex]; }
    function isDark() { return document.documentElement.getAttribute('data-theme') !== 'light'; }
    const taps = [];
    function getBpm() { return state.bpm || getPreset().bpm; }
    function beatDuration() { return 60 / getBpm(); }

    function hexToRgb(hex) {
        const n = parseInt(hex.slice(1), 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    function lerpColor(a, b, t) {
        return {
            r: (a.r + (b.r - a.r) * t + 0.5) | 0,
            g: (a.g + (b.g - a.g) * t + 0.5) | 0,
            b: (a.b + (b.b - a.b) * t + 0.5) | 0
        };
    }

    // No tema claro, textos e linhas usam a mesma cor escurecida para ter contraste.
    function inked(c) { return isDark() ? c : lerpColor(c, { r: 0, g: 0, b: 0 }, 0.36); }

    function rgba(c, a) { return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')'; }

    function colorForT(t) {
        const stops = THEMES[getPreset().themeKey];
        const a = hexToRgb(stops[0]);
        const b = hexToRgb(stops[1]);
        const c = hexToRgb(stops[2]);
        return t <= 0.5 ? lerpColor(a, b, t * 2) : lerpColor(b, c, (t - 0.5) * 2);
    }

    // ---------------------------------------------------------------------
    // Grade: tela <-> célula
    // ---------------------------------------------------------------------

    function cellAt(x, y) {
        return {
            col: clamp(Math.floor((x - field.x) / field.cw), 0, COLS - 1),
            row: ROWS - 1 - clamp(Math.floor((y - field.y) / field.ch), 0, ROWS - 1)
        };
    }

    function colX(col) { return field.x + (col + 0.5) * field.cw; }
    function rowY(row) { return field.y + (ROWS - 0.5 - row) * field.ch; }

    function midiForRow(row) {
        const preset = getPreset();
        const scale = SCALES[preset.scale];
        return NOTE_MIDI[preset.root] + ((row / scale.length) | 0) * 12 + scale[row % scale.length];
    }

    const notes = ['Dó', 'Dó♯', 'Ré', 'Ré♯', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Sol♯', 'Lá', 'Lá♯', 'Si'];
    function pitchLabel(row) {
        const midi = midiForRow(row);
        return notes[midi % 12] + (Math.floor(midi / 12) - 1);
    }

    // Graves maiores, agudos menores, sempre dentro da célula.
    function radiusForRow(row) {
        return clamp(Math.min(field.cw, field.ch) * 0.4, 8, 19) * (1.12 - 0.24 * row / (ROWS - 1));
    }

    // ---------------------------------------------------------------------
    // Sprites de brilho (um por linha da grade) — trocados com tema/modo
    // ---------------------------------------------------------------------

    function makeSprite(size, draw) {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        draw(c.getContext('2d'), size);
        return c;
    }

    // Rastro do feixe: transparente atrás, aceso na frente.
    function makeBeam(col, dark) {
        return makeSprite(128, function (g, s) {
            const gr = g.createLinearGradient(0, 0, s, 0);
            gr.addColorStop(0, rgba(col, 0));
            gr.addColorStop(0.7, rgba(col, dark ? 0.09 : 0.1));
            gr.addColorStop(1, rgba(col, dark ? 0.32 : 0.3));
            g.fillStyle = gr;
            g.fillRect(0, 0, s, s);
        });
    }

    function buildSprites() {
        const dark = isDark();
        const glow = [];
        const body = [];
        const css = [];
        for (let i = 0; i < ROWS; i++) {
            const col = colorForT(i / (ROWS - 1));
            css.push(rgba(inked(col), 1));
            glow.push(makeSprite(128, function (g, s) {
                const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
                gr.addColorStop(0, rgba(col, dark ? 0.75 : 0.55));
                gr.addColorStop(0.35, rgba(col, dark ? 0.3 : 0.2));
                gr.addColorStop(1, rgba(col, 0));
                g.fillStyle = gr;
                g.fillRect(0, 0, s, s);
            }));
            body.push(makeSprite(64, function (g, s) {
                const r = s / 2;
                const gr = g.createRadialGradient(r * 0.75, r * 0.7, r * 0.1, r, r, r);
                gr.addColorStop(0, dark ? '#fff' : 'rgba(255,255,255,0.95)');
                gr.addColorStop(0.19, rgba(col, 1));
                gr.addColorStop(0.69, rgba(lerpColor(col, { r: 4, g: 6, b: 28 }, .63), 1));
                gr.addColorStop(0.93, rgba(col, 1));
                gr.addColorStop(1, '#fff');
                g.fillStyle = gr;
                g.beginPath();
                g.arc(r, r, r - 0.5, 0, Math.PI * 2);
                g.fill();
            }));
        }
        const stops = THEMES[getPreset().themeKey];
        sprites = {
            glow: glow,
            body: body,
            css: css,
            beam: makeBeam(hexToRgb(stops[0]), dark),
            answer: makeBeam(hexToRgb(stops[2]), dark)
        };
    }

    function applyThemeVars() {
        const stops = THEMES[getPreset().themeKey];
        const root = document.documentElement.style;
        stops.forEach(function (stop, i) {
            root.setProperty('--p-' + (i + 1), rgba(inked(hexToRgb(stop)), 1));
        });
        root.setProperty('--accent-gradient', 'linear-gradient(135deg, ' + stops[0] + ', ' + stops[1] + ')');
        const mid = hexToRgb(stops[1]);
        root.setProperty('--glow-color', rgba(mid, 0.36));
        const dark = isDark();
        const themeMeta = document.querySelector('meta[name="theme-color"]');
        if (themeMeta) themeMeta.setAttribute('content', dark ? '#05060d' : '#e7ebf8');
        buildSprites();
        bgDirty = true;
    }

    function retuneOrb(o) {
        o.freq = midiToFreq(midiForRow(o.row));
        o.tx = colX(o.col);
        o.ty = rowY(o.row);
        o.r = radiusForRow(o.row);
    }

    function retuneAll() {
        for (let i = 0; i < orbs.length; i++) retuneOrb(orbs[i]);
        linksDirty = true;
    }

    // ---------------------------------------------------------------------
    // Áudio
    // ---------------------------------------------------------------------

    const AudioEngine = (function () {
        let actx = null;
        let master = null;
        let wet = null;
        let delay = null;
        let muted = false;
        let unsupported = false;
        let everRan = false;
        let drone = null;
        const voices = [];
        let onState = function () {};

        function impulse(seconds, decay) {
            const rate = actx.sampleRate;
            const len = Math.max(1, (rate * seconds) | 0);
            const buf = actx.createBuffer(2, len, rate);
            for (let ch = 0; ch < 2; ch++) {
                const data = buf.getChannelData(ch);
                for (let i = 0; i < len; i++) {
                    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
                }
            }
            return buf;
        }

        function ensure() {
            if (actx || unsupported) return actx;
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) { unsupported = true; onState(); return null; }
            try {
                actx = new AC({ latencyHint: 'interactive' });
            } catch (err) {
                try { actx = new AC(); } catch (err2) { unsupported = true; onState(); return null; }
            }
            try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (err) { /* opcional */ }
            master = actx.createGain();
            master.gain.value = muted ? 0 : state.volume;
            const dry = actx.createGain();
            dry.gain.value = 1;
            wet = actx.createGain();
            wet.gain.value = getPreset().reverbMix;
            const conv = actx.createConvolver();
            try { conv.buffer = impulse(1.7, 2.6); } catch (err) { /* sem reverb */ }
            const comp = actx.createDynamicsCompressor();
            comp.threshold.value = -18;
            comp.knee.value = 10;
            comp.ratio.value = 5;
            comp.attack.value = 0.004;
            comp.release.value = 0.16;
            // Teto final: impede clipping quando muitos ecos coincidem.
            const limiter = actx.createDynamicsCompressor();
            limiter.threshold.value = -2;
            limiter.knee.value = 0;
            limiter.ratio.value = 20;
            limiter.attack.value = 0.001;
            limiter.release.value = 0.08;
            master.connect(dry);
            dry.connect(comp);
            master.connect(wet);
            wet.connect(conv);
            conv.connect(comp);
            // Repetição em colcheia pontuada, presa ao andamento.
            delay = actx.createDelay(1.5);
            delay.delayTime.value = beatDuration() * 0.75;
            const tone = actx.createBiquadFilter();
            tone.type = 'lowpass';
            tone.frequency.value = 2400;
            const feedback = actx.createGain();
            feedback.gain.value = 0.3;
            const delayMix = actx.createGain();
            delayMix.gain.value = 0.2;
            master.connect(delay);
            delay.connect(tone);
            tone.connect(feedback);
            feedback.connect(delay);
            tone.connect(delayMix);
            delayMix.connect(comp);
            comp.connect(limiter);
            limiter.connect(actx.destination);
            actx.onstatechange = function () {
                if (actx.state === 'running') everRan = true;
                onState();
            };
            return actx;
        }

        function resume() {
            if (!ensure()) return Promise.resolve();
            if (actx.state !== 'running') {
                try {
                    const s = actx.createBufferSource();
                    s.buffer = actx.createBuffer(1, 1, actx.sampleRate);
                    s.connect(actx.destination);
                    s.start(0);
                } catch (err) { /* noop */ }
                const p = actx.resume();
                if (p && p.then) return p.then(onState, onState);
            }
            return Promise.resolve();
        }

        function running() { return !!actx && actx.state === 'running'; }
        function time() { return actx ? actx.currentTime : 0; }

        function status() {
            if (unsupported) return 'unsupported';
            if (!actx) return 'idle';
            if (actx.state === 'running') return 'running';
            return everRan ? 'paused' : 'idle';
        }

        function setMute(m) {
            muted = m;
            if (master && actx) master.gain.setTargetAtTime(m ? 0 : state.volume, actx.currentTime, 0.05);
        }

        function setReverb(v) {
            if (wet && actx) wet.gain.setTargetAtTime(v, actx.currentTime, 0.12);
        }

        function syncDelay() {
            if (delay && actx) delay.delayTime.setTargetAtTime(beatDuration() * 0.75, actx.currentTime, 0.08);
        }

        // Polifonia: acima do teto, respostas do dueto são descartadas e, para notas
        // principais, a voz mais antiga é roubada com fade de 15 ms.
        function playNote(freq, opts) {
            opts = opts || {};
            if (!running()) return;
            const t0 = Math.max(actx.currentTime, opts.when || 0);
            for (let i = voices.length - 1; i >= 0; i--) if (voices[i].end <= actx.currentTime) voices.splice(i, 1);
            if (voices.length >= MAX_VOICES) {
                if (opts.answer) return;
                const old = voices.shift();
                try {
                    old.g.gain.cancelScheduledValues(t0);
                    old.g.gain.setTargetAtTime(0.0001, t0, 0.005);
                    old.o1.stop(t0 + 0.05);
                    old.o2.stop(t0 + 0.05);
                } catch (err) { /* já parou */ }
            }

            const vel = clamp(opts.velocity != null ? opts.velocity : 1, 0, 1.2);
            const waveform = opts.waveform || 'sine';
            const osc1 = actx.createOscillator();
            const osc2 = actx.createOscillator();
            const g = actx.createGain();
            const filter = actx.createBiquadFilter();
            const panner = actx.createStereoPanner ? actx.createStereoPanner() : null;

            osc1.type = waveform === 'triangle' ? 'triangle' : 'sine';
            osc2.type = waveform === 'warm' ? 'sawtooth' : 'triangle';
            osc1.frequency.value = freq;
            osc2.frequency.value = freq;
            osc1.detune.value = Math.random() * 8 - 4;
            osc2.detune.value = (waveform === 'warm' ? 7 : 5) + Math.random() * 4;

            filter.type = 'lowpass';
            filter.Q.value = waveform === 'warm' ? 1.1 : 0.55;
            const cutoff = waveform === 'warm' ? freq * 4.2 : freq * 7.5;
            filter.frequency.setValueAtTime(Math.min(16000, cutoff), t0);
            filter.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 1.35), t0 + 0.7);

            // Envelope: ataque exponencial de 12 ms (sem clique), decaimento em
            // dois estágios e cauda até -80 dB antes do stop. Graves duram mais.
            const tail = clamp(2.2 - freq / 700, 1.1, 2);
            const peak = 0.22 * vel;
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.012);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.32), t0 + 0.42);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + tail);

            const mix2 = actx.createGain();
            mix2.gain.value = waveform === 'warm' ? 0.18 : 0.28;
            osc1.connect(filter);
            osc2.connect(mix2);
            mix2.connect(filter);
            if (panner) {
                filter.connect(panner);
                panner.pan.value = clamp(opts.pan || 0, -1, 1);
                panner.connect(g);
            } else {
                filter.connect(g);
            }
            g.connect(master);

            osc1.start(t0);
            osc2.start(t0);
            osc1.stop(t0 + tail + 0.1);
            osc2.stop(t0 + tail + 0.1);
            const voice = { g: g, o1: osc1, o2: osc2, end: t0 + tail + 0.1 };
            voices.push(voice);
            osc1.onended = function () {
                const i = voices.indexOf(voice);
                if (i !== -1) voices.splice(i, 1);
                try {
                    osc1.disconnect();
                    osc2.disconnect();
                    mix2.disconnect();
                    filter.disconnect();
                    g.disconnect();
                    if (panner) panner.disconnect();
                } catch (err) { /* already gone */ }
            };
        }

        function startDrone() {
            if (!running() || drone) return;
            const t0 = actx.currentTime;
            const g = actx.createGain();
            g.gain.value = 0.0001;
            g.connect(master);
            const rootFreq = midiToFreq((NOTE_MIDI[getPreset().root] || 52) - 12);
            const oscs = [0, 7, 12].map(function (semi, i) {
                const o = actx.createOscillator();
                const og = actx.createGain();
                const f = actx.createBiquadFilter();
                o.type = 'sine';
                o.frequency.value = rootFreq * Math.pow(2, semi / 12);
                o.detune.value = Math.random() * 5 - 2.5;
                og.gain.value = i === 0 ? 0.46 : 0.24;
                f.type = 'lowpass';
                f.frequency.value = 640;
                o.connect(f);
                f.connect(og);
                og.connect(g);
                o.start(t0);
                return { o: o, f: f };
            });
            const lfo = actx.createOscillator();
            const lfoG = actx.createGain();
            lfo.frequency.value = 0.04;
            lfoG.gain.value = 220;
            lfo.connect(lfoG);
            oscs.forEach(function (n) { lfoG.connect(n.f.frequency); });
            lfo.start(t0);
            g.gain.setTargetAtTime(0.13, t0, 0.7);
            drone = { g: g, oscs: oscs, lfo: lfo };
        }

        function stopDrone() {
            if (!actx || !drone) return;
            const t0 = actx.currentTime;
            const nodes = drone;
            drone = null;
            nodes.g.gain.cancelScheduledValues(t0);
            nodes.g.gain.setTargetAtTime(0.0001, t0, 0.3);
            nodes.oscs.forEach(function (n) { try { n.o.stop(t0 + 1.6); } catch (err) { /* noop */ } });
            try { nodes.lfo.stop(t0 + 1.6); } catch (err) { /* noop */ }
        }

        function refreshDrone() {
            if (!drone || !actx) return;
            const rootFreq = midiToFreq((NOTE_MIDI[getPreset().root] || 52) - 12);
            [0, 7, 12].forEach(function (semi, i) {
                if (drone.oscs[i]) {
                    drone.oscs[i].o.frequency.setTargetAtTime(rootFreq * Math.pow(2, semi / 12), actx.currentTime, 0.35);
                }
            });
        }

        function suspend() {
            if (actx && actx.state === 'running') actx.suspend().then(onState, onState);
        }

        return {
            resume: resume,
            running: running,
            time: time,
            status: status,
            setMute: setMute,
            isMuted: function () { return muted; },
            setReverb: setReverb,
            syncDelay: syncDelay,
            playNote: playNote,
            startDrone: startDrone,
            stopDrone: stopDrone,
            refreshDrone: refreshDrone,
            suspend: suspend,
            onStateChange: function (fn) { onState = fn; }
        };
    })();

    // ---------------------------------------------------------------------
    // Relógio musical + agendador com lookahead
    // ---------------------------------------------------------------------

    const Clock = (function () {
        let source = 'perf';
        let anchorTime = 0;
        let anchorBeat = 0;
        let nextStep = 0;
        let timer = 0;

        function now() { return source === 'audio' ? AudioEngine.time() : perfNow(); }
        function timeOfStep(s) { return anchorTime + (s * STEP - anchorBeat) * beatDuration(); }
        function currentBeat() {
            return state.playing ? anchorBeat + (now() - anchorTime) / beatDuration() : pausedBeat;
        }

        // Reancora preservando a posição na volta (troca de BPM ou de
        // relógio não "pula" nem dispara rajadas atrasadas).
        function reanchor(beat = currentBeat()) {
            const wanted = AudioEngine.running() ? 'audio' : 'perf';
            const upcoming = Math.ceil(beat / STEP - 1e-6);
            if (wanted !== source) {
                // Cada relógio tem seu zero: marcas do anterior calariam os orbes.
                orbs.forEach(function (o) { o.lastScheduled = -10; });
                visuals = [];
                nextStep = upcoming;
            } else {
                // Um passo já enviado ao contexto de áudio não pode disparar duas vezes.
                nextStep = Math.max(upcoming, nextStep);
            }
            source = wanted;
            anchorTime = now();
            anchorBeat = beat;
        }

        function tick() {
            if (!state.playing || document.hidden) return;
            const wanted = AudioEngine.running() ? 'audio' : 'perf';
            if (wanted !== source) reanchor();
            const horizon = now() + LOOKAHEAD;
            let guard = 0;
            while (timeOfStep(nextStep) < horizon && guard++ < 16) {
                const at = timeOfStep(nextStep);
                const col = mod(nextStep, COLS);
                const answerCol = state.duet ? mod(nextStep - COLS / 2, COLS) : -1;
                if (col % 8 === 0) visuals.push({ kind: 'downbeat', at: at });
                for (let i = 0; i < orbs.length; i++) {
                    const o = orbs[i];
                    if (o.col === col) scheduleTrigger(o, at, false);
                    else if (o.col === answerCol) scheduleTrigger(o, at, true);
                }
                nextStep++;
            }
        }

        function start() {
            if (timer) return;
            reanchor();
            timer = setInterval(tick, SCHED_EVERY);
            tick();
        }

        function stop() {
            clearInterval(timer);
            timer = 0;
        }

        return { now: now, currentBeat: currentBeat, start: start, stop: stop, reanchor: reanchor, tick: tick };
    })();

    // answer: disparo vindo do segundo feixe (dueto).
    function scheduleTrigger(orb, at, answer) {
        if (at - orb.lastScheduled < 0.08) return;
        orb.lastScheduled = at;
        AudioEngine.playNote(answer ? orb.freq * 2 : orb.freq, {
            when: at,
            velocity: answer ? 0.5 : 1,
            pan: ((orb.col + 0.5) / COLS * 2 - 1) * 0.8,
            waveform: getPreset().waveform,
            answer: answer
        });
        visuals.push({ kind: 'trigger', id: orb.id, at: at });
    }

    // Toque direto do usuário: soa já (não espera o feixe).
    function triggerNow(orb) {
        Clock.tick();
        scheduleTrigger(orb, Clock.now() + 0.005, false);
    }

    function addRipple(orb, t, size) {
        if (ripples.length < 60) ripples.push({ x: orb.x, y: orb.y, born: t, row: orb.row, size: size });
    }

    // Dispara efeitos visuais quando o relógio (áudio) alcança o evento.
    function flushVisuals(tPerf) {
        if (!visuals.length) return;
        const clockNow = Clock.now();
        let w = 0;
        for (let i = 0; i < visuals.length; i++) {
            const v = visuals[i];
            if (v.at > clockNow) { visuals[w++] = v; continue; }
            if (v.kind === 'downbeat') {
                downbeatFlash = 1;
                continue;
            }
            const orb = orbsById.get(v.id);
            if (!orb) continue;
            orb.lastTrigger = tPerf;
            rowGlow[orb.row] = tPerf;
            addRipple(orb, tPerf, orb.r * 3.6);
        }
        visuals.length = w;
    }

    // ---------------------------------------------------------------------
    // Orbes
    // ---------------------------------------------------------------------

    function orbAt(col, row) {
        return orbs.find(function (o) { return o.col === col && o.row === row; });
    }

    function addOrb(col, row, opts) {
        opts = opts || {};
        if (orbAt(col, row)) return null;
        if (orbs.length >= MAX_ORBS) removeOrb(orbs[0]);
        const orb = {
            id: idCounter++,
            col: col,
            row: row,
            x: colX(col),
            y: rowY(row),
            tx: 0,
            ty: 0,
            r: 10,
            freq: 440,
            born: perfNow() + (opts.delay || 0),
            lastTrigger: -10,
            lastScheduled: -10
        };
        retuneOrb(orb);
        orbs.push(orb);
        orbsById.set(orb.id, orb);
        linksDirty = true;
        if (!opts.silent) triggerNow(orb);
        updateHud();
        return orb;
    }

    // A nota só muda para uma célula livre: passar por cima não engole a outra.
    function moveOrb(orb, col, row) {
        if (!orbsById.has(orb.id) || orbAt(col, row)) return;
        const retuned = orb.row !== row;
        orb.col = col;
        orb.row = row;
        retuneOrb(orb);
        linksDirty = true;
        if (retuned) triggerNow(orb);
    }

    function removeOrb(orb) {
        const idx = orbs.indexOf(orb);
        if (idx === -1) return;
        orbs.splice(idx, 1);
        orbsById.delete(orb.id);
        addRipple(orb, perfNow(), orb.r * 2);
        linksDirty = true;
        updateHud();
    }

    const history = [];
    const undo = document.getElementById('undoOrb');
    const snapshot = () => orbs.map(({ col, row }) => [col, row]);
    function remember(points) {
        if (String(points) === String(snapshot())) return;
        history.push(points);
        if (history.length > 32) history.shift();
        undo.disabled = false;
    }
    function restore(points) {
        clearOrbs();
        for (const [col, row] of points) addOrb(col, row, { silent: true, delay: col * 0.018 });
        scheduleSave();
    }
    undo.addEventListener('click', () => {
        if (!history.length || drag) return;
        restore(history.pop());
        undo.disabled = !history.length;
    });

    function clearOrbs() {
        orbs = [];
        orbsById.clear();
        visuals = [];
        ripples = [];
        linksDirty = true;
        updateHud();
    }

    // No toque, o dedo cobre mais de uma coluna no celular: a célula exata tem
    // prioridade e, se estiver vazia, vale a nota a até 16 px.
    function findOrbAt(x, y, coarse) {
        const cell = cellAt(x, y);
        const exact = orbAt(cell.col, cell.row);
        if (exact || !coarse) return exact;
        let best;
        let bestD = 16;
        for (let i = 0; i < orbs.length; i++) {
            const d = Math.hypot(orbs[i].tx - x, orbs[i].ty - y);
            if (d <= bestD) {
                best = orbs[i];
                bestD = d;
            }
        }
        return best;
    }

    // Constelação: cada nota se liga à anterior mais próxima da mesma voz.
    function computeLinks() {
        links = [];
        for (const b of orbs) {
            let best = null;
            let bestD = Infinity;
            for (const a of orbs) {
                const dc = b.col - a.col;
                const dr = Math.abs(b.row - a.row);
                if (dc < 1 || dc > LINK_COLS || dr > LINK_ROWS) continue;
                const d = dc + dr * 0.7;
                if (d < bestD) { best = a; bestD = d; }
            }
            if (best) links.push({ a: best, b: b });
        }
        linksDirty = false;
    }

    // Sorteio com forma: uma frase de 8 passos, a mesma frase com outro final
    // e um baixo nos tempos fortes.
    function composeScore() {
        const steps = [-2, -1, -1, 1, 1, 2];
        const walk = () => steps[(Math.random() * steps.length) | 0];
        const top = ROWS - 1;
        const score = [[0, 0], [8, Math.random() < 0.5 ? 1 : 3]];
        if (Math.random() < 0.6) score.push([4, 2], [12, 2]);
        let row = 5 + ((Math.random() * 3) | 0);
        for (let col = 0; col < COLS / 2; col++) {
            if (col && Math.random() > (col % 2 ? 0.4 : 0.85)) continue;
            score.push([col, row], [col + 8, clamp(row + (col > 4 ? walk() : 0), 4, top)]);
            const next = row + walk();
            row = next < 4 || next > top ? 2 * row - next : next;
        }
        return score;
    }

    // ---------------------------------------------------------------------
    // Desenho
    // ---------------------------------------------------------------------

    function initField() {
        const count = Math.min(MAX_STARS, Math.max(48, ((width * height) / 14000) | 0));
        stars = new Array(count);
        for (let i = 0; i < count; i++) {
            stars[i] = {
                x: Math.random() * width,
                y: Math.random() * height,
                r: Math.random() * 1.25 + 0.4,
                a: 0.25 + Math.random() * 0.55,
                s: 0.35 + Math.random() * 1.4,
                p: Math.random() * Math.PI * 2
            };
        }
        bgDirty = true;
    }

    // Nebulosa pré-renderizada: 3 gradientes pagos uma vez por resize/tema.
    function renderBackgroundLayer() {
        const dpr = (window.LabRuntime?.canvasRatio?.(DPR_CAP) ?? Math.min(DPR_CAP, window.devicePixelRatio || 1)) * 0.5; // nebulosa é borrada: meia resolução basta
        if (!bgLayer) bgLayer = document.createElement('canvas');
        bgLayer.width = Math.max(1, (width * dpr) | 0);
        bgLayer.height = Math.max(1, (height * dpr) | 0);
        const g = bgLayer.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const dark = isDark();
        g.clearRect(0, 0, width, height);
        const stops = THEMES[getPreset().themeKey];
        const nebula = [
            { x: width * 0.22, y: height * 0.28, r: Math.min(width, height) * 0.55 },
            { x: width * 0.78, y: height * 0.62, r: Math.min(width, height) * 0.6 },
            { x: width * 0.5, y: height * 0.42, r: Math.min(width, height) * 0.42 }
        ];
        g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
        for (let i = 0; i < nebula.length; i++) {
            const n = nebula[i];
            const col = hexToRgb(stops[i]);
            const gr = g.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
            gr.addColorStop(0, rgba(col, dark ? 0.24 : 0.14));
            gr.addColorStop(1, rgba(col, 0));
            g.fillStyle = gr;
            g.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
        }
        // Filamentos da nebulosa na mesma camada de meia resolução.
        // A semente fixa evita saltos na distribuição ao redimensionar.
        let seed = 1589;
        function random() {
            seed = Math.imul(seed, 16807) >>> 0;
            return seed / 4294967296;
        }
        const count = Math.min(2400, Math.round(width * height / 330));
        for (let i = 0; i < count; i++) {
            const t = random();
            const offset = (random() + random() + random() - 1.5);
            const x = width * t;
            const y = height * (0.14 + 0.67 * t + 0.075 * Math.sin(t * 12) + 0.16 * offset);
            const size = 1 + 2.5 * random();
            g.globalAlpha = (1 - Math.abs(offset) * 0.62) * (dark ? 0.18 : 0.095);
            g.fillStyle = stops[i % 3];
            g.fillRect(x, y, size, size);
        }
        // Feixes harmônicos. Cada modo tem uma relação de frequências
        // própria. Todo o desenho é reutilizado pela camada de fundo.
        const wave = g.createLinearGradient(0, 0, width, 0);
        stops.forEach((color, i) => wave.addColorStop(i / 2, color));
        g.strokeStyle = wave;
        const ratio = [3, 5, 2, 4][state.presetIndex];
        for (let i = 0; i < 78; i++) {
            const phase = i / 77;
            g.globalAlpha = (.01 + .05 * phase ** 3) * (dark ? 1 : .7);
            g.lineWidth = 1.2 + 0.9 * phase;
            g.beginPath();
            for (let j = 0; j <= 150; j++) {
                const u = j / 150;
                const y = .50 + .18 * Math.sin(5.5 * u + phase * 2.6)
                    + .10 * Math.cos(ratio * Math.PI * u - phase * 3.1) + .15 * (phase - .5);
                g.lineTo(u * width, y * height);
            }
            g.stroke();
        }
        g.globalAlpha = 1;
        bgDirty = false;
    }

    function drawBackground(t) {
        const dark = isDark();
        if (bgDirty) renderBackgroundLayer();
        ctx.fillStyle = dark ? '#05060d' : '#e7ebf8';
        ctx.fillRect(0, 0, width, height);

        // A nebulosa "respira" no tempo forte do compasso.
        const pulse = 0.85 + downbeatFlash * (reduceMotion ? 0.05 : 0.2);
        const wob = reduceMotion ? 0 : Math.sin(t * 0.12) * 10;
        ctx.globalAlpha = clamp(pulse, 0, 1);
        ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
        ctx.drawImage(bgLayer, wob - 12, -6, width + 24, height + 12);

        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = dark ? '#ffffff' : '#28325a';
        const k = dark ? 0.7 : 0.35;
        for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            // Valores negativos de globalAlpha são ignorados pelo Canvas.
            const tw = reduceMotion ? 0.75 : 0.56 + 0.44 * Math.sin(t * s.s + s.p);
            ctx.globalAlpha = s.a * tw * k;
            ctx.fillRect(s.x - s.r * 0.5, s.y - s.r * 0.5, s.r, s.r);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    }

    function beamX(beats, shift) {
        let s = mod(beats / STEP + 0.5 + shift, COLS);
        if (reduceMotion) s = Math.floor(s) + 0.5; // salta de coluna em coluna
        return field.x + s * field.cw;
    }

    // A grade é o próprio céu: um ponto por célula, mais forte no tempo e com
    // um risco a cada quatro colunas. O feixe acende os pontos por onde passa.
    function drawGrid(x) {
        const dot = clamp(Math.min(field.cw, field.ch) * 0.045, 1, 1.9);
        ctx.fillStyle = isDark() ? '#dfe6ff' : '#28325a';
        for (let col = 0; col < COLS; col++) {
            const cx = colX(col);
            if (col % 4 === 0) {
                ctx.globalAlpha = col % 8 ? 0.06 : 0.13;
                ctx.fillRect(cx - 0.5, field.y, 1, field.h);
            }
            const behind = mod(x - cx, field.w) / field.cw;
            const lit = state.started ? Math.exp(-behind / 1.6) : 0;
            ctx.globalAlpha = Math.min(1, (col % 2 ? 0.2 : 0.38) + lit * 0.6);
            ctx.beginPath();
            for (let row = 0; row < ROWS; row++) {
                const cy = rowY(row);
                const r = dot + lit * 0.7;
                ctx.moveTo(cx + r, cy);
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
            }
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // Nome das notas na margem esquerda, quando há margem para isso.
    function drawPitchNames(t) {
        if (field.x < 44) return;
        ctx.font = '600 12px Oxanium, system-ui';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let row = 0; row < ROWS; row++) {
            const live = clamp(1 - (t - rowGlow[row]) / 0.6, 0, 1);
            ctx.fillStyle = sprites.css[row];
            ctx.globalAlpha = 0.6 + live * 0.4;
            ctx.fillText(pitchLabel(row), field.x - 8, rowY(row));
        }
        ctx.textBaseline = 'alphabetic';
        ctx.globalAlpha = 1;
    }

    function drawBeam(x, sprite, color, strength) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(field.x, field.y, field.w, field.h);
        ctx.clip();
        if (reduceMotion) {
            ctx.fillStyle = color;
            ctx.globalAlpha = strength * 0.16;
            ctx.fillRect(x - field.cw / 2, field.y, field.cw, field.h);
        } else {
            // O rastro continua na borda direita depois da virada.
            const trail = field.cw * 3.4;
            ctx.globalAlpha = strength;
            ctx.drawImage(sprite, x - trail, field.y, trail, field.h);
            ctx.drawImage(sprite, x - trail + field.w, field.y, trail, field.h);
        }
        ctx.restore();
        ctx.fillStyle = color;
        ctx.globalAlpha = strength * 0.95;
        ctx.fillRect(x - 1, field.y, 2, field.h);
        ctx.globalAlpha = 1;
    }

    function drawLinks(t, x, answerX) {
        const dark = isDark();
        const fronts = !state.started || reduceMotion ? [] : answerX == null ? [x] : [x, answerX];
        ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
        for (let i = 0; i < links.length; i++) {
            const a = links[i].a;
            const b = links[i].b;
            const live = clamp(1 - (t - a.lastTrigger) / 0.5, 0, 1);
            ctx.strokeStyle = sprites.css[a.row];
            ctx.globalAlpha = (dark ? 0.38 : 0.45) + live * 0.5;
            ctx.lineWidth = 1.3 + live * 1.7;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            // Uma faísca corre a linha junto com o feixe e chega com a nota.
            for (const front of fronts) {
                if (front < a.x || front >= b.x) continue;
                const y = a.y + (b.y - a.y) * (front - a.x) / (b.x - a.x);
                ctx.globalAlpha = 0.95;
                ctx.drawImage(sprites.glow[a.row], front - 13, y - 13, 26, 26);
            }
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    }

    function drawRipples(t) {
        if (!ripples.length) return;
        ctx.globalCompositeOperation = isDark() ? 'lighter' : 'source-over';
        let w = 0;
        for (let i = 0; i < ripples.length; i++) {
            const rp = ripples[i];
            const age = Math.max(0, t - rp.born) / 0.75;
            if (age >= 1) continue;
            ripples[w++] = rp;
            // Movimento reduzido: anel fixo em vez da onda que se expande.
            const grow = reduceMotion ? 0.5 : 1 - Math.pow(1 - age, 3);
            ctx.strokeStyle = sprites.css[rp.row];
            ctx.globalAlpha = (1 - age) * 0.7;
            ctx.lineWidth = 2.4 - age * 1.6;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.size * grow, 0, Math.PI * 2);
            ctx.stroke();
        }
        ripples.length = w;
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    }

    function drawOrbs(t, dt) {
        const ease = reduceMotion ? 1 : 1 - Math.exp(-dt * 26);
        const held = drag && drag.moved && drag.mode === 'move' ? drag.orb : null;
        for (let i = 0; i < orbs.length; i++) {
            const o = orbs[i];
            o.x += (o.tx - o.x) * ease;
            o.y += (o.ty - o.y) * ease;
            const age = clamp((t - o.born) / 0.24, 0, 1);
            if (!age) continue;
            const pop = reduceMotion ? 1 : 1 + 2.2 * Math.pow(age - 1, 3) + 1.2 * Math.pow(age - 1, 2);
            const burst = clamp(1 - (t - o.lastTrigger) / 0.5, 0, 1);
            const r = o.r * pop * (1 + burst * (reduceMotion ? 0.12 : 0.34) + (o === held ? 0.2 : 0));
            const glowR = r * 2 + burst * o.r * 2.2;
            ctx.globalAlpha = 0.7 + burst * 0.3;
            ctx.drawImage(sprites.glow[o.row], o.x - glowR, o.y - glowR, glowR * 2, glowR * 2);
            ctx.globalAlpha = 1;
            ctx.drawImage(sprites.body[o.row], o.x - r, o.y - r, r * 2, r * 2);
        }
    }

    // Célula em foco: mostra em que passo e em que nota o gesto vai cair.
    function drawTarget() {
        const cell = drag ? (drag.mode === 'move' ? drag.orb : drag.cell) : ghost;
        if (!cell) return;
        const cx = colX(cell.col);
        const cy = rowY(cell.row);
        const taken = orbAt(cell.col, cell.row);
        ctx.fillStyle = sprites.css[cell.row];
        ctx.globalAlpha = 0.1;
        ctx.fillRect(field.x, cy - field.ch / 2, field.w, field.ch);
        ctx.fillRect(cx - field.cw / 2, field.y, field.cw, field.h);
        ctx.strokeStyle = sprites.css[cell.row];
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, radiusForRow(cell.row) + (taken ? 5 : 0), 0, Math.PI * 2);
        ctx.stroke();

        const x = clamp(cx, 70, width - 70);
        // Durante o toque, a etiqueta fica acima do dedo.
        const gap = drag && drag.touch ? 62 : 24 + field.ch * 0.4;
        const y = cy - gap > field.y - 8 ? cy - gap : cy + gap;
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#080d20ef';
        ctx.beginPath();
        ctx.roundRect(x - 62, y - 15, 124, 30, 15);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '600 13px Oxanium, system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(pitchLabel(cell.row) + '  ·  passo ' + (cell.col + 1), x, y + 4.5);
    }

    function updateHud() {
        hudMeta.textContent = getBpm() + ' BPM';
        presetNameEl.textContent = getPreset().name;
        document.getElementById('clear').disabled = !orbs.length;
    }

    function frame() {
        const t = perfNow();
        const dt = Math.min(0.1, t - lastFrame);
        lastFrame = t;
        downbeatFlash *= 0.9;
        if (linksDirty) computeLinks();
        Clock.tick();
        flushVisuals(t);
        const beats = Clock.currentBeat();
        const x = beamX(beats, 0);
        const answerX = state.duet ? beamX(beats, -COLS / 2) : null;
        drawBackground(t);
        drawGrid(x);
        drawPitchNames(t);
        if (state.started) {
            if (state.duet) drawBeam(answerX, sprites.answer, sprites.css[ROWS - 1], 0.7);
            drawBeam(x, sprites.beam, sprites.css[0], 1);
        }
        drawLinks(t, x, answerX);
        drawRipples(t);
        drawOrbs(t, dt);
        drawTarget();
    }

    // O campo ocupa o que sobra entre o HUD e a barra: nenhuma nota fica
    // embaixo de um controle. As laterais seguem o header, que já desconta
    // a área segura do aparelho.
    function layoutField() {
        const box = function (selector) { return document.querySelector(selector).getBoundingClientRect(); };
        const top = Math.max(box('.back-link').bottom, box('.hud').bottom) + 10;
        const bottom = box('.floating-toolbar').top - 12;
        const margin = width >= 900 ? 64 : 0;
        const left = Math.max(margin, box('.back-link').left);
        const right = Math.min(width - margin, box('.header-actions').right);
        const w = Math.min(1440, right - left);
        const h = Math.max(ROWS * 14, bottom - top);
        field = { x: left + (right - left - w) / 2, y: top, w: w, h: h, cw: w / COLS, ch: h / ROWS };
    }

    function resize() {
        const dpr = (window.LabRuntime?.canvasRatio?.(DPR_CAP) ?? Math.min(DPR_CAP, window.devicePixelRatio || 1));
        const cssW = window.innerWidth;
        const cssH = window.innerHeight;
        canvas.width = Math.max(1, (cssW * dpr) | 0);
        canvas.height = Math.max(1, (cssH * dpr) | 0);
        canvas.style.width = cssW + 'px';
        canvas.style.height = cssH + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        width = cssW;
        height = cssH;
        layoutField();
        retuneAll();
        for (let i = 0; i < orbs.length; i++) {
            orbs[i].x = orbs[i].tx;
            orbs[i].y = orbs[i].ty;
        }
        initField();
    }

    // ---------------------------------------------------------------------
    // Entrada
    //   vazio: toque cria · deslizar desenha uma nota por coluna
    //   nota:  toque apaga · arrastar muda de lugar
    //   botão direito: apaga por onde passa
    // ---------------------------------------------------------------------

    function getPos(e) {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    function inField(pos) {
        return pos.x >= field.x - 10 && pos.x <= field.x + field.w + 10
            && pos.y >= field.y - 10 && pos.y <= field.y + field.h + 10;
    }

    function hover(pos) {
        ghost = inField(pos) ? cellAt(pos.x, pos.y) : null;
        canvas.style.cursor = !ghost ? 'default' : orbAt(ghost.col, ghost.row) ? 'grab' : 'crosshair';
    }

    function drawCell(cell) {
        const mine = drag.stroke.get(cell.col);
        if (mine) moveOrb(mine, cell.col, cell.row);
        else {
            const orb = addOrb(cell.col, cell.row);
            if (orb) drag.stroke.set(cell.col, orb);
        }
    }

    // Gestos rápidos pulam colunas entre dois eventos: percorre o trajeto.
    function traceTo(pos) {
        const from = drag.last;
        const steps = Math.max(1, Math.ceil(Math.hypot((pos.x - from.x) / field.cw, (pos.y - from.y) / field.ch) * 3));
        for (let i = 1; i <= steps; i++) {
            const u = i / steps;
            const cell = cellAt(from.x + (pos.x - from.x) * u, from.y + (pos.y - from.y) * u);
            if (cell.col === drag.cell.col && cell.row === drag.cell.row) continue;
            drag.cell = cell;
            if (drag.mode === 'erase') removeOrb(orbAt(cell.col, cell.row));
            else drawCell(cell);
        }
        drag.last = pos;
    }

    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    canvas.addEventListener('pointerdown', function (e) {
        if (drag || e.button === 1) return; // um gesto por vez (multitoque não duplica)
        const pos = getPos(e);
        ghost = null;
        if (!inField(pos)) return;
        AudioEngine.resume();
        const touch = e.pointerType === 'touch';
        const hit = findOrbAt(pos.x, pos.y, touch);
        drag = {
            pointerId: e.pointerId,
            previous: snapshot(),
            mode: e.button === 2 ? 'erase' : hit ? 'move' : 'draw',
            orb: hit,
            cell: cellAt(pos.x, pos.y),
            stroke: new Map(),
            start: pos,
            last: pos,
            touch: touch,
            moved: false
        };
        if (drag.mode === 'draw') drawCell(drag.cell);
        else if (drag.mode === 'erase') removeOrb(hit);
        else canvas.style.cursor = 'grabbing';
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already up */ }
        begin();
    });

    canvas.addEventListener('pointermove', function (e) {
        const pos = getPos(e);
        if (!drag) {
            if (e.pointerType !== 'touch') hover(pos);
            return;
        }
        if (e.pointerId !== drag.pointerId) return;
        const slop = drag.touch ? 10 : 5;
        if (!drag.moved && Math.hypot(pos.x - drag.start.x, pos.y - drag.start.y) <= slop) return;
        drag.moved = true;
        if (drag.mode === 'move') {
            const cell = cellAt(pos.x, pos.y);
            moveOrb(drag.orb, cell.col, cell.row);
        } else traceTo(pos);
    });

    canvas.addEventListener('pointerleave', function () {
        if (!drag) ghost = null;
    });

    function endDrag(e) {
        if (!drag || e.pointerId !== drag.pointerId) return;
        const done = drag;
        drag = null;
        if (done.mode === 'move' && !done.moved) removeOrb(done.orb);
        remember(done.previous);
        if (!done.touch) hover(getPos(e));
        scheduleSave();
    }

    canvas.addEventListener('pointerup', endDrag);
    function abortDrag(e) {
        if (!drag || (e.pointerId != null && drag.pointerId !== e.pointerId)) return;
        const previous = drag.previous;
        drag = null;
        restore(previous);
    }
    canvas.addEventListener('pointercancel', abortDrag);
    canvas.addEventListener('lostpointercapture', abortDrag);
    window.addEventListener('blur', abortDrag);
    window.addEventListener('pagehide', saveState);

    // Teclado: as setas andam pela grade e o Enter cria ou apaga.
    function moveCursor(dc, dr) {
        ghost = ghost
            ? { col: mod(ghost.col + dc, COLS), row: clamp(ghost.row + dr, 0, ROWS - 1) }
            : { col: 0, row: (ROWS / 2) | 0 };
        const taken = orbAt(ghost.col, ghost.row) ? ', com nota' : '';
        announcer.textContent = pitchLabel(ghost.row) + ', passo ' + (ghost.col + 1) + taken;
    }

    function toggleCursor() {
        const previous = snapshot();
        const orb = orbAt(ghost.col, ghost.row);
        AudioEngine.resume();
        if (orb) removeOrb(orb);
        else addOrb(ghost.col, ghost.row);
        announcer.textContent = pitchLabel(ghost.row) + (orb ? ' apagada' : ' criada') + ' no passo ' + (ghost.col + 1);
        remember(previous);
        scheduleSave();
        begin();
    }

    function scheduleSave() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveState, 500);
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                v: 4,
                presetIndex: state.presetIndex,
                bpm: state.bpm,
                duet: state.duet,
                muted: AudioEngine.isMuted(),
                volume: state.volume,
                orbs: snapshot()
            }));
        } catch (err) { /* private mode */ }
    }

    // A versão 3 guardava posições livres (0–1): encaixa na célula mais próxima.
    function readCell(o) {
        if (!o || typeof o !== 'object') return null;
        const cell = Array.isArray(o) ? o : [o.rx * COLS, (1 - o.ry) * ROWS];
        if (!Number.isFinite(cell[0]) || !Number.isFinite(cell[1])) return null;
        return [clamp(Math.floor(cell[0]), 0, COLS - 1), clamp(Math.floor(cell[1]), 0, ROWS - 1)];
    }

    function loadState() {
        try {
            const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || localStorage.getItem(OLD_STORAGE_KEY) || 'null');
            if (!data || !Array.isArray(data.orbs)) return false;
            if (typeof data.presetIndex === 'number') {
                state.presetIndex = clamp(data.presetIndex, 0, PRESETS.length - 1) | 0;
            }
            if (Number.isFinite(data.volume)) state.volume = clamp(data.volume, 0, 1);
            if (data.bpm > 0) state.bpm = clamp(Math.round(data.bpm), MIN_BPM, MAX_BPM);
            if (data.muted) setMuted(true);
            if (data.duet) setDuet(true);
            data.orbs.slice(0, MAX_ORBS).forEach(function (o) {
                const cell = readCell(o);
                if (cell) addOrb(cell[0], cell[1], { silent: true });
            });
            return true;
        } catch (err) {
            return false;
        }
    }

    function applyPreset(index) {
        AudioEngine.resume();
        const beat = Clock.currentBeat();
        taps.length = 0;
        state.bpm = 0;
        state.presetIndex = mod(index, PRESETS.length);
        applyThemeVars();
        retuneAll();
        AudioEngine.setReverb(getPreset().reverbMix);
        AudioEngine.refreshDrone();
        AudioEngine.syncDelay();
        Clock.reanchor(beat); // novo BPM continua do beat atual
        updateHud();
        scheduleSave();
    }

    function setBpm(bpm) {
        const beat = Clock.currentBeat();
        state.bpm = clamp(Math.round(bpm), MIN_BPM, MAX_BPM);
        AudioEngine.syncDelay();
        Clock.reanchor(beat);
        updateHud();
        scheduleSave();
    }

    const playBtn = document.getElementById('playPause');
    let playRequested = false;
    function setPlaying(on) {
        if (!on && state.playing) pausedBeat = Clock.currentBeat();
        playRequested = state.playing = on;
        if (on) Clock.reanchor(pausedBeat);
        paintPlayButton(on);
    }

    function paintPlayButton(on) {
        playBtn.setAttribute('aria-label', on ? 'Pausar' : 'Tocar');
        playBtn.setAttribute('title', on ? 'Pausar (Espaço)' : 'Tocar (Espaço)');
        playBtn.querySelector('.tool-label').textContent = on ? 'Pausar' : 'Tocar';
        playBtn.querySelector('.icon-pause').toggleAttribute('hidden', !on);
        playBtn.querySelector('.icon-play').toggleAttribute('hidden', on);
    }

    // Primeiro gesto: libera o áudio e só então solta o feixe, para a
    // composição começar inteira. Se o navegador demorar, começa assim mesmo.
    function begin() {
        if (state.started) return;
        state.started = true;
        startCard.hidden = true;
        playRequested = true;
        paintPlayButton(true);
        const limit = new Promise(function (resolve) { setTimeout(resolve, 400); });
        Promise.race([AudioEngine.resume(), limit]).then(function () {
            if (playRequested && !state.playing) setPlaying(true);
            renderAudioStatus();
        });
    }

    function togglePlay() {
        if (!state.started) { begin(); return; }
        AudioEngine.resume();
        setPlaying(!playRequested);
    }

    function setDrone(on) {
        state.droneOn = on;
        document.getElementById('droneToggle').setAttribute('aria-pressed', String(on));
        if (on) AudioEngine.startDrone();
        else AudioEngine.stopDrone();
    }

    function setDuet(on) {
        state.duet = on;
        document.getElementById('duetToggle').setAttribute('aria-pressed', String(on));
    }

    function setMuted(on) {
        AudioEngine.setMute(on);
        const btn = document.getElementById('muteBtn');
        if (!btn) return;
        btn.classList.toggle('muted', on);
        btn.setAttribute('aria-pressed', String(on));
        btn.setAttribute('aria-label', on ? 'Ligar som' : 'Mudo');
        const sound = btn.querySelector('.icon-sound');
        const mute = btn.querySelector('.icon-mute');
        sound?.toggleAttribute('hidden', on);
        mute?.toggleAttribute('hidden', !on);
        renderAudioStatus();
    }

    // ---------------------------------------------------------------------
    // Aviso de áudio: nunca mudo sem explicação
    // ---------------------------------------------------------------------

    const audioChip = document.getElementById('audioStatus');
    const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    document.getElementById('iosHint').hidden = !isIOS;
    let chipTimer = 0;

    function renderAudioStatus() {
        clearTimeout(chipTimer);
        const st = AudioEngine.status();
        const blocked = st === 'idle' || st === 'paused';
        let text = '';
        if (state.started) {
            if (st === 'unsupported') text = 'Este navegador não tem Web Audio. O campo toca sem som.';
            else if (blocked) text = 'Som pausado. Toque para retomar.';
            else if (AudioEngine.isMuted()) text = 'Som desligado. Toque aqui para ouvir.';
            else if (!state.volume) text = 'Volume em zero. Toque aqui para restaurar.';
        }
        audioChip.hidden = !text;
        audioChip.querySelector('.audio-status-text').textContent = text;
        // O aviso não estaciona sobre a grade: o botão de som já mostra o mudo.
        if (text && !blocked) chipTimer = setTimeout(function () { audioChip.hidden = true; }, 3200);
    }

    AudioEngine.onStateChange(function () {
        renderAudioStatus();
        if (AudioEngine.running()) {
            if (state.droneOn) AudioEngine.startDrone();
            Clock.reanchor();
        }
    });

    audioChip.addEventListener('click', function () {
        AudioEngine.resume();
        if (!state.volume) {
            state.volume = .82;
            readVolume();
        }
        setMuted(false);
        scheduleSave();
    });

    // ---------------------------------------------------------------------
    // Botões e teclado
    // ---------------------------------------------------------------------

    function tapTempo(event) {
        // A hora do evento preserva o intervalo do gesto se o quadro
        // anterior demorou e os dois toques chegaram na mesma fila.
        const t = event.timeStamp;
        if (t - taps.at(-1) > 1500) taps.length = 0;
        if (t - taps.at(-1) < 240) return;
        taps.push(t);
        if (taps.length > 6) taps.shift();
        if (taps.length === 1) {
            hudMeta.textContent = 'De novo';
            setTimeout(updateHud, 1500);
            return;
        }
        // A mediana dos intervalos evita que uma batida imprecisa arraste o pulso.
        const gaps = taps.slice(1).map((v, i) => v - taps[i]).sort((a, b) => a - b);
        const mid = Math.floor(gaps.length / 2);
        const ms = (gaps[mid] + gaps[gaps.length - 1 - mid]) / 2;
        setBpm(60000 / ms);
    }
    hudMeta.addEventListener('click', tapTempo);

    function onClick(id, fn) {
        const btn = document.getElementById(id);
        btn.addEventListener('click', fn);
        return btn;
    }

    onClick('startBtn', (e) => {
        begin();
        if (!e.detail) canvas.focus({ preventScroll: true });
    });
    onClick('bpmDown', function () { setBpm(getBpm() - 4); });
    onClick('bpmUp', function () { setBpm(getBpm() + 4); });
    onClick('cyclePreset', function () { applyPreset(state.presetIndex + 1); });
    playBtn.addEventListener('click', togglePlay);

    const duetBtn = onClick('duetToggle', function () {
        setDuet(!state.duet);
        scheduleSave();
    });
    const droneBtn = onClick('droneToggle', function () {
        AudioEngine.resume();
        setDrone(!state.droneOn);
    });
    const shuffleBtn = onClick('shuffle', function () {
        if (drag) return;
        const previous = snapshot();
        restore(composeScore());
        remember(previous);
        begin();
    });
    const clearBtn = onClick('clear', function () {
        if (drag) return;
        const previous = snapshot();
        clearOrbs();
        remember(previous);
        scheduleSave();
    });
    const muteBtn = onClick('muteBtn', function () {
        AudioEngine.resume();
        setMuted(!AudioEngine.isMuted());
        scheduleSave();
    });

    // Depois de um clique o foco volta ao campo. Sem isso, o Espaço repetiria
    // o último botão em vez de tocar e pausar. Pelo teclado, detail é 0.
    document.addEventListener('click', function (e) {
        if (e.detail) e.target.closest('button')?.blur();
    });

    const fullscreenBtn = document.getElementById('fullscreen');
    if (fullscreenBtn) {
        if (!document.fullscreenEnabled) fullscreenBtn.hidden = true;
        fullscreenBtn.addEventListener('click', function () {
            if (!document.fullscreenElement) {
                const req = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
                if (req && req.catch) req.catch(function () { /* noop */ });
            } else {
                document.exitFullscreen();
            }
        });
        document.addEventListener('fullscreenchange', function () {
            const on = !!document.fullscreenElement;
            const enter = fullscreenBtn.querySelector('.fullscreen-enter');
            const exit = fullscreenBtn.querySelector('.fullscreen-exit');
            enter?.toggleAttribute('hidden', on);
            exit?.toggleAttribute('hidden', !on);
        });
    }

    const SHORTCUTS = {
        KeyT: tapTempo,
        KeyS: () => duetBtn.click(),
        KeyD: () => droneBtn.click(),
        KeyR: () => shuffleBtn.click(),
        KeyC: () => clearBtn.click(),
        KeyM: () => muteBtn.click(),
        KeyF: () => { if (!fullscreenBtn.hidden) fullscreenBtn.click(); }
    };
    const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

    window.addEventListener('keydown', function (e) {
        if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ' && !undo.disabled) {
            e.preventDefault();
            undo.click();
            return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey || drag) return;
        const tag = (e.target && e.target.tagName) || '';
        if ((tag === 'INPUT' && e.target.type !== 'range') || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const onField = e.target === canvas || tag === 'BODY';
        if (onField && ARROWS[e.code]) {
            e.preventDefault();
            moveCursor(...ARROWS[e.code]);
            return;
        }
        if (e.repeat) return;
        if (onField && e.code === 'Enter' && ghost) {
            toggleCursor();
        } else if (e.code === 'Space') {
            if (tag === 'BUTTON') return; // o botão focado já trata o Espaço
            e.preventDefault();
            togglePlay();
        } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
            applyPreset(Number(e.key) - 1);
        } else if (e.key === '-' || e.key === '+' || e.key === '=') {
            setBpm(getBpm() + (e.key === '-' ? -4 : 4));
        } else if (SHORTCUTS[e.code]) {
            SHORTCUTS[e.code](e);
        }
    });

    if (window.LabTheme) {
        LabTheme.onChange(function () {
            applyThemeVars();
        });
    } else {
        const themeObs = new MutationObserver(function () {
            applyThemeVars();
        });
        themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    const onMotionChange = function () { reduceMotion = reduceMotionMq.matches; };
    if (reduceMotionMq.addEventListener) reduceMotionMq.addEventListener('change', onMotionChange);
    else if (reduceMotionMq.addListener) reduceMotionMq.addListener(onMotionChange);

    // Aba oculta: para o agendador, solta o drone e suspende o áudio depois
    // da cauda (economia de bateria). Na volta, reancora a grade.
    let suspendTimer = 0;
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            Clock.stop();
            visuals = [];
            suspendTimer = setTimeout(function () { if (document.hidden) AudioEngine.suspend(); }, 1800);
        } else {
            clearTimeout(suspendTimer);
            if (AudioEngine.status() === 'paused') AudioEngine.resume();
            Clock.start();
            renderAudioStatus();
        }
    });
    const wake = function () { if (AudioEngine.status() === 'paused') AudioEngine.resume(); };
    window.addEventListener('pointerdown', wake, true);
    window.addEventListener('keydown', wake, true);

    applyThemeVars();
    resize();
    if (window.LabRuntime) LabRuntime.debounceResize(resize);
    else window.addEventListener('resize', resize);

    if (!loadState()) restore(DEFAULT_SCORE);
    const volumeControl = document.getElementById('mixVolume');
    function readVolume() {
        volumeControl.value = Math.round(100 * state.volume);
        volumeControl.setAttribute('aria-valuetext', volumeControl.value + '%');
        volumeControl.title = 'Volume ' + volumeControl.value + '%';
    }
    readVolume();
    volumeControl.addEventListener('input', () => {
        state.volume = Number(volumeControl.value) / 100;
        readVolume();
        AudioEngine.resume();
        setMuted(false);
        scheduleSave();
    });
    applyThemeVars();
    retuneAll();
    updateHud();
    renderAudioStatus();
    Clock.start();
    if (window.LabRuntime) {
        LabRuntime.createLoop(frame, { maxFps: 60 }).start();
    } else {
        const fallbackLoop = () => {
            if (document.hidden) return;
            frame();
            requestAnimationFrame(fallbackLoop);
        };
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) requestAnimationFrame(fallbackLoop);
        });
        requestAnimationFrame(fallbackLoop);
    }
})();
