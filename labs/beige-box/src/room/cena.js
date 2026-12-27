// Carrega o quarto, troca os materiais pelos iluminados e devolve os objetos por nome e por id.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { TECLAS, LARGURA, ALTURA } from './teclas.js?v=1';
import { telaCrt, telaLcd, lava as lavaShader } from './shaders.js?v=1';

const QUARTO = /^(_room|_static|bed|door|rack|rug|poster_praia|poster_turbo|fan|tv|console|pad|ball|boombox|cradle|landline|cushion|chair|tvstand|box|postcards|switch|game_|window|bin|side)/;
const VIVO_POR_NOME = /^(led_|second_hand|ceiling_fan_blades|screen_|lava_glass)/;
const LED = { led_green: [.10, 1, .22], led_amber: [1, .46, .04], led_red: [1, .06, .03] };

export async function carregaCena({ renderer, luz, base, leve, manager, version }) {
    const loader = new GLTFLoader(manager);
    loader.setMeshoptDecoder(MeshoptDecoder);
    const tl = new THREE.TextureLoader(manager);
    const [gltf, dia, noite] = await Promise.all([
        loader.loadAsync(`${base}quarto${leve ? '-leve' : ''}.glb?v=${version}`),
        tl.loadAsync(`${base}janela-dia.webp?v=${version}`),
        tl.loadAsync(`${base}janela-noite.webp?v=${version}`)
    ]);
    const root = gltf.scene, no = {}, leds = {}, soltos = [], presos = [], alvos = [];
    root.updateMatrixWorld(true);
    const aniso = Math.min(leve ? 4 : 12, renderer.capabilities.getMaxAnisotropy());
    const malhas = [];
    root.traverse(o => {
        no[o.name] ||= o;
        if (o.isMesh) malhas.push(o);
    });
    const dono = o => { let p = o; while (p.parent && p.parent !== root) p = p.parent; return p; };
    const slats = [];
    for (const o of malhas) {
        const src = o.material, info = malhaInfo(o), topo = dono(o);
        const sala = QUARTO.test(topo.name) ? 'quarto' : 'mesa';
        for (const k of ['map', 'normalMap', 'roughnessMap']) if (src[k]) src[k].anisotropy = aniso;
        ajusta(src);
        if (info.slat !== undefined) { slats.push(o); continue; }
        const nome = /^screen_/.test(pai(o).name) ? pai(o).name : src.name;
        if (LED[nome] && !info.lm) {
            const m = luz.material(src, sala, null, { unico: o.uuid, vivo: 1, tag: 'led', contato: 0 });
            m.emissive.setRGB(...LED[nome]);
            m.emissiveIntensity = 0;
            o.material = leds[pai(o).name] = m;
            continue;
        }
        if (nome === 'outside') {
            const u = { tDia: { value: dia }, tNoite: { value: noite }, kDia: { value: 1 }, kNoite: { value: 0 } };
            for (const t of [dia, noite]) { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; }
            o.material = new THREE.ShaderMaterial({
                uniforms: u, side: THREE.DoubleSide,
                vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
                fragmentShader: 'varying vec2 vUv; uniform sampler2D tDia, tNoite; uniform float kDia, kNoite; void main(){ gl_FragColor = vec4(texture2D(tDia, vUv).rgb * kDia + texture2D(tNoite, vUv).rgb * kNoite, 1.); }'
            });
            no.fora = u;
            continue;
        }
        if (nome === 'screen_pc' || nome === 'screen_tv') { no[nome] = o; no[nome + '_u'] = telaCrt(o, luz, sala, nome === 'screen_tv'); continue; }
        if (nome === 'screen_phone') { no.screen_phone_u = telaLcd(o, luz, sala); continue; }
        if (nome === 'lava_glass') { no.lava_u = lavaShader(o, luz, sala, topo.position); continue; }
        if (nome === 'keys') { teclado(o, luz, sala, no); continue; }
        if (nome === 'print_page') {
            o.material = luz.material(src, sala, null, { unico: 'pagina', tag: 'n' });
            soltos.push({ topo: pai(o), sala, mats: new Set([o.material]) });
            no.pagina = o;
            continue;
        }
        const at = info.lm && o.geometry.attributes.uv1 ? info.lm : null;
        const solto = !at && info.mv;
        const vivo = VIVO_POR_NOME.test(pai(o).name);
        o.material = luz.material(src, sala, at, { unico: solto ? topo.uuid : vivo || !at ? pai(o).uuid : '', vivo, tag: (at ? 'lm' : 'n') + (nome === 'ceiling_fan' ? 'v' : ''), ...(nome === 'ceiling_fan' ? { uniforms: { uBulbo: no.bulbo ||= { value: 0 } }, decl: 'uniform float uBulbo;', emite: 'totalEmissiveRadiance += vec3(1., .78, .50) * uBulbo * smoothstep(.085, .05, distance(vMundo.xz, vec2(.05, .30))) * smoothstep(2.17, 2.12, vMundo.y);' } : {}) });
        if (!at && !solto) presos.push({ no: pai(o), topo, sala, mat: o.material });
        if (solto) {
            let s = soltos.find(s => s.topo === topo);
            if (!s) soltos.push(s = { topo, sala, mats: new Set() });
            s.mats.add(o.material);
        }
        if (nome === 'mouse_glow') no.mouse_glow = o.material;
        if (nome === 'desk_lamp_arm_01_light') no.lampada = o.material;
        if (nome === 'switch_red') no.regua = o.material;
        if (nome === 'flash') no.flash = o.material;
        if (/decal|tape|clear|glass|Glass/.test(nome)) { o.renderOrder = 2; o.material.depthWrite = false; }
        if (nome === 'decal') { o.material.polygonOffset = true; o.material.polygonOffsetFactor = -1; o.material.polygonOffsetUnits = -2; }
    }
    persiana(slats, luz, no);
    // peças sem mapa próprio (botões, teclas do celular) herdam a luz da vizinhança
    root.traverse(o => { if (o.userData.id) alvos.push(o); });
    const presosLed = Object.entries(leds).map(([n, mat]) => ({ no: no[n], topo: dono(no[n]), sala: QUARTO.test(dono(no[n]).name) ? 'quarto' : 'mesa', mat }));
    return { root, no, leds, soltos, presos: presos.concat(presosLed), alvos, receptores: malhas.filter(o => o.material.defines && 'BB_LM' in o.material.defines) };
}

function pai(o) { let p = o; while (p && !('mv' in p.userData)) p = p.parent; return p || o; }
function malhaInfo(o) { return pai(o).userData; }

function ajusta(m) {
    if (m.userData.ok) return;
    m.userData.ok = 1;
    if (m.sheen) { m.sheen = .25; m.sheenColor.setRGB(.3, .36, .5); m.sheenRoughness = .6; }
    if (m.name === 'desk_lamp_arm_01_light') m.emissiveIntensity = 0;
    if (m.name === 'window_glass') { m.opacity = .06; }
    if (m.normalMap && /roller/.test(m.normalMap.name)) m.normalScale.multiplyScalar(.8);
    if (m.transmission) m.transmission = 0;
    if (m.name === 'floor') { m.roughness *= 1.5; m.normalScale.multiplyScalar(.7); }
}

function teclado(o, luz, sala, no) {
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const uv = g.attributes.uv, n = uv.count, t = new Float32Array(n);
    const acha = (u, v) => {
        let best = 0, bd = 1e9;
        TECLAS.forEach(([, x, y, w, h], i) => {
            const dx = Math.max(x - u, 0, u - x - w), dy = Math.max(y - v, 0, v - y - h), d = dx * dx + dy * dy;
            if (d < bd) { bd = d; best = i; }
        });
        return best;
    };
    for (let i = 0; i < n; i += 3) {
        const k = acha((uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3 * LARGURA, (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3 * ALTURA);
        t[i] = t[i + 1] = t[i + 2] = k;
    }
    g.setAttribute('tecla', new THREE.BufferAttribute(t, 1));
    o.geometry = g;
    const depth = new Float32Array(TECLAS.length);
    o.material = luz.material(o.material, sala, 'B', {
        unico: 'teclas', tag: 'teclas', uniforms: { uTecla: { value: depth } },
        vertDecl: `attribute float tecla; uniform float uTecla[${TECLAS.length}];`,
        vert: 'transformed.y -= uTecla[int(tecla + .5)];'
    });
    no.kb_keys = o;
    no.teclas = { depth, acha: (u, v) => TECLAS[acha(u * LARGURA, v * ALTURA)][0], indice: Object.fromEntries(TECLAS.map((k, i) => [k[0], i])), extra: TECLAS.map((k, i) => k[0] === 'Enter' ? i : -1).filter(i => i >= 0) };
}

function persiana(slats, luz, no) {
    if (!slats.length) return;
    slats.sort((a, b) => malhaInfo(a).slat - malhaInfo(b).slat);
    const a = slats[0], par = pai(a).parent;
    const m = luz.material(a.material, 'quarto', null, {
        unico: 'slat', tag: 'slat', contato: 0, uniforms: { uSol: { value: new THREE.Vector3() } },
        decl: 'uniform vec3 uSol;',
        emite: 'totalEmissiveRadiance += uSol * diffuseColor.rgb;'
    });
    const inst = new THREE.InstancedMesh(a.geometry.clone().applyMatrix4(a.matrix), m, slats.length);
    inst.name = 'laminas';
    const base = slats.map(pai);
    const y = base.map(b => b.position.y), q = base[0].quaternion.clone(), esc = base[0].scale.clone(), x = base[0].position.x, z = base[0].position.z;
    base.forEach(b => b.parent.remove(b));
    par.add(inst);
    inst.frustumCulled = false;
    const topo = Math.max(...y), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
    no.persiana = {
        inst, mat: m, sobe: 0, gira: 0,
        aplica(sobe, gira) {
            this.sobe = sobe; this.gira = gira;
            R.setFromAxisAngle(X, gira);
            Q.copy(R).multiply(q);
            const n = y.length, passo = (topo - Math.min(...y)) / (n - 1), junto = .0034;
            for (let i = 0; i < n; i++) {
                const k = topo - y[i], j = Math.round(k / passo);
                const alvo = Math.min(k, k * (1 - sobe) + 0), py = topo - Math.max(alvo, j * junto);
                M.compose(P.set(x, py, z), Q, esc);
                inst.setMatrixAt(i, M);
            }
            inst.instanceMatrix.needsUpdate = true;
            if (no.blrail) no.blrail.position.y = topo - Math.max((topo - Math.min(...y)) * (1 - sobe), (n + 1) * junto) - .006;
        }
    };
    no.persiana.aplica(0, 0);
}
