/**
 * Rádio do jogo: composições originais instrumentais (partituras e gravação em estudio/), tocadas
 * de arquivo em fluxo contínuo. A pé a música fica ao fundo, sob o som da praia; no carro ela vem
 * para a frente. A escolha, o silêncio e o volume ficam guardados nos ajustes.
 */
const FOOT = 0.34, CAR = 0.62;

export const TRACKS = [
    { id: 'mare', name: 'Maré Cheia no Canal 1', style: 'reggae rock' },
    { id: 'canal', name: 'Rolê da Quebra-Mar', style: 'rap rock' },
    { id: 'emissario', name: 'Drop no Emissário', style: 'skate punk' },
    { id: 'balsa', name: 'Última Balsa', style: 'violão e reggae lento' }
];

export class Radio {
    constructor(app) {
        this.app = app;
        this.at = 0;
        this.mark = document.getElementById('radioNow');
        this.list = document.getElementById('radioList');
        const { settings } = app;
        settings.radio ??= TRACKS[0].id;
        settings.music ??= 60;
        for (const t of [...TRACKS, { id: 'off', name: 'Sem música', style: '' }]) {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.id = t.id;
            b.setAttribute('role', 'radio');
            b.innerHTML = '<b></b><small></small>';
            b.firstChild.textContent = t.name;
            b.lastChild.textContent = t.style;
            b.addEventListener('click', () => this.choose(t.id));
            this.list?.append(b);
        }
        this.pause = document.getElementById('pauseRadio');
        for (const b of [this.mark, this.pause]) b?.addEventListener('click', () => this.next());
        const volume = document.getElementById('musicVolume');
        if (volume) {
            volume.value = settings.music;
            volume.addEventListener('input', () => { settings.music = +volume.value; app.saveSettings(); this.level(); });
        }
        this.sync();
    }

    get track() { return TRACKS.find((t) => t.id === this.app.settings.radio); }

    sync() {
        const { settings } = this.app;
        for (const b of this.list?.children ?? []) b.setAttribute('aria-checked', b.dataset.id === settings.radio);
        if (this.mark) {
            this.mark.dataset.off = settings.radio === 'off';
            this.mark.querySelector('b').textContent = this.track?.name ?? 'Sem música';
        }
        if (this.pause) this.pause.lastElementChild.textContent = this.track?.name ?? 'Sem música';
    }

    choose(id, quiet = false) {
        this.app.settings.radio = id;
        this.app.saveSettings();
        this.sync();
        if (!quiet && this.app.state === 'playing' && !this.app.paused) this.app.ui.toast(this.track ? '♪ ' + this.track.name : 'Música desligada', 1800);
        this.stop();
    }

    /** Próxima faixa; depois da última, silêncio. */
    next() {
        const ids = [...TRACKS.map((t) => t.id), 'off'];
        this.choose(ids[(ids.indexOf(this.app.settings.radio) + 1) % ids.length]);
    }

    toggle() {
        const { settings } = this.app;
        if (settings.radio !== 'off') { this.before = settings.radio; this.choose('off'); }
        else this.choose(this.before ?? TRACKS[0].id);
    }

    stop() {
        if (!this.playing) return;
        this.playing = null;
        this.gain.gain.setTargetAtTime(0, this.app.audio.ctx.currentTime, 0.08);
        clearTimeout(this.off);
        this.off = setTimeout(() => { if (!this.playing) this.deck.pause(); }, 400);
    }

    level() {
        if (!this.playing) return;
        const { app } = this;
        const car = !!app.player.vehicle && !app.player.vehicle.boat;
        const goal = (app.settings.music / 100) * (app.state === 'menu' ? 0.5 : car ? CAR : FOOT);
        this.gain.gain.setTargetAtTime(goal, app.audio.ctx.currentTime, 0.35);
        this.tone.frequency.setTargetAtTime(car || app.state === 'menu' ? 12000 : 7000, app.audio.ctx.currentTime, 0.35);
    }

    /** Barato: só olha o estado duas vezes por segundo. */
    update(now) {
        if (now < this.at) return;
        this.at = now + 0.5;
        const { audio, settings } = this.app;
        const { track } = this;
        if (!audio.live || !track || !settings.music) {
            this.stop();
            return;
        }
        if (this.playing === track.id) return this.level();
        const { ctx } = audio;
        if (!this.deck) {
            this.deck = new Audio();
            this.deck.loop = true;
            this.gain = ctx.createGain();
            this.gain.gain.value = 0;
            this.tone = ctx.createBiquadFilter();
            this.tone.type = 'lowpass';
            ctx.createMediaElementSource(this.deck).connect(this.tone).connect(this.gain).connect(audio.master);
        }
        clearTimeout(this.off);
        this.deck.src = new URL(`../assets/musica/${track.id}.mp3`, import.meta.url).href;
        this.playing = track.id;
        // sem rede ou sem permissão de tocar: tenta de novo em 5 s, sem travar o passeio
        this.deck.play().catch(() => {
            if (this.playing === track.id) this.playing = null;
            this.at = now + 5;
        });
        this.level();
    }
}
