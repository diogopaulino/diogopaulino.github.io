/**
 * flag — bandeira de pano: onda que nasce na tralha e cresce até a ponta, com queda pelo peso.
 *   z(u, t) = k·(0,16·sen(3,1u − 5,2t + 0,8v) + 0,2·sen(1,3u − 2,3t)),  k = u / largura
 */
import * as THREE from 'three';

const DRAW = {
    brasil(g) {
        g.fillStyle = '#1f6b3a'; g.fillRect(0, 0, 256, 180);
        g.fillStyle = '#d9b02c'; g.beginPath(); g.moveTo(24, 90); g.lineTo(128, 18); g.lineTo(232, 90); g.lineTo(128, 162); g.fill();
        g.fillStyle = '#22386e'; g.beginPath(); g.arc(128, 90, 42, 0, 7); g.fill();
        g.strokeStyle = '#e8e4d6'; g.lineWidth = 7; g.beginPath(); g.arc(112, 176, 88, -1.9, -1.02); g.stroke();
    },
    japao(g) {
        g.fillStyle = '#ebe6d8'; g.fillRect(0, 0, 256, 180);
        g.fillStyle = '#a8202a'; g.beginPath(); g.arc(128, 90, 54, 0, 7); g.fill();
    },
    inglesa(g) {
        g.fillStyle = '#9c2226'; g.fillRect(0, 0, 256, 180);
        g.fillStyle = '#26345e'; g.fillRect(0, 0, 118, 90);
        const cross = (w, c) => {
            g.strokeStyle = c; g.lineWidth = w; g.beginPath();
            g.moveTo(0, 0); g.lineTo(118, 90); g.moveTo(118, 0); g.lineTo(0, 90); g.stroke();
        };
        g.save(); g.beginPath(); g.rect(0, 0, 118, 90); g.clip();
        cross(16, '#e6e0d0'); cross(6, '#9c2226');
        g.fillStyle = '#e6e0d0'; g.fillRect(45, 0, 28, 90); g.fillRect(0, 31, 118, 28);
        g.fillStyle = '#9c2226'; g.fillRect(51, 0, 16, 90); g.fillRect(0, 37, 118, 16);
        g.restore();
    }
};
const mats = new Map();

/** Pinta a bandeira num canvas de 256 × 180. */
export const paintFlag = (kind, g) => DRAW[kind](g);

function cloth(kind) {
    if (mats.has(kind)) return mats.get(kind);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 180;
    const g = c.getContext('2d');
    DRAW[kind](g);
    // costuras dos panos e bainha encardida
    g.fillStyle = 'rgba(40,30,20,.13)';
    for (let y = 36; y < 180; y += 36) g.fillRect(0, y, 256, 1.5);
    g.fillRect(248, 0, 8, 180);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.85 });
    mats.set(kind, m);
    return m;
}

/** Devolve f(t, yaw?) que move o pano. A origem é o canto de cima da tralha; o pano corre para +X local. */
export function createFlag(parent, [x, y, z], { kind = 'brasil', w = 2.2, h = 1.5, yaw = -0.9 } = {}) {
    const geo = new THREE.PlaneGeometry(w, h, 12, 4).translate(w / 2, -h / 2, 0);
    const rest = geo.attributes.position.array.slice();
    const m = new THREE.Mesh(geo, cloth(kind));
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    m.castShadow = true;
    m.name = `bandeira-${kind}`;
    parent.add(m);
    const s = 2.2 / w;
    return (t, turn) => {
        if (turn !== undefined) m.rotation.y = turn;
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const u = rest[i * 3] * s;
            const v = rest[i * 3 + 1] * s;
            const k = u / 2.2;
            const wave = Math.sin(u * 3.1 - t * 5.2 + v * 0.8) * 0.16 * k + Math.sin(u * 1.3 - t * 2.3) * 0.2 * k;
            pos.setXYZ(i, u * 0.96 / s, (v - k * k * 0.32 + Math.sin(u * 2 - t * 3) * 0.04 * k) / s, wave / s);
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
    };
}
