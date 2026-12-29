import { h } from '../ui.js';
import { MODELOS } from '../creditos.js';
import { ESPECIES, PECAS } from '../dados.js';

const LIC = { CC0: 'https://creativecommons.org/publicdomain/zero/1.0/deed.pt-br', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/deed.pt-br' }, link = (u, t) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t);
const FONTES = [
    ['Nanotyrannus é uma espécie válida', 'Zanno e Napoli, Nature, 2025', 'https://doi.org/10.1038/s41586-025-09801-6'], ['Dinossauros terópodes tinham lábios', 'Cullen e colegas, Science, 2023', 'https://doi.org/10.1126/science.abo7877'], ['Limite de velocidade do T. rex', 'Sellers e colegas, PeerJ, 2017', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5518979/'], ['Tempo de incubação dos ovos', 'Erickson e colegas, PNAS, 2017', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5255600'],
    ['Ângulo do impacto de Chicxulub', 'Collins e colegas, Nature Communications, 2020', 'https://doi.org/10.1038/s41467-020-15269-x'], ['Queda de temperatura depois do impacto', 'Brugger e colegas, 2017', 'https://ui.adsabs.harvard.edu/abs/2017GeoRL..44..419B/abstract'], ['Poeira fina e escuridão', 'Senel e colegas, Nature Geoscience, 2023', 'https://www.nature.com/articles/s41561-023-01290-4'], ['Tsunami do impacto', 'Range e colegas, 2022', 'https://physicstoday.aip.org/quick-study/the-tsunami-triggered-by-the-chicxulub-impact'],
];
const nome = (m) => (m.t === 'animal' ? ESPECIES.find((e) => e.id === m.id).curto : PECAS.find((p) => p.id === m.id)?.nome || { ninho: 'Ninho', embriao: 'Embrião' }[m.id]);

export async function abre(ctx) {
    const lista = (t) => h('ul.creditos', MODELOS.filter((m) => m.t === t).map((m) => h('li', h('b', nome(m)), h('span', link(m.url, m.nome), ` · ${m.autor} · `, link(LIC[m.lic], m.lic)))));
    ctx.folha(h('div.pagina.estreita', h('div.capa', h('p.olho', 'Créditos'), h('h2', 'O que é real e o que é reconstrução'), h('p.guia', 'Fotos de fósseis e peças do museu são registros de objetos reais. Os animais vivos são esculturas digitais de artistas, com cores e pele imaginadas por eles. Movimento, músculos e sons foram criados para este app.')),
        h('h3', 'Animais'), h('p.nota', 'As esculturas foram adaptadas: escala, proporções segundo os fósseis, redução de malha, texturas regravadas, esqueleto e animação próprios.'), lista('animal'), h('h3', 'Museu, berçário e cenas'), lista('peca'), h('h3', 'Fotos de fósseis'), h('p.nota', 'Vêm de coleções científicas publicadas no ', link('https://www.gbif.org/', 'GBIF'), '. Peça, museu, licença e registro aparecem junto de cada foto.'),
        h('h3', 'Cenários, texturas e mapas'), h('ul.creditos', h('li', h('b', 'Cenários, solos e plantas'), h('span', link('https://polyhaven.com/', 'Poly Haven'), ' · ', link(LIC.CC0, 'CC0'))), h('li', h('b', 'Continentes antigos'), h('span', 'Modelo PALEOMAP, de C. R. Scotese, via ', link('https://gwsdoc.gplates.org/', 'GPlates Web Service'), ' · ', link(LIC['CC BY 4.0'], 'CC BY'))), h('li', h('b', 'Ilha'), h('span', 'Relevo da costa do Kauai, no Havaí: ', link('https://www.usgs.gov/3d-elevation-program', 'USGS 3DEP'), ', domínio público. Mata, mar e voo criados para este app.'))), h('h3', 'Estudos consultados'), h('ul.creditos', FONTES.map(([a, b, u]) => h('li', h('b', a), h('span', link(u, b))))),
        h('p.nota', 'Projeto de fã, educativo e sem fins comerciais. Nenhuma marca, personagem, cena ou música de filme é usada.')));
    return { titulo: 'Créditos' };
}
