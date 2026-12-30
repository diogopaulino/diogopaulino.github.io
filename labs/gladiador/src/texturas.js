/** Gladiador · carregamento das texturas do lab, com versão leve no celular. */
import * as THREE from 'three';

const BASE = new URL('../assets/', import.meta.url).href;
const VERSAO = '1';
const loader = new THREE.ImageLoader();
const cache = new Map();
const imagens = new Map();
const pedidos = new WeakMap();
const coresTerra = {
    farm_soil: '#6d4b34', withered_grass: '#7f7049', stony_dirt_path: '#897b68',
    basalto: '#433c37', rock_boulder_dry: '#79756d', rock_wall_10: '#82796f', roof_09: '#774d39'
};
let anis = 4;
let leve = false;

export function preparaTexturas(renderer, tier) {
    leve = tier === 'low';
    anis = Math.min(leve ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
}

export const url = nome => `${BASE}${nome}?v=${nome === 'fios.webp' ? '2' : VERSAO}`;

function imagemInicial(nome) {
    let cor = coresTerra[nome.split('/')[0]] || '#b4a590';
    if (nome.endsWith('/nor.webp') || nome.endsWith('_n.webp')) cor = '#8080ff';
    else if (nome.endsWith('/arm.webp')) cor = '#ffc800';
    else if (nome.startsWith('plantas') || nome.startsWith('fios') || nome === 'cilios.webp') cor = 'transparent';
    else if (nome === 'pele.webp') cor = '#b58564';
    else if (nome === 'olho.webp') cor = '#786c64';
    if (!imagens.has(cor)) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 4;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = cor;
        ctx.fillRect(0, 0, 4, 4);
        imagens.set(cor, canvas);
    }
    return imagens.get(cor);
}

export function textura(nome, { srgb = false, repete = true } = {}) {
    if (!cache.has(nome)) {
        const t = new THREE.CanvasTexture(imagemInicial(nome));
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = anis;
        if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        cache.set(nome, t);
        pedidos.set(t, new Promise(resolve => {
            loader.load(url(nome), image => {
                // Recria o armazenamento da GPU. O tamanho do atlas real difere do provisório.
                t.dispose();
                t.image = image;
                t.needsUpdate = true;
                resolve(true);
            }, undefined, () => {
                console.warn(`gladiador: textura indisponível (${nome})`);
                resolve(false);
            });
        }));
    }
    return cache.get(nome);
}

/** A imagem é compartilhada, mas cada transformação UV tem sua versão de upload. */
export function repeteTextura(t, repeticoes) {
    const copia = t.clone();
    copia.repeat.set(repeticoes, repeticoes);
    copia.wrapS = copia.wrapT = THREE.RepeatWrapping;
    pedidos.get(t)?.then(carregou => {
        if (!carregou) return;
        copia.dispose();
        copia.needsUpdate = true;
    });
    return copia;
}

const PEQUENAS = new Set(['rough_linen', 'wool_boucle', 'basalto']);

/** Cor, normal e arm (oclusão, aspereza, metal) de um conjunto ladrilhável. */
export function conjunto(nome) {
    const pasta = leve && !PEQUENAS.has(nome) ? `${nome}/512` : nome;
    return { map: textura(`${pasta}/diff.webp`, { srgb: true }), normalMap: textura(`${pasta}/nor.webp`), arm: textura(`${pasta}/arm.webp`) };
}

/** Atlas com 4 × 2 plantas; no celular usa a metade da resolução. */
export const atlasPlantas = () => textura(leve ? 'plantas_512.webp' : 'plantas.webp', { srgb: true, repete: false });
