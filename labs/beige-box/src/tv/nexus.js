/**
 * NEXUS 2 — console fictício de 128 bits: abertura em 3D por software, menu,
 * navegador do memory card, leitura do disco e hospedagem dos jogos.
 * Interface de um jogo: update(dt), draw(g), pad(botao, apertado), suspend(), dispose().
 */
import { W, H, F, TAU, addGlow, back, clamp, easeOut, ell, fmtTime, glow, hgrad, layer, lerp, mod, noise, pad2, poly, rgrad, rng, rr, smooth, store, text, vgrad } from './draw.js?v=1';
import { TurboNoturno } from './turbo.js?v=1';
import { DefesaOrbital } from './orbital.js?v=1';
import { relogio } from '../relogio.js?v=1';

const TITLES = { turbo: TurboNoturno, orbital: DefesaOrbital };
const TIPS = {
    turbo: ['Toque no freio ao entrar na curva para derrapar.', 'Derrapagem enche o nitro. Direcional para cima solta.', 'O vácuo atrás dos rivais também rende velocidade.'],
    orbital: ['Segure A para atirar sem parar. B solta a bomba.', 'Naves que passam por você ferem o escudo da Terra.', 'Inimigo abatido em sequência aumenta o multiplicador.']
};
const BOOT = 8.2, DISC = 2.4, LOAD = 3.2;

export class Nexus {
    constructor({ sound, rumble }) {
        this.sound = sound; this.rumble = rumble;
        this.on = false; this.disc = null;
        this.state = 'off'; this.t = 0; this.clock = 0;
        this.visible = false; this.game = null; this.sel = 0; this.slot = 0;
        this.cfg = store.get('nexus-cfg', { video: 0, lingua: 0, dica: 1 });
        const rnd = rng(2004);
        // Cada partida jogada ergue mais uma torre na abertura.
        const n = Math.min(72, 42 + store.get('plays', 0) * 3);
        const cells = Array.from({ length: 100 }, (_, i) => i).sort(() => rnd() - 0.5).slice(0, n);
        this.towers = cells.map(i => ({ x: (i % 10 - 4.5) * 2.6 + (rnd() - 0.5) * 0.7, z: (Math.floor(i / 10) - 4.5) * 2.6 + (rnd() - 0.5) * 0.7, h: 0.7 + rnd() ** 1.7 * 7.5, w: 0.55 + rnd() * 0.5, hue: 186 + rnd() * 70 }));
        this.cubes = Array.from({ length: 16 }, () => ({ a: rnd() * TAU, r: 3 + rnd() * 5, y: (rnd() - 0.5) * 7, s: 0.3 + rnd() * 0.7, sp: 0.1 + rnd() * 0.25, hue: 180 + rnd() * 90 }));
        this.orbs = Array.from({ length: 12 }, (_, i) => ({ a: rnd() * TAU, r: 4 + rnd() * 9, y: 1 + rnd() * 7, sp: (0.4 + rnd()) * (i % 2 ? 1 : -1) }));
        this.backdrop = layer(W, H, g => {
            g.fillStyle = rgrad(g, W * 0.5, H * 0.44, 10, 460, '#174a78', '#0a2148', '#050a20', '#010106'); g.fillRect(0, 0, W, H);
            g.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 26; i++) { const x = rnd() * W, y = rnd() * H, r = 60 + rnd() * 150; g.fillStyle = rgrad(g, x, y, 0, r, `hsla(${180 + rnd() * 80},80%,50%,.07)`, 'rgba(0,0,0,0)'); g.fillRect(x - r, y - r, r * 2, r * 2); }
        });
    }

    get fast() { return this.state === 'game' || this.state === 'boot'; }
    get inGame() { return this.on && this.state === 'game'; }

    toggle() {
        this.on = !this.on;
        this.drop();
        this.go(this.on ? 'boot' : 'off');
        if (this.on) this.sound('consoleBoot');
    }
    setDisc(d) {
        this.disc = d;
        if (!this.on || this.state === 'boot') return;
        this.drop();
        this.go(d ? 'disc' : 'menu');
    }
    setVisible(v) {
        if (this.visible && !v && this.game) this.game.suspend();
        this.visible = v;
    }
    go(s) { this.state = s; this.t = 0; }
    drop() { if (this.game) { this.game.dispose(); this.game = null; } }

    pad(b, down) {
        if (!this.on) return;
        if (this.state === 'game') return this.game.pad(b, down);
        if (!down) return;
        if (this.state === 'boot' && this.t > 1 && (b === 'start' || b === 'a')) { this.t = Math.max(this.t, BOOT - 0.5); return; }
        const move = () => this.sound('uiMove'), ok = () => this.sound('uiOk');
        if (this.state === 'menu') {
            if (b === 'up' || b === 'down') { this.sel = 1 - this.sel; move(); }
            if (b === 'a' || b === 'start') { ok(); this.go(this.sel ? 'config' : 'browser'); this.slot = 0; }
        } else if (this.state === 'browser') {
            const n = this.saves().length;
            if (b === 'left' || b === 'right') { this.slot = mod(this.slot + (b === 'left' ? -1 : 1), n); move(); }
            if (b === 'up' || b === 'down') { this.slot = mod(this.slot + 3, 6) % n; move(); }
            if (b === 'b' || b === 'select') { ok(); this.go('menu'); }
        } else if (this.state === 'config') {
            const keys = ['video', 'lingua', 'dica'], k = keys[this.slot], len = [3, 3, 2][this.slot];
            if (b === 'up' || b === 'down') { this.slot = mod(this.slot + (b === 'up' ? -1 : 1), 3); move(); }
            if (b === 'left' || b === 'right' || b === 'a') { this.cfg[k] = mod(this.cfg[k] + (b === 'left' ? -1 : 1), len); store.set('nexus-cfg', this.cfg); move(); }
            if (b === 'b' || b === 'select') { ok(); this.go('menu'); }
        } else if (this.state === 'bad' && (b === 'a' || b === 'b' || b === 'start')) { this.go('menu'); ok(); }
    }

    update(dt) {
        this.t += dt; this.clock += dt;
        if (this.state === 'boot' && this.t >= BOOT) this.go(this.disc ? 'disc' : 'menu');
        else if (this.state === 'disc' && this.t >= DISC) this.go(TITLES[this.disc?.id] ? 'load' : 'bad');
        else if (this.state === 'load' && this.t >= LOAD) {
            store.set('plays', store.get('plays', 0) + 1);
            this.game = new TITLES[this.disc.id]({ sound: this.sound, rumble: this.rumble });
            this.go('game');
        }
        if (this.state === 'game') this.game.update(dt);
    }

    draw(g) {
        const s = this.state;
        if (s === 'game') return this.game.draw(g);
        if (s === 'boot') this.drawBoot(g);
        else if (s === 'disc') this.drawDisc(g);
        else if (s === 'load') this.drawLoad(g);
        else if (s === 'bad') this.drawBad(g);
        else { this.drawSpace(g); if (s === 'menu') this.drawMenu(g); else if (s === 'browser') this.drawBrowser(g); else this.drawConfig(g); }
    }

    /**
     * Câmera em (cx,cy,cz) com guinada `yaw` e inclinação `pitch`; projeção em perspectiva
     * x' = W/2 + f·x/z, y' = H/2 − f·y/z.
     */
    camera(cx, cy, cz, yaw, pitch, f = 430) {
        const sy = Math.sin(yaw), cyw = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
        return (x, y, z) => {
            x -= cx; y -= cy; z -= cz;
            const x1 = x * cyw - z * sy, z1 = x * sy + z * cyw, y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
            return z2 < 0.25 ? null : [W / 2 + f * x1 / z2, H / 2 - f * y1 / z2, z2];
        };
    }

    /** Prisma translúcido; `rot` gira em Y (e um pouco em X, se `tumble`). */
    prism(g, cam, x, y, z, w, h, hue, alpha, rot = 0, tumble = 0) {
        const p = [], c = Math.cos(rot), s = Math.sin(rot), ct = Math.cos(tumble), st = Math.sin(tumble);
        for (let i = 0; i < 8; i++) {
            let a = (i & 1 ? 1 : -1) * w, b = (i & 2 ? 1 : 0) * h - (tumble ? h / 2 : 0), d = (i & 4 ? 1 : -1) * w;
            if (tumble) { const b2 = b * ct - d * st; d = b * st + d * ct; b = b2; }
            const q = cam(x + a * c - d * s, y + b, z + a * s + d * c);
            if (!q) return;
            p.push(q);
        }
        const faces = [[0, 1, 3, 2], [5, 4, 6, 7], [4, 0, 2, 6], [1, 5, 7, 3], [2, 3, 7, 6], [4, 5, 1, 0]];
        g.lineWidth = 1.2; g.lineJoin = 'round';
        for (const pass of [0, 1]) for (let i = 0; i < 6; i++) {
            const [a, b, d, e] = faces[i].map(k => p[k]);
            const area = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
            if ((area < 0) !== !!pass) continue; // faces de trás primeiro: vidro se soma
            const top = i === 4, y0 = Math.min(a[1], b[1], d[1], e[1]), y1 = Math.max(a[1], b[1], d[1], e[1]);
            g.fillStyle = top ? `hsla(${hue},90%,80%,${alpha * 0.75})` : vgrad(g, y0, y1 + 0.1, `hsla(${hue},90%,${66 - i * 4}%,${alpha * (pass ? 0.62 : 0.3)})`, `hsla(${hue + 20},85%,34%,${alpha * (tumble ? 0.4 : 0.05)})`);
            g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.closePath(); g.fill();
            if (pass) { g.strokeStyle = `hsla(${hue},100%,88%,${alpha * (top ? 0.8 : 0.3)})`; g.stroke(); }
        }
    }

    logo(g, x, y, s, a = 1) {
        g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(s, s); g.lineCap = 'butt'; g.lineJoin = 'miter';
        // Letras de traço único, terminais retos: marca própria do console.
        const st = vgrad(g, -34, 34, '#ffffff', '#c7ecff', '#58b6f0');
        const L = (w, ...segs) => { g.lineWidth = w; g.strokeStyle = st; g.beginPath(); for (const p of segs) { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); } g.stroke(); };
        g.transform(1, 0, -0.12, 1, 0, 0);
        L(9, [-196, 30, -196, -24, -150, 24, -150, -30], [-124, -25.5, -78, -25.5], [-124, 0, -84, 0], [-124, 25.5, -78, 25.5], [-56, -30, -10, 30], [-10, -30, -56, 30], [14, -30, 14, 25.5, 60, 25.5, 60, -30], [132, -25.5, 86, -25.5, 86, 0, 132, 0, 132, 25.5, 84, 25.5]);
        g.strokeStyle = '#ffb347'; g.lineWidth = 9; g.beginPath(); g.moveTo(162, -25.5); g.lineTo(208, -25.5); g.lineTo(208, 0); g.lineTo(166, 0); g.lineTo(166, 25.5); g.lineTo(214, 25.5); g.stroke();
        g.restore();
    }

    drawBoot(g) {
        const t = this.t, k = clamp(t / 5.2);
        g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        g.globalAlpha = smooth(0, 1.4, t); g.drawImage(this.backdrop, 0, 0); g.globalAlpha = 1;
        const field = 1 - smooth(4.9, 6, t);
        if (field > 0) {
            // Voo em espiral descendente sobre as torres, terminando num mergulho.
            const ang = 0.5 + t * 0.42, rad = lerp(17, 7, k) , hgt = lerp(15, 5.5, smooth(0, 1, k)) + smooth(4.3, 6, t) * 5;
            const cx = Math.sin(ang) * rad, cz = -Math.cos(ang) * rad, cam = this.camera(cx, hgt, cz, -ang, lerp(-0.86, -0.5, k) - smooth(4.3, 6, t) * 0.5, 400);
            const order = this.towers.map(o => [o, (o.x - cx) ** 2 + (o.z - cz) ** 2]).sort((a, b) => b[1] - a[1]);
            g.globalCompositeOperation = 'lighter';
            for (const o of this.orbs) for (let j = 7; j >= 0; j--) { const a = o.a + (t - j * 0.045) * o.sp, p = cam(Math.cos(a) * o.r, o.y + Math.sin(a * 2) * 0.7, Math.sin(a) * o.r); if (p) addGlow(g, j ? '#2f8fff' : '#9fe4ff', p[0], p[1], (j ? 90 : 170) / p[2], field * (1 - j / 8) * smooth(0.6, 1.8, t)); }
            g.globalCompositeOperation = 'source-over';
            for (const [o, d] of order) this.prism(g, cam, o.x, 0, o.z, o.w, o.h * smooth(0.2, 2.2, t), o.hue, field * clamp(1.2 - Math.sqrt(d) / 32) * 0.95, 0);
        }
        if (t > 4.9) {
            const u = t - 4.9, a = smooth(0.2, 0.9, u);
            g.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 40; i++) { const an = i * 2.4 + u, r = (1 - easeOut(u / 1.1)) * (190 + (i * 37) % 210); addGlow(g, i % 3 ? '#3fa8ff' : '#ffb347', W / 2 + Math.cos(an) * r * 1.3, 230 + Math.sin(an) * r, 15, (1 - smooth(0.8, 1.4, u)) * 0.9); }
            const fl = Math.exp(-((u - 0.95) ** 2) * 16); if (fl > 0.02) { g.globalAlpha = fl; g.drawImage(glow('#7cc8ff'), W / 2 - 430, 230 - 60, 860, 120); g.globalAlpha = 1; }
            g.globalCompositeOperation = 'source-over';
            this.logo(g, W / 2 - 6, 228, lerp(1.25, 1, easeOut(u / 1.4)), a);
            const sh = smooth(1.1, 1.8, u); if (sh) { g.globalAlpha = sh; text(g, 'sistema de entretenimento 128 bits', W / 2, 300, { size: 17, weight: 'normal', align: 'center', fill: '#bfe2ff' }); g.globalAlpha = 1; }
        }
        const out = smooth(BOOT - 0.5, BOOT, t); if (out > 0) { g.fillStyle = `rgba(0,0,0,${out})`; g.fillRect(0, 0, W, H); }
    }

    drawSpace(g) {
        g.drawImage(this.backdrop, 0, 0);
        const cam = this.camera(0, 0, -11, 0, 0, 430), t = this.clock;
        const list = this.cubes.map(c => { const a = c.a + t * c.sp; return [c, Math.cos(a) * c.r, Math.sin(a) * c.r * 0.7]; }).sort((a, b) => b[2] - a[2]);
        for (const [c, x, z] of list) this.prism(g, cam, x, c.y + Math.sin(t * 0.5 + c.a) * 0.4, z, c.s, c.s * 2, c.hue, clamp(0.85 - (z + 6) / 18) * 0.75, t * c.sp * 3 + c.a, t * 0.4 + c.a);
        const fade = 1 - smooth(0, 0.5, this.t); if (fade > 0) { g.fillStyle = `rgba(0,0,0,${fade * 0.6})`; g.fillRect(0, 0, W, H); }
        const d = relogio.agora(); text(g, `${pad2(d.getHours())}:${pad2(d.getMinutes())}`, 600, 54, { size: 20, weight: 'normal', align: 'right', fill: '#cfe9ff' });
    }

    hint(g, ...pairs) {
        let x = 600;
        for (const [k, label] of pairs.reverse()) {
            g.font = `bold 17px ${F.sans}`; const w = g.measureText(label).width; text(g, label, x - w, 440, { size: 17, fill: '#dff0ff' }); x -= w + 18;
            ell(g, x, 434, 12); g.fillStyle = { A: '#2f9e57', B: '#c23a3f', '◄►': '#53647c' }[k] || '#53647c'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke(); text(g, k, x, 439, { size: k.length > 1 ? 10 : 14, align: 'center' }); x -= 28;
        }
    }

    drawMenu(g) {
        this.logo(g, 176, 62, 0.42);
        ['Navegador', 'Configuração do sistema'].forEach((l, i) => {
            const on = i === this.sel, y = 200 + i * 52;
            if (on) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 + 0.2 * Math.sin(this.clock * 4); g.drawImage(glow('#2f8fff'), 100, y - 42, 440, 66); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
            text(g, l, W / 2, y, { size: 30, weight: on ? 'bold' : 'normal', align: 'center', fill: on ? '#ffffff' : 'rgba(180,212,240,.6)', stroke: 'rgba(0,10,40,.6)', lw: 5 });
        });
        // Convite do disco
        const a = 0.65 + 0.35 * Math.sin(this.clock * 2.6), y = 348 + Math.sin(this.clock * 2.6) * 5;
        g.save(); g.globalAlpha = a; g.translate(W / 2, y); g.scale(1, 0.4); g.fillStyle = hgrad(g, -46, 46, '#6fd0ff', '#ffffff', '#b89cff', '#6fd0ff'); ell(g, 0, 0, 46); g.fill(); g.fillStyle = '#0b2348'; ell(g, 0, 0, 12); g.fill(); g.restore();
        text(g, 'Insira um disco NEXUS 2', W / 2, 394, { size: 20, align: 'center', fill: '#dff0ff' });
        this.hint(g, ['A', 'Entrar']);
    }

    saves() {
        const tb = store.get('turbo', {}), ob = store.get('orbital', {});
        const s = [
            { name: 'Lenda do Cerrado', sub: '43h12 · Nível 61 · Vila Buriti', kb: 312, icon: 'sword', c: '#7ad64a', note: 'SAVE DO RAFA. NÃO APAGAR!' },
            { name: 'Futebol Brasuca 4', sub: 'Liga Máster · 3ª temporada', kb: 744, icon: 'ball', c: '#ffd23a', note: 'Leva 9% do cartão inteiro.' },
            { name: 'Chácara Assombrada', sub: 'Capítulo 2 · Celeiro', kb: 96, icon: 'ghost', c: '#c9b2ff', note: 'Munição: 3. Boa sorte.' }
        ];
        if (tb.best) s.unshift({ name: 'Turbo Noturno', sub: `Melhor corrida ${fmtTime(tb.best)}`, kb: 58, icon: 'car', c: '#ff4fa0', note: `Melhor volta ${fmtTime(tb.lap)}` });
        if (ob.score) s.unshift({ name: 'Defesa Orbital', sub: `Recorde ${ob.score} pontos`, kb: 41, icon: 'ship', c: '#4fd8ff', note: `Setor alcançado: ${ob.wave || 1}` });
        return s;
    }

    icon(g, kind, c, x, y, s, spin) {
        g.save(); g.translate(x, y); g.fillStyle = 'rgba(0,0,20,.45)'; ell(g, 0, 40 * s, 26 * s, 6 * s); g.fill();
        g.scale(s * Math.cos(spin) || 0.02, s); g.lineWidth = 2.5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.85)';
        const gr = vgrad(g, -30, 30, '#ffffff', c, '#1b1440'); g.fillStyle = gr;
        if (kind === 'car') { g.beginPath(); g.moveTo(-34, 16); g.lineTo(-32, 2); g.lineTo(-16, -2); g.lineTo(-6, -15); g.lineTo(14, -15); g.lineTo(24, -1); g.lineTo(34, 4); g.lineTo(34, 16); g.closePath(); g.fill(); g.stroke(); for (const w of [-19, 20]) { g.fillStyle = '#10121c'; ell(g, w, 17, 8.5); g.fill(); g.stroke(); } }
        else if (kind === 'ship') { poly(g, [0, -32, 9, -6, 32, 16, 10, 14, 6, 24, -6, 24, -10, 14, -32, 16, -9, -6]); g.fill(); g.stroke(); g.fillStyle = '#7fe8ff'; ell(g, 0, -6, 4, 9); g.fill(); }
        else if (kind === 'sword') { poly(g, [0, -36, 6, -28, 6, 8, -6, 8, -6, -28]); g.fill(); g.stroke(); g.fillStyle = '#ffce4a'; g.fillRect(-16, 8, 32, 6); g.fillRect(-3, 14, 6, 16); g.strokeRect(-16, 8, 32, 6); }
        else if (kind === 'ball') { g.fillStyle = rgrad(g, -8, -10, 2, 34, '#fff', '#e3e6ec', '#777'); ell(g, 0, 0, 27); g.fill(); g.stroke(); g.fillStyle = '#16181f'; for (let i = 0; i < 6; i++) { const a = i * TAU / 5, r = i === 5 ? 0 : 20; g.beginPath(); for (let j = 0; j < 5; j++) g.lineTo(Math.cos(a) * r + Math.cos(j * TAU / 5 + a) * 7, Math.sin(a) * r + Math.sin(j * TAU / 5 + a) * 7); g.fill(); } }
        else { g.beginPath(); g.moveTo(-22, 26); g.lineTo(-22, -6); g.arc(0, -8, 22, Math.PI, 0); g.lineTo(22, 26); g.lineTo(13, 18); g.lineTo(5, 26); g.lineTo(-4, 18); g.lineTo(-13, 26); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#20163f'; ell(g, -8, -9, 4, 6); g.fill(); ell(g, 8, -9, 4, 6); g.fill(); }
        g.restore();
    }

    drawBrowser(g) {
        const list = this.saves(), used = list.reduce((a, s) => a + s.kb, 5210);
        text(g, 'Memory Card', 44, 62, { size: 27 }); text(g, `${Math.max(0, 8000 - used)} KB livres de 8 MB`, 44, 86, { size: 17, weight: 'normal', fill: '#a9d2f5' });
        list.forEach((s, i) => {
            const x = 112 + (i % 3) * 148, y = 160 + Math.floor(i / 3) * 112, on = i === this.slot;
            if (on) { g.globalCompositeOperation = 'lighter'; addGlow(g, s.c, x, y, 82, 0.7); g.globalCompositeOperation = 'source-over'; }
            g.globalAlpha = on ? 1 : 0.7; this.icon(g, s.icon, s.c, x, y, on ? 1.15 : 0.9, on ? this.clock * 2.4 : 0.35); g.globalAlpha = 1;
        });
        const s = list[Math.min(this.slot, list.length - 1)];
        rr(g, 40, 336, 560, 72, 8); g.fillStyle = 'rgba(4,18,48,.72)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(140,205,255,.5)'; g.stroke();
        text(g, s.name, 58, 364, { size: 22 }); text(g, `${s.kb} KB`, 584, 364, { size: 18, align: 'right', fill: '#ffd28a' }); text(g, `${s.sub}  —  ${s.note}`, 58, 392, { size: 16, weight: 'normal', fill: '#cfe6fb', max: 526 });
        this.hint(g, ['◄►', 'Escolher'], ['B', 'Voltar']);
    }

    drawConfig(g) {
        text(g, 'Configuração do sistema', 44, 66, { size: 27 });
        [['Saída de vídeo', ['Antena (RF)', 'Vídeo composto', 'Vídeo componente'][this.cfg.video]], ['Idioma', ['Português', 'English', 'Español'][this.cfg.lingua]], ['Dicas na tela de carga', ['Desligadas', 'Ligadas'][this.cfg.dica]]].forEach(([l, v], i) => {
            const y = 160 + i * 62, on = i === this.slot; rr(g, 44, y - 32, 552, 48, 7); g.fillStyle = on ? 'rgba(47,143,255,.34)' : 'rgba(4,18,48,.5)'; g.fill();
            text(g, l, 62, y, { size: 21, weight: on ? 'bold' : 'normal' }); text(g, on ? `◄ ${v} ►` : v, 580, y, { size: 21, align: 'right', fill: on ? '#ffd28a' : '#a9d2f5', max: 250 });
        });
        this.hint(g, ['◄►', 'Mudar'], ['B', 'Voltar']);
    }

    drawDisc(g) {
        const t = this.t; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        const a = Math.min(smooth(0.2, 0.9, t), 1 - smooth(DISC - 0.45, DISC, t));
        g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; g.drawImage(glow('#1f6fd8'), 60, 110, 520, 250); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a;
        this.logo(g, W / 2 - 6, 226, 0.95, a);
        g.globalAlpha = a; text(g, 'Lendo disco…', W / 2, 300, { size: 16, weight: 'normal', align: 'center', fill: '#9cc6ea' }); g.globalAlpha = 1;
    }

    drawLoad(g) {
        const id = this.disc.id, k = clamp(this.t / (LOAD - 0.35)), turbo = id === 'turbo';
        // A barra anda aos trancos: o leitor busca, para e busca de novo.
        const p = clamp(Math.floor(k * 9) / 9 + smooth(0.2, 1, mod(k * 9, 1)) / 9);
        g.fillStyle = turbo ? vgrad(g, 0, H, '#120018', '#5b0b4a', '#ff5a3c') : vgrad(g, 0, H, '#000410', '#06224a', '#0f5a86'); g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'lighter';
        if (turbo) for (let i = 0; i < 26; i++) { const y = 150 + (i * 71) % 190, w = 90 + (i * 53) % 220, x = mod(i * 157 - this.t * (500 + i * 40), W + 400) - 300; g.fillStyle = hgrad(g, x, x + w, i % 2 ? 'rgba(255,70,120,.75)' : 'rgba(90,220,255,.7)', 'rgba(0,0,0,0)'); g.fillRect(x, y, w, 2 + i % 3); }
        else { for (let i = 0; i < 60; i++) addGlow(g, '#bfe6ff', (i * 97) % W, mod((i * 61) % H + this.t * (20 + i % 5 * 30), H), 3 + i % 4, 0.8); g.fillStyle = rgrad(g, W / 2, 780, 380, 460, 'rgba(60,170,255,.0)', 'rgba(90,200,255,.55)', 'rgba(0,0,0,0)'); g.fillRect(0, 300, W, 180); }
        g.globalCompositeOperation = 'source-over';
        text(g, this.disc.label.toUpperCase(), W / 2, 232, { size: 56, font: F.heavy, weight: 'normal', italic: true, align: 'center', stroke: 'rgba(0,0,0,.65)', lw: 10, max: 560 });
        if (this.cfg.dica) text(g, TIPS[id][store.get('plays', 0) % 3], W / 2, 352, { size: 17, align: 'center', weight: 'normal', fill: '#ffe9d2', max: 560 });
        rr(g, 160, 384, 320, 12, 6); g.fillStyle = 'rgba(0,0,0,.55)'; g.fill(); rr(g, 162, 386, Math.max(8, 316 * p), 8, 4); g.fillStyle = turbo ? '#ff4f9a' : '#5fd8ff'; g.fill();
        text(g, 'Carregando… não desligue o console', W / 2, 424, { size: 14, weight: 'normal', align: 'center', fill: 'rgba(255,255,255,.75)' });
        const o = smooth(LOAD - 0.3, LOAD, this.t); if (o) { g.fillStyle = `rgba(0,0,0,${o})`; g.fillRect(0, 0, W, H); }
    }

    drawBad(g) {
        g.fillStyle = rgrad(g, W / 2, H / 2, 20, 430, '#8c1420', '#3a040c', '#080002'); g.fillRect(0, 0, W, H);
        for (let i = 0; i < 9; i++) { g.save(); g.translate(W / 2, H / 2); g.rotate(this.t * 0.1 * (i % 2 ? 1 : -1) + i); g.strokeStyle = 'rgba(255,90,90,.10)'; g.lineWidth = 12; g.strokeRect(-60 - i * 34, -60 - i * 34, 120 + i * 68, 120 + i * 68); g.restore(); }
        text(g, 'Insira um disco no formato NEXUS 2', W / 2, 236, { size: 24, align: 'center', max: 560 }); text(g, 'Este disco não pode ser lido.', W / 2, 268, { size: 17, weight: 'normal', align: 'center', fill: '#ffc2c2' });
        this.hint(g, ['A', 'Menu']);
    }
}
