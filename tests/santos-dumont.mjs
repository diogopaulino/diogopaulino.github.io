// Santos-Dumont: a física e as regras fecham com 1901 e 1906, e o material citado existe.
//   node tests/santos-dumont.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { criaVoo, passoVoo, jogaLastro, criaAviao, passoAviao, assisteAviao } from '../labs/santos-dumont/src/fisica.js';
import { criaMissao, passoMissao, tentaIgnicao, ponteiro, relogio } from '../labs/santos-dumont/src/missao.js';
import { AERO, TORRE, PREMIO } from '../labs/santos-dumont/src/config.js';

const lab = new URL('../labs/santos-dumont/', import.meta.url);
const amb = { chao: (x) => (x < -5200 ? 43.1 : 32), bois: (x, z) => (x > -4000 && x < -2350 && Math.abs(z) < 1900 ? 1 : 0) };
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

/** Piloto automático: segue pontos de passagem, corrige o vento e segura a altura com pesos e lastro. */
function voa({ demora = 14, raio = 85, alto = 345 } = {}) {
    const v = criaVoo({ x: AERO.x, y: AERO.chao + 1.4, z: AERO.z }), m = criaMissao();
    const rota = [[-raio, raio * 0.2], [0, -raio], [raio, 0], [0, raio], [-raio * 1.6, raio * 0.4]].map(([x, z]) => [x, z]);
    let k = 0, dt = 0.1, folgaMin = 1e9;
    jogaLastro(v, 6);
    const eventos = [];
    for (let i = 0; i < 40000 && !m.fim; i++) {
        const volta = m.fase === 'volta';
        const [ax, az] = volta ? [AERO.x, AERO.z] : rota[k];
        if (!volta && Math.hypot(v.x - ax, v.z - az) < 40 && k < rota.length - 1) k++;
        const d = Math.atan2(ax - v.x, -(az - v.z)), real = Math.atan2(v.vx, -v.vz);
        const erro = Math.atan2(Math.sin(d - (v.v > 2 ? real : v.proa)), Math.cos(d - (v.v > 2 ? real : v.proa)));
        const alvo = volta ? (Math.hypot(v.x, v.z) > 300 ? 190 : alto) : alto;
        const pesos = lim((alvo - v.y) / 45 - v.w * 0.5, -1, 1);
        if (alvo - v.y > 25 && v.w < 0.7 && v.forca < 4 && v.lastro > 0) jogaLastro(v, 0.15);
        passoVoo(v, { leme: lim(erro * 2.4 - v.taxa * 5, -1, 1), pesos, gas: 1 }, amb, dt);
        const folga = Math.max(Math.abs(v.x), Math.abs(v.z)) - (v.y > TORRE.topo ? -99 : 9);
        if (v.y < TORRE.topo) folgaMin = Math.min(folgaMin, folga);
        eventos.push(...passoMissao(m, v, dt, { folga: Math.max(4, folga), bois: amb.bois }));
        if (m.pane && m.pane.t > demora) m.pane.acertos = 2;
    }
    return { v, m, eventos };
}

const { v, m, eventos } = voa();
console.log('ida', relogio(m.tTorre ?? 0), 'total', relogio(m.t), m.fim, 'lastro', v.lastro.toFixed(0), eventos.join(' '));
assert.equal(m.fim, 'premio', 'dá para ganhar o prêmio');
assert.ok(Math.abs(m.tTorre - PREMIO.ida) < 110, `ida perto de 9 min: ${relogio(m.tTorre)}`);
assert.ok(m.t > 25 * 60 && m.t < 30 * 60, `volta apertada como a de 1901: ${relogio(m.t)}`);
for (const e of ['largada', 'contornou', 'pane1', 'pane2', 'motor-voltou', 'chegada']) assert.ok(eventos.includes(e), e);

const lerdo = voa({ demora: 150 });
assert.equal(lerdo.m.fim, 'tarde', 'demorar com o motor parado custa o prêmio');

const p = { n: 1, t: 0, acertos: 0, fase: 0, castigo: 0, larg: 0.24, centro: 0.62 };
assert.equal(tentaIgnicao(p), false, 'fora do verde não pega');
for (let i = 0; i < 400 && Math.abs(ponteiro(p, 0.01) - p.centro) > 0.05; i++);
assert.equal(tentaIgnicao(p), true, 'no verde pega');

// 14-Bis: acelera, sai do chão por volta de 35 a 41 km/h e passa dos 220 m com pilotagem calma
const a = criaAviao(); let vd = 0;
for (let i = 0; i < 6000 && !a.fim && a.distancia < 400; i++) {
    const alvo = a.v < 9.6 && !a.ar ? 0 : lim(0.05 + (3 - a.y) * 0.03 - a.w * 0.05, -0.08, 0.13);
    passoAviao(a, { gas: 1, canard: lim((alvo - a.arfagem) * 7 - a.q * 3, -1, 1), asas: lim(-a.rol * 4 - a.p * 2, -1, 1) }, 0.02, Math.sin(i / 60) * 0.05);
    if (a.ar && !vd) vd = a.v;
}
console.log('14-Bis: decola a', (vd * 3.6).toFixed(1), 'km/h após', a.corrida.toFixed(0), 'm; voou', a.distancia.toFixed(0), 'm, pico', a.pico.toFixed(1), 'm, v', (a.v * 3.6).toFixed(1), a.fim);
assert.ok(vd * 3.6 > 31 && vd * 3.6 < 44, 'velocidade de decolagem');
assert.ok(a.distancia >= 220 && a.pico < 12, 'dá para bater os 220 m');
assert.ok(a.corrida < 260, 'cabe no campo de Bagatelle');
const b = criaAviao();
for (let i = 0; i < 1500 && !b.fim; i++) passoAviao(b, { gas: 1, canard: 1, asas: 0 }, 0.02);
assert.ok(b.fim && b.distancia < 220, `puxar demais derruba: ${b.fim} ${b.distancia.toFixed(0)} m`);

// com a ajuda ligada, quem só segura as setas também voa e pousa inteiro
const c = criaAviao(); let corta = false;
for (let i = 0; i < 6000 && !c.fim; i++) {
    corta ||= c.distancia > 235;
    const ey = !c.ar ? 1 : corta ? (c.y > 0.8 ? -1 : 0) : c.y < 2 ? 1 : c.y > 4 ? -1 : 0, r = assisteAviao(c, ey, 0);
    passoAviao(c, { gas: corta ? 0 : 1, ...r }, 0.0167, Math.sin(i / 60) * 0.07);
}
console.log('14-Bis assistido:', c.distancia.toFixed(0), 'm, pico', c.pico.toFixed(1), 'm,', c.fim);
assert.ok(c.fim === 'pousou' && c.distancia >= 220 && c.distancia < 420, 'setas bastam para bater o recorde');

if (existsSync(new URL('src/historia.js', lab))) {
    const h = await import('../labs/santos-dumont/src/historia.js');
    const vozes = new Set(existsSync(new URL('assets/voz/', lab)) ? readdirSync(new URL('assets/voz/', lab)) : []);
    for (const id of Object.keys(h.FALAS)) assert.ok(vozes.has(`${id}.mp3`), `voz de ${id}`);
    assert.equal(vozes.size, Object.keys(h.FALAS).length, 'nenhuma voz sobrando');
    for (const c of h.CURIOSIDADES) assert.ok(c.titulo && c.texto && c.fonte, `curiosidade com fonte: ${c.id}`);
    const texto = readFileSync(new URL('src/historia.js', lab), 'utf8');
    assert.ok(!texto.includes('—'), 'sem travessão nos textos');
}
console.log('santos-dumont: tudo certo');
