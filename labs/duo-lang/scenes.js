/*
 * Cenários e elenco da história, renderizados em 3D (tools/) e montados em camadas.
 * Cada cena usa 400 × 400 e o que importa fica entre x = 45 e x = 355, porque a tela
 * corta as laterais (slice).
 *   .layer[data-depth]  camada que desliza com o ponteiro (paralaxe)
 *   .hot[data-word]     objeto tocável, ligado a uma palavra do vocabulário
 *   .who[data-who]      personagem; data-mood troca o pedaço do rosto
 */
import { PARTS } from './parts.js';

const image = (src, [x, y, w, h], cls = '') => `<image href="assets/${src}.webp" x="${x}" y="${y}" width="${w}" height="${h}" ${cls && `class="${cls}"`} preserveAspectRatio="none"/>`;
const part = (name) => image(name, PARTS[name]);
const box = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const layer = (depth, html) => `<g class="layer" data-depth="${depth}">${html}</g>`;
const sky = (id, ...stops) => `<linearGradient id="${id}" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>${box(-60, -40, 520, 480, `url(#${id})`)}`;
const city = (code, x, y, size) => image(`city/${code}`, [x, y, size, size], 'mark');
const cloud = (x, y, size) => image('cloud', [x, y, size, size], 'cloud');
const hills = (y, cls, size = 1) => `<g class="${cls}">${[0, 1, 2].map((i) => image('passing', [i * 400 * size - 60, y, 401 * size, 210 * size])).join('')}</g>`;
const stars = (list) => list.map(([x, y]) => `<circle class="star" cx="${x}" cy="${y}" r="1.8" fill="#fff"/>`).join('');

/** Objeto tocável. A área invisível garante alvo confortável mesmo em peças finas. */
function hot(word, label, name, cls = '', html = part(name)) {
    const [x, y, w, h] = PARTS[name];
    return `<g class="hot ${cls}" data-word="${word}" data-x="${x + w / 2}" data-y="${y}" role="button" tabindex="0" aria-label="${label}">
        <rect x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="14" fill="transparent"/><g class="hot-art">${html}</g>
    </g>`;
}

/** O corpo é uma imagem só; cada expressão é um recorte do rosto sobreposto. */
const person = (id, x = 0, y = 0, width = 640) => `
    <g class="who" data-who="${id}" data-mood="idle" transform="translate(${x} ${y}) scale(${width / 640})"><g class="who-all">
        ${Object.entries(PARTS[id]).map(([mood, at]) => image(`cast/${id}${mood === 'idle' ? '' : `-${mood}`}`, at, mood === 'idle' ? '' : `face face-${mood}`)).join('')}
    </g></g>`;

const SCENES = {
    train: (code, id) => `
        ${sky(id, '#ffd9a3', '#ffb07a', '#ff8d72', '#e0708a')}
        ${layer(6, `<circle cx="292" cy="98" r="30" fill="#fff3d6"/>${cloud(66, 30, 74)}${cloud(214, 50, 54)}`)}
        ${layer(10, city(code, 84, 36, 172))}
        ${box(-60, -40, 520, 480, '#ff7a5c', 'opacity=".16"')}
        ${hills(146, 'passing slow', 0.7)}${hills(150, 'passing fast')}
        ${layer(-4, part('train'))}
        ${layer(-10, `${hot('água', 'Garrafa', 'bottle')}${hot('vermelho', 'Objeto vermelho no banco', 'notebook', 'key-item')}`)}`,

    station: (code, id) => `
        ${sky(id, '#4fb4f5', '#a8e0ff', '#e6f7ff')}
        ${layer(5, `${cloud(40, 44, 80)}${cloud(230, 30, 96)}`)}
        ${layer(8, city(code, 66, 54, 236))}
        ${hills(226, '', 0.8)}
        ${layer(-2, part('station'))}
        ${layer(-6, hot('trem', 'Trem parado na plataforma', 'rail'))}
        ${layer(-12, person('nina', 134, 122, 272))}`,

    cafe: (code, id) => `
        ${sky(id, '#5cbcf7', '#c6ecff')}
        ${layer(6, `${cloud(44, 60, 60)}${city(code, 46, 40, 142)}`)}
        ${layer(-2, part('cafe'))}
        ${layer(-8, person('theo', 82, 46, 250))}
        ${layer(-12, `${part('counter')}${hot('pão', 'Cesta de pão', 'bread')}${hot('leite', 'Garrafa de leite', 'milk')}${hot('água', 'Copo de água', 'water')}${hot('conta', 'Papel dobrado no balcão', 'bill', 'later')}`)}`,

    street: (code, id) => `
        ${sky(id, '#141f5c', '#33459c', '#8a6fc4', '#e59aa8')}
        ${layer(3, `${stars([[150, 20], [190, 60], [236, 24], [280, 74], [170, 100]])}${image('words/moon', [214, 20, 52, 52])}`)}
        ${layer(6, city(code, 104, 76, 206))}
        ${box(-60, -40, 520, 480, '#2b2f86', 'opacity=".42"')}
        ${layer(-2, part('street'))}
        ${layer(-6, hot('música', 'Janela acesa com música', 'window', 'song', `${part('window')}<g class="notes">${image('words/notes', [70, 12, 44, 44])}</g>`))}
        ${layer(-10, person('iris', 140, 110, 280))}
        ${layer(-14, hot('cachorro', 'Cachorro', 'dog'))}`,

    stage: (code, id) => `
        ${sky(id, '#120d42', '#35248c', '#8a4fc0', '#ff9a8a')}
        ${layer(3, `${stars([[60, 30], [130, 14], [190, 40], [262, 20], [340, 36], [366, 96], [36, 110], [300, 84]])}`)}
        ${layer(6, city(code, 60, 22, 292))}
        ${box(-60, -40, 520, 480, '#2a1a7a', 'opacity=".5"')}
        ${layer(-2, part('stage'))}
        ${layer(-6, '<path fill="none" stroke="#fff1d0" stroke-width="2.4" d="M-40 60Q80 112 200 98T440 60"/><g class="lanterns"></g>')}
        ${layer(-10, person('leo', 88, 140, 240))}
        ${layer(-20, part('crowd'))}`
};

let made = 0;
export function scene(name, code, still = false) {
    const art = SCENES[name](code, `ceu-${++made}`);
    return `<svg class="scene-art" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" ${still ? 'aria-hidden="true"' : 'role="group" aria-label="Cena"'} focusable="false"><g class="world">${still ? art.replaceAll('role="button" tabindex="0"', '') : art}</g></svg>`;
}

/** Lanterna com palavra, usada no enigma da canção. */
export const lantern = (i, word, roman, lang) => `
    <g class="lantern" data-i="${i}" role="button" tabindex="0" aria-label="${word}" transform="translate(${[70, 158, 246, 330][i]} ${[88, 97, 96, 86][i]})">
        <rect x="-44" y="-26" width="88" height="84" rx="16" fill="transparent"/>
        ${image('lantern-off', [-50, -36, 100, 100])}${image('lantern-on', [-50, -36, 100, 100], 'glow')}
        <text y="${roman ? 13 : 19}" lang="${lang}">${word}</text>${roman ? `<text class="small" y="28">${roman}</text>` : ''}
    </g>`;

export const portrait = (id) => `<svg class="portrait" viewBox="126 14 388 388" aria-hidden="true" focusable="false">${person(id)}</svg>`;
