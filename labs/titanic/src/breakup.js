/**
 * breakup — o instante da quebra: arcos elétricos nos cabos rompidos, faíscas, brasas das fornalhas, chapas e madeira voando,
 * e os destroços que continuam boiando depois.
 *
 * Sobreviventes falaram em estrondos, faíscas e um clarão entre as chaminés, não em bola de fogo.
 * Tudo sai de t = T − T_BREAK por fórmula fechada: pausar, voltar ou acelerar dá sempre a mesma imagem.
 * Partícula: pos = origem + v·(1 − e^(−k·a))/k + ½·g·a², com a = idade e k = arrasto do ar.
 */
import * as THREE from '../../shared/vendor/three-0.185.1/build/three.module.min.js';
import { T_BREAK, at } from './history.js?v=7';
import { MID } from './ship.js?v=7';
import { tex } from './assets.js?v=7';

const CUT = MID - 141;
const G = 9.8;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Pontos onde cabos e tubos se rompem: [x, y, metros da proa]. */
const TEARS = [[9.5, 15.6, 140], [-10.5, 13.2, 140.4], [4.5, 18.4, 141.6], [-3, 9.6, 141.4], [11.8, 7.4, 142], [-7, 18.2, 139.4]];

export function createBreakup(scene, { tier, sea }) {
    let seed = 1;
    const rnd = () => hash(seed++);
    const N = tier === 'low' ? 420 : 1100;
    const aO = new Float32Array(N * 3);
    const aV = new Float32Array(N * 3);
    const aA = new Float32Array(N * 4);
    const aS = new Float32Array(N);
    for (let i = 0; i < N; i++) {
        const share = i / N;
        const kind = share < .5 ? 0 : share < .86 ? 1 : 2;                     // faísca, brasa que sobe, brasa nas chaminés 2 e 4
        const [x, y, s] = TEARS[Math.floor(rnd() * TEARS.length)];
        aS[i] = kind === 2 ? (rnd() < .5 ? 0 : 1) : s < 141 ? 0 : 1;
        if (kind === 0) {
            // as faíscas saem em rajadas
            const burst = Math.floor(rnd() * 26) / 26;
            const a = rnd() * 6.283;
            const f = 3 + rnd() * 11;
            aO.set([x + (rnd() - .5) * 1.5, y + (rnd() - .5), MID - s], i * 3);
            aV.set([Math.cos(a) * f, 1 + rnd() * 9, Math.sin(a) * f * .7], i * 3);
            aA.set([-2.4 + burst * burst * 17 + rnd() * .3, .7 + rnd() * 1.5, 0, rnd()], i * 4);
        } else if (kind === 1) {
            aO.set([(rnd() - .5) * 20, 3 + rnd() * 9, CUT + (rnd() - .5) * 7], i * 3);
            aV.set([(rnd() - .3) * 5, 5 + rnd() * 9, (rnd() - .5) * 6], i * 3);
            aA.set([-.4 + rnd() * rnd() * 26, 2.5 + rnd() * 4, 1, rnd()], i * 4);
        } else {
            aO.set([(rnd() - .5) * 4, 41, MID - (aS[i] ? 182.8 : 111.4)], i * 3);
            aV.set([(rnd() - .3) * 4, 6 + rnd() * 9, (rnd() - .5) * 4], i * 3);
            aA.set([-1 + rnd() * 9, 2 + rnd() * 3.5, 1, rnd()], i * 4);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(aO, 3));
    geo.setAttribute('aV', new THREE.BufferAttribute(aV, 3));
    geo.setAttribute('aA', new THREE.BufferAttribute(aA, 4));
    geo.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
    const u = { uT: { value: 0 }, uH: { value: 800 }, uBow: { value: new THREE.Matrix4() }, uStern: { value: new THREE.Matrix4() } };
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
        vertexShader: `attribute vec3 aV; attribute vec4 aA; attribute float aS; uniform float uT, uH; uniform mat4 uBow, uStern; varying vec3 vC;
            void main() {
                float a = uT - aA.x, k = a/aA.y; vC = vec3(0.); gl_PointSize = 0.; gl_Position = vec4(2., 2., 2., 1.);
                if (a < 0. || k > 1.) return;
                bool up = aA.z > .5; float dr = up ? .7 : .35;
                vec3 w = ((aS < .5 ? uBow : uStern)*vec4(position, 1.)).xyz + aV*(1. - exp(-dr*a))/dr + vec3(up ? a*1.1 : 0., up ? -.12*a*a : -4.9*a*a, 0.);
                if (up) w.xz += .2*a*vec2(sin(a*3. + aA.w*40.), cos(a*2.3 + aA.w*30.));
                if (w.y < 0.) return;
                vec4 mv = viewMatrix*vec4(w, 1.); gl_Position = projectionMatrix*mv;
                float px = (up ? .2 : .13)*uH*projectionMatrix[1][1]*.5/max(.5, -mv.z);
                gl_PointSize = clamp(px, 2.4, 11.);
                vC = up ? mix(vec3(9., 3.2, .7), vec3(1.6, .22, .03), k)*(1. - k)*(.6 + .4*sin(a*17. + aA.w*60.)) : mix(vec3(12., 10.5, 8.), vec3(6., 1.6, .25), k)*(1. - k*k);
                vC *= min(1., px/1.6)*.6 + .4;
            }`,
        fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord - .5; float d = max(0., 1. - 4.*dot(q, q)); gl_FragColor = vec4(vC*d*d, 0.); }'
    }));
    pts.frustumCulled = false;
    pts.renderOrder = 31;
    pts.visible = false;
    scene.add(pts);

    // luz somada sai com alfa 0: no espelho d'água, alfa 1 viraria uma placa preta
    // clarões: um quadrado voltado para a câmera por arco, com centro quente e halo largo; os dois últimos são as fornalhas
    const arcGeo = new THREE.InstancedBufferGeometry();
    arcGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    arcGeo.setIndex([0, 1, 2, 0, 2, 3]);
    const arcAt = new THREE.InstancedBufferAttribute(new Float32Array(32), 4);
    const arcC = new THREE.InstancedBufferAttribute(new Float32Array(24), 3);
    arcGeo.setAttribute('aP', arcAt);
    arcGeo.setAttribute('aC', arcC);
    const arcs = new THREE.Mesh(arcGeo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
        vertexShader: 'attribute vec4 aP; attribute vec3 aC; varying vec2 vQ; varying vec3 vC; void main() { vQ = position.xy; vC = aC; vec4 mv = viewMatrix*vec4(aP.xyz, 1.); mv.xy += position.xy*aP.w; mv.z += 2.; gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main() { float d = length(vQ); float f = max(0., 1. - d); gl_FragColor = vec4(vC*(f*f*f*f*.06 + .0022*f*f*f/(d*d + .0012)), 0.); }'
    }));
    arcs.frustumCulled = false;
    arcs.renderOrder = 31;
    arcs.visible = false;
    scene.add(arcs);

    // chapas, tábuas e espreguiçadeiras: voam da ruptura; o que é de madeira continua boiando
    const M = tier === 'low' ? 90 : 240;
    const FLOAT = tier === 'low' ? 60 : 170;
    const wreckage = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: .5, map: tex('planks_d', .35, true), normalMap: tex('planks_n', .35) }), M);
    const paint = [0x7a6040, 0x5c452c, 0x8f8a7d, 0x3f2817, 0x857250, 0x6b5a40].map((c) => new THREE.Color(c));
    const steel = new THREE.Color(0x23262a);
    const bits = Array.from({ length: M }, (_, i) => {
        const floats = i < FLOAT;
        const kind = rnd();
        const size = !floats ? [.6 + rnd() * 2.2, .03, .5 + rnd() * 1.6] : kind < .66 ? [.6 + rnd() * 2.2, .04 + rnd() * .05, .1 + rnd() * .14] : kind < .84 ? [1.9, .05, .7 + rnd() * .15] : [.5 + rnd() * .5, .25 + rnd() * .25, .4 + rnd() * .2];
        wreckage.setColorAt(i, floats ? paint[Math.floor(rnd() * paint.length)] : steel);
        const a = rnd() * 6.283;
        const y0 = 6 + rnd() * 14;
        const vy = 3 + rnd() * 12;
        return {
            floats, size, start: -.3 + rnd() * rnd() * 16,
            x0: (rnd() - .5) * 22, y0, z0: CUT + (rnd() - .5) * 9, vx: Math.cos(a) * (3 + rnd() * 11), vy, vz: Math.sin(a) * (2 + rnd() * 9),
            fall: (vy + Math.sqrt(vy * vy + 2 * G * y0)) / G,                   // instante em que toca a água
            axis: new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), spin: 2 + rnd() * 7, yaw: rnd() * 6.283, turn: (rnd() - .5) * .004,
            dx: (rnd() - .45) * .045, dz: (rnd() - .5) * .05
        };
    });
    wreckage.castShadow = tier !== 'low';
    wreckage.frustumCulled = false;
    wreckage.visible = false;
    scene.add(wreckage);

    const mat = new THREE.Matrix4();
    const rot = new THREE.Quaternion();
    const tilt = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const nrm = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    let before = null;

    function debris(t, st) {
        for (let i = 0; i < M; i++) {
            const b = bits[i];
            const a = t - b.start;
            scl.set(...b.size);
            if (a < 0) scl.setScalar(0);
            else if (a < b.fall) {
                pos.set(b.x0 + b.vx * a, b.y0 + b.vy * a - G * a * a / 2, b.z0 + b.vz * a);
                rot.setFromAxisAngle(b.axis, b.spin * a);
            } else {
                const f = a - b.fall;
                const x = b.x0 + b.vx * b.fall + b.dx * f;
                const z = b.z0 + b.vz * b.fall + b.dz * f;
                nrm.copy(up);
                if (b.floats) {
                    // mergulha, volta e boia com a água
                    const y = sea.heightAt(x, z, nrm);
                    pos.set(x, y - 1.6 * Math.exp(-f * .9) * Math.sin(Math.min(3.14, f * 1.6)) + b.size[1] * .2, z);
                } else { pos.set(x, -f * 2.2, z); if (f > 9) scl.setScalar(0); }
                rot.setFromAxisAngle(up, b.yaw + f * b.turn + Math.sin(st * .3 + i) * .04).premultiply(tilt.setFromUnitVectors(up, nrm));
                if (before !== null && before - b.start < b.fall && f < 1) sea.ripple(x, z, .7);
            }
            wreckage.setMatrixAt(i, mat.compose(pos, rot, scl));
        }
        wreckage.instanceMatrix.needsUpdate = true;
    }

    return {
        /** `flare` = luz pontual partilhada com os foguetes. Devolve a força do clarão (0 a 1). */
        update(T, st, bow, stern, whole, height, flare) {
            const t = T - T_BREAK;
            const live = t > -3 && t < 34;
            pts.visible = arcs.visible = live;
            wreckage.visible = t > -1 && T < at(15, 6, 10);
            if (wreckage.visible) debris(t, st);
            before = t;
            if (!live) return 0;
            u.uT.value = t;
            u.uH.value = height;
            u.uBow.value.copy((bow ?? whole).matrixWorld);
            u.uStern.value.copy((stern ?? whole).matrixWorld);
            // curto-circuito: pulsos de ~1/9 s sorteados por arco; a rede morre em poucos segundos
            const net = ss(-2.6, -.2, t) * (1 - ss(5, 15, t));
            let peak = 0;
            let who = 0;
            TEARS.forEach(([x, y, s], i) => {
                const beat = t * (8 + i) + i * 13;
                const n = Math.floor(beat);
                pos.set(x, y, MID - s).applyMatrix4(s < 141 ? u.uBow.value : u.uStern.value);
                const k = pos.y > -.5 && hash(n * 7.3 + i * 31) > .62 + .3 * ss(3, 12, t) ? net * (1 - .75 * (beat - n)) : 0;
                arcAt.setXYZW(i, pos.x, pos.y, pos.z, 9 + 13 * k);
                arcC.setXYZ(i, 4.6 * k, 6 * k, 9 * k);
                if (k > peak) { peak = k; who = i; }
            });
            // fornalhas e carvão em brasa vistos pela fenda
            const hot = ss(-.4, .8, t) * (1 - ss(9, 24, t));
            for (const [j, x, y] of [[6, 4, 4.5], [7, -6, 6]]) {
                pos.set(x, y, CUT).applyMatrix4(j === 6 ? u.uBow.value : u.uStern.value);
                const k = pos.y > -1 ? hot * (.75 + .25 * Math.sin(t * 11 + j * 2) * Math.sin(t * 6.3)) : 0;
                arcAt.setXYZW(j, pos.x, Math.max(.6, pos.y), pos.z, 21);
                arcC.setXYZ(j, 6 * k, 1.9 * k, .36 * k);
            }
            arcAt.needsUpdate = arcC.needsUpdate = true;
            const warm = hot * .22;
            if (peak > warm) {
                flare.color.setRGB(.62, .78, 1);
                flare.position.set(arcAt.getX(who), Math.max(3, arcAt.getY(who)) + 1.5, arcAt.getZ(who));
                flare.intensity = 900 * peak;
            } else {
                flare.color.setRGB(1, .48, .16);
                flare.position.set(0, 9, CUT);
                flare.intensity = 900 * warm;
            }
            return Math.max(peak, warm);
        }
    };
}
