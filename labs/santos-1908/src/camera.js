/**
 * camera — decupagem do filme (research.md §7): 13 planos em 7 capítulos.
 *
 * Cada plano tem trilho de posição (Catmull-Rom por 2–3 chaves), alvo, FOV e foco.
 * Planos `rel` vivem no referencial do Kasato Maru (x bombordo, z proa) e são
 * levados ao mundo pela pose do navio no instante t — a câmera nunca "erra" o navio
 * e não atravessa o casco, porque as chaves ficam fora do volume do modelo.
 * Cortes secos com fade de 0,45 s (post.params.fade). Arrastar = olhar em volta;
 * soltar devolve o olhar ao trilho.
 *
 * Suporte da câmera (`rig`), somado ao trilho como função pura de t:
 *   ombro  senos de 0,31 a 1,9 Hz, ±0,25° e ±2 cm: operador parado ou andando devagar
 *   bote   arfagem de ±16 cm (5,9 s) e balanço de ±0,9° (7,7 s): câmera num escaler
 *   grua   deriva de ±0,06° (sem o campo, o padrão)
 * Desligado com prefers-reduced-motion.
 */
import * as THREE from 'three';
import { FILM_DURATION, kasatoPose } from './config.js';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';

const SHIP = (x, y, z) => ({ ship: [x, y, z] });

/** t0, t1, rel?, pos[], look[] (ponto fixo, [x,y,z] ou {ship:[…]} relativo ao navio), fov[], dof (alcance; 0 = tudo em foco), expo (diafragma do plano), rig (ombro, bote), fit (proporção que precisa caber em tela estreita), dry (sem água no quadro: dispensa o espelho) */
const SHOTS = [
    // — Mar aberto —
    { t0: 0, t1: 13, fit: 1.7, rel: true, pos: [[-125, 6, 205], [-104, 4.6, 160], [-86, 3.6, 124]], look: [SHIP(0, 10, 6), SHIP(0, 10, 0)], fov: [34, 31], dof: 0, rig: 'bote' },
    { t0: 13, t1: 28, rel: true, pos: [[-46, 62, -168], [-36, 45, -122], [-30, 35, -94]], look: [SHIP(4, 8, 70), SHIP(6, 6, 90)], fov: [40, 38], dof: 0, fog: 0.65 },
    // — Estuário —
    { t0: 28, t1: 42, fit: 1.7, rel: true, pos: [[-235, 17, 75], [-205, 12, 28], [-178, 9, -14]], look: [SHIP(0, 10, 6), SHIP(0, 10, 0)], fov: [31, 28], dof: 0, rig: 'bote' },
    { t0: 42, t1: 55, rel: true, pos: [[-1.2, 9.95, 55.4], [-1.2, 9.95, 55.4]], look: [SHIP(22, 7.5, 180), SHIP(46, 6.5, 180)], fov: [50, 46], dof: 0, rig: 'ombro' },
    // — Porto do café —
    { t0: 55, t1: 69, pos: [[12.6, 4.05, -16], [12.2, 3.95, -44], [12.6, 4.1, -70]], look: [[9, 3.4, -100], [-24, 6, -190]], fov: [44, 40], dof: 60, rig: 'ombro' },
    { t0: 69, t1: 82, fit: 1.7, pos: [[36, 27, -132], [32, 24, -100], [29, 22.5, -74]], look: [SHIP(0, 8, 0), SHIP(0, 8, 10)], fov: [38, 34], dof: 0 },
    { t0: 82, t1: 95, fit: 1.7, pos: [[-150, 3.0, 100], [-136, 3.2, 64], [-122, 3.5, 34]], look: [SHIP(0, 10, 14), SHIP(0, 10, 6)], fov: [36, 33], dof: 0, rig: 'bote' },
    // — Atracação · 9h30 —
    { t0: 95, t1: 110, pos: [[4.3, 4.1, 86], [4.7, 4.0, 79]], look: [SHIP(0, 7.5, 54), SHIP(-1, 8, 46)], fov: [38, 34], dof: 40, rig: 'ombro' },
    { t0: 110, t1: 125, pos: [[-68, 54, -48], [-57, 41, -20], [-50, 34, 6]], look: [[-3, 5, -6], [1, 5, 8]], fov: [36, 33], dof: 0, fog: 0.7 },
    // — Olhar dos passageiros —
    { t0: 125, t1: 138, dry: true, rel: true, pos: [[3.6, 6.2, -46], [3.6, 6.2, -42], [3.6, 6.25, -38.6]], look: [SHIP(46, 7.0, -16), SHIP(46, 7.6, 2)], fov: [48, 44], dof: 70, focus: 28, rig: 'ombro' },
    { t0: 138, t1: 148, dry: true, pos: [[17.6, 10.9, -34], [17.0, 10.6, -21]], look: [SHIP(7.2, 8.1, -21), SHIP(7.2, 8.1, -11)], fov: [17, 15], dof: 9, expo: 1.8 },
    // — Valongo —
    { t0: 148, t1: 162, dry: true, pos: [[48.6, 3.7, 212], [49.4, 4.0, 231], [50.4, 4.5, 246]], look: [[56.5, 5.5, 282], [58, 7.5, 292]], fov: [42, 38], dof: 45, expo: 1.2, rig: 'ombro' },
    // — Porto e cidade —
    { t0: 162, t1: 180, pos: [[150, 48, 70], [215, 106, 120], [300, 186, 176]], look: [[-60, 12, -10], [-230, 34, -60]], fov: [38, 44], dof: 0, fog: 0.4 }
];

const RIGS = {
    ombro: { sway: 0.0044, lift: 0.02, roll: 0.0022, f: 1 },
    bote: { sway: 0.0035, lift: 0.16, roll: 0.016, f: 0.42 },
    grua: { sway: 0.001, lift: 0.01, roll: 0, f: 0.5 }
};
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Soma de senos sem período comum, em −1…1. */
const drift = (t, k) => 0.5 * Math.sin(t * 1.95 + k) + 0.3 * Math.sin(t * 4.7 + k * 2.3) + 0.2 * Math.sin(t * 11.9 + k * 4.1);

const _pose = {};
const _v = new THREE.Vector3();

function toWorld(p, t, out) {
    kasatoPose(t, _pose);
    const c = Math.cos(_pose.heading);
    const s = Math.sin(_pose.heading);
    return out.set(_pose.x + p[0] * c + p[2] * s, p[1], _pose.z - p[0] * s + p[2] * c);
}

export function createCamera(ctx) {
    const { camera, canvas, post } = ctx;
    const curves = SHOTS.map((sh) => new THREE.CatmullRomCurve3(sh.pos.map((p) => new THREE.Vector3(...p)), false, 'centripetal'));
    const state = {
        filmT: 0, playing: false, yaw: 0, pitch: 0, drag: false, id: -1, lastX: 0, lastY: 0, release: 0,
        rate: 1, ended: false
    };
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    const la = new THREE.Vector3();
    const lb = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const sph = new THREE.Spherical();

    const onDown = (e) => {
        if (state.drag) return;
        state.drag = true;
        state.id = e.pointerId;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        state.release = 0;
    };
    const onMove = (e) => {
        if (!state.drag || e.pointerId !== state.id) return;
        state.yaw -= (e.clientX - state.lastX) * 0.004;
        state.pitch = clamp(state.pitch - (e.clientY - state.lastY) * 0.003, -0.6, 0.6);
        state.yaw = clamp(state.yaw, -1.6, 1.6);
        state.lastX = e.clientX;
        state.lastY = e.clientY;
    };
    const onUp = (e) => {
        if (e.type !== 'blur' && e.pointerId !== state.id) return;
        if (state.drag) state.release = 0.001;
        state.drag = false;
    };
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp); // arrasto preso quando a janela perde o foco

    const resolve = (ref, t, out) => (ref.ship ? toWorld(ref.ship, t, out) : out.set(ref[0], ref[1], ref[2]));

    function apply(t) {
        if (state.debug) {
            state.dry = false;
            // modo de inspeção (window.__lab.free): câmera fixa fora do trilho
            camera.position.fromArray(state.debug.pos);
            look.fromArray(state.debug.look);
            camera.lookAt(look);
            camera.fov = state.debug.fov || 45;
            camera.updateProjectionMatrix();
            if (post) { post.params.dofRange = 0; post.params.fade = 1; post.params.exposure = 1; }
            return look;
        }
        const time = clamp(t, 0, FILM_DURATION - 0.001);
        let i = 0;
        while (i < SHOTS.length - 1 && time >= SHOTS[i].t1) i++;
        const sh = SHOTS[i];
        state.dry = Boolean(sh.dry) && !state.yaw && !state.pitch;
        const raw = clamp((time - sh.t0) / (sh.t1 - sh.t0), 0, 1);
        const u = lerp(raw, smoothstep(0, 1, raw), 0.4);
        curves[i].getPoint(u, pos);
        if (sh.rel) toWorld([pos.x, pos.y, pos.z], time, pos);
        resolve(sh.look[0], time, la);
        resolve(sh.look[1], time, lb);
        look.lerpVectors(la, lb, u);

        const rig = RIGS[sh.rig] || RIGS.grua;
        if (!STILL) {
            const q = time * rig.f;
            const reach = pos.distanceTo(look) * rig.sway;
            pos.y += rig.lift * Math.sin(q * 2.55 + 0.6) * 0.7 + rig.lift * 0.3 * drift(q, 9);
            pos.x += 0.015 * drift(q, 5);
            dir.subVectors(look, pos).normalize();
            look.x -= dir.z * drift(q, 1) * reach;
            look.z += dir.x * drift(q, 1) * reach;
            look.y += drift(q, 3) * reach * 0.8;
        }
        camera.position.copy(pos);
        if (state.yaw || state.pitch) {
            dir.subVectors(look, pos);
            const dist = dir.length();
            sph.setFromVector3(dir);
            sph.theta += state.yaw;
            sph.phi = clamp(sph.phi + state.pitch, 0.25, Math.PI - 0.25);
            look.copy(pos).add(_v.setFromSpherical(sph).setLength(dist));
        }
        camera.lookAt(look);
        if (!STILL && rig.roll) camera.rotateZ(rig.roll * Math.sin(time * rig.f * 1.95 + 2));
        const fov = lerp(sh.fov[0], sh.fov[1], u);
        // janela estreita: abre o campo até caber a mesma largura de um quadro de proporção `fit`
        const wide = Math.max(1, (sh.fit ?? 1.1) / camera.aspect);
        const f = Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * wide)));
        if (Math.abs(camera.fov - f) > 0.02) {
            camera.fov = f;
            camera.updateProjectionMatrix();
        }
        if (post) {
            post.params.dofRange = sh.dof;
            // lente aberta só na teleobjetiva; nas demais o fundo amacia sem se dissolver
            post.params.dofMax = sh.dof > 20 ? 0.38 : 1;
            post.params.exposure = sh.expo ?? 1;
            // planos aéreos atravessam muita bruma: aliviamos para o porto continuar legível
            post.params.fogDensity = ctx.fogBase * (sh.fog ?? 1);
            post.params.fogSunGlow = ctx.glowBase * (sh.fog ?? 1);
            post.params.dofFocus = sh.focus ?? pos.distanceTo(look);
            const fade = Math.min(1, (time - sh.t0) / 0.45, (sh.t1 - time) / 0.4);
            post.params.fade = smoothstep(0, 1, clamp(fade, 0, 1));
        }
        return look;
    }

    return {
        get filmT() { return state.filmT; },
        get playing() { return state.playing; },
        /** Verdadeiro quando o plano não mostra água. */
        get dry() { return state.dry; },
        get moving() { return state.drag || state.release > 0 || state.changed; },
        set playing(v) { state.playing = v; if (v) state.ended = false; },
        get ended() { return state.ended; },
        /** Velocidade de reprodução (0,5× / 1× / 2×) — o filme inteiro, não só o navio. */
        get rate() { return state.rate; },
        set rate(v) { state.rate = v; },
        look,
        restart() {
            state.filmT = 0;
            state.ended = false;
            state.yaw = state.pitch = 0;
            apply(0);
        },
        free(pos, lookAt, fov) {
            state.debug = pos ? { pos, look: lookAt, fov } : null;
            state.changed = true;
        },
        seek(t) {
            state.filmT = clamp(t, 0, FILM_DURATION - 0.01);
            state.ended = false;
            state.yaw = state.pitch = 0;
            apply(state.filmT);
        },
        update(dt) {
            state.changed = false;
            if (state.playing) {
                state.filmT += dt * state.rate;
                // fim do filme: para no último quadro (main.js mostra o cartão final)
                if (state.filmT >= FILM_DURATION - 0.01) {
                    state.filmT = FILM_DURATION - 0.01;
                    state.playing = false;
                    state.ended = true;
                }
            }
            if (state.release > 0 && !state.drag) {
                state.release += dt;
                const k = 1 - Math.exp(-dt * 2.2 * smoothstep(0.3, 1.2, state.release));
                state.yaw *= 1 - k;
                state.pitch *= 1 - k;
                if (Math.abs(state.yaw) + Math.abs(state.pitch) < 0.002) {
                    state.yaw = state.pitch = 0;
                    state.release = 0;
                }
            }
            apply(state.filmT);
        },
        dispose() {
            canvas.removeEventListener('pointerdown', onDown);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            window.removeEventListener('blur', onUp);
        }
    };
}
