/** aviao — o 14-Bis em cena, o carro de Henry Farman e os pratos na grama. Física em fisica.js. */
import * as THREE from 'three';
import { carregaPeca } from './pecas.js';
import { chao } from './relevo.js';
import { PISTA } from './config.js';

export function discoHelice(raio, cor = 0x4a4438) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(raio, 48), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uG: { value: 0 }, uC: { value: new THREE.Color(cor) } },
        vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vQ; uniform float uA, uG; uniform vec3 uC; void main() { float r = length(vQ) / ${raio.toFixed(2)}, a = atan(vQ.y, vQ.x) - uG; float p = pow(abs(cos(a)), 6.0); gl_FragColor = vec4(uC, uA * smoothstep(0.1, 0.3, r) * smoothstep(1.0, 0.96, r) * (0.10 + 0.32 * p)); }`
    }));
    return m;
}

export async function criaQuatorze({ scene }) {
    const [{ grupo, nos }, carro] = await Promise.all([carregaPeca('quatorze'), carregaPeca('carro')]);
    const disco = discoHelice(1);
    disco.position.copy(nos.helice.position);
    grupo.add(disco);
    scene.add(grupo);

    const rodas = [];
    carro.grupo.remove(nos.roda ?? carro.nos.roda);
    for (const z of [-1.35, 1.05]) for (const x of [-0.66, 0.66]) { const r = new THREE.Mesh(carro.nos.roda.geometry, carro.nos.roda.material); r.position.set(x, 0.42, z); r.castShadow = true; carro.grupo.add(r); rodas.push(r); }
    scene.add(carro.grupo);

    const louca = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.18 });
    const prato = new THREE.LatheGeometry([[0, 0.004], [0.07, 0.004], [0.085, 0.012], [0.125, 0.022], [0.127, 0.02], [0.088, 0.004], [0.07, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
    const pratos = [];
    const s = Math.sin(PISTA.proa), c = -Math.cos(PISTA.proa);
    const est = { d: 0, v: 0, giro: 0 };
    let giro = 0;
    const T = new THREE.Matrix4();
    return {
        grupo, nos, carro: carro.grupo,
        mostra(v) { grupo.visible = v; carro.grupo.visible = v; for (const p of pratos) p.m.visible = v; },
        recomeca() { for (const p of pratos.splice(0)) scene.remove(p.m); est.d = -2; est.v = 0; },
        joga() {
            const m = new THREE.Mesh(prato, louca);
            m.castShadow = true;
            m.position.copy(carro.grupo.position).add(new THREE.Vector3(0, 1.3, 0));
            scene.add(m);
            const l = 4; // cai na borda da pista
            pratos.push({ m, t: 0, a: m.position.clone(), b: new THREE.Vector3(m.position.x + c * l + s * est.v * 0.5, 0, m.position.z - s * l + c * est.v * 0.5) });
        },
        /** e = estado do 14-Bis; povo entrega piloto, Farman e motorista. */
        update(e, dt, povo, { comCarro = true, base = null } = {}) {
            const y = base ?? chao(e.x, e.z);
            grupo.position.set(e.x, y + e.y, e.z);
            grupo.rotation.set(e.arfagem, -e.proa, -e.rol, 'YXZ');
            nos.canard.rotation.x = e.canard * 0.3;
            nos.canard.rotation.z = 0;
            nos.aileron_e.rotation.x = e.asas * 0.45;
            nos.aileron_d.rotation.x = -e.asas * 0.45;
            giro += e.rpm * dt * 60;
            nos.helice.rotation.z = giro;
            const vel = Math.min(1, e.rpm * 1.7);
            nos.helice.visible = vel < 0.75;
            disco.material.uniforms.uA.value = vel;
            disco.material.uniforms.uG.value = giro * 0.11;
            grupo.updateMatrixWorld(true);
            if (povo) {
                povo.piloto.parent.copy(grupo.matrixWorld).multiply(T.makeTranslation(0, 1.28, -0.02));
                povo.piloto.yaw = Math.PI;
            }
            if (!comCarro) { carro.grupo.visible = false; return; }
            // o carro acompanha ao lado, 13 m à direita, sem passar de 45 km/h
            const d = (e.x - PISTA.x) * s + (e.z - PISTA.z) * c;
            const quer = Math.min(12.5, Math.max(0, (d + 5 - est.d) * 0.9 + e.v * 0.9));
            est.v += Math.max(-4 * dt, Math.min(3 * dt, quer - est.v));
            est.d += est.v * dt; est.giro += est.v * dt / 0.42;
            const x = PISTA.x + s * est.d - c * 13, z = PISTA.z + c * est.d + s * 13;
            carro.grupo.position.set(x, chao(x, z) + Math.sin(est.d * 1.7) * 0.012 * Math.min(1, est.v), z);
            carro.grupo.rotation.set(Math.sin(est.d * 0.9) * 0.006, -PISTA.proa, Math.sin(est.d * 1.3) * 0.008, 'YXZ');
            for (const r of rodas) r.rotation.x = -est.giro;
            carro.grupo.updateMatrixWorld(true);
            if (povo) {
                povo.motorista.parent.copy(carro.grupo.matrixWorld).multiply(T.makeTranslation(0.28, 0.27, -0.1));
                povo.farman.parent.copy(carro.grupo.matrixWorld).multiply(T.makeTranslation(-0.28, 0.27, 0.85));
            }
            for (const p of pratos) if (p.t < 1) {
                p.t = Math.min(1, p.t + dt / 0.65);
                p.m.position.lerpVectors(p.a, p.b, p.t);
                p.m.position.y = THREE.MathUtils.lerp(p.a.y, chao(p.b.x, p.b.z) + 0.01, p.t * p.t) + Math.sin(p.t * Math.PI) * 0.5;
                p.m.rotation.set(p.t * 9 * (1 - p.t), 0, p.t * 5 * (1 - p.t));
            }
        }
    };
}

export async function criaDemoiselle({ scene }) {
    const { grupo, nos } = await carregaPeca('demoiselle');
    scene.add(grupo);
    return { grupo, nos };
}
