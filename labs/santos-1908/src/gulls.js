/**
 * gulls — gaivotas (H03): voo batido e planado em círculos sobre o navio, o cais e o Valongo.
 *
 * Asa de dois segmentos: o braço gira A₁ = 0,55·sen φ no ombro e a mão A₂ = 0,75·sen(φ − 0,9) no
 * punho, atrasada, então a ponta sobe dobrada e desce aberta. O batimento (2,6 Hz) aparece por
 * trechos; no resto do tempo a ave plana com diedro leve.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { kasatoPose } from './config.js';

const WRIST = 0.3;

function geometry() {
    const pos = [];
    const col = [];
    const wing = [];
    const push = (v, c, w = 0) => { pos.push(...v); col.push(...c); wing.push(w); };
    const quad = (a, b, c, d, ca, w) => { [a, b, c, a, c, d].forEach((v, i) => push(v, ca[[0, 1, 2, 0, 2, 3][i]], w[[0, 1, 2, 0, 2, 3][i]])); };
    // corpo torneado do bico à cauda: [z, raio, altura, tom]
    const W = [0.9, 0.9, 0.88];
    const G = [0.42, 0.44, 0.47];
    const K = [0.05, 0.05, 0.06];
    const Yb = [0.75, 0.5, 0.1];
    const body = [[0.3, 0.002, 0.012, Yb], [0.255, 0.011, 0.016, Yb], [0.245, 0.024, 0.022, W], [0.2, 0.04, 0.03, W], [0.15, 0.043, 0.022, W], [0.07, 0.066, 0.004, W], [-0.04, 0.07, 0, W], [-0.14, 0.045, 0.006, W], [-0.2, 0.024, 0.012, W]];
    const N = 8;
    for (let i = 0; i < body.length - 1; i++) for (let j = 0; j < N; j++) {
        const at = ([z, r, y, c], k) => { const a = (k / N) * Math.PI * 2; const up = Math.sin(a); return [[Math.cos(a) * r, y + up * r * 0.92, z], c === W && up > 0.4 && z < 0.12 ? G : c]; };
        const [a, ca] = at(body[i], j), [b, cb] = at(body[i], j + 1), [c, cc] = at(body[i + 1], j + 1), [d, cd] = at(body[i + 1], j);
        quad(a, b, c, d, [ca, cb, cc, cd], [0, 0, 0, 0]);
    }
    for (const s of [-1, 1]) quad([0, 0.014, -0.18], [s * 0.022, 0.014, -0.18], [s * 0.075, 0.018, -0.32], [0, 0.018, -0.33], [W, W, W, W], [0, 0, 0, 0]);
    // asas: [envergadura, borda de ataque z, borda de fuga z]
    const span = [[0.045, 0.1, -0.06], [0.16, 0.13, -0.05], [WRIST, 0.15, -0.035], [0.44, 0.105, -0.055], [0.57, 0.03, -0.085], [0.68, -0.07, -0.115]];
    for (const s of [-1, 1]) for (let i = 0; i < span.length - 1; i++) {
        const [x0, a0, b0] = span[i];
        const [x1, a1, b1] = span[i + 1];
        const camber = 0.022;
        const m0 = a0 * 0.62 + b0 * 0.38;
        const m1 = a1 * 0.62 + b1 * 0.38;
        const tip = i >= 3 ? K : G;
        const w = [x0, x1, x1, x0];
        quad([s * x0, 0.03, a0], [s * x1, 0.03, a1], [s * x1, 0.03 + camber, m1], [s * x0, 0.03 + camber, m0], [G, tip, tip, G], w);
        quad([s * x0, 0.03 + camber, m0], [s * x1, 0.03 + camber, m1], [s * x1, 0.024, b1], [s * x0, 0.024, b0], [G, tip, i >= 4 ? K : W, W], w);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
    g.computeVertexNormals();
    return g;
}

export function createGulls(ctx) {
    const n = ctx.quality.gulls;
    const rnd = seeded(303);
    const geo = geometry();
    const phase = new Float32Array(n);
    const birds = Array.from({ length: n }, (_, i) => {
        phase[i] = rnd() * 6.283;
        return { r: 12 + rnd() * 40, h: 11 + rnd() * 20, turn: rnd() < 0.5 ? 1 : -1, v: 7 + rnd() * 3.5, ph: rnd() * 6.283, anchor: i % 4, s: 1 + rnd() * 0.25, e: 0.6 + rnd() * 0.4 };
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    const time = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uGull = time;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aWing; attribute float aPhase; uniform float uGull;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                if (aWing > 0.0) {
                    float beat = smoothstep(-0.25, 0.35, sin(uGull * 0.55 + aPhase * 3.0));
                    float ph = uGull * 16.3 + aPhase * 7.0;
                    float a1 = 0.55 * sin(ph) * beat + 0.16;
                    float a2 = 0.75 * sin(ph - 0.9) * beat - 0.2;
                    float s = sign(transformed.x), x = abs(transformed.x);
                    float arm = min(x, ${WRIST.toFixed(2)}), hand = max(0.0, x - ${WRIST.toFixed(2)});
                    float up = transformed.y;
                    transformed.x = s * (cos(a1) * arm + cos(a1 + a2) * hand);
                    transformed.y = up + sin(a1) * arm + sin(a1 + a2) * hand;
                }`);
    };
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false;
    mesh.name = 'gaivotas';
    ctx.scene.add(mesh);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const pose = {};
    return {
        update(t) {
            time.value = t;
            kasatoPose(t, pose);
            birds.forEach((b, i) => {
                const [ax, az] = b.anchor === 0 ? [pose.x - 6, pose.z - 50] : b.anchor === 1 ? [2, -60 + (i % 5) * 45] : b.anchor === 2 ? [-34, 150] : [pose.x - 4, pose.z + 20];
                // rumo tangente ao círculo; inclinação de curva tan β = v²/(g·r)
                const a = b.turn * (t * b.v) / b.r + b.ph;
                const drift = Math.sin(a * 0.5 + b.ph) * b.r * 0.3;
                p.set(ax + Math.sin(a) * b.r + drift, b.h + Math.sin(a * 1.7 + b.ph) * 2.6, az + Math.cos(a) * b.r * b.e);
                const yaw = Math.atan2(Math.cos(a) * b.turn, -Math.sin(a) * b.e * b.turn);
                q.setFromEuler(e.set(-Math.cos(a * 1.7 + b.ph) * 0.12, yaw, -b.turn * Math.min(0.7, Math.atan((b.v * b.v) / (9.81 * b.r))), 'YXZ'));
                mesh.setMatrixAt(i, m.compose(p, q, s.setScalar(b.s)));
            });
            mesh.instanceMatrix.needsUpdate = true;
        }
    };
}
