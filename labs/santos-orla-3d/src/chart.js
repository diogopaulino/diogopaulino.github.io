/**
 * Carta esquemática da orla. O desenho acompanha a linha de praia, os canais
 * e as posições dos marcos 3D. Gerada uma vez quando se abre o roteiro.
 */
import { CANALS, LANDMARKS, PLATFORMS, shoreline } from './config.js';

export function paintChart(canvas, visited, player, target) {
    const g = canvas.getContext('2d');
    const x = v => 400 + v;
    const y = v => 82 + v * 0.65;
    let seed = 1908;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const rect = (a, b, w, h, color) => {
        g.fillStyle = color;
        g.fillRect(a, b, w, h);
    };
    const disc = (cx, cy, r, color) => {
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fillStyle = color;
        g.fill();
    };
    const line = (points, color, width = 1) => {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        for (const [u, v] of points) g.lineTo(u, v);
        g.stroke();
    };
    g.setTransform(2, 0, 0, 2, 0, 0);
    const blue = g.createLinearGradient(0, 110, 0, 240);
    blue.addColorStop(0, '#85d2cc');
    blue.addColorStop(1, '#106381');
    rect(0, 0, 800, 240, blue);
    for (let i = 0; i < 190; i++) {
        rect(rand() * 800, 110 + rand() * 130, 1 + rand() * 17, 1, '#ffffff55');
    }
    const city = '#f6e7c4';
    const dune = [];
    const hills = [];
    for (let i = -400; i <= 352; i += 2) {
        const h = y(shoreline(i));
        dune.push([x(i), h]);
        hills.push([x(i), h + 10 + 2 * Math.sin(i * 0.14)]);
        rect(x(i), 0, 2, h, city);
    }
    line(hills, '#fbfadc66', 2);
    line(dune, '#fff3cd', 5);
    // Quadras, jardim, ciclovia e pista junto à praia.
    for (let col = 4; col < 740; col += 25) {
        for (let row = 1; row < 65; row += 17) {
            rect(col, row, 21, 13, rand() < 0.7 ? '#d4bc9c' : '#cf997b');
            rect(col + 1, row, 20, 2, '#ffffff60');
            if (rand() < 0.46) rect(col + 9, row, 3, 13, city);
        }
    }
    rect(0, 73, 752, 7, '#88745c');
    rect(0, 82, 752, 3, '#cb6344');
    rect(0, 86, 752, 19, '#99b66d');
    for (let i = 0; i < 330; i++) {
        const px = rand() * 751, py = 89 + rand() * 12;
        disc(px, py + 2, 4, '#437a61');
        disc(px, py, 4, '#74a468');
    }
    const garden = [];
    for (let i = 0; i <= 752; i += 4) garden.push([i, 96 + Math.sin(i / 11) * 4]);
    line(garden, '#fae6b4', 2.5);
    for (const c of CANALS) {
        const h = y(shoreline(c.x));
        rect(x(c.x) - 5, 0, 10, h, '#f0e4c7');
        rect(x(c.x) - 3, 0, 6, h + 3, '#51a6ae');
        rect(x(c.x) - 5, 73, 10, 7, '#88745c');
        rect(x(c.x) - 5, 82, 10, 3, '#cb6344');
        rect(x(c.x) - 5, 93, 10, 4, '#fae6b4');
    }
    for (const p of PLATFORMS) {
        rect(x(p.x0), 106, p.x1 - p.x0, y(p.z1) - 106, '#f7edd3');
        rect(x(p.x0) + 3, 108, p.x1 - p.x0 - 6, y(p.z1) - 111, '#bd9b6e');
    }
    for (let k = 0; k < 38; k++) {
        disc(36 + rand() * 18, 190 + rand() * 16, rand() * 9, k < 18 ? '#395e4b' : '#699153');
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '600 16px Georgia,serif';
    g.fillStyle = '#e3f7f0';
    g.fillText('B A Í A   D E   S A N T O S', 400, 211);
    for (const [cx, cy] of [[165, 191], [544, 166], [709, 209]]) {
        line([[cx - 11, cy], [cx - 7, cy + 3], [cx + 6, cy + 3], [cx + 11, cy]], '#743d25', 2);
        g.fillStyle = '#ffe7c0';
        g.beginPath();
        g.moveTo(cx - 7, cy - 2);
        g.lineTo(cx, cy - 18);
        g.lineTo(cx, cy - 2);
        g.fill();
        line([[cx + 3, cy - 13], [cx + 8, cy - 3], [cx + 3, cy - 3]], '#f8c076', 2);
    }
    LANDMARKS.forEach((lm, i) => {
        const px = x(lm.x), py = y(lm.z);
        const done = visited.has(lm.id);
        const above = i !== 1 && i % 2 === 0;
        const tag = above ? Math.min(46, py - 31) : py + 32;
        const ink = done ? '#175346' : '#703614';
        line([[px, py], [px, tag]], ink, 2);
        disc(px, py, 5, '#ffffde');
        disc(px, py, 3, ink);
        disc(px, tag, 19, target?.id === lm.id ? '#ffac37' : '#fbf3db');
        disc(px, tag, 16, ink);
        g.font = '700 20px system-ui';
        g.fillStyle = '#fff8db';
        g.fillText(i + 1, px, tag + 1);
    });
    if (player) {
        disc(x(player.x), y(player.z), 10, '#fcffff');
        disc(x(player.x), y(player.z), 7, '#1177f0');
    }
}
