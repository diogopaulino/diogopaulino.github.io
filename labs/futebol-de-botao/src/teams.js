/**
 * Times fictícios, materiais dos botões e o desenho dos escudos em canvas.
 * Nenhum clube real aparece aqui, nem em nome, nem em escudo.
 */

/** `force` vai de 1 a 5 e só pesa no campeonato: nível do adversário e placar dos outros jogos. */
export const TEAMS = [
    { id: 'caramelo', name: 'Vira-Lata Caramelo', short: 'CAR', c1: '#c67a2c', c2: '#3b1d0c', c3: '#f6e2b8', shape: 'escudo', pattern: 'faixa', symbol: 'pata', material: 'galalite', force: 4, note: 'Não tem dono, mas tem torcida.' },
    { id: 'madrugada', name: 'Real Madrugada', short: 'MAD', c1: '#4b2a83', c2: '#efe6ff', c3: '#f3c94b', shape: 'circulo', pattern: 'liso', symbol: 'lua', material: 'madreperola', force: 5, note: 'Só rende depois da meia-noite.' },
    { id: 'sofa', name: 'Atlético Sofá', short: 'SOF', c1: '#17694a', c2: '#f4ead0', c3: '#d98e2b', shape: 'escudo', pattern: 'metade', symbol: 'sofa', material: 'acrilico', force: 2, note: 'Joga em casa. Sempre.' },
    { id: 'boleto', name: 'Unidos do Boleto', short: 'BOL', c1: '#b3201c', c2: '#f7f1e6', c3: '#17161a', shape: 'losango', pattern: 'liso', symbol: 'barras', material: 'galalite', force: 3, note: 'Vence todo dia 10.' },
    { id: 'gambiarra', name: 'Gambiarra Esporte Clube', short: 'GAM', c1: '#efb71d', c2: '#17181c', c3: '#d8dce2', shape: 'circulo', pattern: 'listras', symbol: 'raio', material: 'tampa', force: 4, note: 'Funciona. Não mexe.' },
    { id: 'soneca', name: 'Sociedade Soneca', short: 'SON', c1: '#3d7fc4', c2: '#f1f6fb', c3: '#12315c', shape: 'escudo', pattern: 'cruz', symbol: 'zzz', material: 'acrilico', force: 1, note: 'Só mais cinco minutos.' },
    { id: 'chapa', name: 'Pão na Chapa F.C.', short: 'PAO', c1: '#dd6b22', c2: '#fbeccb', c3: '#5a2c12', shape: 'circulo', pattern: 'faixa', symbol: 'pao', material: 'coco', force: 3, note: 'Entra em campo às seis da manhã.' },
    { id: 'varal', name: 'Estrela do Varal', short: 'VAR', c1: '#d63f7c', c2: '#e9fbfa', c3: '#0f7f86', shape: 'losango', pattern: 'xadrez', symbol: 'estrela', material: 'madreperola', force: 3, note: 'Se chover, recolhe o time.' }
];

export const MATERIALS = [
    { id: 'galalite', name: 'Galalite', note: 'Marmorizada, pesada, brilho de bolinha de gude.' },
    { id: 'acrilico', name: 'Acrílico em camadas', note: 'Anéis de cor sob o verniz.' },
    { id: 'madreperola', name: 'Madrepérola', note: 'Muda de cor conforme a luz.' },
    { id: 'coco', name: 'Casca de coco', note: 'Lixada na calçada, como se fazia.' },
    { id: 'tampa', name: 'Tampa de relógio', note: 'Aro de metal e vidro abaulado.' }
];

export const SHAPES = [['escudo', 'Escudo'], ['circulo', 'Círculo'], ['losango', 'Losango']];
export const PATTERNS = [['liso', 'Liso'], ['faixa', 'Faixa'], ['listras', 'Listras'], ['metade', 'Metades'], ['cruz', 'Cruz'], ['xadrez', 'Xadrez']];
export const SYMBOLS = [['pata', 'Pata'], ['lua', 'Lua'], ['sofa', 'Sofá'], ['barras', 'Código de barras'], ['raio', 'Raio'], ['zzz', 'Soneca'], ['pao', 'Pão'], ['estrela', 'Estrela'], ['nada', 'Só as letras']];

export const teamById = (id, custom) => (id === 'meu' && custom ? custom : TEAMS.find(t => t.id === id) ?? TEAMS[0]);

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const luminance = hex => {
    const [r, g, b] = rgb(hex).map(v => (v / 255) ** 2.2);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Distância de cor entre dois times: abaixo de ~90 o visitante joga com as cores trocadas. */
export function clash(a, b) {
    const p = rgb(a.c1), q = rgb(b.c1);
    return Math.hypot((p[0] - q[0]) * 0.8, (p[1] - q[1]) * 1.1, (p[2] - q[2]) * 0.7) < 90;
}

export const away = t => ({ ...t, c1: t.c2, c2: t.c1 });

/** Tira o que não presta de um time montado ou lido do aparelho. */
export function cleanTeam(t) {
    const base = TEAMS[0], hex = v => /^#[0-9a-f]{6}$/i.test(v ?? '');
    const pick = (v, list, d) => (list.some(o => (o.id ?? o[0]) === v) ? v : d);
    const name = String(t?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Meu Time';
    const letters = name.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase();
    return {
        id: 'meu', name, short: (letters + 'FC').slice(0, 3), force: 3, note: 'Montado em casa.',
        c1: hex(t?.c1) ? t.c1 : base.c1, c2: hex(t?.c2) ? t.c2 : base.c2, c3: hex(t?.c3) ? t.c3 : base.c3,
        shape: pick(t?.shape, SHAPES, 'escudo'), pattern: pick(t?.pattern, PATTERNS, 'faixa'),
        symbol: pick(t?.symbol, SYMBOLS, 'estrela'), material: pick(t?.material, MATERIALS, 'galalite')
    };
}

// ---------- escudo ----------

function outline(g, shape, r) {
    g.beginPath();
    if (shape === 'circulo') g.arc(0, 0, r, 0, Math.PI * 2);
    else if (shape === 'losango') {
        const k = r * 1.08;
        g.moveTo(0, -k);
        g.quadraticCurveTo(k * 0.62, -k * 0.62, k, 0);
        g.quadraticCurveTo(k * 0.62, k * 0.62, 0, k);
        g.quadraticCurveTo(-k * 0.62, k * 0.62, -k, 0);
        g.quadraticCurveTo(-k * 0.62, -k * 0.62, 0, -k);
    } else {
        g.moveTo(-r * 0.86, -r * 0.88);
        g.quadraticCurveTo(-r * 0.4, -r * 0.74, 0, -r * 1.0);
        g.quadraticCurveTo(r * 0.4, -r * 0.74, r * 0.86, -r * 0.88);
        g.bezierCurveTo(r * 0.98, r * 0.1, r * 0.72, r * 0.72, 0, r * 1.06);
        g.bezierCurveTo(-r * 0.72, r * 0.72, -r * 0.98, r * 0.1, -r * 0.86, -r * 0.88);
    }
    g.closePath();
}

function pattern(g, kind, r, color) {
    g.fillStyle = color;
    if (kind === 'faixa') {
        g.save();
        g.rotate(-0.62);
        g.fillRect(-r * 2, -r * 0.3, r * 4, r * 0.6);
        g.restore();
    } else if (kind === 'listras') for (let i = -2; i <= 2; i++) g.fillRect((i * 0.46 - 0.115) * r, -r * 1.2, r * 0.23, r * 2.4);
    else if (kind === 'metade') g.fillRect(0, -r * 1.2, r * 1.2, r * 2.4);
    else if (kind === 'cruz') {
        g.fillRect(-r * 0.17, -r * 1.2, r * 0.34, r * 2.4);
        g.fillRect(-r * 1.2, -r * 0.3, r * 2.4, r * 0.34);
    } else if (kind === 'xadrez') {
        const s = r * 0.42;
        for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) if ((i + j) & 1) g.fillRect(i * s, j * s, s, s);
    }
}

const star = (g, r, n = 5, k = 0.42) => {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
        const a = -Math.PI / 2 + i * Math.PI / n, q = i & 1 ? r * k : r;
        g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    g.closePath();
    g.fill();
};

const blob = (g, x, y, rx, ry, a = 0) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    g.fill();
};

/** Símbolos num quadro de −1 a 1. */
const DRAW = {
    pata(g) {
        g.beginPath();
        g.moveTo(0, -0.12);
        g.bezierCurveTo(0.42, -0.12, 0.7, 0.4, 0.52, 0.66);
        g.bezierCurveTo(0.36, 0.86, 0.18, 0.62, 0, 0.64);
        g.bezierCurveTo(-0.18, 0.62, -0.36, 0.86, -0.52, 0.66);
        g.bezierCurveTo(-0.7, 0.4, -0.42, -0.12, 0, -0.12);
        g.fill();
        blob(g, -0.66, -0.12, 0.17, 0.25, -0.5);
        blob(g, -0.25, -0.5, 0.18, 0.28, -0.12);
        blob(g, 0.25, -0.5, 0.18, 0.28, 0.12);
        blob(g, 0.66, -0.12, 0.17, 0.25, 0.5);
    },
    lua(g) {
        g.beginPath();
        g.arc(-0.05, 0, 0.8, 0.95, Math.PI * 2 - 0.95);
        g.arc(0.3, 0, 0.66, Math.PI * 2 - 1.3, 1.3, true);
        g.closePath();
        g.fill();
        g.save();
        g.translate(0.5, -0.12);
        star(g, 0.3);
        g.restore();
    },
    sofa(g) {
        g.beginPath();
        g.roundRect(-0.62, -0.5, 1.24, 0.66, 0.2);
        g.roundRect(-0.92, -0.16, 0.34, 0.7, 0.14);
        g.roundRect(0.58, -0.16, 0.34, 0.7, 0.14);
        g.roundRect(-0.62, 0.2, 1.24, 0.34, 0.06);
        g.fill();
        g.fillRect(-0.76, 0.54, 0.12, 0.2);
        g.fillRect(0.64, 0.54, 0.12, 0.2);
    },
    barras(g) {
        let x = -0.78;
        for (const [w, s] of [[0.1, 0.06], [0.05, 0.08], [0.16, 0.06], [0.05, 0.05], [0.08, 0.1], [0.18, 0.06], [0.05, 0.07], [0.1, 0.05], [0.14, 0.07], [0.06, 0]]) {
            g.fillRect(x, -0.62, w, 1.24);
            x += w + s;
        }
    },
    raio(g) {
        g.beginPath();
        for (const [x, y] of [[0.2, -0.95], [-0.5, 0.12], [-0.06, 0.12], [-0.24, 0.95], [0.54, -0.2], [0.08, -0.2]]) g.lineTo(x, y);
        g.closePath();
        g.fill();
    },
    zzz(g) {
        for (const [x, y, s] of [[-0.42, 0.42, 0.62], [0.16, -0.06, 0.46], [0.58, -0.46, 0.32]]) {
            const h = s * 0.5, t = s * 0.24;
            g.beginPath();
            for (const [a, b] of [[-h, -h], [h, -h], [h, -h + t], [-h + t * 1.5, h - t], [h, h - t], [h, h], [-h, h], [-h, h - t], [h - t * 1.5, -h + t], [-h, -h + t]]) g.lineTo(x + a, y + b);
            g.closePath();
            g.fill();
        }
    },
    pao(g, back) {
        g.save();
        g.rotate(-0.42);
        blob(g, 0, 0, 0.94, 0.5);
        g.strokeStyle = back;
        g.lineWidth = 0.09;
        g.lineCap = 'round';
        for (const x of [-0.42, 0, 0.42]) {
            g.beginPath();
            g.moveTo(x - 0.1, -0.26);
            g.quadraticCurveTo(x + 0.12, 0, x - 0.02, 0.24);
            g.stroke();
        }
        g.restore();
    },
    estrela(g) { star(g, 0.92); },
    nada() {}
};

/** Escudo completo, centrado em (cx, cy) com raio r. */
export function badge(g, team, cx, cy, r) {
    g.save();
    g.translate(cx, cy);
    outline(g, team.shape, r);
    g.fillStyle = team.c3;
    g.fill();
    outline(g, team.shape, r * 0.94);
    g.fillStyle = team.c2;
    g.fill();
    outline(g, team.shape, r * 0.85);
    g.save();
    g.clip();
    g.fillStyle = team.c1;
    g.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
    pattern(g, team.pattern, r, team.c2);
    g.restore();
    // medalhão atrás do símbolo: garante leitura sobre qualquer padrão
    const only = team.symbol === 'nada', busy = team.pattern !== 'liso';
    if (busy) {
        g.beginPath();
        g.arc(0, 0, r * 0.52, 0, Math.PI * 2);
        g.fillStyle = team.c1;
        g.fill();
        g.lineWidth = r * 0.05;
        g.strokeStyle = team.c3;
        g.stroke();
    }
    const ink = Math.abs(luminance(team.c1) - luminance(team.c2)) > 0.18 ? team.c2 : luminance(team.c1) > 0.3 ? '#17161a' : '#fff8ea';
    g.fillStyle = ink;
    if (only) {
        g.font = `${r * 0.5}px "Titan One", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(team.short, 0, r * 0.04);
    } else {
        const s = r * (busy ? 0.39 : 0.52);
        g.save();
        g.scale(s, s);
        DRAW[team.symbol](g, team.c1);
        g.restore();
    }
    g.restore();
}

/** Escudo num canvas novo, para a interface. */
export function badgeCanvas(team, size = 96) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    badge(c.getContext('2d'), team, size / 2, size / 2, size * 0.45);
    return c;
}

/**
 * Atlas das fichas do time: dez discos (camisas 2 a 11), 4 × 3 células. Cada disco traz o escudo e o
 * número; a borda do disco sangra para fora do círculo para o filtro não puxar cor da vizinha.
 */
export function faceAtlas(team, cell) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = cell * 4;
    c.height = cell * 3;
    const face = team.material === 'tampa' ? team.c1 : team.c2;
    const ink = luminance(face) > 0.3 ? (luminance(team.c1) < 0.25 && team.material !== 'tampa' ? team.c1 : luminance(team.c3) < 0.2 ? team.c3 : '#17161a') : '#fff8ea';
    for (let i = 0; i < 10; i++) {
        const x = (i % 4) * cell, y = Math.floor(i / 4) * cell;
        g.fillStyle = face;
        g.fillRect(x, y, cell, cell);
        g.save();
        g.beginPath();
        g.rect(x, y, cell, cell);
        g.clip();
        badge(g, team, x + cell / 2, y + cell * 0.4, cell * 0.27);
        g.fillStyle = ink;
        g.font = `${cell * 0.23}px "Titan One", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(i + 2), x + cell / 2, y + cell * 0.815);
        g.restore();
    }
    return c;
}
