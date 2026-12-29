/** Efeitos sonoros sintetizados. Acertos seguidos sobem uma escala pentatônica. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (step) => 523.25 * 2 ** (SCALE[Math.min(step, SCALE.length - 1)] / 12);

class AudioManager {
    constructor() {
        this.ctx = null;
        try { this.enabled = localStorage.getItem('talk-sound') !== 'off'; } catch { this.enabled = true; }
    }

    init() {
        if (this.ctx) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.out = this.ctx.createDynamicsCompressor();
            this.out.connect(this.ctx.destination);
            this.ctx.resume?.()?.catch?.(() => {});
        } catch {
            console.warn('Web Audio API not supported');
        }
    }

    toggle() {
        this.enabled = !this.enabled;
        try { localStorage.setItem('talk-sound', this.enabled ? 'on' : 'off'); } catch { /* modo privado */ }
        if (!this.enabled) speech.stop();
    }

    /** Som de fundo de uma cena: ruído filtrado que respira. [corte Hz, volume, pulsos/s] */
    ambience(name) {
        this.hush();
        const setup = { train: [210, 0.09, 1.7], station: [480, 0.03, 0.16], cafe: [820, 0.018, 0.3], street: [300, 0.04, 0.13], stage: [230, 0.022, 0.1] }[name];
        if (!this.enabled || !setup) return;
        this.init();
        if (!this.ctx) return;
        const { ctx } = this;
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = setup[0];
        const amp = ctx.createGain();
        amp.gain.setValueAtTime(0.0001, ctx.currentTime);
        amp.gain.linearRampToValueAtTime(setup[1], ctx.currentTime + 1.2);
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = setup[2];
        depth.gain.value = setup[1] * 0.4;
        lfo.connect(depth).connect(amp.gain);
        source.connect(filter).connect(amp).connect(this.out);
        source.start();
        lfo.start();
        this.room = { amp, nodes: [source, lfo] };
    }

    hush() {
        // Os tons da canção ficam agendados: sem parar, tocam depois de sair da cena.
        this.notes?.forEach((osc) => osc.stop());
        this.notes = null;
        if (!this.room) return;
        const { amp, nodes } = this.room;
        this.room = null;
        const end = this.ctx.currentTime + 0.5;
        amp.gain.cancelScheduledValues(this.ctx.currentTime);
        amp.gain.linearRampToValueAtTime(0, end);
        nodes.forEach((n) => n.stop(end));
    }

    /** A canção do caderno: 8 compassos dedilhados. Devolve a duração em ms. */
    song() {
        const melody = [0, 2, 4, 2, 5, 4, 2, 3, 4, 6, 5, 4, 3, 2, 1, 2];
        const notes = [];
        melody.forEach((s, i) => {
            notes.push(this.tone(note(s) / 2, { at: i * 0.27, dur: 0.7, gain: 0.14 }));
            if (i % 4 === 0) notes.push(this.tone(note([0, 3, 2, 0][i / 4]) / 4, { at: i * 0.27, dur: 1.3, gain: 0.12 }));
        });
        this.notes = notes.filter(Boolean);
        return melody.length * 270 + 500;
    }

    tone(freq, { at = 0, dur = 0.16, type = 'triangle', gain = 0.16, to = 0 } = {}) {
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume?.()?.catch?.(() => {});
        const start = this.ctx.currentTime + at;
        const osc = this.ctx.createOscillator();
        const amp = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        if (to) osc.frequency.exponentialRampToValueAtTime(to, start + dur);
        amp.gain.setValueAtTime(0.0001, start);
        amp.gain.linearRampToValueAtTime(gain, start + 0.008);
        amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(amp).connect(this.out);
        osc.start(start);
        osc.stop(start + dur + 0.02);
        return osc;
    }

    click() { this.tone(620, { dur: 0.05, gain: 0.07, to: 480 }); }
    step(i) { this.tone(note(i), { dur: 0.14, gain: 0.13 }); }
    pop(combo = 0) { this.tone(note(combo), { dur: 0.12, type: 'sine', gain: 0.2, to: note(combo) * 1.6 }); }
    soft() { this.tone(190, { dur: 0.14, gain: 0.1, to: 140 }); }
    travel() { this.tone(240, { dur: 0.55, type: 'sine', gain: 0.1, to: 760 }); }
    correct(combo = 1) {
        const base = Math.max(0, Math.min(combo - 1, 6));
        [0, 2, 4].forEach((s, i) => this.tone(note(base + s), { at: i * 0.075, dur: 0.22 }));
    }
    wrong() {
        this.tone(233, { dur: 0.2, gain: 0.13, to: 196 });
        this.tone(185, { at: 0.13, dur: 0.3, gain: 0.13, to: 147 });
    }
    win() {
        [0, 2, 3, 5, 7].forEach((s, i) => this.tone(note(s), { at: i * 0.1, dur: 0.32 }));
        [0, 2, 3].forEach((s) => this.tone(note(s), { at: 0.55, dur: 0.9, gain: 0.09 }));
    }
}

/**
 * Voz (Web Speech API) com plano B:
 *  - escolhe a melhor voz do idioma (local > remota; mesmo país > só idioma);
 *  - canSpeak(lang) é falso se não há síntese ou, com a lista de vozes já
 *    carregada, nenhuma voz do idioma — aí os exercícios de escuta saem;
 *  - vigia: se o áudio não começar em 2,5 s, marca falha e limpa o estado
 *    "falando" (Chrome às vezes engole a fala sem erro).
 */
class SpeechManager {
    constructor() {
        this.synth = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
        this.voices = [];
        this.voicesLoaded = false;
        this.onchange = null;
        if (this.synth) {
            const load = () => {
                try { this.voices = this.synth.getVoices() || []; } catch { this.voices = []; }
                if (this.voices.length) this.voicesLoaded = true;
            };
            load();
            try { this.synth.addEventListener('voiceschanged', () => { load(); this.voicesLoaded = true; }); } catch { /* navegador antigo */ }
            // Sem evento em alguns navegadores: depois de 2 s, a lista vale como carregada.
            setTimeout(() => { load(); this.voicesLoaded = true; }, 2000);
        }
    }

    // O iPhone só libera a voz se a primeira fala partir de um toque.
    unlock() {
        if (!this.synth) return;
        const silent = new SpeechSynthesisUtterance('');
        silent.volume = 0;
        try { this.synth.speak(silent); } catch { /* ignora */ }
    }

    voiceFor(lang) {
        const want = lang.toLowerCase();
        const base = want.slice(0, 2);
        const norm = (v) => (v.lang || '').toLowerCase().replace('_', '-');
        const same = this.voices.filter((v) => norm(v) === want);
        const near = this.voices.filter((v) => norm(v).startsWith(base));
        const pool = same.length ? same : near;
        return pool.find((v) => v.localService) || pool[0] || null;
    }

    canSpeak(lang = 'en-US') {
        if (!this.synth) return false;
        if (!this.voicesLoaded || !this.voices.length) return true; // ainda não sabemos: tenta
        return !!this.voiceFor(lang);
    }

    _setSpeaking(on) {
        document.documentElement.classList.toggle('is-speaking', on);
        this.onchange?.(on);
    }

    speak(text, lang = 'en-US', rate = 0.88, pitch = 1) {
        if (!this.synth || !text) return;

        this._token = (this._token || 0) + 1;
        const token = this._token;
        clearTimeout(this._timer);
        clearTimeout(this._watch);
        try { this.synth.cancel(); } catch { /* ignora */ }
        this._setSpeaking(false);

        // Chrome descarta speak() no mesmo turno de cancel().
        this._timer = setTimeout(() => {
            if (token !== this._token) return;
            let started = false;
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = lang;
            const voice = this.voiceFor(lang);
            if (voice) utterance.voice = voice;
            utterance.rate = rate;
            utterance.pitch = pitch;

            utterance.onstart = () => {
                started = true;
                if (token === this._token) this._setSpeaking(true);
            };
            const done = () => { if (token === this._token) this._setSpeaking(false); };
            utterance.onend = done;
            utterance.onerror = done;

            try { this.synth.speak(utterance); } catch { return; }
            // Vigia: não começou → falha; começou → limpa ao fim estimado.
            this._watch = setTimeout(() => {
                if (token !== this._token) return;
                if (!started) done();
                else setTimeout(done, Math.max(1500, text.length * 110));
            }, 2500);
        }, 60);
    }

    stop() {
        this._token = (this._token || 0) + 1;
        clearTimeout(this._timer);
        clearTimeout(this._watch);
        if (!this.synth) return;
        try { this.synth.cancel(); } catch { /* ignora */ }
        this._setSpeaking(false);
    }
}

/**
 * Reconhecimento de fala do navegador. No Chrome a transcrição usa o serviço do
 * Google; no Safari, o da Apple. O lab não grava nem guarda o áudio.
 * listen() resolve com { heard: [alternativas] } ou { error }.
 */
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export const mic = {
    supported: !!Recognition,
    current: null,
    listen(lang, onPartial) {
        this.stop();
        return new Promise((resolve) => {
            const rec = new Recognition();
            let settled = false;
            const finish = (result) => {
                if (settled) return;
                settled = true;
                clearTimeout(limit);
                if (this.current === rec) this.current = null;
                try { rec.abort(); } catch { /* já parou */ }
                resolve(result);
            };
            const limit = setTimeout(() => finish({ error: 'no-speech' }), 9000);
            rec.lang = lang;
            rec.interimResults = true;
            rec.maxAlternatives = 4;
            rec.onresult = (ev) => {
                const last = ev.results[ev.results.length - 1];
                if (last.isFinal) finish({ heard: Array.from(last, (alt) => alt.transcript) });
                else onPartial?.(last[0].transcript);
            };
            rec.onerror = (ev) => finish({ error: ev.error || 'unknown' });
            rec.onend = () => finish({ error: 'no-speech' });
            this.current = rec;
            this.cancel = () => finish({ error: 'aborted' });
            try { rec.start(); } catch { finish({ error: 'unknown' }); }
        });
    },
    stop() {
        if (this.current) this.cancel();
    }
};

export const audio = new AudioManager();
export const speech = new SpeechManager();

export function haptic(pattern) {
    try { if (audio.enabled && navigator.vibrate) navigator.vibrate(pattern); } catch { /* sem vibração */ }
}
