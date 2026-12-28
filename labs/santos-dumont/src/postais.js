/** postais — cartões que flutuam sobre os lugares da história no voo livre. */
import * as THREE from 'three';
import { POSTAIS } from './historia.js';
import { chao } from './relevo.js';

function arte(p, i) {
    const c = document.createElement('canvas');
    c.width = 768; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#f0e6cc'; g.fillRect(0, 0, 768, 512);
    const s = g.createLinearGradient(0, 40, 0, 400); s.addColorStop(0, '#b99463'); s.addColorStop(1, '#ecd9ae'); g.fillStyle = s; g.fillRect(34, 34, 700, 372);
    g.strokeStyle = '#5a3d1e'; g.lineWidth = 3; g.strokeRect(34, 34, 700, 372);
    // vinheta: Torre, rio e balão em traço de gravura
    g.strokeStyle = g.fillStyle = '#4b3117';
    const x = 150 + (i * 97) % 400;
    g.lineWidth = 4; g.beginPath(); g.moveTo(x - 62, 380); g.quadraticCurveTo(x - 12, 250, x, 84); g.quadraticCurveTo(x + 12, 250, x + 62, 380); g.moveTo(x - 40, 310); g.lineTo(x + 40, 310); g.moveTo(x - 20, 226); g.lineTo(x + 20, 226); g.stroke();
    g.beginPath(); g.arc(x, 382, 34, Math.PI, 0); g.stroke();
    const b = (x + 330) % 520 + 120; g.beginPath(); g.ellipse(b, 150, 78, 17, -0.08, 0, 6.3); g.fill(); g.lineWidth = 2; for (const k of [-46, -18, 12, 44]) { g.beginPath(); g.moveTo(b + k, 162); g.lineTo(b + k * 0.7, 196); g.stroke(); } g.fillRect(b - 38, 195, 74, 3);
    g.globalAlpha = 0.5; for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(44, 386 - k * 4 - 2 * k * k * 0.1); g.lineTo(724, 384 - k * 4); g.lineWidth = 1; g.stroke(); } g.globalAlpha = 1;
    g.font = '600 46px Fraunces, Georgia, serif'; g.textAlign = 'center'; g.fillText(p.lugar, 384, 466, 690);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
}

export function criaPostais({ scene }, vistos) {
    const halo = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
        vertexShader: 'varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vQ; uniform float uT; void main() { float r = length(vQ); float a = smoothstep(0.03, 0.0, abs(r - 0.86)) + 0.35 * smoothstep(0.14, 0.0, abs(r - 0.86 + 0.04 * sin(uT * 2.0))); gl_FragColor = vec4(1.0, 0.86, 0.5, a * 0.9); }' });
    const cartao = new THREE.PlaneGeometry(15, 10), anel = new THREE.PlaneGeometry(38, 38);
    const lista = POSTAIS.map((p, i) => {
        const g = new THREE.Group();
        const tex = arte(p, i);
        const m = new THREE.Mesh(cartao, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 }));
        const v = new THREE.Mesh(cartao, m.material);
        v.rotation.y = Math.PI;
        g.add(m, v);
        const a = new THREE.Mesh(anel, halo);
        g.position.set(p.x, chao(p.x, p.z) + p.h, p.z);
        a.position.copy(g.position);
        scene.add(g, a);
        g.visible = a.visible = false;
        return { ...p, g, a, y: g.position.y, pego: vistos.has(p.id), some: 0 };
    });
    return {
        lista,
        mostra(v) { for (const p of lista) p.g.visible = p.a.visible = v && !p.pego; },
        falta: () => lista.filter((p) => !p.pego).length,
        proximo(e) { let m = null, d = 1e9; for (const p of lista) { if (p.pego) continue; const q = Math.hypot(e.x - p.x, e.z - p.z); if (q < d) { d = q; m = p; } } return m && { ...m, d }; },
        zera() { for (const p of lista) { p.pego = false; p.some = 0; p.g.scale.setScalar(1); } },
        /** Devolve o cartão recolhido neste quadro, se houver. */
        update(e, camera, t, dt) {
            halo.uniforms.uT.value = t;
            let novo = null;
            for (const p of lista) {
                if (p.some > 0) { p.some -= dt; p.g.scale.setScalar(Math.max(0.01, p.some)); p.g.rotation.y += dt * 14; if (p.some <= 0) p.g.visible = false; continue; }
                if (p.pego) continue;
                p.g.rotation.y = t * 0.7 + p.x;
                p.g.position.y = p.y + Math.sin(t * 0.9 + p.z) * 1.4;
                p.a.position.y = p.g.position.y;
                p.a.quaternion.copy(camera.quaternion);
                if (Math.hypot(e.x - p.x, e.z - p.z) < 34 && Math.abs(e.y + 3 - p.g.position.y) < 30) { p.pego = true; p.some = 1; p.a.visible = false; novo = p; }
            }
            return novo;
        }
    };
}
