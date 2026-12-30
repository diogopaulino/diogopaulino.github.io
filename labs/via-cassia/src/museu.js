/**
 * Via Cássia · modo história.
 *
 * ÓRBITA        arrastar gira, roda ou pinça aproxima; sem toque a câmera segue devagar sozinha.
 * COMBATES      a câmera mira o ponto médio do par e volta para o lado em que os dois aparecem de perfil.
 * ANTES/DEPOIS  a cena viva é a de hoje. Para o ano 80, o mesmo quadro é desenhado de novo com o
 *               anfiteatro inteiro e copiado para uma tela 2D por cima, cortada na linha que se arrasta.
 *               Com a câmera parada a cópia fica; quando ela se mexe, as duas cenas saem a cada quadro.
 */
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../shared/gfx/core.js';
import { CENTRO_Z } from './arena.js';
import { EPOCAS } from './roma.js';

const $ = id => document.getElementById(id);
const volta = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Quem aparece junto com a cena principal. */
const JUNTOS = { prata: ['prata', 'cesar'], cesar: ['prata', 'cesar'], par1: ['par1', 'par2'], par2: ['par1', 'par2'] };

export function criaMuseu({ stage, canvas, arena, aulo, tempo, camera, som, defineHora, respira, aoAbrir, aoFechar }) {
    const est = { aberto: false, i: 0, pronto: false, montando: false, corte: 0.5, sujo: true, parado: 9, puxa: null };
    const orb = { alvo: new THREE.Vector3(), raio: 100, alto: 0.3, giro: 0, fov: 40, q: { alvo: new THREE.Vector3(), raio: 100, alto: 0.3, giro: 0 } };
    const antes = $('antes');
    const tinta = antes.getContext('2d');
    const funde = $('funde');
    const pincel = funde.getContext('2d');
    const calmo = matchMedia('(prefers-reduced-motion: reduce)');
    let pares = {};
    let clamor = 0.2;

    /* ---------------------------------------------------- montagem, só na primeira visita */

    async function monta() {
        const [{ criaEpocas, TRIBUNA }, { criaElenco, criaCombate }] = await Promise.all([import('./ruina.js'), import('./luta.js')]);
        if (!arena.extra.ruina) await criaEpocas(stage, tempo, arena, respira);
        const elenco = await criaElenco(aulo.molde);
        await respira();
        const eventos = {
            clamor: v => { clamor = Math.min(1, clamor + v * 0.5); },
            choque: (_, f) => { if (est.aberto && orb.raio < 40) som.choque(f); }
        };
        const g = elenco.gladiador;
        pares = {
            par1: criaCombate(g('murmilo'), g('tracio', { tecido: 0x2f3d28 }), elenco.arbitro(), { x: 0, z: CENTRO_Z - 8, semente: 80, eventos }),
            par2: criaCombate(g('reciario', { tecido: 0x5a4a30 }), g('secutor', { tecido: 0x243447 }), elenco.arbitro(), { x: 0, z: CENTRO_Z + 13, semente: 117, dura: 30, eventos }),
            prata: criaCombate(g('murmilo', { prata: true }), g('tracio', { prata: true, tecido: 0x3d2a45 }), elenco.arbitro(), { x: 2, z: CENTRO_Z, semente: 65, eventos })
        };
        const rede = elenco.rede();
        rede.position.set(2.6, 0.02, CENTRO_Z + 11.4);
        pares.par2.grupo.add(rede);
        pares.cesar = criaCesar(elenco.cesar(), TRIBUNA);
        for (const p of Object.values(pares)) { p.grupo.visible = false; stage.scene.add(p.grupo); }
        // compila cada época atrás do letreiro
        for (const e of ['cesar', 'obra', 'fogo', 'ruina', 'hoje', 'auge']) {
            arena.epoca(e);
            for (const p of Object.values(pares)) p.grupo.visible = true;
            await stage.warmup();
            await respira();
        }
        est.pronto = true;
    }

    function criaCesar(c, [x, y, z]) {
        c.y = y;
        c.poe(x - 0.9, CENTRO_Z + z, -Math.PI / 2);
        let t = 0;
        let saudou = null;
        return {
            grupo: c.grupo,
            atualiza(dt) {
                t += dt;
                const v = t % 11 > 7.5;
                if (v !== saudou) {
                    saudou = v;
                    c.postura(v ? { md: [-0.34, 1.52, 0.30], ld: [-0.2, 0.75, 0.7], dedoD: 1 } : { md: [-0.26, 0.92, 0.16], ld: [0, -0.7, 0.7], dedoD: 0 }, 3.4);
                }
                c.atualiza(dt);
            }
        };
    }

    /* ---------------------------------------------------- câmera */

    const dedos = new Map();
    let pinca = 0;
    /** [raio mínimo, raio máximo, altura mínima, altura máxima] */
    const limites = () => {
        const e = EPOCAS[est.i];
        return e.camera.raio < 40 ? [1.7, 34, -0.02, 1] : [e.vistas ? 34 : 105, 330, -0.24, 1.25];
    };
    const zoom = f => { const [a, b] = limites(); orb.q.raio = clamp(orb.q.raio * f, a, b); };
    const gira = (dx, dy) => { const [, , a, b] = limites(); orb.q.giro += dx; orb.q.alto = clamp(orb.q.alto + dy, a, b); };

    canvas.addEventListener('pointerdown', ev => { if (est.aberto) dedos.set(ev.pointerId, [ev.clientX, ev.clientY]); });
    canvas.addEventListener('pointermove', ev => {
        const a = dedos.get(ev.pointerId);
        if (!a || !est.aberto) return;
        const dx = ev.clientX - a[0];
        const dy = ev.clientY - a[1];
        dedos.set(ev.pointerId, [ev.clientX, ev.clientY]);
        est.parado = 0;
        if (dedos.size === 2) {
            const [p, q] = [...dedos.values()];
            const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (pinca) zoom(pinca / d);
            pinca = d;
        } else gira(-dx * 0.005, dy * 0.004);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(t, ev => { dedos.delete(ev.pointerId); pinca = 0; });
    canvas.addEventListener('wheel', ev => { if (est.aberto) { est.parado = 0; zoom(Math.exp(clamp(ev.deltaY, -80, 80) * 0.0018)); } }, { passive: true });

    function enquadra(c, corta) {
        const estreito = stage.camera.aspect < 0.8;
        orb.q.alvo.set(c.alvo[0], c.alvo[1], c.alvo[2] + CENTRO_Z);
        orb.q.raio = c.raio * (estreito ? (c.raio > 40 ? 1.5 : 1.35) : 1);
        orb.q.alto = c.alto;
        orb.q.giro = c.giro;
        orb.fov = c.fov;
        est.parado = 9;
        if (!corta) return;
        orb.alvo.copy(orb.q.alvo);
        for (const n of ['raio', 'alto', 'giro']) orb[n] = orb.q[n];
    }

    /* ---------------------------------------------------- ficha e linha do tempo */

    const lista = $('anos');
    const botao = (texto, aoClicar) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = texto;
        b.addEventListener('click', aoClicar);
        return b;
    };
    EPOCAS.forEach((e, i) => {
        const li = document.createElement('li');
        const b = botao(e.ano, () => vai(i));
        b.title = e.nome;
        li.append(b);
        lista.append(li);
    });

    /** Guarda o último quadro por cima e o dissolve sobre a época seguinte. */
    function congela() {
        if (calmo.matches) return;
        funde.width = canvas.width;
        funde.height = canvas.height;
        stage.render(0, 0);
        pincel.drawImage(canvas, 0, 0);
        funde.classList.remove('some');
        void funde.offsetWidth;
        funde.classList.add('some');
    }

    function vai(i, primeira = false) {
        if (i < 0 || i >= EPOCAS.length) return;
        if (!primeira) congela();
        est.i = i;
        const e = EPOCAS[i];
        $('fichaAno').textContent = e.ano;
        $('fichaNome').textContent = e.nome;
        $('fichaTexto').textContent = e.texto;
        $('fichaNota').textContent = e.nota;
        $('ficha').scrollTop = 0;
        [...lista.children].forEach((li, k) => {
            if (k === i) li.firstChild.setAttribute('aria-current', 'step');
            else li.firstChild.removeAttribute('aria-current');
        });
        const b = lista.children[i];
        lista.scrollTo({ left: b.offsetLeft - lista.clientWidth / 2 + b.clientWidth / 2, behavior: primeira || calmo.matches ? 'auto' : 'smooth' });
        $('anoAntes').disabled = i === 0;
        $('anoDepois').disabled = i === EPOCAS.length - 1;
        $('compara').hidden = antes.hidden = $('vistas').hidden = !e.compara;
        document.body.classList.toggle('comparando', Boolean(e.compara));
        arena.epoca(e.epoca);
        const quem = JUNTOS[e.cena] || [];
        for (const k in pares) pares[k].grupo.visible = quem.includes(k);
        pares[e.cena]?.inicia?.();
        stage.shadowRadius = e.sombra;
        defineHora(e.hora);
        enquadra(e.camera, true);
        est.corta = true;
        clamor = e.ano === '80' ? 0.7 : 0.25;
        if (e.vistas) {
            marcaVista(0);
            // deitado, a ficha cobre a metade esquerda: a linha começa mais à direita
            defineCorte(innerHeight <= 520 ? 0.7 : 0.5);
        }
        est.sujo = true;
    }

    /* ---------------------------------------------------- antes e depois */

    const vistas = $('vistas');
    EPOCAS.at(-1).vistas.forEach((v, k) => vistas.append(botao(v.nome, () => { enquadra(v, calmo.matches); marcaVista(k); })));
    const marcaVista = k => [...vistas.children].forEach((b, j) => b.setAttribute('aria-pressed', String(j === k)));

    const linha = $('compara');
    function defineCorte(v) {
        est.corte = clamp(v, 0.02, 0.98);
        const pc = `${(est.corte * 100).toFixed(2)}%`;
        linha.style.left = pc;
        antes.style.clipPath = `inset(0 calc(100% - ${pc}) 0 0)`;
        linha.setAttribute('aria-valuenow', Math.round(est.corte * 100));
        linha.setAttribute('aria-valuetext', `${Math.round(est.corte * 100)}% da tela no ano 80`);
    }
    defineCorte(0.5);
    linha.addEventListener('pointerdown', ev => { ev.preventDefault(); linha.focus({ preventScroll: true }); linha.setPointerCapture(ev.pointerId); est.puxa = ev.pointerId; });
    linha.addEventListener('pointermove', ev => {
        if (est.puxa !== ev.pointerId) return;
        const r = canvas.getBoundingClientRect();
        defineCorte((ev.clientX - r.left) / r.width);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) linha.addEventListener(t, () => { est.puxa = null; });
    linha.addEventListener('keydown', ev => {
        const d = { ArrowLeft: -0.04, ArrowRight: 0.04, Home: -1, End: 1 }[ev.code];
        if (!d) return;
        ev.preventDefault();
        ev.stopPropagation();
        defineCorte(est.corte + d);
    });

    function copia() {
        arena.epoca('auge');
        stage.render(0, 0);
        if (antes.width !== canvas.width || antes.height !== canvas.height) { antes.width = canvas.width; antes.height = canvas.height; }
        tinta.drawImage(canvas, 0, 0);
        arena.epoca('hoje');
    }

    /* ---------------------------------------------------- abrir e fechar */

    async function abre() {
        if (est.aberto || est.montando) return false;
        const letreiro = $('letreiro');
        if (!est.pronto) {
            est.montando = true;
            $('letreiroNome').textContent = 'Roma, antes e depois';
            $('letreiroTexto').textContent = 'Dois mil anos no mesmo lugar.';
            letreiro.classList.add('visivel');
            await new Promise(r => setTimeout(r, calmo.matches ? 60 : 1050));
            aoAbrir();
            try {
                await monta();
            } catch (erro) {
                console.error(erro);
                for (const p of Object.values(pares)) p.grupo.visible = false;
                arena.presente();
                aoFechar();
                letreiro.classList.remove('visivel');
                return false;
            } finally {
                est.montando = false;
            }
        } else aoAbrir();
        est.aberto = true;
        aulo.objeto.visible = false;
        document.body.classList.add('historia');
        $('historia').hidden = false;
        vai(est.i, true);
        letreiro.classList.remove('visivel');
        $('fechaHistoria').focus({ preventScroll: true });
        return true;
    }

    function fecha() {
        if (!est.aberto) return;
        est.aberto = false;
        dedos.clear();
        for (const p of Object.values(pares)) p.grupo.visible = false;
        $('historia').hidden = antes.hidden = linha.hidden = true;
        document.body.classList.remove('historia', 'comparando');
        aulo.objeto.visible = true;
        arena.presente();
        aoFechar();
    }
    $('fechaHistoria').addEventListener('click', fecha);
    $('anoAntes').addEventListener('click', () => vai(est.i - 1));
    $('anoDepois').addEventListener('click', () => vai(est.i + 1));
    window.addEventListener('keydown', ev => {
        if (!est.aberto || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const f = { Escape: fecha, ArrowRight: () => vai(est.i + 1), ArrowLeft: () => vai(est.i - 1) }[ev.code];
        if (!f) return;
        ev.preventDefault();
        f();
    });
    window.addEventListener('resize', () => { est.sujo = true; });

    const pos = new THREE.Vector3();
    const soma = () => orb.giro + orb.alto * 3 + orb.raio * 0.02 + orb.alvo.x * 0.02 + orb.alvo.z * 0.02;

    /** Um quadro do modo história. Devolve o volume da plateia. */
    function quadro(dt, foco) {
        const e = EPOCAS[est.i];
        for (const k in pares) if (pares[k].grupo.visible) pares[k].atualiza(dt);
        clamor = damp(clamor, e.ano === '80' ? 0.5 : 0.22, 0.6, dt);
        arena.estado.clamor = clamor;
        arena.atualiza(dt, stage.camera.position);
        est.parado += dt;
        const luta = e.camera.raio < 40 && pares[e.cena]?.centro ? pares[e.cena] : null;
        if (luta) {
            const c = luta.centro();
            orb.q.alvo.set(c.x, e.camera.alvo[1], c.z);
            if (est.parado > 3.5) {
                // os dois de perfil, vistos do lado oposto ao do árbitro
                const { eixo, juiz } = luta.estado;
                const perfil = eixo + Math.PI / 2;
                const mesmo = juiz && Math.sin(perfil) * (juiz.x - c.x) + Math.cos(perfil) * (juiz.z - c.z) > 0;
                const falta = volta(perfil + (mesmo ? Math.PI : 0) + 0.3 - orb.q.giro);
                orb.q.giro += falta * (est.corta ? 1 : Math.min(1, dt * 0.9));
                if (est.corta) { orb.giro = orb.q.giro; orb.alvo.copy(orb.q.alvo); }
                est.corta = false;
            }
        } else if (est.parado > 3.5 && !calmo.matches) orb.q.giro += e.camera.anda * dt;

        const k = est.parado < 1 ? 12 : 3.2;
        const era = soma();
        for (const n of ['x', 'y', 'z']) orb.alvo[n] = damp(orb.alvo[n], orb.q.alvo[n], k, dt);
        for (const n of ['raio', 'alto', 'giro']) orb[n] = damp(orb[n], orb.q[n], k, dt);
        const mexe = Math.abs(soma() - era) > 2e-5;

        const c = Math.cos(orb.alto) * orb.raio;
        pos.set(orb.alvo.x + Math.sin(orb.giro) * c, Math.max(0.35, orb.alvo.y + Math.sin(orb.alto) * orb.raio), orb.alvo.z + Math.cos(orb.giro) * c);
        // a ficha ocupa um lado da tela: o assunto vai para o espaço livre
        const estreito = stage.camera.aspect < 0.8;
        const meia = orb.raio * Math.tan(orb.fov * Math.PI / 360);
        const lado = estreito || e.compara ? 0 : -meia * 0.30;
        const px = Math.cos(orb.giro) * lado;
        const pz = -Math.sin(orb.giro) * lado;
        const py = estreito ? -meia * 0.34 : 0;
        camera.fixa([pos.x + px, pos.y, pos.z + pz], [orb.alvo.x + px, orb.alvo.y + py, orb.alvo.z + pz], orb.fov);

        const f = stage.pipeline.params;
        f.dofFocus = orb.raio;
        f.dofRange = smoothstep(40, 12, orb.raio) > 0.5 ? 16 : 0;
        foco.copy(orb.alvo);
        if (e.compara && (mexe || est.sujo || antes.width !== canvas.width || antes.height !== canvas.height)) { est.sujo = false; copia(); }
        return e.epoca === 'auge' || e.epoca === 'cesar' ? 0.25 + 0.75 * clamor : 0;
    }

    return { estado: est, orbita: orb, abre, fecha, vai, defineCorte, quadro, get pares() { return pares; } };
}
