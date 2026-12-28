/**
 * Rostos e mãos dos três, por cima da sala.
 *
 * Cada expressão foi renderizada em Cycles com a mesma câmera e a mesma luz da sala, em um ou dois
 * quadros (meio caminho e completo). Aqui os quadros se fundem em sequência, com borda esfumada, e
 * a pessoa parece se mexer. Expressão nula é a própria sala. Recortes e ordem dos quadros vêm de
 * `assets/gente.json`; o olhar vira informação de jogo: em repouso, a pessoa está olhando você.
 */

const STEP = 70;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function feather(ctx, w, h, edge = .16) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-in';
    for (const [x, y] of [[w, 0], [0, h]]) {
        const g = ctx.createLinearGradient(0, 0, x, y);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(edge, '#000');
        g.addColorStop(1 - edge, '#000');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';
}

export class People {
    constructor(room) {
        this.room = room;
        this.who = {};
        this.name = null;
        this.frame = this.frame.bind(this);
    }

    /** Troca o conjunto de recortes quando a tela vira. */
    async load(name) {
        if (this.name === name) return;
        this.name = name;
        this.info ||= await (await fetch('assets/gente.json')).json();
        const set = this.info[name];
        const who = {};
        await Promise.all(Object.entries(set.gente).map(async ([id, box]) => {
            const image = new Image();
            image.src = `assets/gente-${id}-${name}.webp`;
            await image.decode();
            who[id] = { image, face: this.layer(box.rosto, set.size), hand: this.layer(box.mao, set.size), box, now: null, queue: [], t: 1, cards: this.who[id]?.cards ?? 3 };
        }));
        if (this.name !== name) return;
        for (const old of Object.values(this.who)) for (const layer of [old.face, old.hand]) layer.canvas.remove();
        this.who = who;
        for (const w of Object.values(who)) {
            this.room.append(w.hand.canvas, w.face.canvas);
            this.drawHand(w);
        }
    }

    layer([x0, y0, x1, y1], [w, h]) {
        const canvas = document.createElement('canvas');
        canvas.width = x1 - x0;
        canvas.height = y1 - y0;
        canvas.className = 'crop';
        Object.assign(canvas.style, { left: `${x0 / w * 100}%`, top: `${y0 / h * 100}%`, width: `${(x1 - x0) / w * 100}%`, height: `${(y1 - y0) / h * 100}%` });
        return { canvas, ctx: canvas.getContext('2d') };
    }

    frames(name) {
        return name ? this.info.quadros[name] : [];
    }

    /** Quantas cartas a pessoa ainda segura. */
    hold(id, cards) {
        const w = this.who[id];
        if (!w || w.cards === cards) return;
        w.cards = cards;
        this.drawHand(w);
    }

    drawHand(w) {
        const { canvas, ctx } = w.hand;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (w.cards > 2) return;
        const y = w.face.canvas.height * Math.ceil(this.info.total / this.info.colunas) + (2 - w.cards) * canvas.height;
        ctx.drawImage(w.image, 0, y, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
        feather(ctx, canvas.width, canvas.height, .1);
    }

    /** Passa para a expressão `name` (null = repouso), desfazendo a atual no caminho. */
    show(id, name, pace = 1) {
        const w = this.who[id];
        if (!w || w.name === name) return;
        const back = this.frames(w.name).slice(0, -1).reverse();
        const ahead = this.frames(name);
        const one = ahead.length < 2 && back.length < 1;
        w.queue = one ? [ahead[0] ?? null] : [...back, ...(w.name && ahead.length > 1 ? [null] : []), ...ahead, ...(ahead.length ? [] : [null])];
        if (calm.matches) w.queue = w.queue.slice(-1);
        w.name = name;
        w.pace = pace;
        this.pending ||= requestAnimationFrame(this.frame);
    }

    /** Pisca ou faz uma careta curta e volta ao que estava fazendo. */
    async flash(id, name, hold, pace = 1) {
        const before = this.who[id]?.name ?? null;
        this.show(id, name, pace);
        await new Promise((r) => setTimeout(r, hold));
        if (this.who[id]?.name === name) this.show(id, before, pace);
    }

    frame(time) {
        this.pending = 0;
        const gap = Math.min(50, time - (this.last || time - 16));
        this.last = time;
        let busy = false;
        for (const w of Object.values(this.who)) {
            if (w.t >= 1) {
                if (!w.queue.length) continue;
                w.from = w.now;
                w.now = w.queue.shift();
                w.t = 0;
            }
            w.t = Math.min(1, w.t + gap / (STEP * (w.pace || 1)));
            this.drawFace(w);
            busy = true;
        }
        if (busy) this.pending = requestAnimationFrame(this.frame);
        else this.last = 0;
    }

    drawFace(w) {
        const { canvas, ctx } = w.face;
        const { width, height } = canvas;
        const put = (n, alpha) => {
            ctx.globalAlpha = alpha;
            ctx.drawImage(w.image, n % this.info.colunas * width, Math.floor(n / this.info.colunas) * height, width, height, 0, 0, width, height);
        };
        ctx.clearRect(0, 0, width, height);
        if (w.now === null && w.from === null) return;
        if (w.from === null) put(w.now, w.t);
        else if (w.now === null) put(w.from, 1 - w.t);
        else {
            put(w.from, 1);
            put(w.now, w.t);
        }
        feather(ctx, width, height);
    }
}
