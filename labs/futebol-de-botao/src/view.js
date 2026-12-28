/**
 * Cena, câmeras e guias de mira. Recebe a pose em milímetro (a física não sabe que isto existe).
 *
 * ENQUADRAMENTO  a câmera é calculada, não chutada: dada a direção do olhar, busca por bisseção a
 *   menor distância em que o retângulo da mesa cabe na área livre da tela (descontado o placar e os
 *   botões) e desloca a lente para centrar. No retrato o eixo do campo fica na vertical.
 */
import * as THREE from 'three';
import { BALL, TABLE } from './physics.js?v=1';
import { Pieces } from './pieces.js?v=1';
import { Post } from './post.js?v=1';
import { Room } from './room.js?v=1';
import { Table } from './table.js?v=1';

const MM = 0.001;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

export const QUALITY = {
    low: { id: 'low', samples: 2, dof: 0, mirror: 0, bloom: 2, shadow: 1024, aniso: 4, dpr: 1.6, pixels: 1.3e6 },
    medium: { id: 'medium', samples: 4, dof: 16, mirror: 0.4, bloom: 3, shadow: 1536, aniso: 8, dpr: 1.75, pixels: 2.4e6 },
    high: { id: 'high', samples: 4, dof: 30, mirror: 0.5, bloom: 4, shadow: 2048, aniso: 16, dpr: 2, pixels: 4.2e6 }
};

const DOTS = 72;
export const INK = { cream: [2.4, 2.1, 1.5], amber: [3.2, 1.5, 0.22], red: [2.6, 0.22, 0.12], green: [0.5, 2.6, 0.9] };

export class View {
    constructor(canvas, quality) {
        this.quality = QUALITY[quality];
        const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.shadowMap.autoUpdate = false;
        renderer.info.autoReset = false;
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(32, 1, 0.02, 30);
        this.post = new Post(renderer, this.quality);
        this.scale = 1;
        this.slow = 0;
        this.inset = { top: 0, right: 0, bottom: 0, left: 0 };
        this.now = { pos: V(1.6, 0.9, 1.4), look: V(), fov: 32, sx: 0, sy: 0, focus: 2, aperture: 0.6 };
        this.goal = { ...this.now, pos: this.now.pos.clone(), look: V() };
        this.region = { x: 0, y: 0, s: 1 };
        this.zoom = 0;
        this.time = 0;
        this.shake = 0;
        this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.ray = new THREE.Raycaster();
        this.plane = new THREE.Plane(UP.clone(), 0);
        this.resize();
    }

    async load(progress) {
        const room = this.room = await new Room(this.renderer, this.quality).load(progress);
        this.scene.add(room.group, room.lightGroup);
        this.scene.environment = room.env;
        this.table = new Table(room, this.quality);
        this.pieces = new Pieces(room, this.quality);
        this.scene.add(this.table.group, this.pieces.group);
        this.marks();
        if (this.quality.mirror) this.makeMirror();
        this.renderer.shadowMap.needsUpdate = true;
    }

    /** Compila tudo antes de abrir o menu: o primeiro lance não engasga. */
    async warm() {
        this.renderer.setRenderTarget(this.post.scene);
        await this.renderer.compileAsync(this.scene, this.camera);
        this.renderer.setRenderTarget(null);
    }

    resize() {
        const w = innerWidth, h = innerHeight, q = this.quality;
        this.w = w;
        this.h = h;
        this.portrait = h > w * 1.02;
        const dpr = Math.min(devicePixelRatio || 1, q.dpr, Math.sqrt(q.pixels / (w * h))) * this.scale;
        this.renderer.setPixelRatio(dpr);
        this.renderer.setSize(w, h, false);
        this.dpr = dpr;
        this.post.setSize(Math.round(w * dpr), Math.round(h * dpr));
        this.camera.aspect = w / h;
        this.mirrorTarget?.setSize(Math.round(w * dpr * this.quality.mirror), Math.round(h * dpr * this.quality.mirror));
    }

    // ---------- espelho do tampo ----------

    /** O laminado reflete peças e metas: elas são desenhadas de novo por uma câmera espelhada em y = 0. */
    makeMirror() {
        this.mirrorTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
        this.mirrorCamera = new THREE.PerspectiveCamera();
        this.mirrorCamera.layers.set(1);
        this.pieces.group.traverse(o => o.layers.enable(1));
        this.pieces.blob.layers.disable(1);
        this.room.lightGroup.traverse(o => o.layers.enable(1));
        this.table.mirror.tMirror.value = this.mirrorTarget.texture;
        this.mirrorTarget.setSize(Math.round(this.w * this.dpr * this.quality.mirror), Math.round(this.h * this.dpr * this.quality.mirror));
    }

    drawMirror() {
        const { camera, mirrorCamera: m, renderer } = this, q = camera.position, f = V();
        camera.getWorldDirection(f);
        const up = V(0, 1, 0).applyQuaternion(camera.quaternion);
        m.position.set(q.x, -q.y, q.z);
        m.up.set(up.x, -up.y, up.z);
        m.lookAt(q.x + f.x, -q.y - f.y, q.z + f.z);
        m.updateMatrixWorld();
        // espelhar troca esquerda e direita: o deslocamento lateral da lente muda de sinal
        m.projectionMatrix.copy(camera.projectionMatrix);
        m.projectionMatrix.elements[8] *= -1;
        m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
        this.table.mirror.uMirror.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
        renderer.setRenderTarget(this.mirrorTarget);
        renderer.setClearColor(0, 0);
        renderer.clear();
        renderer.render(this.scene, m);
    }

    // ---------- guias desenhados no tampo ----------

    marks() {
        const g = new THREE.PlaneGeometry(1, 1);
        g.rotateX(-Math.PI / 2);
        this.markInfo = new THREE.InstancedBufferAttribute(new Float32Array(DOTS * 4), 4);
        this.markInk = new THREE.InstancedBufferAttribute(new Float32Array(DOTS * 3), 3);
        for (const a of [this.markInfo, this.markInk]) a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aInfo', this.markInfo);
        g.setAttribute('aInk', this.markInk);
        const m = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
            vertexShader: 'attribute vec4 aInfo; attribute vec3 aInk; varying vec2 vP; varying vec4 vI; varying vec3 vC; void main() { vP = position.xz * 2.; vI = aInfo; vC = aInk; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
            // aInfo: miolo do anel (0 = disco), opacidade, tipo (0 círculo, 1 faixa), comprimento sobre largura
            fragmentShader: `
varying vec2 vP;
varying vec4 vI;
varying vec3 vC;
void main() {
    float a;
    if (vI.z > .5) {
        vec2 q = vec2(max(abs(vP.x) * vI.w - (vI.w - 1.), 0.), vP.y);
        float d = length(q), s = fwidth(vP.y) * 1.2;
        a = (1. - smoothstep(1. - s, 1., d)) * vI.y;
    } else {
        float d = length(vP), s = fwidth(d) * 1.2;
        a = (1. - smoothstep(1. - s, 1., d)) * (vI.x > 0. ? smoothstep(vI.x - s, vI.x, d) : 1.) * vI.y;
    }
    if (a < .004) discard;
    gl_FragColor = vec4(vC, a);
}`
        });
        this.mark = new THREE.InstancedMesh(g, m, DOTS);
        this.mark.frustumCulled = false;
        this.mark.renderOrder = 2;
        this.markCount = 0;
        this.scene.add(this.mark);
        this.obj = new THREE.Object3D();
    }

    clearMarks() {
        this.markCount = 0;
    }

    /** Disco ou anel centrado em (x, y), em mm. */
    dot(x, y, r, ink, alpha = 1, hole = 0) {
        if (this.markCount >= DOTS) return;
        const { obj } = this, i = this.markCount++;
        obj.position.set(x * MM, 0.0005, -y * MM);
        obj.rotation.set(0, 0, 0);
        obj.scale.set(r * 2 * MM, 1, r * 2 * MM);
        obj.updateMatrix();
        this.mark.setMatrixAt(i, obj.matrix);
        this.markInfo.setXYZW(i, hole, alpha, 0, 1);
        this.markInk.setXYZ(i, ...ink);
    }

    bar(x0, y0, x1, y1, half, ink, alpha = 1) {
        const L = Math.hypot(x1 - x0, y1 - y0);
        if (this.markCount >= DOTS || L < 0.5) return;
        const { obj } = this, i = this.markCount++;
        obj.position.set((x0 + x1) / 2 * MM, 0.0005, -(y0 + y1) / 2 * MM);
        obj.rotation.set(0, Math.atan2(y1 - y0, x1 - x0), 0);
        obj.scale.set((L + half * 2) * MM, 1, half * 2 * MM);
        obj.updateMatrix();
        this.mark.setMatrixAt(i, obj.matrix);
        this.markInfo.setXYZW(i, 0, alpha, 1, (L / 2 + half) / half);
        this.markInk.setXYZ(i, ...ink);
    }

    flushMarks() {
        this.mark.count = this.markCount;
        this.mark.instanceMatrix.needsUpdate = this.markInfo.needsUpdate = this.markInk.needsUpdate = true;
    }

    // ---------- câmera ----------

    /**
     * Menor recuo que enquadra `pts` na área livre. right, up e f são os eixos da câmera; `rect` é o
     * retângulo livre em coordenadas −1..1.
     */
    fit(center, f, right, up, fov, pts, rect) {
        const ty = Math.tan(fov * Math.PI / 360), tx = ty * this.w / this.h;
        const rel = pts.map(p => { const q = p.clone().sub(center); return [q.dot(right), q.dot(up), q.dot(f)]; });
        const box = D => {
            let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
            for (const [x, y, z] of rel) {
                const k = 1 / Math.max(0.02, D + z), u = x * k / tx, v = y * k / ty;
                x0 = Math.min(x0, u); x1 = Math.max(x1, u);
                y0 = Math.min(y0, v); y1 = Math.max(y1, v);
            }
            return { x0, x1, y0, y1 };
        };
        let lo = 0.1, hi = 14;
        for (let i = 0; i < 22; i++) {
            const mid = (lo + hi) / 2, b = box(mid);
            if (b.x1 - b.x0 > rect.x1 - rect.x0 || b.y1 - b.y0 > rect.y1 - rect.y0) lo = mid; else hi = mid;
        }
        const b = box(hi);
        return { D: hi, sx: (rect.x0 + rect.x1 - b.x0 - b.x1) / 2, sy: (rect.y0 + rect.y1 - b.y0 - b.y1) / 2 };
    }

    freeRect(pad = 0.02) {
        const { inset: i, w, h } = this;
        return { x0: -1 + 2 * i.left / w + pad, x1: 1 - 2 * i.right / w - pad, y0: -1 + 2 * i.bottom / h + pad, y1: 1 - 2 * i.top / h - pad };
    }

    /** Vista da mesa por um ângulo. `region` recorta um pedaço da mesa com a mesma proporção. */
    frameTable(elevation, fov, region) {
        const e = elevation * Math.PI / 180, { goal } = this;
        const back = this.portrait ? V(-Math.cos(e), Math.sin(e), 0) : V(0, Math.sin(e), Math.cos(e));
        const f = back.clone().negate(), right = this.portrait ? V(0, 0, 1) : V(1, 0, 0), up = right.clone().cross(f);
        const hx = (TABLE.x + 22) * MM * region.s, hz = (TABLE.y + 22) * MM * region.s;
        const c = V(region.x * MM, 0, -region.y * MM), pts = [];
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, 0.03]) pts.push(V(c.x + sx * hx, y, c.z + sz * hz));
        const q = this.fit(c, f, right, up, fov, pts, this.freeRect());
        goal.pos.copy(c).addScaledVector(back, q.D);
        goal.look.copy(c);
        Object.assign(goal, { fov, sx: q.sx, sy: q.sy, focus: q.D });
        this.upNow = up;
    }

    /**
     * Quanto aproximar para a bola ter tamanho de gente ver: 1 mostra a mesa toda.
     * `zoom` do usuário (pinça ou roda) manda quando existe.
     */
    autoScale() {
        const rect = this.freeRect(), usable = this.portrait
            ? Math.min((rect.x1 - rect.x0) * this.w / 2 / 1244, (rect.y1 - rect.y0) * this.h / 2 / 1500)
            : Math.min((rect.x1 - rect.x0) * this.w / 2 / 1874, (rect.y1 - rect.y0) * this.h / 2 / 1000);
        return clamp(usable / 0.62, 0.52, 1);
    }

    /**
     * @param mode 'mesa' | 'cima' | 'botao' | 'menu' | 'cine'
     * @param at foco: { x, y } da bola; { bx, by, ux, uy } botão e sentido, na câmera do botão
     */
    aimCamera(mode, at = {}, dt = 0.016) {
        const { goal, region } = this;
        this.mode = mode;
        if (mode === 'mesa' || mode === 'cima') {
            const s = this.zoom || (at.wide || mode === 'cima' ? 1 : this.autoScale());
            const mx = (TABLE.x + 22) * (1 - s), my = (TABLE.y + 22) * (1 - s);
            const k = 1 - Math.exp(-dt * 3.2);
            region.s += (s - region.s) * k;
            region.x += (clamp(at.x ?? 0, -mx, mx) - region.x) * k;
            region.y += (clamp(at.y ?? 0, -my, my) - region.y) * k;
            this.frameTable(mode === 'cima' ? 88 : this.portrait ? 64 : 53, this.portrait ? 34 : 31, region);
            goal.aperture = mode === 'cima' ? 0.15 : 0.55;
        } else if (mode === 'botao') {
            const { bx = 0, by = 0, ux = 1, uy = 0 } = at, far = this.portrait ? 0.52 : 0.4;
            goal.pos.set(bx * MM - ux * far, 0.21, -by * MM + uy * far);
            goal.look.set(bx * MM + ux * 0.34, 0.0, -by * MM - uy * 0.34);
            Object.assign(goal, { fov: this.portrait ? 52 : 38, sx: 0, sy: 0.06, aperture: 0.8 });
            goal.focus = goal.pos.distanceTo(V(bx * MM + ux * 0.1, 0, -by * MM - uy * 0.1));
            this.upNow = null;
        }
        return goal;
    }

    /** Coloca a câmera num ponto livre (menu, replay, fotos). */
    set({ pos, look, fov = 32, aperture = 1, focus, sx = 0, sy = 0 }) {
        this.goal.pos.set(...pos);
        this.goal.look.set(...look);
        Object.assign(this.goal, { fov, aperture, sx, sy, focus: focus ?? this.goal.pos.distanceTo(this.goal.look) });
        this.upNow = null;
    }

    cut() {
        const { now, goal } = this;
        now.pos.copy(goal.pos);
        now.look.copy(goal.look);
        for (const k of ['fov', 'sx', 'sy', 'focus', 'aperture']) now[k] = goal[k];
    }

    moveCamera(dt, speed = 4.5) {
        const { now, goal, camera } = this, k = this.calm ? 1 : 1 - Math.exp(-dt * speed);
        now.pos.lerp(goal.pos, k);
        now.look.lerp(goal.look, k);
        for (const q of ['fov', 'sx', 'sy', 'focus', 'aperture']) now[q] += (goal[q] - now[q]) * k;
        camera.position.copy(now.pos);
        // olhando reto para baixo, "para cima" na tela é o sentido do campo
        const f = now.look.clone().sub(now.pos).normalize();
        camera.up.copy(Math.abs(f.y) > 0.8 ? (this.portrait ? V(1, 0, 0) : V(0, 0, -1)) : UP);
        camera.lookAt(now.look);
        if (this.shake > 0.0002) {
            camera.position.x += Math.sin(this.time * 71) * this.shake * 0.004;
            camera.position.y += Math.sin(this.time * 93 + 1) * this.shake * 0.004;
            this.shake *= Math.exp(-dt * 9);
        }
        camera.fov = now.fov;
        camera.updateProjectionMatrix();
        camera.projectionMatrix.elements[8] -= now.sx;
        camera.projectionMatrix.elements[9] -= now.sy;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        camera.updateMatrixWorld();
    }

    /** Ponto da tela → ponto do tampo em mm (ou null se o olhar não cruza a mesa). */
    ground(px, py) {
        this.ray.setFromCamera(new THREE.Vector2(px / this.w * 2 - 1, 1 - py / this.h * 2), this.camera);
        const p = this.ray.ray.intersectPlane(this.plane, V());
        return p && { x: p.x / MM, y: -p.z / MM };
    }

    /** Ponto do tampo em mm → pixel da página. */
    screen(x, y, z = 0) {
        const p = V(x * MM, z * MM, -y * MM).project(this.camera);
        return { x: (p.x + 1) * this.w / 2, y: (1 - p.y) * this.h / 2, ok: p.z < 1 };
    }

    /** Direção de um arrasto na tela em coordenadas do campo. Só a guinada da câmera importa. */
    drag(dx, dy) {
        const f = V();
        this.camera.getWorldDirection(f);
        const flat = Math.abs(f.y) > 0.95 ? this.camera.up.clone() : f;
        flat.y = 0;
        flat.normalize();
        const r = V(-flat.z, 0, flat.x), w = r.multiplyScalar(dx).addScaledVector(flat, -dy), l = w.length() || 1;
        return { x: w.x / l, y: -w.z / l };
    }

    /** Pixels por milímetro na posição da bola. */
    density(x, y) {
        const d = this.camera.position.distanceTo(V(x * MM, 0, -y * MM));
        return this.h / (2 * Math.tan(this.camera.fov * Math.PI / 360) * d) * MM;
    }

    place(pose, moved = true) {
        const r = this.density(pose.b.x, pose.b.y) * BALL.r;
        this.grow = clamp(3.7 / r, 1, 1.75);
        this.pieces.place(pose, this.grow, this.portrait ? -Math.PI / 2 : 0);
        if (moved) this.renderer.shadowMap.needsUpdate = true;
    }

    render(dt) {
        this.time += dt;
        const { renderer, post, camera, room, now } = this, u = post.uniforms;
        this.table.update(dt);
        if (room.lamp) for (const m of room.lamp) m.visible = camera.position.y < 1.75;
        u.uTime.value = this.calm ? 0 : this.time;
        u.uNear.value = camera.near;
        u.uFar.value = camera.far;
        u.uFocus.value = now.focus;
        u.uAperture.value = now.aperture;
        renderer.info.reset();
        if (this.mirrorTarget) this.drawMirror();
        renderer.setRenderTarget(post.scene);
        renderer.render(this.scene, camera);
        post.render();
    }

    /** Quadro lento por tempo demais: baixa a resolução em degraus, nunca abaixo de 60%. */
    pace(ms) {
        this.slow = ms > 26 ? this.slow + 1 : Math.max(0, this.slow - 2);
        if (this.slow > 50 && this.scale > 0.62) {
            this.scale -= 0.13;
            this.slow = -60;
            this.resize();
        }
    }

    dispose() {
        this.pieces?.dispose();
        this.table?.dispose();
        this.room?.dispose();
        this.post.dispose();
        this.mirrorTarget?.dispose();
        this.mark?.geometry.dispose();
        this.mark?.material.dispose();
        this.renderer.dispose();
    }
}

