/**
 * povo — quem viu acontecer: comissão e curiosos no Aéro-Club, o parque da Torre, os jardins do Trocadéro,
 * a arquibancada de Auteuil e a grama de Bagatelle. Todos olham para a aeronave; quem se anima, acena.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { loadPeople, Crowd, BONE } from './gente.js';
import { AERO, PISTA } from './config.js';
import { chao } from './relevo.js';

const PARADO = ['look', 'wait1', 'wait2', 'clasp', 'behind', 'talk1', 'talk2', 'point'];
const TIPOS = [['ge1', 4], ['ge2', 4], ['la1', 6], ['cu1', 1], ['bo1', 1], ['ba3', 0.6], ['ba5', 0.6]];

/** Panamá de aba larga, com a fita preta; origem na linha da testa. */
function panama() {
    const g = new THREE.Group();
    const palha = new THREE.MeshStandardMaterial({ color: 0xd9c79c, roughness: 0.82, side: THREE.DoubleSide });
    palha.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvT = uv;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;').replace('#include <map_fragment>', 'float tr = sin(vT.x * 700.0) * sin(vT.y * 210.0); diffuseColor.rgb *= 0.88 + 0.14 * tr;');
    };
    const V = (r, y) => new THREE.Vector2(r, y);
    const copa = new THREE.LatheGeometry([V(0, 0.105), V(0.03, 0.112), V(0.06, 0.122), V(0.082, 0.117), V(0.094, 0.095), V(0.101, 0.05), V(0.105, 0), V(0.125, -0.006), V(0.16, -0.012), V(0.195, -0.026), V(0.205, -0.034), V(0.203, -0.037), V(0.16, -0.016), V(0.107, -0.006)], 40);
    { // copa oval e aba caída na frente e atrás
        const p = copa.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z); p.setXYZ(i, x * 0.92, y - (r > 0.11 ? (r - 0.11) * 0.34 * (z / r) ** 2 : 0), z * 1.1); }
        copa.computeVertexNormals();
    }
    const c = new THREE.Mesh(copa, palha);
    const fita = new THREE.Mesh(new THREE.CylinderGeometry(0.1015, 0.107, 0.03, 40, 1, true).scale(0.92, 1, 1.1).translate(0, 0.017, 0), new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 0.6 }));
    c.castShadow = true;
    g.add(c, fita);
    return g;
}

export async function criaPovo(ctx) {
    const { scene, tier } = ctx;
    const lib = await loadPeople(ctx);
    const crowd = new Crowd(ctx, lib);
    const rnd = seeded(1901);
    const k = { high: 1, medium: 0.6, low: 0.28 }[tier];
    const peso = TIPOS.reduce((s, t) => s + t[1], 0);
    const sorteia = () => { let r = rnd() * peso; for (const [t, p] of TIPOS) { r -= p; if (r < 0) return t; } return 'ge1'; };
    const tinta = () => [0, 1, 2].map(() => { const v = 0.62 + rnd() * 0.5; return new THREE.Color(v * (0.95 + rnd() * 0.1), v * (0.95 + rnd() * 0.08), v * (0.92 + rnd() * 0.1)); });
    const grupos = {};
    const usados = [];
    const poe = (g, x, z) => {
        if (usados.some((u) => (u[0] - x) ** 2 + (u[1] - z) ** 2 < 0.42)) return;
        usados.push([x, z]);
        const clip = PARADO[Math.floor(rnd() * PARADO.length)];
        const p = crowd.add(sorteia(), [clip, 'wave'], { scale: 0.95 + rnd() * 0.09, tint: tinta() });
        p.x = x; p.z = z; p.y = chao(x, z); p.yaw = rnd() * 6.28;
        Object.assign(p, { ph: rnd() * 40, animo: rnd(), ritmo: 0.85 + rnd() * 0.3, vira: 0.6 + rnd() });
        (grupos[g] ??= { l: [], x: 0, z: 0 }).l.push(p);
    };
    const nuvem = (g, n, cx, cz, rx, rz, giro = 0, vazio = 0) => {
        for (let i = 0; i < n * k; i++) {
            const a = rnd() * 6.283, r = vazio + (1 - vazio) * Math.sqrt(rnd()), u = Math.cos(a) * rx * r, v = Math.sin(a) * rz * r;
            poe(g, cx + u * Math.cos(giro) - v * Math.sin(giro), cz + u * Math.sin(giro) + v * Math.cos(giro));
        }
    };
    // parque do Aéro-Club: roda em volta da largada, com a comissão mais perto
    nuvem('aero', 90, AERO.x + 6, AERO.z + 32, 30, 24, 0, 0.62);
    nuvem('aero', 24, AERO.x + 34, AERO.z + 26, 10, 14, 0.3);
    nuvem('torre', 60, 60, 62, 46, 40, 0.7, 0.3);
    nuvem('trocadero', 90, -352, -330, 60, 26, -0.75);
    nuvem('auteuil', 150, -2740, 1010, 90, 12, 1.2);
    // Bagatelle: duas alas ao longo da pista, deixando 44 m livres
    const s = Math.sin(PISTA.proa), c = -Math.cos(PISTA.proa);
    for (let i = 0; i < 230 * k; i++) {
        const d = 10 + rnd() ** 1.4 * 330, lado = rnd() < 0.68 ? -1 : 1, l = (22 + rnd() ** 2 * 14) * lado;
        poe('bagatelle', PISTA.x + s * d - c * l, PISTA.z + c * d + s * l);
    }
    for (const g of Object.values(grupos)) { g.x = g.l.reduce((q, p) => q + p.x, 0) / g.l.length; g.z = g.l.reduce((q, p) => q + p.z, 0) / g.l.length; g.r = Math.max(...g.l.map((p) => Math.hypot(p.x - g.x, p.z - g.z))); }

    const tom = (v) => [0, 1, 2].map(() => new THREE.Color(v, v * 0.98, v * 0.95));
    const piloto = crowd.add('ge1', ['rail', 'drive', 'wave'], { scale: 0.955, tint: tom(0.42) }); // ele media 1,65 m
    const farman = crowd.add('ge2', ['drive', 'point'], { tint: tom(0.7) });
    const motorista = crowd.add('cu1', ['drive'], { tint: tom(0.8) });
    for (const p of [piloto, farman, motorista]) { p.parent = new THREE.Matrix4(); p.visible = false; p.fixo = true; }
    farman.yaw = motorista.yaw = Math.PI;
    crowd.build();

    const chapeu = panama();
    chapeu.matrixAutoUpdate = false;
    chapeu.visible = false;
    scene.add(chapeu);
    const M = new THREE.Matrix4(), H = new THREE.Matrix4(), animo = {};
    return {
        crowd, grupos, piloto, farman, motorista, chapeu,
        /** Entusiasmo de um grupo por alguns segundos (0 a 1). */
        anima(g, forca = 1, seg = 6) { animo[g] = { forca, ate: performance.now() / 1000 + seg }; },
        /** Quanto barulho a multidão faz perto da câmera (0 a 1). */
        rumor(cam) { let r = 0; for (const g of Object.values(grupos)) { const d = Math.hypot(cam.x - g.x, cam.z - g.z, cam.y - chao(g.x, g.z)); r = Math.max(r, Math.min(1, g.l.length / 60) * Math.max(0, 1 - d / 330)); } return r; },
        update(camera, foco, t, dt) {
            const agora = performance.now() / 1000;
            for (const [n, g] of Object.entries(grupos)) {
                const perto = Math.hypot(camera.position.x - g.x, camera.position.z - g.z) < g.r + 520;
                const a = animo[n], forca = a && agora < a.ate ? a.forca : 0;
                const df = foco ? Math.hypot(foco.x - g.x, foco.z - g.z) : 1e9;
                for (const p of g.l) {
                    p.visible = perto;
                    if (!perto) continue;
                    p.time = t * p.ritmo + p.ph;
                    const quer = p.animo < forca * 0.8 ? 1 : 0;
                    p.mix += (quer - p.mix) * Math.min(1, dt * 2.4);
                    if (p.mix > 0.02) { p.clipB = 'wave'; p.timeB = t * 1.25 * p.ritmo + p.ph; } else { p.clipB = null; p.mix = 0; }
                    if (df < 900) {
                        const alvo = Math.atan2(foco.x - p.x, foco.z - p.z);
                        p.yaw += Math.atan2(Math.sin(alvo - p.yaw), Math.cos(alvo - p.yaw)) * Math.min(1, dt * p.vira);
                    }
                }
            }
            crowd.update(camera);
            chapeu.visible = piloto.visible;
            if (piloto.visible) {
                crowd.pose(piloto);
                crowd.bone(piloto, BONE.Head, M);
                const j = piloto.type.joints[BONE.Head];
                chapeu.matrix.copy(M).multiply(H.makeTranslation(j[0], j[1] + 0.135, j[2] + 0.035));
                chapeu.matrixWorldNeedsUpdate = true;
            }
        }
    };
}
