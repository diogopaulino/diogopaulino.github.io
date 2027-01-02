/**
 * Barracas da areia. Cada pé e cada painel têm a própria chave de avaria.
 * O salão continua aberto para pedestres e para a carroceria. O índice do
 * lote só é alterado quando algo de fato cede, sem reconstruir o setor.
 */
import * as THREE from 'three';
import { warpZ, worldGroundY } from './config.js';
import { carTop } from './cars.js';
import { twoWheels } from './frota.js';

const clamp = x => Math.max(0, Math.min(1, x));

// Copia apenas a peça afetada. Lona, faixa e perfis continuam com as
// mesmas cores, UVs do atlas e material do lote, inclusive depois de cair.
function detach(group, range, site, z) {
    const { geometry: src, vertex, count, index, start, end } = range;
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(src.attributes)) {
        const data = a.array.slice(vertex * a.itemSize, (vertex + count) * a.itemSize);
        g.setAttribute(name, new THREE.BufferAttribute(data, a.itemSize, a.normalized));
    }
    const indices = index.array.slice(start, end);
    for (let i = 0; i < indices.length; i++) indices[i] -= vertex;
    g.setIndex(new THREE.BufferAttribute(indices, 1));
    g.translate(-site.x, -site.y, -z).rotateY(-site.ry);
    let material;
    group.traverse(o => { if (o.geometry === src) material = o.material; });
    const mesh = new THREE.Mesh(g, material);
    mesh.position.set(site.x, site.y, z);
    mesh.rotation.y = site.ry;
    mesh.receiveShadow = true;
    mesh.castShadow = range === site.range;
    mesh.userData.fallen = true;
    mesh.name = 'armação cedendo';
    group.add(mesh);
    const dirty = () => {
        index.addUpdateRange(start, end - start);
        index.needsUpdate = true;
    };
    index.array.fill(0, start, end);
    dirty();
    return {
        mesh, joints: range.joints,
        reset() {
            for (let i = 0; i < indices.length; i++) index.array[start + i] = indices[i] + vertex;
            dirty();
            mesh.removeFromParent();
            g.dispose();
        }
    };
}

export function tentFrame({ group, space, broken, damage, onHit }, site) {
    const mission = !!site.mesh, club = !!site.len;
    const day = !!site.day;
    const z = warpZ(site.x, site.z);
    const c = Math.cos(site.ry), s = Math.sin(site.ry);
    const w = club ? 2.8 * .985 : mission ? 1.82 : 1.45;
    const h = club ? 2.15 : mission ? 2.24 : 2.25;
    const d = club ? site.len / 2 : mission ? 1.34 : 1.45;
    const bays = club ? Math.max(2, Math.round(site.len / 3.2)) : 1;
    const id = (mission ? 'maré' : club ? 'clube' : 'tenda') + ':' + site.x + ',' + site.z + '/';
    const joints = new Map(), feet = [];
    let parts = null, moving = false;
    let under = null, oldX, oldZ, oldYaw, escape = 0;
    const heads = [];

    function add(name, x, y, rx, rz, resistance) {
        const px = site.x + x * c + y * s, pz = z + y * c - x * s;
        const link = { name, key: id + name, x, z: y, px, pz, drop: 0, slide: 0 };
        link.cell = space.movable(px, pz, rx, rz, resistance, (speed, dx, dz, tx, tz, vehicle) => {
            // O disco de contato já descontou o componente tangente. O
            // conjunto leve da moto transmite menos impulso à barra vizinha.
            const v = speed * (twoWheels(vehicle) ? .56 : 1);
            const hit = { speed: Math.min(199, v), dx, dz, cx: 0, cz: 0 };
            if (Number.isFinite(vehicle?.yaw + vehicle?.y) && vehicle.len && vehicle.wid) under = vehicle;
            if (club) escape = 2.2;
            snap(link, hit);
            if (feet.includes(link)) {
                // Primeiro o apoio atingido. Se o tirante arrancar o pé na
                // mesma direção, ele cede depois, não no mesmo instante.
                const i = feet.indexOf(link), row = Math.floor(i / 2);
                const across = feet[i ^ 1], along = feet[i + (dz * c + dx * s > 0 ? 2 : -2)];
                const next = !along || Math.abs(dx * c - dz * s) > .7 ? across : along;
                if (v > (club ? 17 : 10)) snap(next, hit, .12);
                if (!club && (v > 18 || feet.filter(f => f.hit).length >= 3)) {
                    for (const f of feet) snap(f, hit, .18 + .04 * Math.hypot(f.x - x, f.z - y));
                }
                if (club && !row) snap(joints.get('fundo'), hit, .09);
                if (club && row <= bays * .32) snap(joints.get(x < 0 ? 'esquerda' : 'direita'), hit, .1);
            }
            onHit?.('tenda', px, pz, speed);
        }, day);
        joints.set(name, link);
        return link;
    }
    for (let i = 0; i <= bays; i++) for (const side of [-1, 1]) {
        feet.push(add('pé' + feet.length, side * w, -d + 2 * d * i / bays, .072, .072, club ? 4.2 : 2.4));
    }
    if (club) {
        add('fundo', 0, -d, w, .035, 1.6);
        add('direita', 2.8, -.68 * d, .04, .32 * d, 1.6);
        add('esquerda', -2.8, -.68 * d, .04, .32 * d, 1.6);
        add('balcão', -1.2, .75 - d, 1.15, .35, 5.4);
        add('freezer', 1.35, .7 - d, .57, .33, 6.6);
    } else if (mission) add('balcão', 0, .525, 1.42, .425, 3.7);

    function snap(link, hit, delay = 0) {
        if (link.hit) return;
        space.setBroken(link.cell, true);
        broken.add(link.key);
        damage.set(link.key, hit);
        if (damage.size > 48) damage.delete(damage.keys().next().value);
        start(link, hit, -delay);
        moving = true;
    }
    function start(link, hit, age) {
        if (!parts) {
            parts = mission ? [{ mesh: site.mesh, joints: site.joints }] :
                [site.range, site.banner].filter(Boolean).map(r => detach(group, r, site, z));
            for (const p of parts) {
                const g = p.mesh.geometry;
                p.mesh.visible = !day || !space.dark;
                p.base = g.attributes.position.array.slice();
                p.links = new Array(g.attributes.position.count);
                for (const { part, start, end } of p.joints || []) {
                    const panel = part.startsWith('painel') ? Number(part.at(-1)) : 0;
                    const link = panel ? { panel, hinge: joints.get('freezer') } : joints.get(part);
                    p.links.fill(part === 'carga' ? part : link, start, end);
                }
            }
        }
        link.hit = hit;
        link.age = age;
        link.dx = hit.dx * c - hit.dz * s;
        link.dz = hit.dx * s + hit.dz * c;
        if (link.name === 'balcão') site.counterDown = true;
        else if (link.name === 'freezer') site.freezerDown = true;
        else site.roofDown = true;
    }

    // Lona presa aos quatro cantos de cada vão. Interpolação bilinear das
    // alturas dos apoios preserva as costuras até nos vãos que continuam de pé.
    function pose(p) {
        const g = p.mesh.geometry, pos = g.attributes.position, v = p.base;
        const sn = under ? Math.sin(under.yaw) : 0, cs = under ? Math.cos(under.yaw) : 0;
        for (let i = 0; i < pos.count; i++) {
            const x = v[3*i], y = v[3*i + 1], t = v[3*i + 2];
            let px = x, py = y, pz = t;
            const a = p.links[i], bar = a === 'carga' ? joints.get('balcão') : a?.hinge ?? a;
            if (bar) {
                if (!bar.hit) continue;
                if (bar.name.startsWith('pé')) {
                    // Pé lançado para a frente, topo ainda preso ao tecido.
                    // Projeção no plano da pancada, sem esticar o tubo.
                    const q = (x - bar.x) * bar.dx + (t - bar.z) * bar.dz;
                    const shift = (h + .16 - y) * bar.slide - q * bar.drop;
                    px += shift * bar.dx;
                    pz += shift * bar.dz;
                    py += q * bar.slide - y * bar.drop;
                } else if (a.panel) {
                    // Chapas rebatidas para dentro em torno da borda de baixo.
                    const side = a.panel % 2 ? 1 : -1;
                    const across = a.panel < 3;
                    const edge = (across ? x - bar.x : t - bar.z) - side * (across ? .53 : .29);
                    const offset = -side * bar.slide * y - edge * bar.drop;
                    if (across) px += offset;
                    else pz += offset;
                    py += side * bar.slide * edge - (y - a.panel * .025) * bar.drop;
                } else if (bar.name === 'balcão' || bar.name === 'freezer') {
                    const k = bar.drop;
                    const slip = k * Math.min(.78, bar.hit.speed * .055);
                    px += bar.dx * slip;
                    pz += bar.dz * slip;
                    py -= k * (bar.name === 'freezer' ? .715 : Math.min(y * .9, .82));
                    if (a === 'carga') {
                        px += bar.dx * k * .24;
                        pz += bar.dz * k * .24;
                        py += Math.sin(Math.PI * k) * .19;
                    }
                } else {
                    px += y * bar.slide * .34 * bar.dx;
                    pz += y * bar.slide * .34 * bar.dz;
                    py *= 1 - bar.drop;
                }
            } else {
                const u = clamp((x + w) / (2 * w));
                const row = bays * clamp((t + d) / (2 * d));
                const j = Math.min(bays - 1, Math.floor(row)), f = row - j;
                let down = 0;
                for (let k = 0; k < 4; k++) {
                    const b = feet[j * 2 + k];
                    if (!b.hit) continue;
                    const weight = (k % 2 ? u : 1 - u) * (k < 2 ? 1 - f : f);
                    down += b.drop * weight;
                    px += b.slide * weight * b.dx * .16;
                    pz += b.slide * weight * b.dz * .16;
                }
                if (!down) continue;
                py -= (y - .045) * down + Math.sin(6.8 * x + 5.2 * t) * .055 * down;
            }
            const wx = site.x + px * c + pz * s, wz = z + pz * c - px * s;
            let floor = worldGroundY(wx, wz);
            // A lona repousa no capô ou no teto enquanto o veículo passa.
            // A coluna do piloto fica entre o banco e o capacete na moto.
            if (under && !bar) {
                const u = (wx - under.x) * sn + (wz - under.z) * cs;
                const across = (wx - under.x) * cs - (wz - under.z) * sn;
                const edge = Math.max(0, Math.abs(u) - under.len / 2, Math.abs(across) - under.wid / 2);
                if (edge < .85) {
                    const top = twoWheels(under) ? (Math.abs(u) < .48 ? 1.78 : 1) : carTop(under.kind ?? 1, u);
                    floor = Math.max(floor, under.y + top + .05 - edge * 1.6);
                }
            }
            // O tecido ainda tensionado acompanha os ombros durante a
            // saída. Uma margem de meio vão acomoda a malha espaçada.
            if (!bar && heads.length) for (const p of heads) {
                const at = p.h.object.position;
                const r2 = (wx - at.x) ** 2 + (wz - at.z) ** 2;
                if (r2 < 4) floor = Math.max(floor, at.y + 1.9 * p.scale - .62 * Math.max(0, r2 - .55));
            }
            // Na Maré a lona pode ficar presa no balcão ou na borda da
            // caixa térmica. Ao perder esse apoio, desce junto com eles.
            if (mission && !bar) {
                const k = joints.get('balcão').drop;
                const edge = Math.max(0, Math.abs(px) - 1.42, Math.abs(pz - .52) - .42);
                const box = Math.max(0, Math.abs(px + .77) - .42, Math.abs(pz - .46) - .29);
                py = Math.max(py, (1 - k) * Math.max(1.29 - edge, 1.52 - box));
            }
            pos.setXYZ(i, px, Math.max(py, floor - site.y + .012), pz);
        }
        pos.needsUpdate = true;
        g.computeVertexNormals();
        g.computeBoundingSphere();
        g.computeBoundingBox();
    }
    function update(dt, ctx) {
        if (escape > 0) {
            escape = Math.max(0, escape - dt);
            heads.length = 0;
            if (escape) ctx?.world?.parts?.life?.forEachTarget(p => {
                if (p.flee && !p.fall && p.bench?.shelter === site) heads.push(p);
            });
            moving = true;
        }
        if (under) {
            const { x, z: vz, yaw, len } = under;
            if (x !== oldX || vz !== oldZ || yaw !== oldYaw) moving = true;
            oldX = x; oldZ = vz; oldYaw = yaw;
            if (Math.hypot(x - site.x, vz - z) > w + d + len) under = null;
        }
        if (!moving) return;
        moving = false;
        for (const a of joints.values()) {
            if (!a.hit) continue;
            // Queda livre de uma barra de 2,2 m encolhida pelo impulso,
            // com pequeno retorno no primeiro contato. Tempo absoluto em s.
            a.age = Math.min(1, a.age + dt);
            const duration = .74 - .19 * clamp(a.hit.speed / 18);
            const k = clamp(a.age / duration);
            const bounce = Math.sin(Math.PI * clamp((a.age - duration) / .15));
            const angle = Math.PI * .5 * k * k - .09 * bounce;
            a.drop = 1 - Math.cos(angle);
            a.slide = Math.sin(angle);
            if (a.age < duration + .15) moving = true;
        }
        for (const p of parts) pose(p);
    }
    function reset() {
        if (parts) for (const p of parts) {
            if (p.reset) p.reset();
            else {
                const g = p.mesh.geometry;
                g.attributes.position.array.set(p.base);
                g.attributes.position.needsUpdate = true;
                g.computeVertexNormals();
                g.computeBoundingSphere();
                g.computeBoundingBox();
            }
        }
        parts = under = null;
        escape = heads.length = 0;
        moving = site.counterDown = site.roofDown = site.freezerDown = false;
    }
    function restore() {
        reset();
        for (const a of joints.values()) {
            const out = broken.has(a.key);
            space.setBroken(a.cell, out);
            a.hit = null;
            a.drop = a.slide = 0;
            if (out) start(a, damage.get(a.key) || { speed: 0, dx: 0, dz: 1 }, 1);
        }
        if (parts) { moving = true; update(0); }
    }
    if (mission && broken.size) restore();
    return {
        update, restore,
        night(dark) { if (parts && day) for (const p of parts) p.mesh.visible = !dark; },
        remove() {
            reset();
            for (const a of joints.values()) {
                space.setBroken(a.cell, true);
                const i = space.furniture.indexOf(a.cell);
                if (i >= 0) space.furniture.splice(i, 1);
            }
        }
    };
}
