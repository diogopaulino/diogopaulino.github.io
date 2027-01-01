/**
 * Controles de polegar. O movimento e a câmera continuam em mira.js. Cada pedal
 * captura seu próprio dedo até soltar, inclusive durante o gesto de olhar.
 *
 * Volante: setas por padrão; o dedo pode passar de uma para a outra sem soltar. Nos ajustes há
 *   a opção de analógico.
 * Corrida: segurar corre enquanto o dedo está no botão; um toque de até 0,25 s mantém ligada.
 */
import { mask } from './icones.js';

// Máscara em vez de substituir o conteúdo do botão. A interface continua
// atualizando "Correr"/"Sprint", o taxímetro e os textos de cada missão.
function icon(button, name) {
    button.style.setProperty('--pad-icon', mask(name));
    button.classList.add('pad-icon');
}

function pedal(app, host, id, label, glyph, key) {
    const button = document.createElement('button');
    button.id = id;
    button.type = 'button';
    button.className = 'round-button pedal';
    button.textContent = label;
    button.setAttribute('aria-label', 'Segure para ' + (key === 'reversing' ? 'frear e dar ré' : 'acelerar'));
    icon(button, glyph);
    host.append(button);
    let pointer = null;
    const release = (event) => {
        if (event.pointerId !== undefined && event.pointerId !== pointer) return;
        pointer = null;
        app.input[key] = false;
        button.classList.remove('down');
    };
    button.addEventListener('pointerdown', event => {
        if (event.button !== 0 || pointer !== null || !app.player.vehicle || app.paused) return;
        pointer = event.pointerId;
        button.setPointerCapture(pointer);
        app.input[key] = true;
        button.classList.add('down');
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, release);
    for (const type of ['blur', 'soltar']) window.addEventListener(type, release);
    document.addEventListener('visibilitychange', release);
}

export class Controles {
    constructor(app) {
        if (!matchMedia('(pointer: coarse)').matches) return;
        const $ = id => document.getElementById(id);
        const host = $('touchControls').querySelector('.touch-actions');
        pedal(app, host, 'accelerateButton', 'Acelerar', 'gas', 'accelerating');
        pedal(app, host, 'reverseButton', 'Freio', 'brake', 'reversing');
        for (const [id, glyph] of Object.entries({
            runButton: 'run', skateTouchButton: 'skate', trickButton: 'trick', jumpButton: 'jump', bikeTouchButton: 'off', brakeButton: 'hand',
            taxiButton: 'taxi', hornButton: 'horn', exitCar: 'exit'
        })) icon($(id), glyph);

        $('brakeButton').setAttribute('aria-label', 'Segure para puxar o freio de mão');
        $('bikeTouchButton').setAttribute('aria-label', 'Descer da bike');
        this.steer(app, $('steerPad'), $('steerSelect'), $('steerField'));
        this.sprint(app, $('runButton'));

        const bike = $('pauseBike');
        bike.hidden = false;
        bike.addEventListener('click', () => {
            app.setPaused(false);
            if (!app.player.riding) app.toggleBike();
        });

        const action = $('actionButton');
        const label = action.querySelector('span');
        const hint = () => {
            const text = label.textContent;
            const symbol = /carro|ônibus|viatura|volante/i.test(text) ? 'enter' :
                /areia$/i.test(text) ? 'shore' : /prancha|caiaque|stand up/i.test(text) ? 'surf' : /bike/i.test(text) ? 'bike' : /sentar|levantar/i.test(text) ? 'seat' : /convers|fal|história|ouvir|pergunt/i.test(text) ? 'talk' : 'action';
            icon(action, symbol);
        };
        hint();
        new MutationObserver(hint).observe(label, { childList: true, characterData: true, subtree: true });
    }

    steer(app, pad, select, field) {
        const hud = app.ui.els.hud;
        const buttons = [...pad.children];
        const fingers = new Map();
        const apply = () => {
            const side = [...fingers.values()].at(-1) || 0;
            app.input.steering = side;
            for (const b of buttons) b.classList.toggle('down', Number(b.dataset.steer) === side);
        };
        const follow = (e) => {
            const box = pad.getBoundingClientRect();
            fingers.set(e.pointerId, e.clientX < box.left + box.width / 2 ? -1 : 1);
            apply();
        };
        pad.addEventListener('pointerdown', (e) => {
            if (app.paused) return;
            pad.setPointerCapture(e.pointerId);
            follow(e);
        });
        pad.addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) follow(e); });
        const release = (e) => {
            if (e.pointerId === undefined) fingers.clear();
            else fingers.delete(e.pointerId);
            apply();
        };
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, release);
        for (const type of ['blur', 'soltar']) window.addEventListener(type, release);

        const show = () => { hud.dataset.steer = select.value = app.settings.steer === 'analogico' ? 'analogico' : 'setas'; };
        field.hidden = false;
        show();
        select.addEventListener('change', () => {
            app.settings.steer = select.value;
            app.saveSettings();
            show();
        });
    }

    sprint(app, button) {
        let since = 0;
        button.addEventListener('pointerdown', () => {
            since = performance.now();
            app.input.sprinting = true;
        });
        for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, () => { app.input.sprinting = false; });
        // Depois de segurar, soltar só para de correr. O toque rápido segue para o alternador.
        button.addEventListener('click', (e) => { if (since && performance.now() - since > 250) e.stopImmediatePropagation(); }, true);
    }
}
