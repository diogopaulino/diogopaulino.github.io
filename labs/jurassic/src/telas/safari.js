import * as THREE from 'three';
import { h, icone, regua } from '../ui.js';
import { porId } from '../dados.js';
import { Mundo } from '../mundo.js';
import { limita, renderer } from '../motor.js';
import { som } from '../som.js';

/**
 * Safári fotográfico. Cada foto vale até 100 pontos:
 * tamanho no quadro 35 (ideal: animal ocupando 45% a 85%), centro 20, ângulo 20 (três quartos de frente é o melhor), momento 25 (boca aberta, olhar para a câmera ou passada no ar).
 */
const TRILHA = [['triceratops', 'O pastor de chifres'], ['stegosaurus', 'Placas ao sol'], ['carnotaurus', 'O corredor do semiárido'], ['ankylosaurus', 'Armadura ao entardecer'], ['sauroposeidon', 'O gigante do vale'], ['allosaurus', 'Olhos na floresta'], ['trex', 'O rei na neblina']];
const CH = 'jurassic.album'; const le = () => { try { return JSON.parse(localStorage.getItem(CH)) || []; } catch { return []; } }, grava = (a) => { for (let n = a.length; n > 0; n--) try { localStorage.setItem(CH, JSON.stringify(a.slice(0, n))); return; } catch { /* sem espaço: descarta a mais antiga */ } };
const estrelas = (p) => (p >= 70 ? 3 : p >= 50 ? 2 : p >= 25 ? 1 : 0);

export async function abre(ctx, [id = 'triceratops']) {
    const k = Math.max(0, TRILHA.findIndex((t) => t[0] === id)); id = TRILHA[k][0]; const { palco } = ctx, s = palco.scene, e = porId[id], m = await new Mundo(palco).abre(id, e); if (!m) return null;
    const an = m.an, L = an.comp, R = L * 1.05; m.solta = true; palco.orbita.enabled = false; m.andando = true; palco.piso = -9;
    const olho = new THREE.Vector3(R * 1.05, Math.min(1.65, an.alt * 1.2 + .4), -R * .25); if (id === 'sauroposeidon') olho.set(R * .9, 1.65, -R * .8); let Z0 = limita(2 * Math.atan(.6 / (innerWidth < 900 && innerHeight > innerWidth ? innerWidth / innerHeight : 1.6)) * 57.3, 46, 88), mira = { y: 0, p: .05, fov: Z0, z: Z0 }; let auto = true, parado = 0, medidor = .1, tempo = 2, cabe = false, flash = 0;
    const pr = new THREE.Vector3(); const centra = () => { pr.copy(m.ponto('corpo')).sub(olho); mira.y = Math.atan2(pr.x, pr.z); mira.p = Math.atan2(pr.y, Math.hypot(pr.x, pr.z)); }; centra();
    const c = palco.canvas, dedos = new Map(); let dist0 = 0, z0 = 0;
    const baixo = (ev) => { dedos.set(ev.pointerId, [ev.clientX, ev.clientY]); c.setPointerCapture?.(ev.pointerId); auto = false; parado = 0; dica.hidden = true; if (dedos.size === 2) { const [a, b] = [...dedos.values()]; dist0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = mira.z; } };
    const move = (ev) => { const d = dedos.get(ev.pointerId); if (!d) return; if (dedos.size === 1) { const f = THREE.MathUtils.degToRad(mira.fov) / c.clientHeight; mira.y += (ev.clientX - d[0]) * f; mira.p = limita(mira.p + (ev.clientY - d[1]) * f, -.7, 1.2); parado = 0; } dedos.set(ev.pointerId, [ev.clientX, ev.clientY]); if (dedos.size === 2) { const [a, b] = [...dedos.values()]; zoom(z0 * dist0 / Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), 1)); } };
    const cima = (ev) => dedos.delete(ev.pointerId), roda = (ev) => { ev.preventDefault(); zoom(mira.z * Math.exp(ev.deltaY * .0012)); };
    const zr = regua('Zoom', { min: 1, max: 7, passo: .1, valor: 1, fmt: (v) => `${(+v).toFixed(1).replace('.', ',')}×`, muda: (v) => { mira.z = Z0 / v; } }); const zoom = (f) => { mira.z = limita(f, Z0 / 7, Z0); zr.poe(Z0 / mira.z); };
    const teclas = (ev) => { if (ev.target.closest?.('input,dialog,a')) return; const d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.code]; if (d) { ev.preventDefault(); auto = false; parado = 0; mira.y += d[0] * mira.fov * .0012; mira.p = limita(mira.p + d[1] * mira.fov * .0012, -.7, 1.2); } if (ev.code === 'Space' && !ev.target.closest?.('button')) { ev.preventDefault(); clica(); } };
    c.addEventListener('pointerdown', baixo); c.addEventListener('pointermove', move); c.addEventListener('pointerup', cima); c.addEventListener('pointercancel', cima); c.addEventListener('wheel', roda, { passive: false }); addEventListener('keydown', teclas);

    /** Caixa do animal em coordenadas do visor (-1 a 1), medida pelos ossos. */
    function caixa() {
        const q = new THREE.Vector3(), c0 = c.getBoundingClientRect(), r0 = quadro.getBoundingClientRect(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9, frente = 0; palco.cam.updateMatrixWorld(); an.g.updateMatrixWorld(true);
        for (const [n, o] of Object.entries(an.ossos)) { if (/^(uparm|fore|hand)/.test(n)) continue; o.getWorldPosition(q).project(palco.cam); if (q.z > 1) continue; frente++; q.x = ((q.x + 1) / 2 * c0.width + c0.left - r0.left) / r0.width * 2 - 1; q.y = 1 - ((1 - q.y) / 2 * c0.height + c0.top - r0.top) / r0.height * 2; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
        return { x0, x1, y0, y1, frente };
    }
    function nota() {
        const { x0, x1, y0, y1, frente } = caixa(); if (!frente || x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) return { t: 0, frase: 'O animal ficou fora do quadro.' };
        const tam = Math.max((x1 - x0) / 2, (y1 - y0) / 2), corte = Math.max(0, -1 - x0, x1 - 1, -1 - y0, y1 - 1), T = 35 * limita(tam < .45 ? tam / .45 : tam > .92 ? 1 - (tam - .92) * .8 : 1, 0, 1) * (1 - limita(corte, 0, .7)), C = 20 * limita(1.15 - Math.hypot((x0 + x1) / 2, (y0 + y1) / 2) * 1.2, 0, 1);
        const l = an.g.worldToLocal(palco.cam.position.clone()), a = Math.abs(Math.atan2(l.x, l.z)), A = 20 * limita(1 - Math.abs(a - .8) / 2, 0, 1), olha = Math.abs(Math.atan2(l.x, l.z) - an.olhar.x) < .45, M = Math.min(25, an.boca * 20 + (olha ? 12 : 0) + (an.membros.some((x) => !x.pisa) ? 6 : 0)), t = Math.round(T + C + A + M);
        return { t, frase: t >= 70 ? 'Foto de capa.' : T < 18 ? (tam < .35 ? 'Muito longe: use o zoom.' : 'O animal ficou cortado.') : C < 9 ? 'Centralize melhor o animal.' : A < 9 ? 'Espere ele virar de frente.' : M < 9 ? 'Espere o momento: um rugido ou o olhar.' : 'Boa foto.' };
    }
    function clica() {
        if (flash > 0) return; som.obturador(); renderer.render(s, palco.cam); const n = nota(), w = 720, ht = 480, k2 = document.createElement('canvas'); k2.width = w; k2.height = ht; const S0 = renderer.domElement, c0 = c.getBoundingClientRect(), r0 = quadro.getBoundingClientRect(), e0 = S0.width / c0.width; k2.getContext('2d').drawImage(S0, (r0.left - c0.left) * e0, (r0.top - c0.top) * e0, r0.width * e0, r0.height * e0, 0, 0, w, ht); flash = 1; veu.classList.remove('dispara'); void veu.offsetWidth; veu.classList.add('dispara');
        const f = { id, t: n.t, src: k2.toDataURL('image/jpeg', .78), d: Date.now() }, al = [f, ...le()].slice(0, 12); grava(al); const px = TRILHA[k + 1]; fala.replaceChildren(h('img', { src: f.src, alt: '', width: 180, height: 120 }), h('div', h('b', `${n.t} pontos`), h('span.estrelas', { 'aria-label': `${estrelas(n.t)} de 3 estrelas` }, '★'.repeat(estrelas(n.t)) + '☆'.repeat(3 - estrelas(n.t))), h('span', n.frase)), n.t >= 30 && h('a.primario', { href: `#/safari/${(px || TRILHA[0])[0]}` }, px ? `Próximo: ${porId[px[0]].curto}` : 'Recomeçar a trilha')); fala.hidden = false; clearTimeout(fala.t); fala.t = setTimeout(() => { fala.hidden = true; }, 9000); album();
    }
    const quadro = h('i'), veu = h('div.visor', { 'aria-hidden': 'true' }, quadro), fala = h('div.revelada', { role: 'status', hidden: true }), dica = h('p.dica', matchMedia('(pointer: coarse)').matches ? 'A mira segue o animal. Fotografe quando o botão ficar verde.' : 'A mira segue o animal. Fotografe quando o botão ficar verde (barra de espaço).');
    const obt = h('button.obturador', { type: 'button', 'aria-label': 'Fotografar', onclick: clica }, icone('camera', 26)), alb = h('div.album'), prox = h('div.trilha');
    function album() {
        const a = le(), mel = Object.fromEntries(TRILHA.map(([t]) => [t, Math.max(0, ...a.filter((x) => x.id === t).map((x) => x.t))]));
        alb.replaceChildren(...(a.length ? a.map((x) => h('figure', h('button', { type: 'button', 'aria-label': `Abrir foto de ${porId[x.id].curto}`, onclick: () => amplia(x) }, h('img', { src: x.src, alt: `Foto de ${porId[x.id].curto}`, width: 180, height: 120, loading: 'lazy' })), h('figcaption', `${porId[x.id].curto} · ${x.t}`))) : [h('p.nota', 'Suas fotos ficam guardadas só neste aparelho.')]));
        prox.replaceChildren(...TRILHA.map(([t, n], i) => h('a', { href: `#/safari/${t}`, 'aria-current': t === id }, h('i', String(i + 1)), h('b', porId[t].curto), h('span', n), h('em', { 'aria-label': `${estrelas(mel[t])} de 3 estrelas` }, '★'.repeat(estrelas(mel[t])) + '☆'.repeat(3 - estrelas(mel[t]))))));
    }
    function amplia(x) { const d = h('dialog.luz', { 'aria-label': 'Foto do safári' }, h('img', { src: x.src, alt: `Foto de ${porId[x.id].curto}`, width: 720, height: 480 }), h('p', `${porId[x.id].curto} · ${x.t} pontos`), h('div.luz-acoes', h('a.primario', { href: x.src, download: `safari-${x.id}.jpg` }, 'Baixar'), h('button', { type: 'button', 'aria-label': 'Fechar', onclick: () => d.close() }, icone('fecha')))); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); }
    album(); ctx.acoes(veu, dica, fala, h('div.palco-base', h('div.camera', zr, obt)));
    ctx.painel(h('div.ficha', h('p.olho', 'Safári fotográfico'), h('h2', TRILHA[k][1]), h('p.guia', `Você está a poucos metros de um ${e.curto}. A mira o acompanha sozinha: toque no botão quando ele ficar verde e leve três estrelas.`), h('h3', 'Trilha'), prox, h('h3', 'Seu álbum'), alb, h('p.nota', 'Pontuação: tamanho no quadro 35, momento 25, centro 20 e ângulo 20. Rugido, olhar para você e passo no ar contam como momento.')), 'Safári');
    if (innerWidth < 900) ctx.painelFecha();
    palco.quadros.add((dt) => {
        flash -= dt * 1.4; tempo -= dt; if (tempo < 0) { const x = Math.random(); if (x < .45) { an.ruge(.9); som.voz(e.massa, 'cinema'); tempo = 3.5 + Math.random() * 2.5; } else if (x < .75) { m.andando = !m.andando; tempo = 2.5 + Math.random() * 2; } else { an.morde(); tempo = 3 + Math.random() * 2; } }
        parado += dt; if (!auto && parado > 3.5 && !dedos.size) auto = true; if (auto) { const y0 = mira.y, p0 = mira.p; centra(); const q = Math.min(1, dt * 2.2); mira.y = y0 + Math.atan2(Math.sin(mira.y - y0), Math.cos(mira.y - y0)) * q; mira.p = p0 + (mira.p - p0) * q; } medidor -= dt; if (medidor < 0) { if (!cabe) { cabe = true; const b = caixa(), m2 = Math.max(Math.abs(b.x0), Math.abs(b.x1), Math.abs(b.y0), Math.abs(b.y1)); if (b.frente && m2 < 9) { Z0 = limita(Math.atan(Math.tan(Z0 / 114.6) * m2 / .84) * 114.6, 24, 96); mira.fov = mira.z = Z0; } } medidor = .15; const { t } = nota(); obt.style.setProperty('--n', `${t}%`); obt.classList.toggle('boa', t >= 70); veu.classList.toggle('boa', t >= 70); } mira.fov += (mira.z - mira.fov) * Math.min(1, dt * 7); const cam = palco.cam, b = Math.sin(performance.now() * .0011) * .0012, b2 = Math.cos(performance.now() * .0008) * .0012; cam.fov = mira.fov; cam.position.copy(olho); cam.up.set(0, 1, 0); const y = mira.y + b, p = mira.p + b2; cam.lookAt(olho.x + Math.sin(y) * Math.cos(p), olho.y + Math.sin(p), olho.z + Math.cos(y) * Math.cos(p)); cam.updateProjectionMatrix();
    });
    return { titulo: 'Safári', clica, nota, fecha: () => { c.removeEventListener('pointerdown', baixo); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', cima); c.removeEventListener('pointercancel', cima); c.removeEventListener('wheel', roda); removeEventListener('keydown', teclas); } };
}
