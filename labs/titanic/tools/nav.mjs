/**
 * nav — malha de caminhada dos conveses abertos, extraída da geometria de ship.glb.
 * Uso: node tools/nav.mjs <raiz http> <saida.bin> [imagem.json]   (precisa de Playwright e do site servido em HTTP)
 *
 * Células de 0,5 m: há piso (triângulo voltado para cima) e vão livre de 0,35 a 1,6 m acima dele.
 * Vizinhas se ligam quando o degrau é ≤ 0,55 m. Ficam só as áreas ligadas às sementes abaixo.
 * Formato: u32 tamanho do JSON, JSON { cell, x0, z0, n, links }, depois n × (u8 ix, u8 comp, u16 iz, i16 y em cm).
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [,, root, out, dump] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.route('**/__nav.html', (r) => r.fulfill({ contentType: 'text/html', body: `<script type="importmap">{"imports":{"three":"/labs/shared/vendor/three-0.185.1/build/three.module.min.js","three/addons/":"/labs/shared/vendor/three-0.185.1/examples/jsm/"}}</script>` }));
await p.goto(root + '/__nav.html');
const res = await p.evaluate(async () => {
    const THREE = await import('three');
    const { createShip, MID } = await import('/labs/titanic/src/ship.js?v=7');
    const ship = await createShip();
    const C = .5; const X0 = -15; const Z0 = -136; const NX = 60; const NZ = 544; const Y0 = 6; const DY = .25; const NY = 76;
    const occ = new Uint8Array(NX * NZ * NY);
    const floors = Array.from({ length: NX * NZ }, () => []);
    const FLOOR = /^(deck|teak|tarp|white|white_s|iron|steel|roof)$/;
    const SKIP = /^(wire|rope|void|halo)$/;
    const v = [0, 1, 2].map(() => new THREE.Vector3());
    const e1 = new THREE.Vector3(); const e2 = new THREE.Vector3(); const n = new THREE.Vector3();
    const mark = (x, y, z) => { const i = Math.floor((x - X0) / C); const k = Math.floor((z - Z0) / C); const j = Math.floor((y - Y0) / DY); if (i >= 0 && i < NX && k >= 0 && k < NZ && j >= 0 && j < NY) occ[(k * NX + i) * NY + j] = 1; };
    for (const part of ship.parts) {
        const base = part.name.split('__')[0];
        if (SKIP.test(base)) continue;
        const pos = part.geometry.attributes.position; const idx = part.geometry.index; const fl = FLOOR.test(base);
        for (let t = 0; t < idx.count; t += 3) {
            for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx.getX(t + k)).applyMatrix4(part.matrix);
            const lo = Math.min(v[0].y, v[1].y, v[2].y); const hi = Math.max(v[0].y, v[1].y, v[2].y);
            if (hi < Y0 || lo > 25) continue;
            e1.subVectors(v[1], v[0]); e2.subVectors(v[2], v[0]); n.crossVectors(e1, e2); const len = n.length(); if (len < 1e-9) continue;
            const ny = n.y / len;
            const sm = Math.max(1, Math.ceil(Math.max(e1.length(), e2.length(), v[1].distanceTo(v[2])) / .2));
            for (let a = 0; a <= sm; a++) for (let c = 0; c <= sm - a; c++) { const u = a / sm; const w = c / sm; mark(v[0].x + e1.x * u + e2.x * w, v[0].y + e1.y * u + e2.y * w, v[0].z + e1.z * u + e2.z * w); }
            if (fl && Math.abs(ny) > .8) {
                const x0 = Math.max(0, Math.floor((Math.min(v[0].x, v[1].x, v[2].x) - X0) / C)); const x1 = Math.min(NX - 1, Math.floor((Math.max(v[0].x, v[1].x, v[2].x) - X0) / C));
                const z0 = Math.max(0, Math.floor((Math.min(v[0].z, v[1].z, v[2].z) - Z0) / C)); const z1 = Math.min(NZ - 1, Math.floor((Math.max(v[0].z, v[1].z, v[2].z) - Z0) / C));
                const d = e1.x * e2.z - e1.z * e2.x;
                if (Math.abs(d) < 1e-9) continue;
                for (let k = z0; k <= z1; k++) for (let i = x0; i <= x1; i++) {
                    const px = X0 + (i + .5) * C - v[0].x; const pz = Z0 + (k + .5) * C - v[0].z;
                    const u = (px * e2.z - pz * e2.x) / d; const w = (e1.x * pz - e1.z * px) / d;
                    if (u >= -.01 && w >= -.01 && u + w <= 1.01) floors[k * NX + i].push(v[0].y + e1.y * u + e2.y * w);
                }
            }
        }
    }
    // botes no convés ocupam lugar
    const boatBox = (x, y, z) => ship.boats.some((o) => !o.roofed && Math.abs(z - o.home.z) < 4.9 && Math.abs(x - o.home.x) < 1.5 && Math.abs(y - o.home.y) < 1.6);
    const cells = []; const at = new Map();
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
        const l = floors[k * NX + i].sort((a, c) => a - c); let last = -99;
        for (let q = 0; q < l.length; q++) {
            const y = l[q];
            if (q + 1 < l.length && l[q + 1] - y < .3) continue;                     // fica a face mais alta de cada laje
            if (y - last < 1) continue;
            const j0 = Math.ceil((y + .35 - Y0) / DY); const j1 = Math.floor((y + 1.6 - Y0) / DY);
            let ok = y > Y0;
            for (let j = j0; j <= j1 && ok; j++) if (j >= 0 && j < NY && occ[(k * NX + i) * NY + j]) ok = false;
            if (!ok || boatBox(X0 + (i + .5) * C, y, Z0 + (k + .5) * C)) continue;
            last = y;
            const key = k * NX + i; if (!at.has(key)) at.set(key, []);
            at.get(key).push(cells.length); cells.push({ i, k, y, c: 0 });
        }
    }
    const near = (c, di, dk) => { const i = c.i + di; const k = c.k + dk; if (i < 0 || i >= NX) return -1; const l = at.get(k * NX + i); if (!l) return -1; for (const q of l) if (Math.abs(cells[q].y - c.y) <= .55) return q; return -1; };
    let comp = 0; const areas = [];
    for (let s = 0; s < cells.length; s++) {
        if (cells[s].c) continue;
        comp++; const st = [s]; cells[s].c = comp; let m = 0; let a = [99, -99, 999, -999, 99, -99];
        while (st.length) {
            const c = cells[st.pop()]; m++; const z = MID - (Z0 + (c.k + .5) * C); const x = X0 + (c.i + .5) * C;
            a = [Math.min(a[0], x), Math.max(a[1], x), Math.min(a[2], z), Math.max(a[3], z), Math.min(a[4], c.y), Math.max(a[5], c.y)];
            for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = near(c, di, dk); if (q >= 0 && !cells[q].c) { cells[q].c = comp; st.push(q); } }
        }
        areas.push({ comp, m, box: a.map((x) => +x.toFixed(1)) });
    }
    areas.sort((a, c) => c.m - a.m);
    return { cells: cells.map((c) => [c.i, c.k, Math.round(c.y * 100), c.c]), areas: areas.slice(0, 40), names: [...new Set(ship.parts.map((q) => q.name))] };
});
await b.close();
console.log(res.names.join(' '));
for (const a of res.areas.slice(0, 24)) console.log(a.comp, a.m, 'x', a.box.slice(0, 2).join('..'), 's', a.box.slice(2, 4).join('..'), 'y', a.box.slice(4).join('..'));
const keep = res.areas.filter((a) => a.m > 60).slice(0, 250).map((a) => a.comp);
const list = res.cells.filter((c) => keep.includes(c[3]));
const h = Buffer.from(JSON.stringify({ cell: .5, x0: -15, z0: -136, n: list.length }));
const pad = (4 - (h.length + 4) % 4) % 4;
const body = Buffer.alloc(list.length * 6);
list.forEach((c, i) => { body[i * 6] = c[0]; body[i * 6 + 1] = keep.indexOf(c[3]); body.writeUInt16LE(c[1], i * 6 + 2); body.writeInt16LE(c[2], i * 6 + 4); });
const len = Buffer.alloc(4); len.writeUInt32LE(h.length + pad);
writeFileSync(out, Buffer.concat([len, h, Buffer.alloc(pad, 32), body]));
console.log('células', list.length, 'áreas', keep.length);
if (dump) writeFileSync(dump, JSON.stringify(list.map((c) => [c[0], c[1], c[2], keep.indexOf(c[3])])));
