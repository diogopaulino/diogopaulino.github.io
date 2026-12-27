/**
 * Olhar e andar com o mouse ou com os dedos.
 *
 * Mouse: clicar na cena prende o cursor (Pointer Lock) e mover o mouse vira a vista, como em
 *   jogo de tiro: Δângulo = 0,0022 rad/px × sensibilidade. O primeiro Esc é do navegador e só
 *   solta o cursor; outro clique prende de novo. Sem Pointer Lock (iframe, navegador antigo) o
 *   arrasto faz o mesmo papel. Com o cursor preso, clicar abre a história do que está no centro.
 * Toque: a metade esquerda anda e o resto da tela olha, ao mesmo tempo.
 *   Stick: nasce onde o polegar encosta e tem raio R = 52 px; a força é a distância / R. Para
 *   cima além de 1,35 R dispara; passou de 1,6 R, a base vem atrás do dedo.
 *   Olhar: 0,0062 rad/px × sensibilidade × ganho; o ganho vai de 1 a 1,9 com a rapidez do
 *   gesto, para dar meia-volta num deslize só e ainda mirar fino devagar.
 *   Encostar sem arrastar é clique na cena.
 */
import { clamp } from '../../shared/gfx/core.js';

const MOUSE = 0.0022;
const DRAG = 0.0045;
const TOUCH = 0.0062;
const R = 52;
const SLOP = 12;

const finePointer = () => matchMedia('(pointer: fine)').matches;

export class Aim {
    constructor(app) {
        this.app = app;
        this.canvas = app.canvas;
        this.stick = document.getElementById('moveStick');
        this.knob = document.getElementById('moveKnob');
        this.hands = new Map(); // pointerId → { kind, x, y, ox, oy, moved, t }
        this.wanted = false;
        const c = this.canvas;
        c.addEventListener('pointerdown', this.down);
        c.addEventListener('pointermove', this.move);
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(type, this.up);
        // o clique que o navegador manda depois do toque cairia na ficha recém-aberta e a fecharia
        c.addEventListener('touchend', (event) => { if (event.cancelable) event.preventDefault(); }, { passive: false });
        document.addEventListener('mousemove', this.mouse);
        document.addEventListener('pointerlockchange', this.change);
        document.addEventListener('pointerlockerror', () => { this.wanted = false; });
    }

    get locked() {
        return document.pointerLockElement === this.canvas;
    }

    get walking() {
        const { app } = this;
        return app.state === 'playing' && !app.paused && app.rig.phase === 'walk';
    }

    /** Prende o cursor. Precisa vir de um gesto; o navegador recusa logo depois de um Esc. */
    lock() {
        if (this.locked || !finePointer() || !this.canvas.requestPointerLock) return;
        this.wanted = true;
        const asked = this.canvas.requestPointerLock();
        asked?.catch?.(() => { this.wanted = false; });
    }

    release() {
        this.wanted = false;
        if (this.locked) document.exitPointerLock();
    }

    change = () => {
        document.documentElement.classList.toggle('is-aiming', this.locked);
        if (this.locked) return;
        if (this.wanted && this.walking) this.app.ui.setHint('Clique na cena para voltar a olhar com o mouse · Esc pausa', 6000);
        this.wanted = false;
    };

    turn(dx, dy, gain) {
        const { player, rig, settings } = this.app;
        const k = gain * settings.sens;
        player.turnLook(-dx * k);
        rig.tilt(dy * k);
    }

    mouse = (event) => {
        if (!this.locked || !this.walking) return;
        // alguns navegadores soltam um salto de centenas de px ao prender o cursor
        this.turn(clamp(event.movementX, -160, 160), clamp(event.movementY, -160, 160), MOUSE);
    };

    down = (event) => {
        const { app } = this;
        if (app.rig?.phase === 'intro') {
            app.rig.skipIntro();
            return;
        }
        if (this.locked) {
            if (event.button === 0 && this.walking) app.clickCentre();
            return;
        }
        const mouse = event.pointerType === 'mouse';
        if (mouse && event.button !== 0) return;
        const kinds = [...this.hands.values()].map((h) => h.kind);
        const thumb = !mouse && this.walking && !kinds.includes('move')
            && event.clientX < window.innerWidth * 0.45 && event.clientY > window.innerHeight * 0.3;
        if (!thumb && kinds.includes('look')) return;
        const x = event.clientX;
        const y = event.clientY;
        this.hands.set(event.pointerId, { kind: thumb ? 'move' : 'look', x, y, ox: x, oy: y, moved: 0, t: event.timeStamp });
        this.canvas.setPointerCapture?.(event.pointerId);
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
        if (h.kind === 'move') this.rest();
        if (event.type !== 'pointerup' || h.moved > SLOP) return;
        if (event.pointerType === 'mouse' && this.walking && this.canvas.requestPointerLock) this.lock();
        else this.app.tapScene(event.clientX, event.clientY);
    };

    /** Solta os dedos (pausa, troca de modo). */
    clear() {
        this.hands.clear();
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
