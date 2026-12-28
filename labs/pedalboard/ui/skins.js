// Desenho de cada pedal, em milímetros. A tela, os decalques e a cena do Blender
// leem daqui, então botão, rótulo e área de toque coincidem sempre.

import { PEDALS } from '../dsp/catalog.js';

// paint: tinta · ink: serigrafia · led: cor da luz · cap: tipo de botão
const LOOK = {
    afinador: { paint: '#e4e1d8', ink: '#23252a', led: '#4fe38a', cap: 'preto', font: 'Outfit' },
    portao: { paint: '#33373d', ink: '#dfe3e8', led: '#ff4b3e', cap: 'aluminio', font: 'Barlow', finish: 'martelado' },
    aperto: { paint: '#2b6cb0', ink: '#f4f1e6', led: '#ff4b3e', cap: 'preto', font: 'Titan One' },
    regua: { paint: '#b9bdc1', ink: '#1c1f24', led: '#3da9ff', cap: 'preto', font: 'Barlow', finish: 'escovado', wide: true },
    uaua: { paint: '#17181a', ink: '#e9e4d6', led: '#ff4b3e', cap: 'preto', font: 'Syne', finish: 'martelado' },
    boca: { paint: '#e5ae1f', ink: '#2a1a08', led: '#ff4b3e', cap: 'preto', font: 'Titan One' },
    porao: { paint: '#57382a', ink: '#f0d9b0', led: '#ffb02e', cap: 'creme', font: 'Fraunces' },
    salto: { paint: '#a5141b', ink: '#fff4e6', led: '#3da9ff', cap: 'aluminio', font: 'Audiowide' },
    empurrao: { paint: '#ddd5c0', ink: '#8c1d18', led: '#ff4b3e', cap: 'creme', font: 'Fraunces' },
    jade: { paint: '#23865a', ink: '#f2f3e2', led: '#ff4b3e', cap: 'preto', font: 'Outfit' },
    ouro: { paint: '#b98a35', ink: '#3b1d0c', led: '#ff4b3e', cap: 'vinho', font: 'Cinzel', finish: 'metalico' },
    tangerina: { paint: '#e4601b', ink: '#1a0e06', led: '#ff4b3e', cap: 'preto', font: 'Outfit' },
    ratazana: { paint: '#131314', ink: '#f2f0ea', led: '#ff4b3e', cap: 'preto', font: 'Syne', finish: 'fosco' },
    poeira: { paint: '#748890', ink: '#101416', led: '#ff4b3e', cap: 'preto', font: 'Titan One', finish: 'martelado' },
    muralha: { paint: '#a9adac', ink: '#b3191c', led: '#ff4b3e', cap: 'preto', font: 'Syne', finish: 'escovado' },
    serrote: { paint: '#161617', ink: '#ff7a1a', led: '#ff7a1a', cap: 'preto', font: 'Oxanium' },
    trovao: { paint: '#1d1e24', ink: '#f7d23b', led: '#f7d23b', cap: 'aluminio', font: 'Oxanium' },
    orbita: { paint: '#5b3796', ink: '#f6e8ff', led: '#c77dff', cap: 'aluminio', font: 'Audiowide' },
    mare: { paint: '#133f5e', ink: '#cdeaf2', led: '#58c7ff', cap: 'creme', font: 'Syne' },
    coral: { paint: '#e2705a', ink: '#fff3ea', led: '#58c7ff', cap: 'creme', font: 'Fraunces' },
    jato: { paint: '#7c1d4a', ink: '#ffd9ec', led: '#ff5fa8', cap: 'aluminio', font: 'Audiowide' },
    pulso: { paint: '#1c7675', ink: '#e6fbf2', led: '#7dffcf', cap: 'creme', font: 'Outfit' },
    ciranda: { paint: '#7a4a22', ink: '#ffe3b3', led: '#ffb02e', cap: 'creme', font: 'Fraunces', finish: 'madeira' },
    balde: { paint: '#c8517c', ink: '#fff0f4', led: '#ff4b3e', cap: 'preto', font: 'Titan One' },
    fita: { paint: '#46573a', ink: '#f1e8c9', led: '#7dff8a', cap: 'creme', font: 'Space Grotesk', finish: 'martelado' },
    espelho: { paint: '#d5dfe4', ink: '#16313f', led: '#3da9ff', cap: 'preto', font: 'Space Grotesk', finish: 'metalico' },
    mola: { paint: '#c4ad86', ink: '#3a2414', led: '#ff4b3e', cap: 'vinho', font: 'Fraunces' },
    catedral: { paint: '#1e2433', ink: '#e8c77b', led: '#ffd27a', cap: 'aluminio', font: 'Cinzel' },
    aurora: { paint: '#1b3557', ink: '#e4fff6', led: '#7dffcf', cap: 'aluminio', font: 'Syne', finish: 'metalico' }
};

const isKnob = p => !p.kind && (!p.steps || p.steps.length > 3);

function layout(id) {
    const { params } = PEDALS[id], look = LOOK[id];
    const treadle = params.find(p => p.kind === 'treadle'), slides = params.filter(p => p.kind === 'slide'), cells = params.filter(p => !p.kind);
    const w = look.wide ? 134 : treadle ? 88 : 72, h = treadle ? 156 : 122, controls = [];
    if (slides.length) slides.forEach((p, i) => controls.push({ id: p.id, type: 'slide', x: 15 + i * 12.6 + (i === 8 ? 3.5 : 0), y: 41, travel: 44 }));
    else {
        const rows = cells.length < 4 ? [cells] : cells.length === 4 ? [cells.slice(0, 2), cells.slice(2)] : [cells.slice(0, 3), cells.slice(3)];
        rows.forEach((row, r) => row.forEach((p, i) => controls.push({
            id: p.id, type: isKnob(p) ? 'knob' : 'switch', r: 7.4,
            x: w / 2 + (i - (row.length - 1) / 2) * (row.length > 2 ? 21.5 : treadle ? 24 : 28), y: rows.length > 1 ? 16.5 + r * 24.5 : treadle ? 15 : 25
        })));
    }
    if (treadle) {
        const low = Math.max(...controls.map(c => c.y)) + 15;
        controls.push({ id: treadle.id, type: 'treadle', x: w / 2, y: (low + h - 8) / 2, w: w - 16, h: h - 8 - low });
    }
    const foot = treadle ? null : { x: w / 2, y: h - 17, r: 6 };
    return { w, h, controls, led: treadle ? { x: w - 8, y: 7 } : look.wide ? { x: w - 22, y: h - 17 } : { x: w / 2, y: h - 34 }, foot, name: treadle ? null : { x: w / 2, y: slides.length ? 83 : 67 }, screen: id === 'afinador' ? { x: 9, y: 9, w: w - 18, h: 40 } : null };
}

export const SKINS = Object.fromEntries(Object.keys(PEDALS).map(id => {
    const place = layout(id), skin = { ...place, ...LOOK[id], lamp: place.led };
    if (skin.screen) { skin.controls[0].y = 88; skin.controls[0].x = 13; skin.name.y = 66; }
    return [id, skin];
}));
