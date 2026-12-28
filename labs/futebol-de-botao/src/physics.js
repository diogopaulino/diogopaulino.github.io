/**
 * Física da mesa. Sem DOM, sem sorteio e sem relógio: a mesma entrada dá sempre a mesma saída,
 * então a partida, a previsão da mira, a IA e os testes usam exatamente estas contas.
 *
 * UNIDADES  milímetro, grama e segundo. x corre no comprimento, y na largura, z para cima.
 *           O time 0 ataca para +x.
 *
 * MEDIDAS   Regra 12 Toques da CBFM (edição de janeiro de 2025), artigos 10 a 15, coluna "ideal":
 *           mesa 1830 × 1200, campo 1670 × 1040, meta 125 × 50, bola de feltro de 10 mm e 0,2 g,
 *           goleiro 80 × 35 × 15 e botão de 35 a 60 mm com até 8 mm de altura.
 *
 * MODELO    passo fixo H = 1 ms, integração semi-implícita.
 *   Botão   disco que só desliza. Atrito de Coulomb: a = μ·g contra o movimento. Translação e giro
 *           disputam o mesmo atrito, na proporção |v| e |ω|·R/2 (disco com pressão uniforme).
 *   Batida  entre botões: impulso normal j = −(1 + e)·vₙ / (1/m₁ + 1/m₂) e tangencial até μ·j.
 *   Bola    esfera com giro, I = 2/5·m·r². Todo contato (mesa, botão, trave, goleiro, rede) passa
 *           pela mesma rotina `hit`: impulso normal com restituição e atrito que gira a bola.
 *           Resistência ao rolamento a = c·g e arrasto do ar a = k·v².
 *   Grau    a lateral do botão é inclinada (a "bainha"). A normal do contato aponta para cima do
 *           ângulo β, e é isso que levanta a bola. Na cavada a palheta tomba o botão e β cresce.
 */

export const H = 1 / 1000;
export const G = 9810;

export const TABLE = { x: 915, y: 600, fence: 20 };
export const FIELD = { x: 835, y: 520 };
export const AREA = { x: 300, y: 300 };
export const SMALL = { x: 110, y: 150 };
export const CIRCLE = 160;
export const SPOT = 205;
export const GOAL = { half: 62.5, height: 50, post: 2, depth: 70 };
export const KEEPER = { hx: 7.5, hy: 40, h: 35 };
export const BUTTON = { r: 23, h: 7, m: 12, beta: 14 * Math.PI / 180, chip: 37 * Math.PI / 180 };
export const BALL = { r: 5, m: 0.2 };

export const MU = 0.24;
export const DECEL = MU * G;
export const VMAX = 2700;
const DISC_E = 0.62;
const DISC_MU = 0.16;
const FENCE_E = 0.42;
const BALL_DISC_E = 0.58;
const ROLL = 0.085;
const DRAG = 0.000118;
const INERTIA = 0.4;
const REST = 45;

const CB = Math.cos(BUTTON.beta), SB = Math.sin(BUTTON.beta);
const CC = Math.cos(BUTTON.chip), SC = Math.sin(BUTTON.chip);
const LIMX = TABLE.x - BUTTON.r, LIMY = TABLE.y - BUTTON.r;

/** Distância horizontal entre os centros quando a bola encosta na lateral do botão. */
export const reach = chip => {
    const c = chip ? CC : CB, s = chip ? SC : SB;
    return BUTTON.r - BALL.r * s / c + BALL.r / c;
};

export function createWorld() {
    return {
        d: Array.from({ length: 20 }, (_, i) => ({ id: i, team: i < 10 ? 0 : 1, x: 0, y: 0, vx: 0, vy: 0, w: 0, a: 0, tag: false })),
        b: { x: 0, y: 0, z: BALL.r, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, live: true, on: -1 },
        k: [{ x: -FIELD.x + 20, y: 0, a: 0 }, { x: FIELD.x - 20, y: 0, a: 0 }],
        t: 0,
        kicker: -1,
        chip: false,
        log: freshLog(),
        sounds: null,
        net: null
    };
}

/**
 * O que a regra precisa saber sobre o lance: se o botão acionado chegou à bola, se adversário
 * foi tocado antes ou depois dela, quem tocou a bola por último e se ela saiu.
 */
function freshLog() {
    return { ball: false, ownBefore: false, foul: -1, foulX: 0, foulY: 0, after: false, last: -1, lastKeeper: -1, post: 0, save: 0, goal: -1, out: null, outAt: 0 };
}

export function cloneWorld(w) {
    return {
        d: w.d.map(o => ({ ...o })), b: { ...w.b }, k: [{ ...w.k[0] }, { ...w.k[1] }],
        t: w.t, kicker: w.kicker, chip: w.chip, log: { ...w.log }, sounds: null, net: null
    };
}

export function copyWorld(to, from) {
    for (let i = 0; i < 20; i++) Object.assign(to.d[i], from.d[i]);
    Object.assign(to.b, from.b);
    Object.assign(to.k[0], from.k[0]);
    Object.assign(to.k[1], from.k[1]);
    to.t = from.t;
    to.kicker = from.kicker;
    to.chip = from.chip;
    Object.assign(to.log, from.log);
    return to;
}

function arm(w) {
    Object.assign(w.log, freshLog());
    w.t = 0;
    w.b.live = true;
}

/** Aciona um botão. `tag` marca quem já se mexeu por causa dele (batida em cadeia conta). */
export function flick(w, id, vx, vy, chip = false) {
    arm(w);
    const s = Math.hypot(vx, vy), k = s > VMAX ? VMAX / s : 1;
    w.kicker = id;
    w.chip = chip;
    w.d[id].vx = vx * k;
    w.d[id].vy = vy * k;
    for (const o of w.d) o.tag = o.id === id;
}

/** Reposição com o goleiro: a bola sai direto da mão, sem botão. */
export function throwBall(w, team, vx, vy, vz = 0) {
    arm(w);
    w.kicker = -1;
    w.chip = false;
    for (const o of w.d) o.tag = false;
    Object.assign(w.b, { vx, vy, vz, wx: 0, wy: 0, wz: 0 });
    w.log.ball = true;
    w.log.last = team;
}

function sound(w, type, force, x, y) {
    if (w.sounds && w.sounds.length < 48) w.sounds.push({ type, force, x, y });
}

/**
 * Contato da bola com uma superfície de normal n (aponta para a bola) que se move a (sx, sy, sz).
 * Devolve o impulso normal por unidade de massa da bola.
 */
function hit(b, nx, ny, nz, sx, sy, sz, e, mu) {
    const r = BALL.r;
    const vn = (b.vx - sx) * nx + (b.vy - sy) * ny + (b.vz - sz) * nz;
    if (vn >= 0) return 0;
    const j = -(1 + (vn < -REST ? e : 0)) * vn;
    b.vx += j * nx;
    b.vy += j * ny;
    b.vz += j * nz;
    // velocidade do ponto de contato: v + ω × (−r·n)
    let tx = b.vx - sx - r * (b.wy * nz - b.wz * ny);
    let ty = b.vy - sy - r * (b.wz * nx - b.wx * nz);
    let tz = b.vz - sz - r * (b.wx * ny - b.wy * nx);
    const d = tx * nx + ty * ny + tz * nz;
    tx -= d * nx;
    ty -= d * ny;
    tz -= d * nz;
    const slip = Math.hypot(tx, ty, tz);
    if (slip > 1e-6) {
        const f = Math.min(mu * j, slip / (1 + 1 / INERTIA)) / slip;
        const fx = -tx * f, fy = -ty * f, fz = -tz * f;
        b.vx += fx;
        b.vy += fy;
        b.vz += fz;
        const q = -1 / (INERTIA * r);
        b.wx += q * (ny * fz - nz * fy);
        b.wy += q * (nz * fx - nx * fz);
        b.wz += q * (nx * fy - ny * fx);
    }
    return j;
}

function moveDisc(d) {
    const s = Math.hypot(d.vx, d.vy), spin = Math.abs(d.w) * BUTTON.r * 0.5, sum = Math.hypot(s, spin);
    if (sum < 4) {
        d.vx = d.vy = d.w = 0;
        return;
    }
    const loss = DECEL * H;
    const k = Math.max(0, 1 - loss / sum);
    d.vx *= k;
    d.vy *= k;
    d.w *= Math.max(0, 1 - 1.33 * loss / sum);
    d.x += d.vx * H;
    d.y += d.vy * H;
    d.a += d.w * H;
}

function discWall(w, d, nx, ny, depth, e, type) {
    d.x += nx * depth;
    d.y += ny * depth;
    const vn = d.vx * nx + d.vy * ny;
    if (vn >= 0) return;
    const j = -(1 + e) * vn;
    d.vx += j * nx;
    d.vy += j * ny;
    // atrito da borda: impulso tangencial no aro, com I = ½·m·R²
    const tx = -ny, ty = nx;
    const vt = d.vx * tx + d.vy * ty - d.w * BUTTON.r;
    const f = Math.max(-0.18 * j, Math.min(0.18 * j, -vt / 3));
    d.vx += f * tx;
    d.vy += f * ty;
    d.w -= 2 * f / BUTTON.r;
    if (vn < -30) sound(w, type, -vn, d.x, d.y);
}

function discPoint(w, d, px, py, pr, e, type) {
    const dx = d.x - px, dy = d.y - py, min = BUTTON.r + pr, q = dx * dx + dy * dy;
    if (q >= min * min || q === 0) return;
    const l = Math.sqrt(q);
    discWall(w, d, dx / l, dy / l, min - l, e, type);
}

function discSegment(w, d, ax, ay, bx, by, e, type) {
    const ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((d.x - ax) * ex + (d.y - ay) * ey) / (ex * ex + ey * ey)));
    discPoint(w, d, ax + ex * t, ay + ey * t, 1, e, type);
}

function discKeeper(w, d, k) {
    const c = Math.cos(k.a), s = Math.sin(k.a);
    const rx = d.x - k.x, ry = d.y - k.y;
    const lx = rx * c + ry * s, ly = ry * c - rx * s;
    const qx = Math.max(-KEEPER.hx, Math.min(KEEPER.hx, lx)), qy = Math.max(-KEEPER.hy, Math.min(KEEPER.hy, ly));
    let nx = lx - qx, ny = ly - qy, l = Math.hypot(nx, ny);
    if (l >= BUTTON.r) return;
    let depth = BUTTON.r - l;
    if (l < 1e-6) {
        nx = lx < 0 ? -1 : 1;
        ny = 0;
        l = 1;
        depth = BUTTON.r + KEEPER.hx - Math.abs(lx);
    }
    nx /= l;
    ny /= l;
    discWall(w, d, nx * c - ny * s, nx * s + ny * c, depth, 0.35, 'keeper');
}

function discStatic(w, d) {
    if (d.x > LIMX) discWall(w, d, -1, 0, d.x - LIMX, FENCE_E, 'fence');
    else if (d.x < -LIMX) discWall(w, d, 1, 0, -LIMX - d.x, FENCE_E, 'fence');
    if (d.y > LIMY) discWall(w, d, 0, -1, d.y - LIMY, FENCE_E, 'fence');
    else if (d.y < -LIMY) discWall(w, d, 0, 1, -LIMY - d.y, FENCE_E, 'fence');
    if (Math.abs(d.x) < FIELD.x - 150 || Math.abs(d.y) > 180) return;
    const s = d.x < 0 ? -1 : 1, px = s * FIELD.x, bx = s * (FIELD.x + GOAL.depth), py = GOAL.half + GOAL.post;
    discPoint(w, d, px, py, GOAL.post, 0.5, 'post');
    discPoint(w, d, px, -py, GOAL.post, 0.5, 'post');
    discSegment(w, d, px, py, bx, py, 0.1, 'net');
    discSegment(w, d, px, -py, bx, -py, 0.1, 'net');
    discSegment(w, d, bx, -py, bx, py, 0.1, 'net');
    discKeeper(w, d, w.k[d.x < 0 ? 0 : 1]);
}

function discPair(w, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, min = BUTTON.r * 2, q = dx * dx + dy * dy;
    if (q >= min * min || q === 0) return;
    const l = Math.sqrt(q), nx = dx / l, ny = dy / l, half = (min - l) / 2;
    a.x -= nx * half;
    a.y -= ny * half;
    b.x += nx * half;
    b.y += ny * half;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn >= 0) return;
    const j = -(1 + (vn < -20 ? DISC_E : 0)) * vn / 2;
    a.vx -= j * nx;
    a.vy -= j * ny;
    b.vx += j * nx;
    b.vy += j * ny;
    const tx = -ny, ty = nx;
    const vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty - (a.w + b.w) * BUTTON.r;
    // o aro cede 1/m + 2/m de cada lado, daí o 6
    const f = Math.max(-DISC_MU * j, Math.min(DISC_MU * j, -vt / 6));
    a.vx -= f * tx;
    a.vy -= f * ty;
    b.vx += f * tx;
    b.vy += f * ty;
    a.w -= 2 * f / BUTTON.r;
    b.w -= 2 * f / BUTTON.r;
    if (vn < -25) sound(w, 'disc', -vn, a.x, a.y);
    contactLog(w, a, b);
}

/** Batida entre botões: propaga a marca do lance e anota falta ou toque depois da bola. */
function contactLog(w, a, b) {
    if (a.tag === b.tag || w.kicker < 0) return;
    const other = a.tag ? b : a, team = w.d[w.kicker].team, log = w.log;
    other.tag = true;
    if (other.team === team) {
        if (!log.ball) log.ownBefore = true;
    } else if (!log.ball) {
        if (log.foul < 0) {
            log.foul = other.id;
            log.foulX = other.x;
            log.foulY = other.y;
        }
    } else log.after = true;
}

/** Bola contra o tronco de cone do botão: tampo plano e lateral inclinada. */
function ballDisc(w, b, d) {
    const dx = b.x - d.x, dy = b.y - d.y, q = dx * dx + dy * dy, far = BUTTON.r + BALL.r;
    if (q >= far * far || b.z >= BUTTON.h + BALL.r) return false;
    const chip = w.chip && d.id === w.kicker;
    const c = chip ? CC : CB, s = chip ? SC : SB, slope = s / c;
    const l = Math.sqrt(q) || 1e-6, ux = dx / l, uy = dy / l;
    const top = BUTTON.r - BUTTON.h * slope;
    let nr, nz, depth;
    if (l <= top && b.z >= BUTTON.h * 0.5) {
        nr = 0;
        nz = 1;
        depth = BUTTON.h + BALL.r - b.z;
    } else {
        // projeção no segmento (R, 0) → (R − h·tan β, h) do perfil
        const ex = -BUTTON.h * slope, len = ex * ex + BUTTON.h * BUTTON.h;
        const t = Math.max(0, Math.min(1, ((l - BUTTON.r) * ex + b.z * BUTTON.h) / len));
        nr = l - (BUTTON.r + ex * t);
        nz = b.z - BUTTON.h * t;
        const g = Math.hypot(nr, nz), inside = nr * c + nz * s < 0;
        if (!inside && g >= BALL.r) return false;
        if (inside || g < 1e-6) {
            depth = BALL.r + g;
            nr = c;
            nz = s;
        } else {
            depth = BALL.r - g;
            nr /= g;
            nz /= g;
        }
    }
    const nx = ux * nr, ny = uy * nr;
    // corrige no máximo 1,5 mm por passo: bola prensada sobe pelo grau em vez de saltar
    const push = Math.min(depth, 1.5);
    b.x += nx * push;
    b.y += ny * push;
    b.z += nz * push;
    const j = hit(b, nx, ny, nz, d.vx - d.w * dy, d.vy + d.w * dx, 0, BALL_DISC_E, 0.24);
    if (j > 0) {
        const k = BALL.m / BUTTON.m;
        d.vx -= j * nx * k;
        d.vy -= j * ny * k;
        if (j > 60) sound(w, 'ball', j, b.x, b.y);
    }
    if (j > 1) {
        if (d.tag) w.log.ball = true;
        w.log.last = d.team;
        w.log.lastKeeper = -1;
    }
    return nz > 0.95;
}

function ballSphere(w, b, px, py, pz, r, e, type) {
    const dx = b.x - px, dy = b.y - py, dz = b.z - pz, min = BALL.r + r, q = dx * dx + dy * dy + dz * dz;
    if (q >= min * min || q === 0) return;
    const l = Math.sqrt(q), nx = dx / l, ny = dy / l, nz = dz / l;
    b.x += nx * (min - l);
    b.y += ny * (min - l);
    b.z += nz * (min - l);
    const j = hit(b, nx, ny, nz, 0, 0, 0, e, 0.15);
    if (j > 40) {
        w.log.post++;
        sound(w, type, j, b.x, b.y);
    }
}

function ballKeeper(w, b, k, team) {
    if (b.z > KEEPER.h + BALL.r || Math.abs(b.x - k.x) > 60 || Math.abs(b.y - k.y) > 60) return;
    const c = Math.cos(k.a), s = Math.sin(k.a), rx = b.x - k.x, ry = b.y - k.y;
    const lx = rx * c + ry * s, ly = ry * c - rx * s;
    const qx = Math.max(-KEEPER.hx, Math.min(KEEPER.hx, lx)), qy = Math.max(-KEEPER.hy, Math.min(KEEPER.hy, ly)), qz = Math.min(KEEPER.h, b.z);
    let nx = lx - qx, ny = ly - qy, nz = b.z - qz, l = Math.hypot(nx, ny, nz);
    if (l >= BALL.r) return;
    let depth = BALL.r - l;
    if (l < 1e-6) {
        nx = lx < 0 ? -1 : 1;
        ny = nz = 0;
        l = 1;
        depth = BALL.r + KEEPER.hx - Math.abs(lx);
    }
    nx /= l;
    ny /= l;
    nz /= l;
    const gx = nx * c - ny * s, gy = nx * s + ny * c;
    b.x += gx * depth;
    b.y += gy * depth;
    b.z += nz * depth;
    const j = hit(b, gx, gy, nz, 0, 0, 0, 0.42, 0.2);
    if (j > 1) {
        w.log.last = team;
        w.log.lastKeeper = team;
        if (j > 60) {
            w.log.save++;
            sound(w, 'keeper', j, b.x, b.y);
        }
    }
}

/** Dentro da meta a rede só freia: devolve 6% da velocidade e segura a bola. */
function ballNet(w, b, s) {
    const back = FIELD.x + GOAL.depth * (1 - 0.4 * Math.min(1, b.z / GOAL.height)) - BALL.r;
    const x = b.x * s, side = GOAL.half - BALL.r + 1.5, top = GOAL.height - BALL.r;
    if (x > back) netHit(w, b, -s, 0, 0, x - back);
    if (b.y > side) netHit(w, b, 0, -1, 0, b.y - side);
    else if (b.y < -side) netHit(w, b, 0, 1, 0, -side - b.y);
    if (b.z > top) netHit(w, b, 0, 0, -1, b.z - top);
    if (x < FIELD.x + BALL.r * 0.5 && b.vx * s < 0) b.vx *= -0.1;
}

function netHit(w, b, nx, ny, nz, depth) {
    b.x += nx * depth;
    b.y += ny * depth;
    b.z += nz * depth;
    const j = hit(b, nx, ny, nz, 0, 0, 0, 0.06, 0.6);
    if (j > 30) {
        sound(w, 'net', j, b.x, b.y);
        w.net = { x: b.x, y: b.y, z: b.z, force: j, nx, ny, nz };
        b.vx *= 0.55;
        b.vy *= 0.55;
        b.vz *= 0.55;
    }
}

function stepBall(w) {
    const b = w.b, log = w.log;
    const ox = b.x, oy = b.y;
    const k = 1 - DRAG * Math.hypot(b.vx, b.vy, b.vz) * H;
    b.vx *= k;
    b.vy *= k;
    b.vz = b.vz * k - G * H;
    b.x += b.vx * H;
    b.y += b.vy * H;
    b.z += b.vz * H;

    b.on = -1;
    for (const d of w.d) if (ballDisc(w, b, d)) b.on = d.id;

    let ground = b.on >= 0;
    if (b.z <= BALL.r) {
        b.z = BALL.r;
        const j = hit(b, 0, 0, 1, 0, 0, 0, 0.5, 0.3);
        if (j > 160) sound(w, 'bounce', j, b.x, b.y);
        ground = true;
    }
    if (ground) {
        const base = b.on >= 0 ? w.d[b.on] : null, sx = base ? base.vx : 0, sy = base ? base.vy : 0;
        const rx = b.vx - sx, ry = b.vy - sy, s = Math.hypot(rx, ry), loss = ROLL * G * H;
        const f = s > loss ? loss / s : 1;
        b.vx -= rx * f;
        b.vy -= ry * f;
        b.wx *= 1 - f;
        b.wy *= 1 - f;
        b.wz *= 0.996;
    }

    const s = b.x < 0 ? -1 : 1, side = s > 0 ? 1 : 0;
    if (b.x * s > FIELD.x - 180) {
        const px = s * FIELD.x, py = GOAL.half + GOAL.post, bar = GOAL.height + GOAL.post;
        if (Math.abs(b.x - px) < 12 && Math.abs(b.y) < py + 12) {
            if (b.z < bar) ballSphere(w, b, px, b.y > 0 ? py : -py, b.z, GOAL.post, 0.6, 'post');
            ballSphere(w, b, px, Math.max(-py, Math.min(py, b.y)), bar, GOAL.post, 0.6, 'post');
        }
        ballKeeper(w, b, w.k[side], side);
    }

    if (b.live) {
        if (Math.abs(b.x) > FIELD.x) {
            // ponto exato em que a bola cruzou a linha de fundo
            const f = (s * FIELD.x - ox) / (b.x - ox || 1), y = oy + (b.y - oy) * f;
            b.live = false;
            if (Math.abs(y) < GOAL.half && b.z < GOAL.height) log.goal = side;
            else log.out = { line: 'fundo', side, x: s * FIELD.x, y };
        } else if (Math.abs(b.y) > FIELD.y) {
            b.live = false;
            log.out = { line: 'lateral', side: b.y > 0 ? 1 : -1, x: b.x, y: Math.sign(b.y) * FIELD.y };
        }
        if (!b.live) log.outAt = w.t;
    }
    if (log.goal >= 0) ballNet(w, b, s);
    else if (!b.live && b.z < TABLE.fence + BALL.r) {
        const lx = TABLE.x - BALL.r, ly = TABLE.y - BALL.r;
        if (b.x > lx && b.x < lx + 14) { b.x = lx; hit(b, -1, 0, 0, 0, 0, 0, 0.35, 0.2); }
        else if (b.x < -lx && b.x > -lx - 14) { b.x = -lx; hit(b, 1, 0, 0, 0, 0, 0, 0.35, 0.2); }
        if (b.y > ly && b.y < ly + 14) { b.y = ly; hit(b, 0, -1, 0, 0, 0, 0, 0.35, 0.2); }
        else if (b.y < -ly && b.y > -ly - 14) { b.y = -ly; hit(b, 0, 1, 0, 0, 0, 0, 0.35, 0.2); }
    }
}

const moving = d => d.vx !== 0 || d.vy !== 0 || d.w !== 0;

export function step(w) {
    w.t += H;
    const list = w.d;
    for (const d of list) if (moving(d)) moveDisc(d);
    for (let i = 0; i < 20; i++) {
        const a = list[i];
        if (!moving(a)) continue;
        for (let j = 0; j < 20; j++) if (j !== i && (j > i || !moving(list[j]))) discPair(w, a, list[j]);
        discStatic(w, a);
    }
    stepBall(w);
}

export function atRest(w) {
    const b = w.b, log = w.log;
    // bola morta: basta a cena assentar um instante
    if (!b.live && w.t - log.outAt > (log.goal >= 0 ? 0.9 : 0.5)) {
        for (const d of w.d) if (Math.hypot(d.vx, d.vy) > 60) return false;
        return true;
    }
    if (Math.abs(b.vx) + Math.abs(b.vy) > 5 || Math.abs(b.vz) > 12) return false;
    if (b.z > BALL.r + 0.6 && b.on < 0) return false;
    for (const d of w.d) if (moving(d)) return false;
    return true;
}

export function settle(w) {
    for (const d of w.d) d.vx = d.vy = d.w = 0;
    const b = w.b;
    b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0;
}

/** Roda até parar. O teto de tempo só existe por segurança: 8 s passa de qualquer lance real. */
export function run(w, limit = 8, each = null) {
    while (w.t < limit) {
        step(w);
        if (each) each(w);
        if (w.t > 0.03 && atRest(w)) break;
    }
    return w;
}

export const energy = w => w.d.reduce((s, d) => s + BUTTON.m * (d.vx ** 2 + d.vy ** 2) / 2 + BUTTON.m * BUTTON.r ** 2 * d.w ** 2 / 4, 0)
    + BALL.m * ((w.b.vx ** 2 + w.b.vy ** 2 + w.b.vz ** 2) / 2 + INERTIA * BALL.r ** 2 * (w.b.wx ** 2 + w.b.wy ** 2 + w.b.wz ** 2) / 2 + G * (w.b.z - BALL.r));

/** Velocidade horizontal da bola logo após ser batida por um botão que chega a v. */
export const ballSpeed = (v, cos = 1, chip = false) => {
    const c = chip ? CC : CB;
    return (1 + BALL_DISC_E) * v * c * c * cos;
};

const probe = { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };

/**
 * Mira: velocidade que o botão `d` precisa para mandar a bola na direção (dx, dy).
 *   ponto de contato  C = bola − reach·n̂       corte  cos θ = û·n̂, com û de d até C
 *   chegada           v² = v₀² − 2·μ·g·L        (L é a distância até C)
 * No corte, o atrito da batida puxa a bola para o lado do movimento do botão: n̂ não é a direção
 * desejada. Três voltas de ponto fixo sobre a própria rotina `hit` acham o n̂ que compensa isso.
 * `power` vai de 0 a 1 e define a velocidade na batida, então a força independe da distância.
 * Devolve null se o botão está na frente da bola (corte acima de 78°).
 */
export function aim(d, b, dx, dy, power, chip = false) {
    const g = reach(chip), c = chip ? CC : CB, s = chip ? SC : SB, v = contactSpeed(power);
    let nx = dx, ny = dy, ux, uy, cx, cy, L, cos;
    for (let i = 0; ; i++) {
        cx = b.x - nx * g;
        cy = b.y - ny * g;
        const ex = cx - d.x, ey = cy - d.y;
        L = Math.hypot(ex, ey);
        ux = L < 0.8 ? nx : ex / L;
        uy = L < 0.8 ? ny : ey / L;
        cos = ux * nx + uy * ny;
        if (cos < 0.2) return null;
        if (i === 3) break;
        probe.vx = probe.vy = probe.vz = probe.wx = probe.wy = probe.wz = 0;
        hit(probe, nx * c, ny * c, s, ux * v, uy * v, 0, BALL_DISC_E, 0.24);
        const off = Math.atan2(dx * probe.vy - dy * probe.vx, dx * probe.vx + dy * probe.vy);
        const k = Math.cos(-off), n = Math.sin(-off);
        [nx, ny] = [nx * k - ny * n, nx * n + ny * k];
    }
    const v0 = Math.sqrt(v * v + 2 * DECEL * L);
    return { vx: ux * v0, vy: uy * v0, v0, v, cx, cy, L, cos, ux, uy, ok: v0 <= VMAX };
}

/** Curva da força: sensível no começo, onde moram os toques curtos. */
export const contactSpeed = p => 70 + 2150 * Math.max(0, Math.min(1, p)) ** 1.7;
export const powerFor = v => Math.max(0, Math.min(1, (v - 70) / 2150)) ** (1 / 1.7);

/** O corredor do botão até o ponto de contato está livre? */
export function clearPath(w, id, cx, cy) {
    const d = w.d[id], ex = cx - d.x, ey = cy - d.y, L = Math.hypot(ex, ey) || 1e-6, ux = ex / L, uy = ey / L, wide = BUTTON.r * 2 + 0.5;
    if (Math.abs(cx) > LIMX || Math.abs(cy) > LIMY) return false;
    const gap = (px, py) => {
        const rx = px - d.x, ry = py - d.y, along = rx * ux + ry * uy, t = Math.max(0, Math.min(L, along));
        return along > 0 ? Math.hypot(rx - ux * t, ry - uy * t) : Infinity;
    };
    for (const o of w.d) if (o.id !== id && gap(o.x, o.y) < wide) return false;
    for (const s of [-1, 1]) {
        if (Math.max(d.x * s, cx * s) < FIELD.x - 160) continue;
        for (const py of [GOAL.half + 2, -GOAL.half - 2]) if (gap(s * FIELD.x, py) < BUTTON.r + 3) return false;
        const k = w.k[s < 0 ? 0 : 1], sn = Math.sin(k.a), cs = Math.cos(k.a);
        for (const q of [-34, -17, 0, 17, 34]) if (gap(k.x - sn * q, k.y + cs * q) < BUTTON.r + 8) return false;
    }
    return true;
}
