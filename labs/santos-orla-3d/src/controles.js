/**
 * Controles de polegar. O movimento e a câmera continuam em mira.js. Cada pedal
 * captura seu próprio dedo até soltar, inclusive durante o gesto de olhar.
 *
 * Volante: setas por padrão; o dedo pode passar de uma para a outra sem soltar. Nos ajustes há
 *   a opção de analógico.
 * Corrida: segurar corre enquanto o dedo está no botão; um toque de até 0,25 s mantém ligada.
 */
const GLYPHS = {
    run: 'M21 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM5 13l6-4 7 1 3.5 6H28M17 11l-5 8 7 3 2 7M12 19l-3 6-7 1M4 18h3',
    jump: 'M18 6a2.6 2.6 0 1 1-5.2 0A2.6 2.6 0 1 1 18 6ZM4 7l5 6 7-2 6-3 4-6M16 11l2 8-8 3 1 6M18 19l6 2 3 5M3 29h4M20 29h8',
    bike: 'M11 21a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM31 21a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM6 21l6-10h9l-6 10H6ZM9 7l6 14M6 7h6M18 5h4l4 16',
    skate: 'M3 12c3 0 3 4 6 4h14c3 0 3-4 6-4M13 21a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM24 21a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
    trick: 'M5 22L25 8M9 25l-3-6M27 11l-3-6M8 9a9 9 0 0 1 8-5M16 4l-3-2M16 4l-3 3M25 22a9 9 0 0 1-8 6M17 28l3 2M17 28l3-3',
    gas: 'M10 4h12l2 3v18l-2 3H10l-2-3V7ZM12 9h8M12 14h8M12 19h8M12 24h8',
    brake: 'M5 10l2-2h18l2 2v12l-2 2H7l-2-2ZM10 12v8M16 12v8M22 12v8',
    reverse: 'M5 11h15a8 8 0 0 1 0 16h-3M12 4l-7 7 7 7',
    taxi: 'M3 23v-7l4-7h18l4 7v7H3ZM3 16h26M6 24v3M26 24v3M7 20h3M22 20h3M11 8l1-4h8l1 4M13 20h6',
    horn: 'M5 14h6l11-7v18l-11-7H5ZM11 14v4M26 12l3-3M26 20l3 3M27 16h4M5 12v8',
    hand: 'M16 5a11 11 0 1 0 .01 0ZM16 10v7M16 21v.6M4 8a15 15 0 0 0 0 16M28 8a15 15 0 0 1 0 16',
    exit: 'M16 28H5V5h11v5M12 17h17M23 11l6 6-6 6M16 23v5',
    enter: 'M17 28h10V5H17v5M3 17h17M14 11l6 6-6 6M17 23v5',
    seat: 'M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM9 12l3 6h10l4 9M4 13l5 10h11M11 23v5',
    action: 'M11 8h10l6 8-6 8H11l-6-8ZM13 16h6M16 13v6'
};

// Máscara em vez de substituir o conteúdo do botão. A interface continua
// atualizando "Correr"/"Sprint", o taxímetro e os textos de cada missão.
function icon(button, name) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="' + GLYPHS[name] + '"/></svg>';
    button.style.setProperty('--pad-icon', 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")');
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
            runButton: 'run', skateTouchButton: 'skate', trickButton: 'trick', jumpButton: 'jump', bikeTouchButton: 'exit', brakeButton: 'hand',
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
                /bike/i.test(text) ? 'bike' : /sentar|levantar/i.test(text) ? 'seat' : 'action';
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
