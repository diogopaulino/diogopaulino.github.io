/*
 * Toco, o mascote. Cada humor é uma imagem (assets/toco); o movimento sai de um shader que
 * dobra essa imagem como um boneco articulado: cabeça gira no lenço, asas no ombro, topete
 * atrasa, íris segue o dedo e o bico abre com a voz. Um só contexto WebGL desenha todos.
 * Sem WebGL, ou com "reduzir movimento", fica a imagem parada e só o humor muda.
 */
import { audio } from './audio.js';
import { calm } from './fx.js';

const SIZE = 512;
// O quadro é maior que a figura para caber pulo e asa aberta. O CSS usa a mesma margem.
const PAD = { left: 0.15, top: 0.25, span: 1.3 };
const POSES = ['idle', 'blink', 'happy', 'think', 'sad', 'cool'];
const poseOf = (mood) => (mood === 'cheer' ? 'happy' : POSES.includes(mood) ? mood : 'idle');
const url = (pose) => `assets/toco/${pose}.webp`;

/* Articulações em pixels da imagem de 512: pescoço, cabeça, ombro e ponta das asas, bico. */
const RIGS = {
    down: { neck: [262, 302], head: [252, 185], wingL: [205, 322, 135, 415], wingR: [350, 316, 385, 412], jaw: [309, 230], wide: [36, 84] },
    up: { neck: [258, 298], head: [241, 185], wingL: [192, 322, 75, 262], wingR: [340, 300, 440, 225], jaw: [282, 216], wide: [52, 92] }
};

const VERTEX = 'attribute vec2 a; varying vec2 v; void main() { v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }';
const FRAGMENT = `
precision highp float;
varying vec2 v;
uniform sampler2D tex;
uniform vec4 body;   // altura do pulo, esticada, inclinação, desvio lateral
uniform vec4 head;   // giro, dx, dy, topete
uniform vec4 parts;  // asa esquerda, asa direita, respiração, bico
uniform vec3 gaze;   // dx, dy, tem olho aberto
uniform vec2 neck, skull, jaw, wide;
uniform vec4 wingL, wingR;

vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }
float wing(vec2 p, vec4 w) {
    vec2 axis = normalize(w.zw - w.xy), q = p - w.xy;
    float along = dot(q, axis), size = distance(w.xy, w.zw);
    return smoothstep(6., 78., along) * (1. - smoothstep(size + 14., size + 70., along)) * (1. - smoothstep(wide.x, wide.y, abs(q.x * axis.y - q.y * axis.x))) * smoothstep(132., 152., distance(p, skull));
}
// A asa gira sem puxar a cabeça junto: ponto que cairia dentro dela fica onde está.
vec2 swing(vec2 p, vec2 pivot, float a) {
    vec2 q = turn(p - pivot, a) + pivot;
    return mix(p, q, smoothstep(136., 148., distance(q, skull)));
}
vec2 look(vec2 p, vec2 c, vec2 r) {
    vec2 q = (p - c) / r;
    float k = max(0., 1. - dot(q, q));
    return gaze.xy * gaze.z * r * .2 * smoothstep(0., .5, k);
}
void main() {
    vec2 p = vec2(v.x, 1. - v.y) * ${(SIZE * PAD.span).toFixed(1)} - vec2(${(SIZE * PAD.left).toFixed(1)}, ${(SIZE * PAD.top).toFixed(1)});
    vec2 feet = vec2(257., 494.);
    p = turn(p - feet - vec2(body.w, -body.x), body.z) / vec2(2. - body.y, body.y) + feet;
    float left = wing(p, wingL), right = wing(p, wingR);
    p = swing(p, wingL.xy, parts.x * left);
    p = swing(p, wingR.xy, parts.y * right);
    float up = (1. - smoothstep(neck.y - 10., neck.y + 34., p.y)) * (1. - max(left, right));
    p = turn(p - neck, head.x * up) + neck - head.yz * up;
    p.y += parts.z * 3. * (1. - smoothstep(320., 480., p.y));
    p.x += (257. - p.x) * parts.z * .022 * smoothstep(300., 400., p.y) * (1. - smoothstep(430., 490., p.y));
    p.x -= head.w * pow(clamp((92. - p.y) / 78., 0., 1.), 1.5);
    p -= look(p, vec2(227.7, 201.), vec2(33.5, 30.)) + look(p, vec2(334., 175.), vec2(21., 30.));
    p.y += parts.w * smoothstep(jaw.y, jaw.y + 24., p.y) * (1. - smoothstep(jaw.y + 34., jaw.y + 96., p.y)) * (1. - smoothstep(34., 66., abs(p.x - jaw.x)));
    vec2 uv = p / ${SIZE}.;
    gl_FragColor = any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.))) ? vec4(0.) : texture2D(tex, uv, -.6);
}`;

/* ---------- Desenho ---------- */

let gl = null;
let where = null;
const textures = {};

function start() {
    if (gl !== null) return !!gl;
    const canvas = document.createElement('canvas');
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }) || false;
    if (!gl) return false;
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([type, code]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl = false; return false; }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'a'), 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    where = Object.fromEntries(['body', 'head', 'parts', 'gaze', 'neck', 'skull', 'jaw', 'wide', 'wingL', 'wingR'].map((n) => [n, gl.getUniformLocation(program, n)]));
    // Contexto perdido: volta a imagem parada, sem quebrar a aula.
    canvas.addEventListener('webglcontextlost', () => { gl = false; cast.forEach((one) => one.rest()); });
    return true;
}

function texture(pose) {
    if (textures[pose]) return textures[pose].ready ? textures[pose].id : null;
    const slot = textures[pose] = { ready: false, id: null };
    const img = new Image();
    img.onload = () => {
        if (!gl) return;
        slot.id = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, slot.id);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        slot.ready = true;
    };
    img.onerror = () => { delete textures[pose]; };
    img.src = url(pose);
    return null;
}

/* ---------- Atuação ---------- */

const cast = new Set();
const deg = Math.PI / 180;
const between = (a, b) => a + Math.random() * (b - a);
const ease = (x) => x * x * (3 - 2 * x);
const pointer = { x: 0, y: 0, at: -1e9 };
let last = 0;
let running = false;

addEventListener('pointermove', (ev) => Object.assign(pointer, { x: ev.clientX, y: ev.clientY, at: performance.now() }), { passive: true });
addEventListener('pointerdown', (ev) => Object.assign(pointer, { x: ev.clientX, y: ev.clientY, at: performance.now() }), { passive: true });

const watcher = 'IntersectionObserver' in window && new IntersectionObserver((list) => {
    list.forEach(({ target, isIntersecting }) => { const one = [...cast].find((c) => c.el === target); if (one) one.seen = isIntersecting; });
    run();
});

/** Mola: alcança o alvo com um leve balanço, o que dá peso ao movimento. */
class Spring {
    constructor(stiff, damp) { Object.assign(this, { stiff, damp, x: 0, v: 0 }); }
    to(target, dt) {
        this.v += ((target - this.x) * this.stiff - this.v * this.damp) * dt;
        this.x += this.v * dt;
        return this.x;
    }
}

class Actor {
    constructor(el) {
        this.el = el;
        this.canvas = document.createElement('canvas');
        this.pen = this.canvas.getContext('2d');
        el.append(this.canvas);
        this.time = between(0, 9);
        this.seen = true;
        this.acts = [];
        this.pose = poseOf(el.dataset.mood);
        this.borrowed = null;
        this.nextBlink = between(1, 3);
        this.nextIdea = between(2.5, 5);
        this.look = [0, 0];
        this.head = new Spring(90, 11);
        this.nod = new Spring(120, 13);
        this.tuft = new Spring(150, 7);
        this.left = new Spring(170, 13);
        this.right = new Spring(170, 13);
        this.squash = new Spring(260, 15);
        this.eyeX = new Spring(140, 20);
        this.eyeY = new Spring(140, 20);
        this.beak = new Spring(500, 34);
        POSES.forEach(texture);
        watcher?.observe(el);
    }

    act(name, length = 0.62, delay = 0) { this.acts.push({ name, length, at: -delay }); }

    /** Veste outro humor por um instante e depois volta ao que estava fazendo. */
    borrow(pose, seconds) { this.borrowed = { pose, left: seconds }; }

    enter(mood) {
        this.acts = [];
        this.borrowed = null;
        if (mood === 'happy') { this.act('hop'); this.act('hop', 0.5, 0.62); }
        else if (mood === 'cool') this.act('hop', 0.7);
        else if (mood === 'sad') this.act('shake', 0.5);
        else if (mood === 'think') this.act('tilt', 1.2);
    }

    /** Parado, ele inventa o que fazer: olha em volta, inclina a cabeça, acena. */
    idea() {
        const pick = Math.random();
        if (this.el.dataset.live === 'show' && pick < 0.45) this.wave();
        else if (pick < 0.72) this.act('tilt', between(1, 1.6));
        else { this.look = [between(-1, 1), between(-0.7, 0.4)]; this.act('look', between(0.9, 1.5)); }
    }

    wave() {
        this.borrow('happy', 1.7);
        this.act('hop');
        this.act('hop', 0.5, 0.75);
    }

    step(dt) {
        const t = this.time += dt;
        const { mood } = this.el.dataset;
        const talking = document.documentElement.classList.contains('is-speaking');
        if (this.borrowed && (this.borrowed.left -= dt) <= 0) this.borrowed = null;
        const pose = this.borrowed?.pose || poseOf(mood);
        if (pose !== this.pose) { this.pose = pose; this.squash.v -= 1.5; }

        let jump = 0;
        let press = 0;
        let shift = 0;
        let tilt = 0;
        let wander = 0;
        for (const act of this.acts) {
            act.at += dt;
            const k = act.at / act.length;
            if (k < 0 || k > 1) continue;
            const bell = Math.sin(k * Math.PI);
            if (act.name === 'hop') {
                if (k < 0.2) press -= Math.sin(k / 0.2 * Math.PI) * 0.12;
                else if (k < 0.78) { const air = (k - 0.2) / 0.58; jump += 4 * air * (1 - air) * 74; press += Math.sin(air * Math.PI) * 0.05; }
                else press -= Math.sin((k - 0.78) / 0.22 * Math.PI) * 0.1;
            } else if (act.name === 'shake') shift += Math.sin(k * Math.PI * 6) * 12 * (1 - k);
            else if (act.name === 'tilt') tilt = Math.min(1, bell * 2.2);
            else if (act.name === 'look') wander = Math.min(1, bell * 3);
        }
        this.acts = this.acts.filter((act) => act.at < act.length);

        const flying = pose === 'happy';
        if (mood === 'cheer' && !this.acts.length) { this.act('hop', 0.66, 0.35); this.act('hop', 0.66, 1.05); this.act('tilt', 1, 1.9); }
        if (['idle', 'listen', 'cool'].includes(mood) && !this.borrowed && !talking && (this.nextIdea -= dt) < 0) { this.idea(); this.nextIdea = between(4.5, 8); }

        // Cabeça, asas e balanço de cada humor.
        let turn = Math.sin(t * 0.9) * 2.2 + Math.sin(t * 0.41) * 1.6;
        let dip = Math.sin(t * 2.1) * 0.8;
        let flap = Math.sin(t * 2.1) * 2;
        if (flying) { flap = Math.sin(t * 15) * (this.acts.length ? 17 : 8); turn += Math.sin(t * 5) * 3; }
        else if (mood === 'cool') { dip = Math.abs(Math.sin(t * 4.2)) * 7; turn = Math.sin(t * 2.1) * 5; flap = Math.sin(t * 4.2) * 5; }
        else if (mood === 'think') turn = -5 + Math.sin(t * 1.3) * 2.5;
        else if (mood === 'sad') { turn = 5 + Math.sin(t * 1.1) * 1.4; dip = 9; }
        else if (mood === 'listen' && !talking) turn = 7 + Math.sin(t * 3) * 1.5;
        if (talking) { turn += Math.sin(t * 6.5) * 3; dip += Math.sin(t * 13) * 1.6; flap += Math.sin(t * 6.5) * 5; }
        turn += tilt * 9;
        this.head.to(turn, dt);
        this.nod.to(dip, dt);
        this.tuft.to(-this.head.v * 0.45 - this.nod.v * 0.12 + jump * 0.12, dt);
        this.left.to(flap + jump * (flying ? 0.05 : 0.3), dt);
        this.right.to(flap + jump * (flying ? 0.05 : 0.3), dt);
        this.squash.to(0, dt);

        // Olhos: o dedo por perto chama; sem ele, o passeio da vez.
        let aim = [this.look[0] * wander, this.look[1] * wander];
        if (performance.now() - pointer.at < 1800) {
            const box = this.box || (this.box = this.el.getBoundingClientRect());
            const dx = pointer.x - box.left - box.width * 0.54;
            const dy = pointer.y - box.top - box.height * 0.37;
            const far = Math.hypot(dx, dy) || 1;
            const pull = Math.min(1, far / (box.width * 0.6));
            aim = [dx / far * pull, dy / far * pull];
        }
        this.eyeX.to(aim[0], dt);
        this.eyeY.to(aim[1], dt);

        this.nextBlink -= dt;
        if (this.nextBlink < -0.12) this.nextBlink = Math.random() < 0.2 ? 0.14 : between(2.2, 5);
        const shown = pose === 'idle' && this.nextBlink < 0 ? 'blink' : pose;
        const chew = talking && (pose === 'idle' || flying) ? 9 + Math.sin(t * 19) * 9 * (0.6 + 0.4 * Math.sin(t * 7.3)) : 0;
        this.beak.to(chew, dt);

        // Asa baixa encosta no corpo: só um balanço curto, sem puxar a barriga.
        const reach = (angle) => (flying ? angle : Math.max(-6, Math.min(6, angle))) * deg;
        this.paint(shown, flying ? RIGS.up : RIGS.down, {
            body: [jump, 1 + press + this.squash.x, 0, shift],
            head: [this.head.x * deg, 0, this.nod.x, Math.max(-26, Math.min(26, this.tuft.x + Math.sin(t * 1.7) * 2))],
            parts: [reach(this.left.x), -reach(this.right.x), Math.sin(t * 2.1) * 0.5 + 0.5, this.beak.x],
            gaze: [this.eyeX.x, this.eyeY.x, ['idle', 'think', 'sad'].includes(shown) ? 1 : 0]
        }, jump);
    }

    paint(pose, rig, moves, jump) {
        const id = texture(pose) || texture(this.pose);
        if (!id) return;
        const side = Math.min(1100, Math.round(this.el.clientWidth * PAD.span * Math.min(2, devicePixelRatio || 1)));
        if (!side) return;
        const { canvas, pen } = this;
        if (canvas.width !== side) canvas.width = canvas.height = side;
        const board = gl.canvas;
        if (Math.min(board.width, board.height) < side) board.width = board.height = side;
        gl.viewport(0, 0, side, side);
        gl.bindTexture(gl.TEXTURE_2D, id);
        gl.uniform4fv(where.body, moves.body);
        gl.uniform4fv(where.head, moves.head);
        gl.uniform4fv(where.parts, moves.parts);
        gl.uniform3fv(where.gaze, moves.gaze);
        gl.uniform2fv(where.neck, rig.neck);
        gl.uniform2fv(where.skull, rig.head);
        gl.uniform2fv(where.jaw, rig.jaw);
        gl.uniform2fv(where.wide, rig.wide);
        gl.uniform4fv(where.wingL, rig.wingL);
        gl.uniform4fv(where.wingR, rig.wingR);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // Sombra no chão: encolhe quando ele sobe.
        const unit = side / (SIZE * PAD.span);
        const near = 1 - jump / 150;
        pen.clearRect(0, 0, side, side);
        pen.save();
        pen.translate((257 + SIZE * PAD.left) * unit, (496 + SIZE * PAD.top) * unit);
        pen.scale(118 * unit * near, 13 * unit * near);
        const shade = pen.createRadialGradient(0, 0, 0.2, 0, 0, 1);
        shade.addColorStop(0, `rgba(18, 22, 60, ${0.34 * near})`);
        shade.addColorStop(1, 'rgba(18, 22, 60, 0)');
        pen.fillStyle = shade;
        pen.fillRect(-1, -1, 2, 2);
        pen.restore();
        pen.drawImage(board, 0, board.height - side, side, side, 0, 0, side, side);
        this.el.classList.add('live');
    }

    rest() {
        this.el.classList.remove('live');
        this.canvas.remove();
        watcher?.unobserve?.(this.el);
        cast.delete(this);
    }
}

function frame(now) {
    const dt = Math.min(0.034, (now - last) / 1000);
    last = now;
    let busy = false;
    for (const one of cast) {
        if (!one.el.isConnected) { one.rest(); continue; }
        one.box = null;
        if (!one.seen || !gl) continue;
        busy = true;
        one.step(dt);
    }
    running = busy;
    if (busy) requestAnimationFrame(frame);
}

function run() {
    if (running || !cast.size) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
}

/* ---------- Uso ---------- */

export const mascot = (mood = 'idle') => `<span class="toco" data-mood="${mood}" aria-hidden="true"><img src="${url(poseOf(mood))}" width="${SIZE}" height="${SIZE}" alt="" draggable="false"></span>`;

const actorOf = (el) => [...cast].find((one) => one.el === el);

/** Põe um Toco vivo no lugar. `show` deixa ele acenar sozinho; `calm` só o contém. */
export function seat(box, mood = 'idle', live = 'calm') {
    box.innerHTML = mascot(mood);
    const el = box.firstElementChild;
    el.dataset.live = live;
    if (calm() || !start()) return el;
    const one = new Actor(el);
    cast.add(one);
    one.enter(mood);
    run();
    return el;
}

function wear(el, mood) {
    el.dataset.mood = mood;
    el.firstElementChild.src = url(poseOf(mood));
}

export function setMood(root, mood) {
    root?.querySelectorAll('.toco').forEach((el) => {
        const same = el.dataset.mood === mood;
        wear(el, mood);
        if (!same || mood === 'happy' || mood === 'sad') actorOf(el)?.enter(mood);
    });
}

/** Veste um humor por alguns segundos, com um pulo. */
export function flash(el, pose, seconds = 1.6) {
    const one = actorOf(el);
    if (one) {
        one.borrow(pose, seconds);
        one.act('hop');
        if (pose === 'happy') one.act('hop', 0.5, 0.7);
        return;
    }
    const { mood } = el.dataset;
    wear(el, pose);
    setTimeout(() => { if (el.dataset.mood === pose) wear(el, mood); }, seconds * 1000);
}

/** Toque no Toco: um pulo e um humor de surpresa. */
let poked = 0;
export function poke(el) {
    const next = ['happy', 'cool', 'think'].filter((pose) => pose !== el.dataset.mood)[poked++ % 2];
    audio.pop(poked % 6);
    flash(el, next);
}
