/**
 * atmosphere — céu do Atlântico Norte: dispersão física, nuvens volumétricas, Via Láctea e Lua de abril de 1912.
 *
 * Dispersão (Hillaire, 2020): Rayleigh H = 8 km, Mie H = 1,2 km e ozônio em tenda a 25 km. O ozônio dá o azul do crepúsculo.
 *   T(a→b) = exp(−∫ σₜ ds)      L = ∫ T(0→t) · [T☉ · (σR pR + σM pM) + Ψ · (σR + σM)] dt
 *   Ψ = L₂ / (1 − f)            segunda ordem somada em série geométrica (múltiplo espalhamento)
 * O céu passa ainda por L / (1 + L/Lw), Lw = 3,2 × a média: é o ganho local da retina, que evita estourar o horizonte no poente.
 * As tabelas de T e Ψ nascem uma vez no JS; a GPU só integra um mapa 192×128 do céu quando o Sol se move.
 *
 * Adaptação: do meio-dia à noite a luz cai um milhão de vezes. O olho comprime isso, e aqui a radiância toda (Sol, céu, nuvem)
 * é multiplicada por G = (E/E₀)^(p − 1), com p = 0,3. As cores seguem a física; só a escala é a da retina.
 *
 * Nuvens: cúmulos marchados em um mapa panorâmico, em faixas, e trocados com fusão. O domo lê o mapa pronto (2 amostras).
 * O mapa guarda luz e não cor: r = Sol espalhado, g = luz do céu, b = cirro, a = opacidade.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const RG = 6360;
const RT = 6460;
const E0 = 4.15;                                                              // irradiância do Sol fora da atmosfera, na escala da cena
const SKY = 1.45;
const BR = [.005802, .013558, .0331];
const BM = .0030;
const BME = .0033;
const BO = [.0014, .00145, .0001];                                            // Chappuis pesada para os primários sRGB: com 680/550/440 nm o crepúsculo sai roxo
const D2R = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- tabelas no JS
const TW = 128, TH = 48, MW = 28, MH = 12;
const HH = Math.sqrt(RT * RT - RG * RG);
const dens = (h) => [Math.exp(-h / 8), Math.exp(-h / 1.2), Math.max(0, 1 - Math.abs(h - 25) / 15)];
const ext = (d, c) => BR[c] * d[0] + BME * d[1] + BO[c] * d[2];

function transTable() {
    const o = new Float32Array(TW * TH * 4);
    for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
        const rho = HH * j / (TH - 1);
        const r = Math.sqrt(rho * rho + RG * RG);
        const d0 = RT - r;
        const d = d0 + (rho + HH - d0) * i / (TW - 1);
        const mu = d < 1e-6 ? 1 : clamp((HH * HH - rho * rho - d * d) / (2 * r * d), -1, 1);
        const t = [0, 0, 0];
        for (let k = 0; k < 40; k++) {
            const a = k / 40, b = (k + 1) / 40, s = d * (a * a + b * b) * .5, ds = d * (b * b - a * a);
            const q = dens(Math.max(0, Math.sqrt(r * r + s * s + 2 * r * mu * s) - RG));
            for (let c = 0; c < 3; c++) t[c] += ext(q, c) * ds;
        }
        o.set([Math.exp(-t[0]), Math.exp(-t[1]), Math.exp(-t[2]), 1], (j * TW + i) * 4);
    }
    return o;
}

function lookup(tab, w, h, u, v, out) {
    const x = clamp(u) * (w - 1), y = clamp(v) * (h - 1), i = Math.min(w - 2, x | 0), j = Math.min(h - 2, y | 0), fx = x - i, fy = y - j;
    for (let c = 0; c < 3; c++) {
        const k = (j * w + i) * 4 + c;
        out[c] = (tab[k] * (1 - fx) + tab[k + 4] * fx) * (1 - fy) + (tab[k + w * 4] * (1 - fx) + tab[k + w * 4 + 4] * fx) * fy;
    }
    return out;
}

let tabT = null;
let tabM = null;
/** Transmitância até o Sol; o disco de 0,53° some aos poucos atrás do horizonte. */
function sunTrans(h, mu, out) {
    const r = RG + Math.max(0, h);
    const rho = Math.sqrt(Math.max(0, r * r - RG * RG));
    const d = Math.max(0, -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT)));
    const d0 = RT - r;
    lookup(tabT, TW, TH, (d - d0) / (rho + HH - d0), rho / HH, out);
    const dip = -Math.sqrt(Math.max(0, 1 - (RG / r) * (RG / r)));
    const v = ss(-.0047, .0047, mu - dip);
    out[0] *= v; out[1] *= v; out[2] *= v;
    return out;
}

function multiTable() {
    const o = new Float32Array(MW * MH * 4);
    const t = [0, 0, 0];
    for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
        const ms = -.3 + 1.3 * i / (MW - 1), r = RG + .01 + 60 * (j / (MH - 1)) ** 2, sx = Math.sqrt(1 - ms * ms);
        const L = [0, 0, 0], F = [0, 0, 0];
        for (let a = 0; a < 8; a++) for (let b = 0; b < 6; b++) {
            const mu = 1 - 2 * (a + .5) / 8, st = Math.sqrt(1 - mu * mu), dx = st * Math.cos((b + .5) / 6 * Math.PI);
            const dg = r * r * (mu * mu - 1) + RG * RG, ground = mu < 0 && dg > 0;
            const end = ground ? -r * mu - Math.sqrt(dg) : -r * mu + Math.sqrt(r * r * (mu * mu - 1) + RT * RT);
            const T = [1, 1, 1];
            for (let k = 0; k < 14; k++) {
                const p = k / 14, q = (k + 1) / 14, s = end * (p * p + q * q) * .5, ds = end * (q * q - p * p);
                const y = r + mu * s, x = dx * s, rr = Math.hypot(y, x, st * s * Math.sin((b + .5) / 6 * Math.PI)), d = dens(Math.max(0, rr - RG));
                sunTrans(rr - RG, (y * ms + x * sx) / rr, t);
                for (let c = 0; c < 3; c++) {
                    const sc = BR[c] * d[0] + BM * d[1], e = Math.max(1e-9, ext(d, c)), g = (1 - Math.exp(-e * ds)) / e * T[c];
                    L[c] += t[c] * sc * .0795775 * g; F[c] += sc * g; T[c] *= Math.exp(-e * ds);
                }
            }
        }
        for (let c = 0; c < 3; c++) o[(j * MW + i) * 4 + c] = (L[c] / 48) / (1 - Math.min(.95, F[c] / 48));
    }
    return o;
}

const half = (a, w, h) => {
    const d = new Uint16Array(a.length);
    for (let i = 0; i < a.length; i++) d[i] = THREE.DataUtils.toHalfFloat(a[i]);
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
};

/** Radiância do céu limpo na direção de elevação `mu` = sen(el) e cosseno `cs` até o Sol, mesma integral da GPU. */
function radiance(mu, cs, mus, out) {
    const r = RG + .03, end = -r * mu + Math.sqrt(r * r * (mu * mu - 1) + RT * RT), T = [1, 1, 1], t = [0, 0, 0], m = [0, 0, 0];
    const pr = .0596831 * (1 + cs * cs), g = .78, pm = .0795775 * (1 - g * g) / Math.pow(1 + g * g - 2 * g * cs, 1.5);
    out[0] = out[1] = out[2] = 0;
    for (let k = 0; k < 18; k++) {
        const p = k / 18, q = (k + 1) / 18, s = end * (p * p + q * q) * .5, ds = end * (q * q - p * p);
        const rr = Math.sqrt(r * r + s * s + 2 * r * mu * s), h = Math.max(0, rr - RG), d = dens(h), ms = (r * mus + s * cs) / rr;
        sunTrans(h, ms, t); lookup(tabM, MW, MH, (ms + .3) / 1.3, Math.sqrt(h / 60), m);
        for (let c = 0; c < 3; c++) {
            const e = Math.max(1e-9, ext(d, c)), S = t[c] * (BR[c] * d[0] * pr + BM * d[1] * pm) + m[c] * (BR[c] * d[0] + BM * d[1]);
            out[c] += T[c] * S * (1 - Math.exp(-e * ds)) / e; T[c] *= Math.exp(-e * ds);
        }
    }
    return out;
}

// ---------------------------------------------------------------- shaders
const QV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const f = (v) => v.toFixed(6);

const VIEW = /* glsl */ `
    uniform sampler2D tT, tM; uniform float uMuS, uE, uLw, uSat; varying vec2 vUv;
    const float RG = ${f(RG)}, RT = ${f(RT)}, HH = ${f(HH)};
    vec3 look(sampler2D t, vec2 u, vec2 n){ return texture2D(t, (clamp(u, 0., 1.)*(n - 1.) + .5)/n).rgb; }
    vec3 sunT(float h, float mu){
        float r = RG + h, rho = sqrt(max(0., h*(2.*RG + h))), d = max(0., -r*mu + sqrt(max(0., r*r*(mu*mu - 1.) + RT*RT))), d0 = RT - r;
        float dip = -sqrt(max(0., 1. - (RG/r)*(RG/r)));
        return look(tT, vec2((d - d0)/(rho + HH - d0), rho/HH), vec2(${TW}., ${TH}.))*smoothstep(-.0047, .0047, mu - dip);
    }
    void main(){
        vec2 u = clamp((vUv*vec2(192., 128.) - .5)/vec2(191., 127.), 0., 1.);
        float el = u.y*u.y*1.5707963, ca = 1. - 2.*u.x*u.x, mu = sin(el), cs = clamp(mu*uMuS + cos(el)*sqrt(1. - uMuS*uMuS)*ca, -1., 1.);
        float r = RG + .03, b = r*mu, end = -b + sqrt(b*b - r*r + RT*RT);
        float pr = .0596831*(1. + cs*cs), pm = .0795775*${f(1 - .78 * .78)}/pow(${f(1 + .78 * .78)} - 1.56*cs, 1.5);
        vec3 T = vec3(1.), L = vec3(0.);
        for (int k = 0; k < 30; k++) {
            float p = float(k)/30., q = float(k + 1)/30., s = end*(p*p + q*q)*.5, ds = end*(q*q - p*p);
            float rr = sqrt(r*r + s*s + 2.*b*s), h = max(0., rr - RG), ms = (r*uMuS + s*cs)/rr;
            float dR = exp(-h/8.), dM = exp(-h/1.2), dO = max(0., 1. - abs(h - 25.)/15.);
            vec3 sR = vec3(${BR.map(f)})*dR; float sM = ${f(BM)}*dM; vec3 e = max(vec3(1e-9), sR + ${f(BME)}*dM + vec3(${BO.map(f)})*dO);
            vec3 S = sunT(h, ms)*(sR*pr + sM*pm) + look(tM, vec2((ms + .3)/1.3, sqrt(h/60.)), vec2(${MW}., ${MH}.))*(sR + sM);
            vec3 x = exp(-e*ds); L += T*S*(1. - x)/e; T *= x;
        }
        L *= uE; float l = dot(L, vec3(.2126, .7152, .0722)); L = mix(vec3(l), L, uSat)/(1. + l/uLw); gl_FragColor = vec4(L, 1.);
    }`;

// ruído de Perlin-Worley repetível em 3D: r = forma, g, b, a = Worley em oitavas
const NOISE = /* glsl */ `
    uniform float uZ; varying vec2 vUv;
    vec3 h3(vec3 p){ uvec3 q = uvec3(ivec3(p) + 1024)*uvec3(1597334673U, 3812015801U, 2798796415U); uint n = q.x^q.y^q.z; return vec3(uvec3(n)*uvec3(1597334673U, 3812015801U, 2798796415U))*(1./float(0xffffffffU)); }
    float worley(vec3 p, float n){ p *= n; vec3 i = floor(p), w = fract(p); float d = 1.; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) { vec3 o = vec3(a, b, c), r = o + h3(mod(i + o, n)) - w; d = min(d, dot(r, r)); } return 1. - sqrt(d); }
    float grad(vec3 i, vec3 w, vec3 o, float n){ return dot(h3(mod(i + o, n))*2. - 1., w - o); }
    float perlin(vec3 p, float n){ p *= n; vec3 i = floor(p), w = fract(p), u = w*w*w*(w*(w*6. - 15.) + 10.); vec2 e = vec2(0., 1.);
        return mix(mix(mix(grad(i,w,e.xxx,n), grad(i,w,e.yxx,n), u.x), mix(grad(i,w,e.xyx,n), grad(i,w,e.yyx,n), u.x), u.y), mix(mix(grad(i,w,e.xxy,n), grad(i,w,e.yxy,n), u.x), mix(grad(i,w,e.xyy,n), grad(i,w,e.yyy,n), u.x), u.y), u.z); }
    void main(){
        vec3 p = vec3(vUv, uZ);
        float pf = 0., a = 1.; for (int k = 0; k < 4; k++) { pf += a*perlin(p, 4.*exp2(float(k))); a *= .55; } pf = clamp(pf*.62 + .5, 0., 1.);
        float w0 = worley(p, 5.)*.625 + worley(p, 10.)*.25 + worley(p, 20.)*.125, w1 = worley(p, 8.)*.625 + worley(p, 16.)*.25 + worley(p, 30.)*.125;
        gl_FragColor = vec4(clamp((pf - w0 + 1.)/(2. - w0)*1.9 - .72, 0., 1.), w0, w1, clamp(pf, 0., 1.));
    }`;

const MAP = 'float mapV(float el){ return pow(clamp(el*.63661977, 0., 1.), .55); }';

const CLOUD = /* glsl */ `
    precision highp sampler3D;
    uniform sampler3D tN; uniform vec3 uSun; uniform vec2 uDrift; uniform float uCover, uCirrus, uBand, uJit; varying vec2 vUv;
    const float R = 6371., B = .95, H = 1.35;
    float cover(vec2 p){ float a = texture(tN, vec3(p/46., .37)).a, b = texture(tN, vec3(p/17. + .4, .71)).a; return clamp(uCover*1.3 - .16 + (a - .5)*1.5 + (b - .5)*.9, 0., 1.); }
    float dense(vec3 p, float h, float c, bool fine){
        float top = .3 + .7*c, y = h/top; if (y > 1.) return 0.;
        float n = texture(tN, p/5.6).r, prof = smoothstep(0., .07, h)*(1. - y*y*y);
        float d = clamp((n*prof - (1. - c)*.82)/(.12 + c*.4), 0., 1.);
        if (fine && d > 0.) { float e = texture(tN, p/1.55 + .3).b*.65 + texture(tN, p/.52).b*.35; d = clamp((d - (1. - e)*.62*(1. - d*.6))/.55, 0., 1.); }
        return d;
    }
    void main(){
        float az = (vUv.x - .5)*6.2831853, el = pow(vUv.y, 1./.55)*1.5707963; vec3 dir = vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az));
        vec4 o = vec4(0.);
        float b = R*dir.y, far = sqrt(b*b + 2.*R*(B + H)) - b, t = sqrt(b*b + 2.*R*B) - b;
        if (uCover > .01) {
            float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uJit), T = 1., sun = 0., amb = 0., reach = 0.; t += jit*.4*max(.04, t*.012);
            for (int i = 0; i < 96; i++) {
                if (t > min(far, 95.) || T < .015) break;
                float dt = max(.04, t*.012); vec3 p = dir*t; p.y += t*t*(1. - dir.y*dir.y)/(2.*R); float h = (p.y - B)/H; p.xz += uDrift;
                float c = cover(p.xz);
                if (c > .16) {
                    float d = dense(p, h, c, true);
                    if (d > .004) {
                        float tau = 0.; for (int k = 1; k <= 4; k++) { float s = .055*float(k*k); vec3 q = p + uSun*s; float hh = (q.y - B)/H; if (hh > 1. || hh < 0.) break; tau += dense(q, hh, c, false)*.055*float(2*k - 1)*24.; }
                        float ds = d*30.*dt, x = exp(-ds), lit = exp(-tau)*.72 + exp(-tau*.28)*.3 + exp(-tau*.07)*.12;
                        lit *= 1. - .55*exp(-d*30.*.09);
                        sun += T*(1. - x)*lit; amb += T*(1. - x)*(.42 + .58*smoothstep(0., .75, h)); reach += T*(1. - x)*t; T *= x;
                    }
                    t += dt;
                } else t += dt*1.7;
            }
            float a = 1. - T, k = a > 0. ? exp(-reach/max(a, 1e-3)/52.) : 0.; k *= smoothstep(.006, .03, el);
            o = vec4(sun*k, amb*k, 0., a*k);
        }
        if (uCirrus > .01) {
            float tc = sqrt(b*b + 2.*R*8.6) - b; vec2 p = dir.xz*tc + uDrift*2.; p = mat2(.83, -.56, .56, .83)*p;
            vec2 w = texture(tN, vec3(p/70., .13)).ra - .5; vec2 q = vec2(p.x/95., p.y/17.) + w*.33;
            float n = texture(tN, vec3(q, .52)).a*.6 + texture(tN, vec3(q*vec2(1.7, 3.1) + w*.4, .24)).a*.4, field = texture(tN, vec3(p/210., .83)).a;
            float fil = texture(tN, vec3(vec2(p.x/22., p.y/3.1) + w*1.6, .66)).b;
            float c = smoothstep(1.02 - uCirrus*.75, 1.35 - uCirrus*.45, n + (field - .5)*.95 + .28)*(.35 + .9*fil);
            o.b = clamp(c, 0., 1.)*.8*exp(-tc/170.)*smoothstep(.004, .06, el);
        }
        if (uBand > .01) {
            float e = el*57.29578; float w = texture(tN, vec3(az*.34, .2, .5)).a - .5, l = texture(tN, vec3(az*.21 + e*.013, e*.115 + w*.25, .35)).a, g = texture(tN, vec3(az*1.9 + w, e*.52, .9)).b;
            float c = smoothstep(.5, .74, l + g*.16)*smoothstep(-.1, .9, e)*(1. - smoothstep(3.2, 9., e)); o.b = max(o.b, c*uBand*.85);
        }
        gl_FragColor = o;
    }`;

// Via Láctea em coordenadas galácticas (l, b ±40°): disco, bojo, Grande Fenda, Saco de Carvão e nuvens estelares
const MILKY = /* glsl */ `
    precision highp sampler3D;
    uniform sampler3D tN; varying vec2 vUv;
    float n(vec2 p, float z){ return texture(tN, vec3(p, z)).a; }
    float blob(float l, float b, vec3 c, float s){ float d = l - c.x; d -= 360.*floor(d/360. + .5); return s*exp(-(d*d + (b - c.y)*(b - c.y)*2.2)/(c.z*c.z)); }
    void main(){
        float l = vUv.x*360., b = (vUv.y - .5)*80., L = l - 360.*floor(l/360. + .5); vec2 p = vec2(l/360., b/360.);
        float w = 5.2 + 5.*exp(-L*L/900.) + (n(p*6., .1) - .5)*3.; float disc = exp(-pow(abs(b)/w, 1.35))*(.36 + .64*exp(-abs(L)/62.) + .16*cos(l*.01745));
        disc += blob(l, b, vec3(0., -3., 13.), .9) + blob(l, b, vec3(27., -2.5, 6.), .5) + blob(l, b, vec3(75., 1., 9.), .42) + blob(l, b, vec3(287., -1., 8.), .4) + blob(l, b, vec3(330., -1., 10.), .28);
        float grain = n(p*22., .3)*.6 + n(p*60., .6)*.4; disc *= .45 + 1.1*grain;
        float rift = (n(vec2(p.x*7., p.y*12.), .8) - .5)*13.; float d = exp(-pow((b - 1.6 - rift*.32 - L*.028)/(2. + 1.6*n(p*14., .45)), 2.))*smoothstep(95., 55., abs(L - 12.));
        d = max(d, smoothstep(.54, .72, n(p*17., .22))*.55*exp(-abs(b)/7.)); d = max(d, blob(l, b, vec3(303., -.5, 3.4), .9));
        disc *= 1. - .86*clamp(d, 0., 1.);
        float dust = texture(tN, vec3(p*150., .5)).b; disc *= .85 + .4*smoothstep(.45, .8, dust);
        gl_FragColor = vec4(vec3(1., .93, .83)*disc*.5, 1.);
    }`;

/** Céu completo na direção d: usado pelo domo, pelo panorama (reflexo, neblina) e pela luz ambiente. */
const SKYCOL = /* glsl */ `
    uniform sampler2D tView, tCloA, tCloB, tMilky; uniform float uCloMix, uCloOn, uNightA; uniform vec2 uSunAz; uniform vec3 uSunDir, uCumSun, uCumAmb, uCirSun, uNight0, uNight1; uniform mat3 uGal;
    ${MAP}
    vec3 clearSky(vec3 d){ float el = asin(clamp(d.y, 0., 1.)); float c = dot(d.xz, uSunAz)/max(1e-5, length(d.xz)); vec2 u = vec2(sqrt(max(0., .5 - .5*c)), sqrt(el*.63661977)); return texture2D(tView, (u*vec2(191., 127.) + .5)/vec2(192., 128.)).rgb; }
    vec3 night(vec3 d, float milky){
        float e = max(0., d.y), glow = exp(-pow((e - .12)/.2, 2.)); vec3 c = mix(uNight0, uNight1, glow);
        if (milky > 0.) { vec3 g = uGal*d; float b = asin(clamp(g.z, -1., 1.))*57.29578; if (abs(b) < 40.) { vec3 m = texture2D(tMilky, vec2(atan(g.y, g.x)*.15915494, b/80. + .5)).rgb; c += m*milky*smoothstep(40., 26., abs(b))*exp(-.16/max(.05, e + .02)); } }
        return c*uNightA;
    }
    vec4 clouds(vec3 d){
        if (uCloOn < .5 || d.y < .003) return vec4(0.);
        vec2 uv = vec2(atan(d.z, d.x)*.15915494 + .5, mapV(asin(clamp(d.y, 0., 1.)))); vec4 c = mix(texture2D(tCloA, uv), texture2D(tCloB, uv), uCloMix);
        float mu = dot(d, uSunDir), ph = .62 + .2*mu*mu + min(2.4, .1*.51/pow(1.49 - 1.4*mu, 1.5)), pc = .5 + .25*mu*mu + min(3., .16*.4375/pow(1.5625 - 1.5*mu, 1.5));
        vec3 col = uCumSun*c.r*ph + uCumAmb*c.g; float ca = c.b*(1. - c.a); return vec4(col + (uCirSun*pc + uCumAmb*.55)*ca, c.a + ca*.55);
    }`;

const STATE = { cumulus: 0, cirrus: 0, band: 0 };

/**
 * Mesma interface de shared/gfx/sky (dome, lut, uniforms, setSun, update, flush, night, daylight, lightColor…), com o que o lab usa a mais:
 *   setWeather(T)               tempo de cada dia da viagem, segundo os relatos
 *   setBodies(T, lat, lst)      Lua e Via Láctea na posição real
 *   lut                         panorama 128×64 borrado, para a neblina do pós
 *   exposure                    fotômetro (céu + Sol)
 *   rough                       panorama 256×128 com mips e o céu espelhado abaixo do horizonte, para reflexos borrados
 */
export function createAtmosphere({ renderer, scene, north, east, tier = 'high', software = false, ground = 0x24343c, envIntensity = 1 }) {
    tabT ??= transTable();
    tabM ??= multiTable();
    const texT = half(tabT, TW, TH);
    const texM = half(tabM, MW, MH);
    const hf = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter };
    const viewRT = new THREE.WebGLRenderTarget(192, 128, hf);
    const lutRT = new THREE.WebGLRenderTarget(512, 256, { ...hf, wrapS: THREE.RepeatWrapping, colorSpace: THREE.LinearSRGBColorSpace });
    lutRT.texture.mapping = THREE.EquirectangularReflectionMapping;
    const roughRT = new THREE.WebGLRenderTarget(256, 128, { ...hf, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    const fogRT = new THREE.WebGLRenderTarget(128, 64, { ...hf, wrapS: THREE.RepeatWrapping });
    const [CW, CH] = tier === 'low' || software ? [1536, 224] : tier === 'medium' ? [3072, 384] : [4096, 512];
    const N3 = tier === 'low' ? 48 : 64;
    const quad = new FullScreenQuad();
    const draw = (m, rt, layer) => { const p = renderer.getRenderTarget(); const l = renderer.getActiveCubeFace(); renderer.setRenderTarget(rt, layer); quad.material = m; quad.render(renderer); renderer.setRenderTarget(p, l); };
    const qm = (fragmentShader, uniforms = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: QV, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });

    // ruído e Via Láctea: uma vez só
    const noise = new THREE.WebGL3DRenderTarget(N3, N3, N3, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    noise.texture.wrapS = noise.texture.wrapT = noise.texture.wrapR = THREE.RepeatWrapping;
    const noiseMat = qm(NOISE, { uZ: { value: 0 } });
    for (let z = 0; z < N3; z++) { noiseMat.uniforms.uZ.value = (z + .5) / N3; draw(noiseMat, noise, z); }
    noiseMat.dispose();
    const milky = new THREE.WebGLRenderTarget(1024, 256, { depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const milkyMat = qm(MILKY, { tN: { value: noise.texture } });
    draw(milkyMat, milky);
    milkyMat.dispose();

    let cloudRT = null;
    const u = {
        tView: { value: viewRT.texture }, tCloA: { value: null }, tCloB: { value: null }, tMilky: { value: milky.texture }, uCloMix: { value: 0 }, uCloOn: { value: 0 }, uNightA: { value: 0 },
        uSunAz: { value: new THREE.Vector2(1, 0) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uCumSun: { value: new THREE.Color() }, uCumAmb: { value: new THREE.Color() }, uCirSun: { value: new THREE.Color() },
        uNight0: { value: new THREE.Color(.0034, .0050, .0088) }, uNight1: { value: new THREE.Color(.0088, .0134, .0208) }, uGal: { value: new THREE.Matrix3() },
        uSunCol: { value: new THREE.Color() }, uMilk: { value: .025 }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, uMoonC: { value: new THREE.Color() }, uGroundColor: { value: new THREE.Color(ground) },
        uMoonDir: { value: new THREE.Vector3() }, uNightTint: { value: new THREE.Color() }                                  // aceitos por compatibilidade, sem efeito
    };
    const viewMat = qm(VIEW, { tT: { value: texT }, tM: { value: texM }, uMuS: { value: 1 }, uE: { value: 1 }, uLw: { value: 1 }, uSat: { value: 1 } });
    const cloudMat = qm(CLOUD, { tN: { value: noise.texture }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uDrift: { value: new THREE.Vector2() }, uCover: { value: 0 }, uCirrus: { value: 0 }, uBand: { value: 0 }, uJit: { value: 0 } });
    const lutMat = qm(/* glsl */ `
        varying vec2 vUv; uniform vec3 uGroundColor; uniform float uFloor; ${SKYCOL}
        void main(){
            float phi = (vUv.x - .5)*6.2831853, el = (vUv.y - .5)*3.14159265; vec3 dir = vec3(cos(el)*cos(phi), sin(el), cos(el)*sin(phi)), d = normalize(vec3(dir.x, mix(abs(dir.y), max(dir.y, 0.), uFloor), dir.z));
            vec3 c = clearSky(d) + night(d, 0.); vec4 k = clouds(d); c = c*(1. - k.a) + k.rgb;
            c = mix(c, uGroundColor*(dot(c, vec3(.333))*1.1), uFloor*smoothstep(0., .12, -dir.y)); gl_FragColor = vec4(c, 1.);
        }`, { ...u, uFloor: { value: 1 } });

    // a neblina usa um céu já borrado: com nuvens nítidas, o horizonte ganharia listras verticais
    const fogMat = qm('uniform sampler2D tR; varying vec2 vUv; void main(){ gl_FragColor = textureLod(tR, vUv, 3.); }', { tR: { value: roughRT.texture } });

    const domeMat = new THREE.ShaderMaterial({
        name: 'atmosfera', side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false, uniforms: u,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*viewMatrix*vec4(position*100. + cameraPosition, 1.); gl_Position = p.xyww; }',
        fragmentShader: /* glsl */ `
            varying vec3 vDir; uniform vec3 uSunCol, uMoon, uMoonC; uniform float uMilk; ${SKYCOL}
            void main(){
                vec3 dir = normalize(vDir), d = normalize(vec3(dir.x, max(dir.y, .0), dir.z)); vec3 c = clearSky(d);
                if (uNightA > .002) c += night(d, uMilk);
                // Sol: escurecimento de limbo e achatamento pela refração junto ao horizonte
                vec3 e = dir - uSunDir; float flat_ = 1. + .22*exp(-max(0., uSunDir.y)*28.); float r = length(vec3(e.x, e.y*flat_, e.z))/.00465;
                if (dir.y > -.002) { c += uSunCol*(r < 1. ? 26.*(.4 + .6*sqrt(max(0., 1. - r*r))) : 0.)*smoothstep(1.02, .94, r); c += uSunCol*(.05*exp(-r*.16) + .011*exp(-r*.035)); }
                // Lua: fio crescente iluminado do lado do Sol, com luz cinérea
                float m = dot(dir, uMoon);
                if (m > .9999 && dir.y > 0.) { vec3 q = (dir - uMoon*m)/.0058; float rr = dot(q, q); if (rr < 1.) { vec3 n = normalize(q - uMoon*sqrt(1. - rr)); float a = smoothstep(1., .9, rr); c += uMoonC*(max(0., dot(n, uSunDir))*1.35 + .012)*a; } }
                vec4 k = clouds(d); c = c*(1. - k.a) + k.rgb; gl_FragColor = vec4(c, 1.);
            }`
    });
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), domeMat);
    dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'atmosfera';
    scene?.add(dome);
    const pmrem = new THREE.PMREMGenerator(renderer);
    if (scene) scene.environmentIntensity = envIntensity;

    let envRT = null, dirty = true, envDirty = true, cool = 0, night = 0, daylight = 1, lightIntensity = 3, exposure = 1, lastEl = 9, lastAz = 9, bake = null, fade = 0, snap = '', lastBake = -1e9, gain = 1;
    const sunDir = u.uSunDir.value, lightDir = new THREE.Vector3(), lightColor = new THREE.Color(), zenithColor = new THREE.Color(), horizonColor = new THREE.Color(), ambient = new THREE.Color();
    const drift = new THREE.Vector2(), wx = { ...STATE }, a3 = [0, 0, 0], b3 = [0, 0, 0];
    const lum = (c) => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
    const add = (o, c, k) => { o[0] += c[0] * k; o[1] += c[1] * k; o[2] += c[2] * k; return o; };

    function setSun(elevation, azimuth) {
        // refração de Bennett: no horizonte o Sol aparece 0,57° acima de onde está
        const deg = elevation / D2R, el = elevation + (deg > -2.2 ? 1 / Math.tan((deg + 7.31 / (deg + 4.4)) * D2R) / 60 * D2R * ss(-2.2, -.6, deg) : 0);
        if (Math.abs(el - lastEl) < 2e-5 && Math.abs(azimuth - lastAz) < 2e-4) return;
        lastEl = el; lastAz = azimuth;
        const ce = Math.cos(el), mu = Math.sin(el);
        sunDir.set(0, 0, 0).addScaledVector(north, ce * Math.cos(azimuth)).addScaledVector(east, ce * Math.sin(azimuth)); sunDir.y = mu; sunDir.normalize();
        u.uSunAz.value.set(sunDir.x, sunDir.z).normalize();
        const T = sunTrans(.03, mu, []);
        const dirs = [[1, mu], [.06, mu * .06 - ce * .998], [.08, mu * .08], [.12, mu * .12 + ce * .9927]].map(([m, c]) => radiance(m, c, mu, []).map((v) => v * E0 * SKY));
        const sat = lerp(.68, .9, ss(-1, 14, deg));
        const raw = lum(dirs[0]) * .4 + lum(dirs[1]) * .2 + lum(dirs[2]) * .25 + lum(dirs[3]) * .15, Lw = Math.max(1e-9, raw * 3.2);
        const [ze, anti, side, sol] = dirs.map((c) => { const l = lum(c); return c.map((v) => lerp(l, v, sat) / (1 + l / Lw)); });
        const mean = add(add(add(add([0, 0, 0], ze, .4), anti, .2), side, .25), sol, .15);
        // adaptação da retina (ver cabeçalho)
        const E = lum(mean) * Math.PI + lum(T) * E0 * .45, G = Math.min(4e4, Math.pow(Math.max(1e-9, E) / 2.2, .3 - 1)) * (1 - ss(-13.5, -17.5, deg));
        gain = G; viewMat.uniforms.uMuS.value = mu; viewMat.uniforms.uE.value = E0 * SKY * G; viewMat.uniforms.uSat.value = sat; viewMat.uniforms.uLw.value = Math.max(1e-9, Lw * G);
        const n = ss(-7, -15.5, deg), nz = u.uNight0.value, nh = u.uNight1.value;
        u.uNightA.value = n;
        zenithColor.setRGB(ze[0] * G + nz.r * n, ze[1] * G + nz.g * n, ze[2] * G + nz.b * n);
        horizonColor.setRGB(anti[0] * G + nh.r * n, anti[1] * G + nh.g * n, anti[2] * G + nh.b * n);
        const m = Math.max(1e-4, ...T); lightIntensity = E0 * m * G; if (m < 2e-4) lightIntensity = 0;
        // junto ao horizonte a auréola em volta do disco também ilumina e tira o laranja puro
        const h = .3 * (1 - ss(1, 12, deg)), ms = Math.max(1e-9, ...sol);
        lightColor.setRGB(...T.map((v, i) => lerp(v / m, sol[i] / ms, h))); lightDir.copy(sunDir);
        u.uSunCol.value.setRGB(T[0], T[1], T[2]).multiplyScalar(E0 * G);
        daylight = ss(-.012, .05, mu); night = ss(-1.5, -10.5, deg);
        const cs = sunTrans(1.6, mu, a3), ci = sunTrans(8.6, mu, b3);
        u.uCumSun.value.setRGB(cs[0], cs[1], cs[2]).multiplyScalar(E0 * G * .42); u.uCirSun.value.setRGB(ci[0], ci[1], ci[2]).multiplyScalar(E0 * G * .2);
        u.uCumAmb.value.setRGB(mean[0] * G * 1.15 + nz.r * n * .5, mean[1] * G * 1.12 + nz.g * n * .5, mean[2] * G * 1.02 + nz.b * n * .5);
        ambient.setRGB(mean[0] * G + (nz.r + nh.r) * .5 * n, mean[1] * G + (nz.g + nh.g) * .5 * n, mean[2] * G + (nz.b + nh.b) * .5 * n);
        const lit = lum(mean) * G + lum(T) * E0 * G * .16;
        exposure = clamp(1.02 * Math.pow(.75 / Math.max(.004, lit), .5) * lerp(.66, 1, ss(-3, 14, deg)), .8, 4.6);
        // depois do poente a tela só pode escurecer, mesmo com a pupila abrindo
        exposure = Math.min(exposure, lerp(.04, .21, ss(-18, 3, deg)) / Math.max(1e-4, lum([ambient.r, ambient.g, ambient.b])));
        dirty = envDirty = true;
    }

    /** Lua (Meeus, termos principais, erro < 0,3°) e base galáctica, para latitude e tempo sideral do navio. */
    function setBodies(T, lat, lst) {
        const d = 2419502.5 + (T + 43200 + clamp(T / 387600) * 10680) / 86400 - 2451545, s = (v) => Math.sin(v * D2R);
        const Lp = 218.316 + 13.176396 * d, D = 297.85 + 12.190749 * d, M = 357.529 + .9856003 * d, P = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d;
        const l = (Lp + 6.289 * s(P) + 1.274 * s(2 * D - P) + .658 * s(2 * D) + .214 * s(2 * P) - .186 * s(M) - .114 * s(2 * F)) * D2R, b = (5.128 * s(F) + .281 * s(P + F) + .278 * s(P - F) + .173 * s(2 * D - F)) * D2R, e = 23.44 * D2R;
        const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)) + .0196, de = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)) + .0085 * Math.cos(ra);
        const sl = Math.sin(lat), cl = Math.cos(lat), sn = Math.sin(lst), cn = Math.cos(lst);
        const E = [-sn, cn, 0], N = [-sl * cn, -sl * sn, cl], U = [cl * cn, cl * sn, sl];
        const row = (a, y) => [0, 1, 2].map((i) => north[a] * N[i] + east[a] * E[i] + y * U[i]);
        const X = row('x', 0), Y = row('y', 1), Z = row('z', 0), q = [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)];
        const dot = (a) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2];
        u.uMoon.value.set(dot(X), dot(Y), dot(Z));
        const up = u.uMoon.value.y, t = sunTrans(.03, Math.max(0, up), a3), k = up > -.01 ? Math.min(3.2, .3 * gain + 3.2 * night) : 0;
        u.uMoonC.value.setRGB(t[0] * k, t[1] * k * .97, t[2] * k * .9);
        // equatorial J2000 → galáctico
        const A = [[-.0548756, -.8734371, -.4838350], [.4941094, -.4448296, .7469822], [-.8676661, -.1980764, .4559838]];
        u.uGal.value.set(...A.flatMap((r) => [X, Y, Z].map((w) => r[0] * w[0] + r[1] * w[1] + r[2] * w[2])));
    }

    /** Tempo na travessia: cúmulos de bom tempo até o dia 14, céu limpo ao entardecer e fiapos rosados no amanhecer (Beesley, 1912). */
    const DAY = 86400, WEATHER = [
        [0, .36, .4, 0], [.25, .28, .45, .25], [.9, .42, .3, 0], [1.4, .34, .4, 0], [2, .32, .5, 0], [2.6, .4, .35, 0], [3, .3, .55, 0], [3.7, .38, .3, 0], [4, .3, .4, 0], [4.12, .2, .38, .1], [4.22, .06, .3, .3], [4.29, 0, .22, .5], [4.36, 0, 0, 0],
        [4.63, 0, 0, 0], [4.67, 0, .1, .7], [4.74, 0, .16, 1], [4.8, .1, .28, .6]];
    function setWeather(T) {
        const t = clamp(T / DAY, 0, 4.8);
        let i = 1; while (i < WEATHER.length - 1 && WEATHER[i][0] < t) i++;
        const a = WEATHER[i - 1], b = WEATHER[i], k = clamp((t - a[0]) / (b[0] - a[0]));
        wx.cumulus = lerp(a[1], b[1], k); wx.cirrus = lerp(a[2], b[2], k); wx.band = lerp(a[3], b[3], k);
        drift.set(T * .0042 % 5000, T * .0061 % 5000);
    }

    const STRIPS = software ? 4 : 12;
    /** Uma faixa do mapa por quadro; pronto, o mapa novo entra em fusão com o velho. */
    function stepClouds(all) {
        const on = wx.cumulus + wx.cirrus + wx.band > .02;
        if (!on) { if (u.uCloOn.value) { u.uCloOn.value = 0; dirty = envDirty = true; } snap = ''; bake = null; fade = 0; return; }
        if (!cloudRT) cloudRT = [0, 1].map(() => new THREE.WebGLRenderTarget(CW, CH, { depthBuffer: false, wrapS: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }));
        if (fade > 0) {
            fade -= 1 / 16; u.uCloMix.value = 1 - Math.max(0, fade); dirty = true;
            if (fade <= 0) { cloudRT.reverse(); u.tCloA.value = cloudRT[0].texture; u.tCloB.value = cloudRT[1].texture; u.uCloMix.value = 0; fade = 0; envDirty = true; }
            if (!all) return;
        }
        const key = `${sunDir.x.toFixed(2)}|${sunDir.y.toFixed(2)}|${(drift.x * 3).toFixed(0)}|${(wx.cumulus * 25).toFixed(0)}|${(wx.cirrus * 25).toFixed(0)}|${(wx.band * 25).toFixed(0)}`;
        if (!bake) { if (key === snap) return; snap = key; bake = { i: 0 }; const c = cloudMat.uniforms; c.uSun.value.copy(sunDir); c.uSun.value.y = Math.max(.03, c.uSun.value.y); c.uSun.value.normalize(); c.uDrift.value.copy(drift); c.uCover.value = wx.cumulus; c.uCirrus.value = wx.cirrus; c.uBand.value = wx.band; }
        const first = !u.uCloOn.value, rt = cloudRT[first ? 0 : 1], k = all || first ? STRIPS : 1;
        rt.scissorTest = true;
        for (let j = 0; j < k && bake.i < STRIPS; j++, bake.i++) { const x = Math.floor(CW * bake.i / STRIPS); rt.scissor.set(x, 0, Math.floor(CW * (bake.i + 1) / STRIPS) - x, CH); draw(cloudMat, rt); }
        rt.scissorTest = false;
        if (bake.i >= STRIPS) {
            bake = null; u.tCloA.value = cloudRT[0].texture; u.tCloB.value = cloudRT[1].texture;
            if (first) { u.uCloOn.value = 1; dirty = envDirty = true; } else if (all) { cloudRT.reverse(); u.tCloA.value = cloudRT[0].texture; u.tCloB.value = cloudRT[1].texture; u.uCloMix.value = 0; dirty = envDirty = true; } else fade = 1;
        }
    }
    function bakeLut() { draw(viewMat, viewRT); lutMat.uniforms.uFloor.value = 1; draw(lutMat, lutRT); lutMat.uniforms.uFloor.value = 0; draw(lutMat, roughRT); draw(fogMat, fogRT); dirty = false; }
    function bakeEnv() { envRT = pmrem.fromEquirectangular(lutRT.texture, envRT); if (scene) scene.environment = envRT.texture; envDirty = false; }

    let lastT = null;
    return {
        uniforms: u, dome, lut: fogRT.texture, rough: roughRT.texture, sunDir, lightDir, lightColor, zenithColor, horizonColor, ambient, weather: wx, setSun, setBodies, setWeather,
        get lightIntensity() { return lightIntensity; }, get daylight() { return daylight; }, get night() { return night; }, get exposure() { return exposure; }, get environment() { return envRT?.texture ?? null; },
        /** Compatível com shared/gfx/sky: uma cobertura única vira cúmulos e um pouco de cirro. */
        setClouds(c) { wx.cumulus = c; wx.cirrus = c * .8; wx.band = 0; },
        /** Chamar todo quadro. Um salto na linha do tempo refaz as nuvens de uma vez, no máximo a cada 0,5 s. */
        update(t, dt = .016) {
            cool -= dt;
            const jump = lastT !== null && Math.abs(drift.y - lastT) > 6; lastT = drift.y;
            const now = performance.now(), all = jump && now - lastBake > 500;
            if (all) { lastBake = now; bake = null; fade = 0; u.uCloMix.value = 0; }
            stepClouds(all);
            if (dirty) bakeLut();
            if (envDirty && cool <= 0) { bakeEnv(); cool = .35; }
        },
        flush() { stepClouds(true); if (dirty) bakeLut(); if (envDirty) bakeEnv(); },
        dispose() { [viewRT, lutRT, roughRT, fogRT, milky, noise, envRT, ...(cloudRT ?? [])].forEach((r) => r?.dispose()); [texT, texM, viewMat, cloudMat, lutMat, fogMat, domeMat, dome.geometry, quad].forEach((r) => r.dispose()); pmrem.dispose(); }
    };
}
