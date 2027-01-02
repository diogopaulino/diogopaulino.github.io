/** Pintura fictícia da Patrulha da Orla. A mesma marca vai nas duas portas
 * e no capô. Os prefixos de teto vêm do resto da metade de cima deste atlas de 512 × 512;
 * a de baixo guarda o letreiro das portas e do capô dos táxis. */
import * as THREE from 'three';
import { FLEET } from './viaturas.js';
import { twoWheels } from './frota.js';

let decal;
export function badge() {
    if (decal) return decal;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#e8eaeb';
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = '#102641';
    g.beginPath();
    g.moveTo(54, 6);
    g.lineTo(98, 21);
    g.quadraticCurveTo(99, 94, 54, 118);
    g.quadraticCurveTo(9, 94, 10, 21);
    g.fill();
    g.fillStyle = '#fcbd37';
    g.beginPath();
    g.arc(54, 46, 19, 0, 2 * Math.PI);
    g.fill();
    g.strokeStyle = '#e8eaeb';
    g.lineWidth = 6;
    for (const y of [64, 77]) {
        g.beginPath();
        g.moveTo(28, y);
        g.bezierCurveTo(44, y + 10, 63, y - 12, 80, y);
        g.stroke();
    }
    g.fillStyle = '#102641';
    g.font = '900 74px sans-serif';
    g.fillText('PATRULHA', 106, 73, 393);
    g.font = 'bold 32px sans-serif';
    g.fillText('ORLA DE SANTOS', 137, 111, 351);
    g.fillStyle = '#e8eaeb';
    g.textAlign = 'center';
    g.font = 'bold 50px sans-serif';
    for (let i = 0; i < 8; i++) g.fillText(String(301 + i), 64 + (i % 4) * 128, 177 + 64 * Math.floor(i / 4));
    g.fillStyle = '#f4f7f5';
    g.font = 'italic 900 176px Arial, sans-serif';
    g.fillText('TÁXI', 256, 462, 470);
    decal = new THREE.CanvasTexture(c);
    decal.colorSpace = THREE.SRGBColorSpace;
    return decal;
}

/** Um lote de caixas e outro dos halos para toda a frota, sem luzes pontuais.
 * A barra é presa ao bagageiro do SUV, y=1,69 m. */
export function lightBars(root, glow, ground) {
    const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 14 * FLEET);
    const halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
        transparent: true, blending: THREE.AdditiveBlending, map: glow, depthWrite: false
    }), 2 * FLEET);
    const metal = new THREE.Color(0x16242f);
    const glass = new THREE.Color(0xa7c2cd);
    const lamp = new THREE.Color();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4();
    const batches = [parts, halos];
    for (const mesh of batches) {
        mesh.setColorAt(0, metal);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.count = 0;
        root.add(mesh);
    }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function box(p, x, y, z, w, h, d, color) {
        at.set(x, y, z).applyQuaternion(q);
        at.x += p.x;
        at.y += p.y ?? ground;
        at.z += p.z;
        parts.setMatrixAt(parts.count, m.compose(at, q, size.set(w, h, d)));
        parts.setColorAt(parts.count++, color);
    }
    return function draw(patrols, camera, t, frustum) {
        parts.count = halos.count = 0;
        for (const p of patrols) {
            if (parts.count >= 14 * FLEET) break;
            if (p.off || !frustum.containsPoint(at.set(p.x, ground + 1.8, p.z))) continue;
            const bike = twoWheels(p);
            if (bike) {
                // Giroflex no mastro atrás do baú e dois faróis de emergência no protetor da frente.
                q.copy(p.attitude);
                box(p, 0, 1.14, -1.0, 0.03, 0.44, 0.03, metal);
            } else {
                q.setFromAxisAngle(up, p.yaw);
                box(p, 0, 1.73, 0.04, 1.38, 0.058, 0.29, metal);
                box(p, 0, 1.825, 0.04, 0.33, 0.11, 0.24, glass);
                box(p, -0.28, 1.86, -1.12, 0.015, 0.45, 0.015, metal);
            }
            const cycle = still || !p.responding ? 0 : Math.sin(t * 10.5 + p.unit);
            for (let side = -1; side <= 1; side += 2) {
                const power = p.responding ? Math.pow(0.5 + 0.5 * cycle * side, 2) : 0;
                if (side > 0) lamp.setRGB(1, 0.012, 0.008);
                else lamp.setRGB(0.015, 0.21, 1);
                lamp.multiplyScalar(0.52 + 6 * power);
                if (bike) {
                    box(p, 0.25 * side, 0.74, 0.36, 0.09, 0.07, 0.05, lamp);
                    box(p, 0.055 * side, 1.41, -1.0, 0.105, 0.11, 0.12, lamp);
                } else {
                    box(p, 0.48 * side, 0.71, 2.235, 0.16, 0.062, 0.035, lamp);
                    box(p, 0.42 * side, 1.82, 0.04, 0.49, 0.125, 0.26, lamp);
                }
                if (power < 0.04) continue;
                at.y += 0.07;
                halos.setMatrixAt(halos.count, m.compose(at, camera.quaternion, bike ? size.set(0.85, 0.7, 1) : size.set(1.75, 1.05, 1)));
                halos.setColorAt(halos.count++, lamp.multiplyScalar(0.4));
            }
        }
        for (const mesh of batches) {
            mesh.visible = mesh.count > 0;
            mesh.instanceColor.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
        }
    };
}
