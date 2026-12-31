/**
 * Efeitos: marca de pneu, fumaça, areia, água, faísca, fogo, clarão e risco de tiro. Três chamadas de desenho.
 *
 * Marcas: fita em anel de MARKS trechos; cada roda traseira que derrapa liga o ponto anterior ao
 *   atual com um quadrilátero de 17 cm, escuro conforme a derrapagem. O mais antigo é reescrito.
 * Partículas: anel de PUFFS pontos. O vertex shader integra tudo a partir do nascimento:
 *   Fumaça e fogo recortam a borda com ruído de 3 oitavas que gira e sobe com a idade; o fogo esfria do
 *   branco ao vermelho e vira fuligem: cor = rampa(1 − t/vida + ruído). A fumaça tem um lado claro (sol).
 * Luz: uma lâmpada pontual (fora do nível leve) serve clarão de tiro, explosão e fogo, o mais forte primeiro.
 *   p = p0 + v·(1 − e^(−kt))/k + ½·a·t²,  tamanho = s0·(1 + g·t),  alfa = a0·(1 − t/vida)²
 */
import * as THREE from 'three';

const KINDS = {
    smoke: { color: [0.62, 0.62, 0.63], size: 0.55, grow: 2.6, life: 1.1, lift: 0.7, drag: 2.2, alpha: 0.3 },
    engine: { color: [0.06, 0.058, 0.055], size: 0.55, grow: 2.3, life: 2.6, lift: 1.3, drag: 1.2, alpha: 0.62 },
    sand: { color: [0.74, 0.65, 0.49], size: 0.4, grow: 2.2, life: 0.8, lift: -1.6, drag: 1.6, alpha: 0.4 },
    water: { color: [0.85, 0.92, 0.94], size: 0.3, grow: 1.7, life: 0.7, lift: -6, drag: 0.6, alpha: 0.5 },
    grass: { color: [0.22, 0.27, 0.12], size: 0.22, grow: 0.6, life: 0.6, lift: -5, drag: 0.8, alpha: 0.6 },
    spark: { color: [5, 2.6, 0.8], size: 0.07, grow: 0, life: 0.35, lift: -7, drag: 0.4, alpha: 1 },
    fire: { color: [6, 2.1, 0.5], size: 0.8, grow: 1.1, life: 0.8, lift: 3.4, drag: 1.6, alpha: 1, soft: 1 },
    flash: { color: [9, 6, 2.6], size: 0.42, grow: 0, life: 0.06, lift: 0, drag: 1, alpha: 1, soft: 1 },
    blast: { color: [8, 4.4, 1.6], size: 3.4, grow: 1.6, life: 0.95, lift: 2.4, drag: 2.2, alpha: 1, soft: 1 },
    cloth: { color: [0.5, 0.46, 0.42], size: 0.16, grow: 2.2, life: 0.4, lift: -1, drag: 3, alpha: 0.5 },
    glass: { color: [0.75, 0.9, 0.95], size: 0.05, grow: 0, life: 0.8, lift: -9, drag: 0.5, alpha: 0.95 },
    dust: { color: [0.55, 0.5, 0.44], size: 0.7, grow: 2.6, life: 1.7, lift: 0.25, drag: 2.4, alpha: 0.36 }
};

export function createEffects(quality) {
    const root = new THREE.Group();
    root.name = 'efeitos';
    const low = quality.id === 'low';
    const MARKS = low ? 260 : 700;
    const PUFFS = low ? 140 : 420;

    const markPos = new Float32Array(MARKS * 4 * 3);
    const markA = new Float32Array(MARKS * 4);
    const index = new Uint16Array(MARKS * 6);
    for (let i = 0; i < MARKS; i++) index.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
    const markGeo = new THREE.BufferGeometry();
    markGeo.setIndex(new THREE.BufferAttribute(index, 1));
    markGeo.setAttribute('position', new THREE.BufferAttribute(markPos, 3).setUsage(THREE.DynamicDrawUsage));
    markGeo.setAttribute('aAlpha', new THREE.BufferAttribute(markA, 1).setUsage(THREE.DynamicDrawUsage));
    const marks = new THREE.Mesh(markGeo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
        vertexShader: 'attribute float aAlpha; varying float vA; void main() { vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(0.008), vA); }'
    }));
    marks.frustumCulled = false;
    marks.visible = false;
    root.add(marks);
    let head = 0;
    const trails = new Map(); // `${carro}:${roda}` → [x, y, z, t]

    const geo = new THREE.BufferGeometry();
    const attr = (name, n) => {
        const a = new THREE.BufferAttribute(new Float32Array(PUFFS * n), n).setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute(name, a);
        return a;
    };
    const P = attr('position', 3);
    const V = attr('aVel', 4);      // velocidade, instante do nascimento
    const C = attr('aColor', 4);
    const S = attr('aShape', 4);    // tamanho, crescimento, vida, empuxo
    const D = attr('aDrag', 1);
    V.array.fill(-1e6);
    D.array.fill(1);
    S.array.fill(1);
    const uniforms = { uTime: { value: 0 }, uScale: { value: 600 }, uLight: { value: 1 } };
    const puffs = new THREE.Points(geo, new THREE.ShaderMaterial({
        uniforms, transparent: true, depthWrite: false,
        vertexShader: /* glsl */ `
            attribute vec4 aVel; attribute vec4 aColor; attribute vec4 aShape; attribute float aDrag;
            uniform float uTime; uniform float uScale;
            varying vec4 vColor;
            varying float vSoft;
            varying vec2 vAge;
            void main() {
                float drag = abs(aDrag);
                vSoft = step(aDrag, 0.0);
                float t = uTime - aVel.w;
                float life = clamp(t / aShape.z, 0.0, 1.0);
                vec3 p = position + aVel.xyz * (1.0 - exp(-drag * t)) / drag + vec3(0.0, 0.5 * aShape.w * t * t, 0.0);
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                vAge = vec2(life, fract(aVel.w * 7.31 + aVel.x * 3.7));
                vColor = vec4(aColor.rgb, aColor.a * mix((1.0 - life) * (1.0 - life), 1.0 - life * life, vSoft) * smoothstep(0.0, 0.06, life + vSoft));
                gl_PointSize = min(720.0, uScale * aShape.x * (1.0 + aShape.y * t) / max(0.5, -mv.z));
                gl_Position = t < 0.0 || t > aShape.z ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */ `
            uniform float uLight;
            varying vec4 vColor;
            varying float vSoft;
            varying vec2 vAge;
            float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float vn(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
            }
            float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1 + 7.0) * 0.3 + vn(p * 4.3 + 3.0) * 0.15; }
            void main() {
                vec2 c = gl_PointCoord * 2.0 - 1.0;
                float r = dot(c, c);
                if (r > 1.0) discard;
                float glow = step(1.5, vColor.r);
                float a = vAge.y * 6.28 + vAge.x * 0.9;
                vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * c;
                float n = fbm(q * 1.9 + vAge.y * 40.0 + vec2(0.0, vAge.x * 1.6));
                if (vSoft > 0.5) {
                    // fogo: quente no miolo e no começo; o ruído rasga a borda
                    float heat = (1.0 - sqrt(r)) * 1.35 + n * 1.1 - 0.62 - vAge.x * 0.72;
                    if (heat < 0.0) discard;
                    vec3 hot = mix(vec3(0.05, 0.02, 0.01), vec3(1.5, 0.2, 0.02), smoothstep(0.0, 0.16, heat));
                    hot = mix(hot, vec3(4.2, 1.5, 0.24), smoothstep(0.1, 0.42, heat));
                    hot = mix(hot, vec3(7.5, 5.2, 2.4), smoothstep(0.42, 0.95, heat));
                    gl_FragColor = vec4(hot, vColor.a * smoothstep(0.0, 0.14, heat));
                    return;
                }
                if (glow < 0.5 && r < 1.0) {
                    float body = smoothstep(1.0, 0.1, r + (0.62 - n) * 1.5);
                    float side = 0.72 + 0.5 * dot(c, vec2(0.35, -0.6)) + (n - 0.5) * 0.7;
                    gl_FragColor = vec4(vColor.rgb * uLight * max(0.25, side), vColor.a * body * 1.25);
                    return;
                }
                gl_FragColor = vec4(vColor.rgb * mix(uLight, 1.0, glow), vColor.a * mix((1.0 - r) * (1.0 - r), 1.0, glow * (1.0 - vSoft)));
            }`
    }));
    puffs.frustumCulled = false;
    puffs.visible = false;
    root.add(puffs);
    let next = 0;
    let lastBorn = -1e6;
    let now = 0;

    function emit(kind, x, y, z, vx = 0, vy = 0, vz = 0, power = 1) {
        const k = KINDS[kind];
        const i = next++ % PUFFS;
        const j = () => Math.random() - 0.5;
        P.setXYZ(i, x + j() * 0.2, y, z + j() * 0.2);
        V.setXYZW(i, vx + j() * 1.2, vy + Math.random() * 0.5, vz + j() * 1.2, now);
        C.setXYZW(i, ...k.color, k.alpha * power);
        S.setXYZW(i, k.size * (0.75 + Math.random() * 0.5), k.grow, k.life, k.lift);
        D.setX(i, k.soft ? -k.drag : k.drag);
        for (const a of [P, V, C, S, D]) a.needsUpdate = true;
        lastBorn = now;
        if (kind === 'flash') flare(x, y, z, 26, 0.07);
        else if (kind === 'blast') flare(x, y + 1, z, 900, 0.7);
        else if (kind === 'fire') flare(x, y + 0.4, z, 45 + Math.random() * 30, 0.16);
    }
    // só existe fora do nível leve; intensidade 0 quando não há clarão, para não recompilar material
    const lamp = low ? null : new THREE.PointLight(0xffa050, 0, 46, 2);
    if (lamp) root.add(lamp);
    let glare = { power: 0, life: 1, at: -9 };
    function flare(x, y, z, power, life) {
        const left = glare.power * Math.max(0, 1 - (now - glare.at) / glare.life);
        if (!lamp || power < left) return;
        glare = { power, life, at: now };
        lamp.position.set(x, y, z);
    }
    // chão queimado: até 8 marcas
    const burns = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12,
        vertexShader: 'varying vec2 vP; varying vec2 vW; void main() { vP = position.xz; vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * modelViewMatrix * w; }',
        fragmentShader: 'varying vec2 vP; varying vec2 vW; float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); } void main() { float r = length(vP) + (n(vW * 1.7) - 0.5) * 0.55 + (n(vW * 6.0) - 0.5) * 0.25; gl_FragColor = vec4(vec3(0.006), smoothstep(1.0, 0.25, r) * 0.88); }'
    }), 8);
    burns.count = 0;
    burns.frustumCulled = burns.visible = false;
    root.add(burns);
    let burnt = 0;
    const seat = new THREE.Matrix4();
    function scorch(x, y, z, r) {
        burns.setMatrixAt(burnt++ % 8, seat.makeScale(r, 1, r).setPosition(x, y + 0.035, z));
        burns.count = Math.min(8, burnt);
        burns.instanceMatrix.needsUpdate = burns.visible = true;
    }
    function burst(kind, x, y, z, n, force) {
        for (let i = 0; i < (low ? n / 2 : n); i++) {
            const a = Math.random() * 6.28;
            emit(kind, x, y, z, Math.cos(a) * force * Math.random(), Math.random() * force * 0.7, Math.sin(a) * force * Math.random());
        }
    }

    // riscos de tiro: segmentos que duram 60 ms
    const LINES = 24;
    const tracePos = new Float32Array(LINES * 6);
    const traceGeo = new THREE.BufferGeometry();
    traceGeo.setAttribute('position', new THREE.BufferAttribute(tracePos, 3).setUsage(THREE.DynamicDrawUsage));
    const traces = new THREE.LineSegments(traceGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(4, 3, 1.4), transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
    traces.frustumCulled = traces.visible = false;
    root.add(traces);
    const born = new Float32Array(LINES).fill(-9);
    let line = 0;
    /** Risco de (a) até (b), Vector3. O projétil só se vê num trecho do caminho. */
    function trace(a, b) {
        const i = line++ % LINES;
        const k = 0.15 + Math.random() * 0.3;
        tracePos.set([a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k, b.x, b.y, b.z], i * 6);
        born[i] = now;
        traceGeo.attributes.position.needsUpdate = traces.visible = true;
    }

    function mark(name, x, y, z, power, t) {
        const from = trails.get(name);
        if (from && t - from[3] < 0.12) {
            const dx = x - from[0];
            const dz = z - from[2];
            const d = Math.hypot(dx, dz);
            if (d < 0.22) {
                from[3] = t;
                return;
            }
            if (d < 3) {
                const nx = (-dz / d) * 0.085;
                const nz = (dx / d) * 0.085;
                const i = head++ % MARKS;
                markPos.set([from[0] + nx, from[1], from[2] + nz, from[0] - nx, from[1], from[2] - nz, x + nx, y, z + nz, x - nx, y, z - nz], i * 12);
                markA.fill(power * 0.62, i * 4, i * 4 + 4);
                markGeo.attributes.position.needsUpdate = markGeo.attributes.aAlpha.needsUpdate = true;
                marks.visible = true;
            }
        }
        trails.set(name, [x, y, z, t]);
    }

    /** Rastro de um veículo solto (veiculo.js); `id` separa os carros. */
    function wheels(id, v, t, dt) {
        if (v.asleep || v.y === null) return;
        const s = Math.sin(v.yaw);
        const c = Math.cos(v.yaw);
        const speed = v.speed;
        const back = -v.spec.base / 2;
        for (const side of [1, -1]) {
            const x = v.x + s * back + c * side * v.spec.W * 0.42;
            const z = v.z + c * back - s * side * v.spec.W * 0.42;
            const y = v.y + 0.03;
            const paved = v.surface === 'road' || v.surface === 'paved';
            if (paved && v.slip > 0.3) {
                mark(`${id}:${side}`, x, y, z, v.slip, t);
                if (Math.random() < v.slip * dt * 34) emit('smoke', x, y + 0.15, z, v.vx * 0.2, 0.4, v.vz * 0.2, v.slip);
            } else if (!paved && speed > 3 && Math.random() < dt * Math.min(30, speed * (v.surface === 'water' ? 3 : 1.6))) {
                emit(v.surface, x, y + 0.12, z, -s * speed * 0.18 + c * side, 1.6 + speed * 0.08, -c * speed * 0.18 - s * side);
            }
        }
        if (v.damage > 0.55 && Math.random() < dt * (v.damage - 0.45) * 26) {
            const nose = v.spec.L / 2 - 0.7;
            emit('engine', v.x + s * nose, v.y + 1, v.z + c * nose, v.vx * 0.4, 0.8, v.vz * 0.4, v.damage);
        }
    }

    return {
        root, emit, burst, wheels, trace, scorch,
        update(t, renderer, camera, night) {
            now = uniforms.uTime.value = t;
            uniforms.uLight.value = 0.95 - night * 0.72;
            uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
            puffs.visible = t - lastBorn < 3;
            if (lamp) lamp.intensity = glare.power * Math.max(0, 1 - (t - glare.at) / glare.life) ** 1.5;
            if (traces.visible) {
                let any = false;
                for (let i = 0; i < LINES; i++) {
                    if (t - born[i] < 0.06) any = true;
                    else tracePos.fill(0, i * 6, i * 6 + 6);
                }
                traces.visible = any;
                traceGeo.attributes.position.needsUpdate = true;
            }
        }
    };
}
