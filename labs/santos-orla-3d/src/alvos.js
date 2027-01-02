/**
 * Interseção da mira com pedestres e ciclistas.
 *
 * A multidão compartilha um esqueleto, que já aponta para a próxima pessoa no
 * instante do disparo. Leia a linha de matrizes que o shader realmente recebeu.
 * O teste barato descarta quem está fora do raio antes de deformar a malha.
 */
import * as THREE from 'three';
import { smoothstep } from '../../shared/gfx/core.js';
import { BODY_TEXEL, coveredByCloth } from './corpo.js';

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), point = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0), local = new THREE.Ray();
const box = new THREE.Box3(), cache = new WeakMap();
const body = 4 * BODY_TEXEL;
const bary = new THREE.Vector3(), rest = new THREE.Vector3();

function transformed(p, i, x, y, z) {
    return p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3];
}

/** O auxílio de mira acompanha o peito inclusive quando encolhido ou sobre o guidão. */
export function aimCenter(o, target) {
    const { palette: p, shape, object } = o.h;
    if (object.isSkinnedMesh && o.h.bones?.chest) return o.h.bones.chest.getWorldPosition(target);
    if (!shape || !p) return target.copy(object.position).setY(object.position.y + (o.seated ? .84 : 1.2));
    const chest = 2 * 12;
    return target.set(p[chest + 1] * 1.29 + p[chest + 3],
        p[chest + 5] * 1.29 + p[chest + 7], p[chest + 9] * 1.29 + p[chest + 11]);
}

// Deformação antes dos ossos. Reproduz as parcelas principais de crowdBody
// (corpo.js). Cabelo transparente, acessórios e a folga do pano são aproximados.
function skin(h) {
    const { palette: p, shape: g } = h;
    const { position, normal, aBody, aMix, aBare, aShoe } = g.attributes;
    let work = cache.get(g);
    if (!work) {
        work = { xyz: new Float32Array(position.count * 3) };
        cache.set(g, work);
    }
    if (work.owner === h && work.version === h.poseVersion) return work.xyz;
    work.owner = h;
    work.version = h.poseVersion;
    const xyz = work.xyz, fat = h.look ? p[body] : 0, muscle = h.look ? p[body + 1] : 0;
    const code = p[body + 27] + .1, foot = Math.floor((code % 8) * .5);
    const hem = p[body + 15] > 3.5 ? .8 : p[body + 7];
    const shorts = code % 2 > .5 && hem > .02, bare = code >= 8;
    for (let i = 0; i < position.count; i++) {
        const j = i * 3, w = aMix.getX(i);
        const u = aBody.getY(i), v = aBody.getZ(i);
        const id = w > .5 ? u : v;
        const y0 = position.getY(i);
        let source = position;
        if (aBare && id > 10 && y0 < .115 && foot > 2) source = aShoe;
        else if (aBare && ((shorts && id > 10 && y0 < hem && (foot || y0 > .08)) ||
            (bare && id > 4 && id < 11 && y0 > .915 && y0 < 1.235))) source = aBare;
        let x = source.getX(i), y = source.getY(i), z = source.getZ(i);
        if (fat || muscle) {
            const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
            let d;
            if (id < 3) {
                const belly = Math.exp(-(((y - 1.08) / .15) ** 2));
                const bust = Math.exp(-(((y - 1.36) / .12) ** 2));
                d = fat * (.022 + .075 * belly * (.45 + .75 * Math.max(0, nz))) +
                    muscle * (.02 * bust * (.6 + .5 * Math.abs(nz)) - .008 * belly);
            } else if (id < 5) d = Math.max(0, fat) * .011 * (1 - smoothstep(1.56, 1.7, y));
            else if (id < 11) d = (fat * .016 + muscle * .014) * smoothstep(.92, 1.12, y);
            else d = (fat * .028 + muscle * .009) * smoothstep(.1, .8, y);
            x += d * nx;
            y += d * ny;
            z += d * nz;
            if (id < 3 || (id >= 5 && id < 11)) x += Math.sign(x) * smoothstep(.08, .19, Math.abs(x)) *
                (id < 3 ? smoothstep(.98, 1.12, y) : 1) * (Math.max(0, fat) * .04 + muscle * .016);
        }
        for (let r = 0; r < 3; r++) {
            const first = transformed(p, u * 12 + r * 4, x, y, z);
            xyz[j + r] = w === 1 ? first : w * first + (1 - w) * transformed(p, v * 12 + r * 4, x, y, z);
        }
    }
    return xyz;
}

/** Triângulo mais próximo em posições já deformadas ou congeladas na pose do piloto.
 * Com frame=true mede a peça da ciclovia, deixando passar o tiro pelos vãos.
 */
export function nearest(g, xyz, ray, limit, frame = false, person = null) {
    const idx = g.index?.array;
    const end = Math.min(idx?.length ?? xyz.length / 3, g.drawRange.start + g.drawRange.count);
    let result = null;
    for (let i = g.drawRange.start; i < end; i += 3) {
        const va = idx ? idx[i] : i, vb = idx ? idx[i + 1] : i + 1, vc = idx ? idx[i + 2] : i + 2;
        a.fromArray(xyz, va * 3);
        b.fromArray(xyz, vb * 3);
        c.fromArray(xyz, vc * 3);
        if (!ray.intersectTriangle(a, b, c, false, point)) continue;
        const distance = ray.origin.distanceTo(point);
        if (distance > limit) continue;
        limit = distance;
        if (frame) {
            result = { distance, part: 'frame' };
            continue;
        }
        // Na costura de duas partes do corpo prevalece o vértice mais perto
        // do impacto, não a ordem em que a malha foi triangulada.
        const da = point.distanceToSquared(a), db = point.distanceToSquared(b), dc = point.distanceToSquared(c);
        const j = da < db ? (da < dc ? va : vc) : (db < dc ? vb : vc);
        const { aBody, aMix, skinIndex } = g.attributes;
        const bone = aBody ? (aMix.getX(j) >= .5 ? aBody.getY(j) : aBody.getZ(j)) : skinIndex.getX(j);
        const part = bone < 3 ? 'body' : bone < 5 ? 'head' : bone < 11 ? 'arm' : 'leg';
        result = { distance, part };
        if (person && (part === 'body' || part === 'leg')) {
            // As coordenadas baricêntricas do contato levam de volta ao ponto
            // antes de aplicar os ossos. O shader usa o mesmo espaço em vRest.
            THREE.Triangle.getBarycoord(point, a, b, c, bary);
            const pos = g.attributes.position;
            rest.fromBufferAttribute(pos, va).multiplyScalar(bary.x)
                .addScaledVector(a.fromBufferAttribute(pos, vb), bary.y)
                .addScaledVector(b.fromBufferAttribute(pos, vc), bary.z);
            if (coveredByCloth(person.kind, person.h.look, part, rest)) {
                result.cloth = [rest.x, rest.y, rest.z, part === 'body' ? 1 : 2];
            }
        }
    }
    return result;
}

export function personSurface(o, type, ray, limit) {
    const h = o.h, p = h.object.position;
    if (ray.origin.distanceToSquared(p) > (limit + 3) ** 2) return null;
    const reach = type === 'bike' ? 1.14 : o.mode === 'lie' ? 2.1 : .95;
    box.min.set(p.x - reach, p.y - .28, p.z - reach);
    box.max.set(p.x + reach, p.y + 2.48, p.z + reach);
    if (!ray.intersectsBox(box)) return null;
    if (h.object.isSkinnedMesh) {
        // A patrulha tem esqueleto próprio, sem a textura da multidão.
        const mesh = h.object, g = mesh.geometry, n = g.attributes.position.count;
        let work = cache.get(g);
        if (!work) {
            work = { xyz: new Float32Array(n * 3) };
            cache.set(g, work);
        }
        mesh.updateMatrixWorld(true);
        for (let i = 0; i < n; i++) mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).toArray(work.xyz, 3 * i);
        return nearest(g, work.xyz, ray, limit, false);
    }
    if (!h.shape || !h.palette) return null;
    const person = nearest(h.shape, skin(h), ray, limit, false, o);
    if (type !== 'bike' || !o.cycle) return person;
    local.copy(ray);
    local.origin.sub(p).applyAxisAngle(up, -h.object.rotation.y);
    local.direction.applyAxisAngle(up, -h.object.rotation.y);
    return nearest(o.cycle, o.cycle.attributes.position.array, local, person?.distance ?? limit, true) ?? person;
}
