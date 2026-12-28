/** cameras — perseguição, cesto, cinema e órbita. Arrastar gira; a rolagem ou a pinça aproxima. */
import * as THREE from 'three';
import { chao } from './relevo.js';
import { folgaTorre } from './torre.js';

const V = () => new THREE.Vector3();
const giraPara = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export function criaCameras(camera, canvas) {
    const s = { modo: 'tras', yaw: 0, alt: 0, dist: 1, base: 0, pos: V(), alvo: V(), solto: 0, corte: true, tremor: 0, fov: 50, orbita: { yaw: 0.6, alt: 0.16, d: 25 }, cine: null };
    const dedos = new Map();
    let pinca = 0, arrastou = 0;
    canvas.addEventListener('pointerdown', (e) => { dedos.set(e.pointerId, [e.clientX, e.clientY]); arrastou = 0; try { canvas.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ } });
    canvas.addEventListener('pointermove', (e) => {
        const a = dedos.get(e.pointerId);
        if (!a) return;
        const dx = e.clientX - a[0], dy = e.clientY - a[1];
        a[0] = e.clientX; a[1] = e.clientY;
        arrastou += Math.abs(dx) + Math.abs(dy);
        if (dedos.size === 1) {
            s.yaw -= dx * 0.005; s.alt = THREE.MathUtils.clamp(s.alt + dy * 0.004, -0.9, 1.1); s.solto = 0;
            s.orbita.yaw -= dx * 0.006; s.orbita.alt = THREE.MathUtils.clamp(s.orbita.alt + dy * 0.004, -0.05, 1.2); s.orbita.livre = true;
        } else {
            const [p, q] = [...dedos.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (pinca) zoom(pinca / d);
            pinca = d;
        }
    });
    const solta = (e) => { dedos.delete(e.pointerId); pinca = 0; };
    canvas.addEventListener('pointerup', solta);
    canvas.addEventListener('pointercancel', solta);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0011)); }, { passive: false });
    function zoom(k) { s.dist = THREE.MathUtils.clamp(s.dist * k, 0.45, 2.6); }

    const fr = V(), p = V(), a = V(), tmp = V();
    /** e = aeronave { x, y, z, proa, arfagem }, tam = escala da cena, centro = altura do ponto de mira. */
    function segue(e, { tam = 40, centro = 3, alto = 0.24, lado = 0.12, frente = 0.25, ritmo = 1 }, dt) {
        if (!dedos.size) { s.solto += dt; if (s.solto > 3) { const k = Math.min(1, dt * 0.9); s.yaw += -Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw)) * k; s.alt -= s.alt * k; } }
        s.base = s.corte ? e.proa : giraPara(s.base, e.proa, 1 - Math.exp(-dt * 1.7 * ritmo));
        const y = s.base + s.yaw + lado, el = THREE.MathUtils.clamp(alto + s.alt, -0.5, 1.35), d = tam * s.dist;
        fr.set(Math.sin(e.proa), 0, -Math.cos(e.proa));
        a.set(e.x, e.y + centro, e.z).addScaledVector(fr, tam * frente * Math.cos(s.yaw));
        p.set(e.x - Math.sin(y) * Math.cos(el) * d, e.y + centro + Math.sin(el) * d, e.z + Math.cos(y) * Math.cos(el) * d);
        // não entra na Torre nem no chão
        const f = folgaTorre(p.x, p.y, p.z);
        if (f < 3) { tmp.set(p.x, 0, p.z).normalize(); p.addScaledVector(tmp, 3 - f); }
        p.y = Math.max(p.y, chao(p.x, p.z) + 1.7);
        // a mira acompanha sem atraso; só a posição relativa amortece
        if (s.corte) s.pos.copy(p).sub(a);
        else s.pos.lerp(tmp.copy(p).sub(a), 1 - Math.exp(-dt * 5));
        camera.position.copy(a).add(s.pos);
        camera.position.y = Math.max(camera.position.y, chao(camera.position.x, camera.position.z) + 1.6);
        s.alvo.copy(a);
        camera.up.set(0, 1, 0);
        camera.lookAt(a);
    }

    return {
        s,
        clicou: () => arrastou < 6,
        corta() { s.corte = true; s.yaw = s.alt = 0; },
        treme(v) { s.tremor = Math.max(s.tremor, v); },
        segue(e, o, dt) { segue(e, o, dt); s.fov = o.fov ?? 52; },
        /** Olhos do piloto: olho = ponto do modelo em metros. */
        bordo(grupo, olho, dt) {
            if (!dedos.size) { s.solto += dt; if (s.solto > 4) { const k = Math.min(1, dt * 0.8); s.yaw += -Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw)) * k; s.alt -= s.alt * k; } }
            camera.position.copy(olho).applyMatrix4(grupo.matrixWorld);
            tmp.set(Math.sin(-s.yaw) * Math.cos(s.alt), -Math.sin(s.alt + 0.14), -Math.cos(s.yaw) * Math.cos(s.alt)).transformDirection(grupo.matrixWorld);
            camera.up.set(0, 1, 0);
            camera.lookAt(tmp.add(camera.position));
            s.fov = 66;
        },
        /** Tomada parada que acompanha com o olhar: troca de lugar quando a aeronave passa. */
        cinema(e, dt, { centro = 3, raio = 90 } = {}) {
            const c = s.cine;
            if (!c || s.corte || Math.hypot(e.x - c.x, e.y - c.y, e.z - c.z) > raio * 2.1 || (c.t += dt) > 13) {
                const lado = (c?.lado ?? -1) * -1, ang = e.proa + lado * (0.5 + Math.random() * 0.5), d = raio * (0.9 + Math.random() * 0.4);
                const x = e.x + Math.sin(ang) * d, z = e.z - Math.cos(ang) * d;
                let y = Math.max(chao(x, z) + 2.2, e.y - raio * 0.3 + Math.random() * raio * 0.45);
                if (folgaTorre(x, y, z) < 6) y = 350;
                s.cine = { x, y, z, lado, t: 0 };
            }
            camera.position.set(s.cine.x, s.cine.y, s.cine.z);
            camera.up.set(0, 1, 0);
            camera.lookAt(e.x, e.y + centro, e.z);
            const d = Math.hypot(e.x - s.cine.x, e.y - s.cine.y, e.z - s.cine.z);
            s.fov = THREE.MathUtils.clamp(2 * Math.atan(raio * 0.36 / d) * 57.3, 14, 58);
        },
        orbita(alvo, dt, auto = true) {
            const o = s.orbita;
            if (auto && !dedos.size) o.yaw += dt * 0.06;
            const d = o.d * s.dist;
            camera.position.set(alvo.x + Math.sin(o.yaw) * Math.cos(o.alt) * d, alvo.y + Math.sin(o.alt) * d, alvo.z + Math.cos(o.yaw) * Math.cos(o.alt) * d);
            camera.position.y = Math.max(camera.position.y, chao(camera.position.x, camera.position.z) + 0.9);
            camera.up.set(0, 1, 0);
            camera.lookAt(alvo);
            s.fov = 46;
        },
        parada(pos, alvo, fov = 42) { camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(alvo); s.fov = fov; },
        fecha(dt) {
            if (s.tremor > 0.001) {
                camera.rotateX((Math.random() - 0.5) * s.tremor * 0.03); camera.rotateZ((Math.random() - 0.5) * s.tremor * 0.03);
                s.tremor *= Math.exp(-dt * 4);
            }
            const alvo = camera.aspect < 0.8 ? s.fov * 1.22 : s.fov;
            const f = s.corte ? alvo : camera.fov + (alvo - camera.fov) * (1 - Math.exp(-dt * 4));
            if (Math.abs(f - camera.fov) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
            s.corte = false;
            camera.updateMatrixWorld();
        }
    };
}
