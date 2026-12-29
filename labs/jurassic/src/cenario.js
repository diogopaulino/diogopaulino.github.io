import * as THREE from 'three';
import { textura, luzDe, nivel } from './motor.js';

/**
 * Cenários fotografados em 360° (Poly Haven, CC0); o alto-mar é um render próprio da ilha. A metade de baixo do panorama é projetada num
 * plano, então o animal pisa no chão da foto. fi/teta: posição do sol medida no HDR.
 * `h` é a altura da câmera na projeção: maior que a real, amplia o mundo ao redor do animal.
 */
export const CENAS = {
    pinheiral: { nome: 'Pinheiral na neblina', fi: .35, teta: 5.99, sol: .9, luz: 1.35, raio: 9, sombra: .55, corSol: 0xf2f6ff, chao: 'brown_mud_leaves_01', relva: ['samambaia', 'capim'], ar: 'frio' },
    floresta: { nome: 'Floresta de coníferas', fi: .904, teta: 3.915, sol: 3.4, luz: 2.6, raio: 3, sombra: .62, corSol: 0xfff0d8, chao: 'forest_leaves_02', relva: ['samambaia', 'broto', 'pedra'], ar: 'polen' },
    mata: { nome: 'Mata fechada', fi: .3, teta: 1.86, sol: 1.3, luz: 2.5, raio: 8, sombra: .5, corSol: 0xf4ffe9, chao: 'forest_leaves_02', relva: ['samambaia', 'broto', 'capim'], ar: 'polen' },
    riacho: { nome: 'Beira de riacho', fi: .55, teta: 3.31, sol: 1.6, luz: 4.2, raio: 7, sombra: .52, corSol: 0xf6ffe8, chao: 'brown_mud_leaves_01', relva: ['samambaia', 'pedra', 'broto'], ar: 'polen' },
    deserto: { nome: 'Semiárido', fi: .758, teta: 3.823, sol: 4.6, luz: 1.35, raio: 1.4, sombra: .72, corSol: 0xfff4e2, chao: 'coast_sand_rocks_02', relva: ['pedra', 'seco'], ar: 'poeira' },
    praia: { nome: 'Praia rochosa', fi: 1.012, teta: 4.034, sol: 4.2, luz: 2.6, raio: 1.4, sombra: .7, corSol: 0xffe9c9, chao: 'coast_sand_rocks_02', relva: ['pedra'], ar: 'poeira' },
    vale: { nome: 'Vale aberto', fi: .9, teta: 2.118, sol: 1.5, luz: 3.4, raio: 8, sombra: .5, corSol: 0xffe6d2, chao: 'leafy_grass', relva: ['capim', 'flor', 'pedra'], ar: 'polen' },
    charco: { nome: 'Planície ao entardecer', fi: 1.38, teta: 3.77, sol: 2.6, luz: 1.1, raio: 3, sombra: .5, corSol: 0xffb070, chao: 'dirt_floor', relva: ['seco', 'pedra'], ar: 'poeira' },
    altomar: { nome: 'Alto-mar', fi: .733, teta: 1.089, sol: 3.6, luz: 2.6, raio: 1.4, sombra: .5, corSol: 0xfff3df },
    campo: { nome: 'Campo com árvores', fi: 1.12, teta: 3.774, sol: 4.0, luz: 1.8, raio: 1.8, sombra: .68, corSol: 0xffe7c4, chao: 'leafy_grass', relva: ['seco', 'capim', 'flor'], ar: 'polen' },
};

/** Cada direção da foto cai no chão plano até `aba` metros; daí em diante sobe e vira paisagem. Do lado da câmera a aba recua com ela, senão o chão da frente estica. */
const vs = `varying vec3 vD, vL; varying float vF; uniform float aba, altura; void main(){
    vD = position; vF = 0.;
    if (aba > 0.) {
        vec3 d = normalize(position), c = cameraPosition - modelMatrix[3].xyz; float r = max(length(d.xz), 1e-4), t = max(-d.y / r, 0.);
        float lado = dot(d.xz / r, c.xz / max(length(c.xz), .01)), A = mix(aba, max(aba, length(c.xz) * 2.2), smoothstep(-.35, .45, lado)), t0 = altura / A;
        vF = smoothstep(-.1, .5, lado); vD = d * (d.y < 0. ? altura / pow(t * t * t * t + t0 * t0 * t0 * t0, .25) / r : A);
    }
    vec4 v = modelViewMatrix * vec4(vD, 1.); vL = v.xyz; gl_Position = projectionMatrix * v; }`;
const corpo = `uniform sampler2D mapa, solo, soloN; uniform float giro, ganho, nevoa, foco, lente, focal, plano, malha; uniform vec3 corNevoa, luzSolo; varying vec3 vD, vL; varying float vF;
/** Raio do borrão em pixels: cresce com |1/foco - 1/distância|, como numa lente real. */
float raio(){ return min(lente * abs(1. / foco - 1. / max(length(vL), .5)) * focal, 80.); }
vec3 foto(){
    vec3 d = normalize(vD);
    /* entre a câmera e o bicho a foto é lida perto do centro: longe dele ela já mostra o horizonte, que viraria risco no chão */
    float media = 0.; if (plano > 0. && d.y < 0.) { float r = length(d.xz) / max(-d.y, 1e-3); media = vF * smoothstep(1.7, 3.4, r); if (r > 2.6) d = normalize(vec3(d.x, d.y * mix(1., r / (2.6 + .5 * log(r / 2.6)), vF), d.z)); }
    vec2 uv = vec2(atan(d.z, d.x) / 6.28318530718 + .5 + giro, acos(clamp(d.y, -1., 1.)) / 3.14159265359), dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
    if (media > 0.) { float g = mix(1., max(1., .014 / max(max(length(dx), length(dy)), 1e-5)), media); dx *= g; dy *= g; }
    vec3 c = textureGrad(mapa, vec2(fract(uv.x), uv.y), dx, dy).rgb * ganho;
    if (plano > 0. && vD.y < -plano * .9) {
        /* a foto dá a cor; a textura de perto devolve o grão, as folhas e o relevo que a ampliação apaga */
        vec2 p = vD.xz / malha, q = mat2(.8, .6, -.6, .8) * p * .37; float some = 1. - smoothstep(malha * 6., malha * 22., length(vL));
        vec3 t = texture2D(solo, p).rgb / max(textureLod(solo, p, 12.).rgb, .02), t2 = texture2D(solo, q).rgb / max(textureLod(solo, q, 12.).rgb, .02), n = texture2D(soloN, p).xyz * 2. - 1.;
        float l = clamp(dot(normalize(vec3(n.x, n.z, -n.y)), luzSolo) / luzSolo.y, .25, 1.7);
        c *= mix(vec3(1.), clamp(mix(t, t2, .35), .22, 2.1) * l, some * .82);
    }
    return mix(c, corNevoa, nevoa);
}`;
const fs = `${corpo}
uniform sampler2D borrada; uniform vec2 tela;
void main(){
    float k = smoothstep(1., 3.2, raio());
    vec3 c = k < 1. ? foto() : vec3(0.);
    if (k > 0.) {
        vec2 p = gl_FragCoord.xy / tela, e = 2. / tela; vec3 b = texture2D(borrada, p).rgb * .25;
        for (int i = 0; i < 4; i++) { float t = float(i) * 1.5708 + .46; b += (texture2D(borrada, p + vec2(cos(t), sin(t)) * e * 1.1).rgb + texture2D(borrada, p + vec2(cos(t + .8), sin(t + .8)) * e * 2.1).rgb * .5) * .125; }
        c = mix(c, b, k);
    }
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
}`;
const fsFundo = `${corpo}
void main(){ gl_FragColor = vec4(foto(), raio()); }`;
/** Junta o disco de confusão em meia resolução; ponto nítido não vaza para o fundo e luz forte vira bokeh. */
const fsDisco = `uniform sampler2D fundo; uniform vec2 px; varying vec2 vU;
void main(){
    vec4 c0 = texture2D(fundo, vU); float r = c0.a, soma = 1.; vec3 c = c0.rgb;
    float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853;
    for (int i = 0; i < AMOSTRAS; i++) {
        float q = sqrt((float(i) + .5) / float(AMOSTRAS)) * r, t = float(i) * 2.39996323 + g; vec4 a = texture2D(fundo, vU + vec2(cos(t), sin(t)) * q * px);
        float w = smoothstep(q - 2., q + 1., a.a + 1.) * (1. + 3. * smoothstep(.7, 1.1, max(a.r, max(a.g, a.b)))); c += a.rgb * w; soma += w;
    }
    gl_FragColor = vec4(c / soma, 1.);
}`;

/** Cor média do chão da foto, para a poeira que sobe e a lama que gruda nas patas. */
function tomDoChao(im) {
    const c = document.createElement('canvas'); c.width = 16; c.height = 4; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, im.height * .68, im.width, im.height * .3, 0, 0, 16, 4);
    const d = x.getImageData(0, 0, 16, 4).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) s[i % 4] += d[i] / 64 / 255; return new THREE.Color().setRGB(...s, THREE.SRGBColorSpace);
}

export class Cenario {
    constructor(scene) {
        this.scene = scene;
        this.g = new THREE.Group();
        scene.add(this.g);
        this.sol = new THREE.DirectionalLight(0xffffff, 3);
        this.sol.castShadow = true;
        this.sol.shadow.mapSize.setScalar(nivel.sombra);
        this.sol.shadow.bias = -.0006;
        this.sol.shadow.normalBias = .03;
        this.g.add(this.sol, this.sol.target);
        const u = this.u = { aba: { value: 0 }, altura: { value: 1 }, mapa: { value: null }, giro: { value: 0 }, ganho: { value: 1 }, nevoa: { value: 0 }, corNevoa: { value: new THREE.Color() }, foco: { value: 10 }, lente: { value: 0 }, focal: { value: 1 }, borrada: { value: null }, tela: { value: new THREE.Vector2(1, 1) }, solo: { value: null }, soloN: { value: null }, plano: { value: 0 }, malha: { value: 1 }, luzSolo: { value: new THREE.Vector3(0, 1, 0) } };
        const base = { vertexShader: vs, side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: u };
        this.mat = new THREE.ShaderMaterial({ ...base, fragmentShader: fs });
        this.matFundo = new THREE.ShaderMaterial({ ...base, fragmentShader: fsFundo });
        const alvo = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
        this.fundo = alvo(); this.disco = alvo(); u.borrada.value = this.disco.texture;
        this.passe = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: fsDisco, depthTest: false, depthWrite: false, toneMapped: false, defines: { AMOSTRAS: nivel.leve ? 14 : 28 }, uniforms: { fundo: { value: this.fundo.texture }, px: { value: new THREE.Vector2() } } }));
        this.passe.frustumCulled = false; this.cenaDisco = new THREE.Scene().add(this.passe); this.cenaFundo = new THREE.Scene();
        this.chao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .6, depthWrite: false }));
        this.chao.receiveShadow = true;
        this.chao.renderOrder = 1;
        this.g.add(this.chao);
    }

    /** @param h altura da projeção em metros; @param aba distância em que o chão plano começa a subir e vira paisagem; @param giro rotação do mundo em radianos. */
    async usa(id, { h = 3, alcance = 10, giro = 0, livre = false, malha = 0, aba = Math.min(Math.max(alcance * 5, 14), 62) } = {}) {
        const c = CENAS[id];
        this.id = id; this.giro = giro; this.livre = livre; this.teta = c.teta; this.fi = c.fi;
        const dir = `/labs/shared/assets/tex/${c.chao}/${nivel.leve ? '512/' : ''}`, chao = malha && c.chao;
        const [mapa, env, solo, soloN] = await Promise.all([textura(`cenas/${id}${nivel.leve ? '-m' : ''}.webp`, { cor: true, max: nivel.pano }), luzDe(`cenas/${id}.hdr`), chao ? textura(`${dir}diff.${nivel.leve ? 'webp' : 'jpg'}`, { cor: true, repete: true }) : null, chao ? textura(`${dir}nor.jpg`, { repete: true }) : null]);
        mapa.wrapS = THREE.RepeatWrapping;
        mapa.anisotropy = 16;
        if (this.id !== id) return;
        Object.assign(this, { h, mapa, corChao: tomDoChao(mapa.image) }); this.u.mapa.value = mapa; this.u.solo.value = solo; this.u.soloN.value = soloN; this.u.plano.value = solo ? h : 0; this.u.malha.value = malha || 1;
        if (this.domo) { this.domo.geometry.dispose(); this.domo.removeFromParent(); }
        this.u.aba.value = livre ? 0 : aba; this.u.altura.value = h; const geo = new THREE.SphereGeometry(420, 160, 96);
        geo.addEventListener('dispose', () => { this.fundo.dispose(); this.disco.dispose(); });
        this.domo = new THREE.Mesh(geo, this.mat);
        this.domo.position.y = livre ? 0 : h; this.chao.visible = !livre;
        this.domo.frustumCulled = false;
        this.domo.renderOrder = -1;
        this.domo.onBeforeRender = (rd, _, cam) => this.desfoca(rd, cam);
        this.copia = new THREE.Mesh(geo, this.matFundo); this.copia.frustumCulled = false; this.copia.matrixAutoUpdate = false; this.cenaFundo.clear(); this.cenaFundo.add(this.copia);
        this.g.add(this.domo);
        this.scene.environment = env;
        this.scene.environmentIntensity = c.luz;
        this.aponta();
        this.sol.color.set(c.corSol);
        this.sol.intensity = c.sol;
        this.sol.shadow.radius = c.raio;
        this.alcance(alcance);
        this.chao.material.opacity = c.sombra;
        return c;
    }

    alcance(a) {
        const s = this.sol.shadow.camera;
        s.left = s.bottom = -a; s.right = s.top = a; s.near = .1; s.far = a * 6;
        s.updateProjectionMatrix();
        this.sol.position.copy(this.dirSol).multiplyScalar(a * 3);
        this.chao.scale.set(a * 5, 1, a * 5);
        this.chao.position.y = .012;
    }

    aponta() {
        const az = this.teta - Math.PI - this.giro;
        this.dirSol = new THREE.Vector3(Math.sin(this.fi) * Math.cos(az), Math.cos(this.fi), Math.sin(this.fi) * Math.sin(az));
        this.mat.uniforms.giro.value = this.giro / (2 * Math.PI); this.u.luzSolo.value.copy(this.dirSol);
        this.scene.environmentRotation.set(0, this.giro, 0);
    }

    /** Gira o mundo em volta de quem voa: a curva aparece na paisagem. */
    vira(a) { this.giro += a; this.aponta(); }

    /** @param d distância em foco; @param r abertura relativa ao tamanho do animal. */
    foca(d, r) { this.u.foco.value = d; this.u.lente.value = Math.max(r, d * .0022); }

    /** Desenha só o cenário em meia resolução e o desfoca; a cena principal usa o resultado fora do foco. */
    desfoca(rd, cam) {
        const { u } = this; if (!u.lente.value || this.ocupado) return;
        const alvo = rd.getRenderTarget(), t = alvo ? u.tela.value.set(alvo.width, alvo.height) : rd.getDrawingBufferSize(u.tela.value), w = Math.ceil(t.x / 2), h = Math.ceil(t.y / 2), sombra = rd.shadowMap.autoUpdate;
        if (this.fundo.width !== w || this.fundo.height !== h) { this.fundo.setSize(w, h); this.disco.setSize(w, h); }
        this.ocupado = true; rd.shadowMap.autoUpdate = false; this.passe.material.uniforms.px.value.set(1 / w, 1 / h);
        u.focal.value = cam.projectionMatrix.elements[5] * h / 2; this.copia.matrixWorld.copy(this.domo.matrixWorld); this.copia.matrixWorldAutoUpdate = false;
        rd.setRenderTarget(this.fundo); rd.render(this.cenaFundo, cam);
        rd.setRenderTarget(this.disco); rd.render(this.cenaDisco, cam);
        rd.setRenderTarget(alvo); rd.shadowMap.autoUpdate = sombra; u.focal.value = cam.projectionMatrix.elements[5] * t.y / 2; this.ocupado = false;
    }

    segue(x, z, cam) {
        this.sol.target.position.set(x, 0, z);
        this.sol.position.copy(this.dirSol).multiplyScalar(this.sol.shadow.camera.right * 3).add(this.sol.target.position);
        if (this.livre && cam) this.domo.position.copy(cam.position);
    }
}
