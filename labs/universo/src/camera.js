/**
 * Câmera orbital. Guarda ângulos e distância em relação ao astro visitado; a
 * distância é medida em raios dele, então continua valendo quando a escala muda.
 * Em volta de um planeta ela gira junto com o Sol: a fase fica estável mesmo
 * com o tempo acelerado.
 *
 * Voos usam a curva de van Wijk e Nuij (2003), "Smooth and efficient zooming and
 * panning": afasta, desloca e aproxima com velocidade percebida constante.
 */
import * as THREE from 'three';
import { wrapPi } from './orbits.js';

const FOV = 40;
const TAN = Math.tan(FOV * Math.PI / 360);
const EDGE = 39; // raio da cena didática, logo depois de Netuno
const ORIGIN = new THREE.Vector3();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);

/** Devolve [fração do caminho, distância] em t, de w0 a w1 com deslocamento D. */
function glide(w0, w1, D, t) {
    const R2 = 2, R = Math.SQRT2;
    if (D < 1e-4 * w0) return [t, w0 * (w1 / w0) ** t, Math.abs(Math.log(w1 / w0)) / R];
    const b0 = (w1 * w1 - w0 * w0 + R2 * R2 * D * D) / (2 * w0 * R2 * D);
    const b1 = (w1 * w1 - w0 * w0 - R2 * R2 * D * D) / (2 * w1 * R2 * D);
    const r0 = -Math.asinh(b0), r1 = -Math.asinh(b1);
    const S = (r1 - r0) / R, s = t * S;
    const u = w0 / (R2 * D) * (Math.cosh(r0) * Math.tanh(R * s + r0) - Math.sinh(r0));
    return [clamp(u, 0, 1), w0 * Math.cosh(r0) / Math.cosh(R * s + r0), S];
}

export class Orbit {
    constructor(world, reduced) {
        this.world = world;
        this.reduced = reduced;
        this.lens = new THREE.PerspectiveCamera(FOV, 1, 0.1, 9000);
        this.body = null;
        this.look = new THREE.Vector3();
        this.theta = -0.9;
        this.phi = 0.5;
        this.zoom = this.want = 65;
        this.spin = { x: 0, y: 0 };
        this.flight = null;
        this.held = false;
        this.shift = { x: 0, y: 0, tx: 0, ty: 0 };
        this.view = { width: 1, height: 1 };
        this.free = { width: 1, height: 1 };
    }

    resize(width, height, inset) {
        this.view = { width, height };
        this.free = { width: Math.max(80, width - inset.left - inset.right), height: Math.max(80, height - inset.top - inset.bottom) };
        this.shift.tx = (inset.right - inset.left) / 2;
        this.shift.ty = (inset.bottom - inset.top) / 2;
        this.lens.aspect = width / height;
        this.moved = true;
    }

    /** Cena por unidade de `zoom`: o raio do astro ou, na visão geral, 1/37 do sistema. */
    unit(body = this.body) {
        return body ? this.world.radius(body) : this.world.stretch(30.07) * 30.07 / 37;
    }

    /** Ângulo do Sol visto do astro: referência da rotação da câmera. */
    base(body = this.body) {
        if (!body?.uniforms || body.def.light || body.def.kind === 'hole') return 0;
        const s = (body.parent || body).uniforms.uSun.value;
        return Math.atan2(s.z, s.x);
    }

    /**
     * Melhor azimute da visão geral: o que mostra mais planetas dentro da área
     * livre, longe do Sol na tela e, de preferência, ao fundo, onde a face
     * iluminada fica de frente.
     */
    flatter() {
        const { view, free, world } = this, phi = this.goalPhi ?? this.phi, dist = this.fit(null) * this.unit(null);
        const scale = view.height / 2 / TAN, half = [free.width / 2 - 34, free.height / 2 - 34];
        let best = -Infinity;
        for (let k = 0; k < 120; k++) {
            const a = k / 120 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), spots = [[0, 0]];
            let score = 0;
            for (const { node: { position: p } } of world.planets.slice(0, 8)) {
                const side = p.z * c - p.x * s, ahead = p.x * c + p.z * s;
                const depth = dist - ahead * Math.cos(phi) - p.y * Math.sin(phi);
                const x = side / depth * scale, y = (ahead * Math.sin(phi) - p.y * Math.cos(phi)) / depth * scale;
                if (depth < 1 || Math.abs(x) > half[0] || Math.abs(y) > half[1]) continue;
                const room = Math.min(...spots.map((q) => Math.hypot(q[0] - x, q[1] - y)));
                spots.push([x, y]);
                score += Math.min(1, room / 46) + (ahead < 0 ? 0.35 : 0);
            }
            if (score > best) [best, this.theta] = [score, a];
        }
        this.angle = this.theta;
    }

    fit(body) {
        const { width, height } = this.free;
        const tan = (px) => px / (this.view.height / 2) * TAN;
        if (!body) {
            const wide = EDGE / tan(width / 2), tall = EDGE * Math.sin(this.goalPhi ?? this.phi) / tan(height / 2) * 1.12;
            return clamp(Math.min(wide, tall) * (this.world.gravity ? 1.1 : 0.9), 40, 220);
        }
        const reach = body.def.rings ? 2.4 : body.def.kind === 'hole' ? 7 : 1;
        const side = Math.min(width, height) / 2 * (reach > 1 ? 0.96 : 0.68);
        return Math.max(reach > 2 ? 3.4 : 2.2, reach / Math.sin(Math.atan(tan(side))));
    }

    /** Elevação que mostra a face iluminada dos anéis, com abertura agradável. */
    ringPhi(body, theta) {
        const { pole, uniforms } = body;
        const side = Math.sign(uniforms.uSun.value.dot(pole)) || 1;
        let best = 0.2, error = Infinity;
        for (let phi = -0.9; phi <= 0.9; phi += 0.02) {
            const tilt = Math.cos(phi) * (Math.cos(theta) * pole.x + Math.sin(theta) * pole.z) + Math.sin(phi) * pole.y;
            const miss = Math.abs(tilt - side * 0.27) + 0.02 * Math.abs(phi);
            if (miss < error) [best, error] = [phi, miss];
        }
        return best;
    }

    go(body, { instant = false, phi } = {}) {
        const portrait = this.free.height > this.free.width;
        const { lens } = this;
        this.start = { look: this.look.clone(), dist: Math.max(1e-6, lens.position.distanceTo(this.look)), theta: this.angle ?? this.theta, phi: this.phi, t: 0 };
        this.body = body;
        this.spin.x = this.spin.y = 0;
        if (body) {
            this.theta = body.def.light || body.def.kind === 'hole' ? this.start.theta : 0.82;
            this.goalPhi = body.def.rings ? this.ringPhi(body, this.base() + this.theta) : body.def.light ? 0.12 : 0.2;
        } else {
            this.theta = this.start.theta;
            this.goalPhi = phi ?? (portrait ? 0.95 : 0.46);
        }
        this.want = this.zoom = this.fit(body);
        this.flight = instant || this.reduced ? null : this.start;
        if (!this.flight) this.phi = this.goalPhi;
        this.moved = true;
    }

    rotate(dx, dy) {
        const pace = 0.0052 * (this.body ? clamp((this.zoom - 1) * 0.5, 0.12, 1) : 1);
        this.spin = { x: dx * pace, y: dy * pace };
        this.turn(this.spin.x, this.spin.y);
    }

    turn(x, y) {
        this.theta += x;
        this.phi = clamp(this.phi + y, -1.5, 1.5);
        if (this.flight) this.goalPhi = clamp(this.goalPhi + y, -1.5, 1.5);
        this.moved = true;
    }

    dolly(factor) {
        const far = 360 * this.unit(null) / this.unit();
        const near = this.body ? (this.body.def.kind === 'hole' ? 3 : 1.16) : 3;
        this.want = clamp(this.want * factor, near, Math.max(far, near * 2));
        this.moved = true;
    }

    /** Devolve true enquanto a imagem ainda está mudando por causa da câmera. */
    update(dt) {
        const { lens, view, shift, spin } = this;
        const goal = this.body ? this.body.node.position : ORIGIN;
        let busy = this.moved || Boolean(this.flight);
        this.moved = false;
        if (!this.held && (Math.abs(spin.x) + Math.abs(spin.y) > 1e-5)) {
            const decay = this.reduced ? 0 : Math.exp(-4.5 * dt);
            spin.x *= decay;
            spin.y *= decay;
            this.turn(spin.x, spin.y);
            busy = true;
        }
        const gap = Math.log(this.want / this.zoom);
        if (Math.abs(gap) > 1e-4) {
            this.zoom *= Math.exp(gap * (this.reduced ? 1 : 1 - Math.exp(-11 * dt)));
            busy = true;
        }
        for (const k of ['x', 'y']) {
            const d = shift['t' + k] - shift[k];
            if (Math.abs(d) > 0.05) busy = true;
            shift[k] += Math.abs(d) < 0.05 || this.reduced ? d : d * (1 - Math.exp(-6 * dt));
        }
        const theta = this.base() + this.theta;
        let dist = this.zoom * this.unit();
        this.angle = theta;
        this.look.copy(goal);
        const f = this.flight;
        if (f) {
            const D = f.look.distanceTo(goal), S = glide(f.dist, dist, D, 1)[2];
            f.t = Math.min(1, f.t + dt / clamp(0.9 + 0.2 * S, 1, 2.9));
            const t = ease(f.t), [u, w] = glide(f.dist, dist, D, t);
            this.look.lerpVectors(f.look, goal, u);
            dist = w;
            this.angle = f.theta + wrapPi(theta - f.theta) * t;
            this.phi = f.phi + (this.goalPhi - f.phi) * t;
            if (f.t >= 1) this.flight = null;
        }
        const c = Math.cos(this.phi);
        lens.position.set(c * Math.cos(this.angle), Math.sin(this.phi), c * Math.sin(this.angle)).multiplyScalar(dist).add(this.look);
        lens.lookAt(this.look);
        let near = dist;
        for (const b of this.world.roots.flatMap((r) => [r, ...r.moons])) {
            if (b.dead || (b.parent && !b.node.visible)) continue;
            near = Math.min(near, b.node.position.distanceTo(lens.position) - this.world.radius(b) * (b.def.rings ? 2.4 : 1.15));
        }
        lens.near = Math.max(near * 0.5, dist * 0.012);
        lens.setViewOffset(view.width, view.height, shift.x, shift.y, view.width, view.height);
        lens.updateMatrixWorld();
        return busy;
    }
}
