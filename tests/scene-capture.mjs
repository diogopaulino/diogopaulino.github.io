// Perfil de teste descartável. Os fluxos abaixo usam controles públicos e alteram
// o estado local (sessão do Pomodoro, pinturas, pontuações e progresso nos jogos).
import { setTimeout as delay } from 'node:timers/promises';

const actions = {
    'castelo-estelar': '#exploreStart', 'claude-bros': '#overlayButton', 'guerreiro-castelo': '#btnNewGame',
    'kong-kong': '#playBtn #mapPlay', 'jungle-run': '#startBtn', lander: '#btnStart',
    'santos-orla-3d': '#startButton #skipIntroButton', 'space-shooter': '#startBtn',
    'rock-kombat': '#quick-fight-button #versus-start',
    'image-editor': '.sample-item', 'english-duo': '.language-card', matrix: '#bootSkip #cinema',
    orbis: '#fasterBtn', pulsar: '#cyclePreset', quimera: '', piano: '#octave-up',
    tetris: '#overlayGo', snake: '[data-action=start]', poker: '#btnStart', xadrez: '#startButton',
    winamp: '[data-cmd=play]', cyberos: '#bootSkip', pomodoro: '#btn-toggle',
    gravity: '#playPauseBtn #stepBtn', 'aurora-flow': '#meteor', 'beige-box': '#resetCamera',
    partitura: '[data-mode=scales] #btn-play-scale', grao: '.drink-btn',
    calculator: '.mode-btn[data-mode=scientific]', videogame: '#game-search',
    'ps5-controller': '', tamagotchi: '[data-btn=ENTER]', minesweeper: '#flag-toggle',
    paint: '#zoomInBtn', 'image-optimizer': '', 'ravi-123': '#btn-sound'
};
const intro = ['joao-e-o-pe-de-feijao', 'jornada-do-anel', 'menina-da-lanterna'];

async function drawSample(send, evaluate) {
    const palette = ['#103456', '#0b6b87', '#20a69c', '#f7b543', '#f55d47'];
    for (const [i, hue] of palette.entries()) {
        await evaluate(`(() => {
            const brush = document.querySelector('#brushSize'), picker = document.querySelector('#colorPicker');
            brush.value = 32;
            brush.dispatchEvent(new Event('input'));
            picker.value = '${hue}';
            picker.dispatchEvent(new Event('input'));
        })()`);
        for (let k = 0; k <= 130; k++) {
            const t = k / 130 * Math.PI * 2;
            await send('Input.dispatchMouseEvent', {
                type: k === 0 ? 'mousePressed' : k === 130 ? 'mouseReleased' : 'mouseMoved',
                x: 510 + 260 * Math.sin(t), y: 380 + 125 * Math.sin(2 * t) + i * 32,
                button: 'left', buttons: k === 130 ? 0 : 1, clickCount: 1
            });
        }
    }
}

export async function prepareScene(slug, send, evaluate) {
    const sequence = actions[slug] ?? (intro.includes(slug) ? '#startButton #skipButton' : '#startButton');
    await delay(400);
    await send('Page.bringToFront');
    for (const selector of sequence.split(' ').filter(Boolean)) {
        for (let i = 0; i < 100; i++) {
            const clicked = await evaluate(`(() => {
                const el = document.querySelector(${JSON.stringify(selector)});
                if (!el || el.disabled || !el.offsetWidth) return false;
                el.click();
                return true;
            })()`);
            if (clicked) break;
            if (i === 99) throw Error(slug + ' não abriu ' + selector);
            await delay(120);
        }
        await delay(380);
    }
    if (intro.includes(slug)) {
        const opacity = await evaluate("Number(getComputedStyle(document.querySelector('#fade')).opacity)");
        if (opacity > .01) throw Error(slug + ' manteve a cortina após pular a abertura');
    }
    if (slug === 'paint') await drawSample(send, evaluate);
    if (slug === 'santos-orla-3d') {
        await delay(1600);
        await evaluate("document.querySelector('#coachButton').click()");
    }
    if ([...intro, 'santos-1908', 'guerreiro-castelo'].includes(slug)) await delay(3900);
    if (slug === 'image-optimizer') await evaluate("document.querySelector('#tryBatch').click()");
    const ready = {
        'image-optimizer': "!document.querySelector('#downloadAllBtn').disabled",
        'ps5-controller': "!document.querySelector('.loader') && document.querySelector('.cta')?.checkVisibility({opacityProperty:true})"
    }[slug];
    if (ready) {
        for (let i = 0; i < 300; i++) {
            if (await evaluate(ready)) break;
            if (i === 299) throw Error(slug + ' ainda em carregamento');
            await delay(200);
        }
    }
    await delay(slug === 'matrix' ? 2200 : slug === 'ps5-controller' ? 8200 : 1150);
}
