/**
 * film — operador de câmera: percorre planos, respira como câmera na mão e deixa o público girar a cena.
 *
 * Plano = [segundos, de, até, alvo de, alvo até, fov, junto]. `junto`: true anda com o convés; o nome de um bote, com o bote. O percurso é quase linear, com arranque e parada suaves,
 * para que o corte pegue a câmera ainda em movimento, como em cinema.
 */
import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const noise = (t, k) => Math.sin(t * .83 + k) * .5 + Math.sin(t * 1.91 + k * 2.3) * .3 + Math.sin(t * 4.3 + k * 5.1) * .12;

export function createFilm() {
    const p = new THREE.Vector3();
    const l = new THREE.Vector3();
    const a = new THREE.Vector3();
    const off = new THREE.Vector3();
    const sph = new THREE.Spherical();
    const orbit = { yaw: 0, pitch: 0, zoom: 0, idle: 99 };
    let shots = null;
    let i = 0;
    let t = 0;

    /** Lente: no retrato a imagem perde largura, então o campo vertical abre. */
    function lens(fov, aspect) {
        const k = clamp(1.45 / aspect, 1, 2);
        return clamp(2 * Math.atan(Math.tan(fov * Math.PI / 360) * k) * 180 / Math.PI, 20, 88);
    }
    return {
        lens,
        play(list) { if (list === shots) return; shots = list; i = 0; t = 0; orbit.yaw = orbit.pitch = orbit.zoom = 0; orbit.idle = 99; },
        reset() { shots = null; },
        get length() { return shots ? shots.reduce((s, x) => s + x[0], 0) : 0; },
        get target() { return l; },
        get touched() { return orbit.idle < 6; },
        /** dt em segundos reais; `shake` escala o tremor da mão. */
        update(camera, dt, input, { loop = true, floor = 1, shake = 1, time = 0, hold = 6, anchor = null, boat = null, up = null } = {}) {
            if (!shots) return;
            if (input.active || input.zoom) {
                orbit.yaw -= input.dx;
                orbit.pitch = clamp(orbit.pitch - input.dy, -1.1, 1.1);
                orbit.zoom = clamp(orbit.zoom + input.zoom, -1.4, 1);
                orbit.idle = 0;
            } else orbit.idle += dt;
            const free = orbit.idle < hold;
            if (!free) {
                const k = Math.exp(-dt * .9);
                orbit.yaw *= k; orbit.pitch *= k; orbit.zoom *= k;
                t += dt;
            }
            if (t > shots[i][0]) {
                if (i < shots.length - 1) { t -= shots[i][0]; i++; } else if (loop) { t = 0; i = 0; } else t = shots[i][0];
            }
            const [d, p0, p1, l0, l1, fov, aboard] = shots[i];
            const u = clamp(t / d, 0, 1);
            const e = u + (u * u * (3 - 2 * u) - u) * .45;
            p.set(...p0).lerp(a.set(...p1), e);
            l.set(...l0).lerp(a.set(...l1), e);
            const near = typeof aboard === 'string' && boat?.(aboard);
            if (near) { p.x += near.x; p.z += near.z; l.x += near.x; l.z += near.z; }
            else if (aboard && anchor) { p.applyMatrix4(anchor); l.applyMatrix4(anchor); }       // câmera a bordo: acompanha o convés
            off.subVectors(p, l);
            sph.setFromVector3(off);
            sph.theta += orbit.yaw;
            sph.phi = clamp(sph.phi + orbit.pitch, .12, 2.6);
            sph.radius *= Math.exp(orbit.zoom);
            off.setFromSpherical(sph);
            p.addVectors(l, off);
            p.y = Math.max(p.y, floor);
            const s = shake * Math.min(1, off.length() / 40 + .25);
            p.x += noise(time, 1) * .05 * s;
            p.y += noise(time, 4) * .05 * s;
            camera.position.copy(p);
            if (up) camera.up.copy(up); else camera.up.set(0, 1, 0);
            camera.lookAt(l);
            camera.rotateY(noise(time * .9, 7) * .0022 * shake);
            camera.rotateX(noise(time * .8, 9) * .0018 * shake);
            camera.rotateZ(noise(time * .5, 3) * .0026 * shake);
            camera.fov = lens(fov, camera.aspect);
        }
    };
}
