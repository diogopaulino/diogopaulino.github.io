/**
 * Gladiador · a vida de César em cena.
 *
 * Cada capítulo monta cenário e elenco, mostra o dilema e espera a escolha. Depois a câmera fecha em César e o
 * texto separa o que aconteceu na sua versão do que as fontes contam. O andamento fica guardado a cada capítulo.
 * CÂMERA   arco lento em torno dos atores: raio(t) desce de 1,5× ao enquadramento em 7 s e o ângulo anda 0,8°/s.
 */
import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../shared/gfx/core.js';
import { CENTRO_Z } from './medidas-arena.js';
import { aplica, CAPITULOS, EPILOGO, FORCAS, INICIO, LEGADOS } from './cesar-vida.js';
import { criaCenarios } from './cenas.js';
import { guarda as grava, progresso } from './progresso.js';

const GESTOS = {
    manda: { md: [-0.28, 1.30, 0.44], ld: [0.1, 0.1, 1], incl: 0.05 },
    discursa: { md: [-0.44, 1.56, 0.30], ld: [-0.2, 0.8, 0.5], incl: -0.02 },
    aponta: { md: [-0.24, 1.42, 0.56], ld: [0, 0.05, 1], incl: 0.04 },
    mostra: { md: [-0.16, 1.18, 0.42], me: [0.16, 1.16, 0.42], ld: [0, 0.2, 1] },
    oferece: { md: [-0.12, 1.44, 0.50], me: [0.12, 1.44, 0.50], ld: [0, 0.3, 1], incl: 0.06 }
};
const BASE = { bacia: -0.01, giro: 0, incl: 0 };

/** ar: neblina · raio, alto, fov: enquadramento · deslocado: onde fica a origem da cena no mundo */
const QUADROS = {
    forum: { ar: 0.0009, raio: 5.4, alto: 1.55, fov: 38, sombra: 12 },
    curia: { ar: 0, raio: 5.6, alto: 1.65, fov: 40, sombra: 15 },
    noite: { ar: 0.0035, raio: 5.3, alto: 1.45, fov: 38, sombra: 14 },
    navio: { ar: 0.0006, raio: 5.2, alto: 1.75, fov: 42, sombra: 14 },
    rubicao: { ar: 0.0028, raio: 5.8, alto: 1.5, fov: 38, sombra: 13 },
    reno: { ar: 0.0016, raio: 6.0, alto: 1.9, fov: 44, sombra: 24 },
    arena: { ar: 0.00036, raio: 5.6, alto: 1.6, fov: 40, sombra: 12 }
};

const FIGURAS = {
    jovem: e => e.cesar({ traje: 'laticlavo', louro: false, idade: 0 }),
    moco: e => e.cesar({ traje: 'laticlavo', louro: false, idade: 0.15 }),
    toga: e => e.cesar({ traje: 'toga', louro: false, idade: 0.4 }),
    general: e => e.cesar({ traje: 'general', louro: false, idade: 0.55 }),
    ditador: e => e.cesar({ traje: 'pretexta', louro: true, idade: 0.95 }),
    senador1: e => e.figura({ rosto: 3, tom: 3, fios: 3, calvo: true, idade: 1, altura: 0.97 }),
    senador2: e => e.figura({ rosto: 1, tom: 1, fios: 1, idade: 0.3, altura: 1.02 }),
    senador3: e => e.figura({ rosto: 4, tom: 0, fios: 2, calvo: true, idade: 0.9 }),
    senador4: e => e.figura({ rosto: 2, tom: 2, fios: 0, idade: 0.5, altura: 0.98 }),
    senador5: e => e.figura({ rosto: 5, tom: 3, fios: 2, idade: 0.7, altura: 1.01 }),
    pompeu: e => e.figura({ traje: 'pretexta', rosto: 0, tom: 3, fios: 1, idade: 0.6, altura: 1.01 }),
    crasso: e => e.figura({ traje: 'toga', rosto: 1, tom: 0, fios: 3, calvo: true, idade: 1, altura: 0.97 }),
    antonio: e => e.figura({ traje: 'tunica', rosto: 2, tom: 1, fios: 0, cor: 'branca', altura: 1.03 }),
    sosigenes: e => e.figura({ traje: 'tunica', rosto: 4, tom: 4, fios: 3, idade: 1, cor: 'crua', altura: 0.96 }),
    pirata1: e => e.figura({ traje: 'tunica', rosto: 5, tom: 4, fios: 0, idade: 0.5, cor: 'parda', altura: 1.03 }),
    pirata2: e => e.figura({ traje: 'tunica', rosto: 2, tom: 2, fios: 1, idade: 0.3, cor: 0x3a5058 }),
    gaules: e => e.figura({ traje: 'tunica', rosto: 2, tom: 3, fios: 4, cor: 0x4c5a38, altura: 1.06 }),
    legionario1: e => e.figura({ traje: 'legionario', guarda: 'sentinela', rosto: 2, tom: 1 }),
    legionario2: e => e.figura({ traje: 'legionario', guarda: 'sentinela', rosto: 5, tom: 2, altura: 1.02 }),
    legionario3: e => e.figura({ traje: 'legionario', guarda: 'sentinela', rosto: 1, tom: 0, altura: 0.98 }),
    prata1: e => e.gladiador('murmilo', { prata: true }),
    prata2: e => e.gladiador('tracio', { prata: true, tecido: 0x3d2a45 }),
    pompeuEstatua: e => {
        const f = e.figura({ rosto: 0, calvo: false, altura: 1 });
        const m = new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 0.55 });
        f.grupo.traverse(o => { if (o.isMesh) o.material = m; });
        f.estatua = true;
        return f;
    }
};

const html = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const _a = new THREE.Vector3();
const _c = new THREE.Vector3();

export function criaCenaCesar({ stage, canvas, arena, elenco, camera, som, tempo, defineHora, respira, aoSair }) {
    const $ = id => document.getElementById(id);
    const raiz = $('vidaCesar');
    raiz.innerHTML = `
        <div id="vcTopo">
            <ol id="vcTrilha" aria-hidden="true">${CAPITULOS.map(() => '<li></li>').join('')}</ol>
            <dl id="vcForcas">${Object.entries(FORCAS).map(([k, n]) => `<div data-f="${k}"><dt>${n}</dt><dd><i></i><b>0</b></dd></div>`).join('')}</dl>
            <button type="button" data-som aria-pressed="false" aria-label="Ligar o som"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="ondas" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="corte" d="M16 9.5l5 5m0-5l-5 5"/></svg></button>
            <button id="vcSai" type="button" aria-label="Sair e guardar o capítulo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        </div>
        <div id="vcVeu" aria-hidden="true"><p><b></b><span></span></p></div>
        <article id="vcFicha" aria-live="polite" tabindex="-1"></article>`;
    const ficha = $('vcFicha');
    const veu = $('vcVeu');
    const cenarios = criaCenarios(stage, tempo, arena.materiais.chamaM);
    const figuras = new Map();
    const calmo = matchMedia('(prefers-reduced-motion: reduce)');
    const est = { ativo: false, cap: 0, t: 0, fase: 'dilema', tf: 0, forcas: { ...INICIO }, escolhas: [], cena: null, foco: null, fecha: 0 };
    const olho = new THREE.Vector3();
    const mira = new THREE.Vector3();
    const lente = Object.fromEntries(['dofRange', 'dofMax', 'vignette', 'contrast', 'bloom', 'fogDensity'].map(k => [k, stage.pipeline.params[k]]));
    lente.dofRange = 0;
    let resolve = null;
    let atores = [];
    let passo = 0;

    const diadema = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.009, 10, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf0e8d8, roughness: 0.6 }));
    diadema.castShadow = true;
    diadema.visible = false;
    stage.scene.add(diadema);

    function figura(nome) {
        if (!figuras.has(nome)) {
            const f = FIGURAS[nome](elenco);
            f.grupo.visible = false;
            stage.scene.add(f.grupo);
            figuras.set(nome, f);
        }
        return figuras.get(nome);
    }

    const espera = ms => new Promise(r => setTimeout(r, calmo.matches ? ms * 0.3 : ms));

    function poeElenco(c, origem) {
        for (const a of atores) a.f.grupo.visible = false;
        atores = c.atores.map(([nome, x, z, r, gesto]) => {
            const f = figura(nome);
            f.y = origem.y;
            f.poe(origem.x + x, origem.z + z, r);
            f.rumo = r;
            f.olha = null;
            f.queixo = 0;
            f.joelho = 0;
            f.vmax = 1.1;
            f.postura(gesto ? { ...BASE, ...GESTOS[gesto] } : {}, 6);
            f.grupo.visible = true;
            if (f.estatua) { f.grupo.scale.setScalar(1); f.y = origem.y + 0.9; f.atualiza(0.016, null); }
            for (let i = 0; i < 20; i++) f.atualiza(0.05, null);
            return { nome, f, gesto };
        });
        const cesar = atores.find(a => ['jovem', 'moco', 'toga', 'general', 'ditador'].includes(a.nome));
        est.cesar = cesar.f;
        const outro = atores.find(a => a !== cesar && !a.f.estatua);
        for (const a of atores) if (a !== cesar && !a.f.estatua && !a.nome.startsWith('legion')) a.f.olha = cesar.f.mundo.peito || null;
        est.outro = outro?.f || null;
        diadema.visible = c.id === 'coroa';
    }

    async function abre(i) {
        const c = CAPITULOS[i];
        const vez = ++passo;
        est.cap = i;
        est.fase = 'troca';
        ficha.classList.remove('viva');
        veu.querySelector('b').textContent = c.ano;
        veu.querySelector('span').textContent = c.titulo;
        veu.classList.add('fechado');
        som.trompa([0, 4]);
        await espera(520);
        const naArena = c.cena === 'arena';
        if (!naArena) { cenarios.monta(c.cena); await respira(); }
        for (const [nome] of c.atores) { figura(nome); await respira(); }
        if (vez !== passo) return;
        arena.grupo.visible = naArena;
        if (naArena) arena.epoca('cesar');
        est.cena = cenarios.mostra(naArena ? null : c.cena);
        est.quadro = QUADROS[c.cena];
        est.origem = naArena ? new THREE.Vector3(7, 0.065, CENTRO_Z) : new THREE.Vector3(0, 0, 0);
        poeElenco(c, est.origem);
        defineHora(c.hora);
        stage.shadowRadius = est.quadro.sombra;
        Object.assign(stage.pipeline.params, { dofMax: 0.5, vignette: 0.28, contrast: 1.07, bloom: 0.06, fogDensity: est.quadro.ar });
        est.t = est.fecha = 0;
        est.corte = true;
        est.fase = 'dilema';
        mostraDilema(c);
        painel();
        if (est.ativo) await stage.warmup();
        await espera(900);
        if (vez !== passo) return;
        veu.classList.remove('fechado');
        ficha.classList.add('viva');
        ficha.focus({ preventScroll: true });
    }

    function painel() {
        for (const [k] of Object.entries(FORCAS)) {
            const d = raiz.querySelector(`[data-f="${k}"]`);
            d.querySelector('i').style.transform = `scaleX(${est.forcas[k] / 100})`;
            d.querySelector('b').textContent = est.forcas[k];
        }
        [...$('vcTrilha').children].forEach((li, i) => { li.className = i < est.cap ? 'feito' : i === est.cap ? 'agora' : ''; });
    }

    function mostraDilema(c) {
        ficha.innerHTML = `
            <p class="vcAno">${html(c.ano)} <span>${c.idade} anos</span></p>
            <h2>${html(c.titulo)}</h2>
            <p>${html(c.texto)}</p>
            <div class="vcOpcoes">${c.opcoes.map((o, i) => {
        const falta = (o.custa || 0) > est.forcas.ouro;
        return `<button type="button" data-i="${i}"${falta ? ' disabled' : ''}>${html(o.t)}${falta ? `<small>Exige ${o.custa} de ouro</small>` : ''}</button>`;
    }).join('')}</div>`;
        ficha.scrollTop = 0;
    }

    function escolhe(i) {
        const c = CAPITULOS[est.cap];
        const o = c.opcoes[i];
        if (est.fase !== 'dilema' || !o || (o.custa || 0) > est.forcas.ouro) return;
        est.fase = 'depois';
        est.tf = 0;
        est.opcao = o;
        est.escolhas[est.cap] = i;
        const antes = est.forcas;
        est.forcas = aplica(antes, o.e);
        const dif = Object.entries(FORCAS).map(([k, n]) => [n, est.forcas[k] - antes[k]]).filter(([, v]) => v);
        raiz.querySelectorAll('[data-f]').forEach(d => { const v = est.forcas[d.dataset.f] - antes[d.dataset.f]; d.classList.toggle('sobe', v > 0); d.classList.toggle('desce', v < 0); });
        painel();
        som.tinido();
        if (c.id === 'coroa') som.palmas(o.h ? 1 : 0.2, 0);
        if (c.id === 'rubicao' && o.h) for (const a of atores) { a.f.rumo = Math.PI; a.f.alvo.set(a.f.x, 0, a.f.z - 2.4); a.f.vmax = 0.9; }
        if (c.fim && o.h) for (const a of atores) if (a.nome.startsWith('senador')) {
            const d = Math.atan2(a.f.x - est.cesar.x, a.f.z - est.cesar.z);
            a.f.alvo.set(est.cesar.x + Math.sin(d) * 0.95, 0, est.cesar.z + Math.cos(d) * 0.95);
            a.f.rumo = d + Math.PI;
            a.f.vmax = 0.8;
        }
        ficha.innerHTML = `
            <p class="vcAno">${html(c.ano)}</p>
            <h2>${html(o.t)}</h2>
            <p>${html(o.r)}</p>
            ${dif.length ? `<p class="vcDif">${dif.map(([n, v]) => `<span class="${v > 0 ? 'mais' : 'menos'}">${n} ${v > 0 ? '+' : '−'}${Math.abs(v)}</span>`).join('')}</p>` : ''}
            <div class="vcReal"><h3>${o.h ? 'Foi o que César fez' : 'Na história foi diferente'}</h3><p>${html(c.real)}</p></div>
            <div class="vcOpcoes"><button type="button" id="vcSegue" class="forte">${est.cap === CAPITULOS.length - 1 ? 'Ver o seu legado' : 'Continuar'}</button></div>`;
        ficha.scrollTop = 0;
        ficha.querySelector('#vcSegue').focus({ preventScroll: true });
        grava({ cesar: est.cap + 1 < CAPITULOS.length ? { cap: est.cap + 1, forcas: est.forcas, escolhas: est.escolhas } : null });
    }

    function legado() {
        const certas = est.escolhas.filter((i, k) => CAPITULOS[k].opcoes[i]?.h).length;
        const x = certas / CAPITULOS.length;
        const mudou = Boolean(CAPITULOS.at(-1).opcoes[est.escolhas.at(-1)]?.muda);
        const l = LEGADOS.find(q => q.se(est.forcas, x, mudou));
        const p = progresso();
        const novo = !p.legados.includes(l.id);
        if (novo) p.legados.push(l.id);
        p.denarios += novo ? 120 : 30;
        grava();
        est.fase = 'legado';
        som.trompa([0, 2, 4, 7]);
        ficha.innerHTML = `
            <p class="vcAno">Seu legado</p>
            <h2>${html(l.nome)}</h2>
            <p>${html(l.texto)}</p>
            <p>Você acompanhou a história em ${certas} de ${CAPITULOS.length} decisões. Legados descobertos: ${p.legados.length} de ${LEGADOS.length}.</p>
            <div class="vcReal"><h3>Depois dos Idos</h3><p>${html(EPILOGO)}</p></div>
            <p class="vcDif"><span class="mais">${novo ? '+120' : '+30'} denários</span></p>
            <div class="vcOpcoes"><button type="button" id="vcOutra" class="forte">Viver outra versão</button><button type="button" id="vcFim">Voltar ao menu</button></div>`;
        ficha.scrollTop = 0;
        ficha.querySelector('#vcOutra').focus({ preventScroll: true });
    }

    raiz.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.id === 'vcSai' || b.id === 'vcFim') termina();
        else if (b.id === 'vcOutra') { Object.assign(est, { forcas: { ...INICIO }, escolhas: [] }); abre(0); }
        else if (b.id === 'vcSegue') { if (est.cap === CAPITULOS.length - 1) legado(); else abre(est.cap + 1); }
        else if (b.dataset.i) escolhe(Number(b.dataset.i));
    });
    window.addEventListener('keydown', e => {
        if (!est.ativo || e.repeat) return;
        if (e.code === 'Escape') termina();
        else if (est.fase === 'dilema' && /^(Digit|Numpad)[1-3]$/.test(e.code)) escolhe(Number(e.code.at(-1)) - 1);
    });

    /** `dados.retoma` volta ao capítulo guardado. Resolve quando a pessoa sai. */
    function comeca({ retoma = true } = {}) {
        const salvo = retoma ? progresso().cesar : null;
        est.ativo = true;
        est.forcas = { ...INICIO, ...salvo?.forcas };
        est.escolhas = [...(salvo?.escolhas || [])];
        raiz.hidden = false;
        document.body.classList.add('em-cesar');
        veu.classList.add('fechado');
        est.cap = clamp(salvo?.cap || 0, 0, CAPITULOS.length - 1);
        est.quadro = QUADROS[CAPITULOS[est.cap].cena];
        est.origem = new THREE.Vector3();
        est.pronto = abre(est.cap);
        est.pronto.catch(erro => { console.error(erro); termina({ erro: true }); });
        return new Promise(r => { resolve = r; });
    }
    function termina(extra = {}) {
        if (!est.ativo) return;
        est.ativo = false;
        passo++;
        raiz.hidden = true;
        document.body.classList.remove('em-cesar');
        const r = resolve;
        resolve = null;
        r?.(extra);
    }
    function guarda() {
        for (const a of atores) a.f.grupo.visible = false;
        diadema.visible = false;
        cenarios.mostra(null);
        arena.grupo.visible = true;
        arena.presente();
        Object.assign(stage.pipeline.params, lente);
        aoSair();
    }

    function filma(dt, foco) {
        const q = est.quadro;
        const c = CAPITULOS[est.cap];
        const retrato = stage.camera.aspect < 0.8;
        const baixo = canvas.clientHeight < 520;
        est.fecha = damp(est.fecha, est.fase === 'depois' || est.fase === 'legado' ? 1 : 0, 1.3, dt);
        const u = est.fecha;
        const entra = calmo.matches ? 0 : 1 - smoothstep(0, 7, est.t);
        const giro = (calmo.matches ? 0 : Math.sin(est.t * 0.10) * 0.16) + 0.16 + entra * 0.34;
        const larga = c.fim && est.opcao?.h && u > 0.01;
        const perto = larga ? 4.4 : 2.05;
        const raio = lerp(q.raio * (1 + entra * 0.45), perto, u) * (retrato ? 1.32 : 1);
        const centro = _c.set(est.origem.x, 0, est.origem.z);
        if (est.cesar) { centro.x = lerp(centro.x, est.cesar.x, lerp(0.35, 1, u)); centro.z = lerp(centro.z, est.cesar.z, lerp(0.35, 1, u)); }
        const frente = est.cesar && u > 0.01 && !larga ? est.cesar.r + 0.42 : 0;
        const ang = giro + Math.atan2(Math.sin(frente), Math.cos(frente)) * u * (Math.cos(frente) > -0.2 ? 1 : 0.55);
        const alto = lerp(q.alto + entra * 1.3, larga ? 2.5 : 1.66, u);
        // o texto ocupa a esquerda no computador e a parte de baixo no celular: a mira compensa
        const lado = retrato ? 0 : lerp(1.3, 0.44, u) * (baixo ? 1.1 : 1);
        const px = centro.x + Math.sin(ang) * raio;
        const pz = centro.z + Math.cos(ang) * raio;
        const my = lerp(1.18, larga ? 0.9 : 1.50, u) - (retrato ? lerp(0.95, 0.46, u) : 0);
        const k = est.corte ? 1 : 1 - Math.exp(-3.2 * dt);
        _a.set(px, est.origem.y + alto, pz);
        olho.lerp(_a, k);
        _a.set(centro.x - Math.cos(ang) * lado, est.origem.y + my, centro.z + Math.sin(ang) * lado);
        mira.lerp(_a, k);
        est.corte = false;
        camera.fixa([olho.x, olho.y, olho.z], [mira.x, mira.y, mira.z], lerp(q.fov, 33, u) * (retrato ? 1.12 : 1));
        const f = stage.pipeline.params;
        f.dofFocus = Math.hypot(olho.x - centro.x, olho.z - centro.z);
        f.dofRange = lerp(9, 3.2, u);
        foco.set(centro.x, est.origem.y + 1, centro.z);
    }

    function quadro(dtReal, foco) {
        const dt = Math.min(dtReal, 0.05);
        if (est.fase !== 'troca') { est.t += dt; est.tf += dt; }
        est.cena?.atualiza?.(dt);
        for (const a of atores) if (!a.f.estatua) a.f.atualiza(dt, null);
        if (diadema.visible) {
            const an = atores.find(a => a.nome === 'antonio')?.f;
            if (an) diadema.position.addVectors(an.mundo.me, an.mundo.md).multiplyScalar(0.5).y += 0.04;
        }
        const c = CAPITULOS[est.cap];
        if (c.fim && est.fase !== 'dilema' && est.opcao?.h && est.cesar && est.tf > 2.2) {
            est.cesar.joelho = damp(est.cesar.joelho, 1, 1.4, dt);
            est.cesar.queixo = damp(est.cesar.queixo || 0, -0.3, 1, dt);
        }
        if (arena.grupo.visible) arena.atualiza(dt, stage.camera.position);
        filma(dt, foco);
        return est.cena ? 0.02 : 0.3;
    }

    return { estado: est, comeca, termina, guarda, quadro, abre, escolhe, get agua() { return est.cena?.agua ?? 999; } };
}
