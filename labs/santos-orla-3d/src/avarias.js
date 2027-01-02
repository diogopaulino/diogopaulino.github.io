/**
 * Mobiliário danificado. Só no choque se recorta a geometria já pintada do
 * lote estático. Cada conjunto de peças ainda presas tem seu próprio centro
 * de giro. Todas continuam na mesma malha, inclusive rodas e carga.
 *
 * Unidades em metros e segundos. Resistências, atrito seco e restituição são
 * aproximações de jogo. A trajetória analítica permite dormir sem integrar
 * corpos distantes e reconstruir o repouso ao recarregar uma partida.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { worldGroundY } from './config.js';

const G = 9.81, HALF = Math.PI / 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);
const up = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3();
const q = new THREE.Quaternion(), yaw = new THREE.Quaternion(), m = new THREE.Matrix4();
const vec = new THREE.Vector3();
const END = 4;

// As soldas e o eixo resistem mais que uma tampa solta. Só a roda do lado
// atingido e o painel voltado para o contato podem se desprender.
function seam(part, type, v, side, face, cx, cz) {
    if (!part) return 'base';
    // Caixas fechadas e tampas continuam no carrinho num empurrão leve.
    if ((type === 'reboque' && v < 10) || (type === 'carrinho' && v < 6)) return 'base';
    if (part.startsWith('vidro')) {
        const id = part.split('/')[0];
        const x = -.9 + Number(id.slice(5)) * .105;
        // Na areia, a queda por si só não pulveriza uma garrafa. A chapa
        // em deformação quebra o vidro perto do contato em batidas fortes.
        const distance = Math.hypot(x - cx, -.42 - cz);
        return v > 14 && distance < Math.min(.48, .23 + (v - 14) * .04) ? part : id;
    }
    if (part.startsWith('roda')) return v > (type === 'reboque' ? 15 : 10) && part === 'roda' + side ? part : 'base';
    if (part.startsWith('painel')) return v > 9 && part === 'painel' + face ? part : 'base';
    if (part === 'aro') return v > 8 ? part : 'base';
    if (part === 'toldo') return v > (type === 'reboque' ? 12 : 8) ? part : 'base';
    if (type === 'lixeira' && v < 6.5) return 'base';
    if (type === 'banco' && v < 7) return 'base';
    if (part === 'botijão' && v < 13) return 'base';
    return part;
}

// Conservar cada índice local mantém UVs, letreiros, cores e acabamento
// do exemplar real sem clonar a geometria das peças vizinhas.
function cut(range, indices, at) {
    const g = new THREE.BufferGeometry();
    for (const [key, attr] of Object.entries(range.geometry.attributes)) {
        const n = attr.itemSize;
        const a = attr.array.slice(range.vertex * n, (range.vertex + range.count) * n);
        const out = new THREE.BufferAttribute(a, n, attr.normalized);
        if (key === 'position' || key === 'normal') out.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(key, out);
    }
    g.setIndex(new THREE.BufferAttribute(indices.map(i => i - range.vertex), 1));
    return g.translate(-at.x, -at.y, -at.z);
}

// Recalque da chapa pelo lado do contato, enrugamento da lona e flexão
// dos tubos. Tudo no espaço da peça, antes da rotação de queda.
function crush(g, type, v, dx, dz, cx, cz) {
    if (type !== 'carrinho' && type !== 'reboque') return;
    const k = clamp((v - 6) / 14);
    if (!k) return;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const close = clamp(1 - ((x - cx) ** 2 + (z - cz) ** 2) / 1.45);
        const high = clamp((y - 1.25) / 1.35);
        // O varal de empurrar e a lança do reboque dobram perto dos
        // pontos de solda. Não sustentam a carroceria no ar pelo engate.
        const rail = type === 'reboque' ? 1.04 : .75;
        const end = clamp(x - rail, 0, 1) * clamp((k - .1) * 2) * (y < 1.08 ? 1 : 0);
        const dent = k * (.19 * close * clamp(1 - Math.abs(y - .66)) - high * .36);
        const fold = k * high * (.16 + .16 * Math.sin(x * 5 + z * 2) + .22 * close);
        p.setXYZ(i, x + dx * dent - end * .93, y - fold - .04 * k * close + end * .38, z + dz * dent);
    }
    g.computeVertexNormals();
}

/** Queda livre e repiques cada vez mais curtos, mesmo em quadros longos. */
function bounce(h, vy, t, restitution) {
    const speed = Math.sqrt(vy * vy + 2 * G * h);
    const fall = (vy + speed) / G;
    if (t < fall) return h + (vy - .5 * G * t) * t;
    t -= fall;
    for (let v = speed * restitution; v > .14; v *= restitution) {
        if (t <= 2 * v / G) return t * (v - .5 * G * t);
        t -= 2 * v / G;
    }
    return 0;
}

function flight(part, type, size, speed, rnd, side, leverage) {
    const load = type === 'reboque';
    // Velocidade horizontal transmitida, desaceleração, velocidade vertical,
    // rotação final e tempo para o primeiro contato da lateral com o chão.
    const v = Math.min(speed, 24);
    let u = v * .25, brake = 6, lift = 0, tilt = HALF, duration = .43;
    let drift = 0, delay = 0, twist = .28 * leverage, rebound = .16;
    if (part === 'base') {
        if (type === 'lixeira') {
            u = .19 * v;
            if (v < 6.5) tilt = 0;
        } else if (type === 'banco') {
            u = .22 * v;
            tilt = 0; twist = .32; drift = .38;
        } else {
            u = Math.min(load ? 6 : 7, v * (load ? .35 : .42));
            tilt = v > (load ? 12 : 8) ? HALF : 0;
            duration = load ? .72 : .54;
            twist = (.6 + v * .05) * leverage;
        }
    } else if (part === 'toldo') {
        // O toldo perde o apoio e fica para trás quando a caixa desliza.
        u = .08 * v; brake = 4; duration = .78; tilt = load ? .3 : HALF;
        drift = -.36 * side; twist = -.42 * side;
    } else if (part.startsWith('roda')) {
        u = Math.min(6, .39 * v); brake = 3.2; drift = .55 * side;
        lift = .32; duration = 1.2; twist = .12 * side;
    } else if (part.startsWith('pé')) {
        u = v * (.065 + rnd() * .05);
        brake = 7; tilt = HALF; duration = .54;
        drift = part.endsWith('dir') ? .54 : -.48;
    } else if (part === 'encosto') {
        u = .16 * v; lift = .28; twist = -.26; drift = -.84; tilt = HALF - .25;
    } else if (part === 'aro') {
        tilt = 0; u = Math.sqrt(2 * brake * (.93 + (.19 * v) ** 2 / 12)); twist = .65 * side; lift = .23;
    } else if (part.startsWith('painel') || part === 'cartaz') {
        u = v * .12; drift = .96 * side;
    } else if (part.startsWith('vidro')) {
        const cracked = part.includes('/');
        u = Math.min(3.6, v * (.074 + rnd() * .097));
        brake = cracked ? 6.8 : 4.6;
        drift = (rnd() - .5) * 1.6;
        tilt = cracked ? HALF * (.57 + rnd() * .85) : HALF;
        rebound = cracked ? .1 : .19;
        twist = (rnd() - .5) * 3.1;
        duration = .48;
    } else if (part === 'botijão') {
        u = .12 * v; brake = 3.8; drift = -.35;
    } else {
        const rolling = part.startsWith('fruta') || part === 'lata' || part === 'garrafa';
        rebound = rolling ? .34 : .18;
        u = Math.min(4.2, v * (.055 + rnd() * .15));
        if (type === 'lixeira') {
            // O conteúdo sai pela boca quando a caixa inclina.
            delay = .16 + rnd() * .07;
            u += 1.25;
            drift += (part === 'garrafa' || part === 'copo' ? .7 : -.7);
            brake = rolling ? 3.1 : 4.1;
            lift = .3 + rnd() * .62;
        }
        if (type !== 'lixeira') brake = rolling ? 1.9 + rnd() : 5.5;
        drift += (rnd() - .5) * 1.7;
        tilt = rolling ? 3 * HALF : HALF;
        if (part.startsWith('carga') && size.y < Math.min(size.x, size.z)) tilt = 0;
        twist = (rnd() - .5) * 4;
        duration = .45 + rnd() * .25;
    }
    return { u, brake, lift, tilt, duration, drift, delay, twist, rebound, size };
}

// A carcaça ainda pode estar na frente do para-choque quando a velocidade
// do veículo supera a de deslizamento. Projete o centro no referencial do
// carro e retire a sobreposição pela face mais próxima. Só a correção em
// metros entra na partida, nunca uma referência ao carro.
function displace(hit, car, x, z, type, reach, blocked) {
    const radius = type === 'reboque' ? .87 : type === 'carrinho' ? .61 : .32;
    const sx = hit.sx || 0, sz = hit.sz || 0;
    const dx = x + sx - car.x, dz = z + sz - car.z;
    const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw);
    const along = dx * sn + dz * cs, across = dx * cs - dz * sn;
    const front = car.len / 2 + radius - Math.abs(along);
    const side = car.wid / 2 + radius - Math.abs(across);
    if (!(front > 0 && side > 0)) return;
    const move = (ux, uz, d) => {
        const px = sx + ux * d, pz = sz + uz * d;
        if (Math.hypot(px, pz) > 5 || blocked(x + px, z + pz, reach)) return false;
        hit.sx = px;
        hit.sz = pz;
        return true;
    };
    if (front < side && Math.hypot(sx, sz) < 3.7 && move(sn, cs, Math.sign(along) * front)) return;
    // Uma mureta ou poste pode prensar a caixa. Ela escapa pela lateral.
    const slide = Math.min(.105, side) * (Math.sign(across) || 1);
    if (!move(cs, -sn, slide)) move(cs, -sn, -slide);
}

// Depois do primeiro balanço, procurar a face com menor energia potencial.
// A altura do centro em função do ângulo é o negativo do vértice mais
// baixo. Avaliar apenas na quebra, incluindo os volumes irregulares.
function settle(body, src, rotation) {
    const { name, flight: f, spans } = body;
    let azimuth = Math.atan2(f.dx, f.dz);
    if (name === 'encosto') azimuth = rotation;
    if (name.startsWith('pé')) azimuth = HALF + rotation;
    if (name.startsWith('painel')) azimuth = Number(name.at(-1)) * HALF + rotation;
    if (name === 'base') azimuth = Math.round((azimuth - rotation) / HALF) * HALF + rotation;
    f.ax = Math.cos(azimuth);
    f.az = -Math.sin(azimuth);
    if (!f.tilt || name.startsWith('roda') || f.size.lengthSq() < .14) return;
    let lowest = Infinity, target = f.tilt;
    for (let j = -8; j <= 8; j++) {
        const angle = f.tilt + j * Math.PI / 30;
        const sn = Math.sin(angle), cs = Math.cos(angle);
        let height = -Infinity;
        for (const [lo, hi] of spans) {
            for (let i = lo * 3; i < hi * 3; i += 3) {
                const floor = sn * (f.az * src[i] - f.ax * src[i + 2]) + cs * src[i + 1];
                height = Math.max(height, -floor);
            }
        }
        if (height < lowest) { lowest = height; target = angle; }
    }
    f.tilt = target;
}

export function damageMesh(type, at, range, indices, material, impact, blocked, vehicle) {
    const { speed, dx, dz, cx, cz } = impact;
    const g = cut(range, indices, at);
    const mesh = new THREE.Mesh(g, material);
    mesh.name = type + ' · avaria';
    mesh.position.copy(at);
    mesh.castShadow = mesh.receiveShadow = true;
    const side = Math.sign(cz || -dz || dx) || 1;
    const face = (Math.round(Math.atan2(cx, cz) / HALF) + 4) % 4;
    const leverage = clamp((cz * dx - cx * dz) / .65, -1, 1);
    const rnd = seeded(Math.round(at.x * 79 + at.z * 23));
    const dent = (type === 'carrinho' || type === 'reboque') && speed > 6;
    const before = dent && g.attributes.position.array.slice();
    if (dent) crush(g, type, speed, dx, dz, cx, cz);
    const parts = new Map(), p = g.attributes.position, normal = g.attributes.normal;
    function include(key, lo, hi) {
        if (lo === hi) return;
        const name = seam(key, type, speed, side, face, cx, cz);
        if (!parts.has(name)) parts.set(name, { name, spans: [], box: new THREE.Box3() });
        const b = parts.get(name);
        b.spans.push([lo, hi]);
        for (let i = lo; i < hi; i++) b.box.expandByPoint(vec.fromBufferAttribute(p, i));
    }
    let start = 0;
    for (const tag of range.joints ?? []) {
        include(null, start, tag.start);
        include(tag.part, tag.start, tag.end);
        start = tag.end;
    }
    include(null, start, p.count);
    const src = p.array.slice(), norm = normal.array.slice();
    if (before) for (let i = 0; i < src.length; i++) before[i] -= src[i];
    for (const body of parts.values()) {
        const { name, box, spans } = body;
        const center = body.center = box.getCenter(new THREE.Vector3());
        const f = body.flight = flight(name, type, box.getSize(new THREE.Vector3()), speed, rnd, side, leverage);
        for (const [lo, hi] of spans) for (let i = lo * 3; i < hi * 3; i += 3) {
            src[i] -= center.x;
            src[i + 1] -= center.y;
            src[i + 2] -= center.z;
        }
        const slope = 1 / Math.sqrt(1 + f.drift ** 2);
        f.dx = (dx - dz * f.drift) * slope;
        f.dz = (dz + dx * f.drift) * slope;
        if (name === 'toldo' && vehicle) {
            // Solto da caixa, o vento relativo desvia o pano para o lado.
            // Guarde o lado e o percurso para reconstituir a mesma queda.
            (impact.stops ??= {}).lona = Math.min(speed * .23, 2.8);
        }
        if (name === 'toldo' && impact.stops?.lona) {
            f.u = Math.sqrt(2 * f.brake * impact.stops.lona);
            f.dx = .28 * dx + .96 * dz * side;
            f.dz = .28 * dz - .96 * dx * side;
        }
        // O aro alcança a beirada à frente da caixa. A chapa de trás
        // se solta no sentido oposto e não atravessa o concreto.
        if (name.startsWith('painel')) { f.dx *= -1; f.dz *= -1; }
        if (name === 'toldo' && type === 'reboque') {
            // O toldo é segurado por tubos finos. Na queda dobram para o
            // lado do choque, a cobertura afunda e fica apoiada no chão.
            for (const [lo, hi] of spans) for (let i = lo * 3; i < hi * 3; i += 3) {
                const dy = (src[i + 1] + f.size.y / 2) * .8;
                src[i] -= dx * dy * .74;
                src[i + 1] -= dy;
                src[i + 2] -= dz * dy * .74;
                before[i] += dx * dy * .74;
                before[i + 1] += dy;
                before[i + 2] += dz * dy * .74;
            }
        }
        settle(body, src, at.ry || 0);
        f.stop = impact.stops?.[name] ?? f.u * f.u / (2 * f.brake);
        // Varra a largura da peça inclusive no fim do percurso. Para uma
        // caixa que tomba, inclua também a projeção do topo no chão.
        f.reach = Math.hypot(f.size.x, f.size.z, f.tilt ? f.size.y * Math.sin(f.tilt) : 0) / 2;
        if (blocked && f.size.lengthSq() > .12) {
            const steps = Math.ceil(f.stop / .15);
            for (let i = 1; i <= steps; i++) {
                const s = f.stop * i / steps;
                if (!blocked(at.x + center.x + f.dx * s, at.z + center.z + f.dz * s, f.reach)) continue;
                f.stop *= (i - 1) / steps;
                (impact.stops ??= {})[name] = f.stop;
                break;
            }
        }
    }

    // O contato com o veículo usa um relógio fixo de 120 Hz. Interpolar
    // só a planta do carro evita recalcular todos os vértices a cada passo.
    const car = vehicle && { len: vehicle.len, wid: vehicle.wid };
    const previous = vehicle && { x: vehicle.x, z: vehicle.z, yaw: vehicle.yaw };
    let tick = 0;
    function followCar(body, start, end) {
        const { center, flight: f } = body;
        const turn = vehicle.yaw - previous.yaw;
        const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
        while (tick < Math.floor(end * 120 + 1e-7)) {
            const t = ++tick / 120;
            const fraction = clamp((t - start) / (end - start));
            car.x = previous.x + fraction * (vehicle.x - previous.x);
            car.z = previous.z + fraction * (vehicle.z - previous.z);
            car.yaw = previous.yaw + fraction * angle;
            const slide = Math.min(t, f.u / f.brake);
            const d = Math.min(f.stop, slide * (f.u - .5 * f.brake * slide));
            const x = at.x + center.x + f.dx * d, z = at.z + center.z + f.dz * d;
            // A soma do empurrão anterior e do próximo passo também pode
            // alcançar um poste. Preserve o último apoio livre antes de desviar.
            if ((impact.sx || impact.sz) && blocked(x + impact.sx, z + impact.sz, f.reach)) {
                const extra = d - (f.previous ?? 0);
                impact.sx -= extra * f.dx;
                impact.sz -= extra * f.dz;
            }
            f.previous = d;
            displace(impact, car, x, z, type, f.reach, blocked);
        }
        previous.x = vehicle.x;
        previous.z = vehicle.z;
        previous.yaw = vehicle.yaw;
    }

    function pose(body, t) {
        const { center, flight: f, name, spans } = body;
        const active = Math.max(0, t - f.delay);
        const slide = Math.min(active, f.u / f.brake);
        const distance = Math.min(f.stop, slide * (f.u - .5 * f.brake * slide));
        let x = center.x + distance * f.dx, z = center.z + distance * f.dz;
        if (name === 'base' && type !== 'banco') {
            x += impact.sx || 0;
            z += impact.sz || 0;
        }
        const progress = clamp(active / f.duration);
        const after = Math.max(0, active - f.duration);
        const rocking = f.tilt ? -.105 * Math.sin(after * 19) * Math.exp(-after * 7)
            : .17 * Math.sin(active * 12) * Math.exp(-active * 4);
        const angle = f.tilt * smooth(progress) + rocking;
        axis.set(f.ax, 0, f.az);
        if (name.startsWith('roda')) {
            // O pneu rola s/r radianos, perde o embalo e deita sobre o cubo.
            const spin = distance / Math.max(.12, .5 * f.size.y);
            q.setFromAxisAngle(axis.set(0, 0, 1), -spin);
            q.premultiply(yaw.setFromAxisAngle(axis.set(1, 0, 0), side * angle));
        } else q.setFromAxisAngle(axis, angle);
        q.premultiply(yaw.setFromAxisAngle(up, f.twist * smooth(clamp(active / .85))));
        const e = m.makeRotationFromQuaternion(q).elements;
        // Plano de apoio obtido dos próprios vértices. Aro, pneu, toldo e
        // encosto não compartilham um raio fictício nem afundam ao tombar.
        const bend = before ? 1 - smooth(clamp(t / (name === 'toldo' ? .58 : .14))) : 0;
        let low = Infinity;
        for (const [lo, hi] of spans) for (let i = lo * 3; i < hi * 3; i += 3) {
            const offset = bend ? bend * (e[1] * before[i] + e[5] * before[i + 1] + e[9] * before[i + 2]) : 0;
            low = Math.min(low, e[1] * src[i] + e[5] * src[i + 1] + e[9] * src[i + 2] + offset);
        }
        const base = worldGroundY(at.x + x, at.z + z) - at.y;
        const h = Math.max(0, body.box.min.y);
        const jump = bounce(h, f.lift, active, f.rebound);
        const falling = active < (f.lift + Math.sqrt(f.lift ** 2 + 2 * G * h)) / G;
        const y = base + .003 + (falling ? Math.max(-low, f.size.y / 2 + jump) : jump - low);
        for (const [lo, hi] of spans) {
            for (let i = lo; i < hi; i++) {
                const j = i * 3;
                vec.fromArray(src, j);
                if (bend) vec.set(vec.x + before[j] * bend, vec.y + before[j + 1] * bend, vec.z + before[j + 2] * bend);
                vec.applyQuaternion(q);
                p.setXYZ(i, x + vec.x, y + vec.y, z + vec.z);
                vec.fromArray(norm, i * 3).applyQuaternion(q);
                normal.setXYZ(i, vec.x, vec.y, vec.z);
            }
        }
    }
    let elapsed = 0;
    const advance = dt => {
        if (!(dt > 0) || elapsed >= END) return;
        const next = Math.min(END, elapsed + dt);
        if (vehicle && type !== 'banco' && parts.has('base')) followCar(parts.get('base'), elapsed, next);
        elapsed = next;
        for (const b of parts.values()) pose(b, elapsed);
        p.needsUpdate = normal.needsUpdate = true;
        g.boundingSphere = null;
        // Ao parar, libere as cópias e não envie mais buffers à GPU.
        return elapsed >= END;
    };
    return { mesh, advance, shell: parts.get('base')?.spans };
}
