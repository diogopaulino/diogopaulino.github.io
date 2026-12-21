/* Adereços originais em tests/blender/aventuras.py. Os objetos se repetem
   em recargas de capítulos, mantendo malhas e texturas compartilhadas. */
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const models = new Map();
export async function storyProp(url) {
    if (!models.has(url.href)) {
        // Um adereço indisponível não deve prender a tela de abertura.
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6500);
        const task = fetch(url, { signal: controller.signal }).then(response => {
            if (!response.ok) throw new Error(response.statusText);
            return response.arrayBuffer();
        }).then(buffer => new GLTFLoader().parseAsync(buffer, new URL('.', url).href)).then(({ scene }) => {
            scene.traverse(node => {
                if (node.isMesh) node.receiveShadow = true;
            });
            return scene;
        }).catch(() => {
            models.delete(url.href);
            return null; // só decorativo, sem colisão invisível se a rede falhar
        }).finally(() => clearTimeout(timer));
        models.set(url.href, task);
    }
    return (await models.get(url.href))?.clone() ?? null;
}
