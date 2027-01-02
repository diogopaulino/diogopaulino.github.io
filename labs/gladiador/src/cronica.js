/** Gladiador · crônica de Roma: mapa por ano e álbum de curiosidades. Dados em historia-roma.js. */
import { html } from './folha.js';
import { ano, CURIOSIDADES, era, ERAS, EVENTOS, governo, PROVINCIAS, sobRoma } from './historia-roma.js';
import { ALTO, LARGO, projeta, RIOS, TERRA } from './mapa-roma.js';
import { progresso } from './progresso.js';

const caminho = (p, fecha) => p.map((q, i) => `${i ? 'L' : 'M'}${projeta(q).map(v => v.toFixed(1)).join(' ')}`).join('') + (fecha ? 'Z' : '');
const seta = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export function criaCronica({ folha, vidaDeCesar }) {
    let i = 0;
    let passeio = 0;
    const calmo = matchMedia('(prefers-reduced-motion: reduce)');

    /* ---- linha do tempo */
    function linha(corpo) {
        corpo.innerHTML = `
            <div class="mapa">
                <svg viewBox="0 0 ${LARGO} ${ALTO}" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="mapaDiz">
                    <title id="mapaDiz"></title>
                    <defs><clipPath id="terraCorte"><path d="${TERRA}"/></clipPath>
                        <filter id="papel" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".028 .036" numOctaves="5" seed="11"/><feDiffuseLighting lighting-color="#fff" surfaceScale="2.6" diffuseConstant="1"><feDistantLight azimuth="225" elevation="52"/></feDiffuseLighting></filter></defs>
                    <path class="costa" d="${TERRA}"/>
                    <path class="terra" d="${TERRA}"/>
                    <rect class="papel" width="${LARGO}" height="${ALTO}" filter="url(#papel)" clip-path="url(#terraCorte)"/>
                </svg>
                <svg viewBox="0 0 ${LARGO} ${ALTO}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                    <defs><filter id="fronteira" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="17" xChannelSelector="R" yChannelSelector="G"/></filter></defs>
                    <g clip-path="url(#terraCorte)"><g class="provs" filter="url(#fronteira)">
                        ${PROVINCIAS.map((p, k) => `<path class="prov" data-k="${k}" d="${caminho(p.p, true)}"/>`).join('')}</g>
                        ${RIOS.map(r => `<path class="rio" d="${caminho(r)}"/>`).join('')}
                    </g>
                    <path class="contorno" d="${TERRA}"/>
                </svg>
                <svg viewBox="0 0 ${LARGO} ${ALTO}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                    <g id="marco"><circle class="onda" r="9"/><circle r="5"/><text y="-14" text-anchor="middle"></text></g>
                </svg>
            </div>
            <div class="eraFicha">
                <p class="anoG"></p><p class="gov"></p>
                <h3></h3><p class="conta" aria-live="polite"></p>
                <button type="button" class="secundario" data-cesar hidden>Viver a vida de César</button>
            </div>
            <div class="regua">
                <button type="button" data-passo="-1" aria-label="Acontecimento anterior">${seta('M14.5 5.5 8 12l6.5 6.5')}</button>
                <div><input id="anoRegua" type="range" min="0" max="${EVENTOS.length - 1}" step="1" aria-label="Linha do tempo de Roma">
                <p class="eras">${ERAS.map(e => `<button type="button" data-era="${e.de}">${e.nome}</button>`).join('')}</p></div>
                <button type="button" data-passo="1" aria-label="Próximo acontecimento">${seta('M9.5 5.5 16 12l-6.5 6.5')}</button>
                <button type="button" data-passeia aria-pressed="false" aria-label="Passar sozinho">${seta('M8 5.5v13L18.5 12z')}</button>
            </div>`;
        vai(i, corpo);
    }
    function vai(k, corpo) {
        i = Math.max(0, Math.min(EVENTOS.length - 1, k));
        const e = EVENTOS[i];
        const g = governo(e.a);
        const poe = (s, t) => { corpo.querySelector(s).textContent = t; };
        poe('.anoG', ano(e.a));
        poe('.gov', g[2] ? `${g[1]}, ${g[2]}` : g[1]);
        poe('.eraFicha h3', e.t);
        poe('.conta', e.x);
        corpo.querySelector('[data-cesar]').hidden = !e.c;
        const regua = corpo.querySelector('#anoRegua');
        regua.value = i;
        regua.setAttribute('aria-valuetext', `${ano(e.a)}: ${e.t}`);
        let n = 0;
        for (const p of corpo.querySelectorAll('.prov')) {
            const sim = sobRoma(PROVINCIAS[p.dataset.k], e.a);
            n += sim;
            p.classList.toggle('roma', sim);
            p.classList.toggle('oriente', sim && e.a >= 476);
        }
        poe('#mapaDiz', `Mapa do Mediterrâneo em ${ano(e.a)}: ${n} de ${PROVINCIAS.length} regiões sob governo romano`);
        const m = corpo.querySelector('#marco');
        m.setAttribute('transform', `translate(${projeta(e.l).map(v => v.toFixed(1)).join(' ')})`);
        m.querySelector('text').textContent = e.l[2];
        const atual = era(e.a).de;
        for (const b of corpo.querySelectorAll('[data-era]')) b.setAttribute('aria-pressed', String(Number(b.dataset.era) === atual));
    }
    function para() {
        clearInterval(passeio);
        passeio = 0;
        document.querySelector('[data-passeia]')?.setAttribute('aria-pressed', 'false');
    }

    /* ---- álbum */
    function album(corpo) {
        const { curiosidades } = progresso();
        const grupos = [...new Set(CURIOSIDADES.map(c => c.g))];
        const ficha = c => curiosidades.includes(c.id) ? `<li><h4>${html(c.t)}</h4><p>${html(c.x)}</p></li>` : `<li class="fechada"><h4>${html(c.t)}</h4></li>`;
        corpo.innerHTML = `<p class="conta">${curiosidades.length} de ${CURIOSIDADES.length} descobertas. Lutas novas vencidas, jogos do dia e legados de César revelam as outras.</p>
            ${grupos.map(g => `<section><h3>${g}</h3><ul class="album">${CURIOSIDADES.filter(c => c.g === g).map(ficha).join('')}</ul></section>`).join('')}`;
    }

    const bolsa = () => { document.getElementById('bolsa').textContent = `${progresso().denarios.toLocaleString('pt-BR')} denários`; };

    function toca(b, corpo) {
        const s = b.dataset;
        if (b.id === 'anoRegua') { para(); vai(Number(b.value), corpo); }
        else if (s.passo) { para(); vai(i + Number(s.passo), corpo); }
        else if (s.era) { para(); vai(EVENTOS.findIndex(e => e.a >= Number(s.era)), corpo); }
        else if (s.passeia !== undefined) {
            if (passeio) { para(); return; }
            b.setAttribute('aria-pressed', 'true');
            if (i === EVENTOS.length - 1) vai(0, corpo);
            passeio = setInterval(() => { if (i >= EVENTOS.length - 1) para(); else vai(i + 1, corpo); }, calmo.matches ? 9000 : 6500);
        } else if (s.cesar !== undefined) vidaDeCesar();
    }
    const vista = {
        titulo: 'História de Roma', abas: [['linha', 'Linha do tempo'], ['album', 'Curiosidades']],
        desenha(aba, corpo) {
            bolsa();
            ({ linha, album })[aba](corpo);
        },
        toca, solta: para
    };
    return { abre: aba => folha.abre(vista, aba) };
}
