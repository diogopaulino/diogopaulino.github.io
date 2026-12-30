/**
 * dirigivel — o Nº 6: quilha, motor e cesto modelados no Blender; invólucro, leme, cordame e cabo-guia aqui.
 * Eixos do modelo: −Z proa, +Y alto, origem no centro da quilha. Invólucro de 33 x 6 m, 630 m³.
 */
import * as THREE from 'three';
import { carregaPeca } from './pecas.js';
import { chao } from './relevo.js';

export const CENTRO = 5.7; // altura do eixo do invólucro acima da quilha
const R = 3, L = 16.5;
/** Raio do charuto: elipsoide cheio terminado em cones. */
export const raio = (t) => { const a = Math.abs(t); return a < 0.8 ? R * Math.sqrt(1 - 0.72 * a * a) * (1 - 0.14 * a ** 4) : THREE.MathUtils.lerp(R * Math.sqrt(1 - 0.72 * 0.64) * (1 - 0.14 * 0.4096), 0.03, ((a - 0.8) / 0.2) ** 1.12); };

function involucro() {
    const nu = 72, nv = 120, P = [], U = [], I = [];
    for (let j = 0; j <= nv; j++) {
        const t = -1 + 2 * j / nv, r = raio(t);
        for (let i = 0; i <= nu; i++) {
            const a = i / nu * Math.PI * 2;
            P.push(Math.sin(a) * r, Math.cos(a) * r, t * L);
            U.push(i / nu, j / nv);
        }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const n = g.attributes.normal; // costura do u: iguala as normais das bordas
    for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; for (const k of ['X', 'Y', 'Z']) { const m = (n[`get${k}`](a) + n[`get${k}`](b)) / 2; n[`set${k}`](a, m); n[`set${k}`](b, m); } }
    return g;
}

/** Seda do Japão com três demãos de óleo de linhaça: panos costurados em fiadas desencontradas. */
function sedaMat(uni) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.46, sheen: 0.35, sheenRoughness: 0.5, sheenColor: 0xffe9bd, clearcoat: 0.25, clearcoatRoughness: 0.42, envMapIntensity: 1, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uni);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vS; varying vec3 vP; varying vec3 vN0; uniform float uCheio;')
            .replace('#include <begin_vertex>', `vS = uv; vP = position; vN0 = normal;
                vec3 transformed = position;
                float sob = smoothstep(0.2, -1.0, position.y / 3.0) * (1.0 - uCheio);
                transformed.y += sob * (0.5 + 0.28 * sin(position.z * 1.7) * sin(position.x * 2.1 + position.z * 0.4));`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
            varying vec2 vS; varying vec3 vP; varying vec3 vN0; uniform float uCheio; float gC; vec3 gN2;
            float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
            float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`)
            .replace('#include <map_fragment>', `
                float ga = vS.x * 20.0, fi = floor(ga), z = (vP.z + 16.5) / 1.32 + 0.5 * mod(fi, 2.0);
                vec2 cel = vec2(fi, floor(z)); vec2 f = abs(fract(vec2(ga, z)) - 0.5);
                float raioL = max(0.25, length(vP.xy)), wx = raioL * 0.314, cx = (0.5 - f.x) * wx, cz = (0.5 - f.y) * 1.32;
                float aa = max(fwidth(vP.z) + fwidth(raioL * vS.x * 6.28), 0.004);
                float cost = max(smoothstep(0.035 + aa, 0.012, cx), smoothstep(0.035 + aa, 0.012, cz)) / (1.0 + aa * 14.0);
                float tom = h21(cel), manc = vn(vec2(vS.x * 26.0, vP.z * 0.5)), fio = vn(vec2(vS.x * 420.0, vP.z * 1.8));
                vec3 seda = mix(vec3(0.70, 0.545, 0.285), vec3(0.80, 0.665, 0.40), tom);
                seda *= 0.86 + 0.16 * manc + 0.07 * fio;
                seda = mix(seda, vec3(0.56, 0.40, 0.19), smoothstep(0.62, 0.95, vn(vec2(vS.x * 9.0 + 3.0, vP.z * 0.22))) * 0.5);
                seda *= 1.0 - 0.34 * cost;
                // bainha escura onde o cordame prende, dos dois lados
                float an = abs(abs(vS.x - 0.5) - 0.17) * 6.28 * raioL; float faixa = smoothstep(0.16 + aa, 0.16 - aa, an) * step(abs(vP.z), 14.6);
                seda = mix(seda, vec3(0.30, 0.205, 0.10), faixa * 0.85);
                // enrugado: junto das costuras e na barriga quando falta gás
                float rug = sin(vP.z * 34.0 + 5.0 * vn(vP.zy * 3.0)) * exp(-cx * 26.0) + sin(vS.x * 520.0 + 4.0 * vn(vP.zx * 2.0)) * exp(-cz * 26.0);
                float mur = (1.0 - uCheio) * smoothstep(0.3, -1.0, vP.y / 3.0);
                float dob = sin(vP.z * 5.0 + 3.0 * vn(vP.xz * 1.4)) * mur;
                gN2 = vec3(0.0); float lp = 1.0 / (1.0 + aa * 30.0);
                gN2.z = rug * 0.09 * lp + dob * 0.45; gN2 += vN0 * 0.0; gN2.y += 0.10 * (0.5 - f.y) * 0.0;
                seda *= 1.0 - 0.18 * mur * (0.5 + 0.5 * sin(vP.z * 5.0 + 1.4 + 3.0 * vn(vP.xz * 1.4)));
                gC = cost; diffuseColor.rgb = seda;`)
            .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + normalMatrix2 * gN2);')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.44 + 0.22 * gC;')
            // a luz atravessa a seda: o lado da sombra não fica preto
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                { vec3 l = directionalLights[0].direction; float t = max(0.0, -dot(normal, l)); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.72, 0.40) * directionalLights[0].color * (0.035 + 0.05 * t); }`);
        s.fragmentShader = s.fragmentShader.replace('normalMatrix2', 'mat3(viewMatrix) * uGiro').replace('uniform float uCheio;', 'uniform float uCheio; uniform mat3 uGiro;');
    };
    return m;
}

function tuboVivo(n, lados, r, mat) {
    const g = new THREE.BufferGeometry(), P = new Float32Array(n * lados * 3), N = new Float32Array(n * lados * 3), I = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < lados; j++) { const a = i * lados + j, b = i * lados + (j + 1) % lados; I.push(a, b, a + lados, b, b + lados, a + lados); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(I);
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.castShadow = true;
    const t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
    m.trace = (pts) => {
        for (let i = 0; i < n; i++) {
            t.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
            u.set(1, 0, 0).addScaledVector(t, -t.x);
            if (u.lengthSq() < 0.01) u.set(0, 0, 1).addScaledVector(t, -t.z);
            u.normalize(); v.crossVectors(t, u);
            for (let j = 0; j < lados; j++) {
                const a = j / lados * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), o = (i * lados + j) * 3;
                for (let k = 0; k < 3; k++) { const e = u.getComponent(k) * c + v.getComponent(k) * s; N[o + k] = e; P[o + k] = pts[i].getComponent(k) + e * r; }
            }
        }
        g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    };
    return m;
}

export async function criaDirigivel({ scene }) {
    const { grupo, nos } = await carregaPeca('numero6');
    const uni = { uCheio: { value: 1 }, uGiro: { value: new THREE.Matrix3() } };
    const seda = sedaMat(uni);
    const inv = new THREE.Mesh(involucro(), seda);
    inv.position.y = CENTRO;
    inv.name = 'involucro';
    inv.castShadow = inv.receiveShadow = true;
    grupo.add(inv);
    // válvulas de latão no ventre
    const latao = new THREE.MeshStandardMaterial({ color: 0xb98d3d, metalness: 1, roughness: 0.3 });
    for (const z of [2.4, 5.2, 7.4]) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.14, 24), latao); v.position.set(0, CENTRO - raio(z / L) - 0.03, z); grupo.add(v); }

    // cordame: da bainha às quinas da quilha
    const fios = [], bat = [];
    const quinas = (z) => { const u = Math.abs(z) / 9; return [0.44 * Math.max(0.06, 1 - u ** 2.6), 0.28 * (1 - u ** 3)]; };
    for (let k = 0; k <= 34; k++) {
        const z = -13.6 + 27.2 * k / 34, r = raio(z / L), a = Math.PI * (1 - 0.34), y = CENTRO + Math.cos(a) * r * 1.0, x = Math.sin(a) * r;
        for (const s of [-1, 1]) {
            const zq = THREE.MathUtils.clamp(z * 0.66, -8.9, 8.9), [qx, qy] = quinas(zq);
            fios.push(s * x, y, z, s * qx, qy, zq);
            if (k % 3 === 0) fios.push(s * x, y, z, -s * qx, qy, zq);
            if (k < 34) { const z1 = -13.6 + 27.2 * (k + 1) / 34, r1 = raio(z1 / L); bat.push(s * x, y, z, s * Math.sin(a) * r1, CENTRO + Math.cos(a) * r1, z1); }
        }
    }
    const gl = new THREE.BufferGeometry();
    gl.setAttribute('position', new THREE.Float32BufferAttribute(fios, 3));
    const cordame = new THREE.LineSegments(gl, new THREE.LineBasicMaterial({ color: 0x2a241c, transparent: true, opacity: 0.55 }));
    grupo.add(cordame);

    // leme: quadro de aço forrado de seda, entre a quilha e o invólucro
    const leme = new THREE.Group();
    const F = [[0, 0.1], [0.5, -0.05], [2.1, 0.15], [3.5, 0.95], [3.9, 1.9], [3.3, 2.75], [1.8, 2.95], [0.3, 2.5], [0, 2.2]];
    const f = new THREE.Shape(F.map((p) => new THREE.Vector2(...p)));
    const pl = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: 0.012, bevelEnabled: false }).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9a869, roughness: 0.6, side: THREE.DoubleSide }));
    pl.castShadow = true;
    leme.add(pl);
    const ferro = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.4, metalness: 0.8 });
    const v3 = (p) => new THREE.Vector3(0, p[1], p[0]);
    const tubo = (a, b, r) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, r, 6), ferro); leme.add(m); };
    F.forEach((p, i) => { tubo(v3(p), v3(F[(i + 1) % F.length]), 0.018); if (i > 1 && i < 8) tubo(v3([0, 1.2]), v3(p), 0.009); });
    leme.position.set(0, 0.25, 7.3);
    grupo.add(leme);

    // flâmula com as iniciais do verso de Camões: Por Mares Nunca Dantes Navegados
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
    const g2 = c.getContext('2d');
    g2.fillStyle = '#a3171b'; g2.fillRect(0, 0, 1024, 128);
    g2.fillStyle = '#f3e6c8'; g2.font = '700 76px Fraunces, Georgia, serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.fillText('P. M. N. D. N.', 430, 68);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const gf = new THREE.PlaneGeometry(8, 0.9, 40, 2);
    { const p = gf.attributes.position; for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + 4) / 8; p.setY(i, p.getY(i) * (1 - 0.82 * u)); p.setXYZ(i, 0, p.getY(i), u * 8); } }
    const uf = { value: 0 };
    const mf = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.75, side: THREE.DoubleSide });
    mf.onBeforeCompile = (s) => { s.uniforms.uT = uf; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.x += sin(position.z * 1.7 - uT * 5.0) * 0.045 * position.z; transformed.y += sin(position.z * 1.1 - uT * 3.4) * 0.03 * position.z - position.z * 0.03;');
        // letras costuradas dos dois lados: no avesso a textura espelha em torno do centro do texto
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec2 uvF = gl_FrontFacing ? vMapUv : vec2(0.84 - vMapUv.x, vMapUv.y); diffuseColor *= texture2D(map, uvF);'); };
    const flam = new THREE.Mesh(gf, mf);
    flam.position.set(0, 1.1, 8.2);
    flam.castShadow = true;
    grupo.add(flam);

    // disco da hélice em movimento
    const disco = new THREE.Mesh(new THREE.CircleGeometry(2, 48), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uG: { value: 0 } },
        vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vQ; uniform float uA, uG; void main() { float r = length(vQ) / 2.0, a = atan(vQ.y, vQ.x) - uG; float p = pow(abs(cos(a)), 6.0); gl_FragColor = vec4(vec3(0.42, 0.36, 0.26), uA * smoothstep(0.1, 0.3, r) * smoothstep(1.0, 0.96, r) * (0.10 + 0.30 * p)); }'
    }));
    disco.position.copy(nos.helice.position);
    grupo.add(disco);

    const corda = tuboVivo(34, 5, 0.022, new THREE.MeshStandardMaterial({ color: 0xa08a5c, roughness: 0.95 }));
    scene.add(corda);
    scene.add(grupo);
    const pts = Array.from({ length: 34 }, () => new THREE.Vector3());
    const topo = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4();
    let giro = 0;
    return {
        grupo, nos, corda, cordame, inv, leme, uni,
        /** e = estado da física: posição, proa, arfagem, leme, rotação do motor, enchimento, velocidade no solo. */
        update(e, dt, t, fov = 50, dist = 40) {
            grupo.position.set(e.x, e.y, e.z);
            grupo.rotation.set(e.arfagem, -e.proa, Math.sin(t * 0.7) * 0.012 + (e.taxa || 0) * 0.35, 'YXZ');
            grupo.updateMatrixWorld(true);
            uni.uGiro.value.setFromMatrix4(grupo.matrixWorld);
            uni.uCheio.value = e.cheio ?? 1;
            leme.rotation.y = (e.leme || 0) * 0.55;
            giro += (e.rpm || 0) * dt * 3.2;
            nos.helice.rotation.z = giro;
            const vel = Math.min(1, (e.rpm || 0) * 1.6);
            nos.helice.visible = vel < 0.75;
            disco.material.uniforms.uA.value = vel;
            disco.material.uniforms.uG.value = giro * 0.31;
            uf.value = t * (0.6 + 0.12 * (e.v || 0));
            cordame.material.opacity = THREE.MathUtils.clamp(42 / dist, 0.05, 0.8);
            // cabo-guia: desce a prumo e arrasta no chão o que sobra
            const comp = e.guia ?? 0;
            corda.visible = comp > 1;
            if (corda.visible) {
                topo.set(0, -0.5, e.guiaZ ?? -3.5).applyMatrix4(grupo.matrixWorld);
                let sob = comp;
                const passo = comp / 33;
                const vx = -(e.vx || 0) * 0.02, vz = -(e.vz || 0) * 0.02, vl = Math.hypot(e.vx || 0, e.vz || 0) || 1;
                pts[0].copy(topo);
                for (let i = 1; i < 34; i++) {
                    const p = pts[i], a = pts[i - 1], s = chao(a.x, a.z) + 0.03;
                    if (a.y - passo > s) p.set(a.x + vx * passo + Math.sin(t * 0.8 + i * 0.3) * 0.004 * i, a.y - passo, a.z + vz * passo);
                    else { const cai = Math.max(0, a.y - s), h = Math.sqrt(Math.max(0, passo * passo - cai * cai)); p.set(a.x - (e.vx || 0) / vl * h, 0, a.z - (e.vz || 0) / vl * h); p.y = chao(p.x, p.z) + 0.03; }
                    sob -= passo;
                }
                corda.trace(pts);
            }
        }
    };
}
