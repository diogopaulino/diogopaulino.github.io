/** Um lote para os impactos do cenário. O vidro fica preso à esquadria
 * no primeiro golpe. No segundo, só a folha atingida perde os índices.
 * A memória das folhas quebradas pertence ao setor que está carregado. */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';

const MAX = 40, SIZE = 192;
const kinds = ['wall', 'wood', 'metal', 'cloth', 'glass', 'pane', 'rim'];
const radii = [.042, .049, .029, .023, .19, .47, 1];
const axis = new THREE.Vector3(), u = axis.clone(), v = axis.clone(), corner = axis.clone();
let atlas;

function marksMap() {
    if (atlas) return atlas;
    const width = SIZE * kinds.length, half = SIZE / 2;
    const data = new Uint8Array(width * SIZE * 4), rnd = seeded(716);
    const pixel = (k, x, y, r, g, b, alpha) => {
        if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return;
        const i = (k * SIZE + (x | 0) + (y | 0) * width) * 4;
        data[i] = r; data[i+1] = g; data[i+2] = b; data[i+3] = alpha;
    };
    // Fissuras radiais com bifurcações mais finas e ligações transversais.
    for (let k = 4; k <= 5; k++) {
        const step = (x, y, a, length, branch) => {
            for (let i = 0; i < length; i++) {
                x += Math.cos(a); y += Math.sin(a);
                if (i % 5 === 0) a += (rnd() - .5) * .43;
                const alpha = (branch ? 244 : 171) * Math.min(1, (length - i) / 12);
                pixel(k, x+1, y+1, 14, 24, 33, alpha * .62);
                pixel(k, x, y, 211, 242, 255, alpha);
                if (branch && i >= 6 && rnd() < .06) step(x, y, a + (rnd() > .5 ? 1 : -1) * (rnd() + .35), Math.min(27 * rnd(), length-i), false);
            }
        };
        for (let i = 0; i < 18; i++) step(half, half, (i + rnd() * .57) * Math.PI / 9, 32 + rnd() * 60, true);
        for (let i = 0; i < 310; i++) {
            const a = i * .062, r = 6 + .053 * i + 1.8 * Math.sin(a * 5);
            if (Math.sin(a * 3.7) + rnd() > .21) pixel(k, half+r*Math.cos(a), half+r*Math.sin(a), 215, 236, 245, 170);
        }
    }
    // Após a queda da folha, pequenos dentes e lascas ficam presos nas
    // borrachas. A última célula cobre a esquadria sem tapar o vão.
    for (let edge = 0; edge < 4; edge++) {
        const bottom = edge === 0;
        let a = 0;
        while (a < SIZE) {
            const w = 2 + Math.floor(rnd() * 16);
            const tip = a + rnd() * w;
            const h = (bottom ? 6 : 2) + rnd() ** 3 * (bottom ? 22 : 12);
            const tone = 104 + rnd() * 100;
            for (let i = a; i < a + w; i++) {
                const length = h * (i < tip ? (i-a) / (tip-a) : (a+w-i) / (a+w-tip));
                for (let j = 0; j < length; j++) {
                    const u = edge < 2 ? i : j, v = edge < 2 ? j : i;
                    const glint = length - j < 1;
                    pixel(6, edge === 3 ? SIZE-1-u : u, edge === 1 ? SIZE-1-v : v,
                        glint ? 216 : tone*.71, glint ? 245 : tone, 231, glint ? 202 : 106);
                }
            }
            a += w;
        }
    }
    const tint = [[208,197,175], [223,156,92], [224,232,242], [152,145,121], [198,220,241], [183,211,232]];
    for (let k = 0; k < tint.length; k++) {
        const [red,green,blue] = tint[k];
        const scale = k === 5 ? .074 : k === 4 ? .175 : 1;
        for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
            const x = (i - half) / (half * scale);
            const y = (j - half) / (half * scale) * (k === 1 ? 1.83 : 1);
            const r = Math.sqrt(x*x + y*y);
            if (r > 1) continue;
            const a = Math.atan2(y,x);
            const noise = .045 * Math.sin(a*9) + .027 * Math.sin(a*17) + .03 * Math.sin(a*5);
            const edge = k === 1 ? .22 * Math.sin(y*85) : k === 2 ? .012 : noise;
            const d = r + edge + (rnd() - .5) * .14;
            if (d < .28 + noise) pixel(k, i,j, 13,12,13,252);
            else if (d < .48 + noise) {
                const sheen = .32 + .26 * y + rnd() * .42;
                pixel(k, i,j, red*sheen,green*sheen,blue*sheen,243);
            } else if (d < .72) pixel(k, i,j, red,green,blue, (rnd()*.5+.5) * 240);
            else if (d < .88) pixel(k, i,j, 58,48,41, 87 * (.88-d)/.16);
        }
    }
    atlas = new THREE.DataTexture(data, width, SIZE);
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.generateMipmaps = true;
    atlas.magFilter = THREE.LinearFilter;
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    atlas.needsUpdate = true;
    return atlas;
}

function change(g, part, restore) {
    const attr = g.index, { start, end } = part;
    if (restore) attr.array.set(part.saved, start);
    else {
        part.saved = attr.array.slice(start, end);
        attr.array.fill(0, start, end);
    }
    attr.addUpdateRange(start, end - start);
    attr.needsUpdate = true;
}

export class ImpactMarks {
    constructor(scene) {
        this.marks = [];
        this.panels = new Map();
        this.seen = new WeakSet();
        const g = new THREE.BufferGeometry();
        this.pos = new THREE.BufferAttribute(new Float32Array(MAX * 12), 3).setUsage(THREE.DynamicDrawUsage);
        this.uv = new THREE.BufferAttribute(new Float32Array(MAX * 8), 2).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('position', this.pos);
        g.setAttribute('uv', this.uv);
        const indices = [];
        for (let i = 0; i < MAX * 4; i += 4) indices.push(i,i+1,i+2,i,i+2,i+3);
        g.setIndex(indices);
        const mat = new THREE.MeshBasicMaterial({
            map: marksMap(), transparent: true, depthWrite: false, polygonOffset: true,
            polygonOffsetFactor: -1, polygonOffsetUnits: -2
        });
        this.mesh = new THREE.Mesh(g, mat);
        this.mesh.name = 'furos';
        this.mesh.frustumCulled = this.mesh.visible = false;
        this.mesh.renderOrder = 3;
        scene.add(this.mesh);
    }
    reset() {
        for (const [part, g] of this.panels) if (part.saved) {
            change(g, part, true);
            delete part.saved;
        }
        this.panels.clear();
        this.marks.length = 0;
        this.mesh.visible = false;
        this.mesh.geometry.setDrawRange(0, 0);
    }
    watch(g) {
        if (this.seen.has(g)) return;
        this.seen.add(g);
        const dispose = () => {
            g.removeEventListener('dispose', dispose);
            this.marks = this.marks.filter(m => m.g !== g);
            for (const part of g.userData.fragile || []) this.panels.delete(part);
            this.paint();
        };
        g.addEventListener('dispose', dispose);
    }
    hit(kind, x, y, z, normal, surface) {
        const { mesh, part, moving } = surface || {};
        const g = mesh?.geometry;
        if (g) this.watch(g);
        let broken = false;
        if (part) {
            const first = !this.panels.has(part);
            this.panels.set(part, g);
            if (part.saved) return 'open';
            if (!first || kind === 'lamp') {
                change(g, part, false);
                this.marks = this.marks.filter(m => m.part !== part);
                if (kind === 'lamp') return 'break';
                broken = true;
            }
        }
        const id = broken ? kinds.indexOf('rim') : Math.max(0, kinds.indexOf(kind));
        const center = new THREE.Vector3(x,y,z).addScaledVector(normal, .002);
        const angle = kind === 'wood' ? (Math.random() - .5) * .23 : part ? 0 : Math.random() * Math.PI * 2;
        const m = { center, n: normal.clone(), id, angle, g, mesh, moving, part, broken, visible: true, version: g?.attributes.position.version };
        if (mesh?.userData.fallen) m.frame = mesh.matrixWorld.clone();
        if (this.marks.length === MAX) this.marks.shift();
        this.marks.push(m);
        this.paint();
        if (broken) return 'break';
        return kind === 'glass' || kind === 'pane' ? 'crack' : 'mark';
    }
    update() {
        let dirty = false;
        for (let i = this.marks.length - 1; i >= 0; --i) {
            const m = this.marks[i];
            if (!m.g) continue;
            const { mesh, moving, g } = m;
            // A peça deixou o lote ou começou a tombar. Nunca deixe a
            // perfuração parada no espaço onde antes estava o móvel.
            if ((moving && g.index.array[moving.start] === g.index.array[moving.start+1]) ||
                (m.frame && (g.attributes.position.version !== m.version || !m.frame.equals(mesh.matrixWorld)))) {
                this.marks.splice(i, 1);
                dirty = true;
            } else if (mesh.visible !== m.visible) {
                m.visible = mesh.visible;
                dirty = true;
            }
        }
        if (dirty) this.paint();
    }
    paint() {
        let count = 0;
        for (const { center, n, id, angle, g, mesh, part, broken, visible } of this.marks) {
            if (!visible) continue;
            u.crossVectors(Math.abs(n.y) > .97 ? axis.set(0,0,1) : axis.set(0,1,0), n).normalize().applyAxisAngle(n, angle);
            v.crossVectors(n,u);
            const r = radii[id];
            let x0 = -r, x1 = r, y0 = -r, y1 = r;
            let width = r, height = r, mx = 0, my = 0;
            if (part) {
                // Aparar a trinca na moldura da própria folha de vidro.
                let l = Infinity, h = Infinity, w = -Infinity, t = -Infinity;
                for (let k = part.start; k < part.end; k++) {
                    const ix = broken ? part.saved[k-part.start] : g.index.array[k];
                    corner.fromBufferAttribute(g.attributes.position, ix).applyMatrix4(mesh.matrixWorld).sub(center);
                    const x = corner.dot(u), y = corner.dot(v);
                    l = Math.min(l, x); w = Math.max(w, x); h = Math.min(h, y); t = Math.max(t, y);
                }
                if (broken) {
                    x0 = l; x1 = w; y0 = h; y1 = t;
                    mx = (l+w)/2; my = (h+t)/2;
                    width = Math.max(.001, w-mx); height = Math.max(.001, t-my);
                } else {
                    x0 = Math.max(l, x0); x1 = Math.min(w, x1); y0 = Math.max(h, y0); y1 = Math.min(t, y1);
                }
            }
            for (let i = 0; i < 4; i++) {
                const x = i === 0 || i === 3 ? x0 : x1, y = i < 2 ? y0 : y1;
                corner.copy(center).addScaledVector(u,x).addScaledVector(v,y);
                this.pos.setXYZ(count,corner.x,corner.y,corner.z);
                this.uv.setXY(count++, (id + .5 + .495*(x-mx)/width) / kinds.length, .5 + .495*(y-my)/height);
            }
        }
        this.mesh.geometry.setDrawRange(0, count * 1.5);
        this.mesh.visible = count > 0;
        if (count) this.pos.needsUpdate = this.uv.needsUpdate = true;
    }
}
