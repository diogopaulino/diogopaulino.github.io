/**
 * Gente de verdade para a orla: avatares da Microsoft Rocketbox Avatar Library (MIT) já
 * convertidos para o esqueleto de 17 ossos do kit gfx/human — mesma ordem, mesmas posições
 * de repouso, frente = +Z, braços caídos. `poseHuman`, `stride`, `ride` (bike.js) e `pose` servem sem mudança.
 *
 * Arquivo `<id>.bin` ("GNT1"), lido com fetch + ArrayBuffer:
 *
 *   bytes 0–3   'GNT1'
 *   bytes 4–7   uint32 LE: tamanho N do cabeçalho JSON (múltiplo de 4)
 *   bytes 8…    JSON { id, ossos, bbox, topo, olhos, textura, normal?, alfa, lods: [...] }
 *   depois      os buffers; os deslocamentos de cada LOD contam a partir de 8 + N
 *
 * Por LOD: pos uint16×3 · uv uint16×2 · idx uint16×3 · nor int8×3 · osso uint8×2 · peso uint8.
 *
 *   posição  p = min + q·(max − min)/65535     (bbox comum aos três LODs, em metros)
 *   uv       u = q/65535                       (v para cima; textura com flipY padrão)
 *   normal   n = q/127
 *   pele     w_a = q/255, w_b = 1 − w_a        (dois ossos por vértice, índices do kit)
 *
 * A malha vem na escala do esqueleto (ombro a 1,425 m); `topo` é a altura do alto da cabeça
 * nessa escala. Para uma pessoa de altura h: escala = h / topo.
 *
 * LODs: 0 = malha original (~7–8 mil triângulos), 1 ≈ 2600 (multidão de perto), 2 ≈ 700 (de
 * longe, sem os cartões de cabelo). Uso: `loadAvatar` + `createAvatarHuman` para um SkinnedMesh
 * (visitante), ou `addCrowdKind` para entrar na multidão instanciada do crowd.js.
 */
import * as THREE from 'three';
import { BODY_FRAGMENT, BODY_TEXEL, BODY_VERTEX, CLOTH_TEXEL } from './corpo.js';
import { bareOf } from './pernas.js';
import { tattooAtlas } from './visual.js';

// ossos: [nome, pai, x, y, z] em repouso, iguais aos de gfx/human
export const BONES = [
    ['hips', -1, 0, 0.96, 0], ['spine', 0, 0, 1.08, 0], ['chest', 1, 0, 1.26, 0], ['neck', 2, 0, 1.47, 0.005], ['head', 3, 0, 1.55, 0.012],
    ['armL', 2, 0.188, 1.425, 0], ['foreL', 5, 0.2, 1.14, 0], ['handL', 6, 0.205, 0.885, 0.008],
    ['armR', 2, -0.188, 1.425, 0], ['foreR', 8, -0.2, 1.14, 0], ['handR', 9, -0.205, 0.885, 0.008],
    ['thighL', 0, 0.09, 0.915, 0], ['shinL', 11, 0.095, 0.5, 0.004], ['footL', 12, 0.095, 0.085, -0.008],
    ['thighR', 0, -0.09, 0.915, 0], ['shinR', 14, -0.095, 0.5, 0.004], ['footR', 15, -0.095, 0.085, -0.008]
];

const MAGIC = 0x31544e47; // 'GNT1'

/** Decodifica o ArrayBuffer de um `.bin` em { meta, lods: [BufferGeometry] }. */
export function parseAvatar(buffer) {
    const view = new DataView(buffer);
    if (view.getUint32(0, true) !== MAGIC) throw new Error('Avatar: arquivo não é GNT1');
    const size = view.getUint32(4, true);
    const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size)));
    const base = 8 + size;
    const [x0, y0, z0, x1, y1, z1] = meta.bbox;
    const min = [x0, y0, z0];
    const step = [(x1 - x0) / 65535, (y1 - y0) / 65535, (z1 - z0) / 65535];
    const lods = meta.lods.map((lod) => {
        const n = lod.vertices;
        const q = new Uint16Array(buffer, base + lod.pos, n * 3);
        const position = new Float32Array(n * 3);
        for (let i = 0; i < n * 3; i++) position[i] = min[i % 3] + q[i] * step[i % 3];
        const pair = new Uint8Array(buffer, base + lod.osso, n * 2);
        const mix = new Uint8Array(buffer, base + lod.peso, n);
        const skinIndex = new Uint8Array(n * 4);
        const skinWeight = new Uint8Array(n * 4);
        for (let i = 0; i < n; i++) {
            skinIndex[i * 4] = pair[i * 2];
            skinIndex[i * 4 + 1] = pair[i * 2 + 1];
            skinWeight[i * 4] = mix[i];
            skinWeight[i * 4 + 1] = 255 - mix[i];
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buffer.slice(base + lod.nor, base + lod.nor + n * 3)), 3, true));
        geometry.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buffer.slice(base + lod.uv, base + lod.uv + n * 4)), 2, true));
        geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
        geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4, true));
        geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer.slice(base + lod.idx, base + lod.idx + lod.triangulos * 6)), 1));
        // a pose muda; caixa e esfera folgadas evitam recálculo por quadro (como no kit)
        const top = Math.max(2, meta.cabelo + 0.2);
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.35);
        geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-0.9, 0, -0.9), new THREE.Vector3(0.9, top, 0.9));
        geometry.name = `${meta.id}:${meta.lods.indexOf(lod)}`;
        return geometry;
    });
    return { meta, lods };
}

async function loadTexture(url, srgb) {
    const texture = await new THREE.TextureLoader().loadAsync(url);
    texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = 4;
    return texture;
}

/**
 * Carrega um avatar.
 * @param {string} url endereço do `.bin`; as texturas ficam na mesma pasta
 * @param {{ normalMap?: boolean }} options `normalMap: false` dispensa o relevo (só o visitante tem)
 * @returns {Promise<{ lods: THREE.BufferGeometry[], map: THREE.Texture, normalMap: THREE.Texture|null, meta: object }>}
 */
export async function loadAvatar(url, { normalMap = true } = {}) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Avatar: ${url} respondeu ${response.status}`);
    const { meta, lods } = parseAvatar(await response.arrayBuffer());
    const at = (file) => new URL(file, new URL(url, location.href)).href;
    const [map, relief] = await Promise.all([
        loadTexture(at(meta.textura), true),
        normalMap && meta.normal ? loadTexture(at(meta.normal), false) : null
    ]);
    return { lods, map, normalMap: relief, meta };
}

/** Lista de avatares (`index.json`) com o endereço do `.bin` já resolvido em `url`. */
export async function loadAvatarIndex(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Avatar: ${url} respondeu ${response.status}`);
    const list = await response.json();
    return list.map((item) => ({ ...item, url: new URL(`${item.id}.bin`, new URL(url, location.href)).href }));
}

/** Material padrão do avatar: cor do atlas, relevo se houver, cabelo recortado pelo alfa. */
export function avatarMaterial(avatar, options = {}) {
    const material = new THREE.MeshStandardMaterial({
        map: avatar.map,
        normalMap: avatar.normalMap,
        roughness: 0.82,
        metalness: 0,
        envMapIntensity: 0.85,
        alphaTest: avatar.meta.alfa ? 0.42 : 0,
        ...options
    });
    material.name = `avatar:${avatar.meta.id}`;
    return material;
}

/**
 * Monta um SkinnedMesh sobre o esqueleto do kit. O retorno tem a forma do `createHuman`
 * de gfx/human ({ object, bones, height, headTop, hipsRest, opts }), então `poseHuman(h, …)`,
 * `stride`, `ride` e `pose` aceitam o resultado direto.
 * @param {object} avatar retorno de loadAvatar
 * @param {{ height?: number, lod?: number, material?: THREE.Material }} options altura em metros (padrão: a real do avatar)
 */
export function createAvatarHuman(avatar, { height = avatar.meta.alturaReal, lod = 0, material = avatarMaterial(avatar) } = {}) {
    const bones = BONES.map(([name]) => {
        const bone = new THREE.Bone();
        bone.name = name;
        return bone;
    });
    BONES.forEach(([, parent, x, y, z], i) => {
        if (parent < 0) bones[i].position.set(x, y, z);
        else {
            const p = BONES[parent];
            bones[i].position.set(x - p[2], y - p[3], z - p[4]);
            bones[parent].add(bones[i]);
        }
    });
    const mesh = new THREE.SkinnedMesh(avatar.lods[lod], material);
    mesh.add(bones[0]);
    mesh.bind(new THREE.Skeleton(bones));
    const scale = height / avatar.meta.topo;
    mesh.scale.setScalar(scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `avatar:${avatar.meta.id}`;
    return {
        object: mesh,
        bones: Object.fromEntries(bones.map((bone) => [bone.name, bone])),
        height,
        headTop: height,
        hipsRest: 0.96,
        eyes: { y: avatar.meta.olhos[0], z: avatar.meta.olhos[1] },
        opts: { height, avatar: avatar.meta.id, female: avatar.meta.sexo === 'f', child: avatar.meta.faixa === 'criança' },
        avatar
    };
}

/** Troca o nível de detalhe de um humano criado por createAvatarHuman (0 perto … 2 longe). */
export function setAvatarLod(human, lod) {
    const geometry = human.avatar.lods[Math.min(lod, human.avatar.lods.length - 1)];
    if (human.object.geometry !== geometry) human.object.geometry = geometry;
}

// As ilhas de UV duplicam alguns vértices. Quando o shader desloca o
// tecido e a pele por normais diferentes a manga se abre na costura.
// Só a multidão usa a versão soldada, feita uma vez por avatar e nível.
function seamNormals(out) {
    const { position: p, normal, aBareN } = out.attributes;
    const n = normal.clone();
    const same = new Map();
    for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        if (y < .1 || y > 1.46) continue;
        // Chave compacta das três coordenadas com tolerância de 0,05 mm.
        const key = Math.round(p.getX(i) * 20000) * 65536 ** 2 + Math.round(y * 20000) * 65536 + Math.round(p.getZ(i) * 20000);
        const first = same.get(key);
        if (first === undefined) same.set(key, i);
        else {
            n.copyAt(i, n, first);
            aBareN.copyAt(i, aBareN, first);
        }
    }
    out.setAttribute('normal', n);
}

/**
 * Geometria para a multidão instanciada (crowd.js): mesmos atributos que o shader de lá lê —
 * aBody = (peça, osso a, osso b, luz·200) e aMix = peso do osso a — mais normal e uv do atlas.
 */
export function crowdGeometry(geometry, info) {
    const { position, normal, uv, skinIndex, skinWeight } = geometry.attributes;
    const body = new Uint8Array(position.count * 4);
    const mix = new Uint8Array(position.count);
    for (let i = 0; i < position.count; i++) {
        body[i * 4 + 1] = skinIndex.array[i * 4];
        body[i * 4 + 2] = skinIndex.array[i * 4 + 1];
        body[i * 4 + 3] = 200;
        mix[i] = skinWeight.array[i * 4];
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', position);
    out.setAttribute('normal', normal);
    out.setAttribute('uv', uv);
    out.setAttribute('aBody', new THREE.BufferAttribute(body, 4));
    out.setAttribute('aMix', new THREE.BufferAttribute(mix, 1, true));
    if (info?.sexo) {
        for (const [name, attribute] of Object.entries(bareOf(geometry, info.sexo, info.faixa === 'criança'))) out.setAttribute(name, attribute);
        seamNormals(out);
    }
    out.setIndex(geometry.index);
    return out;
}

// mesma leitura de ossos do crowd.js: 17 ossos × 3 texels (linhas da matriz 3×4) por pessoa
const CROWD_PARS = /* glsl */ `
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
const CROWD_BONES = 'vec4 crowd0, crowd1, crowd2;\ncrowdBone(crowd0, crowd1, crowd2);';
const CROWD_NORMAL = `${CROWD_BONES}
vec3 bodyN = crowdNormal(position, normal);
vec3 objectNormal = normalize(vec3(dot(crowd0.xyz, bodyN), dot(crowd1.xyz, bodyN), dot(crowd2.xyz, bodyN)));`;
const CROWD_POSITION = `vec4 crowdRest = vec4(crowdBody(position, normal), 1.0);
vec3 transformed = vec3(dot(crowd0, crowdRest), dot(crowd1, crowdRest), dot(crowd2, crowdRest));`;

/**
 * Variação de roupa sem máscara. Só existem 17 corpos; para que dois iguais não pareçam
 * clones, cada pessoa gira o matiz das cores FRIAS da própria textura (jeans, camisetas
 * azuis, verdes, rosas, roxas) e leva um ganho de brilho. Pele, cabelo, couro e cáqui são
 * quentes (R ≥ G ≥ B) e ficam como estão:
 *   frio = smoothstep(0,08; 0,30; max(B − G, G − R) / (max(R, G, B) + 0,02))
 *   cor' = brilho · mix(cor, girarMatiz(cor, θ), frio)      giro no plano IQ do espaço YIQ
 * (cos θ, sen θ, brilho, tecido marcado) vêm do texel 51 da linha da pessoa na textura de ossos.
 */
const CROWD_TINT_TEXEL = BODY_TEXEL - 1;
const CROWD_TINT = /* glsl */ `
varying vec4 vAvatarTint;
vec3 avatarHue(vec3 c, vec2 cs) {
    const mat3 toYIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
    const mat3 toRGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
    vec3 yiq = toYIQ * c;
    yiq.yz = vec2(cs.x * yiq.y - cs.y * yiq.z, cs.y * yiq.y + cs.x * yiq.z);
    return max(toRGB * yiq, 0.0);
}`;

/**
 * Materiais do avatar para a multidão instanciada: cor do atlas no lugar da paleta, e o de
 * profundidade recortando o cabelo. `uniform` é { value: textura de ossos } (crowd.texture).
 */
let ink = null;
export function crowdAvatarMaterials(avatar, uniform) {
    const alphaTest = avatar.meta.alfa ? 0.42 : 0;
    const material = new THREE.MeshStandardMaterial({ map: avatar.map, roughness: 0.82, envMapIntensity: 0.85, alphaTest });
    material.name = `avatarCrowd:${avatar.meta.id}`;
    material.onBeforeCompile = (sh) => {
        sh.uniforms.uCrowd = uniform;
        sh.uniforms.uInk = { value: ink ||= tattooAtlas() };
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${CROWD_PARS}\n${BODY_VERTEX}\nvarying vec4 vAvatarTint;`)
            .replace('#include <beginnormal_vertex>', CROWD_NORMAL)
            .replace('#include <begin_vertex>', `${CROWD_POSITION}
                vAvatarTint = texelFetch(uCrowd, ivec2(${CROWD_TINT_TEXEL}, int(aRow + 0.5)), 0);`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\n${CROWD_TINT}\n${BODY_FRAGMENT}`)
            .replace('#include <map_fragment>', `#include <map_fragment>
                #ifdef USE_ALPHATEST
                // cabeça lisa ou de peruca: somem os fios do modelo (canto do atlas com alfa), menos os cílios
                if (vMapUv.x > 0.6235 && vMapUv.y < 0.439 && texelFetch(uCrowd, ivec2(${BODY_TEXEL + 5}, int(vRow + 0.5)), 0).a > 1.5
                    && (vRest.z < 0.05 || abs(vRest.x) > 0.056 || abs(vRest.y - 1.632) > 0.03)) discard;
                #endif
                {
                    vec3 c = dressBody(diffuseColor.rgb);
                    float cool = smoothstep(0.08, 0.3, max(c.b - c.g, c.g - c.r) / (max(c.r, max(c.g, c.b)) + 0.02));
                    diffuseColor.rgb = mix(c, avatarHue(c, vAvatarTint.xy), cool * step(texelFetch(uCrowd, ivec2(${BODY_TEXEL + 1}, int(vRow + 0.5)), 0).a, 0.01)) * vAvatarTint.z;
                    // Sem marca não há leitura adicional. A pequena ruptura é
                    // parte do pano, acompanha as dobras e não paira entre LODs.
                    if (vAvatarTint.w > 0.5) {
                        vec4 mark = texelFetch(uCrowd, ivec2(${CLOTH_TEXEL}, int(vRow + 0.5)), 0);
                        vec3 offset = vRest - mark.xyz;
                        float d2 = dot(offset, offset);
                        if (d2 < 0.0004 && (mark.w < 1.5 ? vPart.x : vPart.w) > 0.6) {
                            float d = sqrt(d2) + 0.0014 * sin(dot(offset, vec3(851.0, 906.0, 449.0)));
                            float hole = 1.0 - smoothstep(0.005, 0.01, d);
                            float edge = 1.0 - smoothstep(0.009, 0.015, d);
                            diffuseColor.rgb = mix(diffuseColor.rgb + edge * vec3(0.15, 0.13, 0.1), vec3(0.012), hole);
                        }
                    }
                }`);
    };
    material.customProgramCacheKey = () => 'avatarCrowd';
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: alphaTest ? avatar.map : null, alphaTest });
    depth.onBeforeCompile = (sh) => {
        sh.uniforms.uCrowd = uniform;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${CROWD_PARS}\n${BODY_VERTEX}`)
            .replace('#include <begin_vertex>', `${CROWD_BONES}\n${CROWD_POSITION}`);
    };
    depth.customProgramCacheKey = () => 'avatarCrowdDepth';
    return { material, depth };
}

/**
 * Registra o avatar como um tipo de corpo de uma `Crowd` (crowd.js), no mesmo molde de
 * `Crowd.kind()`: uma malha instanciada por nível, do mais perto ao mais longe — [0, 1, 2]
 * (rosto inteiro a menos de 7 m) ou [1, 2] nos aparelhos modestos. Depois é só
 * `crowd.add({ kind: name, height: crowdHeight(avatar, h), tint: [cos, sen, brilho] })`.
 */
export function addCrowdKind(crowd, name, avatar, lods = [1, 2]) {
    const { material, depth } = crowdAvatarMaterials(avatar, { value: crowd.texture });
    const bins = lods.map((lod, i) => {
        const src = crowdGeometry(avatar.lods[lod], avatar.info);
        const g = new THREE.InstancedBufferGeometry();
        g.index = src.index;
        for (const key of Object.keys(src.attributes)) g.setAttribute(key, src.attributes[key]);
        const rows = new THREE.InstancedBufferAttribute(new Float32Array(crowd.max), 1);
        rows.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aRow', rows);
        g.instanceCount = 0;
        const mesh = new THREE.Mesh(g, material);
        mesh.name = `${name}:${lod}`;
        mesh.customDepthMaterial = depth;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.castShadow = i < lods.length - 1;
        mesh.visible = false;
        const bin = { mesh, g, rows, list: [], casters: 0 };
        mesh.onBeforeShadow = () => { g.instanceCount = bin.casters; };
        mesh.onAfterShadow = () => { g.instanceCount = bin.list.length; };
        crowd.root.add(mesh);
        return bin;
    });
    crowd.kinds.set(name, bins);
    return bins;
}

/** Altura a passar em `crowd.add` (que divide por 1,75) para a pessoa medir `height` metros. */
export function crowdHeight(avatar, height = avatar.meta.alturaReal) {
    return height * 1.75 / avatar.meta.topo;
}
