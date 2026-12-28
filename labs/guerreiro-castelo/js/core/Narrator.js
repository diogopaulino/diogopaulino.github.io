/**
 * Voz que lê as falas e os objetivos (Web Speech API), para quem ainda não sabe ler.
 * Só liga se o aparelho tiver voz em português; sem ela o jogo segue com texto e sons.
 * Cada personagem tem um tom próprio. Teco e o tigre não falam: têm os sons deles.
 */
const VOICES = {
    DICO: { pitch: 0.85, rate: 1 },
    RAVI: { pitch: 1.6, rate: 1.05 },
    CAMILA: { pitch: 1.3, rate: 1 },
    AMIGO: { pitch: 0.95, rate: 1.05 },
    GUARDA: { pitch: 0.6, rate: 0.95 },
    ARQUEIRO: { pitch: 0.7, rate: 1.05 }
};
const GUIDE = { pitch: 1.1, rate: 1 };
const SILENT = new Set(['TECO', 'TIGRE']);

export class Narrator {
    constructor() {
        this.synth = window.speechSynthesis || null;
        this.enabled = true;
        this.volume = 0.75;
        this.voice = null;
        this.onVoices = null;
        /* prazo da fala atual: se o navegador não avisar o fim, a história não trava */
        this._limit = 0;
        this._line = null;
        const pick = () => {
            const all = this.synth?.getVoices?.() || [];
            this.voice = all.find((v) => /^pt[-_]br/i.test(v.lang)) || all.find((v) => /^pt/i.test(v.lang)) || null;
            this.onVoices?.();
        };
        pick();
        this.synth?.addEventListener?.('voiceschanged', pick);
    }

    get available() {
        return Boolean(this.synth && this.voice);
    }

    get busy() {
        return Boolean(this._line) && performance.now() < this._limit;
    }

    setEnabled(on) {
        this.enabled = on;
        if (!on) this.stop();
    }

    /** `who` = personagem; sem ele, é o narrador lendo o objetivo (e espera a fala atual). */
    say(who, text) {
        if (!this.enabled || !this.available || !this.volume || SILENT.has(who)) return;
        const clean = text.replace(/[*…]/g, ' ').trim();
        if (!clean) return;
        if (who) this.stop();
        const tone = VOICES[who] || GUIDE;
        const line = new SpeechSynthesisUtterance(clean);
        line.voice = this.voice;
        line.lang = this.voice.lang;
        line.pitch = tone.pitch;
        line.rate = tone.rate;
        line.volume = this.volume;
        line.onend = line.onerror = () => {
            if (this._line === line) this._line = null;
        };
        this._line = line;
        this._limit = performance.now() + 2500 + clean.length * 95;
        this.synth.speak(line);
    }

    stop() {
        if (!this._line) return;
        this._line = null;
        this.synth.cancel();
    }
}
