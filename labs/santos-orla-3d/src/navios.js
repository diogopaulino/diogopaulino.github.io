/**
 * Embarcações da baía e do canal do porto, em metros reais. Proa em +Z, bombordo em +X, y = 0 na linha d'água.
 *
 * Casco: superfície única lida como um plano de balizas,
 *   meiaBoca(z, y) = B/2 · entrada(z, y) · saída(z, y) · bojo(y)
 *   entrada: 1 − (1 − a)², a = distância à roda de proa / comprimento de entrada; afina embaixo e abre no convés
 *   saída: do espelho de popa (largo acima da água) até a seção cheia; o fundo sobe para o hélice
 *   bojo: raio de encontro do costado com o fundo
 * A roda de proa é inclinada e o bulbo aparece quando o navio está em lastro.
 *
 * Desenho fino (chapas, ferrugem, calado, contêineres, janelas) vem de um atlas pintado aqui. As janelas
 * têm um segundo mapa, de luz, aceso à noite. Tudo num material só: um desenho por classe de navio.
 *
 * Medidas de referência:
 *   porta-contêineres 300 × 48 m (o porto recebe até 366 × 52 m)
 *   graneleiro Supramax 200 × 32 m, quatro guindastes e cinco porões
 *   petroleiro MR 183 × 32 m
 *   cruzeiro 294 × 32 m
 *   balsa FB-18: 48 × 15 × 2,2 m (tabela da frota, USP 2016)
 * Armadores, nomes e logotipos são inventados.
 */
import * as THREE from 'three';
import { clamp, lerp, seeded, smoothstep } from '../../shared/gfx/core.js';

const SIZE = 2048;
// regiões do atlas em px [x, y, largura, altura]
const R = {
    white: [8, 2000, 24, 24],
    box: (i) => [(i % 8) * 256, Math.floor(i / 8) * 64, 256, 64],         // 96 costados de contêiner
    end: (i) => [(i % 32) * 64, 768, 64, 64],                             // 32 portas
    roof: (i) => [(i % 8) * 256, 832, 256, 64],
    hull: { container: [0, 896, 2048, 96], bulk: [0, 992, 2048, 96], tanker: [0, 1088, 2048, 96], cruise: [0, 1184, 2048, 64], tug: [0, 1248, 1024, 48], ferry: [1024, 1248, 1024, 48] },
    cabin: [0, 1296, 768, 256],                                           // 16 × 8 janelas de camarote
    bridge: [768, 1296, 512, 48],
    louver: [768, 1344, 256, 96],
    balcony: [1280, 1296, 768, 256],                                      // 16 × 8 varandas
    deck: [768, 1440, 512, 112],
    stack: [0, 1552, 768, 192],                                           // pilha vista de longe: 6 × 6 contêineres
    lashing: [768, 1552, 256, 192],
    hatch: [1024, 1552, 512, 192],
    rail: [1536, 1552, 512, 48],
    text: (i) => [(i % 4) * 512, 1744 + Math.floor(i / 4) * 64, 512, 64],
    marks: [1536, 1600, 96, 144],
    plimsoll: [1632, 1600, 144, 144],
    ring: [1776, 1600, 144, 144]
};

const LINES = [
    ['ORLA LINE', '#16406e', '#ffffff'], ['BAHIA SUL', '#a8352a', '#ffffff'], ['ATLANTA', '#d8d6cf', '#1d3d63'], ['NORTE', '#1e6b57', '#f4efe2'],
    ['KAIDO', '#c9541f', '#ffffff'], ['HELVIA', '#3a4650', '#e6e2d8'], ['POLAR', '#e9e9e6', '#b3202a'], ['MARESUL', '#6d2430', '#f0e6d8'],
    ['', '#8c3b2b', ''], ['', '#2b5d8f', ''], ['', '#7a828a', ''], ['', '#b98a2e', '']
];

const TEXTS = ['ORLA LINE', 'ORLA SANTISTA', 'SERRA DO MAR', 'BAIA AZUL', 'BRISA DO SUL', 'MONROVIA', 'PANAMA', 'MADEIRA', 'PRATICAGEM', 'FB-18', 'SANTOS - GUARUJA', 'NO SMOKING', 'PONTA DA PRAIA', 'EMBARE', 'SAO VICENTE', ''];
const TEXT = Object.fromEntries(TEXTS.map((t, i) => [t, i]));

function paintAtlas(scale) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE * scale;
    const g = canvas.getContext('2d');
    g.scale(scale, scale);
    const glow = document.createElement('canvas');
    glow.width = glow.height = 1024;
    const l = glow.getContext('2d');
    l.scale(0.5, 0.5);
    l.fillStyle = '#000';
    l.fillRect(0, 0, SIZE, SIZE);
    const rnd = seeded(77);
    const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    fill('#ffffff', 0, 0, SIZE, SIZE);

    const rust = (x, y, w, h, n, color = '94,48,24') => {
        for (let k = 0; k < n; k++) {
            const rx = x + rnd() * w;
            const ry = y + rnd() * h * 0.7;
            const len = (0.1 + rnd() * 0.5) * h;
            const gr = g.createLinearGradient(0, ry, 0, ry + len);
            gr.addColorStop(0, `rgba(${color},${0.16 + rnd() * 0.4})`);
            gr.addColorStop(1, `rgba(${color},0)`);
            g.fillStyle = gr;
            g.fillRect(rx, ry, 1 + rnd() * 2.6, Math.min(len, y + h - ry));
        }
    };

    // costado de contêiner de 40 pés: 12,19 × 2,59 m, corrugado a cada ~28 cm
    for (let i = 0; i < 96; i++) {
        const [x, y, w, h] = R.box(i);
        const [name, paint, ink] = LINES[i % LINES.length];
        fill(paint, x, y, w, h);
        for (let k = 0; k < 44; k++) {
            const px = x + 4 + k * 5.65;
            fill('rgba(0,0,0,0.2)', px, y + 4, 1.7, h - 9);
            fill('rgba(255,255,255,0.13)', px + 2.6, y + 4, 1.3, h - 9);
        }
        fill('rgba(0,0,0,0.26)', x, y + h - 5, w, 5);
        fill('rgba(255,255,255,0.1)', x, y, w, 3);
        fill('rgba(0,0,0,0.3)', x, y, 3, h);
        fill('rgba(0,0,0,0.3)', x + w - 3, y, 3, h);
        if (name) {
            g.fillStyle = ink;
            g.textBaseline = 'middle';
            g.font = `800 ${i % 3 ? 27 : 34}px "Arial Narrow", Arial, sans-serif`;
            g.fillText(name, x + 14, y + h * 0.5, w - 90);
        }
        g.fillStyle = ink || '#f2f0ea';
        g.font = '700 8px Arial, sans-serif';
        g.textBaseline = 'top';
        g.fillText(`ORLU ${100000 + Math.floor(rnd() * 899999)} ${Math.floor(rnd() * 10)}`, x + w - 76, y + 7);
        g.fillText('45G1', x + w - 26, y + 17);
        rust(x, y, w, h, 3 + Math.floor(rnd() * 7));
        fill(`rgba(20,16,12,${rnd() * 0.14})`, x, y, w, h);
        g.fillStyle = `rgba(255,250,240,${rnd() * 0.12})`;
        g.fillRect(x, y, w, h);
    }
    for (let i = 0; i < 32; i++) {
        const [x, y, w, h] = R.end(i);
        const [name, paint, ink] = LINES[i % LINES.length];
        fill(paint, x, y, w, h);
        fill('rgba(0,0,0,0.42)', x + w / 2 - 0.7, y + 3, 1.4, h - 6);
        for (const k of [0.17, 0.35, 0.65, 0.83]) {
            fill('rgba(225,225,220,0.62)', x + w * k, y + 4, 1.6, h - 8);
            fill('rgba(0,0,0,0.4)', x + w * k + 1.6, y + 4, 1, h - 8);
            fill('rgba(225,225,220,0.7)', x + w * k - 3, y + h * 0.62, 8, 2);
        }
        g.strokeStyle = 'rgba(0,0,0,0.42)';
        g.lineWidth = 3;
        g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
        g.fillStyle = ink || '#eee';
        g.font = '700 7px Arial';
        g.textBaseline = 'top';
        g.fillText('ORLU', x + w * 0.56, y + 7);
        if (name) g.fillText(name, x + 5, y + 20, 24);
    }
    for (let i = 0; i < 8; i++) {
        const [x, y, w, h] = R.roof(i);
        fill(LINES[(i * 5) % LINES.length][1], x, y, w, h);
        for (let k = 0; k < 44; k++) fill('rgba(0,0,0,0.17)', x + 4 + k * 5.65, y + 3, 2.4, h - 6);
        fill('rgba(196,190,178,0.26)', x, y, w, h);
        rust(x, y, w, h, 6);
    }

    // casco: antincrustante, faixa d'água e costado com soldas das chapas (12 × 2,6 m) e escorridos
    const hull = ([x, y, w, h], { side, boot, water, line, wear, plate = 0.07 }) => {
        fill(side, x, y, w, h);
        const wy = y + h * (1 - water);
        fill(boot, x, wy, w, y + h - wy);
        if (line) fill(line, x, wy - 2.6, w, 2.6);
        for (let k = 0; k < 26; k++) fill(`rgba(0,0,0,${plate})`, x + (k * w) / 26, y, 1, h);
        for (let k = 1; k < 9; k++) fill(`rgba(0,0,0,${plate})`, x, y + (k * h) / 9, w, 0.8);
        for (let k = 0; k < 70; k++) fill(`rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${rnd() * 0.035})`, x + Math.floor(rnd() * 26) * (w / 26), y + Math.floor(rnd() * 9) * (h / 9), w / 26, h / 9);
        rust(x, y, w, h * (1 - water) * 1.2, wear);
        // limo e sal perto da água
        const gr = g.createLinearGradient(0, wy - 9, 0, wy + 8);
        gr.addColorStop(0, 'rgba(180,176,160,0)');
        gr.addColorStop(0.5, 'rgba(168,164,146,0.26)');
        gr.addColorStop(1, 'rgba(60,72,50,0.22)');
        g.fillStyle = gr;
        g.fillRect(x, wy - 9, w, 17);
    };
    hull(R.hull.container, { side: '#1b3a5c', boot: '#7c2a20', water: 0.49, line: '#e4e0d4', wear: 90 });
    hull(R.hull.bulk, { side: '#23262a', boot: '#8a3324', water: 0.66, line: '#cfcabb', wear: 190, plate: 0.12 });
    hull(R.hull.tanker, { side: '#7d2d22', boot: '#5b2620', water: 0.62, line: '#d8d2c2', wear: 130, plate: 0.1 });
    hull(R.hull.cruise, { side: '#f4f4f1', boot: '#1f4a74', water: 0.42, line: '#c8a24c', wear: 14, plate: 0.03 });
    {
        const [x, y, w] = R.hull.cruise;
        fill('#1f4a74', x, y + 2, w, 2.4);
        fill('#c8a24c', x, y + 5.4, w, 1);
        for (const [k, a, b] of [[11, 0.24, 0.8], [17.5, 0.24, 0.79], [24, 0.25, 0.77]]) for (let i = 0; i < 118; i++) {
            const px = x + lerp(a, b, i / 117) * w;
            fill('#2a3842', px, y + k, 4.2, 3.4);
            if (rnd() < 0.4) {
                l.fillStyle = 'rgba(255,220,160,0.8)';
                l.fillRect(px, y + k, 4.2, 3.4);
            }
        }
    }
    hull(R.hull.tug, { side: '#9e2622', boot: '#1c1e22', water: 0.5, line: '#ece8dc', wear: 24 });
    hull(R.hull.ferry, { side: '#eceae3', boot: '#1d4f7c', water: 0.42, line: '', wear: 34, plate: 0.05 });

    // superestrutura: janelas quadradas de camarote com caixilho, 3 m por vão e 2,8 m por andar
    {
        const [x, y, w, h] = R.cabin;
        fill('#f1efe9', x, y, w, h);
        const cw = w / 16;
        const ch = h / 8;
        for (let j = 0; j < 8; j++) {
            for (let i = 0; i < 16; i++) {
                const wx = x + (i + 0.38) * cw;
                const wy = y + (j + 0.32) * ch;
                const ww = cw * 0.25;
                const wh = ch * 0.34;
                fill('#bdbcb6', wx - 1.2, wy - 1.2, ww + 2.4, wh + 2.4);
                fill(rnd() < 0.3 ? '#5b6c76' : '#22303a', wx, wy, ww, wh);
                fill('rgba(190,215,228,0.4)', wx, wy, ww, 2);
                fill('rgba(110,70,40,0.16)', wx + rnd() * ww, wy + wh + 1, 1.2, ch * 0.3);
                if (rnd() < 0.62) {
                    l.fillStyle = `rgba(255,${205 + Math.floor(rnd() * 40)},${140 + Math.floor(rnd() * 60)},${0.5 + rnd() * 0.5})`;
                    l.fillRect(wx, wy, ww, wh);
                }
            }
            fill('rgba(0,0,0,0.17)', x, y + (j + 1) * ch - 2.2, w, 2.2);
            fill('rgba(0,0,0,0.05)', x, y + (j + 1) * ch - 7, w, 5);
        }
        rust(x, y, w, h, 60, '150,96,52');
    }
    // passadiço: vidros contínuos inclinados, com montantes
    {
        const [x, y, w, h] = R.bridge;
        fill('#f1efe9', x, y, w, h);
        fill('#16242d', x, y + 10, w, 24);
        fill('rgba(170,200,215,0.42)', x, y + 10, w, 5);
        for (let i = 0; i <= 24; i++) fill('#e6e4dd', x + (i * w) / 24 - 1.3, y + 10, 2.6, 24);
        l.fillStyle = 'rgba(120,150,110,0.32)';
        l.fillRect(x, y + 10, w, 24);
    }
    {
        const [x, y, w, h] = R.louver;
        fill('#e7e5de', x, y, w, h);
        for (let k = 0; k < 16; k++) fill('rgba(0,0,0,0.4)', x + 16, y + 6 + k * 5.4, w - 32, 2.6);
    }
    // varandas de cruzeiro: guarda-corpo de vidro, porta de correr e divisória
    {
        const [x, y, w, h] = R.balcony;
        const cw = w / 16;
        const ch = h / 8;
        for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) {
            const bx = x + i * cw;
            const by = y + j * ch;
            fill('#fbfbf9', bx, by, cw, ch);
            fill('#5f6d76', bx + 2.5, by + 5, cw - 5, ch - 7);
            fill(rnd() < 0.4 ? '#c9b48a' : '#2b3a45', bx + 7, by + 7, cw * 0.32, ch - 10);
            fill('#22303a', bx + 7 + cw * 0.36, by + 7, cw * 0.32, ch - 10);
            fill('rgba(150,190,205,0.6)', bx + 2.5, by + ch * 0.56, cw - 5, ch * 0.32);
            fill('#fbfbf9', bx + 2.5, by + ch * 0.53, cw - 5, 1.6);
            if (rnd() < 0.55) {
                l.fillStyle = `rgba(255,214,150,${0.45 + rnd() * 0.5})`;
                l.fillRect(bx + 7, by + 7, cw * 0.68, ch - 10);
            }
        }
    }
    // convés: tinta antiderrapante com faixas de passagem e manchas
    {
        const [x, y, w, h] = R.deck;
        fill('#6e3326', x, y, w, h);
        for (let k = 0; k < 90; k++) fill(`rgba(${rnd() < 0.5 ? '40,22,16' : '176,120,92'},${rnd() * 0.16})`, x + rnd() * w, y + rnd() * h, 10 + rnd() * 50, 4 + rnd() * 16);
        fill('rgba(226,206,120,0.75)', x, y + 10, w, 2);
        fill('rgba(226,206,120,0.75)', x, y + h - 12, w, 2);
    }
    // pilha de longe
    {
        const [x, y, w, h] = R.stack;
        for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) g.drawImage(canvas, ...R.box(Math.floor(rnd() * 96)).map((v) => v * scale), x + i * 128, y + j * 32, 126, 31.4);
    }
    // ponte de peação: montantes, travessas e tirantes cruzados
    {
        const [x, y, w, h] = R.lashing;
        fill('#2b3138', x, y, w, h);
        g.strokeStyle = '#8d959b';
        for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
            g.lineWidth = 5;
            g.strokeRect(x + i * 64, y + j * 64, 64, 64);
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(x + i * 64, y + j * 64 + 64);
            g.lineTo(x + i * 64 + 64, y + j * 64);
            g.moveTo(x + i * 64, y + j * 64);
            g.lineTo(x + i * 64 + 64, y + j * 64 + 64);
            g.stroke();
        }
    }
    // tampa de porão: painéis dobráveis com reforços
    {
        const [x, y, w, h] = R.hatch;
        fill('#7a3a2a', x, y, w, h);
        for (let k = 0; k <= 4; k++) fill('rgba(20,10,8,0.62)', x + (k * w) / 4 - 2, y, 4, h);
        for (let k = 1; k < 8; k++) fill('rgba(0,0,0,0.2)', x, y + (k * h) / 8, w, 2);
        for (let k = 0; k < 24; k++) fill('rgba(255,220,190,0.1)', x + (k * w) / 24, y, 2, h);
        rust(x, y, w, h, 60);
    }
    // guarda-corpo: três tubos e montantes, sobre fundo transparente
    {
        const [x, y, w, h] = R.rail;
        g.clearRect(x, y, w, h);
        for (const k of [0.06, 0.38, 0.68]) fill('#e9e8e2', x, y + h * k, w, 3.4);
        for (let k = 0; k < 16; k++) fill('#e9e8e2', x + (k * w) / 16, y, 3, h);
    }
    // letreiros em branco sobre fundo transparente
    TEXTS.forEach((t, i) => {
        const [x, y, w, h] = R.text(i);
        g.clearRect(x, y, w, h);
        g.fillStyle = '#ffffff';
        g.font = '800 52px "Arial Narrow", Arial, sans-serif';
        g.textBaseline = 'middle';
        g.textAlign = 'center';
        g.fillText(t, x + w / 2, y + h / 2 + 3, w - 16);
        g.textAlign = 'left';
    });
    // marcas de calado, linha de carga e boia
    {
        const [x, y, w, h] = R.marks;
        g.clearRect(x, y, w, h);
        g.fillStyle = '#fff';
        g.font = '700 17px Arial';
        g.textBaseline = 'middle';
        for (let k = 0; k < 7; k++) g.fillText(`${14 - k}M`, x + 30, y + 12 + k * 20);
        const [a, b, c, d] = R.plimsoll;
        g.clearRect(a, b, c, d);
        g.strokeStyle = '#fff';
        g.lineWidth = 7;
        g.beginPath();
        g.arc(a + 52, b + 72, 32, 0, Math.PI * 2);
        g.moveTo(a + 8, b + 72);
        g.lineTo(a + 96, b + 72);
        g.moveTo(a + 112, b + 30);
        g.lineTo(a + 112, b + 116);
        for (const k of [30, 58, 86, 116]) {
            g.moveTo(a + 112, b + k);
            g.lineTo(a + 136, b + k);
        }
        g.stroke();
        const [p, q, r, s] = R.ring;
        g.clearRect(p, q, r, s);
        g.lineWidth = 26;
        g.strokeStyle = '#e2571f';
        g.beginPath();
        g.arc(p + 72, q + 72, 50, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = '#ffffff';
        for (let k = 0; k < 4; k++) {
            g.beginPath();
            g.arc(p + 72, q + 72, 50, k * 1.571 + 0.55, k * 1.571 + 1.02);
            g.stroke();
        }
    }

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const lights = new THREE.CanvasTexture(glow);
    lights.colorSpace = THREE.SRGBColorSpace;
    return { map, lights };
}

let shipMat = null;
/** Material único das embarcações. `setNight(n)` acende camarotes e passadiço. */
export function shipMaterial(low) {
    if (shipMat) return shipMat;
    const { map, lights } = paintAtlas(low ? 0.5 : 1);
    const mat = new THREE.MeshStandardMaterial({
        map, vertexColors: true, roughness: 0.58, metalness: 0.12, alphaTest: 0.42,
        emissiveMap: lights, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0
    });
    mat.name = 'navios';
    mat.setNight = (n) => { mat.emissiveIntensity = n * 1.7; };
    return shipMat = mat;
}

const WHITE = [1, 1, 1];
const rgb = (hex) => {
    const c = new THREE.Color(hex);
    return [c.r, c.g, c.b];
};

/** Acumula faces com normal, recorte do atlas e cor. */
class Kit {
    constructor() {
        this.pos = [];
        this.nor = [];
        this.uv = [];
        this.col = [];
        this.idx = [];
    }

    get tris() { return this.idx.length / 3; }

    /** Quadrilátero a b c d, anti-horário visto de fora; `rect` do atlas com `a` no canto inferior esquerdo. */
    quad(a, b, c, d, rect = R.white, color = WHITE) {
        const ux = b[0] - a[0];
        const uy = b[1] - a[1];
        const uz = b[2] - a[2];
        const vx = d[0] - a[0];
        const vy = d[1] - a[1];
        const vz = d[2] - a[2];
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const n = Math.hypot(nx, ny, nz) || 1;
        nx /= n;
        ny /= n;
        nz /= n;
        const o = this.pos.length / 3;
        const [x, y, w, h] = rect;
        const u0 = (x + 0.6) / SIZE;
        const u1 = (x + w - 0.6) / SIZE;
        const v0 = 1 - (y + h - 0.6) / SIZE;
        const v1 = 1 - (y + 0.6) / SIZE;
        for (const p of [a, b, c, d]) {
            this.pos.push(...p);
            this.nor.push(nx, ny, nz);
            this.col.push(...color);
        }
        this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
        this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }

    /** Caixa com base em y. `f`: recorte por face {s: laterais, z: proa e popa, t: topo}; `skip` omite faces ('b' por padrão). */
    box(w, h, d, x, y, z, color = WHITE, f = {}, skip = 'b') {
        const x0 = x - w / 2;
        const x1 = x + w / 2;
        const y1 = y + h;
        const z0 = z - d / 2;
        const z1 = z + d / 2;
        const side = f.s || R.white;
        const face = f.z || R.white;
        this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], side, color);
        this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], side, color);
        if (!skip.includes('f')) this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], face, color);
        if (!skip.includes('a')) this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], f.a || face, color);
        if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], f.t || R.white, color);
        if (!skip.includes('b')) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], R.white, color);
    }

    /** Tubo de `p` a `q` com raios r0 → r1. */
    tube(p, q, r0, r1 = r0, n = 6, color = WHITE, cap = true) {
        const dir = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
        const side = new THREE.Vector3().crossVectors(Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), dir).normalize();
        const up = new THREE.Vector3().crossVectors(dir, side);
        const o = this.pos.length / 3;
        const u = (R.white[0] + 12) / SIZE;
        const v = 1 - (R.white[1] + 12) / SIZE;
        for (let i = 0; i <= n; i++) {
            const a = (i / n) * Math.PI * 2;
            const nx = side.x * Math.cos(a) + up.x * Math.sin(a);
            const ny = side.y * Math.cos(a) + up.y * Math.sin(a);
            const nz = side.z * Math.cos(a) + up.z * Math.sin(a);
            this.pos.push(p[0] + nx * r0, p[1] + ny * r0, p[2] + nz * r0, q[0] + nx * r1, q[1] + ny * r1, q[2] + nz * r1);
            this.nor.push(nx, ny, nz, nx, ny, nz);
            this.uv.push(u, v, u, v);
            this.col.push(...color, ...color);
            if (i < n) this.idx.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3);
        }
        if (cap && r1 > 0.02) {
            const c = this.pos.length / 3;
            this.pos.push(...q);
            this.nor.push(dir.x, dir.y, dir.z);
            this.uv.push(u, v);
            this.col.push(...color);
            for (let i = 0; i <= n; i++) {
                const a = (i / n) * Math.PI * 2;
                this.pos.push(q[0] + (side.x * Math.cos(a) + up.x * Math.sin(a)) * r1, q[1] + (side.y * Math.cos(a) + up.y * Math.sin(a)) * r1, q[2] + (side.z * Math.cos(a) + up.z * Math.sin(a)) * r1);
                this.nor.push(dir.x, dir.y, dir.z);
                this.uv.push(u, v);
                this.col.push(...color);
                if (i < n) this.idx.push(c, c + 1 + i, c + 2 + i);
            }
        }
    }

    /** Elipsoide (bulbo, domo de radar, baleeira). */
    ball(x, y, z, rx, ry, rz, color = WHITE, n = 8, m = 6) {
        const o = this.pos.length / 3;
        const u = (R.white[0] + 12) / SIZE;
        const v = 1 - (R.white[1] + 12) / SIZE;
        for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
            const a = (i / n) * Math.PI * 2;
            const b = (j / m) * Math.PI;
            const nx = Math.sin(b) * Math.cos(a);
            const ny = Math.cos(b);
            const nz = Math.sin(b) * Math.sin(a);
            this.pos.push(x + nx * rx, y + ny * ry, z + nz * rz);
            const k = Math.hypot(nx / rx, ny / ry, nz / rz);
            this.nor.push(nx / rx / k, ny / ry / k, nz / rz / k);
            this.uv.push(u, v);
            this.col.push(...color);
            if (i < n && j < m) {
                const p = o + j * (n + 1) + i;
                this.idx.push(p, p + 1, p + n + 1, p + 1, p + n + 2, p + n + 1);
            }
        }
    }

    /** Guarda-corpo recortado ao longo de pontos [x, z], visto dos dois lados. */
    rail(points, y, h = 1.1) {
        const [rx, ry, rw, rh] = R.rail;
        for (let i = 0; i < points.length - 1; i++) {
            const [ax, az] = points[i];
            const [bx, bz] = points[i + 1];
            const len = Math.hypot(bx - ax, bz - az);
            const n = Math.max(1, Math.round(len / 24));
            for (let k = 0; k < n; k++) {
                const p = [lerp(ax, bx, k / n), lerp(az, bz, k / n)];
                const q = [lerp(ax, bx, (k + 1) / n), lerp(az, bz, (k + 1) / n)];
                const w = clamp((len / n / 24) * rw, 24, rw);
                this.quad([p[0], y, p[1]], [q[0], y, q[1]], [q[0], y + h, q[1]], [p[0], y + h, p[1]], [rx, ry, w, rh]);
                this.quad([q[0], y, q[1]], [p[0], y, p[1]], [p[0], y + h, p[1]], [q[0], y + h, q[1]], [rx, ry, w, rh]);
            }
        }
    }

    /** Guarda-corpo de tubo fino, para embarcação pequena. */
    pipe(points, y, h = 1) {
        for (let i = 0; i < points.length - 1; i++) {
            const [ax, az] = points[i];
            const [bx, bz] = points[i + 1];
            for (const k of [0.5, 1]) this.tube([ax, y + h * k, az], [bx, y + h * k, bz], 0.028, 0.028, 4, WHITE, false);
            const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.3));
            for (let k = 0; k < n; k++) this.tube([lerp(ax, bx, k / n), y, lerp(az, bz, k / n)], [lerp(ax, bx, k / n), y + h, lerp(az, bz, k / n)], 0.028, 0.028, 4, WHITE, false);
        }
    }

    geometry() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
        g.setIndex(this.idx);
        return g;
    }
}

/** Recorte de `cols` × `rows` vãos de uma grade 16 × 8 do atlas. */
const cells = ([x, y, w, h], cols, rows, i = 0, j = 0) => [x + (i * w) / 16, y + (j * h) / 8, (clamp(Math.round(cols), 1, 16 - i) * w) / 16, (clamp(Math.round(rows), 1, 8 - j) * h) / 8];
const cabins = (w, h, i = 0, j = 0) => cells(R.cabin, w / 3, h / 2.8, i, j);

/**
 * Casco. `f`: L, B, T (calado), D (pontal até o convés), entry/run (frações de L no convés e na água),
 * transom (largura do espelho), rake (inclinação da roda, m), rise (tosamento na proa, m).
 */
function hullForm({ L, B, T, D, entry = [0.1, 0.24], run = [0.1, 0.26], transom = 0.86, rake = 9, rise = 3, sternRise = 0 }) {
    const free = D - T;
    const rel = (y) => clamp((y + T) / D, 0, 1);
    const stem = (y) => L / 2 - rake * Math.pow(1 - rel(y), 1.25);
    const stern = (y) => -L / 2 + (y < 0.4 ? L * 0.045 * smoothstep(0.4, -T * 0.7, y) : 0);
    const half = (z, y) => {
        const r = rel(y);
        const a = clamp((stem(y) - z) / (L * lerp(entry[1], entry[0], Math.pow(r, 2))), 0, 1);
        const fore = Math.pow(1 - (1 - a) * (1 - a), 0.52 + 0.4 * (1 - r));
        const b = clamp((z - stern(y)) / (L * lerp(run[1], run[0], r)), 0, 1);
        // espelho em V: largo no convés, estreito na linha d'água e some no fundo
        const tail = transom * smoothstep(0.12, T / D, r) * (0.62 + 0.38 * smoothstep(T / D - 0.06, 0.97, r));
        const aft = tail + (1 - tail) * (1 - (1 - b) * (1 - b));
        const k = clamp((y + T) / (D * 0.16), 0, 1);
        return (B / 2) * fore * aft * (0.72 + 0.28 * Math.sqrt(1 - (1 - k) * (1 - k)));
    };
    const top = (s) => free + rise * smoothstep(0.86, 1, s) + sternRise * smoothstep(0.12, 0, s);
    return { L, B, T, D, free, stem, stern, half, top };
}

/** Malha do casco, espelho de popa e convés. `ns` balizas × `nh` linhas d'água. */
function addHull(kit, f, rect, { ns = 40, nh = 9, deck = R.deck, deckColor = WHITE, bulwark = 0.9 } = {}) {
    const [rx, ry, rw, rh] = rect;
    const at = (side, i, j) => {
        const s = 0.5 - 0.5 * Math.cos((Math.PI * i) / ns) * (0.62 + 0.38 * Math.abs(Math.cos((Math.PI * i) / ns)));
        const y = lerp(-f.T, f.top(s), Math.pow(j / nh, 0.86));
        const z = lerp(f.stern(y), f.stem(y), s);
        return [side * f.half(z, y), y, z, s];
    };
    const row = nh + 1;
    for (const side of [1, -1]) {
        const base = kit.pos.length / 3;
        for (let i = 0; i <= ns; i++) for (let j = 0; j <= nh; j++) {
            const [x, y, z] = at(side, i, j);
            // normal por diferença do próprio plano de balizas
            const e = 0.6;
            const dz = (f.half(z + e, y) - f.half(z - e, y)) / (2 * e);
            const dy = (f.half(z, y + e) - f.half(z, y - e)) / (2 * e);
            const n = Math.hypot(1, dy, dz);
            kit.pos.push(x, y, z);
            kit.nor.push(side / n, -dy / n, -dz / n);
            const u = side > 0 ? 0.5 - z / f.L : 0.5 + z / f.L;
            kit.uv.push((rx + 1 + clamp(u, 0, 1) * (rw - 2)) / SIZE, 1 - (ry + rh - 1 - clamp((y + f.T) / (f.D + 0.01), 0, 1) * (rh - 2)) / SIZE);
            kit.col.push(1, 1, 1);
            if (i < ns && j < nh) {
                const p = base + i * row + j;
                if (side > 0) kit.idx.push(p, p + 1, p + row, p + 1, p + row + 1, p + row);
                else kit.idx.push(p, p + row, p + 1, p + 1, p + row, p + row + 1);
            }
        }
    }
    for (let j = 0; j < nh; j++) {
        const a = at(-1, 0, j);
        const b = at(1, 0, j);
        const c = at(1, 0, j + 1);
        const d = at(-1, 0, j + 1);
        const v = (y) => ry + rh - clamp((y + f.T) / f.D, 0, 1) * rh;
        const y1 = v(c[1]);
        kit.quad([b[0], b[1], b[2]], [a[0], a[1], a[2]], [d[0], d[1], d[2]], [c[0], c[1], c[2]], [rx + rw * 0.91, y1, rw * 0.08, Math.max(2, v(a[1]) - y1)]);
    }
    for (let i = 0; i < ns; i++) {
        const a = at(-1, i, nh);
        const b = at(1, i, nh);
        const c = at(1, i + 1, nh);
        const d = at(-1, i + 1, nh);
        // convés um pouco abaixo da borda: sobra a borda-falsa
        const low = (p) => [Math.sign(p[0]) * f.half(p[2], p[1] - bulwark) * 0.985, p[1] - bulwark, p[2]];
        kit.quad(low(a), low(d), low(c), low(b), deck, deckColor);
        for (const [p, q] of [[a, d], [c, b]]) kit.quad(low(q), low(p), [p[0] * 0.985, p[1], p[2]], [q[0] * 0.985, q[1], q[2]], R.white, [0.78, 0.76, 0.7]);
    }
}

/** Letreiro que acompanha a curva do casco. `z` do centro, `w` × `h` em metros, `y` da base. */
function decal(kit, f, rect, z, y, w, h, color = WHITE, sides = [1, -1]) {
    const n = 8;
    const [rx, ry, rw, rh] = rect;
    // a malha do casco é uma corda da curva: nas pontas, onde a curva é forte, a folga cresce
    const gap = 0.08 + 0.5 * smoothstep(0.3, 0.44, Math.abs(z) / f.L);
    for (const side of sides) for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) {
        const za = z + side * (w / 2 - (i * w) / n);
        const zb = z + side * (w / 2 - ((i + 1) * w) / n);
        const p = (q, k) => [side * (f.half(q, y + (h * k) / 2) + gap), y + (h * k) / 2, q];
        kit.quad(p(za, j), p(zb, j), p(zb, j + 1), p(za, j + 1), [rx + (i * rw) / n, ry + ((1 - j) * rh) / 2, rw / n, rh / 2], color);
    }
}

const STEEL = [0.62, 0.64, 0.66];
const DARK = [0.06, 0.065, 0.075];
const ORANGE = rgb(0xe8541c);
const CREAM = rgb(0xe6d9b0);
const GREEN = rgb(0x2d6650);

/** Bloco de acomodações na popa: andares com janelas, passadiço com asas, mastro e antenas. */
function house(kit, z, y, w, len, floors, beam, { wings = beam, tone = WHITE } = {}) {
    const fh = 2.8;
    kit.box(w, floors * fh, len, 0, y, z, tone, { s: cabins(len, floors * fh, 2), z: cabins(w, floors * fh), t: R.white });
    for (let k = 1; k <= floors; k++) kit.box(w + 1.6, 0.22, len + 1.8, 0, y + k * fh - 0.1, z, [0.9, 0.9, 0.88], {}, '');
    const top = y + floors * fh;
    // passadiço
    kit.box(w * 0.92, 3, len * 0.72, 0, top, z + len * 0.1, tone, { s: [...R.bridge.slice(0, 2), 200, 48], z: R.bridge });
    kit.box(wings, 0.3, len * 0.42, 0, top - 0.1, z + len * 0.22, [0.92, 0.92, 0.9], {}, '');
    for (const s of [-1, 1]) {
        kit.box(3, 2.5, 3.4, s * (wings / 2 - 1.5), top + 0.2, z + len * 0.28, tone, { s: [...R.bridge.slice(0, 2), 64, 48], z: [...R.bridge.slice(0, 2), 64, 48] });
        kit.rail([[s * w * 0.46, z + len * 0.42], [s * (wings / 2 - 3), z + len * 0.42]], top + 0.2);
    }
    kit.box(w * 0.96, 0.25, len * 0.78, 0, top + 3, z + len * 0.1, [0.9, 0.9, 0.88], {}, '');
    kit.rail([[-w * 0.46, z - len * 0.26], [w * 0.46, z - len * 0.26], [w * 0.46, z + len * 0.46], [-w * 0.46, z + len * 0.46], [-w * 0.46, z - len * 0.26]], top + 3.25);
    // mastro de radar
    const mz = z - len * 0.02;
    kit.tube([-0.9, top + 3.2, mz], [-0.3, top + 11, mz], 0.22, 0.16, 5);
    kit.tube([0.9, top + 3.2, mz], [0.3, top + 11, mz], 0.22, 0.16, 5);
    kit.box(5.4, 0.18, 0.5, 0, top + 9.4, mz, WHITE, {}, '');
    kit.box(3.6, 0.42, 0.36, 0, top + 8, mz + 1, WHITE, {}, '');
    kit.box(2.6, 0.34, 0.3, 0, top + 10.4, mz + 0.6, WHITE, {}, '');
    kit.tube([0, top + 10.8, mz], [0, top + 15, mz], 0.09, 0.04, 4);
    for (const s of [-1, 1]) kit.ball(s * w * 0.32, top + 4.6, z - len * 0.12, 1.1, 1.25, 1.1);
    return top;
}

/** Chaminé com emblema, grelhas e canos de descarga. */
function funnel(kit, z, y, w, h, d, paint) {
    kit.box(w, h, d, 0, y, z, paint, {}, 'b');
    kit.box(w + 0.05, h * 0.26, d + 0.05, 0, y + h * 0.42, z, WHITE, {}, 'bt');
    kit.box(w + 0.1, h * 0.14, d + 0.1, 0, y + h * 0.86, z, DARK, {}, 'b');
    for (const [a, b] of [[-0.24, -0.2], [0.24, -0.2], [0, 0.22], [-0.26, 0.24]]) kit.tube([a * w, y + h, z + b * d], [a * w, y + h + 1.7, z + b * d - 0.5], 0.34, 0.34, 6, DARK);
}

/** Baleeira de queda livre na rampa de popa. */
function freefall(kit, z, y) {
    for (const s of [-1, 1]) {
        kit.tube([s * 1.5, y, z - 5], [s * 1.5, y + 7, z + 5], 0.22, 0.22, 5, WHITE);
        kit.tube([s * 1.5, y, z + 5], [s * 1.5, y + 7, z + 5], 0.22, 0.22, 5, WHITE);
        kit.tube([s * 1.5, y, z], [s * 1.5, y + 3.4, z], 0.18, 0.18, 5, WHITE);
    }
    kit.tube([0, y + 2.4, z - 4.2], [0, y + 7, z + 2.8], 1.25, 1.35, 8, ORANGE);
    kit.ball(0, y + 2.3, z - 4.4, 1.25, 1.2, 1.7, ORANGE, 8, 6);
    kit.box(1.5, 1, 1.6, 0, y + 7.2, z + 2, ORANGE);
}

/** Equipamento de proa: molinetes, cabeços, âncoras nos escovéns e mastro de vante. */
function foredeck(kit, f, z, mast = 12) {
    const y = f.free + 1.3;
    for (const s of [-1, 1]) {
        kit.tube([s * 1.6, y + 1.3, z], [s * 5, y + 1.3, z], 1.1, 1.1, 8, GREEN);
        kit.box(1.2, 2.2, 2.6, s * 3.2, y, z, GREEN);
        for (const k of [-7, 6]) for (const q of [0, 1]) kit.tube([s * (f.half(z + k, f.free) * 0.72 - q * 1.2), y - 0.6, z + k], [s * (f.half(z + k, f.free) * 0.72 - q * 1.2), y + 0.8, z + k], 0.32, 0.36, 6, DARK);
        const az = f.stem(f.free * 0.45) - f.L * 0.03;
        const ax = f.half(az, f.free * 0.45);
        kit.box(1, 2.6, 0.8, s * (ax + 0.15), f.free * 0.32, az, DARK, {}, '');
        kit.box(0.7, 0.7, 3.2, s * (ax + 0.2), f.free * 0.3, az, DARK, {}, '');
    }
    kit.tube([0, y, z - 5], [0, y + mast, z - 5], 0.42, 0.24, 6, CREAM);
    kit.box(3.2, 0.2, 1, 0, y + mast * 0.72, z - 5, CREAM, {}, '');
}

/** Contêineres: só as faces à mostra. Cada baía é uma grade de `rows` pilhas × até `tiers` andares. */
function stacks(kit, bays, rows, tiers, y, rnd, { detail = true, limit = () => 99 } = {}) {
    const CW = 2.44;
    const CH = 2.62;
    const CL = 12.19;
    const pitch = CW + 0.06;
    const plan = bays.map((z) => {
        const n = Math.min(rows, limit(z));
        const base = Math.max(2, Math.round(tiers * (0.72 + rnd() * 0.34)));
        const h = [];
        for (let r = 0; r < n; r++) h.push(clamp(base - (rnd() < 0.2 ? 1 : 0) - (rnd() < 0.08 ? 2 : 0), 1, tiers));
        return { z, n, h };
    });
    plan.forEach(({ z, n, h }, b) => {
        const x = (r) => (r - (n - 1) / 2) * pitch;
        if (!detail) {
            const m = Math.max(...h);
            const c = [0.92, 0.92, 0.92];
            const part = Math.floor(rnd() * 4);
            const rect = [R.stack[0] + part * 128, R.stack[1], 128, Math.min(6, m) * 32];
            kit.box(n * pitch, m * CH, CL, 0, y, z, c, { s: rect, z: [R.stack[0], R.stack[1], 768, rect[3]], t: R.roof(b % 8) });
            return;
        }
        const next = plan[b + 1]?.z - z < 20 ? plan[b + 1] : null;
        const prev = z - plan[b - 1]?.z < 20 ? plan[b - 1] : null;
        const height = (p, r) => {
            const k = Math.round(r - (n - 1) / 2 + ((p?.n ?? 0) - 1) / 2);
            return p?.h[k] ?? 0;
        };
        for (let r = 0; r < n; r++) for (let t = 0; t < h[r]; t++) {
            const y0 = y + t * CH;
            const y1 = y0 + CH - 0.05;
            const x0 = x(r) - CW / 2;
            const x1 = x(r) + CW / 2;
            const z0 = z - CL / 2;
            const z1 = z + CL / 2;
            const id = Math.floor(rnd() * 96);
            const k = 0.84 + rnd() * 0.16;
            const c = [k, k, k];
            if ((h[r + 1] ?? 0) <= t) kit.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], R.box(id), c);
            if ((h[r - 1] ?? 0) <= t) kit.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], R.box(id), c);
            if (height(next, r) <= t + 1) kit.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], R.end(id % 32), c);
            if (height(prev, r) <= t + 1) kit.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], R.end(id % 32), c);
            if (t === h[r] - 1) kit.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], R.roof(id % 8), c);
        }
    });
}

function containerShip(detail) {
    const kit = new Kit();
    const rnd = seeded(3);
    const f = hullForm({ L: 300, B: 48, T: 12.5, D: 24.6, entry: [0.1, 0.25], run: [0.08, 0.25], transom: 0.92, rake: 13, rise: 3.4 });
    addHull(kit, f, R.hull.container, detail ? { ns: 48, nh: 10 } : { ns: 16, nh: 5 });
    const y = f.free;
    kit.ball(0, -f.T * 0.52, f.stem(-f.T * 0.5) + 1, 3.4, 3.8, 8, rgb(0x7c2a20), detail ? 10 : 6, 6);
    // baías de 40 pés: vante, meio (entre as duas torres) e ré
    const fore = [];
    for (let z = 126; z > 56; z -= 14.4) fore.push(z - 6);
    const mid = [];
    for (let z = 30; z > -72; z -= 14.4) mid.push(z - 6);
    const aft = [];
    for (let z = -98; z > -138; z -= 14.4) aft.push(z - 6);
    const limit = (z) => Math.floor((f.half(z + (z > 0 ? 6 : -6), f.free) * 2 - 1) / 2.5);
    const tier = detail ? { limit } : { limit, detail: false };
    stacks(kit, [...aft].reverse(), 19, 7, y + 1.4, rnd, tier);
    stacks(kit, [...mid].reverse(), 19, 8, y + 1.4, rnd, tier);
    stacks(kit, [...fore].reverse(), 19, 6, y + 1.4, rnd, tier);
    if (detail) for (const z of [...fore, ...mid, ...aft]) {
        const w = Math.min(19, limit(z)) * 2.5;
        kit.box(w + 0.6, 1.5, 12.6, 0, y - 0.1, z, [0.42, 0.24, 0.2]);
        // ponte de peação entre baías
        kit.box(w + 1.4, 8.4, 0.5, 0, y + 0.2, z + 7.3, WHITE, { z: R.lashing });
    }
    // torre do passadiço a um terço da proa; máquinas e chaminé a ré
    house(kit, 41, y, 30, 12.5, detail ? 10 : 9, 48);
    kit.box(32, 21, 13, 0, y, -84, WHITE, { s: cabins(13, 21, 5), z: cabins(32, 21), a: cabins(32, 21) });
    funnel(kit, -84, y + 21, 13, 12, 10, rgb(0x1b3a5c));
    foredeck(kit, f, 134, 13);
    kit.box(34, 4.6, 0.5, 0, f.free + 1, 127.5, WHITE);
    if (detail) {
        decal(kit, f, R.text(TEXT['ORLA LINE']), 0, 1.6, 82, 9);
        decal(kit, f, R.text(TEXT['ORLA SANTISTA']), 121, f.free - 2.4, 22, 2.6);
        decal(kit, f, R.marks, 131, 0.3, 4.4, 6.4);
        decal(kit, f, R.marks, -141, 0.3, 4.4, 6.4);
        decal(kit, f, R.plimsoll, -52, 0.2, 4.6, 4.6);
        kit.quad([9, y - 3.4, -150.12], [-9, y - 3.4, -150.12], [-9, y - 1, -150.12], [9, y - 1, -150.12], R.text(TEXT['ORLA SANTISTA']));
        kit.quad([5, y - 5.6, -150.1], [-5, y - 5.6, -150.1], [-5, y - 4, -150.1], [5, y - 4, -150.1], R.text(TEXT.MADEIRA));
        for (const s of [-1, 1]) {
            kit.rail([[s * 23.6, -146], [s * 23.8, 96]], f.free);
            for (const z of [41, -84]) {
                kit.tube([s * 17.6, y + 8.4, z - 4.6], [s * 17.6, y + 8.4, z + 4.6], 1.35, 1.35, 8, ORANGE);
                kit.ball(s * 17.6, y + 8.4, z + 4.6, 1.35, 1.35, 1.5, ORANGE);
                kit.ball(s * 17.6, y + 8.4, z - 4.6, 1.35, 1.35, 1.2, ORANGE);
                for (const k of [-3.4, 3.4]) kit.tube([s * 16, y + 8, z + k], [s * 17.8, y + 11.4, z + k], 0.22, 0.18, 5);
            }
            kit.tube([s * 20, y, -70], [s * 20, y + 13, -70], 0.8, 0.6, 7, CREAM);
            kit.tube([s * 20, y + 12.6, -70], [s * 20, y + 15.6, -58], 0.45, 0.25, 6, CREAM);
        }
    }
    return { kit, f, L: 300, beam: 48, depth: f.free, name: 'container', ballast: 0, lights: [[0, f.free + 50, 41], [0, f.free + 14, 129], [0, f.free + 4, -148]] };
}

function bulkCarrier(detail) {
    const kit = new Kit();
    const f = hullForm({ L: 200, B: 32.2, T: 12.4, D: 18.5, entry: [0.07, 0.17], run: [0.07, 0.24], transom: 0.8, rake: 5.5, rise: 2.8 });
    addHull(kit, f, R.hull.bulk, detail ? { ns: 40, nh: 9 } : { ns: 14, nh: 5 });
    kit.ball(0, -f.T * 0.55, f.stem(-f.T * 0.5) + 0.6, 2.6, 3.2, 5.4, rgb(0x8a3324), detail ? 10 : 6, 6);
    const y = f.free;
    const zs = [74, 44, 14, -16, -46];
    for (const z of zs) {
        const w = z > 70 ? 15 : 19;
        kit.box(w + 1.4, 1.5, 21.6, 0, y - 0.9, z, rgb(0x8a3a28));
        kit.box(w, 1.5, 20.4, 0, y + 0.6, z, WHITE, { t: R.hatch, s: [R.hatch[0], R.hatch[1], 512, 24], z: [R.hatch[0], R.hatch[1], 256, 24] });
    }
    // guindastes entre os porões, com a lança recolhida para vante e a garra apoiada no convés
    for (const [i, z] of [59, 29, -1, -31].entries()) {
        kit.tube([0, y - 0.9, z], [0, y + 10.6, z], 1.5, 1.35, detail ? 10 : 6, CREAM);
        kit.box(4, 4.6, 4.4, 0, y + 10.6, z, CREAM, { z: R.white });
        kit.box(2, 1.5, 0.12, 1, y + 12.6, z + 2.25, rgb(0x1b2830), {}, '');
        kit.tube([-1.1, y + 11.6, z + 2], [-0.3, y + 13.4, z + 25], 0.34, 0.22, 5, CREAM);
        kit.tube([1.1, y + 11.6, z + 2], [0.3, y + 13.4, z + 25], 0.34, 0.22, 5, CREAM);
        if (detail) {
            for (let k = 1; k < 7; k++) {
                const a = k / 7;
                kit.tube([-lerp(1.1, 0.3, a), lerp(y + 11.6, y + 13.4, a), z + 2 + 23 * a], [lerp(1.1, 0.3, a - 0.06), lerp(y + 11.6, y + 13.4, a), z + 23 * a - 1], 0.13, 0.13, 4, CREAM);
            }
            for (const s of [-0.5, 0.5]) kit.tube([s, y + 15.2, z], [s * 0.5, y + 13.5, z + 24.6], 0.07, 0.07, 3, DARK);
            kit.box(2.8, 2.6, 3.4, i % 2 ? 11.8 : -11.8, y - 0.9, z, DARK);
        }
    }
    house(kit, -77, y, 23, 12, 5, 32.2);
    funnel(kit, -88, y + 6, 6.4, 13, 7.4, rgb(0xc08a2a));
    kit.box(18, 7, 11, 0, y, -88.6, WHITE, { s: cabins(11, 5.6, 8), z: cabins(18, 5.6), a: [...R.louver] });
    freefall(kit, -96, y + 2);
    foredeck(kit, f, 90, 11);
    if (detail) {
        decal(kit, f, R.text(TEXT['SERRA DO MAR']), 88, f.free - 1.6, 13, 1.7);
        decal(kit, f, R.marks, 92, -5, 4, 6);
        decal(kit, f, R.marks, -92, -5, 4, 6);
        decal(kit, f, R.plimsoll, 0, -1.4, 3.6, 3.6);
        kit.quad([6, y - 2.4, -100.1], [-6, y - 2.4, -100.1], [-6, y - 0.9, -100.1], [6, y - 0.9, -100.1], R.text(TEXT['SERRA DO MAR']));
        kit.quad([4, y - 4, -100.1], [-4, y - 4, -100.1], [-4, y - 2.8, -100.1], [4, y - 2.8, -100.1], R.text(TEXT.PANAMA));
        for (const s of [-1, 1]) kit.rail([[s * 15.7, -72], [s * 15.9, 78]], f.free);
    }
    return { kit, f, L: 200, beam: 32.2, depth: f.free, name: 'bulk', ballast: 6.2, lights: [[0, y + 27, -77], [0, y + 12, 85], [0, y + 3, -98]] };
}

function tanker(detail) {
    const kit = new Kit();
    const f = hullForm({ L: 183, B: 32.2, T: 11.6, D: 18.8, entry: [0.08, 0.17], run: [0.07, 0.24], transom: 0.8, rake: 5, rise: 2.6 });
    addHull(kit, f, R.hull.tanker, { ns: detail ? 38 : 14, nh: detail ? 9 : 5, deckColor: [0.55, 0.78, 0.6] });
    kit.ball(0, -f.T * 0.55, f.stem(-f.T * 0.5) + 0.6, 2.5, 3, 5, rgb(0x5b2620), detail ? 10 : 6, 6);
    const y = f.free - 0.9;
    // feixe de tubulações, manifold a meia-nau e guindaste de mangotes
    for (const x of detail ? [-3.2, -2.1, -1, 0.1, 1.2, 2.3, 3.4] : [-2, 2]) kit.tube([x, y + 1.9, -58], [x, y + 1.9, 70], 0.34, 0.34, 5, STEEL, false);
    for (let z = -54; z <= 68; z += detail ? 11 : 30) {
        kit.box(9, 0.3, 0.5, 0, y + 1.3, z, STEEL, {}, '');
        for (const s of [-1, 1]) kit.box(0.4, 1.4, 0.4, s * 4.2, y, z, STEEL);
    }
    kit.box(1.3, 0.12, 128, 5.4, y + 3.4, 6, [0.86, 0.72, 0.24], {}, '');
    for (const k of detail ? [-5, -3, -1, 1, 3, 5] : [-3, 3]) kit.tube([-13.4, y + 2.2, 4 + k], [13.4, y + 2.2, 4 + k], 0.36, 0.36, 5, STEEL);
    for (const s of [-1, 1]) kit.box(2, 1.2, 14, s * 13, y, 4, [0.75, 0.2, 0.14]);
    kit.tube([0, y, 13], [0, y + 11, 13], 0.95, 0.8, 8, CREAM);
    kit.tube([0, y + 10.6, 13], [0, y + 12.4, -5], 0.5, 0.26, 6, CREAM);
    house(kit, -68, f.free, 24, 11.5, 5, 32.2);
    funnel(kit, -80, f.free + 6, 6.2, 12, 7, rgb(0x1e6b57));
    kit.box(19, 7, 11, 0, f.free, -80, WHITE, { s: cabins(11, 5.6, 6), z: cabins(19, 5.6), a: R.louver });
    freefall(kit, -88, f.free + 1.6);
    foredeck(kit, f, 82, 10);
    if (detail) {
        kit.quad([10, f.free + 1.2, -62.15], [-10, f.free + 1.2, -62.15], [-10, f.free + 3.6, -62.15], [10, f.free + 3.6, -62.15], R.white);
        kit.quad([-9, f.free + 1.4, -62.1], [9, f.free + 1.4, -62.1], [9, f.free + 3.4, -62.1], [-9, f.free + 3.4, -62.1], R.text(TEXT['NO SMOKING']), [0.8, 0.08, 0.06]);
        decal(kit, f, R.text(TEXT['BAIA AZUL']), 80, f.free - 2, 13, 1.8);
        for (const s of [-1, 1]) kit.rail([[s * 15.7, -60], [s * 15.9, 68]], f.free);
    }
    return { kit, f, L: 183, beam: 32.2, depth: f.free, name: 'tanker', ballast: 4.6, lights: [[0, y + 28, -68], [0, y + 11, 78], [0, y + 3, -90]] };
}

/** Navio de cruzeiro: casco branco, oito andares de varandas, baleeiras no recesso, piscina e chaminé. */
function cruiseShip(detail) {
    const kit = new Kit();
    const f = hullForm({ L: 294, B: 32.2, T: 8, D: 20.5, entry: [0.15, 0.27], run: [0.07, 0.24], transom: 0.9, rake: 17, rise: 2 });
    addHull(kit, f, R.hull.cruise, { ns: detail ? 48 : 16, nh: detail ? 9 : 5, deckColor: [1.3, 1.35, 1.2] });
    kit.ball(0, -5.4, f.stem(-5) + 1, 2.4, 2.4, 6, rgb(0x1f4a74), 8, 6);
    const y = f.free;
    const block = (z0, z1, y0, floors, w, rect, i = 0, j = 0) => {
        const len = z1 - z0;
        const n = Math.max(1, Math.round(len / 48));
        for (let k = 0; k < n; k++) kit.box(w, floors * 2.85, len / n, 0, y0, z0 + (len / n) * (k + 0.5), WHITE, { s: cells(rect, 16, floors, i, j), z: cells(rect, w / 3, floors, 0, j) }, `b${k ? 'a' : ''}${k < n - 1 ? 'f' : ''}`);
    };
    // conveses públicos, recesso das baleeiras, cabines com varanda e solário
    block(-134, 104, y - 0.9, 1, 31.4, R.cabin);
    block(-126, 98, y + 1.95, 1, 27, R.cabin, 0);
    for (let k = 0; k < 7; k++) block(-134 + Math.max(0, k - 1) * 3.4, 96, y + 4.8 + k * 2.85, 1, 31.8, R.balcony, 0, k);
    block(-110, 84, y + 24.75, 1, 28, R.cabin);
    // frente em degraus arredondados, com o passadiço na cota do sexto andar
    for (let k = 0; k < 8; k++) {
        const zf = 96 + (7 - k) * 1.9;
        const h = 2.85;
        const segs = detail ? 8 : 4;
        for (let i = 0; i < segs; i++) {
            const a0 = (i / segs - 0.5) * Math.PI;
            const a1 = ((i + 1) / segs - 0.5) * Math.PI;
            const p = (a) => [Math.sin(a) * -15.8, zf - 6 + Math.cos(a) * 8];
            const [ax, az] = p(a1);
            const [bx, bz] = p(a0);
            const yy = y + 1.95 + k * h;
            const rect = k === 6 ? [R.bridge[0], R.bridge[1], 128, 48] : cells(R.cabin, 2, 1, i % 14, k);
            kit.quad([ax, yy, az], [bx, yy, bz], [bx, yy + h, bz], [ax, yy + h, az], rect);
            kit.quad([ax, yy + h, az], [bx, yy + h, bz], [0, yy + h, 90], [0, yy + h, 90], R.white, [0.93, 0.93, 0.9]);
        }
    }
    for (const s of [-1, 1]) {
        kit.box(5, 2.6, 4.4, s * 17.4, y + 19.05, 99, WHITE, { s: [R.bridge[0], R.bridge[1], 64, 48], z: [R.bridge[0], R.bridge[1], 96, 48] }, '');
        // baleeiras laranja e brancas nos turcos
        for (let z = -92; z <= 80; z += detail ? 14.4 : 28.8) {
            kit.tube([s * 15, y + 2.6, z - 4.4], [s * 15, y + 2.6, z + 4.4], 1.35, 1.35, detail ? 8 : 5, rgb(0xe8691c));
            kit.ball(s * 15, y + 2.6, z + 4.4, 1.35, 1.35, 1.5, rgb(0xe8691c), 8, 5);
            kit.ball(s * 15, y + 2.6, z - 4.4, 1.35, 1.35, 1.3, rgb(0xe8691c), 8, 5);
            kit.box(2.2, 1, 6.6, s * 15, y + 3.2, z, WHITE);
        }
        kit.rail([[s * 13.9, -109], [s * 13.9, 84]], y + 27.6);
    }
    // piscina, tobogã, mastro e chaminé inclinada
    const up = y + 27.6;
    kit.box(27, 0.3, 190, 0, up - 0.2, -14, rgb(0xb98f5e), {}, '');
    kit.box(9, 0.36, 18, 0, up, 18, rgb(0x2aa7c4), {}, '');
    kit.box(20, 3, 30, 0, up, 62, WHITE, { s: cabins(30, 2.8), z: cabins(20, 2.8) });
    kit.box(18, 3, 26, 0, up, -96, WHITE, { s: cabins(26, 2.8), z: cabins(18, 2.8) });
    for (let k = 0; k < 6; k++) kit.box(10 - k * 0.6, 2.4, 17 - k * 0.7, 0, up + k * 2.4, -56 - k * 1.5, k === 2 || k === 3 ? rgb(0x1f4a74) : WHITE);
    for (const x of [-2, 0, 2]) kit.tube([x, up + 14.4, -64], [x, up + 17, -66], 0.6, 0.6, 6, DARK);
    kit.tube([0, up + 3, 74], [0, up + 15, 71], 0.7, 0.3, 6);
    kit.box(6, 0.3, 0.7, 0, up + 11, 72, WHITE, {}, '');
    kit.ball(-6, up + 5.4, 58, 2.2, 2.4, 2.2);
    kit.ball(6, up + 5.4, 58, 2.2, 2.4, 2.2);
    if (detail) {
        for (let k = 0; k < 26; k++) for (const s of [-1, 1]) kit.box(0.7, 0.32, 1.9, s * (7 + (k % 3) * 1.5), up + 0.1, 2 + k * 1.3, [0.92, 0.93, 0.95]);
        decal(kit, f, R.text(TEXT['BRISA DO SUL']), 108, y - 4.2, 26, 3, rgb(0x1f4a74));
        kit.quad([9, y - 3.6, -147.1], [-9, y - 3.6, -147.1], [-9, y - 1.4, -147.1], [9, y - 1.4, -147.1], R.text(TEXT['BRISA DO SUL']), rgb(0x1f4a74));
    }
    return { kit, f, L: 294, beam: 32.2, depth: f.free, name: 'cruise', ballast: 0, lights: [[0, up + 14, 72], [0, up + 17, -62], [0, y + 3, -146]] };
}

/** Rebocador azimutal de 28 m: borda alta, defensas de pneu, cabine envidraçada e guincho. */
export function tugGeometry() {
    const kit = new Kit();
    const f = hullForm({ L: 28, B: 11, T: 3.4, D: 6, entry: [0.3, 0.42], run: [0.14, 0.3], transom: 0.86, rake: 1.6, rise: 1.7 });
    addHull(kit, f, R.hull.tug, { ns: 22, nh: 6 });
    const y = f.free - 0.9;
    // defensa contínua e pneus
    for (let i = 0; i < 22; i++) for (const s of [-1, 1]) {
        const za = lerp(-13.8, 13.2, i / 22);
        const zb = lerp(-13.8, 13.2, (i + 1) / 22);
        const lift = (z) => f.free - 0.5 + 1.7 * smoothstep(0.86, 1, z / 28 + 0.5);
        kit.tube([s * f.half(za, f.free - 0.2), lift(za), za], [s * f.half(zb, f.free - 0.2), lift(zb), zb], 0.34, 0.34, 6, DARK, false);
        if (i % 3 === 1) kit.tube([s * (f.half(za, 1.6) - 0.1), 1.3, za], [s * (f.half(za, 1.6) + 0.42), 1.3, za], 0.72, 0.72, 9, DARK);
    }
    kit.tube([-2.6, f.free + 0.7, 13.1], [2.6, f.free + 0.7, 13.1], 0.75, 0.75, 8, DARK);
    kit.box(6.6, 2.9, 11, 0, y, 1, WHITE, { s: cabins(9, 2.8, 3), z: cabins(6, 2.8) });
    kit.box(7.4, 0.16, 12, 0, y + 2.9, 1, rgb(0x9e2622), {}, '');
    kit.pipe([[-3.6, -4.8], [3.6, -4.8], [3.6, 6.8], [-3.6, 6.8], [-3.6, -4.8]], y + 3.05, 1);
    kit.box(4.9, 1.1, 5.4, 0, y + 3, 2.6, WHITE);
    kit.box(4.7, 1.7, 5.2, 0, y + 4.1, 2.6, WHITE, { s: [R.bridge[0], R.bridge[1] + 6, 100, 32], z: [R.bridge[0], R.bridge[1] + 6, 100, 32] });
    kit.box(5.3, 0.2, 6, 0, y + 5.8, 2.6, rgb(0x9e2622), {}, '');
    kit.tube([0, y + 6, 1.4], [0, y + 11, 1], 0.17, 0.08, 6);
    kit.box(2.4, 0.2, 0.3, 0, y + 8.6, 1.5, WHITE, {}, '');
    for (const s of [-1, 1]) {
        kit.box(1.3, 4.2, 1.8, s * 2.2, y + 2.9, -3, rgb(0x9e2622));
        kit.tube([s * 2.2, y + 7, -3], [s * 2.2, y + 8, -3.3], 0.3, 0.3, 6, DARK);
        kit.quad(...(s > 0
            ? [[3.36, y + 1, -2.2], [3.36, y + 1, -3.4], [3.36, y + 2.2, -3.4], [3.36, y + 2.2, -2.2]]
            : [[-3.36, y + 1, -3.4], [-3.36, y + 1, -2.2], [-3.36, y + 2.2, -2.2], [-3.36, y + 2.2, -3.4]]), R.ring);
    }
    kit.tube([-1.7, y + 1.3, 9.2], [1.7, y + 1.3, 9.2], 0.95, 0.95, 10, rgb(0xcfae3a));
    kit.box(0.3, 1.9, 2.2, -1.8, y, 9.2, DARK);
    kit.box(0.3, 1.9, 2.2, 1.8, y, 9.2, DARK);
    kit.tube([-1.4, y, -8], [-1.4, y + 2, -8], 0.2, 0.2, 6, DARK);
    kit.tube([1.4, y, -8], [1.4, y + 2, -8], 0.2, 0.2, 6, DARK);
    kit.tube([-1.4, y + 1.7, -8], [1.4, y + 1.7, -8], 0.2, 0.2, 6, DARK);
    // nome no costado da cabine, acima dos pneus
    kit.quad([3.34, y + 2.05, 5.6], [3.34, y + 2.05, 0.2], [3.34, y + 2.67, 0.2], [3.34, y + 2.67, 5.6], R.text(TEXT['PONTA DA PRAIA']), DARK);
    kit.quad([-3.34, y + 2.05, 0.2], [-3.34, y + 2.05, 5.6], [-3.34, y + 2.67, 5.6], [-3.34, y + 2.67, 0.2], R.text(TEXT['PONTA DA PRAIA']), DARK);
    return kit.geometry();
}

/** Lancha da praticagem, 14 m: casco escuro, cabine laranja recuada e corrimão alto na proa. */
export function pilotGeometry() {
    const kit = new Kit();
    const f = hullForm({ L: 14, B: 4.4, T: 1, D: 2.5, entry: [0.34, 0.5], run: [0.1, 0.2], transom: 0.92, rake: 2.2, rise: 0.5 });
    addHull(kit, f, [R.hull.tug[0], R.hull.tug[1], 1024, 48], { ns: 18, nh: 5, deckColor: [0.8, 1.3, 1.4], bulwark: 0.35 });
    const y = f.free - 0.35;
    const paint = rgb(0xf0662a);
    kit.box(3, 1.5, 4.6, 0, y, -1, paint);
    kit.box(2.9, 0.85, 4.1, 0, y + 1.5, -1.1, WHITE, { s: [R.bridge[0], R.bridge[1] + 7, 84, 30], z: [R.bridge[0], R.bridge[1] + 7, 64, 30] });
    kit.box(3.2, 0.14, 4.8, 0, y + 2.35, -1.1, paint, {}, '');
    kit.tube([0, y + 2.4, -2.4], [0, y + 5, -2.8], 0.05, 0.03, 5);
    kit.box(1.2, 0.16, 0.2, 0, y + 3.6, -2.4, WHITE, {}, '');
    kit.pipe([[1.7, -5.8], [1.9, -1], [1.5, 3.4], [0.2, 6.2], [-0.2, 6.2], [-1.5, 3.4], [-1.9, -1], [-1.7, -5.8]], f.free - 0.2, 1);
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
        const za = -6.8 + i * 1.45;
        kit.tube([s * f.half(za, f.free - 0.1), f.free - 0.12, za], [s * f.half(za + 1.45, f.free - 0.1), f.free - 0.12, za + 1.45], 0.13, 0.13, 5, DARK, false);
        if (i === 3) kit.quad(...(s > 0
            ? [[1.52, y + 0.5, 0.9], [1.52, y + 0.5, -2.9], [1.52, y + 1.15, -2.9], [1.52, y + 1.15, 0.9]]
            : [[-1.52, y + 0.5, -2.9], [-1.52, y + 0.5, 0.9], [-1.52, y + 1.15, 0.9], [-1.52, y + 1.15, -2.9]]), R.text(TEXT.PRATICAGEM));
    }
    return kit.geometry();
}

/** Lancha de madeira e fibra de 7,4 m com toldo, da travessia para a Ilha das Palmas. Origem no nível d'água. */
export function launchGeometry() {
    const kit = new Kit();
    const f = hullForm({ L: 7.4, B: 2.4, T: 0.35, D: 1.15, entry: [0.36, 0.5], run: [0.05, 0.12], transom: 0.94, rake: 1.3, rise: 0.38 });
    addHull(kit, f, R.white, { ns: 16, nh: 5, deckColor: [1.5, 1.25, 0.95], bulwark: 0.5 });
    const y = f.free - 0.5;
    const blue = rgb(0x1f5f8f);
    const wood = rgb(0x8a5b34);
    for (const s of [-1, 1]) for (let i = 0; i < 10; i++) {
        const za = -3.5 + i * 0.66;
        // verdugo azul e a faixa logo abaixo da borda
        kit.tube([s * f.half(za, f.free - 0.04), f.free - 0.02, za], [s * f.half(za + 0.66, f.free - 0.04), f.free - 0.02, za + 0.66], 0.055, 0.055, 5, blue, false);
        kit.tube([s * (f.half(za, 0.42) + 0.01), 0.42, za], [s * (f.half(za + 0.66, 0.42) + 0.01), 0.42, za + 0.66], 0.03, 0.03, 4, blue, false);
    }
    // bancos corridos, painel do piloto com para-brisa e volante
    for (const s of [-1, 1]) kit.box(0.42, 0.4, 3.4, s * 0.78, y, -1.5, wood, {}, 'b');
    kit.box(1.5, 0.4, 0.42, 0, y, -3, wood, {}, 'b');
    kit.box(1.3, 0.72, 0.3, 0, y, 1.3, WHITE);
    kit.quad([0.66, y + 0.72, 1.42], [-0.66, y + 0.72, 1.42], [-0.56, y + 1.16, 1.18], [0.56, y + 1.16, 1.18], [R.bridge[0], R.bridge[1] + 7, 60, 30]);
    kit.quad([-0.66, y + 0.72, 1.41], [0.66, y + 0.72, 1.41], [0.56, y + 1.16, 1.17], [-0.56, y + 1.16, 1.17], [R.bridge[0], R.bridge[1] + 7, 60, 30]);
    kit.tube([0.3, y + 0.6, 1.1], [0.3, y + 0.66, 1.05], 0.17, 0.17, 12, DARK);
    // toldo sobre quatro montantes
    for (const s of [-1, 1]) for (const z of [1.2, -2.7]) kit.tube([s * 0.95, y + 0.3, z], [s * 0.88, y + 1.92, z], 0.022, 0.022, 6, [0.8, 0.82, 0.84]);
    kit.box(2.06, 0.07, 4.5, 0, y + 1.92, -0.75, WHITE, {}, '');
    kit.box(2.1, 0.12, 0.04, 0, y + 1.84, 1.5, blue, {}, '');
    kit.box(2.1, 0.12, 0.04, 0, y + 1.84, -3, blue, {}, '');
    for (const s of [-1, 1]) kit.box(0.04, 0.12, 4.5, s * 1.04, y + 1.84, -0.75, blue, {}, '');
    // motor de popa, defensas e boia
    kit.box(0.42, 0.55, 0.5, 0, f.free - 0.2, -3.95, DARK, {}, '');
    kit.box(0.12, 0.9, 0.2, 0, -0.55, -3.95, DARK, {}, '');
    for (const s of [-1, 1]) for (const z of [-2.2, 0.4]) kit.tube([s * (f.half(z, 0.6) + 0.12), 0.25, z], [s * (f.half(z, 0.6) + 0.12), 0.75, z], 0.1, 0.1, 8, WHITE);
    return kit.geometry();
}

/**
 * Balsa de travessia nas medidas da FB-18, 48 × 15 × 2,2 m: convés livre de ponta a ponta, rampas,
 * casarias laterais com passageiros, pórtico com cabine de comando e duas chaminés. Origem no nível d'água.
 */
export function ferryGeometry() {
    const kit = new Kit();
    const [rx, ry, rw, rh] = R.hull.ferry;
    const deck = 1.15;
    const HL = 22;
    const blue = rgb(0x1d4f7c);
    // casco raso com proas chanfradas
    for (const s of [-1, 1]) {
        if (s > 0) kit.quad([7.5, -1, HL - 3], [7.5, -1, -HL + 3], [7.5, deck, -HL], [7.5, deck, HL], [rx, ry, rw, rh]);
        else kit.quad([-7.5, -1, -HL + 3], [-7.5, -1, HL - 3], [-7.5, deck, HL], [-7.5, deck, -HL], [rx, ry, rw, rh]);
        const z = s * HL;
        const zi = s * (HL - 3);
        if (s > 0) kit.quad([-7.5, -1, zi], [7.5, -1, zi], [7.5, deck, z], [-7.5, deck, z], [rx, ry, 300, rh]);
        else kit.quad([7.5, -1, zi], [-7.5, -1, zi], [-7.5, deck, z], [7.5, deck, z], [rx, ry, 300, rh]);
        // verdugo e pneus
        kit.box(0.3, 0.34, HL * 2, s * 7.6, 0.74, 0, DARK, {}, '');
        for (let k = -4; k <= 4; k++) kit.tube([s * 7.55, 0.5, k * 4.7], [s * 7.95, 0.5, k * 4.7], 0.5, 0.5, 9, DARK);
        // rampa levantada a 12 graus, com nervuras e dobradiças
        const lift = 0.62;
        const a = s > 0 ? [[-6, deck, HL], [6, deck, HL], [6, deck + lift, HL + 3.6], [-6, deck + lift, HL + 3.6]] : [[6, deck, -HL], [-6, deck, -HL], [-6, deck + lift, -HL - 3.6], [6, deck + lift, -HL - 3.6]];
        kit.quad(a[1], a[0], a[3], a[2], R.white, [0.2, 0.21, 0.22]);
        kit.quad(a[0], a[1], a[2], a[3], R.white, [0.34, 0.36, 0.38]);
        for (let k = -5; k <= 5; k += 2) kit.tube([k, deck + 0.02, z], [k, deck + lift + 0.02, z + s * 3.5], 0.07, 0.07, 4, STEEL);
        for (const x of [-6.4, 6.4]) {
            kit.box(0.5, 3.6, 0.5, x, deck, s * (HL - 0.6), WHITE);
            kit.tube([x, deck + 3.4, s * (HL - 0.6)], [x * 0.95, deck + lift, z + s * 3.3], 0.05, 0.05, 4, DARK);
        }
    }
    kit.quad([-7.5, deck, HL], [7.5, deck, HL], [7.5, deck, -HL], [-7.5, deck, -HL], R.white, [0.23, 0.25, 0.26]);
    for (let r = 0; r < 4; r++) for (let k = -3; k <= 3; k++) kit.box(0.12, 0.012, 3.2, -3.9 + r * 2.6, deck, k * 5.8, [0.85, 0.72, 0.2], {}, 'b');
    // casarias laterais: salão aberto com janelas, faixa azul e coletes
    for (const s of [-1, 1]) {
        const x = s * 6.55;
        kit.box(1.8, 1.05, 29, x, deck, 0, WHITE);
        kit.box(1.84, 0.34, 29.04, x, deck + 0.5, 0, blue, {}, 'bt');
        for (let k = -7; k <= 7; k++) for (const dx of [-0.8, 0.8]) kit.box(0.12, 1.35, 0.14, x + dx, deck + 1.05, k * 2.05, WHITE);
        kit.box(1.5, 0.42, 27, x, deck + 1.05, 0, [0.16, 0.3, 0.44]);
        kit.box(2.1, 0.2, 30, x, deck + 2.4, 0, WHITE, {}, '');
        kit.rail([[s * 5.55, -14.8], [s * 7.55, -14.8], [s * 7.55, 14.8], [s * 5.55, 14.8]], deck + 2.6, 1);
        for (const z of [-9, 3, 9]) kit.quad(...(s > 0
            ? [[7.47, deck + 0.15, z + 0.45], [7.47, deck + 0.15, z - 0.45], [7.47, deck + 1, z - 0.45], [7.47, deck + 1, z + 0.45]]
            : [[-7.47, deck + 0.15, z - 0.45], [-7.47, deck + 0.15, z + 0.45], [-7.47, deck + 1, z + 0.45], [-7.47, deck + 1, z - 0.45]]), R.ring);
        // balsas salva-vidas em casulo e chaminé
        for (const z of [-6, -4.4]) kit.tube([s * 6.6, deck + 3, z - 0.6], [s * 6.6, deck + 3, z + 0.6], 0.34, 0.34, 8, WHITE);
        kit.box(1.1, 3, 1.5, s * 6.6, deck + 2.6, 11.6, blue);
        kit.tube([s * 6.6, deck + 5.6, 11.6], [s * 6.6, deck + 6.4, 11.4], 0.22, 0.22, 6, DARK);
        // pernas do pórtico
        for (const z of [-2.6, 2.6]) kit.box(0.5, 4.2, 0.5, s * 6.4, deck + 2.5, z, WHITE);
    }
    // pórtico a 5,3 m do convés (caminhão passa) com a cabine em cima
    const py = deck + 5.3;
    kit.box(14.2, 0.42, 6.2, 0, py, 0, WHITE, {}, '');
    kit.rail([[-7, -3], [7, -3], [7, 3], [-7, 3], [-7, -3]], py + 0.42, 1);
    kit.box(4.4, 1, 4, 0, py + 0.42, 0, WHITE);
    kit.box(4.6, 1.35, 4.2, 0, py + 1.42, 0, WHITE, { s: [R.bridge[0], R.bridge[1] + 8, 100, 28], z: [R.bridge[0], R.bridge[1] + 8, 100, 28] });
    kit.box(5.2, 0.18, 4.9, 0, py + 2.77, 0, blue, {}, '');
    kit.tube([0, py + 2.9, -0.8], [0, py + 6.4, -0.8], 0.1, 0.06, 6);
    kit.box(1.7, 0.2, 0.24, 0, py + 4.2, -0.4, WHITE, {}, '');
    for (const s of [-1, 1]) {
        const z = s * 3.14;
        const p = s > 0 ? [[-6.4, py - 0.28, z], [6.4, py - 0.28, z], [6.4, py + 0.42, z], [-6.4, py + 0.42, z]] : [[6.4, py - 0.28, z], [-6.4, py - 0.28, z], [-6.4, py + 0.42, z], [6.4, py + 0.42, z]];
        kit.quad(...p, R.white, blue);
        const q = p.map(([x, y, zz]) => [x * 0.55, y + (y < py ? 0.06 : -0.06), zz + s * 0.03]);
        kit.quad(...q, R.text(TEXT['SANTOS - GUARUJA']));
        const h = s * 7.56;
        const n = s > 0 ? [[h, 0.86, 19.6], [h, 0.86, 16.6], [h, 1.12, 16.6], [h, 1.12, 19.6]] : [[h, 0.86, -19.6], [h, 0.86, -16.6], [h, 1.12, -16.6], [h, 1.12, -19.6]];
        kit.quad(...n, R.text(TEXT['FB-18']), DARK);
    }
    return kit.geometry();
}

/** Vagas do convés da balsa, em metros no referencial dela: quatro filas de seis carros. */
export const FERRY_SLOTS = Array.from({ length: 24 }, (_, i) => [-3.9 + (i % 4) * 2.6 + (i % 4 < 2 ? -0.05 : 0.05), 1.15, -14.4 + Math.floor(i / 4) * 5.75]);

/** Classes de navio com a malha de perto e a de longe. */
export function shipClasses() {
    return [containerShip, bulkCarrier, cruiseShip, tanker].map((build) => {
        const near = build(true);
        const far = build(false);
        return { ...near, kit: null, f: null, near: near.kit.geometry(), far: far.kit.geometry(), tris: [near.kit.tris, far.kit.tris] };
    });
}
