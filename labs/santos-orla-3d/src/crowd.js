/**
 * Multidão instanciada: cada tipo de corpo (figure.js) é uma malha só, desenhada para todos
 * que o vestem. O esqueleto de cada pessoa ocupa uma linha de uma textura float:
 *
 *   texels 0–50   17 ossos × 3 linhas da matriz 3×4 (já em coordenadas de mundo)
 *   texels 51–59  paleta: pele, cabelo, camisa, calça, calçado, chapéu… (w = estampa/aspereza)
 *
 * O vertex shader mistura dois ossos por vértice e pega a cor pela peça. Uma pessoa a mais
 * custa uma linha de textura, não uma chamada de desenho.
 *
 * Detalhe: até ~26 m a malha completa; depois, a mesma silhueta com um quarto dos triângulos.
 * Um esqueleto só serve a todos: a pose é calculada, gravada na linha e reaproveitada.
 *
 * Os corpos de figure.js são a reserva. A gente da orla vem dos avatares de avatars.js
 * (`addCrowdKind`), que entram aqui como mais um tipo, com três níveis em vez de dois:
 *   d < 7 m malha original (~7–8 mil triângulos) · d < 26 m ~2600 · além disso ~700.
 * Nesses, o texel 51 da linha guarda (cos, sen, brilho) da variação de cor da roupa.
 *
 * A linha de cada pessoa é fixa: `add` reserva, `dress` troca corpo, altura e cores de quem
 * já existe. É assim que a vida em janela (life.js) recicla quem sai de perto sem alocar.
 */
import * as THREE from 'three';
import { BONES, PART, figure } from './figure.js';
import { BODY_TEXEL, writeBody } from './corpo.js';

const _c = new THREE.Color();
const _lip = new THREE.Color(0xd58a80);

const ROW = 64;
const PALETTE = BONES.length * 3;
const NEAR = 26;
const CLOSE = 7;

export const KINDS = {
    homem: { top: 'tee', bottom: 'bermuda', hair: 'short', shoes: 'sneaker' },
    bone: { top: 'tank', bottom: 'shorts', hair: 'short', hat: 'cap', shoes: 'sneaker', shades: true },
    senhor: { top: 'polo', bottom: 'pants', hair: 'buzz', hat: 'straw', shoes: 'sneaker', belly: 1 },
    banhista: { top: 'none', bottom: 'trunks', hair: 'short', shoes: 'bare', belly: 0.35 },
    vestido: { female: true, top: 'dress', bottom: 'skirt', hair: 'long', shoes: 'flip', bag: 'tote' },
    esportiva: { female: true, top: 'tank', bottom: 'leggings', hair: 'pony', shoes: 'sneaker', shades: true },
    moca: { female: true, top: 'tee', bottom: 'shorts', hair: 'curly', shoes: 'sneaker', bag: 'pack', crop: true },
    biquini: { female: true, top: 'bikini', bottom: 'briefs', hair: 'long', shoes: 'bare' },
    canga: { female: true, top: 'swimsuit', bottom: 'sarong', hair: 'bun', hat: 'straw', shoes: 'flip', shades: true },
    crianca: { child: true, top: 'tee', bottom: 'shorts', hair: 'short', shoes: 'flip' },
    surfista: { top: 'rash', bottom: 'rash', hair: 'short', shoes: 'bare' }
};

const VERTEX_PARS = /* glsl */ `
attribute vec4 aBody;
attribute float aMix;
attribute float aRow;
uniform highp sampler2D uCrowd;
void crowdBone(out vec4 r0, out vec4 r1, out vec4 r2) {
    int row = int(aRow + 0.5);
    int a = int(aBody.y + 0.5) * 3;
    int b = int(aBody.z + 0.5) * 3;
    r0 = mix(texelFetch(uCrowd, ivec2(b, row), 0), texelFetch(uCrowd, ivec2(a, row), 0), aMix);
    r1 = mix(texelFetch(uCrowd, ivec2(b + 1, row), 0), texelFetch(uCrowd, ivec2(a + 1, row), 0), aMix);
    r2 = mix(texelFetch(uCrowd, ivec2(b + 2, row), 0), texelFetch(uCrowd, ivec2(a + 2, row), 0), aMix);
}`;
const POSITION = /* glsl */ `
vec4 crowdRest = vec4(position, 1.0);
vec3 transformed = vec3(dot(crowd0, crowdRest), dot(crowd1, crowdRest), dot(crowd2, crowdRest));`;

/**
 * Tecido no fragmento: estampa por pessoa e dobras como relevo.
 *   estampa 1 listra · 2 floral · 3 faixa no peito · 4 xadrez · 5 logotipo
 */
const FABRIC = /* glsl */ `
varying vec4 vCloth;
varying vec4 vTint;
float clothHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 clothPattern(vec3 c, vec3 p, float id) {
    vec3 light = mix(c, vec3(0.9, 0.89, 0.85), 0.86);
    if (id < 1.5) return mix(c, light, smoothstep(0.42, 0.5, abs(fract(p.y * 19.0) - 0.5) * 2.0 - 0.02));
    if (id < 2.5) {
        vec2 q = vec2(atan(p.x, p.z) * 2.1, p.y * 13.0);
        vec2 i = floor(q);
        vec2 f = fract(q) - 0.5 - (vec2(clothHash(i), clothHash(i + 7.0)) - 0.5) * 0.4;
        float petals = 0.24 + 0.09 * cos(atan(f.y, f.x) * 5.0);
        float bloom = 1.0 - smoothstep(petals - 0.05, petals + 0.03, length(f));
        return mix(c, mix(light, vec3(0.86, 0.3, 0.18), step(0.55, clothHash(i + 3.0))), bloom);
    }
    if (id < 3.5) return mix(c, light, step(1.2, p.y) * step(p.y, 1.31));
    if (id < 4.5) {
        float k = step(0.5, fract(p.y * 15.0)) + step(0.5, fract(atan(p.x, p.z) * 5.0));
        return mix(c, light, k * 0.36);
    }
    float mark = step(abs(p.x), 0.058) * step(abs(p.y - 1.285), 0.036) * step(0.0, p.z);
    return mix(c, light, mark * step(0.32, clothHash(floor(p.xy * vec2(78.0, 64.0)))));
}
float clothFold(vec3 p) {
    float a = atan(p.x, p.z);
    return sin(p.y * 34.0 + sin(a * 3.0 + p.y * 9.0) * 2.2) * 0.55 + sin(a * 7.0 + p.y * 21.0) * 0.45;
}`;

function crowdMaterial(uniform) {
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, envMapIntensity: 0.9 });
    material.name = 'orlaCrowd';
    material.onBeforeCompile = (sh) => {
        sh.uniforms.uCrowd = uniform;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${VERTEX_PARS}\nvarying vec4 vCloth;\nvarying vec4 vTint;`)
            .replace('#include <beginnormal_vertex>', `
                vec4 crowd0, crowd1, crowd2;
                crowdBone(crowd0, crowd1, crowd2);
                vec3 objectNormal = normalize(vec3(dot(crowd0.xyz, normal), dot(crowd1.xyz, normal), dot(crowd2.xyz, normal)));`)
            .replace('#include <begin_vertex>', `${POSITION}
                vec4 crowdTint = texelFetch(uCrowd, ivec2(${PALETTE} + int(aBody.x + 0.5), int(aRow + 0.5)), 0);
                vTint = vec4(crowdTint.rgb * (aBody.w / 200.0), aBody.x);
                vCloth = vec4(position, crowdTint.a);`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\n${FABRIC}`)
            .replace('#include <color_fragment>', `
                bool crowdCloth = vTint.w > 2.5 && vTint.w < 4.5;
                diffuseColor.rgb = vTint.rgb;
                if (crowdCloth && vCloth.w > 0.5) diffuseColor.rgb = clothPattern(vTint.rgb, vCloth.xyz, vCloth.w);`)
            .replace('#include <roughnessmap_fragment>', `
                float roughnessFactor = vTint.w < 0.5 ? 0.18 : vTint.w < 1.5 ? 0.52 : vTint.w < 2.5 ? 0.46 : 0.86;`)
            .replace('#include <normal_fragment_maps>', `
                if (crowdCloth) {
                    float fold = clothFold(vCloth.xyz) * 0.0034;
                    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
                    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
                    float det = dot(sx, r1);
                    vec3 grad = sign(det) * (dFdx(fold) * r1 + dFdy(fold) * r2);
                    normal = normalize(abs(det) * normal - grad);
                }`);
    };
    material.customProgramCacheKey = () => 'orlaCrowd';
    return material;
}

function crowdDepth(uniform) {
    const material = new THREE.MeshDepthMaterial();
    material.onBeforeCompile = (sh) => {
        sh.uniforms.uCrowd = uniform;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
            .replace('#include <begin_vertex>', `vec4 crowd0, crowd1, crowd2;\ncrowdBone(crowd0, crowd1, crowd2);\n${POSITION}`);
    };
    material.customProgramCacheKey = () => 'orlaCrowdDepth';
    return material;
}

export class Crowd {
    constructor(max, low = false) {
        this.root = new THREE.Group();
        this.root.name = 'crowd';
        this.max = max;
        this.near = low ? 16 : NEAR;
        this.close = CLOSE;
        this.data = new Float32Array(ROW * 4 * max);
        this.texture = new THREE.DataTexture(this.data, ROW, max, THREE.RGBAFormat, THREE.FloatType);
        this.texture.needsUpdate = true;
        const uniform = { value: this.texture };
        this.material = crowdMaterial(uniform);
        this.depth = crowdDepth(uniform);
        this.kinds = new Map();
        this.rows = 0;

        this.joints = BONES.map(([name, parent, x, y, z], i) => {
            const bone = new THREE.Object3D();
            bone.name = name;
            const p = parent < 0 ? [0, 0, 0, 0, 0] : BONES[parent];
            bone.position.set(x - p[2], y - p[3], z - p[4]);
            return { bone, parent, rest: BONES[i], world: new THREE.Matrix4() };
        });
        this.bones = Object.fromEntries(this.joints.map((j) => [j.bone.name, j.bone]));
    }

    kind(name) {
        let k = this.kinds.get(name);
        if (k) return k;
        k = [1, 2].map((lod) => {
            const src = figure(KINDS[name], lod);
            const g = new THREE.InstancedBufferGeometry();
            g.index = src.index;
            for (const key of Object.keys(src.attributes)) g.setAttribute(key, src.attributes[key]);
            const rows = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1);
            rows.setUsage(THREE.DynamicDrawUsage);
            g.setAttribute('aRow', rows);
            g.instanceCount = 0;
            const mesh = new THREE.Mesh(g, this.material);
            mesh.name = `${name}:${lod}`;
            mesh.customDepthMaterial = this.depth;
            mesh.frustumCulled = false;
            mesh.receiveShadow = true;
            mesh.castShadow = lod === 1;
            const bin = { mesh, g, rows, list: [], casters: 0 };
            mesh.onBeforeShadow = () => { g.instanceCount = bin.casters; };
            mesh.onAfterShadow = () => { g.instanceCount = bin.list.length; };
            this.root.add(mesh);
            return bin;
        });
        this.kinds.set(name, k);
        return k;
    }

    /** @param {object} look { kind, height, build, skin, hair, top, bottom, shoe, hat, pattern } */
    add(look) {
        const row = this.rows++;
        if (row >= this.max) throw new Error('Multidão cheia');
        const h = { object: new THREE.Object3D(), bones: this.bones, hipsRest: 0.96, height: 0, row, bins: null, visible: false };
        // Vista da linha já reservada, sem copiar vértices por quadro.
        h.palette = this.data.subarray(row * ROW * 4, (row + 1) * ROW * 4);
        h.poseVersion = 0;
        return look ? this.dress(h, look) : h;
    }

    /**
     * Veste (ou troca) quem ocupa a linha: corpo, altura, compleição e cores.
     * Avatar: look = { kind, height, build, tint: [cos, sen, brilho] } (height já vem de crowdHeight).
     */
    dress(h, look) {
        const s = look.height / 1.75;
        h.object.scale.set(s * (look.build ?? 1), s, s * (look.build ?? 1));
        h.height = look.height;
        h.bins = this.kind(look.kind);
        const { data } = this;
        const o = (h.row * ROW + PALETTE) * 4;
        if (look.tint) {
            data[o] = look.tint[0];
            data[o + 1] = look.tint[1];
            data[o + 2] = look.tint[2];
            data[o + 3] = 0;
            h.stoop = look.body?.stoop || 0;
            h.look = look.body;
            if (look.body) writeBody(data, (h.row * ROW + BODY_TEXEL) * 4, look.body);
            else data.fill(0, (h.row * ROW + BODY_TEXEL) * 4, (h.row * ROW + BODY_TEXEL + 7) * 4);
            return h;
        }
        const put = (part, color, w = 0) => {
            _c.set(color);
            data[o + part * 4] = _c.r;
            data[o + part * 4 + 1] = _c.g;
            data[o + part * 4 + 2] = _c.b;
            data[o + part * 4 + 3] = w;
        };
        put(PART.ink, 0x14161a);
        put(PART.skin, look.skin);
        put(PART.hair, look.hair);
        put(PART.top, look.top, look.pattern || 0);
        put(PART.bottom, look.bottom, look.bottomPattern || 0);
        put(PART.shoe, look.shoe);
        put(PART.hat, look.hat);
        put(PART.white, 0xefece4);
        _c.set(look.skin);
        put(PART.lip, _c.multiply(_lip));
        return h;
    }

    begin() {
        this.adorn?.begin();
        for (const bins of this.kinds.values()) for (const bin of bins) {
            bin.list.length = 0;
            bin.casters = 0;
        }
        for (const { bone } of this.joints) bone.rotation.set(0, 0, 0);
    }

    /** Grava a pose atual do esqueleto na linha da pessoa. */
    write(h) {
        h.poseVersion++;
        h.object.updateMatrix();
        const { data } = this;
        let o = h.row * ROW * 4;
        if (h.stoop) {
            // idoso: tronco levemente curvado, cabeça erguida para olhar adiante
            this.bones.spine.rotation.x += h.stoop * 0.6;
            this.bones.chest.rotation.x += h.stoop * 0.6;
            this.bones.neck.rotation.x -= h.stoop * 0.7;
        }
        // quem tem esqueleto próprio de 17 ossos (os cães de dogs.js) traz as juntas em h.joints
        const joints = h.joints || this.joints;
        for (const j of joints) {
            j.bone.updateMatrix();
            j.world.multiplyMatrices(j.parent < 0 ? h.object.matrix : joints[j.parent].world, j.bone.matrix);
            const e = j.world.elements;
            const [, , x, y, z] = j.rest;
            for (let r = 0; r < 3; r++) {
                data[o++] = e[r];
                data[o++] = e[r + 4];
                data[o++] = e[r + 8];
                data[o++] = e[r + 12] - (e[r] * x + e[r + 4] * y + e[r + 8] * z);
            }
        }
    }

    show(h, distance, casts) {
        this.adorn?.wear(h, distance);
        // 2 níveis (corpos de figure.js) ou 3 (avatares): o último é sempre o de longe
        const last = h.bins.length - 1;
        const bin = h.bins[distance >= this.near ? last : last > 1 && distance < this.close ? 0 : last - 1];
        h.shape = bin.g;
        const { list } = bin;
        list.push(h.row);
        if (casts && bin !== h.bins[last]) {
            // quem projeta sombra fica no começo da lista
            list[list.length - 1] = list[bin.casters];
            list[bin.casters++] = h.row;
        }
    }

    end() {
        this.adorn?.end();
        for (const bins of this.kinds.values()) for (const bin of bins) {
            bin.rows.array.set(bin.list);
            bin.rows.needsUpdate = true;
            bin.g.instanceCount = bin.list.length;
            bin.mesh.visible = bin.list.length > 0;
            bin.mesh.castShadow = bin.casters > 0;
        }
        this.texture.needsUpdate = true;
    }
}
