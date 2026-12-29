import { h, icone } from '../ui.js';

/** Experiências fora da ficha dos animais, na ordem em que aparecem na página e no atalho "próxima". */
export const DESCOBERTAS = [
    ['bercario', 'Berçário', 'Choque um ovo e veja o filhote nascer', 'ovo'],
    ['pegadas', 'Pegadas', 'Descubra a velocidade pela marca na lama', 'pegada'],
    ['museu', 'Museu', 'Gire fósseis de verdade, digitalizados em 3D', 'museu'],
    ['tempo', 'Linha do tempo', 'Veja os continentes se moverem por 252 milhões de anos', 'tempo'],
    ['impacto', 'O impacto', 'Solte o asteroide que acabou com os dinossauros', 'impacto'],
];

/** Volta para esta página e segue para a próxima experiência. */
export function passagem(r) {
    const i = DESCOBERTAS.findIndex((d) => d[0] === r); if (i < 0) return null; const [p, n] = DESCOBERTAS[(i + 1) % DESCOBERTAS.length];
    return h('div.passa.larga', h('a', { href: '#/descobrir' }, icone('ant', 18), 'Descobrir'), h('a', { href: `#/${p}`, 'aria-label': `Próxima: ${n}` }, n, icone('prox', 18)));
}

export async function abre(ctx) {
    ctx.folha(h('div.pagina', h('div.capa', h('p.olho', 'Descobrir'), h('h2', 'Mexa, teste e veja o que acontece'), h('p.guia', 'Cinco experiências rápidas. Comece por qualquer uma.')),
        h('div.portas', DESCOBERTAS.map(([r, n, t, ic]) => h('a.porta', { href: `#/${r}` }, h('img', { src: `assets/cards/d-${r}.webp`, alt: '', width: 960, height: 600, loading: 'lazy' }), h('span', h('i', icone(ic, 22)), h('b', n), h('small', t)))))));
    return { titulo: 'Descobrir' };
}
