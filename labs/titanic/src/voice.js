/**
 * Narração em português do Brasil.
 *
 * Cada frase falada tem uma gravação em assets/voice/<id>.mp3, feita por tools/voice.py. O id sai do próprio texto:
 * se o texto mudar e a gravação não, a frase cai na voz do aparelho, e só se ela for brasileira. Nunca em outra língua
 * nem em português de Portugal.
 */
const BASE = new URL('../assets/voice/', import.meta.url).href;
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=';
/** Ritmo da fala em cada velocidade da história. */
const RATE = { 1: 1, real: 1, 2: 1.2, 3: 1.4, 5: 1.6 };

/** FNV-1a de 32 bits sobre o texto em UTF-16. */
export function voiceId(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    return (h >>> 0).toString(16).padStart(8, '0');
}
export const spoken = (title, text) => `${title.replace(/"/g, '')}${/[!?.]"?$/.test(title) ? '' : '.'} ${text}`;

export function createVoice({ volume, muted, speed, onReady = () => {} }) {
    const synth = globalThis.speechSynthesis;
    const player = new Audio();
    player.preload = 'auto';
    let have = new Set();
    let native = null;
    let turn = 0;
    let held = false;
    let away = false;
    const v = { on: true, talking: false, get ready() { return have.size > 0 || !!native; } };
    const listed = fetch(`${BASE}index.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => { have = new Set(l); onReady(); });
    function pick() {
        const br = (synth?.getVoices?.() ?? []).filter((x) => /^pt[-_]br/i.test(x.lang));
        native = br.find((x) => /natural|neural|google|luciana|francisca|premium|enhanced/i.test(x.name)) ?? br[0] ?? null;
    }
    synth?.addEventListener?.('voiceschanged', () => { pick(); onReady(); });
    pick();
    v.hush = () => { turn++; held = away = false; v.talking = false; player.pause(); synth?.cancel?.(); };
    /** Pausa e retoma a frase em curso junto com a história. */
    v.hold = (on) => {
        if (!v.talking || held === on) return;
        held = on;
        if (on) { player.pause(); synth?.pause?.(); } else { if (player.src && !player.ended) player.play().catch(() => {}); synth?.resume?.(); }
    };
    /** Aba oculta: cala a frase em curso. Na volta, só retoma a que não estava em pausa. */
    v.away = (on) => { if (on ? held || !v.talking : !away) return; v.hold(on); away = on; };
    /** O Safari só libera áudio tocado dentro de um toque: o primeiro é mudo. */
    v.prime = () => { if (!v.talking) { player.src = SILENCE; player.play().catch(() => {}); } };
    function speakNative(text, mine) {
        return new Promise((done) => {
            if (!native) { done(); return; }
            const u = new SpeechSynthesisUtterance(text);
            Object.assign(u, { voice: native, lang: native.lang, volume: volume(), rate: RATE[speed()] * .96, pitch: .92 });
            u.onend = u.onerror = done;
            if (mine === turn) synth.speak(u); else done();
        });
    }
    function playFile(id) {
        return new Promise((done, fail) => {
            player.onended = () => done();
            player.onerror = fail;
            player.onpause = () => { if (!player.ended && !held) done(); };
            player.src = `${BASE}${id}.mp3`;
            player.volume = volume();
            player.preservesPitch = true;
            player.defaultPlaybackRate = player.playbackRate = RATE[speed()];
            if (!held) player.play().catch((e) => { if (!held) fail(e); });
        });
    }
    /** Fala uma ou mais frases em sequência. Uma chamada nova interrompe a anterior. */
    v.say = async (...parts) => {
        v.hush();
        if (!v.on || muted()) return;
        const mine = turn;
        v.talking = true;
        await listed;
        for (const text of parts.filter(Boolean)) {
            if (mine !== turn) return;
            const id = voiceId(text);
            try { if (have.has(id)) await playFile(id); else await speakNative(text, mine); } catch { if (mine === turn) await speakNative(text, mine); }
        }
        if (mine === turn) v.talking = false;
    };
    /** Volume e velocidade valem também para a frase em curso. */
    v.tune = () => { player.volume = volume(); player.playbackRate = RATE[speed()]; };
    return v;
}
