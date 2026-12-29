import * as THREE from 'three';
import { h, icone, botao, abas, regua, dado } from '../ui.js';
import { ESPECIES, porId, ehDino, br, massa } from '../dados.js';
import { Mundo } from '../mundo.js';
import { Vitrine, peca, mira } from '../vitrine.js';
import { galeria } from './fotos.js';

const TOM = { terra: 'Terra', agua: 'Água', ar: 'Ar' };

/** Silhuetas em escala real contra uma pessoa de 1,75 m. */
function escala(e) {
    const env = e.medida === 'envergadura', [sw, sh] = e.sil, L = e.comp, al = L * sh / sw, W = 1000, gente = 1.75, total = L + 2.2, k = W / total, H = Math.max(al * k, gente * k) + 30;
    const s = h('svg.escala', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${e.curto}: ${br(e.comp, 1)} metros, ao lado de uma pessoa de 1,75 metro` });
    for (let m = 0; m <= total; m += total > 18 ? 5 : total > 6 ? 2 : 1) s.append(h('line', { x1: m * k, x2: m * k, y1: 0, y2: H - 24, stroke: 'currentColor', 'stroke-opacity': .12 }), h('text', { x: m * k + 5, y: H - 4, 'font-size': 24, fill: 'currentColor', 'fill-opacity': .6 }, `${m} m`));
    s.append(h('image', { href: `assets/cards/${e.id}-s.webp`, x: 0, y: H - 26 - al * k, width: L * k, height: al * k, preserveAspectRatio: 'none' }), h('g', { transform: `translate(${(L + .8) * k} ${H - 26}) scale(${(gente * k) / 175})`, fill: '#e2a24a' }, h('path', { d: 'M0-175c7 0 12 6 12 13s-4 12-7 14v4c10 2 18 6 20 14l5 38c1 6-1 9-4 9s-4-2-5-6l-6-27-1 20 3 38 1 48c0 6 3 7 8 9v1H11l-3-50-6-34h-3l-6 34-3 50h-15v-1c5-2 8-3 8-9l1-48 3-38-1-20-6 27c-1 4-2 6-5 6s-5-3-4-9l5-38c2-8 10-12 20-14v-4c-3-2-7-7-7-14s5-13 11-13Z' })));
    return h('figure.quadro', s, h('figcaption', `${env ? 'Envergadura' : 'Comprimento'} ao lado de uma pessoa de 1,75 m`));
}

function mordida([a, b]) {
    const x = [['Humano', .7], ['Leão', 4], ['Crocodilo-marinho', 16.4], ['T. rex', (a + b) / 2]];
    return h('figure.quadro', h('div.barras', x.map(([n, v]) => h('div', { class: n === 'T. rex' ? 'barra forte' : 'barra' }, h('span', n), h('i', { style: { '--v': `${(v / 60) * 100}%` } }), h('b', n === 'T. rex' ? `${a} a ${b} kN` : `${br(v, 1)} kN`)))), h('figcaption', 'Força da mordida, em quilonewtons. T. rex: estimativa de Bates e Falkingham (2012). Os demais são valores típicos.'));
}

function vizinhos(e) {
    const NA = /América do Norte|Texas|Kansas|Canadá/, AF = /África/;
    const x = ESPECIES.filter((o) => o !== e && o.ma[0] >= e.ma[1] && o.ma[1] <= e.ma[0] && (o.local === e.local || (NA.test(o.local) && NA.test(e.local)) || (AF.test(o.local) && AF.test(e.local)))).slice(0, 4);
    return x.length ? h('span.elos', x.map((o) => h('a', { href: `#/animal/${o.id}` }, o.curto))) : 'nenhum neste catálogo';
}

let avisou = false; const dica = (ctx) => { if (avisou) return; avisou = true; ctx.avisa(matchMedia('(pointer: coarse)').matches ? 'Arraste para girar, use dois dedos para aproximar e toque no animal.' : 'Arraste para girar, role para aproximar e clique no animal.'); };

export async function abre(ctx, [id, aba0]) {
    const e = porId[id]; if (!e || e.acervo) return ctx.vai('animais');
    const { palco } = ctx, cena = palco.scene, i = ESPECIES.indexOf(e), viz = (d) => ESPECIES[(i + d + ESPECIES.length) % ESPECIES.length];
    const m = await new Mundo(palco).abre(id, e); if (!m) return null;
    let camada = 'vivo', vit, osso, guarda, medida;
    const terra = m.meio === 'terra', VERBO = { terra: 'Andar', agua: 'Nadar', ar: 'Bater asas' }[m.meio], PARA = { terra: 'Parar', agua: 'Parar', ar: 'Planar' }[m.meio];

    const corte = regua('Músculos à mostra', { min: 0, max: 100, valor: 0, un: '%', muda: (v) => { m.an.camada = v / 100; } }); corte.hidden = true;
    const anda = botao('toca', VERBO, () => { m.andando = !m.andando; marca(); });
    function marca() { const v = m.andando; anda.setAttribute('aria-label', v ? PARA : VERBO); anda.lastChild.textContent = v ? PARA : VERBO; anda.firstChild.replaceWith(icone(v ? 'pausa' : 'toca')); if (m.meio === 'ar') m.an.bateAlvo = v ? null : 0; }
    marca();
    const mede2m = (ev) => {
        if (medida) { medida.removeFromParent(); medida = null; } else {
            medida = mira(); const g = m.an.g, a = g.rotation.y, z = (m.an.repouso.neck1 || m.an.repouso.head).z * .7, x = m.an.meta.dim[0] * .5 + .5;
            medida.position.set(g.position.x + Math.cos(a) * x + Math.sin(a) * z, 0, g.position.z - Math.sin(a) * x + Math.cos(a) * z); palco.scene.add(medida); m.andando = false; marca();
        }
        ev.currentTarget.setAttribute('aria-pressed', !!medida);
    };
    const perto = botao('cabeca', 'De perto', () => olha(m.onde === 'corpo' ? 'cabeca' : 'corpo')), olha = (q, d) => { m.foco(q, d); const p = q !== 'corpo', r = p ? 'Inteiro' : 'De perto'; perto.firstChild.replaceWith(icone(p ? 'corpo' : 'cabeca')); perto.lastChild.textContent = perto.title = r; perto.setAttribute('aria-label', r); };
    const bocada = () => ctx.comSom(() => { const ja = m.onde === 'cabeca'; if (!ja) olha('cabeca', 1); setTimeout(() => m.morde(), ja ? 0 : 700); }), ruge = (q = 'cinema') => ctx.comSom(() => m.voz(q));
    const acoes = h('div.grupo', perto, anda, botao('voz', 'Rugir', () => ruge()), botao('morde', 'Morder', bocada), terra ? botao('regua', 'Régua 2 m', mede2m, { 'aria-pressed': 'false' }) : null);

    /* Toque curto no animal: a câmera chega perto da parte tocada; tocar de novo o faz rugir. */
    let ini0; const toca0 = (ev) => { ini0 = ev.isPrimary && camada !== 'osso' ? [ev.clientX, ev.clientY, ev.timeStamp] : null; }, toca1 = (ev) => {
        if (!ini0 || Math.hypot(ev.clientX - ini0[0], ev.clientY - ini0[1]) > 9 || ev.timeStamp - ini0[2] > 400) return; const c = palco.canvas.getBoundingClientRect(), alvo = ['cabeca', 'pata', 'corpo'].map((q) => { const v = m.ponto(q).project(palco.cam); return [q, Math.hypot((v.x + 1) / 2 * c.width + c.left - ev.clientX, (1 - v.y) / 2 * c.height + c.top - ev.clientY)]; }).sort((a, b) => a[1] - b[1])[0];
        if (alvo[1] > Math.min(c.width, c.height) * .42) return; if (alvo[0] === m.onde || alvo[0] === 'corpo') ruge(); else olha(alvo[0]);
    };
    palco.canvas.addEventListener('pointerdown', toca0); palco.canvas.addEventListener('pointerup', toca1);

    const troca = async (k) => {
        const antes = camada; camada = k; acoes.hidden = k === 'osso'; corte.hidden = k !== 'musculo';
        if (k === 'osso') {
            osso ??= await ctx.espera(peca(e.peca)); if (palco.scene !== cena || camada !== 'osso' || guarda) return;
            guarda = { filhos: [...cena.children], env: cena.environment, ei: cena.environmentIntensity, er: cena.environmentRotation.clone(), fog: cena.fog, bg: cena.background, max: palco.orbita.maxPolarAngle, piso: palco.piso };
            guarda.filhos.forEach((o) => o.removeFromParent()); palco.quadros.delete(m.q);
            vit = new Vitrine(cena); const d = vit.poe(osso), R = Math.hypot(d.x, d.z) / 2; palco.piso = .01; palco.orbita.maxPolarAngle = 1.56; palco.orbita.autoRotate = !ctx.reduzido; palco.orbita.autoRotateSpeed = .6;
            palco.enquadra(new THREE.Vector3(0, d.y * .48, 0), R * .92, d.y * .62, .7, .16);
        } else {
            if (antes === 'osso' && guarda) {
                [...cena.children].forEach((o) => o.removeFromParent()); guarda.filhos.forEach((o) => cena.add(o)); cena.environment = guarda.env; cena.environmentIntensity = guarda.ei; cena.environmentRotation.copy(guarda.er); cena.fog = guarda.fog; cena.background = guarda.bg;
                palco.orbita.maxPolarAngle = guarda.max; palco.piso = guarda.piso; palco.orbita.autoRotate = false; palco.quadros.add(m.q); guarda = null; olha('corpo', 0);
            }
            const alvo = k === 'musculo' ? 100 : 0, de = corte.valor, t0 = performance.now(), dur = ctx.reduzido ? 1 : 1800;
            const f = (t) => { if (camada !== k) return; const q = Math.min(Math.max(t - t0, 0) / dur, 1), v = de + (alvo - de) * q * q * (3 - 2 * q); corte.poe(v); m.an.camada = v / 100; if (q < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
        }
    };
    const vis = abas([['vivo', 'Vivo'], ['musculo', 'Músculos'], e.peca && ['osso', 'Osso']].filter(Boolean), 'vivo', troca); vis.classList.add('camadas');
    ctx.acoes(h('div.palco-topo', vis, corte), h('div.palco-base', acoes));

    const secoes = {
        geral: () => [h('p.guia', e.resumo), h('dl.dados', dado(e.medida === 'envergadura' ? 'Envergadura' : 'Comprimento', `${br(e.comp, 1)} m`), dado('Massa', massa(e.massa)), dado('Viveu há', `${e.ma[0]} a ${e.ma[1]} milhões de anos`), dado('Período', e.era), dado('Onde', e.local), dado('No cinema', e.filme ? `desde ${e.filme}` : 'não apareceu')), escala(e), h('h3', 'Você sabia?'), h('ul.lista', e.curioso.map((x) => h('li', x)))],
        dieta: () => [h('p.guia', e.come), h('dl.dados', dado('Dieta', e.dieta), dado('Vizinhos de época', vizinhos(e))), e.mordida ? mordida(e.mordida) : null, h('button.primario', { type: 'button', onclick: bocada }, icone('morde'), 'Ver a mordida de perto')],
        voz: () => [h('p.guia', 'Som não vira fóssil. As pistas vêm do crânio, do ouvido e dos parentes vivos, aves e crocodilos.'), h('div.duplo', h('button.cartao', { type: 'button', onclick: () => ruge('real') }, icone('voz'), h('b', 'Hipótese científica'), h('span', 'Boca fechada e som grave, sentido no peito.')), h('button.cartao', { type: 'button', onclick: () => ruge() }, icone('voz'), h('b', 'Estilo cinema'), h('span', 'Boca aberta, rasgado e alto. Na vida real espantaria a presa.'))), h('p.nota', 'Os dois sons são sintetizados aqui, com o tom calculado pela massa do animal.')],
        cinema: () => [e.filme ? h('p.selo', `Na franquia desde ${e.filme}`) : null, h('p.guia', e.cinema || 'Ainda não teve papel de destaque nos filmes. Está aqui porque existiu de verdade.')],
        fosseis: () => [e.peca ? h('button.primario', { type: 'button', onclick: () => { vis.vai('osso'); ctx.painelFecha(); } }, icone('gira'), 'Girar a peça digitalizada') : null, e.fotoDe ? h('p.nota', `Fotos de ${e.fotoDe}.`) : null, e.semFoto ? h('p.nota', 'O acervo consultado não tem foto de Stegosaurus com licença livre. Estas são de Allosaurus, que viveu ao lado dele e o caçava.') : null, e.foto ? galeria(e.foto) : h('p.nota', 'O acervo consultado não tem foto deste animal com licença livre.')],
    };
    const corpo = h('div.aba', { role: 'tabpanel' }), ini = secoes[aba0] ? aba0 : 'geral', poe = (k) => corpo.replaceChildren(...secoes[k]().filter(Boolean));
    const ab = abas([['geral', 'Resumo'], ['dieta', 'Comida'], ['voz', 'Som'], ['cinema', 'No cinema'], ['fosseis', 'Fósseis']], ini, poe); poe(ini);
    ctx.painel(h('div.ficha', h('div.passa', h('a', { href: `#/animal/${viz(-1).id}`, 'aria-label': `Anterior: ${viz(-1).curto}` }, icone('ant')), h('a.volta', { href: '#/animais' }, 'Todos os animais'), h('a', { href: `#/animal/${viz(1).id}`, 'aria-label': `Próximo: ${viz(1).curto}` }, icone('prox'))), h('p.olho', `${TOM[e.tipo]} · ${ehDino(e) ? 'Dinossauro' : `${e.grupo}, não é dinossauro`}`), h('h2', e.nome), h('p.sig', e.sig), ab, corpo), e.curto);
    olha('corpo', 0); dica(ctx);
    const tecla = (ev) => { if (ev.target.closest?.('input,button,dialog')) return; if (ev.code === 'ArrowRight') ctx.vai(`animal/${viz(1).id}`); if (ev.code === 'ArrowLeft') ctx.vai(`animal/${viz(-1).id}`); }; addEventListener('keydown', tecla);
    return { titulo: e.curto, mundo: m, mede: () => { if (!palco.voo && !guarda) m.foco(m.onde, 0); }, fecha: () => { removeEventListener('keydown', tecla); palco.canvas.removeEventListener('pointerdown', toca0); palco.canvas.removeEventListener('pointerup', toca1); } };
}
