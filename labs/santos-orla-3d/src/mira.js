/**
 * Olhar e andar com o mouse ou com os dedos.
 *
 * Mouse: o cursor fica livre e a câmera só vira enquanto se arrasta a cena,
 *   Δângulo = 0,0045 rad/px × sensibilidade. Clicar sem arrastar abre a história do lugar.
 * Toque: a metade esquerda anda e o resto da tela olha, ao mesmo tempo.
 *   Stick: nasce onde o polegar encosta e tem raio R = 52 px; a força é a distância / R. Para
 *   cima além de 1,35 R dispara; passou de 1,6 R, a base vem atrás do dedo.
 *   No carro valem as setas (controles.js); com o analógico ligado, só o eixo horizontal esterça. Os pedais usam os outros dedos.
 *   Olhar: 0,0062 rad/px × sensibilidade × ganho; o ganho vai de 1 a 1,9 com a rapidez do
 *   gesto, para dar meia-volta num deslize só e ainda mirar fino devagar.
 *   Encostar sem arrastar é clique na cena.
 * Nunca preso: o navegador pode engolir o fim de um toque (gesto do sistema, janela que abre, tela
 *   que gira). Por isso todo touchstart, touchend e touchcancel confere os dedos que estão na tela e
 *   solta os que sumiram; um dedo novo na área do direcional sempre assume o comando.
 * Vertical: vale 0,4 da horizontal e desconta metade dela, |dy| − 0,5·|dx|, para um arrasto de
 *   lado não subir nem descer a vista.
 * Suavização: o giro pedido é entregue aos poucos, 1 − e^(−16·dt) do que falta por quadro.
 */
import { clamp } from '../../shared/gfx/core.js';

const DRAG = 0.0045;
const TOUCH = 0.0062;
const VERTICAL = 0.4;
const EASE = 16;
const R = 52;
const SLOP = 12;

export class Aim {
    constructor(app) {
        this.app = app;
        this.canvas = app.canvas;
        this.stick = document.getElementById('moveStick');
        this.knob = document.getElementById('moveKnob');
        this.hands = new Map(); // pointerId → { kind, x, y, ox, oy, moved, t, touch }
        this.paused = new Map(); // dedos que estavam na tela quando o jogo soltou tudo
        this.yaw = this.pitch = 0; // giro pedido e ainda não entregue (rad)
        const c = this.canvas;
        c.addEventListener('pointerdown', this.down);
        c.addEventListener('pointermove', this.move);
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(type, this.up);
        // o clique que o navegador manda depois do toque cairia na ficha recém-aberta e a fecharia
        c.addEventListener('touchend', (event) => { if (event.cancelable) event.preventDefault(); }, { passive: false });
        for (const type of ['touchstart', 'touchend', 'touchcancel']) window.addEventListener(type, this.check, { capture: true, passive: true });
        for (const type of ['blur', 'pagehide', 'orientationchange']) window.addEventListener(type, () => this.clear());
        document.addEventListener('visibilitychange', () => this.clear());
        app.input.onClear = () => this.clear();
    }

    get walking() {
        const { app } = this;
        return app.state === 'playing' && !app.paused && app.rig.phase === 'walk';
    }

    turn(dx, dy, gain) {
        const k = gain * this.app.settings.sens;
        this.yaw -= dx * k;
        this.pitch += Math.sign(dy) * Math.max(0, Math.abs(dy) - 0.5 * Math.abs(dx)) * k * VERTICAL;
    }

    /** Entrega à câmera uma parte do giro pedido. */
    update(dt) {
        const k = 1 - Math.exp(-EASE * dt);
        const yaw = this.yaw * k;
        const pitch = this.pitch * k;
        this.yaw -= yaw;
        this.pitch -= pitch;
        this.app.player.turnLook(yaw);
        this.app.rig.tilt(pitch);
    }

    /** Mão fechada no cursor enquanto se arrasta. */
    grab() {
        this.canvas.classList.toggle('is-grabbed', [...this.hands.values()].some((h) => h.kind === 'look'));
    }

    down = (event) => {
        const { app } = this;
        if (app.rig?.phase === 'intro') {
            app.rig.skipIntro();
            return;
        }
        const mouse = event.pointerType === 'mouse';
        if (mouse && event.button !== 0) return;
        const arrows = app.player.vehicle && app.settings.steer !== 'analogico';
        const thumb = !mouse && this.walking && !arrows
            && event.clientX < window.innerWidth * 0.45 && event.clientY > window.innerHeight * 0.3;
        if (thumb) for (const [id, h] of this.hands) if (h.kind === 'move') this.hands.delete(id);
        const kinds = [...this.hands.values()].map((h) => h.kind);
        if (!thumb && kinds.includes('look')) return;
        const x = event.clientX;
        const y = event.clientY;
        this.hands.set(event.pointerId, { kind: thumb ? 'move' : 'look', x, y, ox: x, oy: y, moved: 0, t: event.timeStamp, touch: !mouse });
        // O dedo pode já ter saído quando o evento chega.
        try { this.canvas.setPointerCapture?.(event.pointerId); } catch { /* segue sem captura */ }
        this.grab();
        if (thumb) this.place(x, y);
    };

    move = (event) => {
        let h = this.hands.get(event.pointerId);
        if (!h) {
            // Dedo que continuou na tela depois de uma janela ou pausa volta a valer, mas não conta como clique.
            if (event.pointerType !== 'touch' || !this.walking) return;
            this.resume(event);
            h = this.hands.get(event.pointerId);
            if (!h) return;
            h.moved = SLOP + 1;
        }
        if (!h.touch && event.buttons === 0) return this.up(event);
        const dx = event.clientX - h.x;
        const dy = event.clientY - h.y;
        const ms = Math.max(4, event.timeStamp - h.t);
        h.x = event.clientX;
        h.y = event.clientY;
        h.t = event.timeStamp;
        h.moved += Math.hypot(dx, dy);
        if (!this.walking) return;
        if (h.kind === 'look') {
            const swipe = 1 + clamp(Math.hypot(dx, dy) / ms - 0.35, 0, 1.5) * 0.6;
            this.turn(dx, dy, event.pointerType === 'mouse' ? DRAG : TOUCH * swipe);
            return;
        }
        let sx = h.x - h.ox;
        let sy = h.y - h.oy;
        if (this.app.player.vehicle) {
            const steer = clamp(sx / 41, -1, 1);
            this.app.input.setTouchMove(steer, 0);
            this.knob.style.transform = `translateX(${steer * 32}px)`;
            return;
        }
        const d = Math.hypot(sx, sy);
        if (d > R * 1.6) {
            const pull = 1 - (R * 1.6) / d;
            h.ox += sx * pull;
            h.oy += sy * pull;
            sx = h.x - h.ox;
            sy = h.y - h.oy;
            this.place(h.ox, h.oy);
        }
        const k = 1 / Math.max(R, Math.hypot(sx, sy));
        const sprint = d > R * 1.35 && -sy > Math.abs(sx) * 1.2;
        this.app.input.setTouchMove(sx * k, sy * k, sprint);
        this.stick.classList.toggle('is-sprint', sprint);
        this.knob.style.transform = `translate(${sx * k * 34}px, ${sy * k * 34}px)`;
    };

    resume(event) {
        const old = this.paused.get(event.pointerId);
        this.paused.delete(event.pointerId);
        const arrows = this.app.player.vehicle && this.app.settings.steer !== 'analogico';
        const taken = [...this.hands.values()].some((h) => h.kind === old?.kind);
        if (!old || taken || (old.kind === 'move' && arrows)) return this.down(event);
        this.hands.set(event.pointerId, old);
        if (old.kind === 'move') this.place(old.ox, old.oy);
        this.grab();
    }

    up = (event) => {
        this.paused.delete(event.pointerId);
        const h = this.hands.get(event.pointerId);
        if (!h) return;
        this.hands.delete(event.pointerId);
        this.grab();
        if (h.kind === 'move') {
            this.rest();
            // Soltar o direcional sem arrastar não é um disparo ou ação na cena.
            if (this.app.actionKit?.armed || this.app.player.vehicle) return;
        }
        if (event.type !== 'pointerup' || h.moved > SLOP) return;
        else this.app.tapScene(event.clientX, event.clientY);
    };

    /** Compara os dedos registrados com os que estão mesmo na tela. */
    check = (event) => {
        const real = [...event.touches];
        if (!real.length) {
            this.app.input.release();
            this.paused.clear();
        }
        const mine = real.filter((t) => t.target === this.canvas);
        const held = [...this.hands].filter(([, h]) => h.touch);
        if (held.length <= mine.length) return;
        // Sobrou registro: fica com o par mais próximo de cada dedo real e solta o resto.
        for (const t of mine) {
            let best = 0;
            held.forEach(([, h], i) => {
                const b = held[best][1];
                if (Math.hypot(h.x - t.clientX, h.y - t.clientY) < Math.hypot(b.x - t.clientX, b.y - t.clientY)) best = i;
            });
            held.splice(best, 1);
        }
        for (const [id, h] of held) {
            this.hands.delete(id);
            if (h.kind === 'move') this.rest();
        }
        this.grab();
    };

    /** Solta os dedos (pausa, troca de modo). */
    clear() {
        for (const [id, h] of this.hands) if (h.touch) this.paused.set(id, h);
        this.hands.clear();
        this.yaw = this.pitch = 0;
        this.grab();
        this.rest();
    }

    place(x, y) {
        this.stick.classList.add('is-held');
        this.stick.style.left = `${x}px`;
        this.stick.style.top = `${y}px`;
    }

    rest() {
        this.app.input.setTouchMove?.(0, 0);
        this.stick.classList.remove('is-held', 'is-sprint');
        this.stick.style.left = this.stick.style.top = '';
        this.knob.style.transform = '';
    }
}
