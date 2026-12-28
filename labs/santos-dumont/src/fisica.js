/**
 * fisica — voo do Nº 6 e do 14-Bis. Sem DOM nem three: roda igual no navegador e em tests/santos-dumont.mjs.
 *
 * DIRIGÍVEL Nº 6 (SI: m, kg, s, N; proa em radianos a partir do norte, sentido leste)
 *   Vento      v(h) = 6 · (h / 300)^0,24 m/s, soprando de 210°
 *   Empuxo     T = 647 · a² · (1 − v / 25)       a = rotação do motor (0 a 1)
 *   Arrasto    D = ½ · 1,22 · 8,1 · v²            limita o balão a 9,1 m/s
 *   Flutuação  F(kgf) = 3 + lastro jogado + cabo no chão · 0,62 − 690 · h / 8500 − 690 · ΔT / 288 − gás perdido
 *              O gás esfria até 5 °C sobre as árvores do Bois e o balão pesa até 12 kgf a mais.
 *   Vertical   720 · dw/dt = 9,81 · F + T · sen θ + sustentação do casco − ½ · 1,22 · 95 · w · |w|
 *   Arfagem    os pesos móveis inclinam a quilha até ±20°, com constante de tempo de 2,2 s
 *   Leme       taxa máxima de 7°/s, proporcional ao vento da hélice e à velocidade
 *
 * 14-BIS
 *   Empuxo     T = 1240 · a · (1 − v / 30) N      Antoinette de 50 cv, hélice de 2,5 m
 *   Asa        L = ½ · 1,22 · 52 · v² · CL        CL = 0,42 + 4,3 · α, com estol acima de 15°
 *   Arrasto    CD = 0,125 + 0,075 · CL² ; no chão soma 4% do peso que ainda está nas rodas
 *   Arfagem    θ'' = 2,6 · canard + 0,55 · α − 1,9 · θ'   (canard na frente: levemente instável)
 *   Rolagem    φ'' = 1,5 · ailerons − 1,3 · φ' + rajada
 */
import { NUMERO6 as N6, VENTO } from './config.js';

export const RHO = 1.22, G = 9.81;
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const chega = (v, alvo, tau, dt) => v + (alvo - v) * (1 - Math.exp(-dt / tau));

/** Vento na altura h acima do rio, com ondulação lenta. Devolve [leste, sul]. */
export function vento(h, t = 0) {
    const v = VENTO.torre * (Math.max(6, h) / VENTO.alt) ** VENTO.expoente * (1 + 0.07 * Math.sin(t / 37) + 0.05 * Math.sin(t / 13 + 1));
    const para = (VENTO.de + 180 + 5 * Math.sin(t / 71)) * Math.PI / 180;
    return [Math.sin(para) * v, -Math.cos(para) * v];
}

export function criaVoo({ x = 0, y = 0, z = 0, proa = Math.PI / 2 } = {}) {
    return { x, y, z, proa, arfagem: 0, taxa: 0, v: 0, w: 0, vx: 0, vz: 0, leme: 0, pesos: 0, rpm: 0, motor: 1, dT: 0, lastro: N6.lastro, gas: 0, guia: 0, cheio: 1, t: 0, forca: 0, noChao: true };
}

/**
 * Avança o dirigível em dt segundos. c = { leme −1..1 (direita +), pesos −1..1 (subir +), gas 0..1, guia m }.
 * amb = { chao(x, z), bois(x, z) 0..1 }.
 */
export function passoVoo(e, c, amb, dt) {
    e.t += dt;
    const solo = amb.chao(e.x, e.z), h = e.y - 27;
    e.leme = chega(e.leme, lim(c.leme, -1, 1), 0.5, dt);
    e.pesos = chega(e.pesos, lim(c.pesos, -1, 1), 1.1, dt);
    e.rpm = chega(e.rpm, lim(c.gas, 0, 1) * e.motor, e.motor < 0.3 ? 1.4 : 2.2, dt);
    e.arfagem = chega(e.arfagem, e.pesos * 0.35, 2.2, dt);
    const T = N6.empuxo * e.rpm * e.rpm * (1 - e.v / 25);
    e.v += (T * Math.cos(e.arfagem) - 0.5 * RHO * N6.cda * e.v * Math.abs(e.v)) / N6.massa * dt;
    e.taxa = chega(e.taxa, e.leme * 0.122 * lim(0.25 * e.rpm + e.v / 8.8 * 0.85, 0, 1.05), 1.6, dt);
    e.proa += e.taxa * dt;
    // o gás troca calor devagar com o ar: mais frio sobre a mata, enquanto o balão está baixo
    const frio = -5 * amb.bois(e.x, e.z) * lim(1 - (e.y - solo - 160) / 160, 0, 1);
    e.dT = chega(e.dT, frio, 55, dt);
    e.guia = chega(e.guia, c.guia ?? 0, 2.5, dt);
    const pend = Math.min(e.guia, Math.max(0, e.y - solo)), noSolo = e.guia - pend;
    e.forca = 3 + (N6.lastro - e.lastro) + noSolo * N6.guiaPeso - 690 * h / 8500 + 690 * e.dT / 288 - e.gas;
    const casco = 0.5 * RHO * 33 * e.v * e.v * Math.sin(2 * e.arfagem) * 0.9;
    e.w += (G * e.forca + T * Math.sin(e.arfagem) + casco - 0.5 * RHO * 95 * e.w * Math.abs(e.w)) / N6.massa * dt;
    const [ux, uz] = vento(e.y - 27, e.t);
    // perto do chão a vizinhança freia o vento e o cabo arrasta
    const k = lim((e.y - solo) / 25, 0, 1);
    e.vx = Math.sin(e.proa) * e.v * Math.cos(e.arfagem) + ux * k;
    e.vz = -Math.cos(e.proa) * e.v * Math.cos(e.arfagem) + uz * k;
    if (noSolo > 1) { const f = 1 - Math.min(0.1, noSolo * 0.004); e.vx *= f; e.vz *= f; }
    e.x += e.vx * dt; e.z += e.vz * dt; e.y += e.w * dt;
    const min = solo + 1.35;
    e.noChao = e.y <= min + 0.02;
    if (e.y < min) { e.y = min; e.w = Math.max(0, e.w); }
    e.cheio = lim(1 - e.gas / 60 + e.dT * 0.03, 0.2, 1);
    return e;
}

/** Joga m kg de lastro de água. */
export function jogaLastro(e, m) { const q = Math.min(m, e.lastro); e.lastro -= q; return q; }

const M14 = 290, S14 = 52;

export function criaAviao({ x = 0, z = 0, proa = 0 } = {}) {
    return { x, z, proa, y: 0, v: 0, w: 0, arfagem: 0.02, q: 0, rol: 0, p: 0, rpm: 0, canard: 0, asas: 0, ar: false, decolou: null, distancia: 0, tempo: 0, pico: 0, t: 0, fim: null, corrida: 0 };
}

/** Um passo do 14-Bis. c = { gas, canard −1..1 (subir +), asas −1..1 (direita +) }. y é a altura das rodas. */
export function passoAviao(e, c, dt, rajada = 0) {
    if (e.fim) return e;
    e.t += dt;
    e.rpm = chega(e.rpm, c.gas, 0.8, dt);
    e.canard = chega(e.canard, lim(c.canard, -1, 1), 0.18, dt);
    e.asas = chega(e.asas, lim(c.asas, -1, 1), 0.2, dt);
    const g = Math.atan2(e.w, Math.max(1, e.v)), al = e.arfagem + 0.09 - g; // asa montada 5° acima da quilha
    let CL = 0.42 + 4.3 * al;
    const est = 0.26;
    if (al > est) CL = Math.max(0.5, (0.42 + 4.3 * est) - (al - est) * 6);
    const qd = 0.5 * RHO * e.v * e.v, solo = 1 + 0.22 * Math.exp(-e.y / 3.5); // efeito solo
    const L = qd * S14 * CL * solo * Math.cos(e.rol), D = qd * S14 * (0.125 + 0.075 * CL * CL / solo);
    const T = 1240 * e.rpm * (1 - e.v / 30), P = M14 * G;
    const apoio = e.y <= 0.001 ? Math.max(0, P - L) : 0;
    e.v = Math.max(0, e.v + (T * Math.cos(e.arfagem) - D - 0.04 * apoio - P * Math.sin(g) * (e.y > 0 ? 1 : 0)) / M14 * dt);
    const cima = (L - P) * Math.cos(g) + T * Math.sin(e.arfagem);
    if (e.y <= 0.001 && cima < 0) e.w = Math.min(0, e.w); else e.w += (cima - 40 * e.w) / M14 * dt;
    const ef = lim(qd / 60, 0, 1.2);
    e.q += (2.6 * e.canard * ef + 0.55 * al * ef * (e.y > 0 ? 1 : 0) - 1.9 * e.q) * dt;
    e.arfagem += e.q * dt;
    e.p += (1.5 * e.asas * ef - 1.3 * e.p + rajada * ef * (e.y > 0.05 ? 1 : 0)) * dt;
    e.rol += e.p * dt;
    e.y += e.w * dt;
    const antes = e.ar;
    if (e.y <= 0) {
        const vs = -e.w;
        e.y = 0; e.w = Math.max(0, e.w);
        if (e.ar && vs > 2.6) e.fim = 'quebrou';
        if (Math.abs(e.rol) > 0.24 && e.ar) e.fim = 'asa';
        e.ar = false;
        e.arfagem = lim(e.arfagem, -0.02, 0.2); if (e.arfagem <= -0.02 || e.arfagem >= 0.2) e.q = 0;
        e.rol = chega(e.rol, 0, 0.3, dt); e.p *= 0.9;
        if (antes && !e.fim) e.fim = 'pousou';
        e.corrida += e.v * dt;
    } else if (e.y > 0.12) e.ar = true;
    if (Math.abs(e.rol) > 0.24 && e.y < 0.9) { e.fim = 'asa'; }
    if (e.ar) {
        if (!e.decolou) e.decolou = { x: e.x, z: e.z, t: e.t };
        e.distancia = Math.hypot(e.x - e.decolou.x, e.z - e.decolou.z);
        e.tempo = e.t - e.decolou.t;
        e.pico = Math.max(e.pico, e.y);
    }
    e.proa += e.rol * 0.35 * dt * (e.ar ? 1 : 0);
    e.x += Math.sin(e.proa) * e.v * dt;
    e.z -= Math.cos(e.proa) * e.v * dt;
    return e;
}

/**
 * Pilotagem assistida do 14-Bis: a seta pede subida ou descida e o canard é dosado sozinho.
 * ey e ex vão de −1 a 1. Subida pedida: 1,2 m/s; descida: 1,3 m/s; sem comando, segura a altura.
 */
export function assisteAviao(e, ey, ex) {
    const sobe = ey > 0 ? 1.2 * ey : 1.3 * ey;
    const alvo = !e.ar ? (ey > 0.1 && e.v > 9.2 ? 0.1 : 0) : lim(0.045 + (sobe - e.w) * 0.09, -0.08, 0.13);
    return { canard: lim((alvo - e.arfagem) * 7 - e.q * 3, -1, 1), asas: lim((ex * 0.16 - e.rol) * 5 - e.p * 2, -1, 1) };
}
