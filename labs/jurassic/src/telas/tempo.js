import * as THREE from 'three';
import { h, icone, regua } from '../ui.js';
import { MARCOS, ESPECIES, br } from '../dados.js';
import { Terra, naEsfera } from '../terra.js';
import { som } from '../som.js';

/** O globo mostra a posição dos continentes no modelo PALEOMAP; o relevo é ilustrativo. */
export async function abre(ctx, [ini]) {
    const { palco } = ctx, terra = await new Terra(palco.scene, new THREE.Vector3(.95, .38, .32)).carrega(true); som.ambiente('espaco');
    let ma = +ini || 252, alvo = ma, toca = false; const giro = { v: 0 };
    palco.cam.near = .01; palco.cam.far = 900; palco.piso = -9; palco.orbita.minPolarAngle = .4; palco.orbita.maxPolarAngle = 2.6;
    const enq = () => palco.enquadra(new THREE.Vector3(0, 0, 0), 1.22, 1.16, Math.PI / 2 + .35, .22);
    enq(); terra.idade(ma);
    const POS = { trex: [48, -80], stegosaurus: [35, -60], spinosaurus: [15, 5], tylosaurus: [42, -72], sauroposeidon: [38, -62], dilophosaurus: [15, -50], ophthalmosaurus: [40, 8] };
    const num = h('b.anos'), era = h('span.era'), titulo = h('h2'), texto = h('p.guia'), elo = h('div'), quem = h('div.viventes');
    const fita = h('div.eras', { 'aria-hidden': 'true' }, [['Triássico', 252, 201, '#8c4f6d'], ['Jurássico', 201, 145, '#3d7f8f'], ['Cretáceo', 145, 66, '#7d9147'], ['Cenozoico', 66, 0, '#c79a3f']].map(([n, a, b, c]) => h('span', { style: { flex: a - b, '--c': c } }, n)));
    const r = regua('Milhões de anos atrás', { min: 0, max: 252, valor: 252 - ma, fmt: (v) => br(252 - v), muda: (v) => { toca = false; pt(); alvo = 252 - v; ma = alvo; pinta(); } });
    const lista = h('ol.marcos', MARCOS.map((m) => h('li', h('button', { type: 'button', onclick: () => { toca = false; pt(); alvo = m.ma; som.toque(); } }, h('small', m.ma ? `${m.ma} mi` : 'hoje'), m.t))));
    const play = h('button.primario', { type: 'button', onclick: () => { toca = !toca; if (toca && ma < 1) { ma = 252; } pt(); } }), pt = () => play.replaceChildren(icone(toca ? 'pausa' : 'toca'), toca ? 'Pausar' : 'Viajar no tempo'); pt();
    let ult = -1, uq = '';
    function pinta() {
        num.textContent = ma < .5 ? 'Hoje' : br(Math.round(ma)); era.textContent = (ma < .5 ? '' : 'milhões de anos atrás · ') + (ma > 201 ? 'Triássico' : ma > 145 ? 'Jurássico' : ma > 66 ? 'Cretáceo' : ma > 23 ? 'Paleógeno' : ma > 2.6 ? 'Neógeno' : 'Quaternário');
        let i = 0; MARCOS.forEach((m, k) => { if (ma <= m.ma + .5) i = k; });
        if (i !== ult) { ult = i; const m = MARCOS[i]; titulo.textContent = m.t; texto.textContent = m.x; elo.replaceChildren(m.id ? h('a.primario', { href: `#/animal/${m.id}` }, `Ver ${ESPECIES.find((e) => e.id === m.id).curto}`) : m.rota ? h('a.primario', { href: `#/${m.rota}` }, 'Simular o impacto') : ''); [...lista.children].forEach((l, k) => l.firstChild.setAttribute('aria-current', k === i)); const b = lista.children[i]; lista.scrollTo?.({ left: b.offsetLeft - 60, behavior: 'smooth' }); const p = POS[m.id]; if (p) giro.alvo = p[1]; }
        const v = ESPECIES.filter((e) => ma <= e.ma[0] + 1.5 && ma >= e.ma[1] - 1.5), kq = v.map((e) => e.id).join(); if (kq !== uq) { uq = kq; quem.replaceChildren(...(v.length ? [h('h3', 'Vivos nesta época'), h('div.mini', v.map((e) => h('a', { href: `#/animal/${e.id}` }, h('img', { src: `assets/cards/${e.id}.webp`, alt: '', width: 120, height: 90, loading: 'lazy' }), e.curto)))] : [])); }
        r.poe(252 - ma); terra.idade(ma);
    }
    pinta(); ctx.painel(h('div.ficha', h('div.relogio', num, era), titulo, texto, elo, quem, h('h3', 'Marcos'), lista, h('p.nota', 'Continentes: modelo PALEOMAP (Scotese), via GPlates. Vegetação, relevo e nuvens são ilustrativos.')), 'Linha do tempo');
    ctx.acoes(h('div.palco-base.larga', h('div.tempo-barra', fita, r), play)); enq();
    palco.quadros.add((dt) => { terra.quadro(dt); if (!ctx.reduzido) terra.g.rotation.y += dt * .025; if (toca) { ma = Math.max(0, ma - dt * 9); alvo = ma; if (!ma) { toca = false; pt(); } pinta(); } else if (Math.abs(alvo - ma) > .05) { const d = alvo - ma; ma += Math.sign(d) * Math.min(Math.abs(d), Math.max(Math.abs(d) * 2.4, 6) * dt); pinta(); } });
    return { titulo: 'Linha do tempo', mede: enq };
}
