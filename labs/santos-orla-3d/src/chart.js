/**
 * Carta da orla, desenhada com o mapa real (orla-real.js) quando se abre o roteiro.
 *
 * Mesma escala nos dois eixos: 800 px lógicos cobrem 8.150 m (1 px ≈ 10,2 m), do Itararé ao
 * canal do porto. O eixo horizontal é o `s` do mapa (metros ao longo da avenida, com a enseada
 * desenrolada) e o vertical é o `n` (metros para o mar), o mesmo recorte do mundo 3D. Costa,
 * ilhas, canais, ruas, pegadas dos prédios, jardins, areia e píeres vêm do mapa; nada é sorteado.
 */
import { LANDMARKS, S0, N0 } from './config.js';
import { REAL } from './orla-real.js';

const S_WEST = -300;
const K = 800 / 8150;
const AVENUE_Y = 88;

export function paintChart(canvas, visited, player, target) {
    const g = canvas.getContext('2d');
    const X = (s) => (s - S_WEST) * K;
    const Y = (n) => AVENUE_Y + n * K;
    const disc = (cx, cy, r, color) => {
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fillStyle = color;
        g.fill();
    };
    /** Traça [s, n, s, n, …] no caminho corrente. */
    const trace = (pts, move = true) => {
        for (let k = 0; k < pts.length; k += 2) {
            if (k === 0 && move) g.moveTo(X(pts[k]), Y(pts[k + 1]));
            else g.lineTo(X(pts[k]), Y(pts[k + 1]));
        }
    };
    const stroke = (pts, color, width) => {
        g.beginPath();
        trace(pts);
        g.strokeStyle = color;
        g.lineWidth = width;
        g.stroke();
    };
    const fill = (pts, color) => {
        g.beginPath();
        trace(pts);
        g.closePath();
        g.fillStyle = color;
        g.fill();
    };

    g.setTransform(2, 0, 0, 2, 0, 0);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const sea = g.createLinearGradient(0, AVENUE_Y, 0, 240);
    sea.addColorStop(0, '#7fcdc8');
    sea.addColorStop(0.35, '#3f9fb0');
    sea.addColorStop(1, '#0f5c7c');
    g.fillStyle = sea;
    g.fillRect(0, 0, 800, 240);

    // Ilha de São Vicente (Santos): tudo o que fica do lado da cidade da linha de costa
    const coast = Object.fromEntries(REAL.coastlines);
    const santos = coast['Ilha de São Vicente'];
    g.beginPath();
    g.moveTo(0, 0);
    trace(santos, false);
    g.lineTo(800, 0);
    g.closePath();
    g.fillStyle = '#efe3c6';
    g.fill();
    // Ilha de Santo Amaro (Guarujá), do outro lado do canal do porto
    const amaro = coast['Ilha de Santo Amaro'];
    if (amaro) {
        g.beginPath();
        g.moveTo(800, 240);
        g.lineTo(800, Y(amaro[1]));
        trace(amaro, false);
        g.lineTo(X(amaro[amaro.length - 2]), 240);
        g.closePath();
        g.fillStyle = '#7fa56f';
        g.fill();
        stroke(amaro, '#e9dfb9', 1.2);
    }

    // Areia e jardim, a cada 25 m do corte real: [.., jardim de, jardim até, areia de, costa, ..]
    const P = REAL.profile;
    const band = (a, b, color) => {
        g.fillStyle = color;
        for (let i = 0; i * 7 < P.length; i++) {
            const n0 = P[i * 7 + a];
            const n1 = P[i * 7 + b];
            if (n0 == null || n1 == null || n1 <= n0) continue;
            g.fillRect(X(i * REAL.step) - 0.2, Y(n0), REAL.step * K + 0.4, (n1 - n0) * K);
        }
    };
    band(4, 5, '#f7e2ac');
    band(2, 3, '#8fb86c');

    // Ruas do mapa (eixo real; a espessura acompanha a classe da via)
    const roads = (kind, color, width) => {
        for (const road of REAL.roads[kind] || []) stroke(Array.isArray(road[2]) ? road[2] : road, color, width);
    };
    roads('service', '#fffaf0', 0.5);
    roads('residential', '#fffaf0', 0.8);
    roads('pedestrian', '#fffaf0', 0.6);
    roads('tertiary', '#fffaf0', 1);
    roads('secondary', '#ffffff', 1.3);
    roads('primary', '#8d7b66', 1.5);
    roads('footway', '#f3e6c4', 0.35);
    roads('cycleway', '#cf5a3f', 0.7);

    // Pegadas dos prédios: [s, n, largura, fundo (dm), rumo (mrad), altura, bit 0 = 1ª fila]
    const B = REAL.buildings;
    for (let o = 0; o < B.length; o += 7) {
        const c = Math.cos(B[o + 4] / 1000);
        const s = Math.sin(B[o + 4] / 1000);
        g.setTransform(2 * c, 2 * s, -2 * s, 2 * c, 2 * X(B[o] / 10), 2 * Y(B[o + 1] / 10));
        g.fillStyle = B[o + 6] & 1 ? '#c69576' : '#d8c3a3';
        const w = (B[o + 2] / 10) * K;
        const d = (B[o + 3] / 10) * K;
        g.fillRect(-w / 2, -d / 2, w, d);
    }
    g.setTransform(2, 0, 0, 2, 0, 0);

    // Os sete canais de Saturnino de Brito, no traçado do mapa
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const c of REAL.canals) {
        stroke(c.line, '#efe3c6', 3.2);
        stroke(c.line, '#4aa7b4', 1.8);
        const px = X(c.line[0]);
        disc(px, 9, 6.5, '#0f6b84');
        g.font = '700 9px system-ui';
        g.fillStyle = '#eafcff';
        g.fillText(c.id, px, 9.5);
    }

    // Píeres, quebra-mares e a plataforma do Emissário
    for (const p of REAL.piers) {
        if (p.kind === 'polygon') fill(p.pts, '#e2d6b8');
        else stroke(p.pts, '#c9b996', p.class === 'breakwater' ? 1.3 : 1);
    }
    for (const isle of REAL.islands) fill(isle.ring, isle.class === 'islet' ? '#6f9a58' : '#9c917d');

    // Praias, pelo nome que cada trecho tem no mapa
    g.font = 'italic 600 7.5px Georgia,serif';
    g.fillStyle = '#0b4960';
    for (const [name, s0, s1] of REAL.beachSections) {
        if ((s1 - s0) * K < 45) continue;
        const mid = (s0 + s1) / 2;
        const shore = P[Math.round(mid / REAL.step) * 7 + 5] ?? 60;
        // o nome desce para baixo da etiqueta de um ponto do roteiro que caia em cima dele
        const under = LANDMARKS.some((lm, i) => (i === 1 || i % 2) && Math.abs(X((lm.lx ?? lm.x) + S0) - X(mid)) < 46);
        g.fillText(name.replace(/^Praia d[oa] /, ''), X(mid), Y(shore) + (under ? 50 : 9));
    }
    g.font = '600 15px Georgia,serif';
    g.fillStyle = '#e3f7f0';
    g.fillText('B A Í A   D E   S A N T O S', 420, 214);

    // Escala gráfica: 1 km
    const km = 1000 * K;
    g.strokeStyle = '#e3f7f0';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(14, 226);
    g.lineTo(14, 230);
    g.lineTo(14 + km, 230);
    g.lineTo(14 + km, 226);
    g.stroke();
    g.font = '600 8px system-ui';
    g.fillText('1 km', 14 + km / 2, 223);

    LANDMARKS.forEach((lm, i) => {
        const px = X((lm.lx ?? lm.x) + S0);
        const py = Y((lm.lz ?? lm.z) + N0);
        const done = visited.has(lm.id);
        const above = i !== 1 && i % 2 === 0;
        const tag = above ? Math.min(46, py - 31) : py + 32;
        const ink = done ? '#175346' : '#703614';
        g.strokeStyle = ink;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px, tag);
        g.stroke();
        disc(px, py, 5, '#ffffde');
        disc(px, py, 3, ink);
        disc(px, tag, 19, target?.id === lm.id ? '#ffac37' : '#fbf3db');
        disc(px, tag, 16, ink);
        g.font = '700 20px system-ui';
        g.fillStyle = '#fff8db';
        g.fillText(i + 1, px, tag + 1);
    });
    if (player) {
        disc(X(player.x + S0), Y(player.z + N0), 10, '#fcffff');
        disc(X(player.x + S0), Y(player.z + N0), 7, '#1177f0');
    }
}
