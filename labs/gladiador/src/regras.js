/**
 * Gladiador · regras do combate, sem 3D.
 *
 * Cada lutador recebe a mesma entrada, venha ela do jogador ou da IA:
 *   mx, my     passo lateral e passo na direção do rival, de −1 a 1
 *   defende    escudo erguido enquanto for verdadeiro
 *   ataca, especial, esquiva   toques, guardados por ESPERA segundos se o corpo estiver ocupado
 *
 * GOLPE     sai no instante `bate / ritmo` e só acerta se a distância for menor que o alcance.
 * APARO     erguer o escudo até APARO segundos antes do impacto abre a guarda de quem atacou.
 * ESQUIVA   nenhum golpe acerta entre ESQ_DE e ESQ_ATE; no começo dela o rival se desequilibra.
 * ABERTO    sem guarda por alguns instantes: dano × CRITICO.
 * FÔLEGO    todo esforço gasta. Zerado com o escudo erguido, a guarda quebra.
 * FAVOR     a plateia premia aparo, esquiva e golpe variado e perde a paciência com quem só recua.
 *           Com 100, vem a ovação: OVACAO segundos sem gastar fôlego.
 */
import { clamp, sorteio } from './calculo.js';

export const ESPERA = 0.28;
export const APARO = 0.24;
export const ESQ_DE = 0.02;
export const ESQ_ATE = 0.44;
export const CRITICO = 1.6;
export const OVACAO = 8;
const PERTO = 1.18;
/** Escala geral do dano: um duelo equilibrado dura de 35 a 70 segundos. */
const PESO = 0.46;

/** Instante do impacto e duração de cada gesto, em segundos com ritmo 1. luta.js anima nos mesmos tempos. */
export const TEMPOS = {
    estocada: { bate: 0.42, dur: 1.05 },
    alto: { bate: 0.52, dur: 1.25 },
    baixo: { bate: 0.46, dur: 1.1 },
    empurra: { bate: 0.36, dur: 1.0 },
    fisga: { bate: 0.44, dur: 1.15 },
    rasteira: { bate: 0.48, dur: 1.2 },
    rede: { bate: 0.5, dur: 1.15 }
};

/** altura: onde a defesa precisa estar. */
export const GOLPES = {
    estocada: { dano: 10, custo: 11, altura: 1.10 },
    baixo: { dano: 10, custo: 11, altura: 0.84 },
    alto: { dano: 16, custo: 16, altura: 1.42 },
    empurra: { dano: 3, custo: 17, altura: 1.10 },
    fisga: { dano: 10, custo: 12, altura: 1.12 },
    rasteira: { dano: 13, custo: 15, altura: 0.62 },
    rede: { dano: 0, custo: 20, altura: 1.10, alcance: 4.6 }
};

/**
 * bloqueio  quanto fôlego o rival gasta para segurar na guarda (menor é melhor)
 * fura      parte do dano que passa pela guarda do outro
 */
export const CLASSES = {
    murmilo: { nome: 'Murmilo', vigor: 110, dano: 1, ritmo: 1, passo: 1.75, alcance: 1.86, bloqueio: 0.62, fura: 0, folego: 24, combo: ['estocada', 'baixo', 'alto'], especial: 'empurra' },
    tracio: { nome: 'Trácio', vigor: 96, dano: 1.04, ritmo: 1.14, passo: 2.05, alcance: 1.80, bloqueio: 1.0, fura: 0.2, folego: 27, combo: ['estocada', 'alto', 'baixo'], especial: 'empurra' },
    reciario: { nome: 'Reciário', vigor: 88, dano: 1.05, ritmo: 1.05, passo: 2.3, alcance: 2.72, bloqueio: 1.2, fura: 0, folego: 29, combo: ['fisga', 'fisga', 'rasteira'], especial: 'rede' },
    secutor: { nome: 'Secutor', vigor: 118, dano: 1.06, ritmo: 1.02, passo: 1.85, alcance: 1.84, bloqueio: 0.54, fura: 0, folego: 20, combo: ['baixo', 'estocada', 'alto'], especial: 'empurra' }
};

/** Comportamento da IA por nível, de 0 a 10. */
export function perfilIA(n) {
    const t = clamp(n / 10);
    return {
        ritmo: 0.62 + 0.3 * t,
        pausa: 1.9 - 0.95 * t,
        guarda: 0.22 + 0.5 * t,
        aparo: 0.24 * t,
        esquiva: 0.04 + 0.16 * t,
        forte: n < 1 ? 0 : 0.12 + 0.16 * t,
        especial: n < 2 ? 0 : 0.10 + 0.12 * t,
        combo: 1 + Math.round(2 * t),
        dano: 0.66 + 0.34 * t,
        vigor: 0.62 + 0.48 * t
    };
}

function lutador(classe, { vigor = 1, folego = 1, dano = 1, couraca = 1, ritmo = 1 } = {}) {
    const c = CLASSES[classe];
    const vida = Math.round(c.vigor * vigor);
    return {
        classe, c, vida, vidaMax: vida, folego: 100, regen: c.folego * folego, dano: c.dano * dano, couraca, ritmo: c.ritmo * ritmo,
        x: 0, z: 0, vx: 0, vz: 0, r: 0, estado: 'livre', t: 0, dura: 0, golpe: null, bateu: false, forte: false,
        combo: 0, fimCombo: 9, guardaT: 9, defende: false, recarga: 0, ovacao: 0, ultimo: '', levou: 0, pausaFolego: 0, dx: 0, dz: 0,
        fila: null, filaT: 0
    };
}

const angulo = a => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * @param areia  semieixos da elipse em que se luta
 * @param empate com verdadeiro, o duelo termina em honra dividida quando o rival cai (Prisco e Vero)
 * @param passivo enquanto verdadeiro, o rival só se aproxima (treino)
 */
export function criaDuelo({ jogador, rival, nivel = 3, semente = 1, areia = [13, 18], treino = {}, empate = false, folegoSol = 1, favorInicial = 30, vidaInicial = null }) {
    const rnd = sorteio(semente);
    const ia = perfilIA(nivel);
    const A = lutador(jogador, treino);
    A.ritmo *= 1.42;
    A.regen *= folegoSol;
    if (vidaInicial !== null) A.vida = Math.min(A.vidaMax, vidaInicial);
    const B = lutador(rival, { vigor: ia.vigor, dano: ia.dano, ritmo: ia.ritmo });
    B.regen *= folegoSol;
    A.z = -2.1; B.z = 2.1; B.r = Math.PI;
    const eventos = [];
    const d = {
        A, B, t: 0, fase: 'luta', vence: null, favor: favorInicial, parado: 0, passivo: false,
        eventos, feitos: { acertos: 0, aparos: 0, esquivas: 0, quebras: 0, tomou: 0, ovacoes: 0 }
    };
    const avisa = (tipo, dados = {}) => eventos.push({ tipo, ...dados });
    const favor = v => {
        if (A.ovacao > 0 && v > 0) return;
        d.favor = clamp(d.favor + v, 0, 100);
        if (d.favor >= 100) { d.favor = 62; A.ovacao = OVACAO; A.folego = 100; d.feitos.ovacoes++; avisa('ovacao'); }
    };
    const outro = L => (L === A ? B : A);
    const distancia = () => Math.hypot(A.x - B.x, A.z - B.z);

    function muda(L, estado, dura = 0) { L.estado = estado; L.t = 0; L.dura = dura; if (estado !== 'ataque') L.golpe = null; }
    function gasta(L, v) { if (L.ovacao > 0) return; L.folego = Math.max(0, L.folego - v); L.pausaFolego = 0.45; }
    function abre(L, dura, causa) { L.defende = false; L.combo = 0; muda(L, 'aberto', dura); avisa('abre', { quem: L, causa }); }

    function golpeia(L, nome, forte = false) {
        const g = GOLPES[nome];
        gasta(L, g.custo * (forte ? 1.3 : 1));
        muda(L, 'ataque');
        const ritmo = L.ritmo * (forte ? 0.74 : 1);
        Object.assign(L, { golpe: nome, forte, bateu: false, defende: false, ritmoGolpe: ritmo, bate: TEMPOS[nome].bate / ritmo, dura: TEMPOS[nome].dur / ritmo });
        if (nome === 'rede') L.recarga = 9;
        avisa('golpe', { quem: L, nome, forte, ritmo });
    }

    function machuca(L, V, v, marca) {
        V.vida = Math.max((V === A ? d.piso.A : d.piso.B) * V.vidaMax, V.vida - v * V.couraca);
        V.levou++;
        if (L === A) { d.feitos.acertos++; d.parado = 0; } else d.feitos.tomou++;
        avisa('acerta', { quem: L, em: V, nome: L.golpe, v, marca });
        if (V.vida <= 0) encerra(L);
    }

    function encerra(L) {
        d.fase = 'fim';
        d.vence = empate && L === A ? 'empate' : L === A ? 'jogador' : 'rival';
        for (const k of [A, B]) { k.defende = false; k.vx = k.vz = 0; if (k.estado !== 'ataque') muda(k, 'livre'); }
        avisa('fim', { vence: d.vence });
    }

    /** Resolve o instante do impacto. */
    function impacto(L) {
        L.bateu = true;
        const V = outro(L);
        const g = GOLPES[L.golpe];
        const nome = L.golpe;
        if (distancia() > (g.alcance ?? L.c.alcance + (nome === 'empurra' ? -0.12 : 0))) { avisa('erra', { quem: L, nome }); L.combo = 0; return; }
        if (V.estado === 'esquiva' && V.t >= ESQ_DE && V.t <= ESQ_ATE) {
            const perfeita = V.t < 0.27;
            avisa('esquivou', { quem: V, de: L, perfeita });
            if (V === A) { d.feitos.esquivas++; favor(perfeita ? 9 : 4); }
            if (perfeita) abre(L, 0.85, 'esquiva');
            return;
        }
        if (nome === 'rede') {
            muda(V, 'preso', V.classe === 'secutor' ? 1.25 : 1.9);
            V.defende = false;
            avisa('preso', { quem: V });
            if (L === A) favor(8);
            return;
        }
        const aberto = V.estado === 'aberto' || V.estado === 'preso';
        let dano = PESO * g.dano * L.dano * (L.forte ? 1.55 : 1) * (aberto ? CRITICO : 1);
        if (V.defende && !aberto) {
            if (nome === 'empurra') {
                avisa('quebra', { quem: L, em: V });
                if (L === A) { d.feitos.quebras++; favor(7); }
                abre(V, 1.05, 'empurra');
                machuca(L, V, dano, 'quebra');
                return;
            }
            if (L.forte) {
                avisa('quebra', { quem: L, em: V });
                machuca(L, V, dano * 0.6, 'quebra');
                if (d.fase === 'luta') abre(V, 0.95, 'forte');
                return;
            }
            if (V.guardaT < APARO) {
                avisa('apara', { quem: V, de: L });
                V.folego = Math.min(100, V.folego + 20);
                if (V === A) { d.feitos.aparos++; favor(13); }
                abre(L, 1.2, 'aparo');
                return;
            }
            gasta(V, dano / PESO * 1.5 * V.c.bloqueio);
            avisa('bloqueia', { quem: V, de: L, nome });
            if (L.c.fura) machuca(L, V, dano * L.c.fura, 'fura');
            if (V.folego <= 0 && d.fase === 'luta') { avisa('quebra', { quem: L, em: V }); abre(V, 1.3, 'folego'); }
            return;
        }
        machuca(L, V, dano, aberto ? 'critico' : L.forte ? 'forte' : '');
        if (L === A) favor((L.ultimo === nome ? 1.2 : 3.2) + (aberto ? 3 : 0) + (L.combo >= 3 ? 4 : 0));
        else favor(-2.5);
        L.ultimo = nome;
        if (d.fase !== 'luta') return;
        // quem prepara um golpe forte aguenta a pancada sem parar
        if (!(V.estado === 'ataque' && V.forte && !V.bateu) && V.estado !== 'preso') {
            if (aberto) V.dura = Math.min(V.dura, V.t + 0.5);
            else { muda(V, 'tonto', 0.34); V.combo = 0; }
        }
    }

    function age(L, e, dt) {
        const V = outro(L);
        L.t += dt;
        L.fimCombo += dt;
        L.recarga = Math.max(0, L.recarga - dt);
        L.ovacao = Math.max(0, L.ovacao - dt);
        L.pausaFolego = Math.max(0, L.pausaFolego - dt);
        L.filaT -= dt;
        const quer = e.esquiva ? 'esquiva' : e.especial ? 'especial' : e.ataca ? 'ataca' : e.forte ? 'forte' : null;
        if (quer) { L.fila = quer; L.filaT = ESPERA; }
        if (L.filaT <= 0) L.fila = null;
        if (L.estado === 'preso' && quer) L.dura -= 0.09;

        if (L.estado === 'ataque') {
            if (!L.bateu && L.t >= L.bate) impacto(L);
            if (L.estado === 'ataque' && L.t >= L.dura) { muda(L, 'livre'); L.fimCombo = 0; }
        } else if (L.dura && L.t >= L.dura) muda(L, 'livre');
        if (d.fase !== 'luta') return;

        // depois do impacto o corpo já aceita o próximo golpe, a guarda ou a esquiva
        const emendavel = L.estado === 'ataque' && L.bateu && L.t > L.bate + 0.10 / L.ritmo;
        const pronto = L.estado === 'livre' || emendavel;
        if (pronto && L.fila) {
            const f = L.fila;
            if (f === 'esquiva' && L.folego >= 12) {
                gasta(L, 18);
                let mx = e.mx, my = e.my;
                if (Math.hypot(mx, my) < 0.3) { mx = 0; my = -1; }
                const l = Math.hypot(mx, my);
                const [fx, fz] = [Math.sin(L.r), Math.cos(L.r)];
                L.dx = (fx * my + fz * mx) / l;
                L.dz = (fz * my - fx * mx) / l;
                L.combo = 0;
                muda(L, 'esquiva', 0.52);
                L.defende = false;
                L.fila = null;
                avisa('esquiva', { quem: L, mx: mx / l, my: my / l });
            } else if (f === 'especial' && L.folego >= 12 && !(L.c.especial === 'rede' && L.recarga > 0)) {
                L.fila = null;
                L.combo = 0;
                golpeia(L, L.c.especial);
            } else if ((f === 'ataca' || f === 'forte') && L.folego >= 8) {
                L.fila = null;
                if (!emendavel && L.fimCombo > 0.55) L.combo = 0;
                const nome = f === 'forte' ? (L.c.especial === 'rede' ? 'rasteira' : 'alto') : L.c.combo[L.combo % 3];
                L.combo = f === 'forte' ? 0 : L.combo % 3 + 1;
                golpeia(L, nome, f === 'forte');
            }
        }

        const livre = L.estado === 'livre' || L.estado === 'ataque' && L.bateu && L.t > L.bate + 0.10 / L.ritmo;
        const defende = Boolean(e.defende) && livre && L.folego > 0;
        if (defende && L.estado === 'ataque') { muda(L, 'livre'); L.fimCombo = 0; }
        if (defende && !L.defende) L.guardaT = 0; else L.guardaT += dt;
        L.defende = defende;

        const esforco = L.estado === 'ataque' || L.estado === 'esquiva';
        if (!esforco && L.pausaFolego <= 0) L.folego = Math.min(100, L.folego + L.regen * (L.defende ? 0.42 : 1) * dt);

        /* deslocamento */
        const fx = Math.sin(L.r), fz = Math.cos(L.r);
        let vx = 0, vz = 0;
        if (L.estado === 'livre') {
            const f = Math.min(1, Math.hypot(e.mx, e.my));
            const v = L.c.passo * (L.defende ? 0.5 : 1) * (e.my < -0.3 ? 0.82 : 1);
            if (f > 0.1) { vx = (fx * e.my + fz * e.mx) * v; vz = (fz * e.my - fx * e.mx) * v; }
        } else if (L.estado === 'ataque' && !L.bateu) {
            // o passo do golpe fecha a distância que falta, até 1,1 m
            const falta = distancia() - Math.max(PERTO + 0.12, L.c.alcance * 0.80);
            if (falta > 0 && GOLPES[L.golpe].alcance === undefined) { const v = Math.min(3.1, falta / Math.max(0.1, L.bate - L.t)); vx = fx * v; vz = fz * v; }
        } else if (L.estado === 'esquiva') {
            const v = 4.3 * (1 - clamp(L.t / 0.46)) ** 0.7;
            vx = L.dx * v; vz = L.dz * v;
        }
        const k = 1 - Math.exp(-(L.estado === 'esquiva' ? 26 : 10) * dt);
        L.vx += (vx - L.vx) * k;
        L.vz += (vz - L.vz) * k;
        L.x += L.vx * dt;
        L.z += L.vz * dt;
        const gira = angulo(Math.atan2(V.x - L.x, V.z - L.z) - L.r);
        const lim = (L.estado === 'aberto' || L.estado === 'tonto' ? 1.5 : 6) * dt;
        L.r += clamp(gira, -lim, lim);
    }

    /* ---------------------------------------------------------------- IA */
    const mente = { pausa: 1.6, lado: 1, trocaLado: 2, resta: 0, guarda: 0, viu: null, recua: 0 };
    function pensa(dt) {
        const e = { mx: 0, my: 0, defende: false, ataca: false, especial: false, esquiva: false, forte: false };
        const L = B, V = A;
        const dist = distancia();
        mente.pausa -= dt;
        mente.guarda -= dt;
        mente.recua -= dt;
        mente.trocaLado -= dt;
        if (mente.trocaLado < 0) { mente.lado = rnd() < 0.5 ? -1 : 1; mente.trocaLado = 1.6 + rnd() * 2.6; }
        const ideal = L.c.alcance + 0.45;
        if (d.passivo) { e.my = dist > ideal ? 0.5 : 0; return e; }

        if (d.ordem === 'guarda') { e.defende = L.estado === 'livre'; e.my = dist > L.c.alcance ? 0.5 : 0; L.folego = 100; return e; }
        if (d.ordem) {
            e.my = clamp((dist - L.c.alcance - 0.3) * 2, -0.6, 0.9);
            if (L.estado === 'livre' && mente.pausa < 0 && dist < L.c.alcance + 0.9) { e[d.ordem === 'forte' ? 'forte' : 'ataca'] = true; mente.pausa = 2.1; mente.resta = 0; }
            return e;
        }

        // reage uma vez a cada golpe do jogador
        const ameaca = V.estado === 'ataque' && !V.bateu;
        if (!ameaca) mente.viu = null;
        else if (mente.viu !== V.golpe + V.combo && V.t > 0.07) {
            mente.viu = V.golpe + V.combo;
            const q = rnd();
            const insiste = Math.min(0.28, L.levou * 0.09);
            if (V.golpe === 'rede' || V.forte ? q < ia.esquiva * 3 : q < ia.esquiva) { e.esquiva = true; e.mx = mente.lado; e.my = -0.4; }
            else if (q < ia.esquiva + ia.aparo) { mente.guarda = 0.5; mente.tarde = Math.max(0, V.bate - V.t - 0.14); }
            else if (q < ia.esquiva + ia.aparo + ia.guarda + insiste) { mente.guarda = 0.55 + rnd() * 0.5; mente.tarde = 0; }
        }
        if (mente.tarde > 0) mente.tarde -= dt;
        e.defende = mente.guarda > 0 && !(mente.tarde > 0);
        if (e.defende) { L.levou = 0; mente.pausa = Math.max(mente.pausa, 0.16); }

        if (mente.resta > 0 && L.estado === 'ataque' && L.bateu && dist < L.c.alcance + 0.5 && L.folego > 20) { e.ataca = true; mente.resta--; return e; }
        const brecha = (V.estado === 'aberto' || V.estado === 'preso') && dist < L.c.alcance + 1.1;
        if (L.estado === 'livre' && (mente.pausa < 0 || brecha && mente.pausa < 0.5) && !e.defende && dist < L.c.alcance + 0.95 && L.folego > 24) {
            const q = rnd();
            if (!brecha && V.defende && q < 0.34 + ia.especial && ia.especial && !(L.c.especial === 'rede' && L.recarga > 0)) e.especial = true;
            else if (!brecha && q < ia.especial && !(L.c.especial === 'rede' && L.recarga > 0)) e.especial = true;
            else if (!brecha && q < ia.especial + ia.forte) e.forte = true;
            else { e.ataca = true; mente.resta = Math.floor(rnd() * ia.combo); }
            mente.pausa = ia.pausa * (0.65 + rnd() * 0.8) + 0.5;
            if (rnd() < 0.4) mente.recua = 0.9;
            return e;
        }
        const alvo = mente.recua > 0 ? ideal + 0.9 : mente.pausa < 0.5 ? L.c.alcance + 0.3 : ideal + 0.2;
        e.my = clamp((dist - alvo) * 2, -0.9, 1);
        e.mx = mente.lado * 0.55;
        return e;
    }

    function cerca() {
        // ninguém atravessa o outro nem sai da areia
        const dx = B.x - A.x, dz = B.z - A.z;
        const q = Math.hypot(dx, dz) || 1e-3;
        const minimo = Math.max(PERTO, A.estado === 'ataque' || B.estado === 'ataque' ? 1.24 : PERTO);
        if (q < minimo) { const k = (minimo - q) / 2 / q; A.x -= dx * k; A.z -= dz * k; B.x += dx * k; B.z += dz * k; }
        for (const L of [A, B]) {
            const e = Math.hypot(L.x / areia[0], L.z / areia[1]);
            if (e > 1) { L.x /= e; L.z /= e; }
        }
    }

    /** Roteiro do treino: null solta a IA; 'ataca', 'forte' e 'guarda' repetem uma só lição. */
    d.ordem = null;
    d.piso = { A: 0, B: 0 };
    d.distancia = distancia;
    d.avanca = (dt, entrada) => {
        d.t += dt;
        if (d.fase === 'luta') {
            const a = entrada, b = pensa(dt);
            age(A, a, dt);
            if (d.fase === 'luta') age(B, b, dt);
            d.parado += dt;
            if (A.estado === 'ataque') d.parado = 0;
            if (d.parado > 5 && !d.passivo) favor(-3.2 * dt);
            cerca();
        } else for (const L of [A, B]) { L.t += dt; L.vx *= 0.9; L.vz *= 0.9; if (L.estado === 'ataque' && L.t > L.dura) muda(L, 'livre'); }
        return eventos.splice(0);
    };
    d.favorece = favor;
    d.poe = (ax, az, bx, bz) => { Object.assign(A, { x: ax, z: az, r: Math.atan2(bx - ax, bz - az) }); Object.assign(B, { x: bx, z: bz, r: Math.atan2(ax - bx, az - bz) }); };
    return d;
}

/** Denários ganhos: resultado, favor e feitos. */
export function premio(d, nivel, fator = 1) {
    const ganhou = d.vence !== 'rival';
    const f = d.feitos;
    const base = ganhou ? 34 + nivel * 9 : d.favor >= 50 ? 14 + nivel * 3 : 6;
    const arte = Math.round(d.favor * 0.3) + f.aparos * 3 + f.esquivas * 2 + f.quebras * 2 + f.ovacoes * 8;
    return Math.round((base + (ganhou ? arte : arte * 0.3)) * fator);
}

/** De uma a três palmas: vencer, não sofrer muito e agradar. */
export const palmas = d => (d.vence === 'rival' ? 0 : 1 + Number(d.A.vida / d.A.vidaMax >= 0.5) + Number(d.favor >= 60 || d.feitos.ovacoes > 0));
