/**
 * Via Cássia · câmera.
 *
 * SEGUIR   órbita em torno do peito: arrastar gira, roda ou pinça aproxima. Sem toque por 4 s,
 *          volta devagar para trás de Aulo.
 * CINEMA   planos de 8 a 11 s presos ao caminhante, com lente e profundidade de campo próprias.
 * Nos dois, a câmera nunca desce a menos de 28 cm do chão.
 */
import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../shared/gfx/core.js';
import { altura, eixo, piso, rumo } from './caminho.js';

/** Cada plano devolve posição e alvo no referencial de Aulo: x à esquerda dele, z à frente. */
const PLANOS = [
    { dur: 10, fov: 32, de: t => [lerp(1.5, 0.7, t), 1.25, lerp(4.6, 3.9, t)], para: () => [0, 1.42, 0] },
    { dur: 9, fov: 40, de: t => [lerp(-4.6, -3.7, t), lerp(0.9, 1.15, t), lerp(-1.8, 1.4, t)], para: () => [0, 1.18, 0.4] },
    { dur: 11, fov: 46, de: t => [lerp(0.7, -0.6, t), lerp(2.0, 4.6, smoothstep(0, 1, t)), lerp(-4.2, -7.6, t)], para: t => [0, 1.3, lerp(3, 9, t)] },
    { dur: 8, fov: 24, de: t => [lerp(2.2, 1.7, t), 1.62, lerp(2.0, 2.4, t)], para: () => [0, 1.60, 0] },
    { dur: 8, fov: 38, de: t => [lerp(1.5, 1.1, t), 0.34, lerp(1.9, 0.9, t)], para: () => [0, 0.36, 0] },
    { dur: 11, fov: 22, de: t => [lerp(-1.6, 1.2, t), lerp(1.8, 2.3, t), lerp(-15, -13, t)], para: () => [0, 1.5, 6] },
    { dur: 10, fov: 42, de: t => [lerp(4.8, 4.0, t), lerp(2.6, 1.7, t), lerp(3.8, -1.2, t)], para: () => [0, 1.15, 0.5] }
];

export function criaCamera(stage, canvas) {
    const cam = stage.camera;
    const s = { segue: 2.4, modo: 'seguir', yaw: 0.34, pitch: 0.10, dist: 4.3, distA: 4.3, parado: 9, plano: 0, t: 0, corte: true, fov: 42, reto: 0 };
    const alvo = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const foco = new THREE.Vector3();
    const dedos = new Map();
    let pinca = 0;

    const mexe = () => { s.parado = 0; if (s.modo === 'cinema') api.define('seguir'); };
    canvas.addEventListener('pointerdown', e => {
        dedos.set(e.pointerId, [e.clientX, e.clientY]);
        try { canvas.setPointerCapture(e.pointerId); } catch { /* toque já encerrado */ }
    });
    canvas.addEventListener('pointermove', e => {
        const a = dedos.get(e.pointerId);
        if (!a) return;
        const dx = e.clientX - a[0];
        const dy = e.clientY - a[1];
        dedos.set(e.pointerId, [e.clientX, e.clientY]);
        if (Math.hypot(dx, dy) < 0.5) return;
        mexe();
        if (dedos.size === 2) {
            const [p, q] = [...dedos.values()];
            const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (pinca) s.dist = clamp(s.dist * pinca / d, 1.5, 13);
            pinca = d;
            return;
        }
        s.yaw -= dx * 0.0052;
        s.pitch = clamp(s.pitch + dy * 0.0042, -0.28, 1.15);
    });
    const solta = e => { dedos.delete(e.pointerId); pinca = 0; };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, solta);
    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        mexe();
        s.dist = clamp(s.dist * Math.exp(clamp(e.deltaY, -80, 80) * 0.0022), 1.5, 13);
    }, { passive: false });

    const api = {
        estado: s,
        /** Ângulo do mundo para onde a câmera olha: base do controle livre. */
        get frente() { return Math.atan2(alvo.x - cam.position.x, alvo.z - cam.position.z); },
        define(modo) {
            s.modo = modo;
            s.t = 0;
            s.corte = modo === 'cinema';
            api.aoTrocar?.(modo);
        },
        /**
         * Controle livre: o rumo sai do ângulo da câmera, então ela não pode perseguir as costas de Aulo
         * no ritmo normal, ou o giro se realimenta. `lateral` 0 mantém o ângulo; 1 persegue devagar.
         */
        guia(ativo, lateral = 0) {
            s.segue = ativo ? 0.4 * lateral : 2.4;
            if (!ativo) return;
            s.parado = 0;
            if (s.modo === 'cinema') api.define('seguir');
        },
        gira(dx, dy) { mexe(); s.yaw -= dx; s.pitch = clamp(s.pitch + dy, -0.28, 1.15); },
        proximoPlano() { s.plano = (s.plano + 1) % PLANOS.length; s.t = 0; s.corte = true; },
        atualiza(dt, aulo, vel) {
            const p = aulo.position;
            const estreito = cam.aspect < 0.8;
            let fov;
            let dofF = 0;
            if (s.modo === 'cinema') {
                const plano = PLANOS[s.plano];
                s.t += dt;
                const t = clamp(s.t / plano.dur);
                const r = aulo.rotation.y;
                const poe = ([x, y, z], out) => out.set(p.x + x * Math.cos(r) + z * Math.sin(r), p.y + y, p.z - x * Math.sin(r) + z * Math.cos(r));
                poe(plano.de(t), foco);
                if (s.corte) pos.copy(foco);
                else pos.set(damp(pos.x, foco.x, 7, dt), damp(pos.y, foco.y, 7, dt), damp(pos.z, foco.z, 7, dt));
                poe(plano.para(t), foco);
                if (s.corte) alvo.copy(foco);
                else alvo.set(damp(alvo.x, foco.x, 9, dt), damp(alvo.y, foco.y, 9, dt), damp(alvo.z, foco.z, 9, dt));
                // no retrato a lente abre para o corpo não sair do quadro
                fov = plano.fov * (estreito ? 1.35 : 1);
                dofF = Math.hypot(pos.x - p.x, pos.z - p.z);
                s.corte = false;
                if (t >= 1) api.proximoPlano();
            } else {
                s.parado += dt;
                if (s.parado > 4 && vel > 0.3) {
                    s.yaw = damp(s.yaw, Math.sin(p.z * 0.02) * 0.42, 0.5, dt);
                    s.pitch = damp(s.pitch, 0.10, 0.5, dt);
                }
                s.reto = damp(s.reto, Math.atan2(Math.sin(aulo.rotation.y - s.reto), Math.cos(aulo.rotation.y - s.reto)) + s.reto, s.segue, dt);
                s.distA = damp(s.distA, s.dist, 7, dt);
                const a = s.reto + Math.PI + s.yaw;
                const d = s.distA * (estreito ? 1.22 : 1);
                const perto = smoothstep(3.2, 1.6, s.distA);
                foco.set(p.x, p.y + lerp(1.28, 1.6, perto), p.z);
                // terço: Aulo um pouco fora do centro quando há largura
                const desvio = (estreito ? 0.05 : 0.42) * (1 - perto);
                foco.x += Math.cos(a) * desvio;
                foco.z -= Math.sin(a) * desvio;
                alvo.set(damp(alvo.x, foco.x, 14, dt), damp(alvo.y, foco.y, 9, dt), damp(alvo.z, foco.z, 14, dt));
                if (alvo.distanceToSquared(foco) > 25) alvo.copy(foco);
                pos.set(alvo.x + Math.sin(a) * Math.cos(s.pitch) * d, alvo.y + Math.sin(s.pitch) * d + 0.12, alvo.z + Math.cos(a) * Math.cos(s.pitch) * d);
                fov = lerp(42, 34, perto) * (estreito ? 1.2 : 1);
            }
            const chao = Math.max(altura(pos.x, pos.z), Math.abs(pos.x - eixo(pos.z)) < 3 ? piso(pos.x, pos.z) : -99) + 0.28;
            pos.y = Math.max(pos.y, chao);
            cam.position.copy(pos);
            cam.lookAt(alvo);
            s.fov = s.corte ? fov : damp(s.fov, fov, s.modo === 'cinema' && s.t < 0.1 ? 60 : 5, dt);
            if (Math.abs(cam.fov - s.fov) > 0.01) {
                cam.fov = s.fov;
                cam.updateProjectionMatrix();
            }
            const pp = stage.pipeline.params;
            pp.dofFocus = dofF || s.distA;
            pp.dofRange = s.modo === 'cinema' ? (fov < 34 ? 9 : 0) : s.distA < 2.4 ? 7 : 0;
        },
        /** Enquadramento fixo, usado na abertura e nas prévias. */
        fixa(p, a, fov) {
            pos.set(...p);
            alvo.set(...a);
            cam.position.copy(pos);
            cam.fov = s.fov = fov;
            cam.updateProjectionMatrix();
            cam.lookAt(alvo);
        },
        reto(z) { s.reto = rumo(z); }
    };
    return api;
}
