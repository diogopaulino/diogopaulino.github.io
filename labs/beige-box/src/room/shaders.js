import * as THREE from 'three';

// margem preta entre a imagem e a borda do vidro (o mesmo valor vale para o ponteiro)
export const AREA = [.945, .925];
const vazio = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };

// Tubo: grade de fósforo (abertura no monitor, máscara em fenda na TV), feixe com perfil de varredura,
// convergência e brilho caindo nas bordas. Os padrões somem quando ficam menores que um pixel.
export function telaCrt(o, luz, sala, tv) {
    const u = { uTela: { value: vazio() }, uGanho: { value: 1 }, uLiga: { value: 0 }, uTempo: { value: 0 }, uRes: { value: new THREE.Vector2(tv ? 640 : 1024, tv ? 480 : 768) } };
    o.material = luz.material(o.material, sala, null, {
        unico: o.uuid, vivo: 1, contato: 0, tag: tv ? 'crtv' : 'crt', uniforms: u,
        vertDecl: 'varying vec2 vTela;', vert: 'vTela = uv;',
        decl: `varying vec2 vTela; uniform sampler2D uTela; uniform float uGanho, uLiga, uTempo; uniform vec2 uRes;
        vec3 bbTela(vec2 s) {
            float ab = uLiga;
            vec2 q = (s - .5)${tv ? '' : ` / vec2(${AREA})`};
            float ys = max(smoothstep(.0, .55, ab), .004), xs = max(smoothstep(-.1, .3, ab), .01);
            q /= vec2(xs, ys);
            if (abs(q.x) > .5 || abs(q.y) > .5) return vec3(0.);
            vec2 p = q + .5;
            vec2 cv = q * ${tv ? '.0014' : '.00035'};
            vec3 c = vec3(texture2D(uTela, p + cv).r, texture2D(uTela, p).g, texture2D(uTela, p - cv).b);
            c = mix(c, vec3(1.), (1. - smoothstep(.0, .7, ab)) * .8) * (1. + 5. * (1. - smoothstep(.05, .5, ab)));
            float ly = s.y * uRes.y, fy = fwidth(ly);
            float feixe = .5 + .5 * cos(6.28318 * (ly - .5));
            float lum = dot(c, vec3(.3, .6, .1));
            c *= mix(1., mix(${tv ? '.30' : '.55'}, 1.22, pow(feixe, mix(1.4, .6, lum))), 1. - smoothstep(.22, .55, fy));
            float mx = s.x * uRes.x * ${tv ? '.95' : '1.18'}, fx = fwidth(mx);
            vec3 tri = clamp(1.7 - 3.4 * abs(fract(vec3(mx, mx - .3333, mx - .6667)) - .5), 0., 1.);
            ${tv ? 'float fen = step(.10, fract(s.y * uRes.y * .75 + floor(mx) * .5)); tri *= mix(.55, 1., fen);' : ''}
            c *= mix(vec3(1.), tri * 1.75 + .08, (1. - smoothstep(.20, .50, fx)) * .85);
            c *= (1. - dot(q, q) * .42) * smoothstep(0., .03, ab);
            return c;
        }`,
        emite: 'totalEmissiveRadiance += (bbTela(vTela) + vec3(.012, .013, .014) * smoothstep(.3, 1., uLiga)) * uGanho;'
    });
    return u;
}

// LCD monocromático do celular: pixel em relevo, com sombra no refletor, e luz de fundo verde
export function telaLcd(o, luz, sala) {
    const u = { uTela: { value: vazio() }, uFundo: { value: 0 } };
    o.material = luz.material(o.material, sala, null, {
        unico: o.uuid, vivo: 1, contato: 0, tag: 'lcd', uniforms: u,
        vertDecl: 'varying vec2 vTela;', vert: 'vTela = uv;',
        decl: 'varying vec2 vTela; uniform sampler2D uTela; uniform float uFundo;',
        emite: `vec3 bbT = texture2D(uTela, vTela).rgb;
            float bbS = dot(texture2D(uTela, vTela - vec2(.004, .006)).rgb, vec3(.333));
            diffuseColor.rgb = bbT * mix(.72, 1., smoothstep(.1, .6, bbS));
            totalEmissiveRadiance += diffuseColor.rgb * vec3(.62, 1.05, .20) * uFundo;`
    });
    return u;
}

// Lava: seis gotas de cera como campo escalar, marcha de raio dentro do vidro
export function lava(o, luz, sala, base) {
    const u = { uGota: { value: Array.from({ length: 7 }, () => new THREE.Vector4(0, .12, 0, .012)) }, uLava: { value: 1 }, uGanho: { value: 1 }, uOlho: { value: new THREE.Vector3() }, uBase: { value: base } };
    o.material = luz.material(o.material, sala, null, {
        unico: o.uuid, vivo: 1, contato: 0, tag: 'lava', uniforms: u,
        vertDecl: 'varying vec3 vLoc; uniform vec3 uBase;', vert: 'vLoc = (modelMatrix * vec4(position, 1.)).xyz - uBase;',
        decl: `varying vec3 vLoc; uniform vec4 uGota[7]; uniform float uLava, uGanho; uniform vec3 uOlho, uBase;
        float bbCampo(vec3 p) { float s = 0.; for (int i = 0; i < 7; i++) { vec3 d = p - uGota[i].xyz; s += uGota[i].w * uGota[i].w / (dot(d, d) + 1e-6); } return s; }`,
        emite: `{
            vec3 ro = vLoc, rd = normalize(vLoc + uBase - uOlho);
            float t = 0., cheio = 0.; vec3 hit = ro;
            for (int i = 0; i < 34; i++) {
                vec3 p = ro + rd * t;
                float r = length(p.xz);
                if (i > 2 && (r > .0425 || p.y < .1 || p.y > .305)) break;
                if (bbCampo(p) > 1.) { cheio = 1.; hit = p; break; }
                t += .0026;
            }
            float h = clamp((ro.y - .1) / .2, 0., 1.);
            vec3 liq = mix(vec3(1.9, .42, .04), vec3(.62, .05, .10), smoothstep(0., .9, h)) * .75;
            vec3 e = vec3(.0012, 0., 0.);
            vec3 n = normalize(vec3(bbCampo(hit - e.xyy) - bbCampo(hit + e.xyy), bbCampo(hit - e.yxy) - bbCampo(hit + e.yxy), bbCampo(hit - e.yyx) - bbCampo(hit + e.yyx)));
            float hh = clamp((hit.y - .1) / .2, 0., 1.);
            vec3 cera = mix(vec3(6.5, 1.7, .14), vec3(1.5, .10, .02), smoothstep(-.05, 1., hh)) * (.62 + .38 * dot(n, vec3(0., -1., 0.))) + pow(1. - abs(dot(n, rd)), 2.5) * vec3(.9, .16, .02);
            totalEmissiveRadiance += mix(liq, cera, cheio) * uLava * uGanho;
            diffuseColor.rgb = mix(vec3(.12, .01, .01), vec3(.45, .06, .02), cheio);
        }`
    });
    return u;
}
