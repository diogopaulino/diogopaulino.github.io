/** Canal 05: "Jornal da Rede" — estúdio, chamadas e previsão do tempo. */
import { W, H, F, TAU, clamp, easeOut, layer, noise, pad2, poly, rgrad, rr, ell, smooth, text, vgrad, hgrad, mod, addGlow } from './draw.js?v=1';
import { relogio } from '../relogio.js?v=1';

// Contorno do Brasil em longitude, latitude (graus).
const BR = [-51.5, 4.3, -50.7, 2.1, -49.9, 1.7, -50.2, 0.3, -50.8, -0.6, -48.5, -0.3, -48, -0.7, -46.5, -1, -44.9, -1.6, -44.3, -2.8, -43.2, -2.4, -41.8, -2.8, -40.3, -2.9, -38.5, -3.7, -37.3, -4.7, -36.6, -5.1, -35.5, -5.1, -35.2, -5.8, -34.8, -7.1, -34.9, -8.1, -35.7, -9.7, -37, -10.9, -37.7, -12.1, -38.5, -13, -39, -14.2, -39, -14.8, -39.1, -16.4, -39.2, -17.9, -39.7, -19.4, -40.3, -20.3, -41, -21.5, -41, -22, -42, -23, -43.2, -23, -44.6, -23.3, -45.4, -23.8, -46.3, -24, -47.6, -24.9, -48.4, -25.6, -48.6, -26.3, -48.5, -27.6, -48.8, -28.6, -49.7, -29.3, -50.3, -30.5, -51.2, -31.5, -52.1, -32.2, -53.4, -33.7, -53.1, -32.7, -54.5, -31.5, -55.6, -30.9, -56.9, -30.1, -57.6, -30.2, -56, -28.5, -55, -27.8, -53.8, -27.1, -53.7, -26.2, -54.6, -25.6, -54.3, -24.1, -55.3, -23.9, -55.8, -22.4, -57.9, -22.1, -57.9, -20.2, -58.2, -19.8, -57.6, -18.9, -57.8, -17.6, -58.4, -16.4, -60.2, -16.3, -60.5, -14.5, -60.4, -13.7, -62, -13.2, -63.3, -12.6, -65, -12, -65.4, -10.9, -65.3, -9.8, -66.7, -9.9, -68.1, -10.9, -69.6, -11, -70.6, -11, -70.6, -9.5, -72.2, -10, -73.2, -9.4, -73.9, -7.4, -73.1, -6.5, -72.9, -5.2, -71.4, -4.4, -70, -4.3, -69.4, -1.1, -69.6, -0.5, -70, 0.6, -69.2, 1, -69.8, 1.7, -68.1, 1.8, -67.3, 2.1, -66.9, 1.2, -65.5, 0.7, -64, 1.6, -63.4, 2.2, -64, 2.5, -64.3, 4.1, -62.8, 3.7, -61, 4.5, -60.7, 5.2, -60, 5.1, -59.9, 4.4, -59.8, 3.5, -59.9, 2.3, -58.9, 1.3, -57.5, 1.9, -56, 1.9, -54.6, 2.3, -52.9, 2.2, -51.7, 4];
const STATES = [
    [-58.9, 1.2, -58.9, -0.2, -56.1, -2.2, -58.3, -7.3], [-58.1, -7.4, -57.6, -8.8, -50.2, -9.8, -50.7, -13, -52, -15.5, -53, -17.8, -54, -17.5, -57.8, -17.6],
    [-50.2, -9.8, -49.2, -6.6, -48.3, -5.3, -47.4, -5.3, -47.5, -7.3, -46, -10.2, -46, -13, -50.7, -13], [-48.3, -5.3, -46.8, -3, -46.2, -1],
    [-66.7, -9.9, -63.5, -8.2, -61.6, -8.8, -61.5, -10.9, -60, -11, -60.4, -13.7], [-73.9, -7.3, -66.7, -9.9], [-64, 1.6, -62.7, -0.8, -61.5, -1.4, -60, -0.6, -58.9, 0],
    [-54.6, 2.3, -53, 1, -51.6, -1], [-46, -10.2, -43, -6.7, -42.9, -4, -41.8, -2.8], [-41.3, -2.9, -41, -5.5, -40.5, -7.4, -38.6, -7.5, -38.4, -6.4, -37.2, -4.7],
    [-46, -10.2, -43.5, -9.4, -41, -8.7, -38.2, -9.2, -37.5, -11.5], [-38.4, -6.4, -35, -6.5], [-38.6, -7.6, -34.8, -7.5], [-38.2, -9.2, -35.2, -8.9], [-38.2, -9.5, -36.4, -10.5],
    [-46, -13, -46, -14.9, -44, -14.4, -41, -15.8, -40.2, -17.9, -39.2, -18.2], [-46, -14.9, -47.3, -16.5, -47.5, -18.3, -50.8, -19.4, -53, -17.9], [-50.8, -19.4, -52, -22, -53, -22.6, -54.3, -24],
    [-50.8, -19.9, -47.2, -20, -46.7, -22, -44.8, -22.5, -44.8, -23.4], [-44.8, -22.4, -42.5, -22, -41.8, -20.9, -41, -18, -40.2, -17.9], [-41.8, -20.9, -41, -21.3], [-53, -22.6, -50, -22.9, -49, -24.7, -48, -25.3], [-53.7, -26.2, -51, -26.4, -48.6, -26], [-53.8, -27.2, -51.5, -27.5, -49.8, -29.2]
];
// nome, lon, lat, máxima, ícone, lado do rótulo
const CITIES = [
    ['Manaus', -60, -3.1, 33, 'storm', -1], ['Belém', -48.8, -2, 32, 'rain', 1], ['Fortaleza', -39.2, -5, 31, 'sun', 1], ['Recife', -36.4, -8.6, 30, 'part', 1],
    ['Salvador', -40.4, -12.6, 29, 'sun', 1], ['Cuiabá', -56, -14.6, 37, 'sun', -1], ['Brasília', -48, -14.6, 27, 'part', 0], ['Rio', -43.8, -21.3, 34, 'sun', 1],
    ['São Paulo', -48.9, -22.4, 24, 'rain', -1], ['Porto Alegre', -53, -29.6, 19, 'cloud', 1]
];
const K = 9.7, MX = -74.5, MY = 5.8;
const px = lon => 40 + (lon - MX) * K * 0.985, py = lat => 44 + (MY - lat) * K;

function icon(g, kind, x, y, t) {
    if (kind === 'sun' || kind === 'part') {
        const sx = kind === 'part' ? x + 7 : x, sy = kind === 'part' ? y - 7 : y;
        g.save(); g.translate(sx, sy); g.rotate(t * 0.6);
        g.fillStyle = '#ffb400'; g.beginPath();
        for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 2 ? 11 : 18; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.closePath(); g.fill(); g.restore();
        g.fillStyle = rgrad(g, sx - 3, sy - 3, 1, 11, '#fffbd0', '#ffd42e'); ell(g, sx, sy, 10.5); g.fill();
        if (kind === 'sun') return;
    }
    const heavy = kind === 'storm' || kind === 'rain';
    if (heavy) {
        g.strokeStyle = '#7fd0ff'; g.lineWidth = 2; g.lineCap = 'round';
        for (let i = 0; i < 4; i++) { const k = mod(t * 1.8 + i * 0.27, 1); g.globalAlpha = 1 - k; g.beginPath(); g.moveTo(x - 11 + i * 7 - k * 3, y + 8 + k * 12); g.lineTo(x - 13 + i * 7 - k * 3, y + 14 + k * 12); g.stroke(); }
        g.globalAlpha = 1;
        if (kind === 'storm' && mod(t, 1.4) < 0.5) { g.fillStyle = '#ffe94a'; poly(g, [x + 2, y + 5, x - 5, y + 17, x, y + 17, x - 3, y + 27, x + 8, y + 13, x + 2, y + 13]); g.fill(); }
    }
    const c = heavy ? ['#dfe6ee', '#8c9bb0'] : ['#ffffff', '#c3d0e0'];
    g.fillStyle = vgrad(g, y - 14, y + 10, ...c);
    g.beginPath(); g.arc(x - 9, y + 2, 8, 0, TAU); g.arc(x + 1, y - 5, 10, 0, TAU); g.arc(x + 11, y + 2, 7.5, 0, TAU); g.rect(x - 9, y + 1, 20, 9); g.fill();
}

const HEADS = [
    ['BANDA LARGA', 'Internet rápida já chega a 2 milhões de casas', 'net'],
    ['CELULAR', 'Aparelho com câmera é o mais pedido do Natal', 'phone'],
    ['ATENAS 2004', 'Brasil volta para casa com cinco ouros', 'medal']
];
const TICKER = 'DÓLAR fecha em baixa, a R$ 2,66   ●   LAN HOUSES já são mais de 3 mil no país   ●   DISQUETE: fabricantes garantem que ele não vai acabar   ●   TRÂNSITO: 112 km de lentidão na capital   ●   Garoto de 12 anos zera game sem usar memory card   ●   GRAVADORES DE CD ficam 30% mais baratos   ●   HORÁRIO DE VERÃO: adiante o relógio em uma hora   ●   ';

export function news() {
    const wall = layer(W, H, g => {
        g.fillStyle = vgrad(g, 0, H, '#04142e', '#0a3a72', '#06224a'); g.fillRect(0, 0, W, H);
        for (let i = 0; i < 7; i++) { // painéis curvos do cenário
            const x = i * 100 - 30;
            g.fillStyle = hgrad(g, x, x + 96, 'rgba(90,170,255,.04)', 'rgba(120,200,255,.2)', 'rgba(90,170,255,.03)'); g.fillRect(x, 0, 96, 340);
            g.fillStyle = 'rgba(180,225,255,.35)'; g.fillRect(x + 96, 0, 2, 340);
        }
        g.strokeStyle = 'rgba(150,210,255,.22)'; g.lineWidth = 1.5; // globo
        for (let i = 1; i < 7; i++) { ell(g, 200, 150, 190 * Math.cos(i * 0.26), 190); g.stroke(); ell(g, 200, 150 + 190 * Math.sin((i - 3.5) * 0.4), 190 * Math.cos((i - 3.5) * 0.4), 14); g.stroke(); }
    });
    const desk = layer(W, H, g => {
        g.fillStyle = vgrad(g, 316, 352, '#eaf4ff', '#7fa9d6', '#27568f');
        g.beginPath(); g.moveTo(0, 344); g.quadraticCurveTo(W / 2, 298, W, 344); g.lineTo(W, 372); g.quadraticCurveTo(W / 2, 324, 0, 372); g.fill();
        g.fillStyle = vgrad(g, 340, H, '#0d3568', '#041128');
        g.beginPath(); g.moveTo(0, 372); g.quadraticCurveTo(W / 2, 324, W, 372); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        g.fillStyle = '#fff'; g.save(); g.translate(232, 330); g.rotate(-0.05); g.fillRect(-52, -7, 60, 11); g.fillStyle = '#c9d6e6'; g.fillRect(-52, 3, 60, 2); g.restore();
    });
    const outline = () => { g0.beginPath(); for (let i = 0; i < BR.length; i += 2) g0.lineTo(px(BR[i]), py(BR[i + 1])); g0.closePath(); };
    let g0;
    const map = layer(W, H, g => {
        g0 = g;
        g.fillStyle = vgrad(g, 0, H, '#0b4f8f', '#2f8fc4', '#0c5a92'); g.fillRect(0, 0, W, H);
        g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 1;
        for (let i = 0; i < 20; i++) { g.beginPath(); g.moveTo(0, i * 26); g.lineTo(W, i * 26); g.moveTo(i * 34, 0); g.lineTo(i * 34, H); g.stroke(); }
        // Vizinhos, para o país não flutuar no mar.
        g.fillStyle = 'rgba(190,200,150,.42)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(px(-62), 0); g.lineTo(px(-58.5), py(7.2)); g.lineTo(px(-56.8), py(6)); g.lineTo(px(-54), py(5.9)); g.lineTo(px(-51.5), py(4.3)); g.lineTo(px(-60), py(-14)); g.lineTo(px(-53.4), py(-33.7)); g.lineTo(px(-57), H); g.lineTo(0, H); g.fill();
        g.save(); g.translate(5, 8); outline(); g.fillStyle = 'rgba(0,20,40,.5)'; g.fill(); g.restore();
        outline(); g.fillStyle = vgrad(g, py(5), py(-33), '#2f9a3f', '#6db83c', '#c6c94c', '#4da34a'); g.fill();
        g.save(); outline(); g.clip();
        g.fillStyle = 'rgba(226,190,80,.45)'; ell(g, px(-40), py(-9), 66, 60); g.fill();
        g.fillStyle = 'rgba(16,96,40,.42)'; ell(g, px(-63), py(-4), 120, 74); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.lineJoin = 'round';
        for (const s of STATES) { g.beginPath(); for (let i = 0; i < s.length; i += 2) g.lineTo(px(s[i]), py(s[i + 1])); g.stroke(); }
        g.lineWidth = 7; g.strokeStyle = 'rgba(255,255,220,.22)'; outline(); g.stroke();
        g.restore();
        outline(); g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.lineJoin = 'round'; g.stroke();
    });

    function anchor(g, t) {
        const cx = 206, y = 60 + Math.sin(t * 1.3) * 1.4, nod = Math.sin(t * 2.1) * 1.6 + Math.sin(t * 3.7);
        const skin = '#c98c66', skinD = '#a56a48';
        // cabelo atrás
        g.fillStyle = '#26150f'; g.beginPath(); g.moveTo(cx - 52, y + 60); g.bezierCurveTo(cx - 64, y - 24, cx + 64, y - 24, cx + 54, y + 60); g.bezierCurveTo(cx + 60, y + 118, cx + 52, y + 140, cx + 34, y + 142); g.lineTo(cx - 34, y + 142); g.bezierCurveTo(cx - 54, y + 140, cx - 58, y + 112, cx - 52, y + 60); g.fill();
        // pescoço e colo
        g.fillStyle = skinD; g.fillRect(cx - 17, y + 100, 34, 46);
        g.fillStyle = skin; g.beginPath(); g.moveTo(cx - 40, y + 156); g.quadraticCurveTo(cx - 14, y + 140, cx - 16, y + 124); g.lineTo(cx + 16, y + 124); g.quadraticCurveTo(cx + 14, y + 140, cx + 40, y + 156); g.lineTo(cx, y + 206); g.fill();
        // blazer
        g.fillStyle = hgrad(g, cx - 120, cx + 120, '#6d0f1e', '#c22a3d', '#a81c30', '#5a0a17');
        g.beginPath(); g.moveTo(cx - 34, y + 144); g.bezierCurveTo(cx - 92, y + 158, cx - 116, y + 176, cx - 126, y + 290); g.lineTo(cx + 126, y + 290); g.bezierCurveTo(cx + 116, y + 176, cx + 92, y + 158, cx + 34, y + 144); g.lineTo(cx, y + 214); g.closePath(); g.fill();
        g.fillStyle = '#f3efe8'; poly(g, [cx - 26, y + 158, cx, y + 214, cx + 26, y + 158, cx + 14, y + 178, cx, y + 190, cx - 14, y + 178]); g.fill();
        g.fillStyle = '#8f1628'; poly(g, [cx - 34, y + 144, cx - 52, y + 178, cx - 36, y + 184, cx, y + 236, cx, y + 214]); g.fill();
        poly(g, [cx + 34, y + 144, cx + 52, y + 178, cx + 36, y + 184, cx, y + 236, cx, y + 214]); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 84, y + 206); g.quadraticCurveTo(cx - 74, y + 250, cx - 78, y + 290); g.moveTo(cx + 84, y + 206); g.quadraticCurveTo(cx + 74, y + 250, cx + 78, y + 290); g.stroke();
        g.fillStyle = '#15161a'; rr(g, cx + 24, y + 196, 6, 13, 3); g.fill(); // microfone de lapela
        // rosto
        g.save(); g.translate(cx, y + nod); g.rotate(Math.sin(t * 0.9) * 0.025);
        g.fillStyle = hgrad(g, -44, 44, '#b57752', '#dba27c', '#d49a74', '#a76a47');
        g.beginPath(); g.moveTo(-39, 46); g.bezierCurveTo(-42, 0, 42, 0, 39, 46); g.bezierCurveTo(39, 84, 24, 112, 0, 116); g.bezierCurveTo(-24, 112, -39, 84, -39, 46); g.fill();
        g.fillStyle = 'rgba(220,110,90,.28)'; ell(g, -24, 80, 11, 8); g.fill(); ell(g, 24, 80, 11, 8); g.fill();
        const blink = mod(t, 3.3) < 0.13 || mod(t + 1, 5.1) < 0.12;
        for (const s of [-1, 1]) {
            g.strokeStyle = '#2a1710'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * 9, 49); g.quadraticCurveTo(s * 18, 43, s * 29, 49); g.stroke();
            if (blink) { g.lineWidth = 2; g.beginPath(); g.moveTo(s * 11, 62); g.quadraticCurveTo(s * 18, 65, s * 27, 61); g.stroke(); continue; }
            g.fillStyle = '#fbf8f4'; ell(g, s * 18.5, 61, 8.5, 5); g.fill();
            g.fillStyle = '#4b2a18'; ell(g, s * 18.5 + Math.sin(t * 0.7), 61, 4.2); g.fill();
            g.fillStyle = '#0b0604'; ell(g, s * 18.5 + Math.sin(t * 0.7), 61, 2); g.fill();
            g.fillStyle = '#fff'; ell(g, s * 18.5 + 1.5, 59.5, 1.2); g.fill();
            g.lineWidth = 2.4; g.beginPath(); g.moveTo(s * 9.5, 61); g.quadraticCurveTo(s * 18, 53, s * 28.5, 59); g.stroke();
        }
        g.strokeStyle = 'rgba(110,60,36,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(2, 64); g.quadraticCurveTo(-2, 78, -5, 81); g.quadraticCurveTo(0, 85, 6, 81); g.stroke();
        // Boca: soma de duas senoides com pausas, imitando sílabas.
        const talk = Math.max(0, Math.sin(t * 13) * 0.6 + Math.sin(t * 21 + 1) * 0.5) * (mod(t, 4.2) < 3.5 ? 1 : 0);
        g.fillStyle = '#5b1218'; ell(g, 0, 95, 13, 1.6 + talk * 6); g.fill();
        if (talk > 0.25) { g.fillStyle = '#fff'; ell(g, 0, 92.5 - talk, 9, 1.8); g.fill(); }
        g.strokeStyle = '#b0303a'; g.lineWidth = 3.4; ell(g, 0, 95, 14, 2.6 + talk * 6); g.stroke();
        // franja
        g.fillStyle = hgrad(g, -56, 56, '#1f110c', '#4b2b1d', '#2a1811');
        g.beginPath(); g.moveTo(-46, 66); g.bezierCurveTo(-60, -20, 58, -22, 47, 66); g.bezierCurveTo(44, 40, 34, 22, 8, 20); g.bezierCurveTo(-14, 34, -40, 34, -46, 66); g.fill();
        g.strokeStyle = 'rgba(190,130,90,.35)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-36, 22); g.quadraticCurveTo(-8, -6, 26, 8); g.stroke();
        g.fillStyle = '#f2d36b'; ell(g, -41, 84, 3); g.fill(); ell(g, 41, 84, 3); g.fill();
        g.restore();
    }

    function picto(g, kind, t) {
        g.save(); g.beginPath(); g.rect(372, 62, 226, 150); g.clip();
        g.fillStyle = vgrad(g, 62, 212, '#0e6fb8', '#052a5e'); g.fillRect(372, 62, 226, 150);
        for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(255,255,255,${0.03 + 0.03 * (i % 2)})`; g.fillRect(mod(i * 24 + t * 18, 288) + 340, 62, 12, 150); }
        if (kind === 'net') {
            g.strokeStyle = '#8fe0ff'; g.lineWidth = 3;
            for (let i = 0; i < 3; i++) { const k = mod(t * 0.7 + i / 3, 1); g.globalAlpha = 1 - k; ell(g, 485, 128, 20 + k * 90, 14 + k * 60); g.stroke(); } g.globalAlpha = 1;
            g.fillStyle = vgrad(g, 120, 160, '#f6f7f4', '#b9bcb8'); rr(g, 425, 122, 120, 38, 7); g.fill();
            g.fillStyle = '#2b2f34'; g.fillRect(433, 130, 104, 12);
            for (let i = 0; i < 5; i++) { g.fillStyle = Math.sin(t * (7 + i * 3) + i) > -0.2 ? '#4dff72' : '#134d20'; ell(g, 446 + i * 19, 136, 3.4); g.fill(); }
            text(g, 'ADSL 512 K', 485, 155, { size: 10, fill: '#444', align: 'center' });
        } else if (kind === 'phone') {
            g.save(); g.translate(485, 138); g.rotate(Math.sin(t * 1.4) * 0.12);
            g.fillStyle = hgrad(g, -26, 26, '#aeb7c2', '#f3f6fa', '#8f9aa6'); rr(g, -26, -64, 52, 124, 13); g.fill();
            g.fillStyle = '#10131a'; rr(g, -20, -48, 40, 40, 4); g.fill(); g.fillStyle = vgrad(g, -46, -10, '#ffcf5c', '#e4572e', '#48246d'); g.fillRect(-17, -45, 34, 34);
            g.fillStyle = '#5a6570'; for (let i = 0; i < 12; i++) { rr(g, -18 + (i % 3) * 13, 4 + Math.floor(i / 3) * 12, 10, 8, 3); g.fill(); }
            g.restore();
            const f = mod(t, 2.4); if (f < 0.3) { g.fillStyle = `rgba(255,255,255,${0.8 - f * 2.6})`; g.fillRect(372, 62, 226, 150); }
        } else {
            g.fillStyle = '#0c7a3c'; poly(g, [452, 62, 476, 62, 494, 128, 476, 128]); g.fill(); g.fillStyle = '#ffd400'; poly(g, [518, 62, 494, 62, 478, 128, 496, 128]); g.fill();
            g.fillStyle = rgrad(g, 475, 142, 4, 48, '#fff6c0', '#ffce3a', '#a86c08'); ell(g, 485, 158, 40); g.fill(); g.strokeStyle = '#8a5a08'; g.lineWidth = 3; ell(g, 485, 158, 32); g.stroke();
            text(g, '5', 485, 175, { size: 46, font: F.serif, align: 'center', fill: '#7a4c05' });
            addGlow(g, '#fff2b0', 470 + Math.sin(t) * 14, 142, 16, 0.6 + 0.4 * Math.sin(t * 5));
        }
        g.restore();
        g.strokeStyle = '#e9f3ff'; g.lineWidth = 4; g.strokeRect(372, 62, 226, 150);
    }

    const bug = (g) => { // selo do canal
        rr(g, 516, 22, 92, 26, 4); g.fillStyle = 'rgba(255,255,255,.88)'; g.fill();
        g.fillStyle = '#c9152b'; rr(g, 519, 25, 34, 20, 3); g.fill();
        text(g, 'TVR', 536, 40, { size: 14, align: 'center', font: F.heavy, weight: 'normal' }); text(g, 'REDE 5', 579, 40, { size: 13, align: 'center', fill: '#12305c', max: 48 });
    };

    return {
        draw(g, t) {
            const cyc = 36, c = mod(t, cyc), weather = c > 21;
            if (!weather) {
                g.drawImage(wall, 0, 0);
                for (let i = 0; i < 4; i++) { const x = mod(t * 26 + i * 220, 880) - 160; g.fillStyle = hgrad(g, x, x + 150, 'rgba(150,215,255,0)', 'rgba(150,215,255,.16)', 'rgba(150,215,255,0)'); g.fillRect(x, 0, 150, 340); }
                const i = Math.floor(c / 7) % 3, k = mod(c, 7);
                picto(g, HEADS[i][2], t);
                anchor(g, t);
                g.drawImage(desk, 0, 0);
                text(g, 'JORNAL DA REDE', W / 2, 388, { size: 24, font: F.heavy, weight: 'normal', align: 'center', fill: 'rgba(190,220,255,.35)' });
                const s = easeOut(k / 0.5) * (1 - smooth(6.6, 7, k));
                g.save(); g.beginPath(); g.rect(36, 340, 568 * s, 76); g.clip();
                g.fillStyle = hgrad(g, 36, 220, '#e01b34', '#8f0d1f'); g.fillRect(36, 340, 214, 28);
                text(g, HEADS[i][0], 48, 361, { size: 20, font: F.cond, max: 190 });
                g.fillStyle = vgrad(g, 368, 412, '#ffffff', '#d5dfec'); g.fillRect(36, 368, 568, 42);
                text(g, HEADS[i][1], 48, 397, { size: 24, font: F.cond, fill: '#0c2348', max: 540 });
                g.restore();
            } else {
                const k = c - 21;
                g.drawImage(map, 0, 0);
                // Frente fria: linha com triângulos avançando do Sul.
                const fx = 200 + k * 7, fy = 420 - k * 5;
                g.save(); g.strokeStyle = '#1f5cff'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 12; i++) g.lineTo(fx + i * 12, fy - 60 + Math.pow(i / 12 - 0.4, 2) * 120); g.stroke();
                g.fillStyle = '#1f5cff'; for (let i = 0; i < 6; i++) { const u = i / 6 + 0.05, qx = fx + u * 144, qy = fy - 60 + Math.pow(u - 0.4, 2) * 120; poly(g, [qx, qy, qx + 14, qy + 2, qx + 6, qy - 13]); g.fill(); } g.restore();
                for (let i = 0; i < 6; i++) { const x = mod(i * 173 + t * 14, 860) - 110, y = 70 + (i * 71) % 330; g.fillStyle = 'rgba(255,255,255,.10)'; for (let j = 0; j < 4; j++) { ell(g, x + j * 26, y + Math.sin(j * 2 + i) * 9, 34 - j * 3, 16); g.fill(); } }
                CITIES.forEach(([n, lon, lat, max, ic, side], i) => {
                    const a = back01((k - 0.5 - i * 0.28) / 0.35); if (a <= 0) return;
                    const x = px(lon), y = py(lat);
                    g.save(); g.translate(x, y); g.scale(a, a); icon(g, ic, 0, -2, t);
                    g.font = `bold 15px ${F.cond}`; const w = Math.max(g.measureText(n).width, 40) + 44;
                    const lx = side > 0 ? 20 : side < 0 ? -20 - w : -w / 2; if (!side) g.translate(0, 28);
                    rr(g, lx, -13, w, 22, 4); g.fillStyle = 'rgba(6,28,66,.86)'; g.fill();
                    text(g, n, lx + 6, 4, { size: 15, font: F.cond }); text(g, max + '°', lx + w - 5, 4, { size: 16, font: F.cond, fill: '#ffd94a', align: 'right' });
                    g.restore();
                });
                rr(g, 452, 330, 156, 74, 6); g.fillStyle = 'rgba(6,28,66,.86)'; g.fill();
                text(g, 'AMANHÃ', 464, 350, { size: 13, fill: '#9fd4ff' }); text(g, 'Frente fria', 464, 371, { size: 18, font: F.cond }); text(g, 'chega ao Sudeste', 464, 392, { size: 18, font: F.cond, max: 136 });
                g.fillStyle = hgrad(g, 0, 330, '#c9152b', 'rgba(201,21,43,0)'); g.fillRect(0, 22, 340, 34);
                text(g, 'PREVISÃO DO TEMPO', 40, 47, { size: 24, font: F.heavy, weight: 'normal' });
                const wipe = smooth(0, 0.6, k); if (wipe < 1) { g.fillStyle = '#e8f2ff'; g.save(); g.transform(1, 0, -0.4, 1, 0, 0); g.fillRect(wipe * 1100 - 60, 0, 90, H); g.restore(); }
            }
            bug(g);
            g.fillStyle = '#071a38'; g.fillRect(0, 422, W, 32); g.fillStyle = '#e8b53a'; g.fillRect(0, 420, W, 3);
            g.font = `bold 18px ${F.sans}`; const tw = g.measureText(TICKER).width; g.textAlign = 'left';
            for (let x = -mod(t * 92, tw); x < W; x += tw) text(g, TICKER, x, 445, { size: 18 });
            g.fillStyle = '#c9152b'; g.fillRect(0, 422, 86, 32); const d = relogio.agora(); text(g, `${pad2(d.getHours())}:${pad2(d.getMinutes())}`, 48, 445, { size: 20, align: 'center' });
            g.fillStyle = '#020812'; g.fillRect(0, 454, W, 26);
            noise(g, 0.05, 'overlay');
        }
    };
}
function back01(v) { v = clamp(v); const u = v - 1; return v <= 0 ? 0 : 1 + 2.7 * u * u * u + 1.7 * u * u; }
