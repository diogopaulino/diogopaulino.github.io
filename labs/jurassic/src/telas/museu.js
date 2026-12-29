import * as THREE from 'three';
import { h } from '../ui.js';
import { PECAS, br } from '../dados.js';
import { Vitrine, peca } from '../vitrine.js';

export async function abre(ctx, [id = 'duelo']) {
    const { palco } = ctx, s = palco.scene, v = new Vitrine(s); palco.piso = .004; palco.orbita.autoRotateSpeed = .5; let vez = 0, atual;
    const info = h('div.aba'), lista = h('div.pecas', PECAS.map((p) => h('button', { type: 'button', onclick: () => mostra(p) }, h('img', { src: `assets/cards/f-${p.id}.webp`, alt: '', width: 240, height: 180, loading: 'lazy' }), h('span', p.nome))));
    const enq = () => { const d = v.obj.userData.dim, R = Math.hypot(d.x, d.z) / 2; palco.enquadra(new THREE.Vector3(0, d.y * .5, 0), R * 1.12, Math.max(d.y * .62, R * .4), atual.id === 'duelo' ? 1.2 : .7, d.y < R * .5 ? .8 : .14); };
    async function mostra(p) {
        const eu = ++vez, r = await ctx.espera(peca(p.id)); if (eu !== vez || palco.scene !== s) return;
        atual = p; if (v.obj) { const velho = v.obj; v.tira(); velho.traverse((o) => o.material?.dispose?.()); } const d = v.poe(r), m = Math.max(d.x, d.y, d.z); palco.cam.near = m * .01; palco.cam.far = m * 40; enq(); palco.orbita.autoRotate = !ctx.reduzido;
        info.replaceChildren(h('p.olho', p.era), h('h2', p.nome), h('p.guia', p.texto), h('p.nota', `Maior medida: ${m >= 1 ? `${br(m, 1)} m` : `${br(m * 100, 1)} cm`}. Arraste para girar e aproxime para ver a textura.`));
        [...lista.children].forEach((b, i) => b.setAttribute('aria-pressed', PECAS[i] === p)); history.replaceState(null, '', `#/museu/${p.id}`);
    }
    await mostra(PECAS.find((p) => p.id === id) || PECAS[0]); ctx.painel(h('div.ficha', info, h('h3', 'Acervo digitalizado'), lista), 'Museu'); enq();
    return { titulo: 'Museu', mede: () => v.obj && enq() };
}
