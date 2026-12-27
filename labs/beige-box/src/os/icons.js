/** Ícones vetoriais (grade de 32 un.), cursores, emoticons e retratos. */
import { blob, font, grad, hgrad, makeCanvas, path, rgrad, rrect, seeded, vgrad } from './gfx.js?v=1';

const doc = (c, tint = '#fff') => {
    path(c, 'M7 2.5H20L26 8.5V29.5H7Z', grad(c, 7, 2, 26, 30, '#fff', tint), '#7d8794', 1);
    path(c, 'M20 2.5V8.5H26Z', '#d6dfeb', '#7d8794', 1);
};
const lines = (c, x, y, n, w, color = '#9fb0c8') => {
    c.fillStyle = color;
    for (let i = 0; i < n; i++) c.fillRect(x, y + i * 3, i === n - 1 ? w * 0.6 : w, 1.2);
};
const folder = (c) => {
    path(c, 'M2 8Q2 6.5 3.5 6.5H11L13.5 9.5H27Q28.5 9.5 28.5 11V25H2Z', vgrad(c, 6, 25, '#f6d365', '#d79f22'), '#a8780f', 1);
    path(c, 'M2 26.5L4.6 13.5Q4.9 12.3 6.2 12.3H29.4Q30.9 12.3 30.5 13.8L28 25.4Q27.7 26.8 26.2 26.8H3Q2 26.8 2 26.5Z', vgrad(c, 12, 27, '#fff3b8', '#ffe07a', '#f3bd3c'), '#b8860f', 1);
    path(c, 'M6 14H29', null, 'rgba(255,255,255,.8)', 1);
};
const monitor = (c, x, y, s, screen = ['#8fd0ff', '#2a6fd6', '#123d94']) => {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    rrect(c, 0, 0, 24, 19, 2.5, vgrad(c, 0, 19, '#f7f4ea', '#cfc9b6'), '#8b8571');
    rrect(c, 2.5, 2.5, 19, 13.5, 1, grad(c, 3, 3, 20, 16, ...screen), '#4d5a72');
    path(c, 'M3.5 3.5H15L8 12H3.5Z', 'rgba(255,255,255,.28)');
    path(c, 'M8 19H16L17.5 22.5H6.5Z', vgrad(c, 19, 23, '#d8d2bf', '#a9a28c'), '#8b8571', 0.8);
    c.restore();
};
const disc = (c, x, y, r, tint = '#cfe0f5') => {
    blob(c, x, y, r, r, grad(c, x - r, y - r, x + r, y + r, '#fff', tint, '#f5f0ff', '#a9bcd6'), '#74849c', 0.9);
    c.save();
    c.beginPath();
    c.arc(x, y, r - 0.6, 0, 7);
    c.clip();
    for (const [a, k] of [[-0.9, 'rgba(120,255,190,.55)'], [-0.6, 'rgba(255,230,110,.5)'], [-0.3, 'rgba(255,130,180,.45)'], [2.2, 'rgba(120,190,255,.6)'], [2.5, 'rgba(180,130,255,.45)']]) {
        c.fillStyle = k;
        c.beginPath();
        c.moveTo(x, y);
        c.arc(x, y, r, a, a + 0.3);
        c.fill();
    }
    c.restore();
    blob(c, x, y, r * 0.34, r * 0.34, '#e9eef6', '#8f9db3', 0.7);
    blob(c, x, y, r * 0.15, r * 0.15, '#5d6b80');
};
const arrow = (c, x, y, s, a, b, st) => {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    path(c, 'M-3 -8H3V0H8L0 9L-8 0H-3Z', vgrad(c, -8, 9, a, b), st, 1);
    c.restore();
};
const badge = (c, a, b, st, glyph) => {
    blob(c, 16, 16, 13.5, 13.5, rgrad(c, 12, 9, 22, a, b), st, 1.2);
    blob(c, 13, 8.5, 8, 4.5, 'rgba(255,255,255,.35)');
    glyph(c);
};
const glyphText = (s, color = '#fff', size = 20) => (c) => {
    c.font = font(size, true, false, 'Georgia, "DejaVu Serif", serif');
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillStyle = color;
    c.fillText(s, 16, 16 + size * 0.36);
};
const shield = (c, a, b, x = 0, y = 0, s = 1) => {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    path(c, 'M16 2.5Q21 6 28 6.2Q29 21 16 29.8Q3 21 4 6.2Q11 6 16 2.5Z', grad(c, 6, 4, 26, 28, a, b), 'rgba(20,40,20,.7)', 1.2);
    path(c, 'M16 5Q20 7.7 25.8 8.2Q26 19 16 26.6Z', 'rgba(255,255,255,.22)');
    c.restore();
};
const person = (c, x, y, s, shirt, skin = '#f3c9a0', hair = '#5b3517') => {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    path(c, 'M-9 12Q-9 2 0 2Q9 2 9 12Z', vgrad(c, 2, 12, shirt[0], shirt[1]), 'rgba(0,0,0,.45)', 0.9);
    blob(c, 0, -4, 5.6, 6.2, rgrad(c, -2, -6, 9, '#ffe9d0', skin), 'rgba(80,40,10,.6)', 0.8);
    path(c, 'M-5.8 -4Q-6.4 -11 0 -11Q6.4 -11 5.8 -4Q4 -7.4 0 -7.4Q-4 -7.4 -5.8 -4Z', hair);
    c.restore();
};

const DRAW = {
    pc(c) {
        monitor(c, 4, 1.5, 1);
        rrect(c, 3, 24.5, 26, 5.5, 1.2, vgrad(c, 24, 30, '#f7f4ea', '#c4bda8'), '#8b8571');
        c.fillStyle = '#8d8773';
        for (let i = 0; i < 9; i++) c.fillRect(5 + i * 2.5, 26, 1.7, 1);
        for (let i = 0; i < 9; i++) c.fillRect(5 + i * 2.5, 28, 1.7, 1);
    },
    folder,
    docs(c) {
        folder(c);
        c.save();
        c.translate(11, 12);
        c.scale(0.58, 0.58);
        doc(c);
        lines(c, 10, 13, 5, 12);
        c.restore();
    },
    music(c) {
        folder(c);
        path(c, 'M16 24.5V15.5L25 13.5V22.5', null, '#174a9c', 2);
        blob(c, 13.8, 24.7, 2.7, 2.1, '#2f7ae0', '#174a9c', 0.8);
        blob(c, 22.8, 22.7, 2.7, 2.1, '#2f7ae0', '#174a9c', 0.8);
    },
    photos(c) {
        folder(c);
        c.save();
        c.translate(11, 14);
        c.rotate(-0.08);
        rrect(c, 0, 0, 16, 12, 0.5, '#fff', '#7a8494');
        rrect(c, 1.5, 1.5, 13, 9, 0, vgrad(c, 1, 11, '#8fd0ff', '#e7f6ff'));
        path(c, 'M1.5 10.5L6 5.5L9 8.5L11 6.5L14.5 10.5Z', '#3c9b45');
        blob(c, 11.5, 3.8, 1.4, 1.4, '#ffd23c');
        c.restore();
    },
    trash(c, full) {
        if (full) {
            path(c, 'M9 9L12 2L17 7L21 1.5L24 9Z', '#fff', '#8d99aa', 0.8);
            path(c, 'M12 2L14 8M21 1.5L19 8', null, '#b9c3d0', 0.8);
        }
        path(c, 'M6 9H27L24.5 29Q16.5 31 8.5 29Z', hgrad(c, 6, 27, 'rgba(235,245,250,.96)', 'rgba(170,200,214,.92)', 'rgba(240,250,252,.96)'), '#5f7f8f', 1.1);
        blob(c, 16.5, 9, 10.6, 2.5, full ? '#dfe9ee' : 'rgba(110,140,155,.55)', '#5f7f8f', 1.1);
        path(c, 'M10 12.5L11.5 27M23 12.5L21.5 27', null, 'rgba(95,127,143,.5)', 0.9);
        path(c, 'M16.5 14L19.4 18.6H17.8L19.3 21M13.6 18.6L16.5 14M12.2 21.4L13.6 18.6M12.2 21.4L14 24.6H19L20.6 21.6', null, '#2c9a3d', 1.6);
    },
    trashFull(c) {
        DRAW.trash(c, true);
    },
    globe(c) {
        blob(c, 16, 16, 11, 11, rgrad(c, 12, 11, 15, '#c9ecff', '#3f9bf0', '#0e46a8'), '#0b3580', 1);
        c.save();
        c.beginPath();
        c.arc(16, 16, 10.6, 0, 7);
        c.clip();
        path(c, 'M8 7Q13 4 17 7Q18 10 14 11Q15 15 11 17Q8 14 5 14Q5 9 8 7Z', '#6fcf5b', '#2f8a34', 0.6);
        path(c, 'M20 13Q26 12 27 17Q26 23 21 25Q18 21 20 19Q17 16 20 13Z', '#6fcf5b', '#2f8a34', 0.6);
        c.restore();
        c.strokeStyle = '#ff9a1f';
        c.lineWidth = 2.6;
        c.beginPath();
        c.ellipse(16, 16, 15, 5.4, -0.45, 0.25, Math.PI * 1.13);
        c.stroke();
        blob(c, 28.6, 11.2, 2.4, 2.4, rgrad(c, 28, 10, 3, '#fff4c9', '#ff8a00'), '#b85a00', 0.7);
        blob(c, 12, 10, 5, 3, 'rgba(255,255,255,.35)');
    },
    papo(c) {
        path(c, 'M3 13Q3 4 14 4Q25 4 25 12.5Q25 21 14 21Q12 21 10 20.6L4.5 24.5L6 18.6Q3 16.5 3 13Z', vgrad(c, 4, 24, '#b9f27c', '#3fae2a'), '#23701a', 1.1);
        path(c, 'M12 20Q12 13 21 13Q30 13 30 20Q30 24.4 27 26L28.6 30L23.4 27Q22.4 27.2 21 27.2Q12 27.2 12 20Z', vgrad(c, 13, 30, '#a9dcff', '#2a7ce0'), '#154a99', 1.1);
        blob(c, 9.5, 11.5, 1.3, 1.9, '#174d10');
        blob(c, 14.5, 11, 1.3, 1.9, '#174d10');
        blob(c, 18.3, 18.6, 1.2, 1.7, '#fff');
        blob(c, 23.7, 18.6, 1.2, 1.7, '#fff');
        path(c, 'M17.6 21.5Q21 25 24.6 21.5', null, '#fff', 1.4);
        blob(c, 13, 7, 8, 2, 'rgba(255,255,255,.4)');
    },
    lhamp(c) {
        rrect(c, 2, 2, 28, 28, 6, grad(c, 2, 2, 30, 30, '#6b7390', '#23273a', '#0d0f18'), '#05060a');
        path(c, 'M12.5 27V18Q9 17 9.4 13.4L10.8 9.6L10 4.6Q12.4 4.6 13.4 8L15.6 8L16.6 4.6Q18.4 5.6 18 9.4Q22.6 11.4 23.4 14Q23.6 16.6 20.4 17Q18.8 17.2 18.6 19V27Z', vgrad(c, 4, 27, '#fff7e2', '#e2c290'), '#7c5a28', 0.9);
        blob(c, 15.6, 11.6, 1.1, 1.3, '#2c1a08');
        blob(c, 22, 14, 0.8, 0.6, '#6b4418');
        path(c, 'M11.2 13Q9 5 14.4 6.6', null, '#ff8a1f', 2.2);
        rrect(c, 9.4, 10.6, 3.6, 5.2, 1.4, vgrad(c, 10, 16, '#ffb84a', '#d95d00'), '#7a3400', 0.8);
        c.fillStyle = '#58f07a';
        [5, 9, 6, 3].forEach((h, i) => c.fillRect(21 + i * 2, 27 - h, 1.4, h));
    },
    baixa(c) {
        path(c, 'M3 20H9V25H23V20H29V30H3Z', vgrad(c, 20, 30, '#7fa6d8', '#2b5597'), '#1b3a6d', 1.1);
        arrow(c, 14, 12, 1.25, '#c8f58e', '#2f9a1f', '#1c6212');
        blob(c, 25, 8, 5.6, 5.6, rgrad(c, 23, 6, 8, '#ffd27a', '#ef7d00'), '#9a4a00', 1);
        path(c, 'M25 4.8V11.2M21.8 8H28.2', null, '#fff', 2);
    },
    paint(c) {
        path(c, 'M15 5Q28 5 28.5 15Q28.6 20 23 20Q19.5 20 20.5 23.5Q21 27.5 15.5 27.5Q3 26.5 3 16.5Q3.4 5.4 15 5Z', grad(c, 5, 5, 27, 27, '#f9d9a4', '#c98d43'), '#7b4e1b', 1.1);
        [[9, 13, '#e33434'], [14, 9, '#f6c522'], [20.5, 9.8, '#35a93d'], [24.4, 14.6, '#2d74dd'], [8.4, 19.6, '#8d3fc0']].forEach(([x, y, k]) => blob(c, x, y, 2.3, 2, k, 'rgba(0,0,0,.35)', 0.7));
        blob(c, 14.6, 21.8, 2.2, 1.9, '#fff', '#7b4e1b', 0.8);
        path(c, 'M30 2L20 14.6L17.4 12.8Z', vgrad(c, 2, 15, '#ffd96b', '#d57a10'), '#7a4300', 0.8);
        path(c, 'M20 14.6L17.4 12.8Q14.6 14 14.4 18Q18.6 17.6 20 14.6Z', '#3b63c9', '#1c3172', 0.7);
    },
    mines(c) {
        c.strokeStyle = '#15171c';
        c.lineWidth = 2.6;
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            c.beginPath();
            c.moveTo(16, 17);
            c.lineTo(16 + Math.cos(a) * 13.5, 17 + Math.sin(a) * 13.5);
            c.stroke();
        }
        blob(c, 16, 17, 9.6, 9.6, rgrad(c, 12.5, 13, 14, '#9aa3b4', '#30343e', '#08090c'), '#000', 1);
        blob(c, 12.8, 13, 2.5, 1.9, 'rgba(255,255,255,.9)');
        path(c, 'M22 1V11M22 1.5L30 4.6L22 7.6Z', '#ea2b2b', '#7c1010', 1.2);
    },
    cards(c) {
        const card = (x, y, a, suit, red) => {
            c.save();
            c.translate(x, y);
            c.rotate(a);
            rrect(c, -7, -10, 14, 20, 1.8, '#fff', '#5d6573', 0.9);
            c.fillStyle = red ? '#d3212b' : '#14161c';
            c.font = font(12, false);
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(suit, 0, 1);
            c.restore();
        };
        card(10, 18, -0.42, '♣', false);
        card(16, 16, 0, '♥', true);
        card(22.4, 18, 0.42, '♠', false);
    },
    burner(c) {
        disc(c, 14, 18, 11.6);
        path(c, 'M23 30Q15 29 16 21.6Q17 18 20 15.6Q19.6 18.6 21.4 19.2Q21 13 25.4 9Q25 13.4 28 16.4Q31.4 20.6 29.8 25.2Q28 29.6 23 30Z', vgrad(c, 9, 30, '#ffe45c', '#ff9417', '#e23a0d'), '#9b2400', 0.9);
        path(c, 'M23 28.6Q19.4 27.6 20.4 24Q22 21.6 23.4 20.4Q24 23 26 24Q27 28 23 28.6Z', '#fff3a8');
    },
    defrag(c) {
        const cube = (x, y, a, b, d) => {
            path(c, `M${x} ${y}l6 -3l6 3l-6 3Z`, a, 'rgba(0,0,0,.4)', 0.7);
            path(c, `M${x} ${y}v7l6 3v-7Z`, b, 'rgba(0,0,0,.4)', 0.7);
            path(c, `M${x + 12} ${y}v7l-6 3v-7Z`, d, 'rgba(0,0,0,.4)', 0.7);
        };
        cube(3, 19, '#9cc6ff', '#4a86e0', '#2857ab');
        cube(17, 19, '#ffb0a6', '#e65546', '#a82c20');
        cube(10, 15, '#c4f0a4', '#6cc241', '#3f8a1f');
        cube(10, 6, '#ffe79a', '#f3bb2f', '#bb8408');
    },
    notepad(c) {
        rrect(c, 5, 4, 20, 25, 1.5, grad(c, 5, 4, 25, 29, '#fff', '#dfeaf8'), '#5b6f8d');
        rrect(c, 5, 4, 20, 4.6, 1, vgrad(c, 4, 9, '#6fb1ff', '#2765c0'), '#1f4c91');
        lines(c, 8, 12, 5, 14);
        c.fillStyle = '#f2f6fb';
        for (let i = 0; i < 6; i++) blob(c, 7.6 + i * 3, 4, 0.9, 1.6, '#f2f6fb', '#5b6f8d', 0.6);
        path(c, 'M29.6 12.4L19 25.4L16.4 27.4L17 24L27.4 10.8Z', grad(c, 17, 12, 29, 26, '#ffd65c', '#e58a12'), '#8a4b00', 0.8);
    },
    txt(c) {
        doc(c);
        lines(c, 10, 12, 5, 13);
    },
    rich(c) {
        doc(c, '#e8f0ff');
        c.font = font(12, true, false, 'Georgia, "DejaVu Serif", serif');
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        c.fillStyle = '#1b4fae';
        c.fillText('A', 9.5, 17.5);
        lines(c, 18, 13, 2, 6);
        lines(c, 10, 20.5, 3, 13);
    },
    mp3(c) {
        doc(c, '#e5efff');
        path(c, 'M13 23.5V13.5L21.5 11.5V21.5', null, '#174a9c', 1.9);
        blob(c, 11, 23.6, 2.7, 2.1, '#2f7ae0', '#174a9c', 0.8);
        blob(c, 19.5, 21.6, 2.7, 2.1, '#2f7ae0', '#174a9c', 0.8);
    },
    img(c) {
        doc(c);
        rrect(c, 9.5, 11, 14, 12, 0, vgrad(c, 11, 23, '#7cc4ff', '#e7f7ff'), '#5b6f8d', 0.8);
        path(c, 'M9.8 22.6L14.4 17L17.5 20L19.6 18L23.2 22.6Z', '#3c9b45');
        blob(c, 20.4, 14, 1.5, 1.5, '#ffd23c');
    },
    exe(c) {
        rrect(c, 3, 5, 26, 22, 2, '#f4f7fc', '#3d5f9b');
        rrect(c, 3, 5, 26, 5.5, [2, 2, 0, 0], vgrad(c, 5, 10, '#5fa4ff', '#1a53c4'), '#1a3f86');
        c.fillStyle = '#fff';
        c.fillRect(24, 7, 2.6, 2);
        c.fillRect(20, 7, 2.6, 2);
        blob(c, 16, 18.6, 5, 5, null, '#6d87b6', 2.6);
        c.strokeStyle = '#6d87b6';
        c.lineWidth = 2.2;
        for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 4;
            c.beginPath();
            c.moveTo(16 + Math.cos(a) * 5, 18.6 + Math.sin(a) * 5);
            c.lineTo(16 + Math.cos(a) * 7.4, 18.6 + Math.sin(a) * 7.4);
            c.moveTo(16 - Math.cos(a) * 5, 18.6 - Math.sin(a) * 5);
            c.lineTo(16 - Math.cos(a) * 7.4, 18.6 - Math.sin(a) * 7.4);
            c.stroke();
        }
    },
    viewer(c) {
        c.save();
        c.rotate(-0.06);
        rrect(c, 2, 5, 22, 18, 0.8, '#fff', '#66758c');
        rrect(c, 4, 7, 18, 14, 0, vgrad(c, 7, 21, '#6db9ff', '#d8f0ff', '#ffe9b0'));
        path(c, 'M4 21L10 13L14 17L17 14.4L22 21Z', '#3c9b45');
        blob(c, 18, 10.4, 1.9, 1.9, '#ffd23c');
        c.restore();
        path(c, 'M23.4 24.4L29 30', null, '#8a5a20', 3.4);
        blob(c, 20.4, 21, 5.4, 5.4, 'rgba(205,232,255,.72)', '#4d5f79', 1.8);
    },
    panel(c) {
        rrect(c, 3, 5, 26, 22, 2, vgrad(c, 5, 27, '#eef4ff', '#a9c2ea'), '#3d5f9b');
        [[9, 11], [16, 19], [23, 14]].forEach(([x, y], i) => {
            rrect(c, x - 1, 8.5, 2, 15, 1, '#fff', '#5a76a8', 0.7);
            rrect(c, x - 3, y, 6, 4, 1.4, ['#ff9a3c', '#58b947', '#3c7de8'][i], 'rgba(0,0,0,.5)', 0.8);
        });
    },
    prompt(c) {
        rrect(c, 2, 5, 28, 22, 2, '#0a0b0d', '#6d7683', 1.2);
        rrect(c, 2, 5, 28, 5, [2, 2, 0, 0], vgrad(c, 5, 10, '#5fa4ff', '#1a53c4'));
        c.font = font(8.5, true, false, '"DejaVu Sans Mono", monospace');
        c.fillStyle = '#e8ecef';
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        c.fillText('C:\\_', 5, 20);
    },
    broom(c) {
        monitor(c, 1, 3, 0.85);
        path(c, 'M30 2L20.6 15.6', null, '#a5672a', 2.6);
        path(c, 'M17.6 13.6L24 18Q23.4 26 15 30.4Q13.6 27 10.4 26Q15.4 21.6 17.6 13.6Z', grad(c, 12, 14, 22, 30, '#ffe48c', '#dc9a1c'), '#8b5a08', 1);
        path(c, 'M16.4 18.4L22.6 22.4', null, '#c43b2c', 1.8);
    },
    shield(c) {
        shield(c, '#ffe66b', '#e79a10');
        path(c, 'M10 15.4L14.6 20.6L23 10.4', null, '#2a6b1d', 3.4);
    },
    shieldBad(c) {
        shield(c, '#ff8a78', '#c1160e');
        path(c, 'M11 11L21 21M21 11L11 21', null, '#fff', 3.2);
    },
    maze(c) {
        rrect(c, 2, 2, 28, 28, 4, grad(c, 2, 2, 30, 30, '#6d2b1b', '#210907'), '#0c0302');
        c.strokeStyle = 'rgba(255,170,110,.35)';
        c.lineWidth = 0.9;
        for (let i = 0; i < 4; i++) {
            c.strokeRect(2, 2 + i * 7, 28, 7);
            c.strokeRect(i % 2 ? 9 : 16, 2 + i * 7, 0.01, 7);
        }
        blob(c, 16, 16, 8.6, 11, null, '#f1dcc0', 4.4);
        blob(c, 16, 16, 4.6, 4.6, rgrad(c, 15, 15, 5, '#fff2a0', '#ff4a12', '#7c0b02'));
        blob(c, 16, 16, 1.3, 3.6, '#120201');
    },
    floppy(c) {
        path(c, 'M3 4.5H26L29 7.5V28.5H3Z', grad(c, 3, 4, 29, 29, '#5e7cc0', '#24386e'), '#131f42', 1.1);
        rrect(c, 9, 4.5, 14, 8.6, 0, hgrad(c, 9, 23, '#f1f3f6', '#a5adb9', '#dfe4ea'), '#5a6370', 0.8);
        rrect(c, 17.4, 6, 3.4, 5.6, 0, '#2b3c70');
        rrect(c, 7, 16.5, 18, 12, 1, '#fbfbf5', '#8a8f9c', 0.8);
        lines(c, 9, 19.5, 3, 14, '#c25a5a');
    },
    hd(c) {
        path(c, 'M6 9H26L30 20H2Z', vgrad(c, 9, 20, '#f3f5f8', '#bcc5d0'), '#6e7886', 1);
        rrect(c, 2, 20, 28, 7.5, 1.2, vgrad(c, 20, 28, '#dfe4ea', '#8f99a7'), '#5a6370');
        blob(c, 26, 23.8, 1.3, 1.3, '#4ce04c', '#1d7a1d', 0.6);
        c.fillStyle = '#68727f';
        c.fillRect(5, 23, 10, 1.4);
    },
    cdrom(c) {
        disc(c, 16, 14.5, 12);
        rrect(c, 2, 20, 28, 7.5, 1.2, vgrad(c, 20, 28, '#e6ebf1', '#939dab'), '#5a6370');
        c.fillStyle = '#4b5562';
        c.fillRect(5, 22.4, 17, 1.4);
        blob(c, 26, 24, 1.2, 1.2, '#ffb52e', '#8a5a00', 0.6);
    },
    cdaudio(c) {
        disc(c, 15, 16, 13);
        path(c, 'M20 28V17L28.4 15V26', null, '#174a9c', 2.1);
        blob(c, 18, 28, 2.8, 2.2, '#2f7ae0', '#174a9c', 0.8);
        blob(c, 26.4, 26, 2.8, 2.2, '#2f7ae0', '#174a9c', 0.8);
    },
    cdr(c) {
        disc(c, 16, 16, 13.4, '#8fd0b8');
    },
    net(c) {
        monitor(c, 1, 2, 0.66);
        monitor(c, 14.4, 13, 0.7, ['#b8f4ff', '#33a5e6', '#0c57a4']);
        path(c, 'M8 19Q8 27 14 26', null, '#e9a11c', 1.8);
    },
    phone(c) {
        rrect(c, 3, 17, 26, 11, 2, vgrad(c, 17, 28, '#5a6273', '#23272f'), '#0e1014');
        ['#4ce04c', '#4ce04c', '#ff4a3c', '#ffb52e'].forEach((k, i) => blob(c, 8 + i * 4.4, 24.4, 1.2, 1.2, k));
        path(c, 'M5 13Q3 5 10 4Q16 2.6 22 4Q29 5 27 13L22 14V9.6Q16 8 10 9.6V14Z', vgrad(c, 3, 14, '#fbf7ec', '#cfc7b1'), '#837b64', 1);
        c.fillStyle = 'rgba(255,255,255,.3)';
        c.fillRect(5, 18.6, 22, 1.2);
    },
    volume(c) {
        path(c, 'M3 12H8.5L16.5 5V27L8.5 20H3Z', hgrad(c, 3, 17, '#e9eef5', '#7f8ea6'), '#3c485c', 1.1);
        path(c, 'M20 11Q23 16 20 21M23.4 8Q28.4 16 23.4 24', null, '#2f7ae0', 2.2);
    },
    mute(c) {
        path(c, 'M3 12H8.5L16.5 5V27L8.5 20H3Z', hgrad(c, 3, 17, '#e9eef5', '#7f8ea6'), '#3c485c', 1.1);
        path(c, 'M20.5 11.5L29 20.5M29 11.5L20.5 20.5', null, '#e02b20', 2.8);
    },
    printer(c) {
        path(c, 'M9 3H23V14H9Z', '#fff', '#7d8794', 1);
        rrect(c, 3, 12, 26, 12, 2, vgrad(c, 12, 24, '#f7f4ea', '#c4bda8'), '#8b8571');
        rrect(c, 7.4, 19.5, 17, 9, 0.6, '#fff', '#7d8794', 0.9);
        lines(c, 10, 22, 2, 12);
        blob(c, 25.4, 15.6, 1.2, 1.2, '#4ce04c', '#1d7a1d', 0.6);
    },
    mail(c) {
        rrect(c, 3, 8, 26, 17, 1.4, vgrad(c, 8, 25, '#fff', '#d3e2f6'), '#4f678c');
        path(c, 'M3.6 24.4L13 16M28.4 24.4L19 16', null, '#93a7c6', 1);
        path(c, 'M3.6 8.8L16 19L28.4 8.8', '#fff', '#4f678c', 1.1);
        blob(c, 25, 24, 5, 5, rgrad(c, 23, 22, 7, '#ffb3a8', '#d3180e'), '#7c0b05', 0.8);
    },
    pad(c) {
        path(c, 'M9 9H23Q28 9 29.6 17Q31 25 27.6 26Q24.6 26.4 21.4 21H10.6Q7.4 26.4 4.4 26Q1 25 2.4 17Q4 9 9 9Z', vgrad(c, 9, 26, '#c9cfda', '#6f7a8d'), '#363e4c', 1.1);
        c.fillStyle = '#2f3642';
        c.fillRect(7, 14, 7, 2.2);
        c.fillRect(9.4, 11.6, 2.2, 7);
        [[22, 12.6, '#f0c12a'], [25, 15.2, '#e0382c'], [19, 15.2, '#2f7ae0'], [22, 17.8, '#3bb04a']].forEach(([x, y, k]) => blob(c, x, y, 1.5, 1.5, k, 'rgba(0,0,0,.4)', 0.6));
    },
    ttt(c) {
        rrect(c, 3, 3, 26, 26, 3, vgrad(c, 3, 29, '#fff', '#dce8fb'), '#5b6f8d');
        path(c, 'M11.8 5V27M20.2 5V27M5 11.8H27M5 20.2H27', null, '#6d84ab', 1.4);
        path(c, 'M6 6L10 10M10 6L6 10M22 22L26 26M26 22L22 26', null, '#d8392d', 1.9);
        blob(c, 16, 16, 2.6, 2.6, null, '#2f7ae0', 1.9);
    },
    info: (c) => badge(c, '#9ed0ff', '#1452c4', '#0c3275', glyphText('i')),
    question: (c) => badge(c, '#9ed0ff', '#1452c4', '#0c3275', glyphText('?')),
    error: (c) => badge(c, '#ff9a86', '#c8140a', '#7c0b05', (k) => path(k, 'M11 11L21 21M21 11L11 21', null, '#fff', 3.4)),
    ok: (c) => badge(c, '#b6f29a', '#2a9a20', '#16600f', (k) => path(k, 'M9.6 16.4L14.4 21.4L22.6 11', null, '#fff', 3.4)),
    warn(c) {
        path(c, 'M16 3.4Q17.4 3.4 18.2 4.8L29.6 25.4Q30.8 28 28 28.4H4Q1.2 28 2.4 25.4L13.8 4.8Q14.6 3.4 16 3.4Z', vgrad(c, 3, 28, '#fff07a', '#f2ac08'), '#a06a00', 1.2);
        path(c, 'M16 11V19.6', null, '#1d1600', 3.2);
        blob(c, 16, 23.8, 1.8, 1.8, '#1d1600');
    },
    help: (c) => badge(c, '#ffe07a', '#e88a00', '#8f5000', glyphText('?')),
    user(c) {
        rrect(c, 2, 2, 28, 28, 3, grad(c, 2, 2, 30, 30, '#bfe0ff', '#3f7fd6'), '#1b4a94');
        c.save();
        rrect(c, 3, 3, 26, 26, 2);
        c.clip();
        person(c, 16, 18.4, 1.16, ['#ff9a3c', '#d05500']);
        c.restore();
    },
    users(c) {
        person(c, 21, 15, 0.92, ['#8fd66a', '#3c8a20'], '#e6ad80', '#2a1a0e');
        person(c, 11.4, 18, 1, ['#6fb0ff', '#1f5cbc']);
    },
    power(c) {
        rrect(c, 3, 3, 26, 26, 5, grad(c, 3, 3, 29, 29, '#ff9a7a', '#c8200c'), '#7c1205');
        path(c, 'M10.4 11.4A8 8 0 1 0 21.6 11.4', null, '#fff', 2.8);
        path(c, 'M16 7V16', null, '#fff', 2.8);
    },
    logoff(c) {
        rrect(c, 3, 3, 26, 26, 5, grad(c, 3, 3, 29, 29, '#ffe07a', '#dd8a08'), '#8a5200');
        blob(c, 12, 12, 4, 4, null, '#fff', 2.6);
        path(c, 'M15 15L23.4 23.4M20 20L22.8 17.2M23 23L25.4 20.6', null, '#fff', 2.6);
    },
    restart(c) {
        rrect(c, 3, 3, 26, 26, 5, grad(c, 3, 3, 29, 29, '#a7ec7c', '#2f9a1f'), '#1c6212');
        path(c, 'M22.6 12.6A7.6 7.6 0 1 0 23.4 18', null, '#fff', 2.8);
        path(c, 'M24.8 7.6V14.4H18Z', '#fff');
    },
    search(c) {
        path(c, 'M19 20L28 29', null, '#8a5a20', 4);
        blob(c, 13, 13, 9, 9, 'rgba(190,224,255,.85)', '#4d5f79', 2.4);
        blob(c, 10.4, 9.6, 4, 2.6, 'rgba(255,255,255,.8)', null, 1, -0.5);
    },
    run(c) {
        DRAW.exe(c);
        arrow(c, 22, 22, 0.7, '#c8f58e', '#2f9a1f', '#1c6212');
    },
    star(c) {
        path(c, 'M16 2.6L20.2 11.6L30 12.8L22.8 19.6L24.6 29.4L16 24.6L7.4 29.4L9.2 19.6L2 12.8L11.8 11.6Z', vgrad(c, 3, 29, '#fff2a0', '#f5a90c'), '#a86a00', 1.1);
    },
    house(c) {
        path(c, 'M5 15V28H27V15', vgrad(c, 14, 28, '#fff', '#d3dcea'), '#5b6f8d', 1.1);
        path(c, 'M16 3L30 16.4H25L16 8L7 16.4H2Z', '#d8392d', '#7c1509', 1);
        rrect(c, 13, 19, 6, 9, 0.6, '#a5672a', '#5e3710', 0.8);
        rrect(c, 7.4, 18, 4, 4, 0, '#8fd0ff', '#5b6f8d', 0.8);
        rrect(c, 20.8, 18, 4, 4, 0, '#8fd0ff', '#5b6f8d', 0.8);
    },
    camera(c) {
        path(c, 'M10 9L12 5.6H20L22 9Z', '#8d98a8', '#3a4351', 1);
        rrect(c, 2, 8.6, 28, 18, 3, vgrad(c, 8, 27, '#eef2f7', '#9ba7b8'), '#3a4351', 1.1);
        blob(c, 17, 17.6, 7, 7, '#38404d', '#161a20', 1);
        blob(c, 17, 17.6, 4.6, 4.6, rgrad(c, 15, 15, 7, '#cfeaff', '#2c5da8', '#0a1734'));
        rrect(c, 4.6, 11, 4.6, 2.8, 0.6, '#ffd96b', '#8a5a00', 0.7);
        blob(c, 26.6, 12, 1.2, 1.2, '#ff4a3c');
    },
    desktop(c) {
        rrect(c, 2, 5, 28, 20, 2, vgrad(c, 5, 25, '#8fd0ff', '#2a6fd6'), '#3d4b66', 1.2);
        path(c, 'M3 24V18Q12 12 20 18Q26 21 29 17V24Z', '#58b947');
        path(c, 'M22 30L11 19L10.4 24.6Z', '#fff', '#26303f', 1);
    },
    screensaver(c) {
        monitor(c, 3, 3, 1.08, ['#1a1140', '#5b2a9a', '#0c0620']);
        path(c, 'M8 16Q13 4 17 12T26 9', null, '#58f0d0', 1.4);
    },
    speech(c) {
        path(c, 'M3 13Q3 5 16 5Q29 5 29 13.6Q29 22 16 22Q14 22 12 21.7L6 27L7.4 20Q3 17.4 3 13Z', vgrad(c, 5, 26, '#fff', '#c9defa'), '#3d5f9b', 1.2);
        lines(c, 9, 11, 3, 14, '#7f9ac6');
    },
    secret(c) {
        rrect(c, 5, 3, 22, 26, 2, grad(c, 5, 3, 27, 29, '#ff8ab4', '#b51e63'), '#6d0c38');
        rrect(c, 5, 3, 4.4, 26, [2, 0, 0, 2], 'rgba(0,0,0,.2)');
        path(c, 'M18 20Q11.6 15.4 13.4 11.8Q15.8 9 18 12.4Q20.2 9 22.6 11.8Q24.4 15.4 18 20Z', '#fff');
        rrect(c, 24, 17, 5, 6, 1, '#ffd96b', '#8a5a00', 0.8);
    },
    virus(c) {
        c.strokeStyle = '#2f6b14';
        c.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
            const a = (i * Math.PI) / 5;
            c.beginPath();
            c.moveTo(16, 16);
            c.lineTo(16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14);
            c.stroke();
            blob(c, 16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14, 1.6, 1.6, '#5fb52c');
        }
        blob(c, 16, 16, 9.6, 9.6, rgrad(c, 13, 12, 14, '#d5f79a', '#5fb52c', '#275c0f'), '#1f4a0c', 1);
        blob(c, 12.6, 14.6, 2.2, 2.6, '#fff', '#1f4a0c', 0.6);
        blob(c, 19.4, 14.6, 2.2, 2.6, '#fff', '#1f4a0c', 0.6);
        blob(c, 13, 15.2, 1, 1.2, '#7c0b05');
        blob(c, 19, 15.2, 1, 1.2, '#7c0b05');
        path(c, 'M11.6 20.6L14 19L16 20.8L18 19L20.4 20.6', null, '#1f4a0c', 1.3);
    },
    magazine(c) {
        rrect(c, 4, 2, 22, 28, 0.8, grad(c, 4, 2, 26, 30, '#ff5a3c', '#a80f3a'), '#5a0620');
        rrect(c, 6, 4, 18, 5, 0, '#fff');
        blob(c, 15, 19, 8, 8, grad(c, 8, 12, 22, 26, '#fff', '#b9d7ff', '#ffe0f2'), '#5a6d8c', 0.8);
        blob(c, 15, 19, 2.4, 2.4, '#a80f3a');
    },
    clock2(c) {
        blob(c, 16, 16, 13.5, 13.5, rgrad(c, 12, 10, 24, '#fff', '#dfeaf8', '#9fb8dc'), '#2f5fa8', 2);
        for (let i = 0; i < 12; i++) blob(c, 16 + Math.sin(i * 0.5236) * 10.6, 16 - Math.cos(i * 0.5236) * 10.6, i % 3 ? 0.7 : 1.2, i % 3 ? 0.7 : 1.2, '#1f3f7a');
        path(c, 'M16 16V8.6M16 16L21 19', null, '#1f3f7a', 2);
        blob(c, 16, 16, 1.4, 1.4, '#d8392d');
    },
    smileybar(c) {
        c.scale(1.6, 1.6);
        EMO.grin(c);
    },
    calcu(c) {
        rrect(c, 6, 2.5, 20, 27, 2, vgrad(c, 2, 30, '#e9eef6', '#a5b3c8'), '#48566d');
        rrect(c, 8.6, 5.4, 14.8, 5.6, 0.8, '#c5e0b4', '#5b6f4d', 0.8);
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) rrect(c, 8.6 + i * 3.8, 13.6 + j * 3.8, 3, 2.8, 0.6, i === 3 ? '#ff9a3c' : '#fff', '#6d7b90', 0.5);
    },
    task(c) {
        rrect(c, 3, 4, 26, 24, 2, '#0a1a0c', '#6d7683', 1.2);
        c.strokeStyle = 'rgba(60,170,80,.5)';
        c.lineWidth = 0.6;
        for (let i = 1; i < 5; i++) {
            c.strokeRect(3, 4 + i * 4.8, 26, 0.01);
            c.strokeRect(3 + i * 5.2, 4, 0.01, 24);
        }
        path(c, 'M4 22L9 18L12 21L16 9L19 16L23 12L28 15', null, '#5dff7a', 1.8);
    }
};

const cache = new Map();
/** Bitmap do ícone no tamanho exato, rasterizado uma vez. */
export function iconBitmap(name, size) {
    const key = `${name}@${size}`;
    let cv = cache.get(key);
    if (!cv) {
        const [k, c] = makeCanvas(size, size);
        c.scale(size / 32, size / 32);
        c.lineJoin = 'round';
        c.lineCap = 'round';
        (DRAW[name] || DRAW.exe)(c);
        cv = k;
        cache.set(key, cv);
    }
    return cv;
}
export const icon = (c, name, x, y, size = 16) => c.drawImage(iconBitmap(name, size), Math.round(x), Math.round(y));
export const ICON_NAMES = Object.keys(DRAW);

/** Marca do Nexus XP: quatro fitas que se cruzam formando um X. */
export function logo(c, x, y, s) {
    c.save();
    c.translate(x, y);
    c.scale(s / 32, s / 32);
    c.lineJoin = 'round';
    const arm = (d, a, b) => path(c, d, grad(c, 2, 2, 30, 30, a, b), 'rgba(0,0,0,.25)', 0.6);
    arm('M2 6Q8 2 12 5L17 12.4L11.6 16.4Z', '#ff8d6b', '#d9290f');
    arm('M30 5Q25 1.4 20.6 5L15.4 12.4L20.4 16.4Z', '#c3f07a', '#3f9e1c');
    arm('M2 27Q7 31 11.6 27L16.8 19.4L11.6 15.8Z', '#8ecbff', '#1a63d8');
    arm('M30 26.4Q25 31 20.4 27.4L15.2 19.6L20.4 15.8Z', '#ffe57a', '#f0a00a');
    path(c, 'M3.4 6.6Q8 4 11 6L15 12M28.6 5.8Q25 3.6 21.6 6L17.6 11.4', null, 'rgba(255,255,255,.55)', 1.2);
    c.restore();
}

/** Cursores: [desenho, ponto ativo x, y]. */
const CURSORS = {
    arrow: [(c) => path(c, 'M1 1V17.6L5 13.8L7.6 20L10.6 18.8L8 12.8H13.4Z', '#fff', '#000', 1.1), 1, 1],
    hand: [(c) => path(c, 'M8 2.4Q9.8 2.4 9.8 4.2V10.4L11 9.6Q12.8 9.6 13 11Q14.8 10.2 15.6 11.8Q17.6 11.2 18 13.2V17Q18 22 14.4 23H9.6Q7 21.6 5.6 18.4L2.6 14.2Q2 12.4 3.8 12.4L6.2 14.2V4.2Q6.2 2.4 8 2.4Z', '#fff', '#000', 1.1), 8, 2],
    text: [(c) => path(c, 'M4 2.5H7Q8.5 2.5 8.5 4V17Q8.5 18.5 7 18.5H4M13 2.5H10Q8.5 2.5 8.5 4M13 18.5H10Q8.5 18.5 8.5 17', null, '#000', 1.3), 8, 10],
    wait: [(c) => {
        path(c, 'M4 2.5H18M4 21.5H18', null, '#000', 2.4);
        path(c, 'M5.5 3.5H16.5Q16.5 9 12 12Q16.5 15 16.5 20.5H5.5Q5.5 15 10 12Q5.5 9 5.5 3.5Z', '#fff', '#000', 1.1);
        path(c, 'M8 7.4H14L11 10.4ZM7 19.6Q11 14.4 15 19.6Z', '#3c7de8');
        path(c, 'M11 10V17', null, '#3c7de8', 1);
    }, 11, 12],
    ns: [(c) => path(c, 'M8 1L12 6H9.2V16H12L8 21L4 16H6.8V6H4Z', '#fff', '#000', 1), 8, 11],
    ew: [(c) => path(c, 'M1 8L6 4V6.8H16V4L21 8L16 12V9.2H6V12Z', '#fff', '#000', 1), 11, 8],
    nwse: [(c) => path(c, 'M2 2H8.6L6.6 4L14 11.4L16 9.4V16H9.4L11.4 14L4 6.6L2 8.6Z', '#fff', '#000', 1), 9, 9],
    nesw: [(c) => path(c, 'M16 2H9.4L11.4 4L4 11.4L2 9.4V16H8.6L6.6 14L14 6.6L16 8.6Z', '#fff', '#000', 1), 9, 9],
    move: [(c) => path(c, 'M11 1L14.4 5H12.2V9.8H17V7.6L21 11L17 14.4V12.2H12.2V17H14.4L11 21L7.6 17H9.8V12.2H5V14.4L1 11L5 7.6V9.8H9.8V5H7.6Z', '#fff', '#000', 1), 11, 11],
    cross: [(c) => {
        path(c, 'M11 1V9M11 13V21M1 11H9M13 11H21', null, '#fff', 3);
        path(c, 'M11 1V9M11 13V21M1 11H9M13 11H21', null, '#000', 1.2);
    }, 11, 11],
    aim: [(c) => {
        blob(c, 11, 11, 7, 7, null, 'rgba(255,60,40,.95)', 1.4);
        path(c, 'M11 1V7M11 15V21M1 11H7M15 11H21', null, 'rgba(255,220,120,.95)', 1.4);
    }, 11, 11]
};
const curCache = new Map();
export function cursorBitmap(name) {
    let e = curCache.get(name);
    if (!e) {
        const [draw, hx, hy] = CURSORS[name] || CURSORS.arrow;
        // Um pouco maior que 1:1 para continuar legível com a tela vista de longe.
        const S = 1.25;
        const [cv, c] = makeCanvas(34, 34);
        c.lineJoin = 'round';
        c.scale(S, S);
        c.shadowColor = 'rgba(0,0,0,.35)';
        c.shadowOffsetX = 2;
        c.shadowOffsetY = 2;
        c.shadowBlur = 2;
        draw(c);
        e = { cv, hx: hx * S, hy: hy * S };
        curCache.set(name, e);
    }
    return e;
}

/* Emoticons: rosto 20×20 com gradiente; o texto digitado é trocado por eles. */
const face = (c, a = '#fff5a0', b = '#ffc61a', st = '#b57a00') => {
    blob(c, 10, 10, 8.8, 8.8, rgrad(c, 7, 6, 13, a, b), st, 0.9);
    blob(c, 8, 5, 4.6, 2.2, 'rgba(255,255,255,.5)');
};
const eyes = (c, y = 8) => {
    blob(c, 7, y, 1.1, 1.7, '#3a2600');
    blob(c, 13, y, 1.1, 1.7, '#3a2600');
};
const heartPath = 'M10 17.6Q1 11.4 2.6 6Q5.6 1.4 10 6Q14.4 1.4 17.4 6Q19 11.4 10 17.6Z';
const EMO = {
    smile: (c) => { face(c); eyes(c); path(c, 'M5.6 12Q10 16.6 14.4 12', null, '#3a2600', 1.2); },
    grin: (c) => { face(c); eyes(c, 7.2); path(c, 'M5 11H15Q14.4 16.4 10 16.4Q5.6 16.4 5 11Z', '#7c1f10', '#3a2600', 0.8); path(c, 'M5.6 11.4H14.4V12.8H6Z', '#fff'); },
    wink: (c) => { face(c); blob(c, 7, 8, 1.1, 1.7, '#3a2600'); path(c, 'M11.4 8.4Q13 6.8 14.6 8.4M5.6 12Q10 16.6 14.4 12', null, '#3a2600', 1.2); },
    tongue: (c) => { face(c); eyes(c, 7.4); path(c, 'M5.6 11.6H14.4', null, '#3a2600', 1.2); path(c, 'M9 11.8H13.4V14.6Q11.2 17.4 9 14.6Z', '#ff6f8a', '#a82040', 0.8); },
    sad: (c) => { face(c); eyes(c); path(c, 'M5.8 14.6Q10 10.6 14.2 14.6', null, '#3a2600', 1.2); },
    cry: (c) => { face(c); eyes(c); path(c, 'M5.8 14.8Q10 11 14.2 14.8', null, '#3a2600', 1.2); path(c, 'M14 9.6Q16.8 13.4 14.4 14.2Q12 13.6 14 9.6Z', '#5db4ff', '#1c5fb5', 0.6); },
    angry: (c) => { face(c, '#ffb08a', '#f0451c', '#8c1a05'); eyes(c, 9); path(c, 'M4.6 5.6L8.8 7.6M15.4 5.6L11.2 7.6M6 14.6Q10 11.6 14 14.6', null, '#3a0b00', 1.3); },
    cool: (c) => { face(c); path(c, 'M3 6.4H17Q17 10.4 13.6 10.4Q11 10.4 10 7.6Q9 10.4 6.4 10.4Q3 10.4 3 6.4Z', '#15171c', '#000', 0.6); path(c, 'M6 13Q10.6 16 14 12.4', null, '#3a2600', 1.2); },
    wow: (c) => { face(c); eyes(c, 7); blob(c, 10, 13.4, 2, 2.6, '#5c1709', '#3a2600', 0.6); },
    shy: (c) => { face(c); eyes(c); blob(c, 5, 11.6, 2, 1.2, 'rgba(255,80,80,.55)'); blob(c, 15, 11.6, 2, 1.2, 'rgba(255,80,80,.55)'); path(c, 'M7.4 13.4H12.6', null, '#3a2600', 1.2); },
    heart: (c) => { path(c, heartPath, rgrad(c, 7, 6, 14, '#ff9aa8', '#e8142c', '#8c0418'), '#7a0514', 0.8); blob(c, 6.4, 6.4, 2, 1.4, 'rgba(255,255,255,.7)', null, 1, -0.6); },
    broken: (c) => { path(c, heartPath, rgrad(c, 7, 6, 14, '#ff9aa8', '#c4142c', '#6c0418'), '#7a0514', 0.8); path(c, 'M10 5L8 9L12 11L9 17', null, '#fff', 1.5); },
    kiss: (c) => { path(c, 'M2 9.6Q6 4.6 10 7Q14 4.6 18 9.6Q14 16.6 10 16.4Q6 16.6 2 9.6Z', vgrad(c, 5, 17, '#ff6a7a', '#b80f2a'), '#6c0418', 0.8); path(c, 'M2.6 9.8Q10 11.4 17.4 9.8', null, '#5c0312', 1.1); },
    rose: (c) => { path(c, 'M10 10Q11 16 9 19.4', null, '#2f8a34', 1.6); path(c, 'M9.8 14Q14 11.6 15 14.6Q12 16.6 9.8 14Z', '#3fae46'); blob(c, 10, 6.4, 5, 5, rgrad(c, 8, 4, 8, '#ff8a9a', '#c4142c'), '#6c0418', 0.8); path(c, 'M7 6.4Q10 3 13 6.4Q10 9.6 8.4 6.6', null, '#6c0418', 0.9); },
    up: (c) => { path(c, 'M3 9.4H6.4V17.6H3Z', '#3c7de8', '#1c3f86', 0.7); path(c, 'M6.4 10L10 3Q12.4 2.6 12 5.4L11.4 8.4H16.4Q18 8.8 17.2 10.4L15.4 16.4Q15 17.6 13.6 17.6H6.4Z', '#ffd7a8', '#9a5a18', 0.9); },
    note: (c) => { path(c, 'M7.4 15.6V4.6L16 3V13.6', null, '#5b2a9a', 1.7); blob(c, 5.6, 15.8, 2.4, 1.8, '#8d4fd6', '#43187c', 0.7); blob(c, 14.2, 13.8, 2.4, 1.8, '#8d4fd6', '#43187c', 0.7); }
};
export const EMO_CODES = {
    ':)': 'smile', ':-)': 'smile', '=)': 'smile', ':D': 'grin', ':-D': 'grin', '=D': 'grin', ';)': 'wink', ';-)': 'wink',
    ':P': 'tongue', ':p': 'tongue', '=P': 'tongue', ':(': 'sad', ':-(': 'sad', '=(': 'sad', ":'(": 'cry', ':@': 'angry', '(h)': 'cool', '(H)': 'cool',
    ':O': 'wow', ':o': 'wow', ':$': 'shy', '(l)': 'heart', '(L)': 'heart', '<3': 'heart', '(u)': 'broken', '(U)': 'broken',
    '(k)': 'kiss', '(K)': 'kiss', '(f)': 'rose', '(F)': 'rose', '(y)': 'up', '(Y)': 'up', '(8)': 'note'
};
export const EMO_LIST = [[':)', 'smile'], [':D', 'grin'], [';)', 'wink'], [':P', 'tongue'], [':(', 'sad'], [":'(", 'cry'], [':@', 'angry'], ['(H)', 'cool'], [':O', 'wow'], [':$', 'shy'], ['(L)', 'heart'], ['(U)', 'broken'], ['(K)', 'kiss'], ['(F)', 'rose'], ['(Y)', 'up'], ['(8)', 'note']];
export function emo(c, name, x, y, s = 18) {
    const key = `emo:${name}@${s}`;
    let cv = cache.get(key);
    if (!cv) {
        const [k, d] = makeCanvas(s, s);
        d.scale(s / 20, s / 20);
        d.lineCap = 'round';
        d.lineJoin = 'round';
        EMO[name](d);
        cv = k;
        cache.set(key, cv);
    }
    c.drawImage(cv, Math.round(x), Math.round(y));
}

/**
 * Busto ilustrado com luz suave — retratos dos contatos, da rede social e das fotos.
 * o: skin, hair, style ('curto'|'longo'|'espeta'|'cacheado'|'coque'|'bone'), shirt, eye, brinco, oculos, barba, seed
 */
export function bust(c, cx, base, s, o = {}) {
    const skin = o.skin || '#e8b48c';
    const hair = o.hair || '#3a2114';
    const shirt = o.shirt || '#c43b2c';
    const r = seeded(o.seed || 7);
    c.save();
    c.translate(cx, base);
    c.scale(s, s);
    c.lineCap = 'round';
    const long = o.style === 'longo' || o.style === 'cacheado';
    if (long) {
        path(c, 'M-25 -52Q-28 -88 0 -90Q28 -88 25 -52Q27 -26 21 -6Q10 -14 0 -14Q-10 -14 -21 -6Q-27 -26 -25 -52Z', vgrad(c, -90, -6, hair, shade(hair, -0.35)));
        if (o.style === 'cacheado') for (let i = 0; i < 34; i++) {
            const a = r() * 6.28;
            blob(c, Math.cos(a) * (22 + r() * 6), -50 + Math.sin(a) * 34, 7, 7, shade(hair, r() * 0.3 - 0.2));
        }
    }
    path(c, 'M-44 6Q-44 -14 -22 -19Q-8 -21 -8 -27H8Q8 -21 22 -19Q44 -14 44 6Z', vgrad(c, -24, 6, shade(shirt, 0.18), shade(shirt, -0.25)));
    path(c, 'M-10 -36H10V-20Q0 -10 -10 -20Z', vgrad(c, -36, -12, shade(skin, -0.3), shade(skin, -0.05)));
    blob(c, -20.5, -51, 4, 6.4, shade(skin, -0.12));
    blob(c, 20.5, -51, 4, 6.4, shade(skin, -0.12));
    path(c, 'M-20 -56Q-20 -82 0 -82Q20 -82 20 -56Q20 -38 8 -29Q0 -25 -8 -29Q-20 -38 -20 -56Z', rgrad(c, -7, -62, 40, shade(skin, 0.22), skin, shade(skin, -0.28)));
    blob(c, -11, -44, 5, 3.4, 'rgba(230,90,70,.16)');
    blob(c, 11, -44, 5, 3.4, 'rgba(230,90,70,.16)');
    for (const m of [-1, 1]) {
        blob(c, 8 * m, -53, 4, 2.7, '#fff');
        blob(c, 8 * m, -53, 2.2, 2.4, o.eye || '#4a2c14');
        blob(c, 8 * m, -53, 1, 1.1, '#0b0603');
        blob(c, 8 * m - 0.8, -54, 0.7, 0.7, '#fff');
        path(c, `M${3.6 * m} -55.4Q${8 * m} -58.4 ${12.6 * m} -54.6`, null, shade(hair, -0.5), 1.1);
        path(c, `M${3.4 * m} -60.6Q${8 * m} -63.8 ${13 * m} -60`, null, shade(hair, -0.2), 1.9);
    }
    path(c, 'M0.6 -52Q3 -45.6 1.6 -44.4Q0 -43.4 -2 -44.4', null, shade(skin, -0.38), 1.1);
    path(c, 'M-7 -37.6Q0 -39 7 -37.6Q4 -32 0 -32Q-4 -32 -7 -37.6Z', o.batom || shade(skin, -0.32));
    path(c, 'M-5.6 -37.2Q0 -38 5.6 -37.2L4.6 -35.4H-4.6Z', '#fffaf2');
    if (o.barba) path(c, 'M-17 -46Q-15 -30 0 -27Q15 -30 17 -46Q14 -40 7 -40.6Q0 -42.6 -7 -40.6Q-14 -40 -17 -46Z', 'rgba(40,24,14,.4)');
    if (o.style === 'bone') {
        path(c, 'M-21 -62Q-20 -87 0 -87Q20 -87 21 -62Q0 -69 -21 -62Z', vgrad(c, -87, -62, shade(o.bone || '#1f5cbc', 0.25), shade(o.bone || '#1f5cbc', -0.2)));
        path(c, 'M-22 -62Q0 -71 22 -62Q28 -58 27 -55.6Q0 -66 -23 -58Z', shade(o.bone || '#1f5cbc', -0.35));
    } else if (o.style === 'espeta') {
        path(c, 'M-21 -58L-22 -76L-15 -72L-13 -89L-5 -79L1 -93L6 -80L15 -89L15 -74L23 -77L21 -58Q17 -70 0 -70Q-17 -70 -21 -58Z', vgrad(c, -92, -58, shade(hair, 0.3), hair));
    } else if (long) {
        path(c, 'M-22 -54Q-24 -86 0 -87Q24 -86 22 -54Q19 -70 3 -76Q-6 -64 -22 -54Z', vgrad(c, -87, -54, shade(hair, 0.28), hair));
        path(c, 'M-13 -80Q-2 -86 10 -82', null, 'rgba(255,255,255,.22)', 2.4);
    } else {
        if (o.style === 'coque') blob(c, 0, -91, 10, 8.6, vgrad(c, -100, -82, shade(hair, 0.25), hair));
        path(c, 'M-21.4 -55Q-24 -86 0 -87Q24 -86 21.4 -55Q19 -66 13 -71Q0 -67 -13 -72Q-19 -66 -21.4 -55Z', vgrad(c, -87, -55, shade(hair, 0.25), hair));
        path(c, 'M-12 -81Q-1 -86 10 -82', null, 'rgba(255,255,255,.18)', 2.2);
    }
    if (o.oculos) {
        for (const m of [-1, 1]) rrect(c, 8 * m - 6, -58, 12, 9.6, 3, 'rgba(220,240,255,.22)', '#1c1c22', 1.5);
        path(c, 'M-2 -54H2', null, '#1c1c22', 1.4);
    }
    if (o.brinco) for (const m of [-1, 1]) blob(c, 21 * m, -42.6, 2, 2, '#ffe9a0', '#a8780f', 0.6);
    c.restore();
}

/** Clareia (k>0) ou escurece (k<0) uma cor #rrggbb. */
export function shade(hex, k) {
    if (hex[0] !== '#' || hex.length !== 7) return hex;
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
