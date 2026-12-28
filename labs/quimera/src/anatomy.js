/**
 * Quimera — medidas do corpo gerado pelo hero.js.
 *
 * As peças do eixo CORPO (gola, lenço, placa do peito, coldre…) precisam assentar na superfície
 * de um corpo cujas proporções mudam a cada kit. Em vez de números mágicos por corpo, lançamos
 * raios contra os triângulos reais da malha em repouso (roupa e armadura inclusas):
 *
 *   J[osso]            posição de repouso de cada osso (inversa da matriz de bind)
 *   frontZ(x, y)       z da frente do tronco naquele ponto (raio paralelo a Z)
 *   chest · hips       cascas esféricas do tórax e da bacia: raio até a face mais externa em cada
 *                      direção (azimute, polar), vista de um centro dentro do corpo
 *   cape               igual ao tórax, mas contando os braços (capeletes e golas de pele)
 *   girdle(az, y)      raio horizontal da cintura às coxas (aventais e saias)
 *   limb(osso, t)      centro e raio de um membro a uma fração t do osso até o filho
 *
 * Os triângulos são distribuídos numa grade da própria projeção; cada raio só testa a sua célula
 * (≈ 10 candidatos em vez de 9 mil). Tudo é medido uma vez por geometria e fica em cache.
 *
 * Tudo em metros do referencial construído (o mesmo dos ossos); `mount` converte uma posição
 * de repouso para o espaço local do osso e prende o objeto nele.
 */
import * as THREE from 'three';

const cache = new WeakMap();
const TORSO = ['hips', 'spine', 'chest', 'clavL', 'clavR'];
const ARMS = ['armL', 'armR'];
const LEGS = ['hips', 'spine', 'thighL', 'thighR'];
const TAU = Math.PI * 2;
const CHILD = { armL: 'foreL', armR: 'foreR', foreL: 'handL', foreR: 'handR', thighL: 'shinL', thighR: 'shinR', shinL: 'footL', shinR: 'footR' };

export function measure(hero) {
    const geo = hero.mesh.geometry;
    let A = cache.get(geo);
    if (A) return A;
    const bones = hero.mesh.skeleton.bones;
    const inv = hero.mesh.skeleton.boneInverses;
    const J = {};
    const index = {};
    const m = new THREE.Matrix4();
    bones.forEach((b, i) => {
        J[b.name] = new THREE.Vector3().setFromMatrixPosition(m.copy(inv[i]).invert());
        index[b.name] = i;
    });
    const pos = geo.attributes.position;
    const si = geo.attributes.skinIndex;
    const sw = geo.attributes.skinWeight;
    const n = pos.count;
    // osso dominante por vértice
    const dom = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
        let best = 0;
        let bw = -1;
        for (let k = 0; k < 4; k++) {
            const w = sw.getComponent(i, k);
            if (w > bw) {
                bw = w;
                best = si.getComponent(i, k);
            }
        }
        dom[i] = best;
    }
    const tris = geo.index ? geo.index.array : Array.from({ length: n }, (_, i) => i);
    const uv = [0, 0];

    /**
     * Grade nu × nv de triângulos dos ossos `names`. `project(x, y, z)` escreve em `uv` a célula
     * (0..1) de um ponto; `wrap` fecha o eixo u (azimute). Devolve cast(u, v, origem, direção):
     * distância da face mais distante atingida, ou −1.
     */
    function grid(names, nu, nv, wrap, project) {
        const own = new Set(names.map((name) => index[name]));
        const cells = Array.from({ length: nu * nv }, () => []);
        const U = [0, 0, 0];
        const V = [0, 0, 0];
        for (let t = 0; t < tris.length; t += 3) {
            if (!own.has(dom[tris[t]]) && !own.has(dom[tris[t + 1]]) && !own.has(dom[tris[t + 2]])) continue;
            for (let k = 0; k < 3; k++) {
                const i = tris[t + k];
                project(pos.getX(i), pos.getY(i), pos.getZ(i));
                U[k] = uv[0];
                V[k] = uv[1];
            }
            if (wrap && Math.max(...U) - Math.min(...U) > 0.5) for (let k = 0; k < 3; k++) if (U[k] < 0.5) U[k] += 1;
            const u1 = Math.floor(Math.max(...U) * nu + 0.2);
            const v0 = Math.max(0, Math.floor(Math.min(...V) * nv - 0.2));
            const v1 = Math.min(nv - 1, Math.floor(Math.max(...V) * nv + 0.2));
            for (let u = Math.floor(Math.min(...U) * nu - 0.2); u <= u1; u++) {
                if (!wrap && (u < 0 || u >= nu)) continue;
                for (let v = v0; v <= v1; v++) cells[v * nu + ((u % nu) + nu) % nu].push(t);
            }
        }
        // Möller–Trumbore, dos dois lados da face
        return (u, v, ox, oy, oz, dx, dy, dz) => {
            if (v < 0 || v >= 1) return -1;
            const cell = cells[Math.floor(v * nv) * nu + Math.min(nu - 1, Math.max(0, Math.floor(u * nu)))];
            let far = -1;
            for (const t of cell) {
                const a = tris[t];
                const b = tris[t + 1];
                const c = tris[t + 2];
                const ax = pos.getX(a), ay = pos.getY(a), az = pos.getZ(a);
                const e1x = pos.getX(b) - ax, e1y = pos.getY(b) - ay, e1z = pos.getZ(b) - az;
                const e2x = pos.getX(c) - ax, e2y = pos.getY(c) - ay, e2z = pos.getZ(c) - az;
                const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
                const det = e1x * px + e1y * py + e1z * pz;
                if (Math.abs(det) < 1e-12) continue;
                const sx = ox - ax, sy = oy - ay, sz = oz - az;
                const s = (sx * px + sy * py + sz * pz) / det;
                if (s < -1e-4 || s > 1.0001) continue;
                const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
                const r = (dx * qx + dy * qy + dz * qz) / det;
                if (r < -1e-4 || s + r > 1.0001) continue;
                const d = (e2x * qx + e2y * qy + e2z * qz) / det;
                if (d > far) far = d;
            }
            return far;
        };
    }

    const Y0 = J.shinL.y;
    const YH = J.neck.y + 0.12 - Y0;
    const plane = grid(TORSO, 40, 60, false, (x, y) => {
        uv[0] = (x + 0.4) / 0.8;
        uv[1] = (y - Y0) / YH;
    });
    const frontZ = (x, y) => {
        const d = plane((x + 0.4) / 0.8, (y - Y0) / YH, x, y, -1, 0, 0, 1);
        return d < 0 ? 0.1 : d - 1;
    };

    function shell(C, names) {
        const cast = grid(names, 48, 28, true, (x, y, z) => {
            const dx = x - C[0], dy = y - C[1], dz = z - C[2];
            uv[0] = (Math.atan2(dx, dz) + Math.PI) / TAU;
            uv[1] = Math.acos(dy / (Math.hypot(dx, dy, dz) || 1)) / Math.PI;
        });
        /** raio na direção (azimute az: 0 = frente, +π/2 = +X; polar: 0 = para cima). */
        const radius = (az, polar) => {
            const u = ((((az + Math.PI) / TAU) % 1) + 1) % 1;
            // na boca do pescoço não há tronco: desce até a primeira direção que encontra roupa
            for (let k = 0; k < 12; k++) {
                const p = polar + k * 0.05;
                const s = Math.sin(p);
                const d = cast(u, p / Math.PI, C[0], C[1], C[2], Math.sin(az) * s, Math.cos(p), Math.cos(az) * s);
                if (d > 0) return d;
            }
            return 0.12;
        };
        /** ponto na casca (com folga) escrito em `out`. */
        const point = (out, az, polar, off = 0) => {
            const r = radius(az, polar) + off;
            const s = Math.sin(polar);
            return out.set(C[0] + Math.sin(az) * s * r, C[1] + Math.cos(polar) * r, C[2] + Math.cos(az) * s * r);
        };
        return { radius, point, center: C };
    }

    const waist = grid(LEGS, 48, 40, true, (x, y, z) => {
        uv[0] = (Math.atan2(x, z) + Math.PI) / TAU;
        uv[1] = (y - Y0) / YH;
    });
    const girdle = (az, y) => Math.max(0, waist((((az + Math.PI) / TAU) % 1 + 1) % 1, (y - Y0) / YH, 0, y, 0, Math.sin(az), 0, Math.cos(az)));

    /** Centro e raio do membro a uma fração t entre o osso e o filho. */
    function limb(name, t = 0.5) {
        const a = J[name];
        const b = J[CHILD[name]];
        const c = new THREE.Vector3().lerpVectors(a, b, t);
        const axis = new THREE.Vector3().subVectors(b, a).normalize();
        const bi = index[name];
        const half = 0.012;
        let acc = 0;
        let cnt = 0;
        let max = 0;
        const v = new THREE.Vector3();
        for (let i = 0; i < n; i++) {
            if (dom[i] !== bi) continue;
            v.fromBufferAttribute(pos, i).sub(c);
            const along = v.dot(axis);
            if (Math.abs(along) > half) continue;
            const r = v.addScaledVector(axis, -along).length();
            acc += r;
            cnt++;
            if (r > max) max = r;
        }
        return { center: c, axis, radius: cnt ? (acc / cnt) * 0.5 + max * 0.5 : 0.045 };
    }

    const chestC = [0, J.neck.y - 0.09, -0.005];
    let cape = null;
    A = {
        J,
        frontZ,
        girdle,
        limb,
        chest: shell(chestC, TORSO),
        hips: shell([0, J.hips.y + 0.02, 0], TORSO),
        get cape() {
            return (cape ??= shell(chestC, [...TORSO, ...ARMS]));
        }
    };
    cache.set(geo, A);
    return A;
}

/** Prende `obj` ao osso, na posição de repouso `at` (Vector3 ou [x, y, z]) do referencial construído. */
export function mount(hero, A, bone, obj, at = null) {
    const j = A.J[bone];
    if (at) {
        if (Array.isArray(at)) obj.position.set(at[0] - j.x, at[1] - j.y, at[2] - j.z);
        else obj.position.copy(at).sub(j);
    } else obj.position.set(-j.x, -j.y, -j.z);
    hero.bones[bone].add(obj);
    return obj;
}
