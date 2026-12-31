/**
 * Olhar e andar com o mouse ou com os dedos.
 *
 * Mouse: o cursor fica livre e a câmera só vira enquanto se arrasta a cena,
 *   Δângulo = 0,0045 rad/px × sensibilidade. Clicar sem arrastar abre a história do lugar.
 *   Botão direito: mira, com o cursor preso e 0,62 da velocidade; o esquerdo atira.
 * Toque: a metade esquerda anda e o resto da tela olha, ao mesmo tempo.
 *   Stick: nasce onde o polegar encosta e tem raio R = 52 px; a força é a distância / R. Para
 *   cima além de 1,35 R dispara; passou de 1,6 R, a base vem atrás do dedo.
 *   Olhar: 0,0062 rad/px × sensibilidade × ganho; o ganho vai de 1 a 1,9 com a rapidez do
 *   gesto, para dar meia-volta num deslize só e ainda mirar fino devagar.
 *   Encostar sem arrastar é clique na cena.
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
        this.hands = new Map(); // pointerId → { kind, x, y, ox, oy, moved, t }
        this.yaw = this.pitch = 0; // giro pedido e ainda não entregue (rad)
        const c = this.canvas;
        c.addEventListener('pointerdown', this.down);
        c.addEventListener('pointermove', this.move);
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(type, this.up);
        // botão direito mira (com o cursor preso) e o esquerdo atira enquanto ele estiver apertado
        c.addEventListener('contextmenu', (event) => event.preventDefault());
        c.addEventListener('mousedown', (event) => {
            const { arms, active } = app.game || {};
            if (!arms || !active) return;
            if (event.button === 2) {
                arms.aiming = true;
                this.hands.clear();
                Promise.resolve(c.requestPointerLock?.()).catch(() => {});
            } else if (event.button === 0 && arms.aiming) arms.trigger = true;
        });
        window.addEventListener('mouseup', (event) => {
            const arms = app.game?.arms;
            if (!arms) return;
            if (event.button === 0) arms.trigger = false;
            if (event.button !== 2) return;
            arms.aiming = arms.trigger = false;
            if (document.pointerLockElement === c) document.exitPointerLock();
        });
        document.addEventListener('mousemove', (event) => {
            if (!app.game?.arms.aiming || !this.walking) return;
            const k = DRAG * 0.62 * app.settings.sens;
            this.yaw -= event.movementX * k;
            this.pitch += event.movementY * k;
        });
        // o clique que o navegador manda depois do toque cairia na ficha recém-aberta e a fecharia
        c.addEventListener('touchend', (event) => { if (event.cancelable) event.preventDefault(); }, { passive: false });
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
        if (Math.abs(yaw) > 2e-4) this.app.rig.idle = 0;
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
        if (mouse && (event.button !== 0 || app.game?.arms.aiming)) return;
        const kinds = [...this.hands.values()].map((h) => h.kind);
        const thumb = !mouse && this.walking && !kinds.includes('move')
            && event.clientX < window.innerWidth * 0.45 && event.clientY > window.innerHeight * 0.3;
        if (!thumb && kinds.includes('look')) return;
        const x = event.clientX;
        const y = event.clientY;
        this.hands.set(event.pointerId, { kind: thumb ? 'move' : 'look', x, y, ox: x, oy: y, moved: 0, t: event.timeStamp });
        this.canvas.setPointerCapture?.(event.pointerId);
        this.grab();
        if (thumb) this.place(x, y);
    };

    move = (event) => {
        const h = this.hands.get(event.pointerId);
        if (!h) return;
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

    up = (event) => {
        const h = this.hands.get(event.pointerId);
        if (!h) return;
        this.hands.delete(event.pointerId);
        this.grab();
        if (h.kind === 'move') this.rest();
        if (event.type !== 'pointerup' || h.moved > SLOP) return;
        if (this.app.coachT >= 0) this.app.dismissCoach();
        else this.app.tapScene(event.clientX, event.clientY);
    };

    /** Solta os dedos (pausa, troca de modo). */
    clear() {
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
        this.app.input.setTouchMove(0, 0);
        this.stick.classList.remove('is-held', 'is-sprint');
        this.stick.style.left = this.stick.style.top = '';
        this.knob.style.transform = '';
    }
}
