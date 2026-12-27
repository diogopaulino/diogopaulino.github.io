/**
 * Esculturas da orla: malhas de verdade (assets/esculturas, formato GNT1 de avatars.js) com relevo
 * e pátina, fundidas em bronze, granito ou pintadas. Como foram feitas: assets/gente/conversor
 * (estatuas.py e livres.py); autores e licenças em CREDITOS.md.
 *
 *   cor final = cor do acabamento · pátina      (pátina = luminância ÷ média local: vinco escuro, saliência polida)
 *
 * Cada setor pede as suas com `statue`; o arquivo só desce quando o setor é montado, fica em
 * cache e a malha entra quando chega. A malha cheia vale até NEAR metros; dali em diante, a leve.
 */
import * as THREE from 'three';
import { parseAvatar } from './avatars.js';
import { WASH_GLSL } from './batch.js';
import { night } from './lights.js';
import { LAND_Y } from './config.js';

const NEAR = 38;
const FAR = 420;
const FOLDER = new URL('../assets/esculturas/', import.meta.url);

/** Acabamentos: cor, rugosidade e metal. O bronze da orla é fosco, esverdeado pela maresia. */
export const FINISH = {
    bronze: { color: 0xa29778, roughness: 0.5, metalness: 0.3 },
    escuro: { color: 0x7b7f7c, roughness: 0.46, metalness: 0.35 },
    granito: { color: 0xc9c4b6, roughness: 0.82, metalness: 0 },
    branco: { color: 0xf3efe5, roughness: 0.7, metalness: 0 },
    pedra: { color: 0xcfc4b0, roughness: 0.85, metalness: 0 },
    cobre: { color: 0x7a4a34, roughness: 0.42, metalness: 0.35 },
    verdete: { color: 0x8fa596, roughness: 0.6, metalness: 0.25 },
    esmalte: { color: 0xffffff, roughness: 0.42, metalness: 0 },
    natural: { color: 0xffffff, roughness: 0.62, metalness: 0.15 }
};

const files = new Map();
const materials = new Map();
const loader = new THREE.TextureLoader();

const texture = async (name, srgb) => {
    const map = await loader.loadAsync(new URL(name, FOLDER).href);
    map.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.anisotropy = 8;
    return map;
};

function load(id) {
    if (!files.has(id)) {
        files.set(id, (async () => {
            const response = await fetch(new URL(`${id}.bin`, FOLDER));
            if (!response.ok) throw new Error(`${id}.bin respondeu ${response.status}`);
            const { meta, lods } = parseAvatar(await response.arrayBuffer());
            for (const g of lods) {
                g.deleteAttribute('skinIndex');
                g.deleteAttribute('skinWeight');
                g.computeBoundingBox();
                g.computeBoundingSphere();
            }
            const [map, normalMap] = await Promise.all([texture(meta.textura, true), meta.normal ? texture(meta.normal, false) : null]);
            return { meta, lods, map, normalMap };
        })());
    }
    return files.get(id);
}

function material(id, file, finish, tinted) {
    const key = `${id}:${finish}:${tinted}`;
    if (materials.has(key)) return materials.get(key);
    const m = new THREE.MeshStandardMaterial({ ...FINISH[finish], map: file.map, normalMap: file.normalMap, side: THREE.DoubleSide, envMapIntensity: 1.1 });
    if (tinted) m.color.set(0xffffff);
    m.name = `escultura:${key}`;
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = night;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWash;')
            .replace('#include <project_vertex>', `#include <project_vertex>
                vec4 washAt = vec4(transformed, 1.0);
                #ifdef USE_INSTANCING
                    washAt = instanceMatrix * washAt;
                #endif
                vWash = vec2((modelMatrix * washAt).y - ${LAND_Y.toFixed(2)}, normal.y);`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying vec2 vWash;\n${WASH_GLSL}`)
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.8 * orlaWash(vWash.x, vWash.y);');
    };
    m.customProgramCacheKey = () => 'escultura';
    materials.set(key, m);
    return m;
}

/**
 * Põe a escultura `id` em cada matriz (referencial real, metros).
 * @param {{ root: THREE.Group }} site canteiro do setor
 * @param {THREE.Matrix4|THREE.Matrix4[]} places
 * @param {{ finish?: string, colors?: number[], cast?: boolean }} options `colors` pinta cada cópia
 */
export function statue(site, id, places, { finish = 'bronze', colors = null, cast = true } = {}) {
    const list = Array.isArray(places) ? places : [places];
    const at = new THREE.Vector3().setFromMatrixPosition(list[0]);
    const lod = new THREE.LOD();
    lod.name = `escultura:${id}`;
    lod.position.copy(at);
    site.root.add(lod);
    const local = list.map((m) => m.clone().setPosition(new THREE.Vector3().setFromMatrixPosition(m).sub(at)));
    load(id).then((file) => {
        if (!lod.parent) return;
        const mat = material(id, file, finish, !!colors);
        file.lods.forEach((geometry, k) => {
            const mesh = new THREE.InstancedMesh(geometry, mat, local.length);
            local.forEach((m, i) => {
                mesh.setMatrixAt(i, m);
                if (colors) mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]));
            });
            mesh.computeBoundingSphere();
            mesh.castShadow = cast && k === 0;
            mesh.receiveShadow = true;
            mesh.userData.sharedGeometry = true;
            lod.addLevel(mesh, k ? NEAR : 0, 0.08);
        });
        lod.addLevel(new THREE.Object3D(), FAR, 0.05);
        lod.updateMatrixWorld(true);
    }).catch((error) => console.warn('Orla: escultura', error.message));
}

/** Matriz da escultura no referencial da obra `f`: posição local, escala e giro (rad). */
export function spot(f, x, y, z, scale = 1, ry = 0) {
    return f.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(scale, scale, scale)));
}
