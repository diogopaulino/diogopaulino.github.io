/**
 * walk — gente que anda de um ponto a outro e volta, como função pura do tempo.
 *
 *   ciclo = 2·(L/v + pausa), com v = passo do clipe para aquela pessoa (o pé não escorrega).
 * Na pausa a pessoa vira em 1 s e espera; os clipes se misturam em 0,3 s nas trocas.
 */
import { smoothstep } from '../../shared/gfx/core.js';
import { glance } from './gaze.js';

const FADE = 0.3;

/** Patrulha entre a e b ([x, y, z]). Devolve f(t). */
export function patrol(crowd, who, a, b, { clip = 'walk', idle = 'wait1', rest = 4, off = 0 } = {}) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const go = Math.hypot(dx, dz) / crowd.pace(who, clip);
    const half = go + rest;
    const yaw = Math.atan2(dx, dz);
    return (t) => {
        const c = (((t + off) % (2 * half)) + 2 * half) % (2 * half);
        const back = c >= half;
        const k = back ? c - half : c;
        const u = Math.min(1, k / go);
        const s = back ? 1 - u : u;
        who.x = a[0] + dx * s;
        who.y = a[1] + dy * s;
        who.z = a[2] + dz * s;
        who.yaw = yaw + (back ? Math.PI : 0) + smoothstep(0.2, 1.2, k - go) * Math.PI;
        who.clip = clip;
        who.time = k;
        who.clipB = idle;
        who.timeB = t;
        who.mix = k < go ? 1 - smoothstep(0, FADE, k) : smoothstep(0, FADE, k - go);
        glance(who, t, off, null, 0.18 + who.mix * 0.3);
        if (who.mix >= 1) { who.clip = idle; who.time = t; who.clipB = null; }
    };
}

/** Percurso contínuo: pts [[x, y, z], …]. `at(d)` dá posição e rumo, com a curva suavizada em `ease` metros. */
export function route(pts, { closed = false, ease = 1.2 } = {}) {
    const line = closed ? [...pts, pts[0]] : pts;
    const cum = [0];
    for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2]));
    const total = cum[cum.length - 1];
    const raw = (dist, o) => {
        const d = closed ? ((dist % total) + total) % total : Math.min(total, Math.max(0, dist));
        let i = 1;
        while (i < cum.length - 1 && cum[i] < d) i++;
        const u = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
        for (let k = 0; k < 3; k++) o[k] = line[i - 1][k] + (line[i][k] - line[i - 1][k]) * u;
        return o;
    };
    const A = [0, 0, 0];
    const B = [0, 0, 0];
    const M = [0, 0, 0];
    return {
        total,
        at(dist, out) {
            raw(dist - ease, A);
            raw(dist + ease, B);
            raw(dist, M);
            // média com dois pontos vizinhos: a esquina vira arco
            out.x = M[0] * 0.5 + (A[0] + B[0]) * 0.25;
            out.y = M[1];
            out.z = M[2] * 0.5 + (A[2] + B[2]) * 0.25;
            out.yaw = Math.atan2(B[0] - A[0], B[2] - A[2]);
            return out;
        }
    };
}
