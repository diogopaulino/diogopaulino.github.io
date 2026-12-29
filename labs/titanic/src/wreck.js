/**
 * wreck — o Titanic hoje, a 3.800 m: proa e popa separadas por ~600 m, campo de destroços entre elas.
 *
 * Luz: a essa profundidade não chega Sol. Tudo o que se vê vem dos faróis do veículo, e a água absorve
 * primeiro o vermelho: I(d) = I₀ · e^(−c·d), com c = (0,070; 0,030; 0,024) m⁻¹ (RGB).
 * O modo "varredura" imita o gêmeo digital da Magellan (2022): sem água, iluminação uniforme.
 *
 * Unidades em metros; proa na origem com o bico em +z, popa em z ≈ −600.
 */
import * as THREE from 'three';
import { loadGLB, tex } from './assets.js?v=8';
import { glowTex } from './fx.js?v=8';

const STERN = { x: -46, z: -640, yaw: 2.75 };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const h2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const f = x - i;
    const g = y - j;
    const u = f * f * (3 - 2 * f);
    const v = g * g * (3 - 2 * g);
    return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v;
}
/** Relevo: planície de lama com ondulações, barranco empurrado pela proa (enterrada ~18 m) e cratera sob a popa. */
export function bed(x, z) {
    let y = -8.6 + (noise(x / 55, z / 55) - .5) * 3 + (noise(x / 14, z / 14) - .5) * .7 + (noise(x / 3.1, z / 3.1) - .5) * .16;
    const s = 134 - z;
    const side = Math.abs(x);
    const along = ss(-26, 6, s) * (1 - ss(60, 135, s));
    y += along * 11.6 * Math.exp(-(Math.max(0, side - 6) ** 2) / 420);
    y += 2.6 * Math.exp(-(((s + 14) / 13) ** 2) - (side / 26) ** 2);
    const dx = x - STERN.x;
    const dz = z - STERN.z + 60;
    y -= 1.8 * Math.exp(-(dx * dx + dz * dz) / 3600);
    return y;
}

export const SIGHTS = [
    { id: 'proa', t: 'A proa', b: 'Enterrada cerca de 18 metros na lama e quase intacta. Em 2024 uma expedição mostrou que um trecho de 4,5 m da amurada caiu.', at: [0, 17, 134], from: [-11.5, 20, 150], to: [.5, 13.5, 128] },
    { id: 'ancoras', t: 'Âncora e ferrugem', b: 'As estalactites cor de laranja são rusticles: colônias de bactérias, entre elas a Halomonas titanicae, que consomem o aço.', at: [12, 9, 116], from: [27, 12, 122], to: [8, 10, 108] },
    { id: 'ponte', t: 'A ponte', b: 'A madeira da casa do leme desapareceu. Restou o telemotor de bronze, onde ficava a roda do leme.', at: [0, 16, 74], from: [13, 25, 88], to: [0, 15, 72] },
    { id: 'poco', t: 'O vão da Grande Escadaria', b: 'O domo e a escada de carvalho não existem mais. O vazio que deixaram é a porta de entrada dos robôs que exploram o interior.', at: [0, 17, 42], from: [10, 31, 50], to: [0, 14, 38] },
    { id: 'quebra', t: 'A ruptura', b: 'Os conveses desabaram uns sobre os outros no ponto em que o casco se partiu, entre a segunda e a terceira chaminés.', at: [0, 8, -4], from: [23, 13, -27], to: [0, 6, 2] },
    { id: 'campo', t: 'Campo de destroços', b: 'Caldeiras, carvão, louça e garrafas espalhados por cerca de 5 × 8 km. As caldeiras soltas marcam o ponto onde o navio se rompeu.', at: [30, -6, -330], from: [48, 1, -300], to: [22, -8, -342] },
    { id: 'popa', t: 'A popa', b: 'Caiu girando e implodiu com o ar preso. Está a cerca de 600 m da proa, voltada para o lado oposto, quase irreconhecível.', at: [STERN.x, 4, STERN.z], from: [-8, 11, -604], to: [STERN.x, 1, STERN.z - 4] }
];

/** Água acesa pelos faróis: o brilho espalhado é maior no eixo da câmera (r² = tangente² do ângulo) e some para as bordas. */
const WATER = 'vec3 water(vec3 fog, float r2){ return fog*(.8 + 5.5*exp(-r2*2.6)); }';

export async function createWreck(renderer, { tier = 'high' } = {}) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(58, 1, .15, 2600);
    const root = await loadGLB('wreck.glb');
    const U = { uSca: { value: 0 }, uAbs: { value: new THREE.Vector3(.048, .025, .022) }, uFog: { value: new THREE.Color(.0016, .0068, .0105) }, uTime: { value: 0 } };

    /** Textura triplanar em metros, sedimento nas faces voltadas para cima e absorção da água por distância. */
    const mat = (d) => {
        const m = new THREE.MeshStandardMaterial({ color: d.c ?? 0xffffff, roughness: d.r ?? .95, metalness: d.m ?? 0, side: THREE.DoubleSide, map: d.t ? tex(d.t + '_d', 1, true) : null, normalMap: d.t ? tex(d.t + '_n', 1) : null });
        m.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, U, { uMud: { value: tex('mud_d', 1, true) } });
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vNw;')
                .replace('#include <begin_vertex>', `#include <begin_vertex>
                    mat4 wm = modelMatrix;
                    #ifdef USE_INSTANCING
                        wm = modelMatrix*instanceMatrix;
                    #endif
                    vP = (wm*vec4(position, 1.)).xyz; vNw = normalize(mat3(wm)*normal);`);
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vNw; uniform float uSca; uniform vec3 uAbs, uFog; uniform sampler2D uMud;\n' + WATER)
                .replace('#include <map_fragment>', `vec3 tw = pow(abs(vNw), vec3(4.)); tw /= tw.x + tw.y + tw.z; vec3 tp = vP/${(d.s ?? 4).toFixed(1)};
                    ${d.t ? `vec3 ta = texture2D(map, tp.zy).rgb*tw.x + texture2D(map, tp.xz).rgb*tw.y + texture2D(map, tp.xy).rgb*tw.z;
                    vec3 tb = texture2D(map, tp.zy*.23 + .3).rgb*tw.x + texture2D(map, tp.xz*.23 + .3).rgb*tw.y + texture2D(map, tp.xy*.23 + .3).rgb*tw.z;
                    ${d.t === 'mud' ? 'vec2 mr = mat2(.8,.6,-.6,.8)*vP.xz; ta = mix(ta, texture2D(map, mr*.19).rgb, .5); tb = mix(tb, texture2D(map, mr*.021).rgb, .6);' : ''}
                    diffuseColor.rgb *= ta*(.45 + tb*1.7);` : ''}
                    float up = ${d.mud === false ? '0.' : 'smoothstep(.35, .85, vNw.y*(gl_FrontFacing ? 1. : -1.))'};
                    float gr = texture2D(uMud, vP.xz*.13).g;
                    diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uMud, vP.xz*.37).rgb*vec3(.9,.86,.78), up*smoothstep(.12, .5, gr + .18)*.8);
                    ${d.streak ? 'float st = texture2D(uMud, vec2((vP.x + vP.z)*.21, vP.y*.018)).r; diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.42,.32,.3), vec3(1.5,1.02,.66), smoothstep(.25,.65,st)), .75*(1. - up));' : ''}`)
                .replace('#include <normal_fragment_maps>', d.t ? `vec3 nx = (texture2D(normalMap, tp.zy).xyz*2.-1.)*tw.x + (texture2D(normalMap, tp.xz).xyz*2.-1.)*tw.y + (texture2D(normalMap, tp.xy).xyz*2.-1.)*tw.z;
                    normal = normalize(normal + (viewMatrix*vec4(nx.x, nx.y*.6, nx.x*nx.y + nx.y*.4, 0.)).xyz*.6);` : '')
                .replace('#include <opaque_fragment>', `float wd = length(vViewPosition);
                    vec3 att = mix(exp(-uAbs*wd), vec3(exp(-wd*wd/160000.)), uSca);
                    outgoingLight = outgoingLight*att + water(uFog, dot(vViewPosition.xy, vViewPosition.xy)/(vViewPosition.z*vViewPosition.z))*(1. - exp(-wd*.04))*(1. - uSca);
                    #include <opaque_fragment>`);
        };
        m.customProgramCacheKey = () => `w${d.t}${d.s}${d.streak}${d.mud}`;
        return m;
    };
    const M = {
        w_hull: mat({ t: 'rust', s: 5.5, streak: 1, c: 0xd2b49c }), w_metal: mat({ t: 'rust2', s: 2.2, c: 0xc6a488, streak: 1 }), w_house: mat({ t: 'rust', s: 3.4, streak: 1, c: 0xe0c2a6 }), w_deck: mat({ t: 'rust2', s: 4.5, c: 0x9c8a76 }),
        rusticle: mat({ t: 'rust', s: 1.6, c: 0xe8a56c, mud: false }), w_brass: mat({ c: 0x6f8a63, r: .5, m: .7, mud: false }), china: mat({ c: 0xf4f2ea, r: .25, mud: false }), glass_g: mat({ c: 0x24452c, r: .12, mud: false }), coal: mat({ c: 0x0b0b0d, r: .5, mud: false }), void: mat({ c: 0x020202, mud: false })
    };
    const bow = new THREE.Group();
    const stern = new THREE.Group();
    const protos = {};
    root.updateMatrixWorld(true);
    root.traverse((node) => {
        if (!node.isMesh) return;
        const name = node.name.includes('__') ? node.name : node.parent.name;
        const [group, mt] = name.split('__');
        const material = M[mt.replace(/^x/, '')] ?? M.w_metal;
        if (group === 'bow' || group === 'stern') {
            const m = new THREE.Mesh(node.geometry, material);
            m.applyMatrix4(node.matrixWorld);
            m.castShadow = mt !== 'rusticle';
            m.receiveShadow = true;
            (group === 'bow' ? bow : stern).add(m);
        } else (protos[group] ??= []).push({ geometry: node.geometry, matrix: node.matrixWorld.clone(), material });
    });
    bow.rotation.set(.012, 0, -.02);
    stern.position.set(STERN.x, 1.4, STERN.z);
    stern.rotation.set(-.03, STERN.yaw, .06, 'YXZ');
    stern.children.forEach((m) => { m.position.z += 72; });
    scene.add(bow, stern);

    // água ao fundo, com a mesma cor em que o casco e a lama se perdem
    const deep = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 12), new THREE.ShaderMaterial({
        uniforms: U, side: THREE.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 vV; void main(){ vec4 p = viewMatrix*vec4(position + cameraPosition, 1.); vV = p.xyz; gl_Position = projectionMatrix*p; }',
        fragmentShader: `uniform float uSca; uniform vec3 uFog; varying vec3 vV; ${WATER} void main(){ gl_FragColor = vec4(water(uFog, dot(vV.xy, vV.xy)/(vV.z*vV.z))*(1. - uSca), 1.); }`
    }));
    deep.frustumCulled = false;
    deep.renderOrder = -1;
    scene.add(deep);

    // ---- leito marinho
    const N = tier === 'low' ? 220 : 380;
    const geo = new THREE.PlaneGeometry(1, 1, N, N * 2).rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const warp = (v, half) => Math.sign(v) * (Math.abs(v) * .35 + Math.abs(v) ** 3 * .65 * 4 * .25 * 4) * half;
    for (let i = 0; i < p.count; i++) {
        const x = warp(p.getX(i) * 2 / 2, 900);
        const z = p.getZ(i) * 1500 - 260;
        p.setXYZ(i, x, bed(x, z), z);
    }
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, mat({ t: 'mud', s: 3.2, c: 0xb9ac97, mud: false }));
    ground.receiveShadow = true;
    scene.add(ground);

    // ---- campo de destroços
    const rnd = (() => { let s = 1985; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const m4 = new THREE.Matrix4();
    function scatter(id, n, place) {
        const mats = [];
        for (let i = 0; i < n; i++) {
            const o = place(i);
            v.set(o.x, bed(o.x, o.z) + (o.dy ?? 0), o.z);
            q.setFromEuler(e.set(o.rx ?? 0, o.ry ?? rnd() * 6.28, o.rz ?? 0));
            mats.push(m4.compose(v, q, sc.setScalar(o.s ?? 1)).clone());
        }
        for (const part of protos[id] ?? []) {
            const im = new THREE.InstancedMesh(part.geometry, part.material, n);
            mats.forEach((w, i) => im.setMatrixAt(i, m4.multiplyMatrices(w, part.matrix)));
            im.castShadow = im.receiveShadow = true;
            im.computeBoundingSphere();
            scene.add(im);
        }
    }
    const field = (w = 130, d = 210) => ({ x: 10 + (rnd() + rnd() - 1) * w, z: -330 + (rnd() + rnd() - 1) * d });
    const near = (r) => { const a = rnd() * 6.28; const k = Math.sqrt(rnd()) * r; return { x: 24 + Math.cos(a) * k, z: -338 + Math.sin(a) * k }; };
    const B = [[24, -352], [33, -346], [14, -338], [44, -372], [2, -392]];
    scatter('d_boiler', 5, (i) => ({ x: B[i][0], z: B[i][1], dy: -.7, ry: i * 1.9, rz: (i - 2) * .05 }));
    scatter('d_plate', 170, () => ({ ...field(150, 330), dy: .02, rx: (rnd() - .5) * .3, rz: (rnd() - .5) * .3, s: .5 + rnd() * 1.6 }));
    scatter('d_beam', 190, () => ({ ...field(150, 330), rx: (rnd() - .5) * .5, s: .6 + rnd() * 1.6 }));
    scatter('d_coal', tier === 'low' ? 700 : 2600, () => ({ ...(rnd() < .55 ? near(26) : field()), dy: .03, rx: rnd() * 3, s: .6 + rnd() * 1.5 }));
    scatter('d_dish', 260, () => ({ ...(rnd() < .75 ? near(12) : field(90, 120)), dy: .035, rx: (rnd() - .5) * .9, rz: (rnd() - .5) * .9 }));
    scatter('d_cup', 130, () => ({ ...near(13), dy: .03, rx: rnd() * 1.4, rz: rnd() }));
    scatter('d_bottle', 210, () => ({ ...(rnd() < .7 ? near(15) : field(90, 120)), dy: .0, rx: (rnd() - .5) * .3 }));
    scatter('d_bench', 14, () => ({ ...field(70, 150), rz: (rnd() - .5) * .8 }));
    scatter('d_telegraph', 3, () => ({ ...near(20), dy: .25, rz: 1.45 }));

    // ---- neve marinha
    const SN = tier === 'low' ? 700 : 2200;
    const sp = new Float32Array(SN * 3);
    for (let i = 0; i < sp.length; i++) sp[i] = rnd();
    const snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)), new THREE.ShaderMaterial({
        uniforms: { ...U, uTex: { value: glowTex() }, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `uniform float uTime, uPx; varying float vA; void main(){ vec3 b = vec3(26., 18., 26.); vec3 w = position*b + vec3(uTime*.12, -uTime*.09, uTime*.05) + vec3(sin(uTime*.3 + position.y*40.), 0., cos(uTime*.26 + position.x*40.))*.2;
            w = mod(w - cameraPosition + b*.5, b) - b*.5 + cameraPosition; vec4 mv = viewMatrix*vec4(w, 1.); float d = -mv.z; vA = smoothstep(.4, 1.6, d)*exp(-d*.17)*(.3 + .7*fract(position.x*77.)); gl_Position = projectionMatrix*mv; gl_PointSize = uPx*(6. + 26.*fract(position.y*53.)*fract(position.y*53.))/max(.6, d); }`,
        fragmentShader: 'uniform sampler2D uTex; uniform float uSca; varying float vA; void main(){ gl_FragColor = vec4(vec3(.62,.78,.8)*vA*.55*(1. - uSca), texture2D(uTex, gl_PointCoord).a); }'
    }));
    snow.frustumCulled = false;
    snow.renderOrder = 9;
    scene.add(snow);

    // ---- faróis do veículo: dois refletores e uma luz de enchimento
    const lamps = [-1, 1].map((s) => {
        const l = new THREE.SpotLight(0xf6f3ea, 2300, 190, .8, .9, 1.35);
        l.position.set(s * 1.5, 1.1, .2);
        l.target.position.set(s * .6, -1.2, -12);
        camera.add(l, l.target);
        return l;
    });
    lamps[0].castShadow = tier !== 'low';
    lamps[0].shadow.mapSize.setScalar(tier === 'high' ? 2048 : 1024);
    lamps[0].shadow.camera.near = .5;
    lamps[0].shadow.bias = -.0006;
    const fill = new THREE.PointLight(0x9fd4ff, 60, 60, 1.3);
    camera.add(fill);
    scene.add(camera);
    // luz rasante baixa: licença visual para o casco não sumir no preto além dos faróis
    const amb = new THREE.HemisphereLight(0x3d86a8, 0x0a1a20, .55);
    const key = new THREE.DirectionalLight(0x7fc4e6, .5);
    key.position.set(-.5, .8, .45);
    scene.add(amb, key);

    // ---- navegação
    const pos = new THREE.Vector3(-34, 34, 186);
    const look = new THREE.Vector3(0, 12, 120);
    const vel = new THREE.Vector3();
    let yaw = 0;
    let pitch = 0;
    let trip = null;
    let scan = 0;
    let scanTo = 0;
    const aim = () => { v.copy(look).sub(pos).normalize(); yaw = Math.atan2(v.x, v.z); pitch = Math.asin(v.y); };
    aim();

    function go(i, secs = 9) {
        const s = SIGHTS[i];
        const a = pos.clone();
        const b = new THREE.Vector3(...s.from);
        const mid = a.clone().add(b).multiplyScalar(.5);
        mid.y = Math.max(a.y, b.y) + Math.min(26, a.distanceTo(b) * .12);
        trip = { a, b, mid, la: new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(26).add(a), lb: new THREE.Vector3(...s.to), t: 0, d: Math.max(secs, Math.min(16, a.distanceTo(b) / 18)) };
        return s;
    }

    function update(dt, input, t) {
        U.uTime.value = t;
        snow.material.uniforms.uPx.value = renderer.getPixelRatio() * (renderer.domElement.clientHeight || 700) / 700;
        scan += (scanTo - scan) * (1 - Math.exp(-dt * 2.2));
        U.uSca.value = scan;
        amb.intensity = .7 + scan * 4.2;
        key.intensity = .6 + scan * 5;
        amb.color.setRGB(.05 + scan * .75, .24 + scan * .55, .39 + scan * .42);
        key.color.setRGB(.21 + scan * .79, .55 + scan * .4, .79 + scan * .1);
        for (const l of lamps) l.intensity = 2300 * (1 - scan * .92);
        fill.intensity = 60 * (1 - scan);
        const moving = Math.abs(input.x) + Math.abs(input.z) + Math.abs(input.y ?? 0) > .05;
        if (trip && (moving || Math.abs(input.dx) + Math.abs(input.dy) > .004)) trip = null;
        if (trip) {
            trip.t = Math.min(1, trip.t + dt / trip.d);
            const k = trip.t * trip.t * trip.t * (trip.t * (trip.t * 6 - 15) + 10);
            const u = 1 - k;
            pos.set(0, 0, 0).addScaledVector(trip.a, u * u).addScaledVector(trip.mid, 2 * u * k).addScaledVector(trip.b, k * k);
            look.copy(trip.la).lerp(trip.lb, ss(0, .8, k));
            aim();
            if (trip.t >= 1) trip = null;
        } else {
            yaw -= input.dx;
            pitch = clamp(pitch - input.dy, -1.4, 1.4);
        }
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        const cp = Math.cos(pitch);
        const sp = input.run ? 22 : 8;
        v.set((s * cp * input.z - c * input.x), Math.sin(pitch) * input.z + (input.y ?? 0), (c * cp * input.z + s * input.x)).multiplyScalar(sp);
        vel.lerp(v, 1 - Math.exp(-dt * 1.7));
        pos.addScaledVector(vel, dt);
        pos.x = clamp(pos.x, -230, 230);
        pos.z = clamp(pos.z, -860, 270);
        pos.y = clamp(pos.y, bed(pos.x, pos.z) + 1.4, 95);
        camera.position.copy(pos);
        camera.position.y += Math.sin(t * .6) * .07;
        camera.lookAt(camera.position.x + s * cp, camera.position.y + Math.sin(pitch), camera.position.z + c * cp);
        camera.rotateZ(Math.sin(t * .43) * .006 - vel.dot(v.set(-c, 0, s)) * .002);
        camera.updateMatrixWorld();
    }
    return {
        scene, camera, update, go, pos,
        get scan() { return scanTo > .5; },
        set scan(on) { scanTo = on ? 1 : 0; },
        settle() { scan = scanTo; if (trip) { trip.t = 1; } },
        get busy() { return !!trip; }
    };
}
