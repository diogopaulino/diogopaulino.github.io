/**
 * Controles de polegar. O movimento e a câmera continuam em mira.js. Cada pedal
 * captura seu próprio dedo até soltar, inclusive durante o gesto de olhar.
 */
const GLYPHS = {
    run: 'M21 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM5 13l6-4 7 1 3.5 6H28M17 11l-5 8 7 3 2 7M12 19l-3 6-7 1M4 18h3',
    jump: 'M18 6a2.6 2.6 0 1 1-5.2 0A2.6 2.6 0 1 1 18 6ZM4 7l5 6 7-2 6-3 4-6M16 11l2 8-8 3 1 6M18 19l6 2 3 5M3 29h4M20 29h8',
    bike: 'M11 21a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM31 21a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM6 21l6-10h9l-6 10H6ZM9 7l6 14M6 7h6M18 5h4l4 16',
    gas: 'M8 27V9l3-5h10l3 5v18l-2 2H10ZM12 14l4-4 4 4M12 19l4-4 4 4M13 24h6',
    brake: 'M5 12l3-3h16l3 3-1 10-2 2H8l-2-2ZM11 13l-1 7M16 13v7M21 13l1 7',
    reverse: 'M5 11h15a8 8 0 0 1 0 16h-3M12 4l-7 7 7 7',
    taxi: 'M3 23v-7l4-7h18l4 7v7H3ZM3 16h26M6 24v3M26 24v3M7 20h3M22 20h3M11 8l1-4h8l1 4M13 20h6',
    horn: 'M5 14h6l11-7v18l-11-7H5ZM11 14v4M26 12l3-3M26 20l3 3M27 16h4M5 12v8',
    turn: 'M23 28V13a8 8 0 1 0-16 0v9M1 16l6 7 6-7M18 28h10',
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
    button.setAttribute('aria-label', 'Segure para ' + (key === 'reversing' ? 'dar ré' : 'acelerar'));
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
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
}

export class Controles {
    constructor(app) {
        if (!matchMedia('(pointer: coarse)').matches) return;
        const $ = id => document.getElementById(id);
        const host = $('touchControls').querySelector('.touch-actions');
        pedal(app, host, 'accelerateButton', 'Acelerar', 'gas', 'accelerating');
        pedal(app, host, 'reverseButton', 'Ré', 'reverse', 'reversing');
        for (const [id, glyph] of Object.entries({
            runButton: 'run', jumpButton: 'jump', bikeTouchButton: 'bike', brakeButton: 'brake',
            taxiButton: 'taxi', hornButton: 'horn', turnCar: 'turn', exitCar: 'exit'
        })) icon($(id), glyph);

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
}
