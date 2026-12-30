/** Malhas faciais MakeHuman, tecidos escaneados e placas de armadura sobre o esqueleto do palco. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHero } from '../../shared/gfx/hero.js';

const asset = path => new URL(path, import.meta.url).href;
const gladiador = file => asset('../../gladiador/assets/' + file);
const quimera = file => asset('../../quimera/assets/' + file);
const loader = new GLTFLoader();
const maps = new THREE.TextureLoader();
const armor = new Map();
const armorRequests = new Map();
const clothMaterials = new WeakMap();
const bodies = new WeakMap();
const axes = new THREE.Vector3();
const transform = new THREE.Matrix4();
const normalMatrix = new THREE.Matrix3();
let face;
let textiles;
let common;

async function texture(url, color = false, repeat = 1) {
    const map = await maps.loadAsync(url);
    map.flipY = repeat !== 1;
    map.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.anisotropy = 4;
    if (repeat !== 1) {
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(repeat, repeat);
    }
    return map;
}

/** O olho do MakeHuman traz por cima uma córnea transparente, com UV no canto
 * vazio do atlas. Opaca, ela cobre a íris de preto; o brilho vem do verniz do material. */
function withoutCornea(geometry) {
    const { uv } = geometry.attributes;
    const { array } = geometry.index;
    const kept = [];
    for (let i = 0; i < array.length; i += 3) {
        if (uv.getX(array[i]) > .86 && uv.getY(array[i]) > .86) continue;
        kept.push(array[i], array[i + 1], array[i + 2]);
    }
    geometry.setIndex(kept);
    return geometry;
}

async function loadFace() {
    const [gltf, young, skin, softSkin, pores, eyes, lashes] = await Promise.all([
        loader.loadAsync(asset('../assets/elenco/rosto.glb')),
        loader.loadAsync(asset('../assets/elenco/jovens.glb')),
        texture(gladiador('pele.webp'), true),
        texture(asset('../assets/elenco/pele-jovem.webp'), true),
        texture(gladiador('pele_n.webp')),
        texture(gladiador('olho.webp'), true),
        texture(gladiador('cilios.webp'))
    ]);
    const head = ({ scene }, age, map, relief) => {
        const mesh = name => scene.getObjectByName(name + age).geometry;
        return { skin: mesh('pele'), eyes: withoutCornea(mesh('olhos')), lashes: mesh('cilios'), map, relief };
    };
    face = {
        adult: head(gltf, '', skin, .47),
        man: head(young, '-moco', softSkin, .16),
        woman: head(young, '-moca', softSkin, .13),
        pores,
        eyeMap: eyes,
        lashMaterial: new THREE.MeshStandardMaterial({
            alphaMap: lashes, alphaTest: .45, color: 0x332b24, roughness: .94, side: THREE.DoubleSide
        })
    };
}

async function loadTextiles() {
    const [wool, linen] = await Promise.all([
        texture(gladiador('wool_boucle/nor.webp'), false, 2.4),
        texture(gladiador('rough_linen/nor.webp'), false, 2.7)
    ]);
    textiles = { wool, linen };
}

/** Une as costuras de UV só para identificar as peças da armadura.
 * Cada peça conserva os vértices, UVs e bordas originais. */
function armorIslands(points, index) {
    const representatives = new Map();
    const parent = points.map((point, i) => {
        const key = point.toArray().map(n => Math.round(n * 5000)).join(',');
        if (!representatives.has(key)) representatives.set(key, i);
        return representatives.get(key);
    });
    const root = i => {
        while (parent[i] !== i) {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        return i;
    };
    for (let i = 0; i < index.count; i += 3) {
        const first = root(index.getX(i));
        parent[root(index.getX(i + 1))] = first;
        parent[root(index.getX(i + 2))] = first;
    }
    const ids = points.map((_, i) => root(i));
    const parts = new Map();
    for (let i = 0; i < points.length; i++) {
        const k = ids[i];
        if (!parts.has(k)) parts.set(k, { count: 0, box: new THREE.Box3() });
        const part = parts.get(k);
        part.count++;
        part.box.expandByPoint(points[i]);
    }
    return { ids, parts };
}

async function loadArmor(id) {
    const { scene } = await loader.loadAsync(quimera(id + '-body.glb'));
    scene.updateMatrixWorld(true);
    const group = new THREE.Group();
    scene.traverse(part => {
        if (!part.isMesh || part.material.transparent || !part.geometry.index) return;
        const source = part.geometry;
        const { position, normal, uv } = source.attributes;
        if (!uv || !normal) return;
        const points = Array.from({ length: position.count }, (_, i) =>
            new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld));
        const { ids, parts } = armorIslands(points, source.index);
        const torso = [...parts].find(([, { count, box }]) => count > 250
            && box.max.x - box.min.x > .3 && box.max.x - box.min.x < .54
            && box.max.y - box.min.y > .31 && box.min.y > 1.01 && box.max.y < 1.61
            && box.min.z < .04 && box.max.z > .15);
        if (!torso) return;
        const [torsoId, { box }] = torso;
        const centerX = id === 'knight' ? .033 : .012;
        const include = new Set([torsoId]);
        for (const [key, { count, box: detail }] of parts) {
            if (count > 20 && count < 400 && detail.min.z > .09 && box.containsBox(detail)) include.add(key);
        }
        const coords = [];
        const normals = [];
        const uvs = [];
        const triangles = [];
        const remapped = new Map();
        normalMatrix.getNormalMatrix(part.matrixWorld);
        for (let i = 0; i < source.index.count; i += 3) {
            if (!include.has(ids[source.index.getX(i)])) continue;
            // Quem usa a couraça usa capa: o dorso da placa ficaria por cima do pano.
            if (id === 'knight' && [0, 1, 2].every(j => points[source.index.getX(i + j)].z < -.02)) continue;
            for (let j = 0; j < 3; j++) {
                const index = source.index.getX(i + j);
                if (!remapped.has(index)) {
                    remapped.set(index, remapped.size);
                    const point = points[index];
                    coords.push(point.x - centerX, point.y - 1.26, point.z);
                    axes.fromBufferAttribute(normal, index).applyNormalMatrix(normalMatrix);
                    normals.push(axes.x, axes.y, axes.z);
                    uvs.push(uv.getX(index), uv.getY(index));
                }
                triangles.push(remapped.get(index));
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(triangles);
        const material = part.material.clone();
        // Na emissão do GLB vai a máscara de tintura do Quimera, não luz.
        material.emissiveMap = null;
        material.emissive.set(0);
        material.roughness = id === 'knight' ? .86 : .93;
        material.envMapIntensity = .8;
        material.metalness = id === 'knight' ? .75 : .42;
        material.color.multiplyScalar(id === 'knight' ? .79 : .59);
        if (id === 'knight') material.onBeforeCompile = shader => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
                '#include <map_fragment>\nfloat wornSteel = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));\n'
                + 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(wornSteel), .74);');
        };
        const plate = new THREE.Mesh(geometry, material);
        plate.castShadow = plate.receiveShadow = true;
        group.add(plate);
    });
    armor.set(id, group);
}

const youngTone = new THREE.Color(2.525, 6.528, 14.075);
const armoredScenes = new Set(['battle', 'vale', 'balin', 'mines', 'bridge', 'ambush', 'lurtz']);

/** Reaproveita os assets das primeiras fases. O palco ainda tem prazo próprio
 * para não bloquear quem joga numa conexão lenta. */
export function prepareCast(id) {
    if (!common) common = Promise.allSettled([loadFace(), loadTextiles()]);
    if (!armoredScenes.has(id)) return common;
    for (const kit of ['knight', 'viking']) {
        if (!armorRequests.has(kit)) armorRequests.set(kit, loadArmor(kit).catch(() => {}));
    }
    return Promise.all([common, ...armorRequests.values()]);
}

/** O relevo vem do tecido escaneado; a cor continua sendo a do figurino de cada personagem. */
function textileMaterial(base, kind) {
    let variants = clothMaterials.get(base);
    if (!variants) clothMaterials.set(base, variants = {});
    if (variants[kind]) return variants[kind];
    const material = base.clone();
    material.normalMap = textiles[kind];
    material.normalScale.setScalar(kind === 'wool' ? .89 : .73);
    material.onBeforeCompile = base.onBeforeCompile;
    material.customProgramCacheKey = base.customProgramCacheKey;
    return variants[kind] = material;
}

/** As sobrancelhas nasceram para o rosto antigo. Desce até o arco do rosto novo e encosta na pele. */
function seatBrows(source, hero, skin) {
    const { skeleton } = hero.mesh;
    const at = name => skeleton.bones.indexOf(hero.bones[name]);
    const brows = new Set([at('browL'), at('browR')]);
    const inverse = skeleton.boneInverses[at('head')];
    const back = transform.copy(inverse).invert();
    const { skinIndex, skinWeight } = source.attributes;
    const position = source.attributes.position.clone();
    const scale = hero.opts.P.head;
    const front = [];
    for (let i = 0; i < skin.count; i++) if (skin.getZ(i) > .055 * scale && skin.getY(i) > .05 * scale) front.push(i);
    for (let i = 0; i < position.count; i++) {
        if (skinWeight.getX(i) < .99 || !brows.has(skinIndex.getX(i))) continue;
        axes.fromBufferAttribute(position, i).applyMatrix4(inverse);
        axes.y -= .0095 * scale;
        let depth = 0;
        for (const j of front) {
            const away = Math.hypot(skin.getX(j) - axes.x, skin.getY(j) - axes.y) / scale;
            if (away < .0085) depth = Math.max(depth, skin.getZ(j) - away * .2 * scale);
        }
        if (depth) axes.z = depth + .0012 * scale;
        axes.applyMatrix4(back);
        position.setXYZ(i, axes.x, axes.y, axes.z);
    }
    return position;
}

/** Mantém a malha animada do figurino e exclui apenas a pele do rosto antigo.
 * Cabelo, barba, capuz, acessórios e o pescoço continuam no rig original. */
function withoutFace(hero, skinGeometry) {
    const source = hero.mesh.geometry;
    const original = bodies.get(source);
    if (original) return original;
    const skeleton = hero.mesh.skeleton;
    const head = skeleton.bones.indexOf(hero.bones.head);
    const joint = transform.copy(skeleton.boneInverses[head]).invert().elements;
    const bottom = joint[13] - .047 * hero.opts.P.head;
    const chin = joint[14] + .04 * hero.opts.P.head;
    const { position } = source.attributes;
    // No detalhe 1 o cabelo divide o material com a pele e precisa ficar.
    const kept = new Uint8Array(position.count);
    for (const [from, to] of source.userData.hair) kept.fill(1, from, to);
    const index = [];
    const trimmed = new THREE.BufferGeometry();
    for (const [key, attribute] of Object.entries(source.attributes)) trimmed.setAttribute(key, attribute);
    for (const { start, count, materialIndex } of source.groups) {
        const skin = hero.mesh.material[materialIndex].name.startsWith('gfxHero:skin');
        const offset = index.length;
        for (let i = start; i < start + count; i += 3) {
            const a = source.index.getX(i);
            const b = source.index.getX(i + 1);
            const c = source.index.getX(i + 2);
            if (skin && !kept[a]) {
                const low = Math.min(position.getY(a), position.getY(b), position.getY(c));
                const high = Math.max(position.getY(a), position.getY(b), position.getY(c));
                // Na frente, o triângulo que cruza o corte é resto do queixo antigo.
                if (low > bottom || (high > bottom && Math.max(position.getZ(a), position.getZ(b), position.getZ(c)) > chin)) continue;
            }
            index.push(a, b, c);
        }
        trimmed.addGroup(offset, index.length - offset, materialIndex);
    }
    trimmed.setIndex(index);
    trimmed.setAttribute('position', seatBrows(source, hero, skinGeometry.attributes.position));
    bodies.set(source, trimmed);
    return trimmed;
}

/** Mantém o UV de foto da malha anatômica. A cabeça inteira segue o rig. A malha
 * toda é deformada de forma contínua para variar mandíbula, testa e nariz. */
function expressionShape(geometry, hero) {
    const { F, P, species, sex } = hero.opts;
    const orc = ['goblin', 'orc', 'ogre'].includes(species);
    const width = F.jaw * (orc ? 1.17 : sex === 'f' ? .87 : 1);
    const cheek = orc ? 1.17 : (F.cheek + 2) / 3;
    const mouth = F.mouthW || 1;
    const depth = orc ? .88 : sex === 'f' ? .88 : .95;
    // Barbas de volume foram moldadas para o rosto antigo. O queixo recua para não atravessá-las.
    const tuck = ['full', 'long', 'braided'].includes(hero.opts.beard) ? .34 : 0;
    const scale = P.head;
    const whiskers = ['mustache', 'full', 'long', 'braided'].includes(hero.opts.beard);
    const longHair = !['short', 'buzz', 'bald', 'balding', 'curly', 'mohawk'].includes(hero.opts.hairStyle);
    const copy = geometry.clone();
    const p = copy.getAttribute('position');
    const smooth = THREE.MathUtils.smoothstep;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const jaw = (1 - smooth(y, .022, .094)) * smooth(y, -.059, -.01);
        const nose = smooth(z, .059, .129) * smooth(y, .019, .056) * (1 - smooth(y, .061, .099));
        const lips = smooth(z, .059, .113) * (1 - smooth(Math.abs(y - .019), .007, .027));
        const occiput = smooth(y, -.02, .03) * (1 - smooth(z, -.045, -.005));
        const scalp = Math.max(smooth(y, .098, .173), occiput);
        const cap = hero.opts.hairStyle === 'bald' ? 0 : scalp * .13 + (longHair ? occiput * .11 : 0);
        // A base do pescoço e a nuca entram na gola e no cabelo em vez de atravessá-los.
        const nape = 1 - .46 * (1 - smooth(y, -.05, .008)) * (1 - smooth(z, .02, .07));
        const side = longHair ? 1 - .1 * smooth(Math.abs(x), .045, .062) * (1 - smooth(y, .03, .06)) : 1;
        const upper = whiskers ? smooth(z, .06, .1) * smooth(y, .001, .009) * (1 - smooth(y, .019, .028)) * .0075 : 0;
        const crown = hero.opts.hairStyle === 'bald' ? 1 : 1 - .06 * smooth(y, .13, .18);
        const chin = nape * side * (1 - tuck * (1 - smooth(y, -.02, .014)) * smooth(z, -.01, .05));
        const headWidth = (cheek + (width - cheek) * jaw - cap) * chin;
        p.setXYZ(i, x * (headWidth + (mouth - 1) * lips * .4) * scale,
            (y * 1.055 * crown - .018) * scale, (z * (depth - cap * (z < 0 ? 1 : .72)) * chin - upper - (orc ? .022 * nose : 0)) * scale);
    }
    // Os vértices estão separados na emenda do UV. Preserve as normais lisas da malha-base.
    copy.computeBoundingSphere();
    return copy;
}

/** Elfos, hobbits e mulheres usam a cabeça jovem. Os demais ficam com o rosto maduro. */
function headFor({ species, sex, age }) {
    if (age === 'elder' || ['orc', 'ogre', 'goblin'].includes(species)) return face.adult;
    if (sex === 'f') return face.woman;
    return age === 'child' || species === 'elf' || species === 'hobbit' ? face.man : face.adult;
}

function addFace(hero, warpaint) {
    const { skin, species, eyeColor } = hero.opts;
    const head = headFor(hero.opts);
    const enemy = ['orc', 'ogre', 'goblin'].includes(species);
    // A foto da pele já tem cor. Dividir pela média do rosto leva parte do tom do corpo para ele.
    const tone = new THREE.Color(skin);
    const complexion = tone.clone().lerp(new THREE.Color(0xffffff), enemy ? .19 : .67)
        .lerp(tone.setRGB(tone.r / .386, tone.g / .141, tone.b / .065), .2);
    // A pele jovem é uniforme: dividir pela média dela iguala o rosto ao pescoço.
    if (head !== face.adult) complexion.lerp(tone.setHex(skin).multiply(youngTone), .36);
    const material = new THREE.MeshPhysicalMaterial({
        map: head.map, normalMap: face.pores, color: complexion, roughness: enemy ? .77 : .56, normalScale: new THREE.Vector2(head.relief, head.relief),
        sheen: .18, sheenColor: new THREE.Color(enemy ? 0x7f654c : 0xc08066),
        sheenRoughness: .58, envMapIntensity: .66
    });
    const eyeMaterial = new THREE.MeshPhysicalMaterial({
        map: face.eyeMap, color: 0xfff6ea, roughness: .23, clearcoat: .6, clearcoatRoughness: .14
    });
    // A foto traz íris castanha. A saturação separa a íris do branco e recebe a cor do personagem.
    const iris = { value: new THREE.Color(eyeColor) };
    eyeMaterial.onBeforeCompile = shader => {
        shader.uniforms.irisColor = iris;
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec3 irisColor;')
            .replace('#include <map_fragment>', `#include <map_fragment>
                float irisTop = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
                float irisMask = smoothstep(.55, .85, 1. - min(diffuseColor.g, diffuseColor.b) / max(irisTop, .003)) * smoothstep(.004, .03, irisTop);
                diffuseColor.rgb = mix(diffuseColor.rgb, irisColor * irisTop * 5.5, irisMask);`);
    };
    eyeMaterial.customProgramCacheKey = () => 'anel:iris';
    const skinGeometry = expressionShape(head.skin, hero);
    if (warpaint) {
        const { position, normal } = skinGeometry.attributes;
        const colors = new Float32Array(position.count * 3);
        for (let i = 0; i < position.count; i++) {
            const x = position.getX(i), y = position.getY(i);
            const angle = y + x * .63 - .066;
            const patch = Math.max(0, normal.getZ(i)) * (1 - THREE.MathUtils.smoothstep(Math.abs(angle), .014, .044));
            const grain = .84 + .16 * Math.sin(x * 361 - y * 551);
            colors.set([1 + patch * grain * .72, 1 + patch * grain * .99, 1 + patch * grain * 1.28], i * 3);
        }
        skinGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        material.vertexColors = true;
    }
    const meshes = [
        new THREE.Mesh(skinGeometry, material),
        new THREE.Mesh(expressionShape(head.eyes, hero), eyeMaterial),
        new THREE.Mesh(expressionShape(head.lashes, hero), face.lashMaterial)
    ];
    meshes[0].castShadow = meshes[0].receiveShadow = true;
    for (const part of meshes) hero.bones.head.add(part);
    hero.mesh.geometry = withoutFace(hero, skinGeometry);
    const dispose = hero.dispose;
    let released = false;
    const disposeFace = () => {
        if (released) return;
        released = true;
        for (const part of meshes) part.geometry.dispose();
        material.dispose();
        eyeMaterial.dispose();
    };
    hero.object.userData.disposeCast = disposeFace;
    hero.dispose = () => {
        disposeFace();
        dispose();
    };
}

export function createDetailedHero(options) {
    const { armorScan, warpaint, ...base } = options;
    const hero = createHero({ ...base, browMesh: true, detail: Math.max(1, base.detail ?? 2) });
    if (textiles) hero.mesh.material = hero.mesh.material.map(material => material.name === 'gfxHero:fabric:weave'
        ? textileMaterial(material, base.preset === 'wizard' || base.cape === 'long' ? 'wool' : 'linen') : material);
    if (face && base.skin !== 0x030303 && hero.opts.hat !== 'greathelm') addFace(hero, warpaint);
    const plate = armor.get(armorScan);
    if (plate) {
        const worn = plate.clone(true);
        const bulk = hero.opts.P.bulk;
        // A couraça fecha por cima da túnica. A correia do viking já nasce por fora do corpo.
        const [wide, deep] = armorScan === 'knight' ? [1.08, 1.12] : [.96, .97];
        worn.scale.set(hero.opts.P.shoulders * wide, hero.opts.P.torso * .98, Math.max(1, bulk) * deep);
        worn.position.z = .006 + Math.max(0, bulk - 1) * .036;
        hero.bones.chest.add(worn);
    }
    return hero;
}
