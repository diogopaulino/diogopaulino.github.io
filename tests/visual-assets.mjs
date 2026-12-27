// Checagens locais de dependências glTF e decodificação real no Chrome.
// Use CHECK_IMAGES=1 node tests/playground-browser.mjs galeria
import { readdir, readFile, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { extname } from 'node:path';
const root = new URL('../labs/', import.meta.url);

async function inspectModel(file) {
    const bytes = await readFile(file);
    let gltf;
    if (file.pathname.endsWith('.glb')) {
        assert.equal(bytes.toString('ascii', 0, 4), 'glTF', file.pathname);
        assert.equal(bytes.readUInt32LE(4), 2);
        assert.equal(bytes.readUInt32LE(8), bytes.length);
        assert.equal(bytes.toString('ascii', 16, 20), 'JSON');
        gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    } else gltf = JSON.parse(bytes);
    for (const item of [...gltf.buffers ?? [], ...gltf.images ?? []]) {
        if (!item.uri || item.uri.startsWith('data:')) continue;
        const asset = new URL(item.uri, file);
        assert.ok(asset.href.startsWith(root.href), asset.href);
        const { size } = await stat(asset);
        assert.ok(size >= (item.byteLength || 1), asset.pathname);
    }
    for (const view of gltf.bufferViews ?? []) {
        assert.ok((view.byteOffset ?? 0) + view.byteLength <= gltf.buffers[view.buffer].byteLength, file.pathname);
    }
}

export async function checkAssets(evaluate) {
    const paths = (await readdir(root, { recursive: true })).sort();
    const images = paths.filter(p => /\.(png|webp|jpe?g|svg|avif)$/i.test(p));
    const models = paths.filter(p => /\.gl(?:b|tf)$/i.test(p));
    for (const path of paths.filter(p => /^shared\/assets\/models\/[^/]+\/textures\/[^/]+\.jpg$/.test(p))) {
        assert.ok(paths.includes(path.replace('/textures/', '/textures/512/')), `sem cópia de 512 px: ${path}`);
    }
    const skies = paths.filter(p => extname(p) === '.hdr');
    for (const path of models) await inspectModel(new URL(path, root));
    for (const path of skies) {
        const header = (await readFile(new URL(path, root))).toString('ascii', 0, 1024);
        assert.match(header, /-Y \d+ \+X \d+/, path);
    }

    // O lote curto evita reter todas as imagens descomprimidas do catálogo.
    let pixels = 0;
    for (let i = 0; i < images.length; i += 6) {
        const batch = images.slice(i, i + 6);
        const sizes = await evaluate(`Promise.all(${JSON.stringify(batch)}.map(async path => {
            const image = new Image();
            image.src = '/labs/' + path;
            try {
                await image.decode();
                return [image.naturalWidth, image.naturalHeight];
            } catch { return [0, 0]; }
        }))`);
        sizes.forEach(([w, h], j) => {
            const path = batch[j];
            assert.ok(w > 0 && h > 0, path);
            if (/^previews\/full\/.*\.jpg$/.test(path)) assert.deepEqual([w, h], [1280, 800], path);
            if (/^previews\/.*\.webp$/.test(path)) assert.deepEqual([w, h], path.endsWith('@2x.webp') ? [1024, 656] : [512, 328], path);
            if (path.startsWith('shared/assets/tex/')) {
                const n = path.includes('/512/') ? 512 : 1024;
                assert.deepEqual([w, h], [n, n], path);
            }
            if (/^shared\/assets\/models\/.*\/512\//.test(path)) assert.deepEqual([w, h], [512, 512], path);
            pixels += w * h;
        });
    }
    console.log({ imagens: images.length, modelos: models.length, ambientes: skies.length, pixels });
}
