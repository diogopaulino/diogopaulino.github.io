/**
 * Mapas sob demanda. A decodificação sai da thread principal
 * (createImageBitmap) e a imagem já chega no tamanho que o aparelho comporta.
 */
import * as THREE from 'three';

const DECODE = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const url = (file) => new URL('../assets/' + file, import.meta.url).href;
const pending = new Map();

function download(file) {
    if (!pending.has(file)) {
        pending.set(file, fetch(url(file)).then((r) => {
            if (!r.ok) throw new Error(file + ': HTTP ' + r.status);
            return r;
        }).catch((error) => {
            pending.delete(file); // permite tentar de novo no próximo foco
            throw error;
        }));
    }
    return pending.get(file).then((r) => r.clone());
}

function wrap(image, { gray = false, color = true, mipmaps = true, anisotropy = 1 } = {}) {
    const map = new THREE.Texture(image);
    if (gray) map.format = THREE.RedFormat;
    map.colorSpace = color && !gray ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.flipY = false;
    map.wrapS = THREE.RepeatWrapping;
    map.generateMipmaps = mipmaps;
    map.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    map.anisotropy = anisotropy;
    map.unpackAlignment = 1;
    map.needsUpdate = true;
    return map;
}

export async function loadMap(file, options = {}) {
    const blob = await (await download(file)).blob();
    let image = await createImageBitmap(blob, DECODE);
    if (options.limit && image.width > options.limit) {
        const scale = options.limit / image.width;
        const resized = await createImageBitmap(blob, {
            ...DECODE, resizeWidth: options.limit, resizeHeight: Math.round(image.height * scale), resizeQuality: 'high'
        });
        image.close();
        image = resized;
    }
    return wrap(image, options);
}

/** Corta o atlas de miniaturas, usado enquanto o mapa grande não chega. */
export async function loadAtlas(file, names) {
    const blob = await (await download(file)).blob();
    const images = await Promise.all(names.map((_, i) => createImageBitmap(blob, (i % 3) * 256, Math.floor(i / 3) * 128, 256, 128, DECODE)));
    return new Map(names.map((name, i) => [name, wrap(images[i])]));
}

export async function loadBinary(file) {
    return (await download(file)).arrayBuffer();
}

export function pixel(r, g, b, a = 255) {
    const map = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
    map.needsUpdate = true;
    return map;
}

/** Perfil radial dos anéis finos de Urano, a partir dos raios medidos (km). */
export function bandTexture({ bands, span, color }, km) {
    const n = 2048, data = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
        const r = (span[0] + (span[1] - span[0]) * (i + 0.5) / n) * km;
        let a = 0;
        for (const [at, depth] of bands) a += depth * Math.exp(-(((r - at) / 42) ** 2));
        data.set([color[0] * 255, color[1] * 255, color[2] * 255, Math.min(1, a) * 255], i * 4);
    }
    const map = new THREE.DataTexture(data, n, 1);
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
}
