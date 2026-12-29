/** Via Cássia · carregamento das texturas do lab, com versão leve no celular. */
import * as THREE from 'three';

const BASE = new URL('../assets/', import.meta.url).href;
const VERSAO = '1';
const cache = new Map();
let anis = 4;
let leve = false;

export function preparaTexturas(renderer, tier) {
    anis = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    leve = tier === 'low';
}

export const url = nome => `${BASE}${nome}?v=${VERSAO}`;

export function textura(nome, { srgb = false, repete = true } = {}) {
    if (!cache.has(nome)) {
        const t = new THREE.TextureLoader().load(url(nome), undefined, undefined, () => console.warn(`via-cassia: textura indisponível (${nome})`));
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = anis;
        if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        cache.set(nome, t);
    }
    return cache.get(nome);
}

const PEQUENAS = new Set(['rough_linen', 'wool_boucle']);

/** Cor, normal e arm (oclusão, aspereza, metal) de um conjunto ladrilhável. */
export function conjunto(nome) {
    const pasta = leve && !PEQUENAS.has(nome) ? `${nome}/512` : nome;
    return { map: textura(`${pasta}/diff.webp`, { srgb: true }), normalMap: textura(`${pasta}/nor.webp`), arm: textura(`${pasta}/arm.webp`) };
}

/** Atlas com 4 × 2 plantas; no celular usa a metade da resolução. */
export const atlasPlantas = () => textura(leve ? 'plantas_512.webp' : 'plantas.webp', { srgb: true, repete: false });

export const carregadas = () => new Promise(resolve => {
    if (!cache.size) resolve();
    const espera = setInterval(() => {
        if ([...cache.values()].every(t => t.image)) {
            clearInterval(espera);
            resolve();
        }
    }, 60);
    setTimeout(() => { clearInterval(espera); resolve(); }, 20000);
});
