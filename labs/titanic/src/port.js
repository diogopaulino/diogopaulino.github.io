/** port — cais 44 de Southampton em 10 de abril de 1912, navios vizinhos, rebocadores e o Carpathia (port.glb, gerado por tools/port.py).
 *
 * O Titanic atracou de popa, com bombordo para o cais: a terra fica em +x e o eixo do navio a 16 m da face do cais.
 * Grupos do arquivo: quay, gang (passarelas e espias), town, north, west e south (docas e cidade, tools/town.py), tugs, oceanic, newyork, carpathia. */
import * as THREE from 'three';
import { tex } from './assets.js?v=7';
import { at } from './history.js?v=7';

const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// cor, rugosidade, textura, metros por repetição, [força do relevo, usa a cor da textura]
const TABLE = {
    q_stone: [0xb9b2a4, .92, 'concrete', 3, 1, 1], q_brick: [0xfff0e4, .9, 'brick', 2.4, 1, 1], q_roof: [0x83898a, .62, 'corr', 2.432, .8], q_wood: [0x7d6c62, .85, 'planks', 2, 1, 1], q_setts: [0xffffff, .88, 'setts', 2, 1, 1],
    q_slate: [0xffffff, .62, 'slate', 2.4, 1, 1], q_ashlar: [0xfaf3e4, .85, 'ashlar', 2.7, .8, 1], q_road: [0xa79d8f, .95, 'concrete', 5, .6, 1],
    q_board: [0x788fad, .85, 'planks', 2, 1, 1], q_win: [0xffffff, .22, 'janelas', 1, 0, 1], q_row: [0xffffff, .85, 'casario', 1, 0, 1], q_field: [0x5d6a3a, 1], q_rock: [0x958a78, .95, 'concrete', 6, 1.4, 1], q_lime: [0xf4f0e6, .9],
    case_b: [0x9a6238, .55, 'leather', .9, .8, 1], case_k: [0x3a3330, .5, 'leather', .9, .8, 1], case_c: [0xa39670, .9, 'linen', .5, 1, 1], case_w: [0xc9b394, .8, 'planks', .9, .7, 1],
    hull_b: [0x121417, .4, 'shell', 9.144, .8], hull_r: [0x74281f, .68, 'shell', 9.144, .8], hull_w: [0xe9e5da, .48, 'shell', 9.144, .6], c_deck: [0xffffff, .8, 'planks', 2, 1, 1]
};
/** Desgaste de 1912 nas superfícies grandes: manchas largas, fuligem escorrida, umidade no pé da parede e limo na faixa da maré. */
const GRIME = /* glsl */ `
    float h3(vec3 p){ p = fract(p*.3183099 + .1); p *= 17.; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
    float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3. - 2.*f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
function weather(m, name, quay) {
    const roof = name === 'q_slate' || name === 'q_roof';
    const floor = name === 'q_setts' || name === 'q_road';
    const field = name === 'q_field';
    const rock = name === 'q_rock';
    m.onBeforeCompile = (s) => {
        s.uniforms.uQuay = quay;
        s.vertexShader = 'uniform vec3 uQuay; varying vec3 vQ;\n' + s.vertexShader.replace('#include <project_vertex>', 'vQ = (modelMatrix*vec4(transformed, 1.)).xyz - uQuay;\n#include <project_vertex>');
        s.fragmentShader = `varying vec3 vQ;\n${GRIME}\n` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
            { float a = n3(vQ*vec3(.045, .09, .045)), b = n3(vQ*.55), c = n3(vQ*3.1);
              diffuseColor.rgb *= mix(vec3(.74, .75, .78), vec3(1.16, 1.1, 1.02), a)*mix(.78, 1.12, b*.7 + c*.3);
              ${field ? `vec2 f = mat2(.92, .39, -.39, .92)*vQ.xz/vec2(150., 105.); f.x += floor(f.y)*.37; f += (n3(vQ*.013) - .5)*.35; vec2 e = min(fract(f), 1. - fract(f))*vec2(150., 105.);
              float t = h3(vec3(floor(f), 3.)), hedge = 1. - smoothstep(2.5, 7., min(e.x, e.y) + c*3.), wood = smoothstep(.52, .6, n3(vec3(vQ.xz*.0042, 2.).xzy) + b*.06);
              diffuseColor.rgb = mix(mix(vec3(.075, .1, .035), vec3(.13, .125, .055), t), vec3(.12, .085, .05), step(.72, t))*(.75 + .5*b);
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.03, .034, .02), vec3(.085, .07, .045), c)*(.6 + .7*b), max(hedge, wood)); }` : rock ? `float y = vQ.y + (n3(vQ*.03) - .5)*9. + vQ.x*.06, bed = n3(vec3(y*.9, vQ.x*.02, vQ.z*.02)), thin = n3(vec3(y*3.6, vQ.x*.05, vQ.z*.05)), crack = smoothstep(.46, .5, n3(vQ*vec3(.32, .07, .32)))*(1. - smoothstep(.5, .54, n3(vQ*vec3(.32, .07, .32))));
              diffuseColor.rgb *= mix(vec3(.5, .47, .44), vec3(1.25, 1.16, 1.02), bed*.65 + thin*.35)*(1. - .55*crack);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.11, .125, .05)*(.7 + .6*c), smoothstep(.62, .86, abs(normalize(cross(dFdx(vQ), dFdy(vQ))).y) + (b - .5)*.35)*smoothstep(4., 11., vQ.y)*.8);
              diffuseColor.rgb = mix(diffuseColor.rgb*vec3(.26, .28, .22), diffuseColor.rgb, smoothstep(.6, 3.4, vQ.y + b*1.6)); }` : floor ? 'float wet = smoothstep(.5, .72, n3(vQ*vec3(.12, 1., .05))*.7 + b*.3); diffuseColor.rgb *= 1. - .42*wet;' : roof
        ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${name === 'q_slate' ? '.33, .33, .2' : '.23, .13, .07'}), ${name === 'q_slate' ? .4 : .3}*smoothstep(.62, .8, n3(vQ*1.4)*.6 + a*.4)); diffuseColor.rgb *= 1. - .3*smoothstep(.55, .9, n3(vQ*vec3(1.1, .16, 1.1)));`
        : `float run = n3(vec3(vQ.x*1.7, vQ.y*.11, vQ.z*1.7)); diffuseColor.rgb *= 1. - .42*smoothstep(.5, .9, run);
              float up = vQ.y - 4.2; if (up > 0.) diffuseColor.rgb *= mix(.55, 1., smoothstep(-.1, 1.5, up + b - .5));
              else { float t = up + 4.2 + b*.7; diffuseColor.rgb = mix(diffuseColor.rgb*vec3(.36, .42, .27), diffuseColor.rgb, smoothstep(.9, 2.3, t)); diffuseColor.rgb *= mix(.45, 1., smoothstep(.2, 1.1, t)); }`} ${field || rock ? '' : '}'}`);
        if (floor) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= mix(1., .38, smoothstep(.5, .72, n3(vQ*vec3(.12, 1., .05))*.7 + n3(vQ*.55)*.3));');
    };
    m.customProgramCacheKey = () => `weather${roof ? (name === 'q_slate' ? 1 : 2) : 0}${floor ? 1 : 0}${field ? 1 : rock ? 2 : 0}`;
    return m;
}

const NY_BOW = 82;                                      // o New York girou preso pela proa

/** Materiais do porto por nome, um de cada. air = { k: 1/alcance do ar em m, c: cor do horizonte } apaga o que está longe. */
function createMaterials({ pixel, glow, where, air }) {
    const cache = {};
    const own = (name) => {
        if (name === 'foam') {
            const m = new THREE.MeshStandardMaterial({ alphaMap: tex('foam_d', 9), vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 });
            m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', 'float fo = texture2D(alphaMap, vAlphaMapUv).g*.6 + texture2D(alphaMap, vAlphaMapUv*2.7 + .31).g*.4; diffuseColor.a = smoothstep(1.02 - vColor.a*.78, 1.12 - vColor.a*.55, fo)*.85;'); };
            return m;
        }
        if (name === 'line') {                               // cabos e guardas: nunca mais finos que ~1,3 px; a opacidade compensa (raio no alfa do vértice)
            const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: .6 });
            m.onBeforeCompile = (s) => {
                s.uniforms.uPixel = pixel;
                s.vertexShader = 'uniform float uPixel; varying float vThin;\n' + s.vertexShader.replace('#include <project_vertex>', `
                    float r0 = color.a*.0625, need = -(modelViewMatrix*vec4(transformed, 1.)).z*uPixel*.65;
                    transformed += normalize(objectNormal)*max(need, r0)/length(modelMatrix[0].xyz); vThin = clamp(r0/max(need, 1e-5), .16, 1.);
                    #include <project_vertex>`);
                s.fragmentShader = 'varying float vThin;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb*vColor.rgb; diffuseColor.a *= vThin;');
            };
            return m;
        }
        if (name === 'fit' || name === 'glass') {
            const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, color: name === 'fit' ? 0xffffff : 0x0d1116, roughness: .08 });
            m.onBeforeCompile = (s) => {
                s.uniforms.uGlow = glow;
                if (name === 'glass') s.fragmentShader = 'uniform float uGlow;\n' + s.fragmentShader.replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', 'vec3 vc = clamp(vColor.rgb, 0., 1.); totalEmissiveRadiance += vc*vc*16.*uGlow;');
                else s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'vec4 vc = clamp(vColor, 0., 1.); diffuseColor.rgb *= vc.rgb*vc.rgb;')
                    .replace('#include <roughnessmap_fragment>', 'float metalV = step(.4995, vc.a), roughnessFactor = clamp((vc.a - metalV*.5)*2., .05, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalV;');
            };
            m.customProgramCacheKey = () => 'port-' + name;
            return m;
        }
        const [color, roughness, t, s, k, map] = TABLE[name] ?? [0x888888, .7];
        const m = new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
        if (t) { if (k) { m.normalMap = tex(t + '_n', s); m.normalScale.setScalar(k); } if (map) m.map = tex(t + '_d', s, true); }
        return name[0] === 'q' && name !== 'q_win' ? weather(m, name, where) : m;
    };
    const of = (name) => {
        const m = own(name);
        const base = m.onBeforeCompile;
        const key = m.customProgramCacheKey();
        m.onBeforeCompile = (s, r) => {
            base.call(m, s, r);
            s.uniforms.uAir = air.k;
            s.uniforms.uAirC = air.c;
            s.fragmentShader = 'uniform float uAir; uniform vec3 uAirC;\n' + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uAirC, 1. - exp(-length(vViewPosition)*uAir));');
        };
        m.customProgramCacheKey = () => `${name === 'line' || name === 'foam' ? name : key}-air`;
        return m;
    };
    return { cache, get: (name) => cache[name] ??= of(name) };
}

/** Separa as malhas do arquivo em grupos pelo prefixo do nome e troca o material. */
function sorter(mats, g) {
    return (root) => {
        root.updateMatrixWorld(true);
        for (const c of [...root.children]) {
            c.traverse((o) => {
                if (!o.isMesh) return;
                const n = o.material.name;
                o.material = mats.get(n);
                o.castShadow = !['foam', 'glass', 'line'].includes(n); o.receiveShadow = true;
                if (n === 'foam') o.renderOrder = 3;
            });
            (g[c.name.split('__')[0]] ??= new THREE.Group()).add(c);
        }
    };
}
/** Espera as texturas dos materiais já criados. */
async function painted(mats) {
    const maps = Object.values(mats.cache).flatMap((m) => [m.map, m.normalMap]).filter(Boolean);
    for (let k = 0; k < 200 && maps.some((t) => !t.image?.complete); k++) await new Promise((r) => setTimeout(r, 100));
}

export function createPort(root, scene, pixel, air) {
    const glow = { value: .05 };
    const where = { value: new THREE.Vector3() };
    const mats = createMaterials({ pixel, glow, where, air });
    const g = {};
    const sort = sorter(mats, g);
    sort(root);
    const quay = new THREE.Group();
    for (const k of ['quay', 'gang', 'oceanic']) if (g[k]) quay.add(g[k]);
    g.oceanic?.position.set(34.2, 0, 455);
    const pivot = new THREE.Group();
    pivot.position.set(13, 0, 452 + NY_BOW);
    g.newyork?.position.set(0, 0, -NY_BOW);
    if (g.newyork) pivot.add(g.newyork);
    quay.add(pivot);
    for (const o of [quay, g.tugs, g.carpathia]) if (o) { o.visible = false; scene.add(o); }

    return {
        quay, tugs: g.tugs, carpathia: g.carpathia,
        /** O que fica fora do reflexo na água. */
        dry: [],
        /** Docas e cidade: arquivo à parte, chega depois do cais. lite: sem fios, galhos e ferragens distantes. */
        async town(root, lite) {
            if (lite) for (const c of [...root.children]) if (/__line$|^(west|south)__fit$/.test(c.name)) root.remove(c);
            sort(root);
            await painted(mats);
            for (const k of ['town', 'north', 'west', 'south']) if (g[k]) {
                quay.add(g[k]);
                g[k].traverse((o) => { if (k !== 'town' || /__(fit|line)$/.test(o.name)) o.castShadow = false; });
                // o galpão tapa a cidade no espelho da doca, e as miudezas do outro lado somem nas ondas
                if (k === 'town') this.dry.push(g[k]); else g[k].traverse((o) => { if (/__(fit|line)$/.test(o.name)) this.dry.push(o); });
            }
        },
        /** Metros já andados pelo navio desde o cais. */
        run: (T) => (T < 0 ? 0 : T < 420 ? T * T * .0022 : 388 + (T - 420) * 3.4),
        /** dawn: 0 noite → 1 dia (luzes do Carpathia). */
        update(T, day) {
            quay.visible = T < at(10, 12, 25);
            if (quay.visible) {
                const off = ss(60, 330, T) * 26;
                quay.position.set(16 + off, 0, -this.run(T));
                where.value.copy(quay.position);
                if (g.gang) g.gang.visible = T < 0;
                // 12h07: a sucção do Titanic arrebenta as espias do New York e a popa dele passa a pouco mais de um metro do casco
                pivot.rotation.y = .222 * ss(396, 437, T) * (1 - ss(470, 760, T));
            }
            if (g.tugs) {
                g.tugs.visible = T < 1500;
                g.tugs.position.set(16, 0, -Math.max(0, T - 760) * 1.6);
            }
            if (g.carpathia) {
                g.carpathia.visible = T > at(15, 3, 30);
                g.carpathia.position.set(330, 0, lerp(-2600, -60, ss(at(15, 3, 30), at(15, 4, 5), T)));
            }
            glow.value = quay.visible ? .05 : lerp(1, .22, day);
        }
    };
}

/**
 * Cherbourg e Queenstown (tools/calls.py): barcos auxiliares, digue, fortes, cidade e faróis, parados em volta do navio fundeado.
 * Grupos do arquivo: nomadic, cherbourg, tenders, queenstown.
 */
export async function createCalls(root, scene, pixel, air) {
    const glow = { value: 1 };
    const mats = createMaterials({ pixel, glow, where: { value: new THREE.Vector3() }, air });
    const g = {};
    sorter(mats, g)(root);
    await painted(mats);
    for (const k in g) { g[k].visible = false; scene.add(g[k]); if (k === 'cherbourg' || k === 'queenstown') g[k].traverse((o) => { o.castShadow = false; }); }
    return {
        update(T) {
            const fr = T > at(10, 17, 40) && T < at(10, 21);
            const ir = T > at(11, 10, 30) && T < at(11, 15);
            g.cherbourg.visible = fr;
            g.nomadic.visible = fr && T < at(10, 20, 5);
            g.queenstown.visible = ir;
            g.tenders.visible = ir && T < at(11, 13, 26);
            glow.value = fr ? 1 : .05;
        }
    };
}

/** Terra ao longe (createCoast em voyage.js): pasto, sebes e bosque em cima, rocha estratificada na falésia. aCliff: 1 = rocha. */
export function landMaterial(tint, where, air) {
    const m = weather(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), 'q_field', where);
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
        base(s);
        Object.assign(s.uniforms, { uAir: air.k, uAirC: air.c, uTint: { value: new THREE.Vector3(...tint) } });
        s.vertexShader = 'attribute float aCliff; varying float vCliff;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCliff = aCliff;');
        s.fragmentShader = 'varying float vCliff; uniform vec3 uTint, uAirC; uniform float uAir;\n' + s.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
            { float s1 = n3(vec3(vQ.x*.01, vQ.y*.35 + n3(vQ*.02)*5., vQ.z*.01)), s2 = n3(vQ*vec3(.07, .02, .07));
              vec3 rock = mix(vec3(.075, .066, .055), vec3(.24, .215, .18), s1*.6 + s2*.4)*mix(.45, 1., smoothstep(0., 6., vQ.y));
              diffuseColor.rgb = mix(diffuseColor.rgb*uTint, rock, smoothstep(.42, .62, vCliff + (n3(vQ*.045) - .5)*.55)); }`)
            .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uAirC, 1. - exp(-length(vViewPosition)*uAir));');
    };
    m.customProgramCacheKey = () => 'terra';
    return m;
}
