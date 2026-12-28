// Verifica o pós em WebGL 2 real, inclusive os perfis que a seleção automática
// não usa no SwiftShader. CHECK_RENDER=1 node tests/playground-browser.mjs galeria
export async function checkRender() {
    const map = document.createElement('script');
    map.type = 'importmap';
    const base = '/labs/shared/vendor/three-0.185.1/';
    map.textContent = JSON.stringify({ imports: {
        three: base + 'build/three.module.min.js', 'three/addons/': base + 'examples/jsm/'
    } });
    document.head.append(map);
    const T = await import('three');
    const { createPipeline } = await import('/labs/shared/gfx/post.js');
    const { createSky } = await import('/labs/shared/gfx/sky.js');
    const renderer = new T.WebGLRenderer();
    renderer.info.autoReset = false;
    const gl = renderer.getContext();
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(60, 1.6, 0.1, 1000);
    const block = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ color: 0xed6911 }));
    scene.add(block);
    const sky = createSky({ renderer, scene, generateEnvironment: false });
    sky.setHour(11);
    sky.flush();
    camera.position.copy(sky.lightDir).multiplyScalar(-2);
    camera.lookAt(0, 0, 0);
    const results = [];
    const pixel = new Uint8Array(4);
    for (const tier of ['low', 'medium', 'high']) {
        const pipeline = createPipeline(renderer, { tier, sky });
        for (const enabled of [true, false]) {
            const width = enabled ? 160 : 128;
            const height = enabled ? 100 : 80;
            renderer.setSize(width, height);
            pipeline.setSize();
            if (!enabled) Object.assign(pipeline.params, { bloom: 0, ao: 0, rays: 0, fogMax: 0 });
            renderer.info.reset();
            pipeline.render(scene, camera);
            gl.readPixels(width / 2, height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            const error = gl.getError();
            if (error || pixel[0] < 70 || pixel[0] <= pixel[2]) {
                throw Error(`Pós ${tier} (${enabled}): pixel ${pixel}, erro WebGL ${error}`);
            }
            // Caixa e céu são os dois desenhos da cena.
            const passes = renderer.info.render.calls - 2;
            if (passes !== (enabled ? { low: 5, medium: 12, high: 14 }[tier] : 1)) {
                throw Error(`Passagens inesperadas no perfil ${tier}: ${passes}`);
            }
            results.push([tier, enabled, passes]);
        }
        pipeline.dispose();
    }
    sky.dispose();
    block.material.dispose();
    block.geometry.dispose();
    const traffic = await checkTraffic(T, renderer);
    renderer.dispose();
    return { passes: results, traffic, characters: await checkCharacters() };
}

// As variantes são medidas uma por vez. Some só a malha principal, sem
// materiais, olhos avulsos e texturas. Inclua os índices na conta.
async function checkCharacters() {
    const { createHero, HERO_PRESETS } = await import('/labs/shared/gfx/hero.js');
    const { createCreature, CREATURE_NAMES } = await import('/labs/shared/gfx/creature.js');
    const { createHuman } = await import('/labs/shared/gfx/human.js');
    const stats = { variants: 0, bytes: 0, triangles: 0 };
    function inspect(model) {
        const mesh = model.mesh || model.object;
        const { attributes, index } = mesh.geometry;
        stats.variants++;
        stats.bytes += index.array.byteLength;
        for (const attr of Object.values(attributes)) stats.bytes += attr.array.byteLength;
        stats.triangles += index.count / 3;
        const { skinIndex, skinWeight } = attributes;
        for (let i = 0; i < skinIndex.count; i++) {
            let total = 0;
            for (let j = 0; j < 4; j++) {
                if (skinIndex.getComponent(i, j) >= mesh.skeleton.bones.length) throw Error('Índice de osso inválido');
                total += skinWeight.getComponent(i, j);
            }
            if (!(Math.abs(total - 1) < 1e-6)) throw Error('Peso de vértice inválido');
        }
        model.dispose?.();
    }
    for (const detail of [0, 1, 2]) {
        for (const preset of Object.keys(HERO_PRESETS)) inspect(createHero({ preset, detail }));
        for (const name of CREATURE_NAMES()) inspect(createCreature(name, { detail }));
        inspect(createHuman({ detail }));
    }
    return stats;
}

async function checkTraffic(T, renderer) {
    const src = '/labs/neon-rider/src/';
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { Cars, Decals, Glows, readKit } = await import(src + 'actors.js?v=30');
    const { Course } = await import(src + 'course.js?v=30');
    const { Traffic } = await import(src + 'traffic.js?v=30');
    const { DIFFICULTY } = await import(src + 'config.js?v=30');
    const kit = readKit(await new GLTFLoader().loadAsync('/labs/neon-rider/assets/carros.glb'));
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(45, 704 / 532, 0.02, 128);
    const course = new Course(DIFFICULTY.cruise);
    const traffic = new Traffic(3, () => 0.5);
    traffic.reset(DIFFICULTY.cruise, 0, course.goal);
    traffic.cars.forEach((car, i) => {
        car.live = true;
        car.s = car.ps = 12;
        car.x = car.px = (i - 1) * 2.6;
    });
    const eye = course.point(2, 1), aim = course.point(12, 0);
    camera.position.set(eye.x, 2.7, eye.z);
    camera.lookAt(aim.x, 0.6, aim.z);
    const glows = new Glows(scene), decals = new Decals(scene);
    const cars = new Cars(scene, kit, glows, decals);
    glows.begin();
    decals.begin();
    cars.draw(traffic, course, 1, 0);
    glows.end();
    decals.end();
    renderer.setSize(704, 532);
    renderer.info.reset();
    renderer.render(scene, camera);
    const { calls, triangles } = renderer.info.render;
    if (renderer.getContext().getError() || !triangles || calls > 24) throw Error('Renderização dos três carros');
    return { calls, triangles };
}
