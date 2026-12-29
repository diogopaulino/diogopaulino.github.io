import * as THREE from 'three';
import { modelo, nivel } from './motor.js';

const DIR = '/labs/shared/assets/models/';
/**
 * Plantas e pedras fotoescaneadas (Poly Haven, CC0); sem arquivo, o tufo é de lâminas de capim finas e curvas. alt: altura em metros · dens: por metro quadrado · verde: só nasce onde a foto é verde
 * moita: quantas mudas formam um tufo · raio: largura do tufo · foto: quanto a cor vem do chão fotografado · dobra: quanto o vento e o pé vergam
 */
const TIPOS = {
    samambaia: { arq: 'fern_02', pecas: /_[abcd]$/, alt: .42, dens: .16, verde: 1, foto: .85, dobra: .6 },
    capim: { alt: .2, dens: 9, verde: 1, moita: 26, raio: .3, foto: 1, dobra: 1, max: 5200 },
    seco: { alt: .17, dens: 4, verde: 0, moita: 18, raio: .16, foto: 1, dobra: 1, max: 3000 },
    broto: { arq: 'shrub_03', pecas: /_[abcd]$/, alt: .3, dens: .2, verde: 1, foto: .8, dobra: .8 },
    flor: { arq: 'flower_empodium', pecas: /_[abcde]_LOD0$/, alt: .24, dens: .12, verde: 1, foto: .35, dobra: .8 },
    pedra: { arq: 'rock_09', pecas: /LOD0$/, alt: .07, dens: .5, verde: 0, foto: .75, dobra: 0, max: 2600 },
};
const sorte = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

/** Tufo de lâminas: cada uma nasce em pé, afina e se curva para fora. */
function tufo(t, r) {
    const p = [], n = [], uv = [], ix = [], raio = t.raio / t.alt;
    for (let i = 0; i < t.moita; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * raio, x = Math.cos(a) * d, z = Math.sin(a) * d, g = r() * 6.283, h = .45 + r() * .55, l = .024 + r() * .022, c = (.12 + r() * .55) * h, cx = Math.cos(g), cz = Math.sin(g), b = p.length / 3;
        for (const [k, w] of [[0, .8], [.4, 1], [.75, .62]]) for (const s of [-1, 1]) { const f = c * k * k; p.push(x + cx * f - cz * l * w * s, h * k * (1 - .16 * k), z + cz * f + cx * l * w * s); n.push(cx, .55, cz); uv.push(.5, .5); }
        p.push(x + cx * c, h * .84, z + cz * c); n.push(cx, .55, cz); uv.push(.5, .5); ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4, b + 4, b + 5, b + 6);
    }
    const q = new THREE.BufferGeometry(); [['position', p, 3], ['normal', n, 3], ['uv', uv, 2]].forEach(([m, v, k]) => q.setAttribute(m, new THREE.Float32BufferAttribute(v, k))); q.setIndex(ix); return q;
}
let branca; const lisa = () => { if (!branca) { branca = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); branca.needsUpdate = true; } return { map: branca }; };

/** Geometrias de um arquivo, com a base em y = 0 e altura 1, já nas moitas. */
async function mudas(t) {
    if (!t.arq) { const r = sorte(7); return [lisa(), [0, 1, 2].map(() => tufo(t, r))]; }
    const g = await modelo(`${DIR}${t.arq}/${t.arq}.gltf`), gs = []; let mat; g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => { if (!o.isMesh || !t.pecas.test(o.name)) return; mat = o.material; const q = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) q.setAttribute(n, o.geometry.attributes[n].clone()); q.setIndex(o.geometry.index.clone()); q.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(o.getWorldQuaternion(new THREE.Quaternion()))); q.computeBoundingBox(); const b = q.boundingBox, c = b.getCenter(new THREE.Vector3()); q.translate(-c.x, -b.min.y, -c.z); q.userData.alt = b.max.y - b.min.y; gs.push(q); });
    const H = Math.max(...gs.map((q) => q.userData.alt)); gs.forEach((q) => q.scale(1 / H, 1 / H, 1 / H)); return [mat, gs];
}

/**
 * Tapete de vegetação que acompanha o animal: cada muda tem lugar fixo no mundo e reaparece do outro lado quando fica para trás.
 * A cor sai da própria foto do cenário, o vento balança, o pé amassa e o tapete termina onde o desfoque da lente começa.
 */
export class Relva {
    constructor(cen) { this.cen = cen; this.g = new THREE.Group(); this.u = { centro: { value: new THREE.Vector2() }, t: { value: 0 }, pes: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 9, 0)) }, raioPe: { value: 1 } }; }

    /** @param lado largura do tapete em metros; @param esc aumento das plantas para acompanhar o porte do animal. */
    async planta(nomes, lado, esc) {
        const { cen, u } = this;
        await Promise.all(nomes.map(async (n, k) => {
            const t = TIPOS[n], [mb, gs] = await mudas(t), total = Math.min(t.dens * lado * lado / (esc * esc), t.max || 4200) * (nivel.leve ? .45 : 1), r = sorte(31 + k * 97), mat = this.material(mb, t, lado);
            for (const g of gs) {
                const N = Math.ceil(total / gs.length), q = new THREE.InstancedBufferGeometry(), a = new Float32Array(N * 4); q.index = g.index; for (const m of ['position', 'normal', 'uv']) q.setAttribute(m, g.attributes[m]);
                for (let i = 0; i < N; i++) a.set([r() * lado, r() * lado, r() * 6.283, t.alt * esc * (.55 + r() * .9)], i * 4); q.setAttribute('muda', new THREE.InstancedBufferAttribute(a, 4)); q.instanceCount = N;
                const m = new THREE.Mesh(q, mat); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1; this.g.add(m);
            }
        })); return this;
    }

    material(mb, t, lado) {
        const m = new THREE.ShadowMaterial({ side: THREE.DoubleSide, transparent: false, toneMapped: false }), { cen } = this;
        m.customProgramCacheKey = () => `relva${t.verde}${t.dobra}${t.foto}`;
        m.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, this.u, { mapa: cen.u.mapa, giro: cen.u.giro, ganho: cen.u.ganho, foco: cen.u.foco, lente: cen.u.lente, focal: cen.u.focal, folha: { value: mb.map }, luz: cen.u.luzSolo, altC: { value: cen.h }, lado: { value: lado } });
            s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
                attribute vec4 muda; varying vec2 vU; varying vec3 vCor, vNo; varying float vAlt; uniform vec2 centro; uniform float t, lado, altC, giro, ganho, foco, lente, focal, raioPe; uniform vec3 pes[4]; uniform sampler2D mapa;
                vec3 fotoChao(vec2 p, float lod){ vec3 d = normalize(vec3(p.x, -altC, p.y)); return textureLod(mapa, vec2(fract(atan(d.z, d.x) / 6.28318530718 + .5 + giro), acos(d.y) / 3.14159265359), lod).rgb * ganho; }`)
                .replace('#include <beginnormal_vertex>', 'float gc = cos(muda.z), gs = sin(muda.z); mat3 gira = mat3(gc, 0., -gs, 0., 1., 0., gs, 0., gc); vec3 objectNormal = gira * normal;')
                .replace('#include <begin_vertex>', `
                vec2 q = centro + mod(muda.xy - centro + .5 * lado, lado) - .5 * lado; vec3 cc = fotoChao(q, 4.5); vec3 cm = fotoChao(q, 6.); vCor = fotoChao(q, 2.5); vCor *= clamp(dot(vCor, vec3(.3, .6, .1)), .62 * dot(cm, vec3(.3, .6, .1)), 9.) / max(dot(vCor, vec3(.3, .6, .1)), .004); vCor = mix(vCor, cm, .25) * (.82 + .36 * fract(muda.z * 7.3));
                float dc = distance(vec3(q.x, 0., q.y), cameraPosition), coc = lente * abs(1. / foco - 1. / max(dc, .3)) * focal;
                float viva = smoothstep(1., .72, length(q - centro) / (.5 * lado)) * (1. - smoothstep(2.4, 6.5, coc)) * smoothstep(.12, .3, dc / foco);
                ${t.verde ? 'viva *= smoothstep(.0, .22, (cc.g - max(cc.r * .96, cc.b)) / max(cc.g, .02) + .06);' : ''}
                vec3 transformed = gira * position * muda.w; float k = position.y * position.y * ${t.dobra.toFixed(2)};
                transformed.xz += vec2(sin(t * 1.3 + q.x * .6 + q.y * .3), cos(t * 1.1 + q.y * .7)) * k * muda.w * .10 + vec2(sin(t * 4.1 + q.x * 3.), cos(t * 3.7 + q.y * 3.)) * k * muda.w * .025;
                for (int i = 0; i < 4; i++) { vec2 e = q - pes[i].xz; float l = length(e), f = (1. - smoothstep(.55, 1.25, l / raioPe)) * (1. - smoothstep(.02, .35, pes[i].y / raioPe)) * ${t.dobra > 0 ? '1.' : '0.'}; transformed.y *= 1. - .86 * f; transformed.xz += e / max(l, .01) * f * position.y * muda.w * .9; }
                transformed *= viva; transformed.xz += q; vU = uv; vAlt = position.y; vNo = objectNormal;`);
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; varying vec3 vCor, vNo; varying float vAlt; uniform sampler2D folha; uniform vec3 luz;')
                .replace(/gl_FragColor = vec4\( color, opacity[^;]*;/, `vec4 f = texture2D(folha, vU); ${mb.alphaTest > 0 || mb.transparent ? 'if (f.a < .45) discard;' : ''}
                    vec3 media = max(textureLod(folha, vU, 12.).rgb, .02), n = normalize(vNo); if (!gl_FrontFacing) n = -n; float somb = getShadowMask(), lum = dot(vCor, vec3(.3, .6, .1));
                    float dif = mix(.72, 1.3, ${t.dobra > 0 ? 'abs(dot(n, luz)) * .6 + .4 * n.y * n.y' : 'max(dot(n, luz), 0.)'}), pe = ${t.dobra > 0 ? 'mix(.62, 1.22, smoothstep(0., .8, vAlt))' : 'mix(.6, 1.1, smoothstep(0., .5, vAlt))'};
                    vec3 c = mix(f.rgb / media * lum * mix(vec3(1.), media / max(dot(media, vec3(.3, .6, .1)), .02), .75), clamp(f.rgb / media, .3, 2.2) * vCor, ${t.foto.toFixed(2)});
                    gl_FragColor = vec4(c * dif * pe * mix(.5, 1., somb), 1.);`)
                .replace('#include <tonemapping_fragment>', '');
        };
        return m;
    }

    /** @param pes posições dos pés no mundo, com a altura acima do chão. */
    quadro(dt, x, z, pes) { const { u } = this; u.t.value += dt; u.centro.value.set(x, z); pes?.forEach((p, i) => u.pes.value[i].copy(p)); }
}
