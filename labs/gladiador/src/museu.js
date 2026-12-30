/**
 * Gladiador · modo história.
 *
 * ÓRBITA        arrastar gira, roda ou pinça aproxima; sem toque a câmera segue devagar sozinha.
 * COMBATES      a câmera mira o ponto médio do par e volta para o lado em que os dois aparecem de perfil.
 * ANTES/DEPOIS  a cena viva é a de hoje. Para o século I, o mesmo quadro é desenhado de novo com o
 *               anfiteatro inteiro e copiado para uma tela 2D por cima, cortada na linha que se arrasta.
 *               Com a câmera parada a cópia fica; quando ela se mexe, as duas cenas saem a cada quadro.
 */
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../shared/gfx/core.js';
import { CENTRO_Z } from './medidas-arena.js';
import { EPOCAS } from './roma.js';

const $ = id => document.getElementById(id);
const volta = a => Math.atan2(Math.sin(a), Math.cos(a));
const INAUGURACAO = EPOCAS.findIndex(e => e.ano === '80');

/** Quem aparece junto com a cena principal. */
const JUNTOS = { prata: ['prata', 'cesar'], cesar: ['prata', 'cesar'], par1: ['par1', 'par2'], par2: ['par1', 'par2'] };

export function criaMuseu({ stage, canvas, arena, aulo, carregaAulo, tempo, camera, som, defineHora, respira, aoAbrir, aoFechar }) {
    const est = { aberto: false, i: INAUGURACAO, corte: 0.5, sujo: true, parado: 9, puxa: null };
    const orb = { alvo: new THREE.Vector3(), raio: 100, alto: 0.3, giro: 0, fov: 40, q: { alvo: new THREE.Vector3(), raio: 100, alto: 0.3, giro: 0 } };
    const antes = $('antes');
    const tinta = antes.getContext('2d');
    const funde = $('funde');
    const pincel = funde.getContext('2d');
    const calmo = matchMedia('(prefers-reduced-motion: reduce)');
    const ficha = $('ficha');
    const painel = { direita: 0, altura: 0 };
    function medeFicha() {
        if (!est.aberto) return;
        const tela = canvas.getBoundingClientRect();
        const cartao = ficha.getBoundingClientRect();
        painel.direita = tela.width ? clamp((cartao.right - tela.left) / tela.width) : 0;
        painel.altura = tela.height ? clamp((tela.bottom - cartao.top) / tela.height) : 0;
    }
    new ResizeObserver(medeFicha).observe(ficha);
    const recursos = { cenarios: 'novo', elenco: 'novo' };
    const descricaoCanvas = canvas.getAttribute('aria-label');
    let retorno;
    let arenaGuardada;
    let auloVisivel;
    let pares = {};
    let clamor = 0.2;

    /* ---------------------------------------------------- montagem, só quando a ficha pede a cena */

    async function montaCenarios() {
        const { criaEpocas } = await import('./ruina.js');
        await criaEpocas(stage, tempo, arena, respira);
    }

    async function montaElenco() {
        const [{ TRIBUNA }, { criaElenco, criaCombate }] = await Promise.all([
            import('./ruina.js'), import('./luta.js'), carregaAulo()
        ]);
        const elenco = await criaElenco(aulo().molde);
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
    }

    const usaElenco = e => e.cena && e.camera.raio < 40;
    const anfiteatroInteiro = e => e.epoca === 'auge' || e.epoca === 'inauguracao';
    const temCenario = e => anfiteatroInteiro(e) || recursos.cenarios === 'pronto';

    async function pede(recurso, monta) {
        if (recursos[recurso] !== 'novo') return;
        recursos[recurso] = 'carregando';
        try {
            await monta();
            recursos[recurso] = 'pronto';
        } catch (erro) {
            console.error(erro);
            recursos[recurso] = 'falhou';
        }
        if (!est.aberto) return;
        const e = EPOCAS[est.i];
        if (recurso === 'cenarios' && !anfiteatroInteiro(e) && temCenario(e)) mostraCena(e);
        if (recurso === 'elenco' && usaElenco(e)) mostraElenco(e);
        atualizaNota(e);
    }

    function atualizaNota(e) {
        const estado = !temCenario(e) ? recursos.cenarios : usaElenco(e) ? recursos.elenco : 'pronto';
        const ajuda = {
            carregando: ' Preparando a cena 3D…',
            falhou: ' A cena 3D está indisponível. Você pode continuar pela linha do tempo.'
        };
        const nota = $('fichaNota');
        const texto = e.nota + (ajuda[estado] || '');
        ficha.classList.toggle('aguarda', Boolean(ajuda[estado]));
        if (nota.textContent !== texto) nota.textContent = texto;
    }

    function mostraElenco(e) {
        const quem = temCenario(e) ? JUNTOS[e.cena] || [] : [];
        for (const [nome, par] of Object.entries(pares)) {
            par.grupo.visible = quem.includes(nome);
        }
        if (quem.includes(e.cena)) {
            const cena = pares[e.cena];
            cena?.inicia?.();
            if (cena?.centro && e.camera.raio < 40) est.corta = true;
        }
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
    const limites = config => {
        if (config.limites) return config.limites;
        const perto = config.raio < 40;
        const estreito = canvas.clientWidth < canvas.clientHeight * 0.8;
        return perto ? [config.raio < 3 ? 1.7 : 3.2, 34, -0.02, 1] : [config.raio < 110 ? 34 : 105, estreito ? 365 : 330, -0.24, 1.25];
    };
    let enquadramento = EPOCAS[INAUGURACAO].camera;
    const zoom = f => { const [a, b] = limites(enquadramento); orb.q.raio = clamp(orb.q.raio * f, a, b); };
    const gira = (dx, dy) => { const [, , a, b] = limites(enquadramento); orb.q.giro += dx; orb.q.alto = clamp(orb.q.alto + dy, a, b); };

    canvas.addEventListener('pointerdown', ev => {
        if (!est.aberto || ev.pointerType === 'mouse' && ev.button !== 0 || dedos.size >= 2) return;
        dedos.set(ev.pointerId, [ev.clientX, ev.clientY]);
        if (dedos.size === 2) pinca = distanciaDedos();
        try { canvas.setPointerCapture(ev.pointerId); } catch { /* o navegador já encerrou o gesto */ }
    });
    function distanciaDedos() {
        const [p, q] = dedos.values();
        return Math.hypot(p[0] - q[0], p[1] - q[1]);
    }
    window.addEventListener('pointermove', ev => {
        const a = dedos.get(ev.pointerId);
        if (!a || !est.aberto) return;
        const dx = ev.clientX - a[0];
        const dy = ev.clientY - a[1];
        dedos.set(ev.pointerId, [ev.clientX, ev.clientY]);
        est.parado = 0;
        if (dedos.size === 2) {
            const d = distanciaDedos();
            if (pinca > 2 && d > 2) zoom(pinca / d);
            pinca = d;
        } else gira(-dx * 0.005, dy * 0.004);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(t, ev => { dedos.delete(ev.pointerId); pinca = 0; });
    window.addEventListener('blur', () => {
        dedos.clear();
        pinca = 0;
        est.puxa = null;
    });
    canvas.addEventListener('wheel', ev => { if (est.aberto) { est.parado = 0; zoom(Math.exp(clamp(ev.deltaY, -80, 80) * 0.0018)); } }, { passive: true });
    canvas.addEventListener('keydown', ev => {
        if (!est.aberto || ev.altKey || ev.ctrlKey || ev.metaKey) return;
        const vertical = { ArrowUp: -0.1, ArrowDown: 0.1 }[ev.key];
        const fator = { '+': 0.86, '=': 0.86, '-': 1.16 }[ev.key];
        if (!vertical && !fator) return;
        ev.preventDefault();
        est.parado = 0;
        if (vertical) gira(0, vertical);
        else zoom(fator);
    });

    function enquadra(c, corta) {
        const estreito = canvas.clientWidth < canvas.clientHeight * 0.8;
        enquadramento = c;
        est.sujo = true;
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
        if (calmo.matches || stage.tier === 'low' || !pincel || !stage.render(0, 0)) return;
        if (funde.width !== canvas.width || funde.height !== canvas.height) {
            funde.width = canvas.width;
            funde.height = canvas.height;
        }
        pincel.drawImage(canvas, 0, 0);
        funde.classList.remove('some');
        void funde.offsetWidth;
        funde.classList.add('some');
    }

    function detalha(v) {
        ficha.classList.toggle('aberta', v);
        $('fichaMais').setAttribute('aria-expanded', String(v));
        $('fichaMais').textContent = v ? 'Ver menos' : 'Sobre a reconstrução';
    }
    $('fichaMais').addEventListener('click', () => detalha(!ficha.classList.contains('aberta')));

    function vai(i, primeira = false) {
        if (i < 0 || i >= EPOCAS.length || (!primeira && i === est.i)) return;
        if (!primeira) congela();
        est.i = i;
        const e = EPOCAS[i];
        $('fichaAno').textContent = e.ano;
        $('fichaNome').textContent = e.nome;
        $('fichaTexto').textContent = e.texto;
        $('ficha').scrollTop = 0;
        detalha(false);
        [...lista.children].forEach((li, k) => {
            if (k === i) li.firstChild.setAttribute('aria-current', 'step');
            else li.firstChild.removeAttribute('aria-current');
        });
        const b = lista.children[i];
        lista.scrollTo({ left: b.offsetLeft - lista.clientWidth / 2 + b.clientWidth / 2, behavior: primeira || calmo.matches ? 'auto' : 'smooth' });
        $('anoAntes').disabled = i === 0;
        $('anoDepois').disabled = i === EPOCAS.length - 1;
        if (!temCenario(e)) pede('cenarios', montaCenarios);
        if (usaElenco(e)) pede('elenco', montaElenco);
        atualizaNota(e);
        mostraCena(e);
    }

    function mostraCena(e) {
        const visivel = temCenario(e) ? e : EPOCAS[INAUGURACAO];
        const compara = Boolean(visivel.compara && tinta);
        medeFicha();
        est.compara = compara;
        $('compara').hidden = antes.hidden = $('vistas').hidden = !compara;
        document.body.classList.toggle('comparando', compara);
        arena.epoca(visivel.epoca);
        mostraElenco(e);
        stage.shadowRadius = visivel.sombra;
        defineHora(visivel.hora);
        enquadra(visivel.camera, true);
        est.corta = true;
        clamor = visivel.ano === '80' ? 0.7 : 0.25;
        if (compara) {
            marcaVista(0);
            // deitado, a ficha cobre a metade esquerda: a linha começa mais à direita
            defineCorte(matchMedia('(max-height: 520px) and (orientation: landscape)').matches ? 0.7 : 0.5);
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
        linha.setAttribute('aria-valuetext', `${Math.round(est.corte * 100)}% da tela no século I`);
    }
    defineCorte(0.5);
    const moveCorte = ev => {
        const r = canvas.getBoundingClientRect();
        if (r.width) defineCorte((ev.clientX - r.left) / r.width);
    };
    linha.addEventListener('pointerdown', ev => {
        if (ev.pointerType === 'mouse' && ev.button !== 0 || est.puxa !== null) return;
        ev.preventDefault();
        linha.focus({ preventScroll: true });
        try { linha.setPointerCapture(ev.pointerId); } catch { /* o gesto continua dentro da alça */ }
        est.puxa = ev.pointerId;
    });
    window.addEventListener('pointermove', ev => {
        if (est.puxa !== ev.pointerId) return;
        moveCorte(ev);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(t, ev => {
        if (est.puxa === ev.pointerId) est.puxa = null;
    });
    linha.addEventListener('keydown', ev => {
        const d = { ArrowLeft: -0.04, ArrowRight: 0.04, Home: -1, End: 1 }[ev.code];
        if (!d) return;
        ev.preventDefault();
        ev.stopPropagation();
        defineCorte(est.corte + d);
    });

    function copia() {
        arena.epoca('auge');
        try {
            if (!stage.render(0, 0)) return false;
            if (antes.width !== canvas.width || antes.height !== canvas.height) { antes.width = canvas.width; antes.height = canvas.height; }
            tinta.drawImage(canvas, 0, 0);
            return true;
        } finally {
            arena.epoca('hoje');
        }
    }

    /* ---------------------------------------------------- abrir e fechar */

    function abre() {
        if (est.aberto) return false;
        retorno = document.activeElement;
        const { aberto, abre, clamor, onda } = arena.estado;
        arenaGuardada = { aberto, abre, clamor, onda };
        aoAbrir();
        est.aberto = true;
        const jogador = aulo();
        auloVisivel = jogador?.objeto.visible ?? false;
        if (jogador) jogador.objeto.visible = false;
        canvas.setAttribute('aria-label', 'Vista 3D do Coliseu. Arraste para girar. Use a roda, a pinça ou as teclas mais e menos para aproximar e afastar.');
        document.body.classList.add('historia');
        $('historia').hidden = false;
        vai(est.i, true);
        $('fechaHistoria').focus({ preventScroll: true });
        return true;
    }

    function fecha() {
        if (!est.aberto) return;
        est.aberto = false;
        dedos.clear();
        pinca = 0;
        est.puxa = null;
        for (const p of Object.values(pares)) p.grupo.visible = false;
        $('historia').hidden = antes.hidden = linha.hidden = true;
        document.body.classList.remove('historia', 'comparando');
        const jogador = aulo();
        if (jogador) jogador.objeto.visible = auloVisivel;
        if (descricaoCanvas === null) canvas.removeAttribute('aria-label');
        else canvas.setAttribute('aria-label', descricaoCanvas);
        arena.presente();
        Object.assign(arena.estado, arenaGuardada);
        aoFechar();
        if (retorno?.getClientRects().length) retorno.focus({ preventScroll: true });
    }
    $('fechaHistoria').addEventListener('click', fecha);
    $('anoAntes').addEventListener('click', () => vai(est.i - 1));
    $('anoDepois').addEventListener('click', () => vai(est.i + 1));
    window.addEventListener('keydown', ev => {
        if (!est.aberto || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const f = { Escape: fecha, ArrowRight: () => vai(est.i + 1), ArrowLeft: () => vai(est.i - 1) }[ev.code];
        if (!f) return;
        ev.preventDefault();
        f();
    });
    window.addEventListener('resize', () => {
        if (!est.aberto) return;
        enquadra(enquadramento, true);
        est.sujo = true;
    });

    const pos = new THREE.Vector3();
    const precisaMover = () => orb.alvo.distanceToSquared(orb.q.alvo) > 0.00002
        || Math.abs(orb.raio - orb.q.raio) > 0.005
        || Math.abs(orb.alto - orb.q.alto) > 0.00002
        || Math.abs(orb.giro - orb.q.giro) > 0.00002;

    /** Um quadro do modo história. Devolve o volume da plateia. */
    function quadro(dt, foco) {
        const atual = EPOCAS[est.i];
        const e = temCenario(atual) ? atual : EPOCAS[INAUGURACAO];
        for (const k in pares) if (pares[k].grupo.visible) pares[k].atualiza(dt);
        clamor = damp(clamor, e.ano === '80' ? 0.5 : 0.22, 0.6, dt);
        arena.estado.clamor = clamor;
        arena.atualiza(dt, stage.camera.position);
        est.parado += dt;
        const luta = e.camera.raio < 40 && pares[e.cena]?.centro ? pares[e.cena] : null;
        if (luta) {
            const c = luta.centro();
            orb.q.alvo.set(c.x, e.camera.alvo[1], c.z);
            if (est.corta) orb.alvo.copy(orb.q.alvo);
            if (est.parado > 3.5 && !calmo.matches) {
                // os dois de perfil, vistos do lado oposto ao do árbitro
                const { eixo, juiz } = luta.estado;
                const perfil = eixo + Math.PI / 2;
                const mesmo = juiz && Math.sin(perfil) * (juiz.x - c.x) + Math.cos(perfil) * (juiz.z - c.z) > 0;
                const falta = volta(perfil + (mesmo ? Math.PI : 0) + 0.3 - orb.q.giro);
                orb.q.giro += falta * (est.corta ? 1 : Math.min(1, dt * 0.9));
                if (est.corta) orb.giro = orb.q.giro;
            }
            est.corta = false;
        } else if (est.parado > 3.5 && !calmo.matches) orb.q.giro += e.camera.anda * dt;

        const k = est.parado < 1 ? 12 : 3.2;
        const mexe = precisaMover();
        for (const n of ['x', 'y', 'z']) orb.alvo[n] = damp(orb.alvo[n], orb.q.alvo[n], k, dt);
        for (const n of ['raio', 'alto', 'giro']) orb[n] = damp(orb[n], orb.q[n], k, dt);

        const c = Math.cos(orb.alto) * orb.raio;
        pos.set(orb.alvo.x + Math.sin(orb.giro) * c, Math.max(0.35, orb.alvo.y + Math.sin(orb.alto) * orb.raio), orb.alvo.z + Math.cos(orb.giro) * c);
        // a ficha ocupa um lado da tela: o assunto vai para o espaço livre
        const estreito = stage.camera.aspect < 0.8;
        const compensa = !estreito && luta ? Math.max(1, 0.78 / Math.max(0.46, 1 - painel.direita)) : 1;
        const tangente = Math.tan(orb.fov * Math.PI / 360) * compensa;
        const fov = 2 * Math.atan(tangente) * 180 / Math.PI;
        const meia = orb.raio * tangente;
        const lado = estreito || e.compara ? 0 : -meia * stage.camera.aspect * painel.direita;
        const px = Math.cos(orb.giro) * lado;
        const pz = -Math.sin(orb.giro) * lado;
        const py = estreito ? -meia * painel.altura : 0;
        camera.fixa([pos.x + px, pos.y, pos.z + pz], [orb.alvo.x + px, orb.alvo.y + py, orb.alvo.z + pz], fov);

        const f = stage.pipeline.params;
        f.dofFocus = orb.raio;
        f.dofRange = smoothstep(40, 12, orb.raio) > 0.5 ? 16 : 0;
        foco.copy(orb.alvo);
        if (est.compara && (mexe || est.sujo || antes.width !== canvas.width || antes.height !== canvas.height)) est.sujo = !copia();
        return anfiteatroInteiro(e) || e.epoca === 'cesar' ? 0.25 + 0.75 * clamor : 0;
    }

    return { estado: est, orbita: orb, abre, fecha, vai, defineCorte, quadro, get pares() { return pares; } };
}
