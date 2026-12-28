/**
 * Quem entra na loja.
 *
 * Cada pessoa foi renderizada em Cycles com a luz e a câmera do balcão: de pé, com dez quadros de
 * rosto, e andando (oito de frente, oito de costas). A câmera não se mexe, então o tamanho na tela
 * sai só da perspectiva: pixels por metro no ponto em que a pessoa pisa, dividido pelos pixels por
 * metro de onde a passada foi renderizada. O canvas usa os pixels da própria imagem da loja.
 */

import { VISTAS, projeta } from './layout.js?v=1';

const V = VISTAS.balcao;
const [W, H] = V.size;
const X0 = Math.round(W * .27);
const LARG = Math.round(W * .46);
const PASSO = 70;
const TROCA = 75;
const QUADROS = { pisca: [0, 1], fala: [2, 3], ri: [4, 5], bravo: [6, 7], duvida: [8, 9] };
const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const imagem = async (src) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    return im;
};

/** Onde pisa e quantos pixels tem um metro ali. */
function chao(x, y) {
    const [px, py] = projeta('balcao', [x, y, 0]);
    const [, alto] = projeta('balcao', [x, y, 1]);
    return { x: px * W, y: py * H, m: (py - alto) * H };
}

const BASE = chao(0, V.passada);

export class Gente {
    constructor(sala) {
        const canvas = document.createElement('canvas');
        canvas.width = LARG;
        canvas.height = H;
        canvas.className = 'fila';
        Object.assign(canvas.style, { left: `${X0 / W * 100}%`, width: `${LARG / W * 100}%` });
        sala.append(canvas);
        this.ctx = canvas.getContext('2d');
        this.quem = null;
        this.pose = null;
        this.rosto = { agora: null, antes: null, t: 1, fila: [], nome: null };
        this.prontas = new Map();
        this.quadro = this.quadro.bind(this);
    }

    /** Baixa e decodifica as três folhas da pessoa. */
    async carrega(id) {
        this.info ||= fetch('assets/gente.json').then((r) => r.json());
        if (!this.prontas.has(id)) {
            this.prontas.set(id, Promise.all(['corpo', 'rosto', 'passos'].map((k) => imagem(`assets/gente/${id}-${k}.webp`)))
                .then(async ([corpoImagem, rostoImagem, passosImagem]) => ({ corpoImagem, rostoImagem, passosImagem, ...(await this.info)[id] })));
            // Três pessoas na memória bastam: a de agora, a anterior e a próxima.
            if (this.prontas.size > 3) this.prontas.delete(this.prontas.keys().next().value);
        }
        return this.prontas.get(id);
    }

    pede() {
        this.marcado ||= requestAnimationFrame(this.quadro);
    }

    /** Entra pela porta e vai até o balcão. */
    async entra(id) {
        const p = await this.carrega(id);
        this.quem = p;
        this.rosto = { agora: null, antes: null, t: 1, fila: [], nome: null };
        if (!calmo.matches) await this.caminha(V.porta, V.fila, 0);
        this.pose = { tipo: 'balcao', a: 0 };
        await this.surge(1);
        this.pisca();
    }

    limpa() {
        clearTimeout(this.piscada);
        this.falando = this.quem = this.pose = null;
        this.pede();
    }

    async sai() {
        clearTimeout(this.piscada);
        if (!this.quem) return;
        this.mostra(null);
        await this.surge(0);
        if (!calmo.matches) await this.caminha([V.fila[0], V.fila[1] + .25], V.porta, 8);
        this.quem = this.pose = null;
        this.pede();
    }

    caminha(de, ate, folha) {
        const dura = Math.hypot(ate[0] - de[0], ate[1] - de[1]) / 1.75 * 1000;
        return new Promise((fim) => {
            this.pose = { tipo: 'anda', de, ate, folha, dura, t: 0, fim };
            this.pede();
        });
    }

    /** Funde a passada na pessoa parada, e o contrário. */
    surge(ate) {
        return new Promise((fim) => {
            if (!this.pose || this.pose.tipo !== 'balcao') return fim();
            Object.assign(this.pose, { ate, fim });
            this.pede();
        });
    }

    pisca() {
        clearTimeout(this.piscada);
        this.piscada = setTimeout(async () => {
            if (!document.hidden && !this.rosto.nome && this.pose?.tipo === 'balcao') {
                this.mostra('pisca', .7);
                await new Promise((r) => setTimeout(r, 160));
                if (this.rosto.nome === 'pisca') this.mostra(null, .7);
            }
            this.pisca();
        }, 1700 + Math.random() * 2800);
    }

    /** Passa para a expressão, desfazendo a atual no caminho. */
    mostra(nome, ritmo = 1) {
        const r = this.rosto;
        if (r.nome === nome || !this.quem) return;
        const quadros = (n) => (n ? QUADROS[n] : []);
        const volta = quadros(r.nome).slice(0, -1).reverse();
        const ida = quadros(nome);
        r.fila = [...volta, ...(ida.length ? ida : [null])];
        if (calmo.matches) r.fila = r.fila.slice(-1);
        r.nome = nome;
        r.ritmo = ritmo;
        this.pede();
    }

    /** Mexe a boca enquanto fala e volta para a cara que estava, ou para `depois`. */
    async fala(ms, depois = null) {
        const vez = this.falando = {};
        const fim = performance.now() + ms;
        while (performance.now() < fim && this.falando === vez && this.quem) {
            this.mostra(this.rosto.nome === 'fala' ? depois : 'fala', .7);
            await new Promise((r) => setTimeout(r, 110 + Math.random() * 90));
        }
        if (this.falando === vez) this.mostra(depois);
    }

    quadro(agora) {
        this.marcado = 0;
        const dt = Math.min(60, agora - (this.antes || agora - 16));
        this.antes = agora;
        const { ctx, quem: q, pose: p, rosto: r } = this;
        ctx.clearRect(0, 0, LARG, H);
        if (!q || !p) return void (this.antes = 0);
        let vivo = false;
        let chegou = null;
        if (p.tipo === 'anda') {
            p.t = Math.min(1, p.t + dt / p.dura);
            const k = p.folha ? p.t ** 1.3 : 1 - (1 - p.t) ** 1.25;
            const x = p.de[0] + (p.ate[0] - p.de[0]) * k;
            const y = p.de[1] + (p.ate[1] - p.de[1]) * k;
            const longe = Math.abs(y - V.porta[1]);
            this.passo(q, x, y, p.folha + Math.floor(p.t * p.dura / PASSO) % 8, clamp(longe / .45, 0, 1));
            if (p.t >= 1) chegou = p.fim;
            else vivo = true;
        } else {
            if (p.ate !== undefined && p.a !== p.ate) {
                p.a = clamp(p.a + Math.sign(p.ate - p.a) * dt / 190, 0, 1);
                vivo = true;
                if (p.a === p.ate) chegou = p.fim;
            } else if (p.fim) {
                chegou = p.fim;
                p.fim = null;
            }
            if (p.a < 1 && !calmo.matches) this.passo(q, ...V.fila, p.ate ? 0 : 8, 1 - p.a);
            if (r.t >= 1 && r.fila.length) {
                r.antes = r.agora;
                r.agora = r.fila.shift();
                r.t = 0;
            }
            if (r.t < 1) {
                r.t = Math.min(1, r.t + dt / (TROCA * (r.ritmo || 1)));
                vivo = true;
            }
            this.balcao(q, p.a);
        }
        if (vivo || r.fila.length) this.pede();
        else this.antes = 0;
        if (chegou) {
            p.fim = null;
            chegou();
        }
    }

    balcao(q, alfa) {
        const { ctx, rosto: r } = this;
        const [x, y, x1, y1] = q.corpo;
        ctx.globalAlpha = alfa;
        ctx.drawImage(q.corpoImagem, x - X0, y, x1 - x, y1 - y);
        const poe = (n, a) => {
            if (n === null || a <= 0) return;
            const [rx, ry, rx1, ry1] = q.rosto;
            const w = rx1 - rx;
            const h = ry1 - ry;
            ctx.globalAlpha = a * alfa;
            ctx.drawImage(q.rostoImagem, n % 5 * w, Math.floor(n / 5) * h, w, h, rx - X0, ry, w, h);
        };
        poe(r.antes, r.agora === null ? 1 - r.t : r.t < 1 ? 1 : 0);
        poe(r.agora, r.t);
        ctx.globalAlpha = 1;
    }

    passo(q, x, y, n, alfa) {
        const { ctx } = this;
        const c = chao(x, y);
        const k = c.m / BASE.m;
        const [x0, y0, x1, y1] = q.passo;
        const w = q.passosImagem.width / 8;
        const h = q.passosImagem.height / 2;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, LARG, projeta('balcao', [0, V.borda, V.tampo])[1] * H);
        ctx.clip();
        ctx.globalAlpha = alfa * .5;
        const s = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        s.addColorStop(0, '#04060e');
        s.addColorStop(1, 'rgba(4,6,14,0)');
        ctx.translate(c.x - X0, c.y);
        ctx.scale(c.m * .42, c.m * .13);
        ctx.fillStyle = s;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = alfa;
        ctx.drawImage(q.passosImagem, n % 8 * w, Math.floor(n / 8) * h, w, h, c.x - X0 + (x0 - BASE.x) * k, c.y + (y0 - BASE.y) * k, (x1 - x0) * k, (y1 - y0) * k);
        ctx.restore();
    }
}
