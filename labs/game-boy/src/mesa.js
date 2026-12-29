// O tampo da mesa: foto de nogueira do Poly Haven (walnut_veneer_02, CC0) recortada na resolução original, 8,2
// pontos por milímetro. O shader amplia a foto sem serrilhar, tira dela o relevo e o brilho dos poros e soma a
// fibra fina que aparece quando a tela tem mais pontos que a foto.
import * as THREE from 'three';

const FOTO = { w: 375, h: 281.25 }; // milímetros que o recorte cobre: passa da maior vista, então não se repete

const FUNCOES = `
    varying vec2 mm; uniform float dia;
    float azar(vec2 p){ vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float veio(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
    // Leitura cúbica: a foto ampliada não mostra os losangos da interpolação comum.
    #define LE(p) textureLod(map, p, 0.).rgb
    vec3 foto(vec2 uv, vec2 n){
        vec2 p = uv * n - .5, i = floor(p), f = p - i, g = f * f, h = g * f;
        vec2 a = (1. - f) * (1. - f) * (1. - f) / 6., b = (4. - 6. * g + 3. * h) / 6., c = (1. + 3. * f + 3. * g - 3. * h) / 6., d = h / 6.;
        vec2 s = a + b, t = c + d, u = (i - .5 + b / s) / n, v = (i + 1.5 + d / t) / n;
        return (LE(u) * s.x + LE(vec2(v.x, u.y)) * t.x) * s.y + (LE(vec2(u.x, v.y)) * s.x + LE(v) * t.x) * t.y;
    }`;

export function criaMesa(MESA, fino) {
    const dia = { value: 1 };
    const madeira = new THREE.MeshStandardMaterial({ color: '#8d6a4e', roughness: .46 });
    const pronta = new THREE.TextureLoader().loadAsync(new URL(fino ? '../assets/nogueira.webp' : '../assets/nogueira-2k.webp', import.meta.url).href).then(t => {
        t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
        madeira.map = t; madeira.needsUpdate = true;
    }).catch(() => { /* sem a foto o tampo fica liso, e o jogo segue */ });

    madeira.customProgramCacheKey = () => 'tampo';
    madeira.onBeforeCompile = s => {
        s.uniforms.dia = dia;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 mm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nmm = position.xy;');
        const troca = (de, para) => { s.fragmentShader = s.fragmentShader.replace(`#include <${de}>`, para); };
        troca('map_pars_fragment', `#include <map_pars_fragment>\n#ifdef USE_MAP\n${FUNCOES}\n#endif`);
        troca('map_fragment', `
            float altura = 0., fibra = 0.;
            #ifdef USE_MAP
            {
                vec3 tom = texture2D(map, vMapUv).rgb;
                vec2 n = vec2(textureSize(map, 0));
                // Só amplia com capricho quando a tela tem mais pontos que a foto. A leitura cúbica amacia, e a
                // diferença para a comum devolve o fio dos poros.
                if (fwidth(vMapUv.y) * n.y < .9) { vec3 macia = foto(vMapUv, n); tom = max(macia + (tom - macia) * 2.2, .01); }
                altura = dot(tom, vec3(.3, .6, .1));
                // Fibra mais fina que a foto. Some sozinha quando fica menor que um ponto da tela.
                float perto = clamp(.11 / fwidth(mm.y) - .6, 0., 1.);
                if (perto > 0.) fibra = (veio(mm * vec2(.9, 13.)) + veio(mm * vec2(1.7, 27.) + 40.) - 1.) * perto;
                // Verniz: fecha as sombras da madeira crua da foto.
                tom = pow(tom / .32, vec3(1.5)) * .32;
                tom *= 1. + fibra * .2;
                diffuseColor.rgb *= tom;
            }
            #endif`);
        troca('roughnessmap_fragment', `
            float roughnessFactor = roughness;
            #ifdef USE_MAP
            roughnessFactor = clamp(roughness + (.3 - altura) * .9 + fibra * .08, .28, .9);
            #endif`);
        // Poro é buraco: o tom da foto serve de altura. A mesa está sempre de frente, então milímetro e tela têm os mesmos eixos.
        troca('normal_fragment_maps', `
            #ifdef USE_MAP
            normal = normalize(vec3(-vec2(dFdx(altura) / dFdx(mm.x), dFdy(altura) / dFdy(mm.y)) * .3, 1.));
            #endif`);
        // A janela fica no alto, à esquerda: a luz cai aos poucos até o canto oposto.
        troca('opaque_fragment', `
            #ifdef USE_MAP
            outgoingLight *= mix(mix(1.12, .8, smoothstep(40., 330., length((mm - vec2(-150., 110.)) * vec2(.8, 1.)))), mix(1.1, .72, smoothstep(30., 260., length(mm - vec2(70., 60.)))), 1. - dia);
            #endif
            #include <opaque_fragment>`);
    };

    const tampo = new THREE.Mesh(new THREE.PlaneGeometry(2400, 1600), madeira);
    const p = tampo.geometry.attributes.position, uv = tampo.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / FOTO.w + .5, p.getY(i) / FOTO.h + .5);
    tampo.position.z = MESA;
    tampo.receiveShadow = true;
    return {
        tampo, pronta,
        tema(escuro) { dia.value = escuro ? 0 : 1; madeira.color.set(escuro ? '#9c8d7e' : '#c1ada0'); }
    };
}
