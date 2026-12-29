import * as THREE from 'three';
import { textura, luzDe, nivel } from './motor.js';

/**
 * Cenários fotografados em 360° (Poly Haven, CC0); o alto-mar é um render próprio da ilha. A metade de baixo do panorama é projetada num
 * plano, então o animal pisa no chão da foto. fi/teta: posição do sol medida no HDR.
 * `h` é a altura da câmera na projeção: maior que a real, amplia o mundo ao redor do animal.
 */
export const CENAS = {
    pinheiral: { nome: 'Pinheiral na neblina', fi: .35, teta: 5.99, sol: .9, luz: 1.35, raio: 9, sombra: .55, corSol: 0xf2f6ff, fog: 0xd5dcd8 },
    floresta: { nome: 'Floresta de coníferas', fi: .904, teta: 3.915, sol: 3.4, luz: 2.6, raio: 3, sombra: .62, corSol: 0xfff0d8 },
    mata: { nome: 'Mata fechada', fi: .3, teta: 1.86, sol: 1.3, luz: 2.5, raio: 8, sombra: .5, corSol: 0xf4ffe9 },
    riacho: { nome: 'Beira de riacho', fi: .55, teta: 3.31, sol: 1.6, luz: 4.2, raio: 7, sombra: .52, corSol: 0xf6ffe8 },
    deserto: { nome: 'Semiárido', fi: .758, teta: 3.823, sol: 4.6, luz: 1.35, raio: 1.4, sombra: .72, corSol: 0xfff4e2 },
    praia: { nome: 'Praia rochosa', fi: 1.012, teta: 4.034, sol: 4.2, luz: 2.6, raio: 1.4, sombra: .7, corSol: 0xffe9c9 },
    vale: { nome: 'Vale aberto', fi: .9, teta: 2.118, sol: 1.5, luz: 3.4, raio: 8, sombra: .5, corSol: 0xffe6d2 },
    charco: { nome: 'Planície ao entardecer', fi: 1.38, teta: 3.77, sol: 2.6, luz: 1.1, raio: 3, sombra: .5, corSol: 0xffb070 },
    altomar: { nome: 'Alto-mar', fi: .735, teta: .075, sol: 3.6, luz: 2.6, raio: 1.4, sombra: .5, corSol: 0xfff3df },
    campo: { nome: 'Campo com árvores', fi: 1.12, teta: 3.774, sol: 4.0, luz: 1.8, raio: 1.8, sombra: .68, corSol: 0xffe7c4 },
};

const vs = `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const fs = `uniform sampler2D mapa; uniform float giro, ganho, nevoa; uniform vec3 corNevoa; varying vec3 vD;
void main(){
    vec3 d = normalize(vD);
    float a = atan(d.z, d.x) / 6.28318530718 + .5 + giro;
    vec2 uv = vec2(a, acos(clamp(d.y, -1., 1.)) / 3.14159265359);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
    vec3 c = textureGrad(mapa, vec2(fract(uv.x), uv.y), dx, dy).rgb * ganho;
    c = mix(c, corNevoa, nevoa);
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
}`;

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
        this.mat = new THREE.ShaderMaterial({
            vertexShader: vs, fragmentShader: fs, side: THREE.BackSide, depthWrite: false, toneMapped: false,
            uniforms: { mapa: { value: null }, giro: { value: 0 }, ganho: { value: 1 }, nevoa: { value: 0 }, corNevoa: { value: new THREE.Color() } },
        });
        this.chao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .6, depthWrite: false }));
        this.chao.receiveShadow = true;
        this.chao.renderOrder = 1;
        this.g.add(this.chao);
    }

    /** @param h altura da projeção em metros; @param giro rotação do mundo em radianos. */
    async usa(id, { h = 3, alcance = 10, giro = 0, livre = false } = {}) {
        const c = CENAS[id];
        this.id = id; this.giro = giro; this.livre = livre; this.teta = c.teta; this.fi = c.fi;
        const [mapa, env] = await Promise.all([textura(`cenas/${id}${nivel.leve ? '-m' : ''}.webp`, { cor: true, max: nivel.pano }), luzDe(`cenas/${id}.hdr`)]);
        mapa.wrapS = THREE.RepeatWrapping;
        mapa.anisotropy = 16;
        if (this.id !== id) return;
        this.mat.uniforms.mapa.value = mapa;
        if (this.domo) { this.domo.geometry.dispose(); this.domo.removeFromParent(); }
        const R = 420, geo = new THREE.SphereGeometry(R, 160, 96), p = geo.attributes.position, y1 = -h * 1.5;
        for (let i = 0; i < p.count; i++) {
            const y = p.getY(i);
            if (y < 0 && !livre) {
                const f = y < y1 ? -h / y : 1 - (y * y) / (3 * y1 * y1);
                p.setXYZ(i, p.getX(i) * f, y * f, p.getZ(i) * f);
            }
        }
        this.domo = new THREE.Mesh(geo, this.mat);
        this.domo.position.y = livre ? 0 : h; this.chao.visible = !livre;
        this.domo.frustumCulled = false;
        this.domo.renderOrder = -1;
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
        this.mat.uniforms.giro.value = this.giro / (2 * Math.PI);
        this.scene.environmentRotation.set(0, this.giro, 0);
    }

    /** Gira o mundo em volta de quem voa: a curva aparece na paisagem. */
    vira(a) { this.giro += a; this.aponta(); }

    segue(x, z, cam) {
        this.sol.target.position.set(x, 0, z);
        this.sol.position.copy(this.dirSol).multiplyScalar(this.sol.shadow.camera.right * 3).add(this.sol.target.position);
        if (this.livre && cam) this.domo.position.copy(cam.position);
    }
}
