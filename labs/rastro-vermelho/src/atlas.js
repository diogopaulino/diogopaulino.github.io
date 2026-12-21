/** Carta da fronteira. Norte à direita na carta dobrada, para cima na bússola. */
import { LANDMARKS, terrainHeight, roadX, clamp } from './simulation.js?v=16';

// Interpola a interseção de cada curva de nível com as arestas da quadrícula.
// Só recalcula o relevo da bússola ao atravessar o limite de uma folha.
function relief(width, height, step, sample) {
    const sheet = document.createElement('canvas');
    sheet.width = width;
    sheet.height = height;
    const c = sheet.getContext('2d');
    c.fillStyle = '#e3c99c';
    c.fillRect(0, 0, width, height);
    c.strokeStyle = '#79533165';
    c.lineWidth = 1.25;
    const row = new Float32Array(width / step + 1);
    for (let i = 0; i < row.length; i++) row[i] = sample(i * step, 0);
    c.beginPath();
    for (let y = 0; y < height; y += step) {
        let a = row[0], d = row[0] = sample(0, y + step);
        for (let i = 1; i < row.length; i++) {
            const x = (i - 1) * step, b = row[i], e = row[i] = sample(x + step, y + step);
            const slope = clamp((b + e - a - d) / step + .18, 0, .55);
            c.fillStyle = `rgba(118,72,29,${slope * .25})`;
            c.fillRect(x, y, step, step);
            const low = Math.min(a, b, d, e), high = Math.max(a, b, d, e);
            for (let h = Math.floor(low / 3 + 1) * 3; h <= high; h += 3) {
                let begin = true;
                const point = (u, v) => {
                    if (begin) c.moveTo(x + u * step, y + v * step);
                    else c.lineTo(x + u * step, y + v * step);
                    begin = !begin;
                };
                if ((a < h) !== (b < h)) point((h - a) / (b - a), 0);
                if ((b < h) !== (e < h)) point(1, (h - b) / (e - b));
                if ((d < h) !== (e < h)) point((h - d) / (e - d), 1);
                if ((a < h) !== (d < h)) point(0, (h - a) / (d - a));
            }
            a = b;
            d = e;
        }
    }
    c.stroke();
    return sheet;
}

let local;
export function drawRelief(c, player, scale) {
    if (!local || Math.abs(player.x - local.x) > 44 || Math.abs(player.z - local.z) > 44) {
        const { x, z } = player;
        const sheet = relief(384, 384, 8, (u, v) => terrainHeight(x + (u - 192) / scale, z - (v - 192) / scale));
        local = { x, z, sheet };
    }
    c.drawImage(local.sheet, -72 + (local.x - player.x) * scale, -72 + (player.z - local.z) * scale);
}

let base;
function drawChart(canvas, p, selected, stage) {
    base ??= relief(1080, 276, 12, (u, v) => terrainHeight(v - 138, u - 36));
    const c = canvas.getContext('2d');
    c.drawImage(base, 0, 0);
    const patina = c.createRadialGradient(532, 127, 48, 532, 127, 555);
    patina.addColorStop(0, '#fff2c745');
    patina.addColorStop(1, '#6738174a');
    c.fillStyle = patina;
    c.fillRect(0, 0, 1080, 276);
    c.strokeStyle = '#674c34';
    c.lineWidth = 2;
    c.strokeRect(10, 10, 1060, 256);
    c.strokeRect(14, 14, 1052, 248);
    c.fillStyle = '#51341f';
    c.textAlign = 'left';
    c.font = 'italic 31px Georgia';
    c.fillText('Pradaria Dourada', 74, 63);
    c.fillText('Cânion Encarnado', 640, 240);
    c.fillText('N ➝', 946, 63);
    c.lineWidth = 6;
    c.setLineDash([12, 6]);
    c.beginPath();
    for (let z = -22; z < 1030; z += 3) c.lineTo(z + 36, 138 + roadX(z));
    c.stroke();
    c.setLineDash([]);
    c.font = 'bold 34px Georgia';
    c.textAlign = 'center';
    for (const { x, z, id } of LANDMARKS) {
        const u = z + 36, v = x + 138;
        c.fillStyle = id === stage ? '#8f281d' : id < stage ? '#284535' : '#48352a';
        c.strokeStyle = '#fae9b6';
        c.beginPath();
        c.arc(u, v, id === selected ? 33 : 24, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = '#ffefc7';
        c.fillText(id + 1, u, v + 11);
    }
    // Marcador do cavaleiro deslocado para não cobrir o número da parada.
    const x = clamp(p.z + 36, 34, 1046), y = clamp(p.x + 138, 20, 256);
    c.translate(x, y < 138 ? y + 46 : y - 46);
    if (y < 138) c.rotate(Math.PI);
    c.fillStyle = '#942116';
    c.beginPath();
    c.moveTo(0, 11);
    c.lineTo(-17, -19);
    c.lineTo(17, -19);
    c.closePath();
    c.stroke();
    c.fill();
    c.resetTransform();
}

export function openAtlas(el, player, stage) {
    const canvas = el.querySelector('canvas');
    const select = el.querySelector('select');
    const output = el.querySelector('p');
    if (!select.options.length) {
        LANDMARKS.forEach(l => select.add(new Option('', String(l.id))));
    }
    for (const l of LANDMARKS) {
        const mark = l.id < stage ? '✓' : l.id === stage ? '◆' : '·';
        select.options[l.id].text = `${mark}  ${l.id + 1}. ${l.name}`;
    }
    select.value = String(Math.min(stage, LANDMARKS.length - 1));
    const show = () => {
        const l = LANDMARKS[Number(select.value)];
        const distance = Math.round(Math.hypot(l.x - player.x, l.z - player.z));
        const status = l.id < stage ? 'Descanso disponível' : l.id === stage ? l.action : 'Adiante na trilha';
        output.textContent = `${status} · ${distance} m${l.enemies && l.id >= stage ? ' · Risco de emboscada' : ''}`;
        drawChart(canvas, player, l.id, stage);
    };
    select.onchange = show;
    show();
}
