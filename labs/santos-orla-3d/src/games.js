/**
 * Jogos na areia: vôlei de praia em duplas e frescobol.
 *
 * Bola em voo livre entre dois contatos A e B, sem arrasto:
 *   ápice   H = max(yA, yB) + folga
 *   subida  tA = √(2(H − yA)/g)      descida  tB = √(2(H − yB)/g)      T = tA + tB
 *   y(τ) = yA + g·tA·τ − g·τ²/2      x, z lineares em τ
 * A partida é uma roda fixa de passes de período P = ΣT, então o estado sai só do relógio e
 * todo contato acontece na mão de alguém:
 *   vôlei      recebe (manchete, 0,95 m) → levanta (toque, 2,05 m) por cima da rede de 2,45 m
 *   frescobol  dupla a 7 m, raquetada a 1,1 m de altura, ~0,5 s por batida
 * Cada contato cai num ponto sorteado em volta da posição do jogador; ele se desloca até lá
 * entre um toque e outro, sempre de frente para a bola.
 *
 * Bola, raquete e jogadores aparecem juntos: se falta um jogador, não há bola.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { damp } from '../../shared/gfx/core.js';
import { poseVolley, posePaddle } from './people.js';
import { DUSK } from './batch.js';

const G = 9.81;
const RULES = {
    // `at` = altura do contato; `reach`, `side` = à frente e à direita do corpo; `room` = raio do deslocamento
    volley: { order: [2, 0, 3, 1], at: [0.95, 2.05, 0.95, 2.05], reach: [0.42, 0.16, 0.42, 0.16], side: 0, lift: [1.7, 1.3, 1.7, 1.3], room: 0.85, r: 0.105, color: 0xf2d23c },
    frescobol: { order: [0, 1], at: [1.1, 1.1], reach: [0.42, 0.42], side: 0.5, lift: [0.32, 0.32], room: 0.45, r: 0.034, color: 0x2456a8 }
};
const smooth = (a, b, v) => {
    const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
};
const mod = (v, n) => ((v % n) + n) % n;
/** Ruído fixo por contato, em [−1, 1). */
function jitter(seed, n) {
    let h = Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(n + 17, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 13)) >>> 0) / 2147483648 - 1;
}

/** Raquete de madeira de 47 cm, com o cabo na origem e o aro para −y. */
function paddleGeometry() {
    const paint = (g, color) => {
        const c = new THREE.Color(color);
        const n = g.attributes.position.count;
        const a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) c.toArray(a, i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(a, 3));
        return g;
    };
    return mergeGeometries([
        paint(new THREE.CylinderGeometry(0.118, 0.118, 0.012, 18).rotateZ(Math.PI / 2).scale(1, 1.12, 1).translate(0, -0.29, 0), 0xb8763a),
        paint(new THREE.CylinderGeometry(0.119, 0.119, 0.006, 18).rotateZ(Math.PI / 2).scale(1, 1.13, 1).translate(0, -0.29, 0), 0x3a2414),
        paint(new THREE.CylinderGeometry(0.016, 0.019, 0.2, 8).translate(0, -0.08, 0), 0x1c1a19)
    ]);
}

export function createGames(crowd, max) {
    const root = new THREE.Group();
    root.name = 'games';
    const ball = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ roughness: 0.6 }), max);
    ball.setColorAt(0, new THREE.Color());
    const paddle = new THREE.InstancedMesh(paddleGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), max * 2);
    for (const mesh of [ball, paddle]) {
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.count = 0;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        root.add(mesh);
    }
    const grip = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.35, 0, 0)).setPosition(0.012, -0.075, 0.02);
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    const matches = [];
    let paddles = 0;

    function add(kind, team) {
        if (matches.length >= max) return;
        const rule = RULES[kind];
        const n = rule.order.length;
        const seed = team[0].who;
        // contato j: quem toca e de onde a bola vem para ele
        const hits = rule.order.map((who, j) => {
            const p = team[who];
            const from = team[rule.order[(j + n - 1) % n]];
            const yaw = Math.atan2(from.x - p.x, from.z - p.z);
            const reach = rule.reach[j];
            return {
                p, j,
                bx: p.x, by: p.y, bz: p.z,
                dx: Math.sin(yaw) * reach - Math.cos(yaw) * rule.side,
                dz: Math.cos(yaw) * reach + Math.sin(yaw) * rule.side,
                y: p.y + rule.at[j], t: 0, rise: 0, T: 0
            };
        });
        let t = 0;
        hits.forEach((h, j) => {
            const to = hits[(j + 1) % n];
            const top = Math.max(h.y, to.y) + rule.lift[j];
            h.t = t;
            h.rise = Math.sqrt((2 * (top - h.y)) / G);
            h.T = h.rise + Math.sqrt((2 * (top - to.y)) / G);
            t += h.T;
        });
        const match = { kind, rule, hits, period: t, seed, phase: Math.abs(jitter(seed, 3)) * t, x: 0, y: 0, z: 0, on: false };
        hits.forEach((h) => { h.p.game = { match, hit: h, swing: 1, step: 0, moving: 0, set: rule.at[h.j] > 1.5 }; });
        matches.push(match);
    }
    /** Desvio do n-ésimo contato do jogador em relação à posição dele. */
    const offX = (g, h, n) => jitter(g.seed + h.j * 31, n * 2) * g.rule.room;
    const offZ = (g, h, n) => jitter(g.seed + h.j * 31, n * 2 + 1) * g.rule.room;

    return {
        root,
        reset() { matches.length = 0; },
        add,
        step(t, dt, cam, reach, night) {
            paddles = 0;
            let count = 0;
            // Alguém caiu ou correu: o jogo acaba ali.
            for (let i = matches.length - 1; i >= 0; i--) {
                const players = matches[i].hits.map((h) => h.p);
                if (!players.some((p) => p.fall || p.flee)) continue;
                for (const p of players) {
                    p.game = null;
                    if (p.mode === 'play') p.mode = 'idle';
                }
                matches.splice(i, 1);
            }
            for (const g of matches) {
                const now = t + g.phase;
                const lap = Math.floor(now / g.period);
                const at = now - lap * g.period;
                let j = g.hits.length - 1;
                while (g.hits[j].t > at) j--;
                const a = g.hits[j];
                const last = j === g.hits.length - 1;
                const b = g.hits[last ? 0 : j + 1];
                const lapB = last ? lap + 1 : lap;
                const tau = at - a.t;
                const f = tau / a.T;
                const ax = a.bx + a.dx + offX(g, a, lap);
                const az = a.bz + a.dz + offZ(g, a, lap);
                g.x = ax + (b.bx + b.dx + offX(g, b, lapB) - ax) * f;
                g.z = az + (b.bz + b.dz + offZ(g, b, lapB) - az) * f;
                g.y = a.y + G * a.rise * tau - (G * tau * tau) / 2;
                g.on = night <= DUSK;
                for (const h of g.hits) {
                    const { p } = h;
                    const s = p.game;
                    const since = mod(at - h.t, g.period);
                    const until = g.period - since;
                    const n = Math.floor((now - h.t) / g.period);
                    const k = smooth(0.25, 0.85, since / g.period);
                    const ox = offX(g, h, n);
                    const oz = offZ(g, h, n);
                    const ex = offX(g, h, n + 1) - ox;
                    const ez = offZ(g, h, n + 1) - oz;
                    p.x = h.bx + ox + ex * k;
                    p.z = h.bz + oz + ez * k;
                    s.step = (k * Math.hypot(ex, ez)) / 0.42;
                    s.moving = Math.min(1, Math.hypot(ex, ez)) * 4 * k * (1 - k);
                    s.swing = until < 0.34 ? -until / 0.34 : since < 0.42 ? since / 0.42 : 1;
                    const bx = g.x - p.x;
                    const bz = g.z - p.z;
                    if (bx * bx + bz * bz > 1.4) {
                        const turn = Math.atan2(bx, bz) - p.ry;
                        p.ry += damp(0, Math.atan2(Math.sin(turn), Math.cos(turn)), 9, dt);
                    }
                    if (!p.ready || Math.abs(p.x - cam.x) > reach) g.on = false;
                }
                if (!g.on) continue;
                const { r } = g.rule;
                ball.setMatrixAt(count, m.makeScale(r, r, r).setPosition(g.x, g.y, g.z));
                ball.setColorAt(count++, color.set(g.rule.color));
            }
            ball.count = count;
            ball.visible = count > 0;
            ball.instanceMatrix.needsUpdate = ball.instanceColor.needsUpdate = count > 0;
        },
        pose(p, t) {
            const { match, swing, step, moving, set } = p.game;
            if (match.kind === 'volley') poseVolley(p.h, t, swing, step, moving, set);
            else posePaddle(p.h, t, swing, step, moving);
        },
        hold(p, hand) {
            if (p.game.match.kind !== 'frescobol' || paddles >= max * 2) return;
            paddle.setMatrixAt(paddles++, m.multiplyMatrices(hand, grip));
        },
        end() {
            paddle.count = paddles;
            paddle.visible = paddles > 0;
            paddle.instanceMatrix.needsUpdate = paddles > 0;
        }
    };
}
