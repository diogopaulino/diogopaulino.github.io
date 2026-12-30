/**
 * Gladiador · câmera.
 *
 * SEGUIR   órbita em torno do peito: arrastar gira, roda ou pinça aproxima. Sem toque por 4 s,
 *          volta devagar para trás de Aulo.
 * CINEMA   planos de 8 a 11 s presos ao caminhante. Retratos focam o rosto, detalhes focam os pés;
 *          os planos abertos preservam a leitura das construções e do caminho.
 * VOO      curva por pontos-chave que termina fundida na câmera de seguir; qualquer toque pula.
 * Nos dois primeiros, a câmera nunca desce a menos de 28 cm do chão.
 */
import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../shared/gfx/core.js';
import { AZ, CENTRO_Z, FORA } from './medidas-arena.js';
import { altura, eixo, piso, rumo } from './caminho.js';

/** Cada plano devolve posição e alvo no referencial de Aulo: x à esquerda dele, z à frente. */
const PLANOS = [
    { dur: 10, fov: 32, de: t => [lerp(1.5, 0.7, t), 1.25, lerp(4.6, 3.9, t)], para: () => [0, 1.42, 0], foco: 'rosto', abertura: 0.61, nitidez: 3.8 },
    { dur: 9, fov: 40, de: t => [lerp(-4.6, -3.7, t), lerp(0.9, 1.15, t), lerp(-1.8, 1.4, t)], para: () => [0, 1.18, 0.4] },
    { dur: 11, fov: 46, de: t => [lerp(0.7, -0.6, t), lerp(2.0, 4.6, smoothstep(0, 1, t)), lerp(-4.2, -7.6, t)], para: t => [0, 1.3, lerp(3, 9, t)] },
    { dur: 8, fov: 24, de: t => [lerp(2.2, 1.7, t), 1.62, lerp(2.0, 2.4, t)], para: () => [0, 1.60, 0], foco: 'rosto', abertura: 0.78, nitidez: 2.7 },
    { dur: 8, fov: 38, de: t => [lerp(1.5, 1.1, t), 0.34, lerp(1.9, 0.9, t)], para: () => [0, 0.36, 0], foco: 'pes', abertura: 0.55, nitidez: 2.8 },
    { dur: 11, fov: 22, de: t => [lerp(-1.6, 1.2, t), lerp(1.8, 2.3, t), lerp(-15, -13, t)], para: () => [0, 1.5, 6] },
    { dur: 10, fov: 42, de: t => [lerp(4.8, 4.0, t), lerp(2.6, 1.7, t), lerp(3.8, -1.2, t)], para: () => [0, 1.15, 0.5] }
];

/** Na arena os planos olham para cima: o público e o velário fazem parte do quadro. */
const PLANOS_ARENA = [
    { dur: 9, fov: 44, de: t => [lerp(1.6, 0.6, t), 0.55, lerp(4.4, 3.6, t)], para: () => [0, 1.9, 0] },
    { dur: 10, fov: 52, de: t => [lerp(-2.6, 2.2, t), lerp(1.1, 2.2, t), lerp(-5.4, -6.4, t)], para: () => [0, 2.9, 6] },
    { dur: 11, fov: 58, de: t => [lerp(9, 3, t), lerp(9, 5.2, t), lerp(-11, -10, t)], para: () => [0, 3.4, 5] },
    { dur: 8, fov: 28, de: t => [lerp(1.9, 1.3, t), 1.6, lerp(2.3, 2.7, t)], para: () => [0, 1.62, 0], foco: 'rosto', abertura: 0.73, nitidez: 3.25 }
];

/** O que muda de um ato para o outro: chão, balanço do ângulo, inclinação de repouso, planos e limites. */
const ESTRADA = { chao: (x, z) => Math.abs(x - eixo(z)) < 3 ? piso(x, z) : altura(x, z), balanco: 0.16, pitch: 0.10, planos: PLANOS, limita: () => {} };
export const terrenoArena = arena => ({
    chao: arena.chao, balanco: 0.22, pitch: -0.03, planos: PLANOS_ARENA, limita: arena.camera,
    corredor(p) {
        const z = p.z - CENTRO_Z;
        const entrada = smoothstep(AZ - 10, AZ - 2, z);
        const saida = 1 - smoothstep(AZ + FORA, AZ + FORA + 7, z);
        return entrada * saida * (1 - smoothstep(1.8, 6, Math.abs(p.x))) * smoothstep(0.42, 0.65, arena.estado.aberto);
    }
});
const angulo = r => Math.atan2(Math.sin(r), Math.cos(r));

/** Three.js usa FOV vertical. Em retrato, preserva um ângulo horizontal mínimo para o assunto. */
function lentePorFormato(fov, proporcao, minimoHorizontal) {
    const vertical = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(minimoHorizontal) * 0.5) / Math.max(0.38, proporcao)));
    return Math.min(68, Math.max(fov, vertical));
}

export function criaCamera(stage, canvas) {
    let terreno = ESTRADA;
    let voo = null;
    const cam = stage.camera;
    const s = { guiando: false, modo: 'seguir', yaw: 0.16, pitch: 0.10, dist: 4.3, distA: 4.3, parado: 9, plano: 0, t: 0, corte: true, fov: 42, reto: 0, mao: 0, coberto: 0, cobertoLado: 0, mira: null };
    const alvo = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const foco = new THREE.Vector3();
    const trilho = new THREE.Vector3();
    const saidaCinema = new THREE.Vector3();
    const alvoCinema = new THREE.Vector3();
    const vp = new THREE.Vector3();
    const va = new THREE.Vector3();
    const olho = new THREE.Vector3();
    const braco = new THREE.Vector3();
    const ponto = new THREE.Vector3();
    const eixoOptico = new THREE.Vector3();
    const assunto = new THREE.Vector3();
    const pontoFoco = new THREE.Vector3();
    const dedos = new Map();
    const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
    let pinca = 0;
    let oclusao = 1;
    let corredor = 0;
    let modelo, cabeca, peE, peD;
    let aberturaAtual = 0;
    let distanciaAtual = 0;
    let campoAtual = 3.8;
    let voltaOrbita = 0;
    let ergue = 0;
    let afasta = 0;

    const mexe = () => { voo = null; s.parado = 0; if (s.modo === 'cinema') api.define('seguir'); };
    function medePinca() {
        const [a, b] = dedos.values();
        return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
    }
    canvas.addEventListener('pointerdown', e => {
        if (api.bloqueiaEntrada?.() || e.pointerType === 'mouse' && e.button !== 0 || dedos.size >= 2) return;
        dedos.set(e.pointerId, [e.clientX, e.clientY]);
        pinca = medePinca();
        try { canvas.setPointerCapture(e.pointerId); } catch { /* toque já encerrado */ }
    });
    window.addEventListener('pointermove', e => {
        const a = dedos.get(e.pointerId);
        if (!a || api.bloqueiaEntrada?.()) return;
        const dx = e.clientX - a[0];
        const dy = e.clientY - a[1];
        dedos.set(e.pointerId, [e.clientX, e.clientY]);
        if (Math.hypot(dx, dy) < 0.5) return;
        mexe();
        if (dedos.size === 2) {
            const d = medePinca();
            if (pinca > 1 && d > 1) s.dist = clamp(s.dist * pinca / d, 1.5, 13);
            pinca = d;
            return;
        }
        s.yaw = angulo(s.yaw - dx * 0.0052);
        s.pitch = clamp(s.pitch + dy * 0.0042, -0.28, 1.15);
    });
    const solta = e => { if (dedos.delete(e.pointerId)) pinca = medePinca(); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(t, solta);
    window.addEventListener('blur', () => { dedos.clear(); pinca = 0; });
    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        if (api.bloqueiaEntrada?.()) return;
        mexe();
        s.dist = clamp(s.dist * Math.exp(clamp(e.deltaY, -80, 80) * 0.0022), 1.5, 13);
    }, { passive: false });

    /** Encurta o braço da câmera antes de um tronco, construção ou talude encobrir Aulo. */
    function encurta(dt, corte) {
        braco.subVectors(pos, alvo);
        const d2 = braco.x ** 2 + braco.z ** 2;
        let limite = 1;
        if (d2 > 0.01) {
            const d = Math.sqrt(d2);
            for (const [x, z, r] of api.obstaculos) {
                const dx = x - alvo.x;
                const dz = z - alvo.z;
                const raio = r + 0.14;
                const centro = (dx * braco.x + dz * braco.z) / d2;
                if (centro <= 0 || centro > limite + raio / d) continue;
                const distancia2 = dx ** 2 + dz ** 2 - centro ** 2 * d2;
                if (distancia2 >= raio ** 2) continue;
                const entrada = centro - Math.sqrt((raio ** 2 - distancia2) / d2);
                if (entrada > 0.06) limite = Math.min(limite, entrada);
            }
        }
        let pisoLivre = 0;
        const amostras = Math.min(16, Math.max(6, Math.ceil(braco.length() / 0.7)));
        for (let i = 1; i <= amostras; i++) {
            const t = i / amostras * limite;
            ponto.copy(alvo).addScaledVector(braco, t);
            if (ponto.y < terreno.chao(ponto.x, ponto.z) + 0.18) { limite = pisoLivre; break; }
            pisoLivre = t;
        }
        limite = Math.max(0.35 / Math.max(0.35, braco.length()), limite);
        oclusao = corte || limite < oclusao ? limite : damp(oclusao, limite, 4.8, dt);
        pos.copy(alvo).addScaledVector(braco, oclusao);
    }

    /** A órbita entra na galeria atrás de Aulo, antes de alcançar a alvenaria. */
    function enquadraCorredor(p) {
        if (!corredor) return;
        const afastamento = clamp(p.z - pos.z + 0.75, 2.15, 5.1);
        pos.x = lerp(pos.x, clamp(pos.x, -1.02, 1.02), corredor);
        pos.y = lerp(pos.y, clamp(pos.y, p.y + 0.94, p.y + 2.75), corredor);
        pos.z = lerp(pos.z, p.z - afastamento, corredor);
        alvo.x = lerp(alvo.x, clamp(alvo.x, -1.37, 1.37), corredor);
    }

    function limpaLente() {
        aberturaAtual = 0;
        distanciaAtual = 0;
        const pp = stage.pipeline.params;
        pp.dofRange = 0;
        pp.dofMax = 1;
    }

    /** O pós lê profundidade no eixo da lente. A faixa central mantém o assunto inteiro legível. */
    function atualizaLente(dt, aulo, plano, vel, corte) {
        if (stage.tier === 'low' || movimentoReduzido.matches || s.guiando || s.mao || corredor > 0.45) {
            limpaLente();
            return;
        }
        const perto = smoothstep(2.95, 1.55, s.distA) * smoothstep(1.15, 0.14, vel) * smoothstep(0.76, 0.99, oclusao);
        const qualidade = stage.tier === 'high' ? 1 : 0.76;
        const abertura = (plano ? plano.abertura || 0 : 0.43 * perto) * qualidade * (1 - smoothstep(0.12, 0.45, corredor));
        const campo = plano?.nitidez ?? lerp(5.0, 3.0, perto);
        assunto.copy(alvo);
        if (abertura > 0.01) {
            if (modelo !== aulo) {
                modelo = aulo;
                cabeca = aulo.getObjectByName('Head');
                peE = aulo.getObjectByName('LeftFoot');
                peD = aulo.getObjectByName('RightFoot');
            }
            if (plano?.foco === 'pes' && peE && peD) assunto.copy(peE.getWorldPosition(pontoFoco)).lerp(peD.getWorldPosition(pontoFoco), 0.5);
            else if (cabeca) {
                const face = aulo.rotation.y;
                cabeca.getWorldPosition(assunto);
                assunto.x += Math.sin(face) * 0.07;
                assunto.y += 0.075;
                assunto.z += Math.cos(face) * 0.07;
            }
        }
        eixoOptico.subVectors(alvo, pos).normalize();
        const distancia = Math.max(cam.near + 0.3, assunto.sub(pos).dot(eixoOptico));
        const ajustaDireto = corte || !distanciaAtual;
        distanciaAtual = ajustaDireto ? distancia : damp(distanciaAtual, distancia, 8, dt);
        campoAtual = ajustaDireto ? campo : damp(campoAtual, campo, 7, dt);
        aberturaAtual = ajustaDireto ? abertura : damp(aberturaAtual, abertura, abertura < aberturaAtual ? 11 : 4.5, dt);
        const pp = stage.pipeline.params;
        pp.dofFocus = distanciaAtual;
        pp.dofRange = aberturaAtual > 0.012 ? campoAtual : 0;
        pp.dofMax = pp.dofRange > 0 ? aberturaAtual : 1;
    }

    const api = {
        estado: s,
        obstaculos: [],
        bloqueiaEntrada: null,
        /** Ângulo do mundo para onde a câmera olha: base do controle livre. */
        get frente() {
            const azimute = s.reto + s.yaw;
            if (s.modo === 'seguir' && !voo && !corredor) return azimute;
            const vista = Math.atan2(alvo.x - cam.position.x, alvo.z - cam.position.z);
            return s.modo === 'seguir' && !voo ? azimute + angulo(vista - azimute) * corredor : vista;
        },
        define(modo) {
            if (modo === 'seguir' && s.modo === 'cinema') {
                s.reto = api.frente - s.yaw;
                if (!movimentoReduzido.matches) {
                    saidaCinema.copy(cam.position);
                    alvoCinema.copy(alvo);
                    voltaOrbita = 0.38;
                }
            } else voltaOrbita = 0;
            s.modo = modo;
            s.t = 0;
            s.corte = true;
            api.aoTrocar?.(modo);
        },
        /**
         * No controle livre o rumo vem da câmera. Mantém o azimute enquanto há direção pressionada
         * para uma passada lateral permanecer reta mesmo quando Aulo vira ou a câmera evita um obstáculo.
         */
        guia(ativo) {
            s.guiando = ativo;
            if (!ativo) return;
            s.parado = 0;
            if (s.modo === 'cinema') api.define('seguir');
        },
        gira(dx, dy) { mexe(); s.yaw = angulo(s.yaw - dx); s.pitch = clamp(s.pitch + dy, -0.28, 1.15); },
        /** Troca o ato; null volta à estrada. */
        set terreno(t) { terreno = t || ESTRADA; s.plano = 0; s.t = 0; s.corte = true; voltaOrbita = 0; },
        get voando() { return Boolean(voo); },
        pula() { voo = null; },
        /** pontos: lista de { p, a, fov } com posição, alvo e lente. */
        voa(pontos, dur) {
            const curva = k => new THREE.CatmullRomCurve3(pontos.map(q => new THREE.Vector3().fromArray(q[k])), false, 'centripetal');
            voo = { pos: curva('p'), alvo: curva('a'), fov: pontos.map(q => q.fov), dur, t: 0 };
        },
        proximoPlano() { s.plano = (s.plano + 1) % terreno.planos.length; s.t = 0; s.corte = true; },
        atualiza(dt, aulo, vel) {
            const p = aulo.position;
            const estreito = cam.aspect < 0.8;
            const corte = s.corte;
            const reduzir = movimentoReduzido.matches;
            const plano = s.modo === 'cinema' ? terreno.planos[s.plano] : null;
            let fov;
            if (plano) {
                if (!reduzir) s.t += dt;
                const t = clamp(s.t / plano.dur);
                const r = aulo.rotation.y;
                const poe = ([x, y, z], out) => out.set(p.x + x * Math.cos(r) + z * Math.sin(r), p.y + y, p.z - x * Math.sin(r) + z * Math.cos(r));
                poe(plano.de(t), foco);
                if (corte) trilho.copy(foco);
                else trilho.lerp(foco, 1 - Math.exp(-7 * dt));
                pos.copy(trilho);
                poe(plano.para(t), foco);
                if (corte) alvo.copy(foco);
                else alvo.set(damp(alvo.x, foco.x, 9, dt), damp(alvo.y, foco.y, 9, dt), damp(alvo.z, foco.z, 9, dt));
                fov = lentePorFormato(plano.fov, cam.aspect, plano.foco === 'rosto' ? 16 : 25);
            } else {
                s.parado += dt;
                if (!s.guiando && s.parado > 4 && vel > 0.3 && !reduzir) {
                    // com a mão nas plantas a câmera passa para o outro lado e mostra o gesto
                    s.yaw = damp(s.yaw, s.mao ? s.mao * 0.48 : terreno.balanco, s.mao ? 1.0 : 0.65, dt);
                    s.pitch = damp(s.pitch, s.mao ? 0.15 : terreno.pitch, 0.5, dt);
                }
                // Nas paradas a câmera procura o que o cartão conta e deixa Aulo ao lado do assunto.
                if (s.mira && !s.guiando && s.parado > 4) {
                    const rumoMira = angulo(Math.atan2(s.mira.x - p.x, s.mira.z - p.z) - s.reto);
                    const vira = angulo(rumoMira + Math.sign(rumoMira || 1) * (estreito || s.cobertoLado ? -0.13 : -0.26) - s.yaw);
                    s.yaw = angulo(s.yaw + vira * (reduzir ? 1 : 1 - Math.exp(-1.5 * dt)));
                    s.pitch = damp(s.pitch, 0.09, reduzir ? 60 : 1.2, dt);
                }
                if (!s.guiando) {
                    const giro = angulo(aulo.rotation.y - s.reto);
                    s.reto += giro * (1 - Math.exp(-(reduzir ? 0.8 : 2.2) * dt));
                }
                // A mesma rolagem muda a distância na mesma proporção, perto ou longe.
                s.distA = reduzir ? s.dist : s.distA * Math.exp(damp(0, Math.log(s.dist / s.distA), 7, dt));
                const a = s.reto + Math.PI + s.yaw;
                const d = s.distA * (estreito ? 1.42 : 1);
                const perto = smoothstep(3.2, 1.6, s.distA);
                foco.set(p.x, p.y + lerp(1.28, 1.6, perto), p.z);
                // terço: Aulo um pouco fora do centro quando há largura
                const desvio = (estreito ? 0.05 : 0.42) * (1 - perto);
                foco.x += Math.cos(a) * desvio;
                foco.z -= Math.sin(a) * desvio;
                alvo.set(damp(alvo.x, foco.x, 14, dt), damp(alvo.y, foco.y, 9, dt), damp(alvo.z, foco.z, 14, dt));
                if (corte || alvo.distanceToSquared(foco) > 25) alvo.copy(foco);
                pos.set(alvo.x + Math.sin(a) * Math.cos(s.pitch) * d, alvo.y + Math.sin(s.pitch) * d + 0.12, alvo.z + Math.cos(a) * Math.cos(s.pitch) * d);
                const lente = reduzir ? 42 : lerp(42, 35, perto) + 5 * smoothstep(6, 12, s.distA);
                fov = lentePorFormato(lente, cam.aspect, 24);
            }
            if (voltaOrbita > 0) {
                voltaOrbita = Math.max(0, voltaOrbita - dt);
                const peso = smoothstep(0, 0.38, voltaOrbita);
                pos.lerp(saidaCinema, peso);
                alvo.lerp(alvoCinema, peso);
            }
            corredor = terreno.corredor?.(p) ?? 0;
            enquadraCorredor(p);
            terreno.limita(pos, p);
            pos.y = Math.max(pos.y, terreno.chao(pos.x, pos.z) + 0.28);
            if (terreno === ESTRADA) {
                encurta(dt, corte);
                pos.y = Math.max(pos.y, terreno.chao(pos.x, pos.z) + 0.28);
            }
            s.corte = false;
            if (plano && !reduzir && s.t >= plano.dur) api.proximoPlano();
            if (voo) {
                voo.t = Math.min(1, voo.t + dt / voo.dur);
                const e = smoothstep(0, 1, voo.t);
                const u = voo.pos.getUtoTmapping(e);
                const trecho = u * (voo.fov.length - 1);
                const i = Math.min(voo.fov.length - 2, Math.floor(trecho));
                const k = smoothstep(0.72, 1, e);
                olho.copy(pos).lerp(voo.pos.getPoint(u, vp), 1 - k);
                va.copy(alvo).lerp(voo.alvo.getPoint(u, foco), 1 - k);
                const lenteVoo = lentePorFormato(lerp(voo.fov[i], voo.fov[i + 1], trecho - i), cam.aspect, 31);
                cam.fov = s.fov = lerp(lenteVoo, fov, k);
                cam.position.copy(olho);
                cam.lookAt(va);
                cam.updateProjectionMatrix();
                limpaLente();
                if (voo.t >= 1) voo = null;
                return;
            }
            cam.position.copy(pos);
            cam.lookAt(alvo);
            s.fov = corte ? fov : damp(s.fov, fov, 5, dt);
            if (Math.abs(cam.fov - s.fov) > 0.01) {
                cam.fov = s.fov;
                cam.updateProjectionMatrix();
            }
            // Um cartão aberto cobre a base ou a direita da tela: a lente gira e leva Aulo para a parte livre.
            const meiaLente = Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5);
            afasta = corte || reduzir ? s.cobertoLado : damp(afasta, s.cobertoLado, 4.2, dt);
            if (afasta > 0.002) cam.rotateY(-Math.atan(afasta * meiaLente * cam.aspect));
            ergue = corte || reduzir ? s.coberto : damp(ergue, s.coberto, 4.2, dt);
            if (ergue > 0.002) cam.rotateX(-Math.atan(ergue * meiaLente));
            atualizaLente(dt, aulo, plano, vel, corte);
        },
        /** Enquadramento fixo, usado na abertura e nas prévias. */
        fixa(p, a, fov) {
            limpaLente();
            pos.set(...p);
            alvo.set(...a);
            cam.position.copy(pos);
            cam.fov = s.fov = fov;
            cam.updateProjectionMatrix();
            cam.lookAt(alvo);
        },
        reto(z) { s.reto = rumo(z); },
        /** Põe a câmera atrás de quem olha para r, sem transição. */
        alinha(r) { voo = null; voltaOrbita = 0; Object.assign(s, { reto: r, yaw: 0.16, pitch: terreno.pitch, parado: 9, corte: true, t: 0, guiando: false }); oclusao = 1; corredor = 0; }
    };
    return api;
}
