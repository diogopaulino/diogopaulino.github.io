/**
 * A mesa: tampo de laminado verde com as linhas serigrafadas, moldura com borracha, metas e redes.
 * As linhas são contas no fragmento (distância em milímetro), então ficam nítidas em qualquer zoom.
 */
import * as THREE from 'three';
import { AREA, CIRCLE, FIELD, GOAL, SMALL, SPOT, TABLE } from './physics.js?v=1';

const MM = 0.001;

/** Marca impressa no tampo, fora das quatro linhas. */
function print(aniso) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 1024;
    c.height = 128;
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = '58px "Titan One", sans-serif';
    g.letterSpacing = '4px';
    g.fillText('CRAQUE DA SALA', 512, 50);
    g.font = '600 26px Barlow, sans-serif';
    g.letterSpacing = '5px';
    g.fillText('MESA OFICIAL · 12 TOQUES · INDÚSTRIA DO QUINTAL', 512, 104);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = aniso;
    return t;
}

export class Table {
    constructor(room, quality) {
        this.room = room;
        this.quality = quality;
        this.group = new THREE.Group();
        this.owned = [];
        this.top();
        this.frame();
        this.goals();
    }

    keep(...list) {
        this.owned.push(...list);
        return list[0];
    }

    top() {
        const { room } = this, art = this.keep(print(this.quality.aniso));
        const m = this.keep(new THREE.MeshStandardMaterial({ color: '#184a30', roughness: 0.30 })), mirror = this.quality.mirror;
        this.mirror = { tMirror: { value: null }, uMirror: { value: new THREE.Matrix4() } };
        room.sunlit(m, shader => {
            Object.assign(shader.uniforms, { tDesk: { value: room.deskLight }, uDesk: { value: room.info.luz.mesa * Math.PI }, tArt: { value: art }, tPano: { value: room.pano }, uLods: { value: room.lods }, ...this.mirror });
            shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tDesk, tArt, tPano, tMirror;
uniform mat4 uMirror;
uniform float uDesk, uLods;
float gH(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gH(i), gH(i + vec2(1., 0.)), f.x), mix(gH(i + vec2(0., 1.)), gH(i + 1.), f.x), f.y); }
float boxLine(vec2 p, vec2 h) { vec2 d = abs(p) - h; return abs(length(max(d, 0.)) + min(max(d.x, d.y), 0.)); }
// distância até a linha mais próxima, em mm; o campo é simétrico nos dois eixos
float lines(vec2 s) {
    vec2 p = abs(s);
    const vec2 F = vec2(${FIELD.x.toFixed(1)}, ${FIELD.y.toFixed(1)});
    float d = boxLine(p, F);
    if (p.y < F.y) d = min(d, p.x);
    d = min(d, abs(length(p) - ${CIRCLE.toFixed(1)}));
    d = min(d, max(length(p) - 4., 0.));
    vec2 q = vec2(F.x - p.x, p.y);
    if (q.x > 0.) {
        d = min(d, q.y < ${AREA.y.toFixed(1)} ? abs(q.x - ${AREA.x.toFixed(1)}) : 1e3);
        d = min(d, q.x < ${AREA.x.toFixed(1)} ? abs(q.y - ${AREA.y.toFixed(1)}) : 1e3);
        d = min(d, q.y < ${SMALL.y.toFixed(1)} ? abs(q.x - ${SMALL.x.toFixed(1)}) : 1e3);
        d = min(d, q.x < ${SMALL.x.toFixed(1)} ? abs(q.y - ${SMALL.y.toFixed(1)}) : 1e3);
        vec2 k = q - vec2(${SPOT.toFixed(1)}, 0.);
        d = min(d, max(length(k) - 3.4, 0.));
        if (q.x > ${AREA.x.toFixed(1)}) d = min(d, abs(length(k) - ${CIRCLE.toFixed(1)}));
        vec2 c = F - p;
        if (c.y > 0.) d = min(d, abs(length(c) - 30.));
    }
    return d;
}`).replace('#include <map_fragment>', `
vec2 mm = vec2(vPw.x, -vPw.z) * 1000.;
float px = max(length(fwidth(mm)) * .7071, .001);
float fine = clamp(1.2 - px * 1.6, 0., 1.);
float cloud = gN(mm * .011) * .6 + gN(mm * .027 + 40.) * .4;
// grão do laminado, só quando há pixel para ele
float grain = (gN(mm * vec2(1.7, 1.9)) - .5) * fine;
diffuseColor.rgb *= .90 + cloud * .20 + grain * .16;
// a bainha dos botões gasta mais perto do gol e do meio
float busy = exp(-dot(mm / vec2(420., 330.), mm / vec2(420., 330.))) + exp(-dot((abs(mm) - vec2(640., 0.)) / vec2(190., 230.), (abs(mm) - vec2(640., 0.)) / vec2(190., 230.)));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .25, .13), busy * .10 * (.4 + cloud));
float ld = lines(mm), lw = max(.95, px * .62), ink = (1. - smoothstep(lw - px * .6, lw + px * .6, ld)) * min(1., 1.9 / max(px * 1.24, 1.4) + .45);
ink *= .90 - .16 * smoothstep(.55, .8, gN(mm * .19)) - .25 * fine * step(.80, gN(mm * 2.3));
vec2 au = vec2(mm.x * sign(-mm.y), abs(mm.y) - 561.) / vec2(300., 37.5);
if (abs(au.x) < .5 && abs(au.y) < .5) ink = max(ink, texture2D(tArt, au * vec2(1., -1.) + .5).a * .72);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .80, .72), clamp(ink, 0., 1.));
`).replace('#include <roughnessmap_fragment>', `
// riscos de uso: fios curtos em direções variadas quebram o brilho da janela
float sc = 0.;
if (fine > .05) for (int i = 0; i < 3; i++) {
    float an = float(i) * 1.13 + .4;
    vec2 rr = mat2(cos(an), -sin(an), sin(an), cos(an)) * mm;
    sc += smoothstep(.93, 1., gN(rr * vec2(.05, 3.1) + float(i) * 17.));
}
float roughnessFactor = roughness + (cloud - .5) * .10 + sc * .16 * fine + ink * .16;
`).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
vec3 desk = texture2D(tDesk, vec2((vPw.x + .915) / 1.83, (.6 - vPw.z) / 1.2)).rgb;
iblIrradiance = vec3(0.);
desk *= desk * desk;
irradiance += desk * uDesk;
// reflexo da sala com paralaxe de caixa: a janela aparece no lugar certo do tampo
vec3 vw = normalize(vPw - cameraPosition), rw = reflect(vw, normalize((vec4(normal, 0.) * viewMatrix).xyz));
rw.y = abs(rw.y);
vec3 far = max((vec3(-2.55, -.78, -2.35) - vPw) / rw, (vec3(2.65, 1.94, 2.35) - vPw) / rw);
vec3 hit = normalize(vPw + rw * min(far.x, min(far.y, far.z)) - vec3(0., .22, 0.));
// o panorama já traz o lustre e a janela: o realce das luzes de sombra seria contado duas vezes
reflectedLight.directSpecular *= .06;
radiance = textureLod(tPano, vec2(atan(hit.z, hit.x) * .15915494 + .5, asin(clamp(hit.y, -1., 1.)) * .31830989 + .5), sqrt(material.roughness) * uLods).rgb;
// o lustre passa de 30 no panorama e lavaria os botões: comprime só o que excede a janela
radiance /= 1. + max(radiance.g - 7., 0.) * .12;
${mirror ? `vec4 mp = uMirror * vec4(vPw, 1.);
vec2 mu = mp.xy / mp.w;
float ml = 1.4 + material.roughness * 3.;
vec4 mir = textureLod(tMirror, mu, ml) * .4;
for (int i = 0; i < 4; i++) mir += textureLod(tMirror, mu + vec2(float(i & 1) - .5, float(i >> 1) - .5) * .008, ml) * .15;
radiance = mix(radiance, mir.rgb / max(mir.a, .02), mir.a);` : ''}`);
        });
        const g = this.keep(new THREE.PlaneGeometry(TABLE.x * 2 * MM, TABLE.y * 2 * MM));
        g.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(g, m);
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.topMesh = mesh;
    }

    /** Moldura de imbuia com friso arredondado e fita de borracha por dentro. */
    async frame() {
        const { room } = this, wood = this.keep(new THREE.MeshStandardMaterial({ color: '#8a5a3c', roughness: 0.42 }));
        const rubber = this.keep(new THREE.MeshStandardMaterial({ color: '#191a1c', roughness: 0.8 }));
        room.sunlit(wood);
        room.sunlit(rubber);
        // perfil (para fora, altura): fita, topo boleado e saia até embaixo do tampo
        const outer = [[2.5, 0], [2.5, 18.6], [4.2, 20], [16, 20], [19, 18.4], [20, 15.4], [20, -24], [18.6, -26], [0, -26]];
        const inner = [[0, 0], [0, 14.4], [0.9, 15.6], [2.5, 16]];
        const build = (profile, mat) => {
            const hx = TABLE.x, hy = TABLE.y, pos = [], uv = [], idx = [];
            const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
            for (let s = 0; s < 4; s++) {
                const a = corners[s], b = corners[(s + 1) % 4];
                let run = 0;
                for (let i = 0; i < profile.length - 1; i++) {
                    const [o0, h0] = profile[i], [o1, h1] = profile[i + 1], len = Math.hypot(o1 - o0, h1 - h0), base = pos.length / 3;
                    for (const [c, o, h, v] of [[a, o0, h0, run], [b, o0, h0, run], [b, o1, h1, run + len], [a, o1, h1, run + len]]) {
                        const x = c[0] * (hx + o), z = c[1] * (hy + o);
                        pos.push(x * MM, h * MM, z * MM);
                        uv.push(((s % 2 ? z : x) + s * 311) * 0.0016, (v + s * 60) * 0.0032);
                    }
                    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
                    run += len;
                }
            }
            const g = this.keep(new THREE.BufferGeometry());
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            g.setIndex(idx);
            g.computeVertexNormals();
            const mesh = new THREE.Mesh(g, mat);
            mesh.castShadow = mesh.receiveShadow = true;
            this.group.add(mesh);
            return mesh;
        };
        build(outer, wood);
        build(inner, rubber).layers.enable(1);
        const [map, relief] = await Promise.all([
            room.texture('rosewood_veneer1', { srgb: true }), this.quality.id === 'low' ? null : room.texture('rosewood_veneer1-n')
        ]);
        wood.map = map;
        wood.color.set('#c79c80');
        if (relief) {
            wood.roughnessMap = null;
            wood.bumpMap = relief;
            wood.bumpScale = 0.4;
        }
        wood.needsUpdate = true;
    }

    goals() {
        const white = this.keep(new THREE.MeshPhysicalMaterial({ color: '#f1efe8', roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.12 }));
        this.room.sunlit(white);
        const net = this.netMaterial(), hw = GOAL.half + GOAL.post, top = GOAL.height + GOAL.post, back = GOAL.depth * 0.6;
        const tube = (points, r) => {
            const path = new THREE.CurvePath();
            for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...points[i - 1]).multiplyScalar(MM), new THREE.Vector3(...points[i]).multiplyScalar(MM)));
            return this.keep(new THREE.TubeGeometry(path, (points.length - 1) * 12, r * MM, this.quality.id === 'low' ? 8 : 14, false));
        };
        const rounded = (pts, r, n = 5) => {
            const out = [pts[0]];
            for (let i = 1; i < pts.length - 1; i++) {
                const p = new THREE.Vector3(...pts[i]), a = new THREE.Vector3(...pts[i - 1]).sub(p).setLength(r).add(p), b = new THREE.Vector3(...pts[i + 1]).sub(p).setLength(r).add(p);
                for (let k = 0; k <= n; k++) {
                    const t = k / n, q = a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(b, t * t);
                    out.push([q.x, q.y, q.z]);
                }
            }
            out.push(pts.at(-1));
            return out;
        };
        const parts = [
            tube(rounded([[0, 0, -hw], [0, top, -hw], [0, top, hw], [0, 0, hw]], 3), GOAL.post),
            ...[-hw, hw].map(z => tube(rounded([[0, top, z], [back, top - 1, z], [GOAL.depth, 0.6, z]], 9), 0.75)),
            tube([[GOAL.depth, 0.8, -hw], [GOAL.depth, 0.8, hw]], 0.75), tube([[back, top - 1, -hw], [back, top - 1, hw]], 0.6),
            ...[-hw, hw].map(z => tube([[0, 0.8, z], [GOAL.depth, 0.8, z]], 0.75))
        ];
        this.nets = [];
        for (const s of [-1, 1]) {
            const goal = new THREE.Group();
            goal.position.x = s * FIELD.x * MM;
            goal.rotation.y = s > 0 ? 0 : Math.PI;
            for (const g of parts) {
                const m = new THREE.Mesh(g, white);
                m.castShadow = m.receiveShadow = true;
                m.layers.enable(1);
                goal.add(m);
            }
            const cloth = new Net(net, hw - 1, top - 0.6, back, this);
            goal.add(...cloth.meshes);
            this.group.add(goal);
            this.nets.push(cloth);
        }
    }

    /** Filó: malha hexagonal desenhada em canvas; longe, os mipmaps viram véu. */
    netMaterial() {
        const S = 512, c = document.createElement('canvas'), g = c.getContext('2d');
        c.width = S;
        c.height = S;
        g.clearRect(0, 0, S, S);
        g.strokeStyle = '#fff';
        g.lineWidth = 11;
        g.lineCap = 'round';
        const w = S / 4, h = S / 4;
        for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) {
            const x = (i + (j & 1 ? 0.5 : 0)) * w, y = j * h;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x, y + h * 0.6);
            g.lineTo(x + w / 2, y + h);
            g.moveTo(x, y + h * 0.6);
            g.lineTo(x - w / 2, y + h);
            g.stroke();
        }
        const t = this.keep(new THREE.CanvasTexture(c));
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = this.quality.aniso;
        const m = this.keep(new THREE.MeshStandardMaterial({ color: '#f6f4ec', transparent: true, roughness: 0.85, side: THREE.DoubleSide, depthWrite: false, opacity: 0.92 }));
        m.map = t;
        return this.room.sunlit(m);
    }

    netHit({ x, y, z, force, nx, ny, nz }) {
        const s = x < 0 ? -1 : 1, net = this.nets[s < 0 ? 0 : 1];
        // no referencial do gol: profundidade, altura e lado (z do three = −y, girado no gol da esquerda)
        net.hit((x * s - FIELD.x) * MM, z * MM, -y * s * MM, new THREE.Vector3(-nx * s, -nz, ny * s), Math.min(1, force / 1500));
    }

    update(dt) {
        for (const n of this.nets) n.update(dt);
    }

    dispose() {
        for (const o of this.owned) o.dispose();
    }
}

/**
 * Pano da rede como membrana: cada nó guarda um deslocamento d com a' = k·(média dos vizinhos − d) − c·d' − k₀·d.
 * As bordas presas nas traves ficam em zero. Só gasta conta enquanto balança.
 */
class Net {
    constructor(material, hw, top, back, table) {
        const cell = 0.0042, make = (nu, nv, at, sizeU, sizeV, free) => {
            const g = table.keep(new THREE.PlaneGeometry(1, 1, nu, nv)), p = g.attributes.position, uv = g.attributes.uv;
            for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
                const k = j * (nu + 1) + i, q = at(i / nu, j / nv);
                p.setXYZ(k, q[0] * MM, q[1] * MM, q[2] * MM);
                uv.setXY(k, i / nu * sizeU * MM / cell / 4, j / nv * sizeV * MM / cell / 4);
            }
            g.computeVertexNormals();
            const mesh = new THREE.Mesh(g, material);
            mesh.castShadow = false;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            mesh.renderOrder = 3;
            const n = (nu + 1) * (nv + 1);
            return { mesh, nu, nv, rest: Float32Array.from(p.array), d: new Float32Array(n * 3), v: new Float32Array(n * 3), free };
        };
        const slope = Math.hypot(GOAL.depth - back, top);
        // folga natural: o pano cede entre as presilhas
        const sag = (u, v) => Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
        const roof = (u, v) => {
            const run = v * (back + slope), z = (u * 2 - 1) * hw, s = sag(u, v);
            if (run < back) return [run, top - s * 2.2, z];
            const t = (run - back) / slope;
            return [back + (GOAL.depth - back) * t - s * 1.2, top * (1 - t) - s * 1.6, z];
        };
        const wall = side => (u, v) => {
            const h = v * top, deep = GOAL.depth + (back - GOAL.depth) * v;
            return [u * deep, h, side * (hw - sag(u, v) * 1.6)];
        };
        this.parts = [
            make(20, 22, roof, hw * 2, back + slope, 1),
            make(12, 10, wall(-1), GOAL.depth, top, 1),
            make(12, 10, wall(1), GOAL.depth, top, 1)
        ];
        this.meshes = this.parts.map(p => p.mesh);
        this.energy = 0;
    }

    hit(x, y, z, dir, force) {
        for (const part of this.parts) {
            const { rest, v, nu, nv } = part;
            for (let j = 1; j < nv; j++) for (let i = 1; i < nu; i++) {
                const k = (j * (nu + 1) + i) * 3;
                const q = (rest[k] - x) ** 2 + (rest[k + 1] - y) ** 2 + (rest[k + 2] - z) ** 2, w = Math.exp(-q / 0.00022) * force * 1.15;
                v[k] += dir.x * w;
                v[k + 1] += dir.y * w;
                v[k + 2] += dir.z * w;
            }
        }
        this.energy = 1;
    }

    update(dt) {
        if (this.energy <= 0) return;
        const steps = 3, h = Math.min(dt, 0.033) / steps;
        let peak = 0;
        for (const { mesh, rest, d, v, nu, nv } of this.parts) {
            const w = (nu + 1) * 3;
            for (let s = 0; s < steps; s++) {
                for (let j = 1; j < nv; j++) for (let i = 1; i < nu; i++) for (let a = 0; a < 3; a++) {
                    const k = j * w + i * 3 + a, mean = (d[k - 3] + d[k + 3] + d[k - w] + d[k + w]) / 4;
                    v[k] += (5200 * (mean - d[k]) - 170 * d[k] - 5.5 * v[k]) * h;
                }
                for (let k = 0; k < d.length; k++) d[k] = Math.max(-0.02, Math.min(0.02, d[k] + v[k] * h));
            }
            const p = mesh.geometry.attributes.position;
            for (let k = 0; k < d.length; k++) {
                p.array[k] = rest[k] + d[k];
                peak = Math.max(peak, Math.abs(d[k]) + Math.abs(v[k]) * 0.02);
            }
            p.needsUpdate = true;
        }
        if (peak < 0.00006) this.energy = 0;
    }
}
