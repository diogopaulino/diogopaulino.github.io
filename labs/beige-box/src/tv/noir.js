/** Canal 13: "Sessão Coruja" — filme preto e branco com grão, riscos e legenda. */
import { W, H, F, TAU, clamp, ell, layer, makeCanvas, mod, noise, poly, rgrad, rng, rr, smooth, text, vgrad, hgrad } from './draw.js?v=1';

const SUBS = [[1, 3.6, 'Choveu a noite inteira naquela cidade.'], [4.2, 7, 'E ela ainda não tinha ligado.'], [9.5, 12.4, '— O senhor é o detetive Salgado?'], [12.8, 15.6, '— Depende de quem quer saber.'], [16.2, 19.4, '— Roubaram o meu modem. Só ouvi o chiado.'], [20.2, 23.4, 'Às 28.800 bits por segundo, ninguém foge.']];

export function noir() {
    const rnd = rng(48);
    const pic = makeCanvas(W, H), p = pic.getContext('2d');
    const city = layer(W, H, g => {
        g.fillStyle = vgrad(g, 0, 330, '#0b0c0d', '#2b2d2f', '#5a5d60'); g.fillRect(0, 0, W, H);
        for (let l = 0; l < 3; l++) { let x = -20; const v = [58, 38, 20][l]; while (x < W) { const w = 50 + rnd() * 60, h = 130 + rnd() * 130 - l * 14; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(x, 330 - h, w, h); if (rnd() < 0.3) g.fillRect(x + w / 2 - 2, 330 - h - 30, 4, 30); for (let yy = 330 - h + 12; yy < 312; yy += 17) for (let xx = x + 8; xx < x + w - 9; xx += 14) if (rnd() < 0.2 + l * 0.05) { const b = 130 + rnd() * 100 | 0; g.fillStyle = `rgba(${b},${b},${b},${0.4 + l * 0.2})`; g.fillRect(xx, yy, 6, 9); } x += w + rnd() * 14; } }
        // fachada do hotel à esquerda e rua molhada
        g.fillStyle = hgrad(g, 0, 190, '#0a0a0b', '#1c1d1f'); poly(g, [0, 0, 176, 40, 176, 334, 0, 380]); g.fill();
        for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const lit = (i * 4 + j) % 5 === 1; g.fillStyle = lit ? '#cfcfca' : '#050506'; g.fillRect(24 + i * 50, 64 + j * 66 - i * 0, 27, 40); g.fillStyle = '#111'; g.fillRect(36 + i * 50, 64 + j * 66, 3, 40); if (lit) for (let k = 0; k < 7; k++) g.fillRect(24 + i * 50, 66 + j * 66 + k * 5.6, 27, 2); }
        g.fillStyle = vgrad(g, 328, H, '#3a3c3e', '#17181a', '#060607'); g.fillRect(0, 332, W, 150);
        g.fillStyle = '#4c4e50'; poly(g, [0, 380, 176, 334, W, 334, W, 340, 180, 341, 0, 392]); g.fill();
    });
    const drops = Array.from({ length: 170 }, () => [rnd() * 760, rnd() * H, 0.6 + rnd() * 0.8]);
    const office = layer(W, H, g => {
        g.fillStyle = hgrad(g, 0, W, '#0c0c0d', '#2e2f30', '#111'); g.fillRect(0, 0, W, H);
        g.save(); g.transform(1, 0.14, 0, 1, 0, -40); for (let i = 0; i < 17; i++) { g.fillStyle = `rgba(225,225,218,${0.35 + 0.02 * i})`; g.fillRect(330, 60 + i * 17, 260, 8); } g.restore(); // luz da persiana na parede
        g.fillStyle = '#080809'; g.fillRect(0, 398, W, 90); g.fillStyle = '#2f3032'; g.fillRect(0, 394, W, 7);
    });

    function detective(g, x, y, s, t, look) {
        g.save(); g.translate(x, y); g.scale(s, s);
        const coat = hgrad(g, -70, 74, '#141415', '#3d3f41', '#77797a', '#2a2b2c');
        g.fillStyle = coat; g.beginPath(); g.moveTo(-26, -196); g.bezierCurveTo(-70, -186, -78, -160, -82, -20); g.lineTo(-74, 90); g.lineTo(76, 90); g.lineTo(82, -20); g.bezierCurveTo(78, -160, 68, -186, 26, -196); g.closePath(); g.fill();
        g.fillStyle = '#1b1c1d'; poly(g, [-26, -196, 0, -120, -30, -96, -48, -178]); g.fill(); g.fillStyle = '#a4a6a7'; poly(g, [26, -196, 2, -120, 30, -96, 48, -178]); g.fill();
        g.fillStyle = '#e4e4df'; poly(g, [-13, -190, 13, -190, 1, -128]); g.fill(); g.fillStyle = '#0c0c0d'; poly(g, [-5, -182, 6, -182, 3, -132, -1, -132]); g.fill();
        g.strokeStyle = 'rgba(5,5,6,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-54, -150); g.quadraticCurveTo(-46, -80, -56, -6); g.moveTo(56, -150); g.quadraticCurveTo(48, -80, 58, -6); g.stroke();
        g.fillStyle = '#4a4c4d'; rr(g, -80, -42, 160, 17, 4); g.fill(); g.strokeStyle = '#c9c9c4'; g.lineWidth = 2.6; g.strokeRect(-9, -44, 21, 20);
        // cabeça em três quartos: metade na sombra da aba
        g.fillStyle = '#8f8f8b'; g.fillRect(-13, -212, 27, 24);
        g.fillStyle = hgrad(g, -30, 32, '#2a2a2a', '#8a8a86', '#dcdcd6', '#a9a9a4'); g.beginPath(); g.moveTo(-28, -264); g.lineTo(30, -264); g.quadraticCurveTo(35, -246, 40, -238); g.quadraticCurveTo(36, -232, 32, -232); g.quadraticCurveTo(34, -210, 20, -200); g.quadraticCurveTo(2, -194, -14, -206); g.quadraticCurveTo(-28, -222, -28, -264); g.fill();
        g.fillStyle = 'rgba(8,8,9,.8)'; g.beginPath(); g.moveTo(-32, -270); g.lineTo(36, -270); g.lineTo(38, -246); g.quadraticCurveTo(4, -236, -30, -248); g.fill();
        g.fillStyle = '#e9e9e4'; ell(g, 16 + look, -249, 4, 1.7); g.fill(); g.strokeStyle = '#2c2c2c'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(12, -216); g.lineTo(28, -218); g.stroke();
        // chapéu
        g.fillStyle = hgrad(g, -44, 44, '#0e0e0f', '#434547', '#6b6d6e', '#232425'); g.beginPath(); g.moveTo(-30, -266); g.bezierCurveTo(-36, -312, -14, -318, 0, -308); g.bezierCurveTo(14, -320, 36, -310, 31, -266); g.closePath(); g.fill(); g.fillStyle = '#0a0a0b'; g.fillRect(-31, -276, 62, 11);
        g.fillStyle = hgrad(g, -56, 60, '#0c0c0d', '#3a3c3e', '#7d7f80'); g.beginPath(); g.moveTo(-54, -258); g.quadraticCurveTo(0, -284, 58, -262); g.quadraticCurveTo(8, -248, -54, -258); g.fill();
        // cigarro
        g.strokeStyle = '#ededE8'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(27, -217); g.lineTo(47, -212); g.stroke(); const ember = 0.5 + 0.5 * Math.sin(t * 1.4); g.fillStyle = `rgba(255,255,250,${0.5 + ember * 0.5})`; ell(g, 48, -212, 2.4 + ember); g.fill();
        g.restore();
        for (let i = 0; i < 12; i++) { const u = mod(t * 0.17 + i / 12, 1); g.globalAlpha = 0.17 * (1 - u) * clamp(u * 8); g.fillStyle = '#eee'; ell(g, x + (48 + Math.sin(t * 0.8 + u * 7) * 22 * u + u * 24) * s, y + (-216 - u * 170) * s, (4 + u * 25) * s, (5 + u * 20) * s); g.fill(); } g.globalAlpha = 1;
    }
    function lady(g, x, y, s, t) {
        g.save(); g.translate(x, y); g.scale(s, s);
        g.fillStyle = hgrad(g, -60, 60, '#dcdcd6', '#8f918f', '#1a1a1b'); g.beginPath(); g.moveTo(-14, -190); g.bezierCurveTo(-60, -184, -54, -120, -42, -80); g.quadraticCurveTo(-64, 0, -58, 90); g.lineTo(58, 90); g.quadraticCurveTo(62, 0, 38, -80); g.bezierCurveTo(52, -130, 52, -184, 14, -190); g.quadraticCurveTo(0, -160, -14, -190); g.fill();
        g.strokeStyle = 'rgba(20,20,21,.8)'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(-40, -152); g.quadraticCurveTo(-34, -96, -12, -58); g.stroke();
        g.strokeStyle = '#d5d5cf'; g.lineWidth = 13; g.beginPath(); g.moveTo(-50, -150); g.quadraticCurveTo(-58, -92, -14, -50); g.stroke(); g.fillStyle = '#0c0c0d'; rr(g, -34, -58, 46, 25, 6); g.fill();
        g.translate(0, 13); g.fillStyle = hgrad(g, -20, 24, '#efefe9', '#b9b9b3', '#3c3c3c'); g.beginPath(); g.moveTo(-12, -214); g.lineTo(14, -214); g.quadraticCurveTo(13, -196, 26, -192); g.lineTo(-24, -192); g.quadraticCurveTo(-11, -196, -12, -214); g.fill(); g.beginPath(); g.moveTo(-26, -248); g.quadraticCurveTo(-34, -236, -27, -232); g.quadraticCurveTo(-26, -208, -6, -202); g.quadraticCurveTo(24, -206, 24, -246); g.quadraticCurveTo(10, -282, -26, -248); g.fill();
        g.fillStyle = hgrad(g, -34, 44, '#8c8c88', '#3a3a3a', '#0d0d0e'); g.beginPath(); g.moveTo(-24, -262); g.bezierCurveTo(-8, -292, 46, -282, 42, -236); g.bezierCurveTo(50, -210, 40, -190, 24, -186); g.bezierCurveTo(14, -204, 26, -226, 10, -250); g.bezierCurveTo(-4, -262, -16, -258, -24, -262); g.fill();
        g.fillStyle = '#0b0b0c'; g.beginPath(); g.ellipse(4, -274, 42, 10, -0.16, 0, TAU); g.fill(); g.fillRect(-14, -296, 40, 20);
        g.strokeStyle = '#111'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-23, -240); g.lineTo(-12, -239); g.stroke(); g.fillStyle = '#222'; ell(g, -21, -219 + Math.abs(Math.sin(t * 9)) * (mod(t, 25) > 9 && mod(t, 25) < 12 || mod(t, 25) > 16 && mod(t, 25) < 19 ? 1.6 : 0), 5, 2.6); g.fill();
        g.restore();
    }
    const street = (g, t) => {
        g.drawImage(city, 0, 0);
        // letreiro HOTEL piscando
        const on = Math.sin(t * 7) + Math.sin(t * 3.1) > -1.1; g.fillStyle = on ? '#f4f4ef' : '#4a4a4a'; 'HOTEL'.split('').forEach((c, i) => text(g, c, 200, 96 + i * 32, { size: 30, font: F.heavy, weight: 'normal', align: 'center', fill: on ? '#f8f8f2' : '#3d3d3d' }));
        g.strokeStyle = on ? '#cfcfca' : '#333'; g.lineWidth = 3; g.strokeRect(182, 64, 37, 172); if (on) { g.fillStyle = rgrad(g, 200, 150, 10, 150, 'rgba(255,255,250,.28)', 'rgba(255,255,250,0)'); g.fillRect(50, 0, 300, 300); }
        // carro cruzando ao fundo
        const cx = mod(t * 150, 1500) - 300; if (cx < W + 260) {
            g.fillStyle = hgrad(g, cx + 100, cx + 480, 'rgba(250,250,240,.5)', 'rgba(250,250,240,0)'); poly(g, [cx + 104, 344, cx + 480, 316, cx + 480, 396, cx + 104, 356]); g.fill();
            g.fillStyle = '#0a0a0b'; g.beginPath(); g.moveTo(cx - 104, 368); g.quadraticCurveTo(cx - 112, 334, cx - 60, 332); g.quadraticCurveTo(cx - 36, 298, cx + 2, 298); g.quadraticCurveTo(cx + 34, 300, cx + 44, 330); g.quadraticCurveTo(cx + 108, 334, cx + 106, 368); g.closePath(); g.fill(); g.fillStyle = '#6f7172'; poly(g, [cx - 44, 330, cx - 26, 306, cx - 2, 305, cx - 2, 330]); g.fill(); poly(g, [cx + 5, 330, cx + 5, 305, cx + 20, 308, cx + 33, 330]); g.fill();
            for (const wx of [-62, 60]) { g.fillStyle = '#020202'; ell(g, cx + wx, 368, 18); g.fill(); g.fillStyle = '#9b9b98'; ell(g, cx + wx, 368, 8); g.fill(); } g.fillStyle = '#fffff6'; ell(g, cx + 103, 349, 6, 8); g.fill(); g.fillStyle = 'rgba(255,255,240,.35)'; ell(g, cx + 103, 349, 22); g.fill();
        }
        // poste, cone de luz e reflexo
        g.fillStyle = rgrad(g, 470, 118, 6, 330, 'rgba(255,255,245,.62)', 'rgba(255,255,245,.12)', 'rgba(255,255,245,0)'); poly(g, [452, 112, 488, 112, 640, 440, 310, 440]); g.fill(); g.fillStyle = 'rgba(240,240,232,.25)'; ell(g, 472, 420, 150, 26); g.fill();
        g.fillStyle = '#060607'; g.fillRect(546, 90, 9, 330); g.beginPath(); g.lineWidth = 7; g.strokeStyle = '#060607'; g.moveTo(550, 94); g.quadraticCurveTo(540, 74, 474, 94); g.stroke(); poly(g, [450, 112, 460, 94, 482, 94, 492, 112]); g.fill(); g.fillStyle = '#fffff8'; ell(g, 471, 113, 17, 5); g.fill();
        for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(255,255,245,${0.16 - i * 0.014})`; const w = 18 + 26 * Math.abs(Math.sin(i * 2 + t * 3)); g.fillRect(471 - w / 2, 430 + i * 6, w, 3); }
        detective(g, 404, 402, 0.94, t, Math.sin(t * 0.5) * 3);
        g.strokeStyle = 'rgba(235,235,230,.42)'; g.lineWidth = 1.3; g.beginPath(); for (const [x, y, v] of drops) { const yy = mod(y + t * 760 * v, H + 40) - 20, xx = mod(x - t * 130 * v, 760) - 60; g.moveTo(xx, yy); g.lineTo(xx - 5 * v, yy + 24 * v); } g.stroke();
        g.strokeStyle = 'rgba(230,230,225,.4)'; for (let i = 0; i < 16; i++) { const u = mod(t * 2.2 + i * 0.37, 1), s = Math.floor(t * 2.2 + i * 0.37); ell(g, (i * 97 + s * 53) % W, 396 + (i * 31 + s * 17) % 66, u * 11, u * 3); g.globalAlpha = 1 - u; g.stroke(); } g.globalAlpha = 1;
    };
    const inside = (g, t) => {
        g.drawImage(office, 0, 0);
        const fan = t * 2.2; g.save(); g.translate(150, 66); g.scale(1, 0.24); g.fillStyle = 'rgba(0,0,0,.75)'; for (let i = 0; i < 4; i++) { g.save(); g.rotate(fan + i * TAU / 4); rr(g, 8, -14, 122, 28, 10); g.fill(); g.restore(); } g.restore(); g.fillStyle = '#050505'; g.fillRect(146, 0, 8, 62);
        lady(g, 452, 402, 1.12, t); detective(g, 196, 420, 1.12, t, 3);
        g.save(); g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(20,20,22,.42)'; g.save(); g.transform(1, 0.14, 0, 1, 0, 0); g.fillRect(60, 30 + i * 30, 300, 13); g.restore(); } g.restore();
        g.fillStyle = '#101011'; g.fillRect(0, 396, W, 90); g.fillStyle = '#5a5b5c'; g.fillRect(0, 394, W, 4);
        // telefone de disco e abajur
        g.fillStyle = '#020203'; g.beginPath(); g.moveTo(286, 396); g.quadraticCurveTo(292, 362, 316, 360); g.lineTo(346, 360); g.quadraticCurveTo(370, 362, 376, 396); g.fill(); g.lineWidth = 11; g.lineCap = 'round'; g.strokeStyle = '#020203'; g.beginPath(); g.moveTo(290, 356); g.quadraticCurveTo(331, 338, 372, 356); g.stroke(); g.fillStyle = '#8f8f8c'; ell(g, 331, 378, 13); g.fill(); g.fillStyle = '#050505'; ell(g, 331, 378, 5); g.fill(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(296, 350); g.quadraticCurveTo(331, 335, 366, 350); g.stroke();
    };
    let scratchX = 200;
    return {
        draw(g, t) {
            const c = mod(t, 25), a = c < 9, dark = Math.min(smooth(0, 0.7, c), 1 - smooth(24.3, 25, c)) * Math.min(1, Math.abs(c - 9) / 0.5);
            (a ? street : inside)(p, t);
            // Trepidação da janela do projetor + cintilação da lâmpada.
            const jy = (Math.random() < 0.08 ? 3 : 0) + (Math.random() - 0.5) * 1.6, fl = 0.92 + Math.random() * 0.08;
            g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = fl * dark; g.drawImage(pic, 0, 0, W, H, (Math.random() - 0.5) * 1.4, jy, W, H);
            // Segunda exposição em `screen`: puxa os meios-tons, como cópia velha de película.
            g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.5 * fl * dark; g.drawImage(pic, 0, jy); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
            g.fillStyle = rgrad(g, W / 2, H / 2, 190, 430, 'rgba(0,0,0,0)', 'rgba(0,0,0,.62)'); g.fillRect(0, 0, W, H);
            noise(g, 0.2, 'overlay', 1.2);
            if (Math.random() < 0.06) scratchX = Math.random() * W; scratchX += (Math.random() - 0.5) * 5; g.fillStyle = 'rgba(255,255,255,.24)'; if (mod(t, 5) < 2.6) g.fillRect(scratchX, 0, 1.3, H);
            for (let i = 0; i < 3; i++) if (Math.random() < 0.4) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.7)'; ell(g, Math.random() * W, Math.random() * H, 1 + Math.random() * 2.6, 1 + Math.random() * 1.5, Math.random() * 3); g.fill(); }
            if (c > 21 && c < 21.25) { g.fillStyle = '#fff'; ell(g, 586, 44, 11); g.fill(); } // marca de troca de rolo
            for (const [s, e, str] of SUBS) if (c > s && c < e) text(g, str, W / 2, 440, { size: 25, align: 'center', fill: '#f6ee9a', stroke: 'rgba(0,0,0,.9)', lw: 5, weight: 'bold', max: 580 });
            text(g, 'SESSÃO CORUJA', 40, 44, { size: 15, font: F.cond, fill: 'rgba(255,255,255,.5)' });
        }
    };
}
