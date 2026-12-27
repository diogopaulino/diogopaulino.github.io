/**
 * DEFESA ORBITAL — shoot 'em up vertical para o NEXUS 2.
 *
 * REGRAS
 *   Cada setor tem 4 ondas e um chefe; depois do chefe o setor seguinte repete o ciclo com
 *   vida ×(1 + 0,35·s), balas ×(1 + 0,10·s) mais rápidas e tiros mais frequentes (s = setor − 1).
 *   Pontos = valor do inimigo × multiplicador. Corrente de abates: ×1 + ⌊corrente/8⌋, até ×8;
 *   zera após 2,4 s sem abater ou ao ser atingido.
 *   Vidas: 3 (extra a cada 60.000 pontos). Tocar bala ou inimigo tira 1 vida e 1 nível de arma,
 *   salvo com escudo (S), que absorve um golpe. Começa e volta com escudo; ao voltar, 3,5 s de invencibilidade.
 *   Escudo da Terra: 100%. Inimigo que passa pela base tira 3% (leve), 5% (médio) ou 9% (pesado).
 *   Fim de jogo com 0 vidas ou escudo da Terra em 0. Vencer um chefe devolve 20%.
 * ARMA (nível 1 a 5): dano por bala 1; leques de 2, 3, 4 e 5 tiros a cada 0,11 s; do nível 4 em
 *   diante saem mísseis teleguiados a cada 0,55 s (dano 4, giro máximo 4,2 rad/s).
 * COLISÃO: círculos, |a−b|² < (ra+rb)². O raio do jogador é só o núcleo da nave (5 px).
 */
import { W, H, F, TAU, addGlow, back, clamp, easeOut, ell, glow, hgrad, layer, lerp, mod, poly, rgrad, rng, rr, smooth, store, text, vgrad } from './draw.js?v=1';

const KINDS = {
    drone: { hp: 2, r: 15, pts: 100, leak: 3 }, caca: { hp: 4, r: 17, pts: 200, leak: 3 }, broca: { hp: 3, r: 15, pts: 250, leak: 5 },
    mina: { hp: 6, r: 17, pts: 300, leak: 5 }, nave: { hp: 26, r: 34, pts: 1200, leak: 9 }
};
const SPEED = 285;
let art = null;

function buildArt() {
    const spr = (w, h, fn) => layer(w * 2, h * 2, g => { g.scale(2, 2); g.translate(w / 2, h / 2); fn(g); });
    const metal = (g, x0, x1, a, b, c) => hgrad(g, x0, x1, c, b, a, b, c);
    const player = [-1, 0, 1].map(t => spr(64, 72, g => { // inclinação lateral encolhe a asa do lado que sobe
        const l = 1 - Math.max(0, -t) * 0.35, r = 1 - Math.max(0, t) * 0.35;
        for (const [s, k] of [[-1, l], [1, r]]) {
            g.fillStyle = vgrad(g, -8, 24, '#e9f2ff', '#7fa6d8', '#24406e'); poly(g, [s * 5, -8, s * 27 * k, 14, s * 28 * k, 23, s * 14 * k, 19, s * 5, 22]); g.fill(); g.strokeStyle = 'rgba(8,20,44,.7)'; g.lineWidth = 1; g.stroke();
            g.fillStyle = '#ff5a2a'; poly(g, [s * 19 * k, 9, s * 27 * k, 15, s * 27.6 * k, 19, s * 19 * k, 13]); g.fill();
            g.fillStyle = '#22334f'; rr(g, s * 23 * k - 2, 2, 4, 17, 2); g.fill(); g.fillStyle = '#9fe8ff'; g.fillRect(s * 23 * k - 1, 1, 2, 4);
            g.fillStyle = '#2b3f63'; rr(g, s * 7 * k - 3.5, 12, 7, 15, 3); g.fill();
        }
        g.fillStyle = metal(g, -9, 9, '#ffffff', '#b9cdea', '#4a6690'); g.beginPath(); g.moveTo(0, -33); g.quadraticCurveTo(7, -18, 8, 4); g.lineTo(6, 24); g.lineTo(-6, 24); g.lineTo(-8, 4); g.quadraticCurveTo(-7, -18, 0, -33); g.fill(); g.strokeStyle = 'rgba(8,20,44,.7)'; g.lineWidth = 1; g.stroke();
        g.fillStyle = vgrad(g, -18, 4, '#d9fbff', '#1fb4e8', '#063a66'); ell(g, t * 1.2, -7, 4, 10.5); g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; ell(g, t * 1.2 - 1.3, -11, 1.1, 4); g.fill();
        g.strokeStyle = 'rgba(20,40,80,.4)'; g.beginPath(); g.moveTo(0, 6); g.lineTo(0, 22); g.stroke();
    }));
    const drone = spr(48, 40, g => {
        g.fillStyle = metal(g, -21, 21, '#c9ffd9', '#3aa66c', '#0c3a2a'); ell(g, 0, 3, 21, 9); g.fill(); g.strokeStyle = '#06231a'; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = rgrad(g, -4, -8, 1, 14, '#ffffff', '#ff9ad8', '#8a1464'); g.beginPath(); g.ellipse(0, 0, 11, 13, 0, Math.PI, 0); g.fill(); g.stroke();
        for (let i = -2; i <= 2; i++) { g.fillStyle = i % 2 ? '#ffe45a' : '#ff5a8a'; ell(g, i * 7.6, 5 - Math.abs(i) * 0.6, 2); g.fill(); }
    });
    const caca = spr(52, 52, g => {
        for (const s of [-1, 1]) { g.fillStyle = vgrad(g, -20, 20, '#ffb08a', '#c8323a', '#4a0a1c'); poly(g, [s * 4, -10, s * 23, -20, s * 24, 0, s * 13, 9, s * 5, 10]); g.fill(); g.strokeStyle = '#2a0410'; g.lineWidth = 1.2; g.stroke(); g.fillStyle = '#ffe08a'; poly(g, [s * 14, -14, s * 21, -17, s * 21.5, -9, s * 14, -6]); g.fill(); }
        g.fillStyle = metal(g, -7, 7, '#ffd9c4', '#d8484a', '#5e0e20'); g.beginPath(); g.moveTo(-7, -17); g.lineTo(7, -17); g.quadraticCurveTo(8, 6, 0, 23); g.quadraticCurveTo(-8, 6, -7, -17); g.fill(); g.stroke(); g.fillStyle = '#ffe45a'; ell(g, 0, 5, 3, 6); g.fill(); g.fillStyle = '#fff'; ell(g, -1, 3, 1, 2.4); g.fill();
    });
    const broca = spr(44, 50, g => { g.fillStyle = metal(g, -13, 13, '#fff3c0', '#e09a2a', '#5e3204'); poly(g, [-13, -18, 13, -18, 9, 2, 0, 22, -9, 2]); g.fill(); g.strokeStyle = '#3a1c02'; g.lineWidth = 1.3; g.stroke(); for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-12 + i * 2.4, -10 + i * 8); g.quadraticCurveTo(0, -5 + i * 8, 12 - i * 2.4, -13 + i * 8); g.stroke(); } g.fillStyle = '#4a4f66'; rr(g, -16, -22, 32, 8, 3); g.fill(); g.stroke(); g.fillStyle = '#7fe8ff'; g.fillRect(-10, -20, 20, 3); });
    const mina = spr(48, 48, g => { for (let i = 0; i < 8; i++) { g.save(); g.rotate(i / 8 * TAU); g.fillStyle = '#8a93b8'; poly(g, [-3.4, -12, 3.4, -12, 0, -23]); g.fill(); g.restore(); } g.fillStyle = rgrad(g, -5, -6, 1, 17, '#d8dcf6', '#5b628e', '#171a34'); ell(g, 0, 0, 15); g.fill(); g.strokeStyle = '#0a0c1c'; g.lineWidth = 1.2; g.stroke(); g.fillStyle = '#ff3a3a'; ell(g, 0, 0, 5.4); g.fill(); g.fillStyle = '#ffd0c0'; ell(g, -1.4, -1.6, 1.8); g.fill(); });
    const nave = spr(108, 88, g => {
        for (const s of [-1, 1]) { g.fillStyle = vgrad(g, -30, 34, '#b9a8ff', '#5a3fb8', '#1a0f48'); poly(g, [s * 10, -28, s * 44, -34, s * 51, 6, s * 40, 30, s * 28, 12, s * 10, 18]); g.fill(); g.strokeStyle = '#0c0628'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#23145c'; poly(g, [s * 22, -22, s * 40, -26, s * 43, -8, s * 24, -4]); g.fill(); g.fillStyle = '#ff7ad0'; for (let i = 0; i < 3; i++) g.fillRect(s * (27 + i * 5) - 1.5, -18 + i, 3, 9); g.fillStyle = '#3c3f5e'; rr(g, s * 40 - 5, 18, 10, 22, 3); g.fill(); g.stroke(); g.fillStyle = '#ffb347'; ell(g, s * 40, 38, 3); g.fill(); }
        g.fillStyle = metal(g, -17, 17, '#e6dcff', '#7a5ce0', '#25155e'); g.beginPath(); g.moveTo(-14, -36); g.lineTo(14, -36); g.quadraticCurveTo(20, 6, 0, 40); g.quadraticCurveTo(-20, 6, -14, -36); g.fill(); g.stroke(); g.fillStyle = rgrad(g, -3, -8, 1, 14, '#fff', '#ff6ad0', '#6a0a52'); ell(g, 0, -4, 9, 13); g.fill(); g.stroke();
    });
    const boss = spr(330, 190, g => { // "Colheitadeira": arco blindado com garras
        g.lineWidth = 2; g.strokeStyle = '#0a0a18';
        for (const s of [-1, 1]) {
            g.fillStyle = vgrad(g, -60, 80, '#8fa0c8', '#3c4874', '#10142e'); g.beginPath(); g.moveTo(s * 30, -62); g.bezierCurveTo(s * 110, -78, s * 160, -40, s * 156, 20); g.lineTo(s * 142, 84); g.lineTo(s * 124, 38); g.bezierCurveTo(s * 118, 6, s * 84, -4, s * 40, 8); g.closePath(); g.fill(); g.stroke();
            g.strokeStyle = 'rgba(190,210,255,.35)'; g.lineWidth = 1.5; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(s * (50 + i * 22), -58 + i * i * 2.2); g.lineTo(s * (48 + i * 19), 2 + i * 3); g.stroke(); } g.strokeStyle = '#0a0a18'; g.lineWidth = 2;
            g.fillStyle = '#c4362e'; poly(g, [s * 96, -52, s * 128, -36, s * 136, -14, s * 104, -30]); g.fill(); g.stroke(); g.fillStyle = '#e8eefc'; poly(g, [s * 142, 84, s * 134, 60, s * 150, 52]); g.fill();
            for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#ffd23a' : '#23283f'; poly(g, [s * (44 + i * 8), -2, s * (52 + i * 8), -2, s * (48 + i * 8), 8, s * (40 + i * 8), 8]); g.fill(); }
        }
        g.fillStyle = metal(g, -48, 48, '#dbe4fb', '#6573a4', '#1a2044'); g.beginPath(); g.moveTo(-38, -74); g.lineTo(38, -74); g.lineTo(50, -16); g.quadraticCurveTo(36, 44, 0, 62); g.quadraticCurveTo(-36, 44, -50, -16); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#1b2040'; poly(g, [-26, -66, 26, -66, 32, -40, -32, -40]); g.fill(); for (let i = 0; i < 5; i++) { g.fillStyle = '#7fe8ff'; g.fillRect(-22 + i * 9.6, -60, 6, 12); }
        g.fillStyle = '#0a0c1e'; ell(g, 0, 4, 29); g.fill(); g.strokeStyle = '#98a6d0'; g.lineWidth = 4; g.stroke();
    });
    const pod = spr(56, 56, g => { g.fillStyle = rgrad(g, -7, -8, 2, 25, '#f2f5ff', '#7d8abc', '#1a2046'); ell(g, 0, 0, 23); g.fill(); g.strokeStyle = '#0a0a18'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#2a3158'; rr(g, -6, 6, 12, 21, 3); g.fill(); g.stroke(); g.fillStyle = '#ff8a3a'; ell(g, 0, 0, 8); g.fill(); g.fillStyle = '#ffe9b0'; ell(g, -2, -2, 3); g.fill(); });
    const white = im => layer(im.width, im.height, g => { g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, im.width, im.height); });
    const orb = (c1, c2) => spr(26, 26, g => { g.fillStyle = rgrad(g, 0, 0, 2, 13, c1, c2, 'rgba(0,0,0,0)'); g.fillRect(-13, -13, 26, 26); g.fillStyle = c1; ell(g, 0, 0, 6.6); g.fill(); g.fillStyle = '#fff'; ell(g, 0, 0, 4); g.fill(); });
    const bolt = spr(14, 40, g => { g.fillStyle = vgrad(g, -20, 20, 'rgba(120,230,255,0)', 'rgba(60,190,255,.7)', 'rgba(40,120,255,0)'); ell(g, 0, 0, 6, 19); g.fill(); g.fillStyle = vgrad(g, -14, 12, '#ffffff', '#bff4ff', 'rgba(120,220,255,.2)'); ell(g, 0, -2, 2.3, 12); g.fill(); });
    const missile = spr(14, 28, g => { g.fillStyle = metal(g, -4, 4, '#fff', '#c8d2e6', '#5a6684'); rr(g, -3.5, -10, 7, 18, 3); g.fill(); g.fillStyle = '#ff5a2a'; poly(g, [-3.5, -6, 0, -13, 3.5, -6]); g.fill(); poly(g, [-6, 9, -3, 2, 3, 2, 6, 9]); g.fill(); });
    const cap = Object.fromEntries([['P', '#ff5a2a'], ['S', '#35c8ff'], ['B', '#ffd23a'], ['T', '#5dff7a']].map(([l, c]) => [l, spr(44, 44, g => { g.fillStyle = rgrad(g, 0, 0, 6, 22, 'rgba(255,255,255,.35)', c, 'rgba(0,0,0,0)'); g.fillRect(-22, -22, 44, 44); rr(g, -14, -14, 28, 28, 8); g.fillStyle = vgrad(g, -14, 14, '#fff', c, '#1a1030'); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); text(g, l, 0, 8, { size: 22, font: F.heavy, weight: 'normal', align: 'center', stroke: '#160a28', lw: 4 }); })]));
    // Explosão: 14 quadros de bola de fogo com casca que esfria e se rasga.
    const rnd = rng(5), boom = Array.from({ length: 14 }, (_, f) => layer(128, 128, g => {
        const k = f / 13, r2 = rng(40); g.translate(64, 64);
        for (let i = 0; i < 26; i++) { const a = r2() * TAU, d = r2() * 40 * easeOut(k * 1.2 + 0.1), rr0 = (9 + r2() * 15) * (1 - k * 0.55), h = 48 - k * 44 + r2() * 8, x = Math.cos(a) * d, y = Math.sin(a) * d; g.globalCompositeOperation = k < 0.55 ? 'lighter' : 'source-over'; g.globalAlpha = (1 - k) * (k < 0.55 ? 0.5 : 0.42); g.fillStyle = rgrad(g, x, y, 0, rr0, `hsl(${h},100%,${92 - k * 62}%)`, `hsla(${h - 14},95%,${58 - k * 44}%,.7)`, 'rgba(0,0,0,0)'); g.fillRect(x - rr0, y - rr0, rr0 * 2, rr0 * 2); }
    }));
    // Fundo: nebulosa ladrilhável na vertical
    const neb = layer(W, 960, g => {
        g.fillStyle = '#03030d'; g.fillRect(0, 0, W, 960);
        g.globalCompositeOperation = 'lighter'; const put = (x, y, r, c) => { for (const o of [-960, 0, 960]) { g.fillStyle = rgrad(g, x, y + o, 0, r, c, 'rgba(0,0,0,0)'); g.fillRect(x - r, y + o - r, r * 2, r * 2); } };
        for (let i = 0; i < 90; i++) { const t = i / 90, x = 320 + Math.sin(t * TAU) * 190 + (rnd() - 0.5) * 200, y = t * 960; put(x, y, 70 + rnd() * 130, `hsla(${[262, 292, 205, 330][(rnd() * 4) | 0]},85%,${38 + rnd() * 16}%,${0.05 + rnd() * 0.075})`); }
        for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${190 + rnd() * 65 | 0},${200 + rnd() * 50 | 0},255,${0.15 + rnd() * 0.5})`; ell(g, rnd() * W, rnd() * 960, 0.4 + rnd() * 0.8); g.fill(); }
        g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 16; i++) put(rnd() * W, rnd() * 960, 60 + rnd() * 80, 'rgba(2,2,10,.28)');
    });
    const moon = layer(260, 260, g => {
        g.save(); ell(g, 130, 130, 118); g.clip(); g.fillStyle = rgrad(g, 84, 80, 10, 190, '#dfe2ee', '#8f93aa', '#2b2d42', '#07070f'); g.fillRect(0, 0, 260, 260);
        for (let i = 0; i < 42; i++) { const x = rnd() * 260, y = rnd() * 260, r = 3 + rnd() ** 3 * 26; g.fillStyle = 'rgba(30,30,54,.22)'; ell(g, x, y, r); g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0.4, 2.7); g.stroke(); }
        g.fillStyle = hgrad(g, 100, 250, 'rgba(0,0,0,0)', 'rgba(3,3,12,.92)'); g.fillRect(0, 0, 260, 260); g.restore();
    });
    const giant = layer(420, 420, g => { // gigante gasoso com anéis
        const ring = (a0, a1) => { for (let i = 0; i < 26; i++) { g.strokeStyle = `hsla(${32 + i * 2},50%,${55 + (i * 7) % 22}%,${0.28 + ((i * 5) % 7) * 0.05})`; g.lineWidth = 2.2; g.beginPath(); g.ellipse(210, 210, 142 + i * 2.3, (142 + i * 2.3) * 0.24, -0.35, a0, a1); g.stroke(); } };
        ring(Math.PI, TAU); g.save(); ell(g, 210, 210, 104); g.clip(); g.save(); g.translate(210, 210); g.rotate(-0.35); for (let y = -112; y < 112; y += 4) { const h = 24 + Math.sin(y * 0.11) * 14 + Math.sin(y * 0.31) * 6; g.fillStyle = `hsl(${h},62%,${46 + Math.sin(y * 0.17) * 13}%)`; g.fillRect(-120, y, 240, 4.6); } g.fillStyle = 'rgba(190,60,30,.55)'; ell(g, 34, 28, 21, 10); g.fill(); g.restore(); g.fillStyle = rgrad(g, 160, 150, 20, 175, 'rgba(255,255,255,.18)', 'rgba(0,0,0,.12)', 'rgba(2,0,12,.93)'); g.fillRect(100, 100, 220, 220); g.restore(); ring(0, Math.PI);
    });
    const earth = layer(W, 130, g => {
        const cy = 1560, R = 1500; g.fillStyle = rgrad(g, W / 2, cy, R - 12, R + 62, 'rgba(120,210,255,.95)', 'rgba(50,140,255,.36)', 'rgba(20,60,200,0)'); g.fillRect(0, 0, W, 130);
        g.save(); ell(g, W / 2, cy, R); g.clip(); g.fillStyle = vgrad(g, 58, 130, '#2f86d8', '#0d3b86', '#04163c'); g.fillRect(0, 50, W, 80);
        for (const [x, y, w, h] of [[120, 104, 150, 15], [250, 122, 90, 10], [452, 96, 120, 13], [560, 116, 110, 14]]) { g.fillStyle = '#2c7a46'; g.beginPath(); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, k = 0.72 + rnd() * 0.45; g.lineTo(x + Math.cos(a) * w * k * 0.6, y + Math.sin(a) * h * k); } g.fill(); }
        for (let i = 0; i < 34; i++) { g.fillStyle = `rgba(255,255,255,${0.10 + rnd() * 0.25})`; ell(g, rnd() * W, 74 + rnd() * 56, 20 + rnd() * 60, 1.4 + rnd() * 3.4, (rnd() - 0.5) * 0.1); g.fill(); } g.restore();
    });
    const en = { drone, caca, broca, mina, nave, boss, pod };
    return { player, en, flash: Object.fromEntries(Object.entries(en).map(([k, v]) => [k, white(v)])), pink: orb('#ff5ac0', 'rgba(255,40,160,.5)'), amber: orb('#ffb02e', 'rgba(255,110,20,.5)'), bolt, missile, cap, boom, neb, moon, giant, earth };
}

export class DefesaOrbital {
    constructor({ sound, rumble }) {
        this.sound = sound; this.rumble = rumble;
        this.art = art ||= buildArt();
        this.keys = {}; this.time = 0; this.scroll = 0;
        this.save = store.get('orbital', {});
        const rnd = rng(3);
        this.stars = Array.from({ length: 110 }, (_, i) => ({ x: rnd() * W, y: rnd() * H, v: [26, 62, 140][i % 3], s: [0.8, 1.1, 1.4][i % 3], a: [0.35, 0.5, 0.65][i % 3] }));
        this.shots = Array.from({ length: 90 }, () => ({ on: false })); this.foe = Array.from({ length: 320 }, () => ({ on: false }));
        this.parts = Array.from({ length: 420 }, () => ({ l: 0 })); this.pi = 0;
        this.reset(); this.state = 'title'; this.st = 0; this.menu = 0;
    }

    reset() {
        this.p = { x: W / 2, y: 392, vx: 0, tilt: 0, lv: 1, shield: 1, bombs: 2, lives: 3, inv: 2, dead: 0, cd: 0, mcd: 0 };
        this.en = []; this.caps = []; this.fx = []; this.pops = []; this.rings = []; this.score = 0; this.chain = 0; this.chainT = 0; this.wave = 0; this.earth = 100; this.queue = []; this.wt = 0; this.gap = 1.6; this.boss = null; this.next1up = 60000; this.shake = 0; this.flash = 0; this.banner = null; this.kills = 0; this.earthHit = 0;
        for (const s of this.shots) s.on = false; for (const s of this.foe) s.on = false; for (const s of this.parts) s.l = 0;
    }
    get sector() { return Math.floor((this.wave - 1) / 5); }
    get mult() { return Math.min(8, 1 + Math.floor(this.chain / 8)); }

    // ───────────────────────── ondas ─────────────────────────
    startWave() {
        this.wave++; this.wt = 0; const s = this.sector, k = (this.wave - 1) % 5, q = this.queue = [];
        const add = (t, kind, x, y, path, a = 0, cap) => q.push({ t, kind, x, y, path, a, cap });
        if (k === 4) { this.banner = { t: 'ALERTA!', sub: 'Colheitadeira se aproxima', c: '#ff5040', a: 0 }; this.sound('hurt', { alarm: true }); q.push({ t: 2.4, boss: true }); return; }
        this.banner = { t: `SETOR ${s + 1} · ONDA ${k + 1}`, sub: ['Interceptar os batedores', 'Esquadrão pelos flancos', 'Campo minado à frente', 'Cruzador na escolta'][k], c: '#7fe8ff', a: 0 };
        if (k === 0) { for (let g = 0; g < 4; g++) for (let i = 0; i < 6; i++) add(1.4 + g * 2.2 + i * 0.26, 'drone', g % 2 ? 470 : 170, -24, 'sine', g % 2 ? 1 : -1, g === 1 && i === 5 ? 'P' : 0); for (let i = 0; i < 5; i++) add(10.6, 'caca', 120 + i * 100, -24 - Math.abs(i - 2) * 26, 'dive', 0, i === 2 ? 'P' : 0); }
        if (k === 1) { for (let g = 0; g < 4; g++) for (let i = 0; i < 5; i++) add(1.2 + g * 2.1 + i * 0.3, 'caca', g % 2 ? W + 20 : -20, 70 + i * 14, 'arc', g % 2 ? -1 : 1, g === 2 && i === 4 ? 'S' : 0); for (let i = 0; i < 7; i++) add(10 + i * 0.4, 'broca', 70 + i * 84, -24, 'homing', 0, i === 6 ? 'P' : 0); }
        if (k === 2) { for (let i = 0; i < 14; i++) add(1.2 + i * 0.62, 'mina', 60 + (i * 173) % 520, -26, 'fall', 0, i === 7 ? 'B' : 0); for (let i = 0; i < 10; i++) add(4 + i * 0.7, 'drone', i % 2 ? 90 : 550, -24, 'sine', i % 2 ? -1 : 1); for (let i = 0; i < 6; i++) add(11.6 + i * 0.3, 'broca', 320 + Math.sin(i * 1.6) * 230, -24, 'homing', 0, i === 3 ? 'P' : 0); }
        if (k === 3) { add(1.2, 'nave', 180, -50, 'hover', 0, 'P'); add(6, 'nave', 460, -50, 'hover', 0, 'S'); for (let i = 0; i < 12; i++) add(3 + i * 0.75, 'caca', i % 2 ? 60 + i * 12 : 580 - i * 12, -24, 'dive'); for (let i = 0; i < 8; i++) add(12.4 + i * 0.22, 'drone', 90 + i * 66, -24 - (i % 2) * 20, 'sine', i % 2 ? 1 : -1, i === 4 ? 'T' : 0); if (s > 0) add(13, 'nave', 320, -50, 'hover', 0, 'P'); }
    }
    spawn(e) {
        if (e.boss) { const hp = 1050 * (1 + 0.35 * this.sector); this.boss = { kind: 'boss', boss: true, x: W / 2, y: -110, r: 46, hp, max: hp, t: 0, ph: 0, cd: 2, hit: 0, pts: 20000, pods: [-1, 1].map(s => ({ s, hp: 150 * (1 + 0.35 * this.sector), hit: 0, a: 0, cd: 1 })), laser: 0, lx: 0 }; this.en.push(this.boss); return; }
        const k = KINDS[e.kind]; this.en.push({ ...e, ...k, hp: k.hp * (1 + 0.35 * this.sector), x0: e.x, y0: e.y, t: 0, cd: 0.7 + Math.random() * 1.4, hit: 0, vx: 0, vy: 0, rot: 0 });
    }
    fire(x, y, a, v, c = 0) { const f = this.foe.find(b => !b.on); if (!f) return; const k = v * (1 + 0.1 * this.sector); Object.assign(f, { on: true, x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, c, t: 0 }); }
    aim(x, y) { return Math.atan2(this.p.y - y, this.p.x - x); }

    moveEnemy(e, dt) {
        e.t += dt; e.cd -= dt * (1 + 0.15 * this.sector); e.hit = Math.max(0, e.hit - dt * 8); const p = this.p, t = e.t;
        if (e.boss) return this.moveBoss(e, dt);
        const ox = e.x;
        if (e.path === 'sine') { e.y = e.y0 + t * 92; e.x = e.x0 + Math.sin(t * 2) * 105 * e.a; if (e.cd <= 0 && e.y < 300) { e.cd = 2.6; this.fire(e.x, e.y + 8, this.aim(e.x, e.y), 150, 0); } }
        else if (e.path === 'dive') { e.y = e.y0 + (t < 1.6 ? t * 90 : 144 + (t - 1.6) ** 2 * 60 + (t - 1.6) * 90); e.x += clamp(p.x - e.x, -60, 60) * dt * (t < 1.6 ? 0.8 : 0.35); if (e.cd <= 0 && e.y < 270) { e.cd = 1.9; for (const d of [-0.16, 0.16]) this.fire(e.x, e.y + 14, this.aim(e.x, e.y) + d, 175, 1); } }
        else if (e.path === 'arc') { const a = t * 0.95; e.x = e.x0 + e.a * (Math.sin(a) * 420 + t * 26); e.y = e.y0 + (1 - Math.cos(a)) * 130 + t * 26; if (e.cd <= 0 && e.y < 300) { e.cd = 2.2; this.fire(e.x, e.y + 10, this.aim(e.x, e.y), 170, 1); } }
        else if (e.path === 'homing') { const v = 90 + Math.min(200, t * 130); e.vx += clamp((p.x - e.x) * 2.4 - e.vx * 1.6, -330, 330) * dt; e.x += e.vx * dt; e.y += v * dt; e.rot = -e.vx * 0.0022; }
        else if (e.path === 'fall') { e.y += 66 * dt; e.rot += dt * 1.4; if (e.cd <= 0 && e.y > 30 && e.y < 310) { e.cd = 3.4; for (let i = 0; i < 6; i++) this.fire(e.x, e.y, e.rot + i * TAU / 6, 112, 0); } }
        else if (e.path === 'hover') { e.y += (Math.min(96 + Math.sin(t) * 12, e.y + 400) - e.y) * dt * 1.3 + (t > 15 ? 60 * dt * (t - 15) : 0); e.x = e.x0 + Math.sin(t * 0.7) * 80; if (e.cd <= 0) { e.n = (e.n || 0) + 1; e.cd = e.n % 4 ? 0.32 : 1.7; for (const s of [-40, 40]) this.fire(e.x + s, e.y + 38, this.aim(e.x + s, e.y + 38) + (e.n % 4 - 1.5) * 0.12, 180, 1); if (e.n % 4 === 0) for (let i = 0; i < 9; i++) this.fire(e.x, e.y, Math.PI * (0.1 + i * 0.1), 125, 0); } }
        if (e.path !== 'homing' && e.path !== 'fall') e.rot = lerp(e.rot, clamp((ox - e.x) * 0.09, -0.5, 0.5), 0.12);
        if (e.y > 446) { e.gone = true; if (this.state === 'play') { this.earth = Math.max(0, this.earth - e.leak); this.earthHit = 1; this.rings.push({ x: e.x, y: 446, t: 0, c: '#ff5a4a', R: 70 }); this.sound('hurt', { gain: 0.6 }); this.rumble(50); this.chain = 0; if (!this.earth) this.over('O escudo da Terra caiu'); } }
        if (e.x < -90 || e.x > W + 90) e.gone = true;
    }

    moveBoss(e, dt) {
        const t = e.t; if (t < 2.4) { e.y = lerp(-110, 108, easeOut(t / 2.4)); return; }
        const k = e.hp / e.max, ph = k > 0.66 ? 0 : k > 0.33 ? 1 : 2;
        if (ph !== e.ph) { e.ph = ph; e.cd = 1.2; e.laser = 0; this.boom(e.x, e.y, 90); this.shake = 9; this.rumble(200); for (const f of this.foe) f.on = false; this.dropCap(e.x, e.y + 40, ph === 1 ? 'P' : 'S'); }
        e.x = W / 2 + Math.sin(t * (0.5 + ph * 0.14)) * 128; e.y = 108 + Math.sin(t * 1.1) * 14;
        for (const d of e.pods) { d.hit = Math.max(0, d.hit - dt * 8); if (d.hp <= 0) continue; const x = e.x + d.s * 104, y = e.y + 34; d.a = lerp(d.a, this.aim(x, y) - Math.PI / 2, 0.06); d.cd -= dt; if (d.cd <= 0) { d.n = (d.n || 0) + 1; d.cd = d.n % 5 ? 0.17 : 1.5; this.fire(x - Math.sin(d.a) * 24, y + Math.cos(d.a) * 24, d.a + Math.PI / 2, 205, 1); } }
        if (e.laser > 0) { // 1,1 s de mira, 1,3 s de feixe
            e.laser -= dt; const firing = e.laser < 1.3; e.lx = firing ? e.lx + clamp(this.p.x - e.lx, -58, 58) * dt * 1.5 : lerp(e.lx, this.p.x, 0.04); if (firing) { this.shake = Math.max(this.shake, 2.4); if (Math.abs(this.p.x - e.lx) < 23 && this.p.y > e.y) this.hurt(); }
        }
        if (e.cd > 0) return;
        e.step = (e.step || 0) + 1;
        if (ph === 0) { e.cd = 1.15; const a = this.aim(e.x, e.y + 40); for (let i = -3; i <= 3; i++) this.fire(e.x, e.y + 50, a + i * 0.19, 158, 0); }
        else if (ph === 1) { e.cd = 0.105; const a = t * 2.1; for (const s of [0, Math.PI]) this.fire(e.x, e.y + 8, a + s, 138, 0); if (e.step % 34 === 0) { this.fireRing(e, 20, 118, 1); e.cd = 0.8; } if (e.step % 80 === 0) for (const s of [-1, 1]) this.spawn({ kind: 'broca', x: e.x + s * 150, y: e.y + 60, path: 'homing' }); }
        else { if (e.laser <= 0 && e.step % 13 === 5) { e.laser = 2.4; e.lx = this.p.x; this.sound('laser', { big: true }); } e.cd = 0.36; const a = t * 1.3; for (let i = 0; i < 5; i++) this.fire(e.x, e.y + 8, a + i * TAU / 5, 148, i % 2); if (e.step % 9 === 0) this.fireRing(e, 16, 178, 1); }
    }
    fireRing(e, n, v, c) { for (let i = 0; i < n; i++) this.fire(e.x, e.y + 8, i / n * TAU + e.t, v, c); }

    // ───────────────────────── combate ─────────────────────────
    shoot(p) {
        const add = (x, y, a, m) => { const s = this.shots.find(b => !b.on); if (s) Object.assign(s, { on: true, x, y, a, vx: Math.sin(a) * (m ? 210 : 760), vy: -Math.cos(a) * (m ? 210 : 760), m, t: 0 }); };
        if (p.cd <= 0) { p.cd = 0.11; const L = p.lv, set = L === 1 ? [[-7, 0], [7, 0]] : L === 2 ? [[-13, -0.05], [0, 0], [13, 0.05]] : L === 3 ? [[-19, -0.12], [-7, 0], [7, 0], [19, 0.12]] : [[-21, -0.2], [-11, -0.06], [0, 0], [11, 0.06], [21, 0.2]]; for (const [x, a] of set) add(p.x + x, p.y - 26 + Math.abs(x) * 0.7, a, 0); if ((this.sc = (this.sc || 0) + 1) % 2) this.sound('laser', { gain: 0.35 }); }
        if (p.lv >= 4 && p.mcd <= 0) { p.mcd = p.lv === 5 ? 0.4 : 0.55; for (const s of [-1, 1]) add(p.x + s * 22, p.y + 4, s * 0.9, 1); }
    }
    bomb() {
        const p = this.p; if (!p.bombs || p.dead > 0) return; p.bombs--; this.flash = 1; this.shake = 14; this.rumble(350); this.sound('explosion', { big: true }); this.rings.push({ x: p.x, y: p.y, t: 0, c: '#ffe08a', R: 620 });
        for (const f of this.foe) if (f.on) { f.on = false; this.score += 10; this.part(f.x, f.y, 2, '#ffd23a', 90); }
        for (const e of [...this.en]) { if (e.boss) { this.damage(e, 60); for (const d of e.pods) if (d.hp > 0) { d.hp -= 45; if (d.hp <= 0) this.boom(e.x + d.s * 104, e.y + 34, 50); } } else this.damage(e, 40); }
        p.inv = Math.max(p.inv, 1.2);
    }
    damage(e, d) {
        e.hp -= d; e.hit = 1; if (e.hp > 0 || e.gone) return; e.gone = true; this.kills++; this.chain++; this.chainT = 2.4; const pts = e.pts * this.mult; this.score += pts; this.pops.push({ x: e.x, y: e.y, t: 0, s: '+' + pts, big: pts > 2000 });
        this.boom(e.x, e.y, e.boss ? 150 : e.r * 2.1); this.shake = Math.max(this.shake, e.boss ? 20 : e.r / 9); this.sound('explosion', { gain: e.boss ? 1 : 0.3 + e.r / 60, big: !!e.boss });
        if (e.cap) this.dropCap(e.x, e.y, e.cap); else if (Math.random() < 0.035) this.dropCap(e.x, e.y, 'PSBT'[Math.random() * 4 | 0]);
        if (e.boss) { this.boss = null; this.rumble(600); for (const f of this.foe) f.on = false; for (let i = 0; i < 9; i++) this.fx.push({ x: e.x + (Math.random() - 0.5) * 260, y: e.y + (Math.random() - 0.5) * 120, r: 60 + Math.random() * 50, t: -i * 0.13 }); this.rings.push({ x: e.x, y: e.y, t: 0, c: '#ffd6a0', R: 420 }); this.flash = 0.9; this.earth = Math.min(100, this.earth + 20); this.banner = { t: `SETOR ${this.sector + 1} LIVRE`, sub: 'Escudo da Terra +20%', c: '#6dff7a', a: 0 }; this.gap = 4.5; this.dropCap(e.x - 40, e.y, 'P'); this.dropCap(e.x + 40, e.y, 'B'); this.sound('checkpoint'); }
        if (this.score >= this.next1up) { this.next1up += 60000; this.p.lives++; this.sound('powerup'); this.pops.push({ x: this.p.x, y: this.p.y - 40, t: 0, s: 'VIDA EXTRA', big: true }); }
    }
    dropCap(x, y, k) { this.caps.push({ x: clamp(x, 30, W - 30), y, k, t: 0 }); }
    part(x, y, n, c, v) { for (let i = 0; i < n; i++) { const p = this.parts[this.pi = (this.pi + 1) % 420], a = Math.random() * TAU, s = v * (0.2 + Math.random()); p.x = x; p.y = y; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; p.l = p.L = 0.3 + Math.random() * 0.6; p.c = c; p.s = 1 + Math.random() * 2; } }
    boom(x, y, r) { this.fx.push({ x, y, r, t: 0 }); this.rings.push({ x, y, t: 0, c: '#ffc07a', R: r * 1.5 }); this.part(x, y, Math.min(46, 8 + r * 0.4 | 0), '#ffb347', 90 + r * 2.4); this.part(x, y, 6, '#ffffff', 130 + r * 2); }
    hurt() {
        const p = this.p; if (p.inv > 0 || p.dead > 0 || this.state !== 'play') return; this.rumble(260); this.shake = 11;
        if (p.shield) { p.shield = 0; p.inv = 1.4; this.sound('hurt'); this.rings.push({ x: p.x, y: p.y, t: 0, c: '#5fd8ff', R: 90 }); this.part(p.x, p.y, 24, '#5fd8ff', 240); return; }
        this.boom(p.x, p.y, 64); this.sound('explosion', { gain: 0.9 }); this.sound('hurt'); p.lives--; p.lv = Math.max(1, p.lv - 1); this.chain = 0; p.dead = 1.3; for (const f of this.foe) if (f.on && Math.hypot(f.x - p.x, f.y - p.y) < 190) f.on = false; if (p.lives <= 0) this.over('Todas as naves perdidas');
    }
    over(why) { if (this.state !== 'play') return; this.state = 'over'; this.st = 0; this.why = why; const s = this.save; this.record = this.score > (s.score || 0); if (this.record) { s.score = this.score; s.wave = this.sector + 1; store.set('orbital', s); } this.sound('gameOver'); if (!this.earth) { this.flash = 1; this.shake = 20; this.p.dead = 99; this.boom(this.p.x, this.p.y, 70); } }

    step(dt) {
        const p = this.p, k = this.keys, play = this.state === 'play'; this.wt += dt;
        this.shake = Math.max(0, this.shake - dt * 22); this.flash = Math.max(0, this.flash - dt * 1.8); this.earthHit = Math.max(0, this.earthHit - dt * 1.6);
        if (this.chainT > 0 && (this.chainT -= dt) <= 0) this.chain = 0;
        if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0 && p.lives > 0) { p.x = W / 2; p.y = 392; p.inv = 3.5; p.shield = 1; p.bombs = Math.max(p.bombs, 2); } }
        else if (play) {
            const ix = (k.right ? 1 : 0) - (k.left ? 1 : 0), iy = (k.down ? 1 : 0) - (k.up ? 1 : 0), n = ix && iy ? 0.7071 : 1, sp = SPEED * (k.x || k.r ? 0.5 : 1);
            p.vx = lerp(p.vx, ix * sp * n, 1 - Math.exp(-dt * 16)); p.vy = lerp(p.vy || 0, iy * sp * n, 1 - Math.exp(-dt * 16)); p.x = clamp(p.x + p.vx * dt, 34, W - 34); p.y = clamp(p.y + p.vy * dt, 74, 424); p.tilt = lerp(p.tilt, ix, 1 - Math.exp(-dt * 10));
            p.inv -= dt; p.cd -= dt; p.mcd -= dt; if (k.a) this.shoot(p);
        }
        // ondas
        if (play) { while (this.queue.length && this.queue.some(q => q.t <= this.wt)) this.spawn(this.queue.splice(this.queue.findIndex(q => q.t <= this.wt), 1)[0]); if (!this.queue.length && !this.en.length && (this.gap -= dt) <= 0) { this.gap = 1.4; this.startWave(); } }
        for (const e of this.en) this.moveEnemy(e, dt);
        // tiros do jogador
        for (const s of this.shots) if (s.on) {
            s.t += dt;
            if (s.m) { let best = null, bd = 1e9; for (const e of this.en) { const d = (e.x - s.x) ** 2 + (e.y - s.y) ** 2; if (d < bd && e.y > -20) { bd = d; best = e; } } if (best) { const want = Math.atan2(best.x - s.x, s.y - best.y), da = mod(want - s.a + Math.PI, TAU) - Math.PI; s.a += clamp(da, -4.2 * dt, 4.2 * dt); } const v = 210 + Math.min(330, s.t * 520); s.vx = Math.sin(s.a) * v; s.vy = -Math.cos(s.a) * v; if (Math.random() < 0.6) this.part(s.x, s.y + 6, 1, '#ff9a4a', 20); }
            s.x += s.vx * dt; s.y += s.vy * dt; if (s.y < -30 || s.y > H + 20 || s.x < -20 || s.x > W + 20 || s.t > 4) { s.on = false; continue; }
            for (const e of this.en) {
                if (e.gone || e.y < -30) continue; const rr2 = e.r + 7;
                if (e.boss) { let used = false; for (const d of e.pods) if (d.hp > 0 && (s.x - e.x - d.s * 104) ** 2 + (s.y - e.y - 34) ** 2 < 900) { d.hp -= s.m ? 4 : 1; d.hit = 1; used = true; if (d.hp <= 0) { this.boom(e.x + d.s * 104, e.y + 34, 60); this.sound('explosion', { gain: 0.8 }); this.score += 3000 * this.mult; this.damage(e, 40); } break; } if (used) { s.on = false; this.part(s.x, s.y, 2, '#fff2c0', 90); break; } }
                if ((s.x - e.x) ** 2 + (s.y - e.y) ** 2 < rr2 * rr2) { s.on = false; this.damage(e, s.m ? 4 : 1); this.part(s.x, s.y, 2, '#bff4ff', 110); break; }
            }
        }
        // balas inimigas
        for (const f of this.foe) if (f.on) { f.x += f.vx * dt; f.y += f.vy * dt; f.t += dt; if (f.x < -16 || f.x > W + 16 || f.y < -16 || f.y > H) f.on = false; else if (p.dead <= 0 && (f.x - p.x) ** 2 + (f.y - p.y) ** 2 < 100) { f.on = false; this.hurt(); } }
        if (p.dead <= 0 && play) for (const e of this.en) if (!e.gone && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < (e.r + 7) ** 2) { if (p.inv <= 0 && !e.boss) this.damage(e, 20); this.hurt(); }
        this.en = this.en.filter(e => !e.gone);
        for (const c of this.caps) { c.t += dt; c.y += (c.t < 0.6 ? -20 : 66) * dt; c.x = clamp(c.x + Math.cos(c.t * 2) * 38 * dt, 24, W - 24); if (p.dead <= 0 && (c.x - p.x) ** 2 + (c.y - p.y) ** 2 < 34 * 34) { c.got = true; this.take(c.k); } }
        this.caps = this.caps.filter(c => !c.got && c.y < H + 20);
        for (const f of this.fx) f.t += dt; this.fx = this.fx.filter(f => f.t < 0.62); for (const r of this.rings) r.t += dt * 2.1; this.rings = this.rings.filter(r => r.t < 1); for (const o of this.pops) o.t += dt; this.pops = this.pops.filter(o => o.t < 0.9);
        for (const q of this.parts) if (q.l > 0) { q.l -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.97; q.vy *= 0.97; }
        if (this.banner && (this.banner.a += dt) > 2.4) this.banner = null;
    }
    take(k) { const p = this.p; this.sound('powerup'); let s; if (k === 'P') { if (p.lv < 5) { p.lv++; s = `ARMA NV ${p.lv}`; } else { this.score += 5000; s = '+5000'; } } else if (k === 'S') { p.shield = 1; s = 'ESCUDO'; } else if (k === 'B') { p.bombs = Math.min(5, p.bombs + 1); s = 'BOMBA +1'; } else { this.earth = Math.min(100, this.earth + 15); s = 'TERRA +15%'; } this.pops.push({ x: p.x, y: p.y - 34, t: 0, s, big: true }); this.rings.push({ x: p.x, y: p.y, t: 0, c: '#bff4ff', R: 60 }); }

    // ───────────────────────── controle ─────────────────────────
    pad(b, down) {
        this.keys[b] = down; if (!down) return; const ok = () => this.sound('uiOk'), mv = () => this.sound('uiMove');
        if (this.state === 'title') { if (b === 'start' || b === 'a') { ok(); this.reset(); this.state = 'play'; this.st = 0; } }
        else if (this.state === 'play') { if (b === 'start') { ok(); this.state = 'pause'; this.menu = 0; } else if (b === 'select') this.quit(); else if (b === 'b' || b === 'y') this.bomb(); }
        else if (this.state === 'pause') { if (b === 'start') { ok(); this.state = 'play'; } if (b === 'select') this.quit(); if (b === 'up' || b === 'down') { this.menu = mod(this.menu + (b === 'up' ? -1 : 1), 3); mv(); } if (b === 'a') { ok(); this.keys = {}; if (this.menu === 0) this.state = 'play'; else if (this.menu === 1) { this.reset(); this.state = 'play'; } else this.quit(); } }
        else if (this.state === 'over' && this.st > 1.2) { if (b === 'a' || b === 'start') { ok(); this.reset(); this.state = 'play'; } else if (b === 'b' || b === 'select') this.quit(); }
    }
    quit() { this.sound('uiOk'); this.reset(); this.state = 'title'; this.st = 0; }
    suspend() { this.keys = {}; if (this.state === 'play') { this.state = 'pause'; this.menu = 0; } }
    dispose() { }

    update(dt) {
        this.time += dt; this.st += dt; if (this.state === 'pause') return; this.scroll += dt;
        for (const s of this.stars) { s.y += s.v * dt; if (s.y > H) { s.y -= H + 4; s.x = Math.random() * W; } }
        if (this.state !== 'title') for (let left = dt; left > 1e-5; left -= 1 / 60) this.step(Math.min(left, 1 / 60));
    }

    // ───────────────────────── desenho ─────────────────────────
    draw(g) {
        const A = this.art, p = this.p; g.save(); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        if (this.shake > 0.1) g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
        const ny = mod(this.scroll * 13, 960); g.drawImage(A.neb, 0, ny - 960); if (ny < H) g.drawImage(A.neb, 0, ny);
        const gy = mod(this.scroll * 9 + 330, 1500) - 440; g.globalAlpha = 0.72; g.drawImage(A.giant, 300, gy); g.globalAlpha = 1; const my = mod(this.scroll * 15 + 900, 1900) - 280; g.drawImage(A.moon, 34, my);
        for (const s of this.stars) { g.fillStyle = `rgba(215,232,255,${s.a})`; g.fillRect(s.x, s.y, s.s, s.s + s.v * 0.03); }
        g.drawImage(A.earth, -8, 352, W + 16, 130);
        if (this.state !== 'title') { const e = this.earth / 100; g.globalCompositeOperation = 'lighter'; g.strokeStyle = this.earthHit > 0 ? `rgba(255,90,70,${0.35 + this.earthHit * 0.6})` : `hsla(${lerp(0, 190, e)},100%,65%,${0.28 + 0.1 * Math.sin(this.time * 3)})`; g.lineWidth = 3 + this.earthHit * 6; g.beginPath(); g.arc(W / 2, 1904, 1500, -Math.PI / 2 - 0.23, -Math.PI / 2 + 0.23); g.stroke(); g.globalCompositeOperation = 'source-over'; }
        if (this.state === 'title') { g.restore(); return this.drawTitle(g); }

        g.globalCompositeOperation = 'lighter';
        for (const s of this.shots) if (s.on) { if (s.m) continue; if (s.a) { g.save(); g.translate(s.x, s.y); g.rotate(s.a); g.drawImage(A.bolt, -7, -20, 14, 40); g.restore(); } else g.drawImage(A.bolt, s.x - 7, s.y - 20, 14, 40); }
        g.globalCompositeOperation = 'source-over';
        for (const s of this.shots) if (s.on && s.m) { g.save(); g.translate(s.x, s.y); g.rotate(s.a); g.drawImage(A.missile, -7, -14, 14, 28); g.restore(); addGlow(g, '#ff9a4a', s.x - Math.sin(s.a) * 12, s.y + Math.cos(s.a) * 12, 9, 0.8); }
        for (const e of this.en) this.drawEnemy(g, e);
        for (const c of this.caps) { const s = 1 + Math.sin(c.t * 6) * 0.06; g.save(); g.translate(c.x, c.y); g.scale(s, s); g.drawImage(A.cap[c.k], -22, -22, 44, 44); g.restore(); }
        if (p.dead <= 0) this.drawPlayer(g, p.x, p.y, p.tilt, p);
        g.globalCompositeOperation = 'lighter';
        for (const r of this.rings) { const R = r.R * easeOut(r.t); g.globalAlpha = (1 - r.t) * 0.8; g.strokeStyle = r.c; g.lineWidth = 1 + 7 * (1 - r.t); ell(g, r.x, r.y, R); g.stroke(); } g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        for (const f of this.fx) if (f.t >= 0) { const i = Math.min(13, f.t / 0.62 * 14 | 0), d = f.r * 2.4; g.drawImage(A.boom[i], f.x - d / 2, f.y - d / 2, d, d); if (f.t < 0.12) { g.globalCompositeOperation = 'lighter'; addGlow(g, '#fff0c0', f.x, f.y, f.r * 1.9, 1 - f.t * 7); g.globalCompositeOperation = 'source-over'; } }
        g.globalCompositeOperation = 'lighter'; for (const q of this.parts) if (q.l > 0) { g.globalAlpha = q.l / q.L; g.strokeStyle = q.c; g.lineWidth = q.s; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.035, q.y - q.vy * 0.035); g.stroke(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        // Balas inimigas por cima de tudo: nunca podem se esconder atrás de efeito.
        for (const f of this.foe) if (f.on) { const s = 26 + Math.sin(f.t * 16) * 2.4; g.drawImage(f.c ? A.amber : A.pink, f.x - s / 2, f.y - s / 2, s, s); }
        for (const o of this.pops) text(g, o.s, o.x, o.y - o.t * 34, { size: o.big ? 19 : 14, font: F.heavy, weight: 'normal', align: 'center', fill: `rgba(255,236,150,${1 - o.t ** 3})`, stroke: `rgba(10,4,30,${0.8 * (1 - o.t)})`, lw: 4 });
        g.restore();
        if (this.flash > 0) { g.fillStyle = `rgba(255,250,235,${this.flash * 0.85})`; g.fillRect(0, 0, W, H); }
        this.drawHud(g); if (this.state === 'pause') this.drawPause(g); if (this.state === 'over') this.drawOver(g);
    }

    drawPlayer(g, x, y, tilt, p) {
        const A = this.art; if (p && p.inv > 0 && mod(this.time, 0.14) < 0.05) return;
        g.globalCompositeOperation = 'lighter'; for (const s of [-7, 7]) { const f = 0.8 + Math.random() * 0.5; g.drawImage(glow('#3fa8ff'), x + s - 7, y + 14, 14, 40 * f); g.drawImage(glow('#ffffff'), x + s - 3.5, y + 18, 7, 20 * f); } g.globalCompositeOperation = 'source-over';
        g.drawImage(A.player[tilt < -0.4 ? 0 : tilt > 0.4 ? 2 : 1], x - 32, y - 36, 64, 72);
        if (!p) return; if (this.keys.a && p.cd > 0.06) { g.globalCompositeOperation = 'lighter'; addGlow(g, '#9fe8ff', x, y - 30, 16, 0.8); g.globalCompositeOperation = 'source-over'; }
        if (p.shield) { g.globalCompositeOperation = 'lighter'; g.fillStyle = rgrad(g, x, y, 18, 42, 'rgba(60,180,255,0)', 'rgba(60,180,255,.16)', 'rgba(130,230,255,.55)'); ell(g, x, y, 41 + Math.sin(this.time * 5) * 1.5); g.fill(); g.globalCompositeOperation = 'source-over'; }
        if (this.keys.x || this.keys.r) { g.fillStyle = '#fff'; ell(g, x, y, 4.6); g.fill(); g.fillStyle = '#ff3a6a'; ell(g, x, y, 3); g.fill(); }
    }
    drawEnemy(g, e) {
        const A = this.art, im = A.en[e.kind], w = im.width / 2, h = im.height / 2; g.save(); g.translate(e.x, e.y);
        if (e.boss) {
            g.globalCompositeOperation = 'lighter'; for (const s of [-60, 60]) g.drawImage(glow('#ff7a3a'), s - 16, -120, 32, 74 + Math.random() * 12); g.globalCompositeOperation = 'source-over'; g.drawImage(im, -w / 2, -h / 2, w, h);
            const pulse = 0.75 + 0.25 * Math.sin(e.t * (4 + e.ph * 4)), col = ['#4fd8ff', '#ffb02e', '#ff3a5a'][e.ph]; g.fillStyle = rgrad(g, 0, 4, 2, 24 * pulse, '#fff', col, 'rgba(20,10,40,.6)'); ell(g, 0, 4, 24); g.fill(); g.globalCompositeOperation = 'lighter'; addGlow(g, col, 0, 4, 62 * pulse, 0.8); g.globalCompositeOperation = 'source-over';
            for (const d of e.pods) { g.save(); g.translate(d.s * 104, 34); if (d.hp > 0) { g.rotate(d.a); g.drawImage(A.en.pod, -28, -28, 56, 56); if (d.hit > 0) { g.globalAlpha = d.hit * 0.7; g.drawImage(A.flash.pod, -28, -28, 56, 56); } } else { g.fillStyle = '#120a14'; ell(g, 0, 0, 17); g.fill(); if (Math.random() < 0.4) addGlow(g, '#ff7a3a', (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, 14, 0.8); } g.restore(); }
            if (e.laser > 0) { const lx = e.lx - e.x, fire = e.laser < 1.3; g.globalCompositeOperation = 'lighter'; if (fire) { const bw = 34 * Math.min(1, (1.3 - e.laser) * 8, e.laser * 6) * (0.9 + Math.random() * 0.2); g.fillStyle = hgrad(g, lx - bw, lx + bw, 'rgba(255,40,90,0)', '#ff3a6a', '#ffffff', '#ff3a6a', 'rgba(255,40,90,0)'); poly(g, [-10, 14, 10, 14, lx + bw, 90, lx + bw, H, lx - bw, H, lx - bw, 90]); g.fill(); } else { g.strokeStyle = `rgba(255,80,110,${0.4 + 0.4 * Math.sin(e.t * 40)})`; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 14); g.lineTo(lx, 90); g.lineTo(lx, H); g.stroke(); } g.globalCompositeOperation = 'source-over'; }
        } else {
            g.rotate(e.rot); if (e.kind === 'caca' || e.kind === 'nave') { g.globalCompositeOperation = 'lighter'; g.drawImage(glow('#ff7a3a'), -9, -h / 2 - 10, 18, 26); g.globalCompositeOperation = 'source-over'; } if (e.kind === 'mina' && mod(e.t, 0.7) < 0.2) addGlow(g, '#ff3a3a', 0, 0, 26, 0.9);
            g.drawImage(im, -w / 2, -h / 2, w, h);
        }
        if (e.hit > 0) { g.globalAlpha = e.hit * (e.boss ? 0.35 : 0.8); g.drawImage(A.flash[e.kind], -w / 2, -h / 2, w, h); } g.restore();
    }

    drawHud(g) {
        const p = this.p, o = (s, x, y, size, fill, align = 'left') => text(g, s, x, y, { size, font: F.heavy, weight: 'normal', align, fill, stroke: 'rgba(4,4,20,.85)', lw: 5 });
        o('PONTOS', 36, 40, 13, '#8fd8ff'); o(String(this.score).padStart(7, '0'), 36, 64, 25, '#fff'); o('RECORDE', 604, 40, 13, '#8fd8ff', 'right'); o(String(Math.max(this.save.score || 0, this.score)).padStart(7, '0'), 604, 64, 25, '#ffe45a', 'right');
        if (this.mult > 1) { o(`×${this.mult}`, 186, 65, 28, '#ff7ad0'); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(188, 70, 40, 4); g.fillStyle = '#ff7ad0'; g.fillRect(188, 70, 40 * clamp(this.chainT / 2.4), 4); }
        for (let i = 0; i < Math.min(5, p.lives); i++) g.drawImage(this.art.player[1], 34 + i * 25, 428, 24, 27); for (let i = 0; i < p.bombs; i++) { g.fillStyle = rgrad(g, 170 + i * 17, 440, 1, 8, '#fff6c0', '#ffb02e', '#7a3a04'); ell(g, 172 + i * 17, 442, 6.6); g.fill(); }
        // arma e escudo da Terra
        o('ARMA', 292, 447, 13, '#8fd8ff', 'right'); for (let i = 0; i < 5; i++) { g.fillStyle = i < p.lv ? '#ff8a3a' : 'rgba(255,255,255,.18)'; g.fillRect(299 + i * 13, 436, 10, 11); }
        const e = this.earth / 100; o('TERRA', 446, 447, 13, e < 0.35 && mod(this.time, 0.5) < 0.25 ? '#ff5040' : '#8fd8ff', 'right'); rr(g, 453, 436, 152, 12, 4); g.fillStyle = 'rgba(4,4,20,.75)'; g.fill(); g.fillStyle = `hsl(${lerp(0, 190, e)},95%,55%)`; if (e > 0) { rr(g, 455, 438, 148 * e, 8, 3); g.fill(); }
        const b = this.boss; if (b && b.t > 1.6) { o('COLHEITADEIRA', 345, 40, 13, '#ffb0a0', 'center'); rr(g, 250, 48, 190, 12, 4); g.fillStyle = 'rgba(4,4,20,.8)'; g.fill(); g.fillStyle = hgrad(g, 252, 438, '#ff3a5a', '#ffb02e'); g.fillRect(252, 50, 186 * clamp(b.hp / b.max), 8); g.fillStyle = 'rgba(4,4,20,.9)'; for (const k of [1 / 3, 2 / 3]) g.fillRect(252 + 186 * k, 48, 2, 12); }
        if (this.banner && this.state === 'play') { const n = this.banner, a = Math.min(1, n.a * 4, (2.4 - n.a) * 3), y = 208; g.save(); g.globalAlpha = a; g.fillStyle = hgrad(g, 0, W, 'rgba(4,8,40,0)', 'rgba(4,8,40,.78)', 'rgba(4,8,40,0)'); g.fillRect(0, y - 46, W, 84); g.fillStyle = hgrad(g, 0, W, 'rgba(0,0,0,0)', n.c, 'rgba(0,0,0,0)'); g.fillRect(0, y - 47, W, 2); g.fillRect(0, y + 37, W, 2); g.restore(); g.globalAlpha = a; text(g, n.t, W / 2 + (1 - easeOut(n.a * 3)) * 200, y, { size: 38, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: n.c, stroke: 'rgba(4,4,20,.9)', lw: 8 }); text(g, n.sub, W / 2, y + 27, { size: 18, align: 'center' }); g.globalAlpha = 1; }
        if (this.wave === 1 && this.wt < 6 && !this.banner && this.state === 'play') text(g, 'A atira · B bomba · X mira lenta', W / 2, 250, { size: 17, align: 'center', stroke: 'rgba(4,4,20,.9)', lw: 5 });
    }
    logo(g, y, s) {
        g.save(); g.translate(W / 2, y); g.scale(s, s); const t = (str, yy, size, c1, c2) => { text(g, str, 0, yy + 4, { size, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: '#04051c', stroke: '#04051c', lw: 18, max: 540 }); text(g, str, 0, yy, { size, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: vgrad(g, yy - size * 0.75, yy, '#ffffff', c1, c2), stroke: c2, lw: 3, max: 540 }); }; t('DEFESA', -34, 74, '#9fe4ff', '#1b6fd8'); t('ORBITAL', 46, 92, '#ffe08a', '#e8501a'); g.restore();
    }
    drawTitle(g) {
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6; g.drawImage(glow('#2f6fff'), 20, 40, 600, 200); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; this.logo(g, 146, back(this.st * 1.6));
        const y = 318 + Math.sin(this.time * 1.8) * 6, x = W / 2 + Math.sin(this.time * 0.9) * 60; this.drawPlayer(g, x, y, Math.cos(this.time * 0.9), null);
        if (mod(this.time, 1) < 0.66) text(g, 'APERTE START', W / 2, 262, { size: 27, font: F.heavy, weight: 'normal', align: 'center', fill: '#fff', stroke: '#04051c', lw: 7 });
        const s = this.save; text(g, s.score ? `RECORDE ${s.score}  ·  SETOR ${s.wave || 1}` : 'NENHUM RECORDE AINDA', W / 2, 400, { size: 17, align: 'center', fill: '#ffe45a', stroke: '#04051c', lw: 5 }); text(g, '© 2004 ESTÚDIO GARAGEM', W / 2, 446, { size: 13, weight: 'normal', align: 'center', fill: '#cfe6ff', stroke: '#04051c', lw: 4 });
    }
    drawPause(g) { g.fillStyle = 'rgba(3,3,20,.7)'; g.fillRect(0, 0, W, H); text(g, 'PAUSA', W / 2, 172, { size: 62, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: '#9fe4ff', stroke: '#1b6fd8', lw: 4 }); ['Continuar', 'Recomeçar', 'Sair para o menu'].forEach((l, i) => text(g, (i === this.menu ? '► ' : '') + l, W / 2, 238 + i * 42, { size: 26, align: 'center', fill: i === this.menu ? '#ffe45a' : '#c4d6f2' })); }
    drawOver(g) {
        const a = clamp(this.st * 1.4); g.fillStyle = `rgba(3,3,20,${a * 0.72})`; g.fillRect(0, 0, W, H); const s = back(this.st * 1.8); g.save(); g.translate(W / 2, 156); g.scale(s, s); text(g, 'FIM DE JOGO', 0, 0, { size: 66, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: '#ff6a5a', stroke: '#3a0410', lw: 10 }); g.restore();
        if (this.st < 0.7) return; text(g, this.why, W / 2, 196, { size: 20, align: 'center', fill: '#ffd0c8' }); text(g, `Pontos: ${this.score}`, W / 2, 252, { size: 32, font: F.heavy, weight: 'normal', align: 'center' }); text(g, `Setor ${this.sector + 1}  ·  ${this.kills} abates`, W / 2, 284, { size: 19, align: 'center', fill: '#c4d6f2' }); if (this.record) text(g, 'NOVO RECORDE!', W / 2, 326, { size: 28, font: F.heavy, weight: 'normal', align: 'center', fill: mod(this.time, 0.4) < 0.2 ? '#ffe45a' : '#ff7ad0' }); text(g, 'A tentar de novo     B menu', W / 2, 372, { size: 18, align: 'center', fill: '#c4d6f2' });
    }
}
