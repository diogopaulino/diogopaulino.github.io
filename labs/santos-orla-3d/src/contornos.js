/** Contornos do OpenStreetMap que o retângulo envolvente encobria: recuos, pátios e alas. */
import * as THREE from 'three';

/**
 * Extrusão em lote no referencial de cada prédio. Uma malha para a cidade inteira,
 * com o mesmo material de janelas, luzes e telhados das instâncias retangulares.
 */
export function contornos(list, material, buildingFrame, bay) {
    const position = [], normal = [], uv = [], color = [], info = [], roof = [], indices = [];
    const cuts = new Map();
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const tint = new THREE.Color();
    const top = new THREE.Color();
    for (const b of list) {
        const { outline, type } = b.osm;
        const open = type === 'roof';
        const ring = [];
        for (let k = 0; k < outline.length; k += 2) ring.push(new THREE.Vector2(outline[k] / 10, outline[k + 1] / 10));
        buildingFrame(b, m);
        tint.set(b.tint);
        top.set(b.roofColor);
        const from = indices.length;
        const vertex = (pt, y, u, v, kind) => {
            p.set(pt.x, y, pt.y).applyMatrix4(m);
            position.push(p.x, p.y, p.z);
            normal.push(n.x, n.y, n.z);
            uv.push(u, v);
            color.push(tint.r, tint.g, tint.b);
            info.push(b.seed, kind, b.look, b.floors);
            roof.push(top.r, top.g, top.b);
        };
        // O anel vem em sentido anti-horário em x,z. Inverte os índices para a tampa olhar para +y.
        const triangles = THREE.ShapeUtils.triangulateShape(ring, []);
        const cap = (y, up) => {
            const i = position.length / 3;
            n.set(0, up ? 1 : -1, 0).transformDirection(m);
            for (const pt of ring) vertex(pt, y, pt.x / 4, pt.y / 4, b.kind);
            for (const [a, c, d] of triangles) indices.push(i + a, i + (up ? d : c), i + (up ? c : d));
        };
        const walls = (loop, y0, y1) => {
            for (let k = 0; k < loop.length; k++) {
                const a = loop[k];
                const c = loop[(k + 1) % loop.length];
                const length = a.distanceTo(c);
                const spans = Math.max(1, Math.round(length / bay));
                // Não espreme uma janela no canto estreito de uma reentrância.
                const kind = open || length < 1.4 ? 3 : b.kind;
                const i = position.length / 3;
                n.set(c.y - a.y, 0, a.x - c.x).transformDirection(m);
                vertex(a, y0, spans, 0, kind);
                vertex(a, y1, spans, b.floors, kind);
                vertex(c, y0, 0, 0, kind);
                vertex(c, y1, 0, b.floors, kind);
                indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
            }
        };
        cap(b.h, true);
        walls(ring, open ? b.h - 0.4 : 0, b.h);
        if (open) {
            // building=roof é cobertura aberta. Altura sem registro e posição dos pilares são estimativas.
            cap(b.h - 0.4, false);
            for (const { x, y } of ring) {
                const post = (dx, dz) => new THREE.Vector2(x * 0.8 + dx * 0.17, y * 0.8 + dz * 0.17);
                walls([post(-1, -1), post(1, -1), post(1, 1), post(-1, 1)], 0, b.h - 0.4);
            }
        }
        cuts.set(b, [from, indices.length]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
    g.setAttribute('aRoof', new THREE.Float32BufferAttribute(roof, 3));
    g.setIndex(indices);
    const mesh = new THREE.Mesh(g, material);
    mesh.name = 'contornosOSM';
    mesh.castShadow = mesh.receiveShadow = true;
    // A primeira fila recebe fachada com volume no setor ativo. Desliga só os triângulos
    // dessa pegada e repõe os mesmos índices na saída, sem remontar a cidade.
    const original = g.index.array.slice();
    const cover = (b, on) => {
        const cut = cuts.get(b);
        if (!cut) return;
        const [from, to] = cut;
        if (on) g.index.array.fill(0, from, to);
        else g.index.array.set(original.subarray(from, to), from);
        g.index.addUpdateRange(from, to - from);
        g.index.needsUpdate = true;
    };
    return { mesh, cover, cuts };
}
