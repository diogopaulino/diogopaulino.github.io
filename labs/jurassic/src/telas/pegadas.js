import * as THREE from 'three';
import { h, regua, dado } from '../ui.js';
import { porId, br } from '../dados.js';
import { Animal, velocidadeDe } from '../animal.js';
import { FICHAS } from '../fichas.js';
import { Cenario } from '../cenario.js';
import { textura, renderer } from '../motor.js';
import { som } from '../som.js';

const QUEM = { trex: 6, triceratops: 4.5, velociraptor: 6, sauroposeidon: 3, carnotaurus: 8, stegosaurus: 2.6 };
/** Solas em coordenadas relativas ao comprimento do pé: cápsulas [x0, y0, x1, y1, raio], com y para a frente. */
const SOLA = {
    tres: [[0, -.30, 0, .02, .15], [0, .02, 0, .52, .075], [-.05, -.02, -.33, .30, .068], [.05, -.02, .33, .30, .068], [0, .52, 0, .60, .02], [-.33, .30, -.38, .37, .02], [.33, .30, .38, .37, .02]],
    dois: [[0, -.30, 0, .02, .12], [.08, .02, .14, .50, .07], [-.08, .02, -.16, .42, .065], [.14, .5, .15, .6, .018], [-.16, .42, -.18, .52, .018], [-.14, -.06, -.2, .02, .03]],
    redonda: [[0, -.16, 0, .08, .32], [-.22, .28, -.24, .36, .085], [0, .34, 0, .43, .09], [.22, .28, .24, .36, .085]],
};
const TIPO = { velociraptor: 'dois', triceratops: 'redonda', sauroposeidon: 'redonda', stegosaurus: 'redonda' };

/** Carimbo de profundidade: 128 é o chão, menos que isso afunda, mais é a borda de lama empurrada. */
function carimbo(tipo, n = 256) {
    const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), F = SOLA[tipo];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = (i / n - .5) * 1.7, y = (.5 - j / n) * 1.7; let d = 9;
        for (const [a, b, e, f, r] of F) { const ux = e - a, uy = f - b, k = Math.max(0, Math.min(1, ((x - a) * ux + (y - b) * uy) / (ux * ux + uy * uy + 1e-9))), q = Math.hypot(x - a - ux * k, y - b - uy * k) - r, w = .09, m = Math.max(w - Math.abs(d - q), 0) / w; d = Math.min(d, q) - m * m * w * .25; }
        d += Math.sin(x * 31 + y * 17) * .004 + Math.sin(x * 13 - y * 41) * .004; const dentro = 1 - Math.min(1, Math.max(0, (d + .085) / .115)), borda = Math.exp(-(((d - .07) / .055) ** 2)) * .42, o = (j * n + i) * 4, v = dentro > .02 ? 26 : 255;
        im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255 * (dentro > .02 ? dentro * .96 : borda);
    }
    g.putImageData(im, 0, 0); return c;
}

export async function abre(ctx, [id = 'trex']) {
    if (!QUEM[id]) id = 'trex'; const { palco } = ctx, s = palco.scene, e = porId[id], f = FICHAS[id], an = new Animal(id, f), cen = new Cenario(s);
    const [cor, rel, orm] = await Promise.all([textura('tex/lodo-cor.jpg', { cor: true, repete: true }), textura('tex/lodo-relevo.jpg', { repete: true }), textura('tex/lodo-orm.jpg', { repete: true }), an.carrega(), cen.usa('charco', { h: 3.4, alcance: 6 })]); if (palco.scene !== s) return null;
    cen.alcance(an.comp * .85); cen.chao.visible = false; s.add(an.g); som.ambiente('vento'); an.contatos.forEach((q) => { q.visible = false; });
    const hq = an.alt, TAM = Math.max(hq * 9, 4), N = 2048, tela = document.createElement('canvas'); tela.width = tela.height = N; const g = tela.getContext('2d', { alpha: false }); g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
    const alt = new THREE.CanvasTexture(tela); alt.wrapS = alt.wrapT = THREE.RepeatWrapping; alt.colorSpace = THREE.NoColorSpace; alt.anisotropy = 8; alt.flipY = false;
    const RD = hq * 4.2, geo = new THREE.PlaneGeometry(RD * 2, RD * 2, 240, 240).rotateX(-Math.PI / 2), mat = new THREE.MeshStandardMaterial({ map: cor, normalMap: rel, roughnessMap: orm, transparent: true, metalness: 0 }), fundo = hq * .06; mat.normalScale.setScalar(.55);
    mat.onBeforeCompile = (q) => {
        Object.assign(q.uniforms, { uAlt: { value: alt }, uTam: { value: TAM }, uF: { value: fundo }, uRD: { value: RD } });
        q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ; varying vec2 vL; uniform sampler2D uAlt; uniform float uTam, uF;')
            .replace('#include <uv_vertex>', `vec2 xz = (modelMatrix * vec4(position, 1.)).xz; vXZ = xz; vL = position.xz; vec2 uvM = xz / ${(hq * 1.9).toFixed(3)}; vMapUv = uvM; vNormalMapUv = uvM; vRoughnessMapUv = uvM;`)
            .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += (texture2D(uAlt, vXZ / uTam).r - .502) * 2. * uF;');
        q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ, vL; uniform sampler2D uAlt; uniform float uTam, uF, uRD; float al(vec2 p){ return (texture2D(uAlt, p / uTam).r - .502) * 2. * uF; }')
            .replace('#include <map_fragment>', '#include <map_fragment>\nfloat hh = al(vXZ), poca = 1. - smoothstep(-.80, -.62, hh / uF); diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vMapUv.yx * .31).rgb, .4) * vec3(1.08, .95, .84) * mix(.5, 1., smoothstep(-.8, .0, hh / uF)); diffuseColor.a *= 1. - smoothstep(.55, 1., length(vL) / uRD);')
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * .9, .16, poca);')
            .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e = uTam / 2048. * 2.2; vec3 gr = vec3(al(vXZ - vec2(e, 0.)) - al(vXZ + vec2(e, 0.)), 0., al(vXZ - vec2(0., e)) - al(vXZ + vec2(0., e))) / (2. * e); vec3 cima = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); normal = normalize(mix(normal + (viewMatrix * vec4(gr * .75, 0.)).xyz, cima, poca * .92)); }');
    };
    const chao = new THREE.Mesh(geo, mat); chao.receiveShadow = true; chao.renderOrder = 1; s.add(chao);
    const car = carimbo(TIPO[id] || 'tres'), pisadas = []; const pos = new THREE.Vector3(); let medida = 0;
    an.aoPisar = (m) => {
        som.passo(e.massa); const mao = m.dobra < 0, comp = Math.max(m.dedo * (TIPO[id] === 'redonda' ? 2 : 1.55), hq * .16) * (mao ? .72 : 1); an.raiz.localToWorld(pos.copy(m.pe)); pos.z += comp * .12;
        const px = N / TAM, L = comp * 1.7 * px, u = ((pos.x * px) % N + N) % N, v = ((pos.z * px) % N + N) % N, dir = m.o[0].name.endsWith('R') ? 1 : -1;
        for (const a of [0, N, -N]) for (const b of [0, N, -N]) { if (u + a < -L || u + a > N + L || v + b < -L || v + b > N + L) continue; g.save(); g.translate(u + a, v + b); g.scale(1, -1); g.rotate(dir * .09 + (Math.random() - .5) * .05); g.drawImage(car, -L / 2, -L / 2, L, L); g.restore(); }
        alt.needsUpdate = true; if (!mao) { pisadas.push({ x: pos.x, z: pos.z, lado: dir }); if (pisadas.length > 9) pisadas.shift(); const p = pisadas.at(-3); if (p && p.lado === dir) { medida = Math.hypot(p.x - pos.x, p.z - pos.z); mostra(); } }
    };
    const ap = QUEM[id], vel = regua('Velocidade', { min: .3, max: ap, passo: .1, valor: f.v, un: ' km/h', fmt: (v) => br(v * 3.6), muda: (v) => { an.velAlvo = v; som.toque(400 + v * 60, .02); } }); an.velAlvo = an.vel = f.v; an.peso = 1;
    const res = h('dl.dados'), conc = h('p.guia');
    function mostra() { const v = velocidadeDe(medida, hq), fr = v * v / (9.81 * hq); res.replaceChildren(dado('Passada medida', `${br(medida, 2)} m`), dado('Altura do quadril', `${br(hq, 2)} m`), dado('Velocidade calculada', `${br(v * 3.6, 1)} km/h`), dado('Passada ÷ quadril', br(medida / hq, 2))); conc.textContent = medida / hq < 2 ? 'Passada curta: ele andava.' : medida / hq < 2.9 ? 'Passada longa: trote ou marcha rápida.' : 'Passada muito longa: corrida.'; if (fr > .5 && e.massa > 4000) conc.textContent += ' Para um animal deste peso, os ossos provavelmente não aguentariam manter esse ritmo.'; }
    res.append(dado('Passada medida', 'aguarde…'));
    ctx.painel(h('div.ficha', h('h2', 'A lama conta a velocidade'), h('p.guia', 'Mude a velocidade e veja as pegadas se afastarem. É assim que a ciência descobre a pressa de um animal que ninguém viu correr.'), h('div.chips', Object.keys(QUEM).map((k) => h('a.chip', { href: `#/pegadas/${k}`, 'aria-current': k === id }, porId[k].curto))), vel, res, conc, h('details.mais', h('summary', 'Como a conta funciona'), h('div.aba', h('p.formula', { 'aria-label': 'velocidade igual a 0,25 vezes raiz de g, vezes a passada elevada a 1,67, vezes a altura do quadril elevada a menos 1,17' }, 'v = 0,25 · √g · P¹·⁶⁷ · h⁻¹·¹⁷'), h('p.nota', 'P é a passada, a distância entre duas marcas do mesmo pé, e h é a altura do quadril. A conta é do zoólogo Robert McNeill Alexander, de 1976.'))), h('a.primario', { href: '#/museu/pegada' }, 'Ver a pegada real em 3D')), 'Pegadas');
    palco.piso = hq * .06; const enq = () => { const a = an.g.position; palco.enquadra(new THREE.Vector3(a.x, hq * .52, a.z - hq * .75), an.comp * .46, hq * .95, Math.PI * .80, .36); }; enq(); const q0 = new THREE.Vector3(); g.fillStyle = '#808080';
    palco.quadros.add((dt) => {
        cen.foca(palco.cam.position.distanceTo(palco.orbita.target), an.comp * .0045);
        q0.copy(an.g.position); an.g.position.z += an.vel * dt; an.update(dt); palco.acompanha(an.g.position.clone().sub(q0)); const z = an.g.position.z, c = RD * 2 / 240; chao.position.z = Math.round(z / c) * c; cen.segue(0, z); cen.domo.position.z = z;
        const px = N / TAM, fz = (z + TAM * .42) * px, faixa = Math.max(2, an.vel * dt * px * 3) + 6, v = ((fz % N) + N) % N; g.fillRect(0, v, N, faixa); if (v + faixa > N) g.fillRect(0, 0, N, v + faixa - N); limpo += an.vel * dt * px; if (limpo > N * .08) { limpo = 0; alt.needsUpdate = true; }
    }); let limpo = 0;
    return { titulo: 'Pegadas', animal: an, mede: enq, fecha: () => alt.dispose() };
}
