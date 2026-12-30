/** main — junta mundo, voo, regras e telas. Estados: menu, solo, voo, epilogo, fim, hangar (pausa por cima). */
import * as THREE from 'three';
import { AERO, TORRE, PISTA, RITMOS, PREMIO, OBSTACULOS } from './config.js';
import { criaMundo } from './mundo.js';
import { criaDirigivel, CENTRO } from './dirigivel.js';
import { criaQuatorze, criaDemoiselle } from './aviao.js';
import { criaPovo } from './povo.js';
import { criaCameras } from './cameras.js';
import { criaAudio } from './audio.js';
import { criaPostais } from './postais.js';
import { chao, uso, sombraBalao } from './relevo.js';
import { folgaTorre } from './torre.js';
import { criaVoo, passoVoo, jogaLastro, vento, criaAviao, passoAviao, assisteAviao } from './fisica.js';
import { criaMissao, passoMissao, ponteiro, tentaIgnicao, relogio, folgaTempo } from './missao.js';
import { CURIOSIDADES, EVENTOS, FALAS, HANGAR } from './historia.js';
import { foto, jornal, postal, baixa } from './jornal.js';
import { $, criaPainel, aponta, aviso, legenda, apagaLegenda, objetivo, cartao, montaAlbum, marcador } from './ui.js';

const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const CHAVE = 'santos-dumont:v1';
const salvo = (() => { try { return JSON.parse(localStorage.getItem(CHAVE)) ?? {}; } catch { return {}; } })();
const dados = { ritmo: 'curto', qualidade: 'auto', volume: 75, mudo: false, assistida: true, narracao: true, melhor: null, metros: 0, postais: [], ...salvo };
if (!Number.isFinite(dados.volume)) dados.volume = 75;
if (!Array.isArray(dados.postais)) dados.postais = [];
if (!RITMOS.some((r) => r.id === dados.ritmo)) dados.ritmo = 'curto';
const guarda = () => { try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch { /* modo privado */ } };

const audio = criaAudio();
const J = { estado: 'carregando', modo: null, pausado: false, t: 0, k: 1, cam: 'tras', voo: null, aviao: null, missao: null, painel: {}, toques: 0, tToque: -9, alturaPresa: null, foto: null, jornal: null, epi: 0, maquina: 'numero6', gas14: 0 };
let mundo, balao, quatorze, demoiselle, povo, cams, cartoes, camera, stage;
const V = new THREE.Vector3(), A = new THREE.Vector3();

// ---------- narração ----------
const fila = [];
let livreEm = 0;
audio.s.aoFalar = (id, seg) => { livreEm = J.t + seg + 0.35; legenda(id, seg); };
function narra(id, { ja = false } = {}) {
    if (!dados.narracao || !FALAS[id]) return;
    if (ja) { fila.length = 0; livreEm = 0; }
    fila.push({ id, t: J.t });
}
function andaFila() {
    while (fila.length && J.t - fila[0].t > 14) fila.shift();
    if (!fila.length || J.t < livreEm) return;
    livreEm = J.t + 2;
    audio.fala(fila.shift().id);
}

// ---------- telas ----------
const TELAS = ['menuOverlay', 'pausaOverlay', 'fimOverlay', 'albumOverlay', 'loadingOverlay', 'errorOverlay'];
function tela(id) {
    for (const t of TELAS) $(t).hidden = t !== id;
    $('hud').inert = id === 'pausaOverlay';
}
function estado(e) { J.estado = e; document.body.dataset.state = ['solo', 'voo', 'epilogo'].includes(e) ? 'voo' : e; document.body.toggleAttribute('data-fim', e === 'epilogo'); }

function erro(e) {
    console.error(e);
    estado('erro'); tela('errorOverlay');
    if (e?.message && !/webgl/i.test(e.message)) $('erroTexto').textContent = 'Alguma peça não chegou. Confira a conexão e tente de novo.';
}

function menu() {
    audio.cala(); fila.length = 0; apagaLegenda();
    estado('menu'); J.modo = null; J.pausado = false; audio.pausa(false);
    tela('menuOverlay');
    $('hud').hidden = $('hangar').hidden = true; $('cartao').hidden = true;
    cartoes.mostra(false); quatorze.mostra(false); if (demoiselle) demoiselle.grupo.visible = false;
    balao.grupo.visible = true;
    if (mundo.marcos.hangar) mundo.marcos.hangar.grupo.visible = true;
    povo.piloto.visible = true; povo.farman.visible = povo.motorista.visible = false;
    audio.musica(true);
    cams.corta(); cams.s.dist = 1;
    stage.shadowRadius = mundo.cena.sombra;
    const r = [];
    if (dados.melhor) r.push(`Seu melhor tempo: ${relogio(dados.melhor)}`);
    if (dados.metros) r.push(`${dados.metros} m com o 14-Bis`);
    $('recorde').hidden = !r.length; $('recorde').textContent = r.join(' · ');
    $('livreNota').textContent = dados.postais.length >= 12 ? 'Os 12 cartões já são seus' : dados.postais.length ? `${dados.postais.length} de 12 cartões-postais` : 'Ache os 12 cartões-postais';
    $('ritmos').replaceChildren(...RITMOS.map((x) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ficha'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(dados.ritmo === x.id)); b.innerHTML = `${x.nome}<small>${x.texto}</small>`; b.onclick = () => { dados.ritmo = x.id; guarda(); audio.clique(); for (const q of $('ritmos').children) q.setAttribute('aria-checked', String(q === b)); }; return b; }));
}

function comandos(lista) {
    $('comandos').replaceChildren(...lista.map((c) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'comando'; b.id = c.id;
        b.innerHTML = `<span>${c.nome}</span>${c.valor !== undefined ? `<b>${c.valor}</b>` : ''}<kbd class="so-tecla">${c.tecla}</kbd>`;
        if (c.segura) { b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); c.segura(true); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => c.segura(false)); }
        else {
            // com o polegar no manche, o segundo dedo não gera clique: o comando age ao encostar
            b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); c.faz(); });
            b.addEventListener('click', (e) => { b.blur(); if (!e.detail) c.faz(); }); // Enter e leitor de tela
        }
        return b;
    }));
}

function comeca(modo) {
    audio.liga(); audio.musica(false); audio.cala(); fila.length = 0; livreEm = 0; apagaLegenda();
    Object.assign(J, { modo, pausado: false, toques: 0, tToque: -9, alturaPresa: null, foto: null, jornal: null, epi: 0, cam: 'tras', gas14: 0, missao: null, minT: 1e9, album: 0 });
    tela(null); $('hangar').hidden = true; $('hud').hidden = false; $('cartao').hidden = true; $('pane').hidden = true; $('btLargar').hidden = true;
    solta();
    J.painel = criaPainel(modo);
    $('alvo').hidden = $('seta').hidden = true;
    cams.corta(); cams.s.dist = 1; cams.s.cine = null;
    const voa14 = modo === 'bagatelle';
    quatorze.mostra(voa14); balao.grupo.visible = !voa14; if (demoiselle) demoiselle.grupo.visible = false;
    if (voa14) balao.corda.visible = false;
    povo.farman.visible = povo.motorista.visible = voa14; povo.piloto.visible = true;
    cartoes.mostra(modo === 'livre');
    stage.shadowRadius = voa14 ? Math.min(60, mundo.cena.sombra) : mundo.cena.sombra;
    if (voa14) {
        J.aviao = criaAviao({ x: PISTA.x, z: PISTA.z, proa: PISTA.proa });
        quatorze.recomeca(); J.marca = 0;
        comandos([{ id: 'cmMotor', nome: 'Motor', tecla: 'Espaço', faz: () => liga14() }]);
        objetivo('Bagatelle, 1906', 'Ligue o motor e corra reto até uns 35 km/h');
        narra('bagatelle'); audio.prepara(['rolagem', 'voou', 'recorde']);
        estado('voo');
        mundo.prepara(V.set(PISTA.x, 60, PISTA.z));
        return;
    }
    const cmd = [
        { id: 'cmLastro', nome: 'Lastro', tecla: 'Espaço', valor: '110 kg', faz: () => lastro() },
        { id: 'cmGas', nome: 'Soltar gás', tecla: 'Q', faz: () => gas() },
        { id: 'cmGuia', nome: 'Cabo-guia', tecla: 'G', faz: () => guia() }
    ];
    comandos(cmd);
    if (modo === 'premio') {
        J.voo = criaVoo({ x: AERO.x + 6, y: AERO.chao + 1.4, z: AERO.z + 32, proa: Math.PI / 2 });
        J.voo.y = chao(J.voo.x, J.voo.z) + 1.4;
        J.missao = criaMissao();
        J.k0 = RITMOS.find((r) => r.id === dados.ritmo).k; J.k = 1;
        objetivo('Aéro-Club, Saint-Cloud', 'A comissão está pronta. Largue quando quiser');
        $('btLargar').hidden = false; $('btLargar').firstElementChild.textContent = 'Largar o balão';
        estado('solo'); narra('abertura'); audio.prepara(['largada', 'sena', 'bois', 'vista']);
    } else {
        if (cartoes.falta() === 0) { cartoes.zera(); dados.postais = []; guarda(); cartoes.mostra(true); }
        J.voo = criaVoo({ x: AERO.x + 160, y: AERO.chao + 95, z: AERO.z, proa: Math.PI / 2 });
        Object.assign(J.voo, { v: 7, rpm: 1, noChao: false, lastro: 80 });
        J.k0 = 4; J.k = 4;
        objetivo('Voo livre', 'Siga o marcador até o cartão mais próximo');
        estado('voo'); narra('livre');
    }
    mundo.prepara(V.set(J.voo.x, J.voo.y, J.voo.z));
}

// ---------- ações ----------
function largar() {
    if (J.estado !== 'solo') return;
    $('btLargar').hidden = true;
    jogaLastro(J.voo, 12); audio.lastro(); audio.viva(1, 5); povo.anima('aero', 1, 12);
    estado('voo'); narra('largada', { ja: true });
    aviso('Largar tudo!');
    objetivo('Rumo à Torre Eiffel', 'Suba acima dos telhados e siga o marcador');
}
function lastro() {
    if (J.estado === 'solo') return largar();
    if (J.estado !== 'voo' || !J.voo) return;
    if (jogaLastro(J.voo, 5) > 0) { audio.lastro(); espirra(); } else aviso('Acabou o lastro', 1.5);
}
function gas() { if (J.estado === 'voo' && J.voo) { J.voo.gas = Math.min(60, J.voo.gas + 3); audio.gas(); J.alturaPresa = null; } }
function guia() { if (J.voo && J.estado === 'voo') { J.guia = !J.guia; $('cmGuia').dataset.ativo = String(J.guia); audio.clique(); } }
function liga14() {
    if (J.estado !== 'voo' || !J.aviao || J.aviao.fim) return;
    J.gas14 = J.gas14 ? 0 : 1; $('cmMotor').dataset.ativo = String(!!J.gas14);
    if (J.gas14 && J.aviao.v < 1) { narra('rolagem', { ja: true }); audio.buzina(); objetivo('Correndo', 'Segure reto. Puxe de leve com 35 km/h'); }
}
function faisca() {
    const p = J.missao?.pane;
    if (!p || p.castigo) return;
    const r = tentaIgnicao(p);
    if (r) { audio.acerto(p.acertos); $('paneConta').textContent = `${p.acertos} de 2`; } else { audio.erro(); cams.treme(0.6); }
}
function acao() {
    if (J.estado === 'epilogo') return fecha();
    if (J.modo === 'bagatelle') return liga14();
    if (J.missao?.pane) return faisca();
    lastro();
}
const CAMS = { tras: 'Perseguição', bordo: 'No cesto', cine: 'Cinema' };
function trocaCam() { const l = Object.keys(CAMS); J.cam = l[(l.indexOf(J.cam) + 1) % l.length]; cams.corta(); audio.clique(); aviso(CAMS[J.cam], 1.1); }
async function cartaoPostal() {
    J.querFoto = true;
}
function pausa(p = !J.pausado) {
    if (!['voo', 'solo'].includes(J.estado)) return;
    J.pausado = p; audio.pausa(p); tela(p ? 'pausaOverlay' : null);
    solta();
    $(p ? 'btContinua' : 'scene').focus({ preventScroll: true }); // num botão, o Espaço seguinte repetiria a pausa
}
function som() { dados.mudo = !dados.mudo; guarda(); audio.mudo(dados.mudo); $('btSom').setAttribute('aria-pressed', String(!dados.mudo)); $('btSom').setAttribute('aria-label', dados.mudo ? 'Ligar o som' : 'Desligar o som'); }

// ---------- entrada ----------
const tecla = {}, manche = { x: 0, y: 0 };
const MAPA = { ArrowLeft: 'e', KeyA: 'e', ArrowRight: 'd', KeyD: 'd', ArrowUp: 'c', KeyW: 'c', ArrowDown: 'b', KeyS: 'b' };
function solta() { for (const k in tecla) tecla[k] = false; manche.x = manche.y = 0; $('mancheBola').style.transform = ''; }
addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, select') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (J.estado === 'menu' || J.estado === 'hangar' || !$('albumOverlay').hidden) { if (e.code === 'Escape') { if (!$('albumOverlay').hidden) tela('menuOverlay'); else if (J.estado === 'hangar') menu(); } return; }
    if (J.estado === 'fim') { if (e.code === 'Escape') menu(); return; }
    if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) pausa();
        return;
    }
    if (e.code === 'KeyM') return som();
    if (J.pausado) return;
    if (MAPA[e.code]) { e.preventDefault(); tecla[MAPA[e.code]] = true; return; }
    if (e.code === 'Space' || e.code === 'Enter') {
        if (e.target.closest?.('button, a')) return;
        e.preventDefault();
        if (!e.repeat) acao();
        return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyG') guia(); else if (e.code === 'KeyQ') gas(); else if (e.code === 'KeyC') trocaCam(); else if (e.code === 'KeyF') cartaoPostal();
});
addEventListener('keyup', (e) => { if (MAPA[e.code]) tecla[MAPA[e.code]] = false; });
addEventListener('blur', solta);
{
    const m = $('manche');
    let id = null;
    const move = (e) => {
        const r = m.getBoundingClientRect(), R = r.width / 2;
        let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
        const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; }
        const z = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.12) / 0.88;
        manche.x = z(x); manche.y = -z(y);
        $('mancheBola').style.transform = `translate(${x * R * 0.62}px, ${y * R * 0.62}px)`;
    };
    m.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; m.setPointerCapture(id); move(e); });
    m.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    for (const n of ['pointerup', 'pointercancel']) m.addEventListener(n, (e) => { if (e.pointerId === id) { id = null; manche.x = manche.y = 0; $('mancheBola').style.transform = ''; } });
}
const eixoX = () => lim((tecla.d ? 1 : 0) - (tecla.e ? 1 : 0) + manche.x, -1, 1);
const eixoY = () => lim((tecla.c ? 1 : 0) - (tecla.b ? 1 : 0) + manche.y, -1, 1);

// ---------- água do lastro ----------
let gotas = null;
function criaGotas() {
    const n = 260, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-999), 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe8f1f2, size: 0.16, transparent: true, opacity: 0.75, depthWrite: false }));
    m.frustumCulled = false; stage.scene.add(m);
    gotas = { m, v: Array.from({ length: n }, () => new THREE.Vector3()), t: 9 };
}
function espirra() {
    const p = gotas.m.geometry.attributes.position; A.set(0, -0.4, -4.6).applyMatrix4(balao.grupo.matrixWorld);
    for (let i = 0; i < p.count; i++) { p.setXYZ(i, A.x + Math.random() * 0.3, A.y - Math.random() * 1.6, A.z + Math.random() * 0.3); gotas.v[i].set((Math.random() - 0.5) * 1.6, -Math.random() * 4, (Math.random() - 0.5) * 1.6); }
    gotas.t = 0;
}

// ---------- voo do Nº 6 ----------
const AMB = { chao, bois: (x, z) => uso(x, z).bois };
function folga(v) {
    let f = Math.min(folgaTorre(v.x, v.y + CENTRO, v.z), folgaTorre(v.x + Math.sin(v.proa) * 13, v.y + CENTRO, v.z - Math.cos(v.proa) * 13) + 1.8, folgaTorre(v.x - Math.sin(v.proa) * 13, v.y + CENTRO, v.z + Math.cos(v.proa) * 13) + 1.8);
    const torre = f;
    for (const [x, z, r, h] of OBSTACULOS) if (v.y < chao(x, z) + h) f = Math.min(f, Math.hypot(v.x - x, v.z - z) - r);
    return { torre, tudo: f };
}
function ritmo() {
    const v = J.voo, dT = Math.hypot(v.x, v.z), dA = Math.hypot(v.x - AERO.x, v.z - AERO.z), m = J.missao;
    let k = J.k0;
    if (dT < 900) k = Math.min(k, 3);
    if (dT < 380) k = Math.min(k, 2);
    if (m) {
        if (m.fase === 'ida' && dA < 260) k = Math.min(k, 2);
        if (m.fase === 'volta' && dA < 420) k = Math.min(k, 2);
        if (m.pane) k = Math.min(k, 2);
    }
    return k;
}
function voa(dt) {
    const v = J.voo, m = J.missao;
    J.k += (ritmo() - J.k) * Math.min(1, dt * 1.6);
    const ex = eixoX(), ey = eixoY();
    let pesos = ey;
    if (Math.abs(ey) > 0.08) J.alturaPresa = null;
    else if (dados.assistida && !v.noChao) { // segura a altura de quando o comando foi solto
        J.alturaPresa ??= v.y + v.w * 3;
        pesos = lim((J.alturaPresa - v.y) / 30 - v.w * 0.55, -0.7, 0.7);
    }
    const suave = J.k > 3.5 ? 0.62 : J.k > 2.2 ? 0.8 : 1;
    const total = dt * J.k, n = Math.ceil(total / 0.1);
    for (let i = 0; i < n && J.estado === 'voo'; i++) {
        const d = total / n;
        passoVoo(v, { leme: ex * suave, pesos, gas: 1, guia: J.guia ? 40 : 0 }, AMB, d);
        v.x = lim(v.x, -6900, 3750); v.z = lim(v.z, -3450, 2550);
        const f = folga(v);
        J.minT = Math.min(J.minT, f.torre);
        if (m) for (const e of passoMissao(m, v, d, { folga: f.torre, bois: AMB.bois })) evento(e);
        if (J.estado === 'voo' && f.tudo < 3.4) { evento('rasgou'); break; }
        // telhados e copas: raspar custa gás; na terceira vez o balão cai
        const u = uso(v.x, v.z), alt = v.y - chao(v.x, v.z), longe = Math.hypot(v.x - AERO.x, v.z - AERO.z) > 230;
        const teto = !longe ? 0 : u.cidade ? 21 : u.bois > 0.5 ? 15 : 1.5;
        if (longe && alt < teto && v.t - v.raspou > 0) {
            v.w = Math.max(v.w, 1.6); v.y += 0.4; v.v *= 0.6; v.gas = Math.min(60, v.gas + 3); v.raspou = v.t + 14; J.alturaPresa = null;
            J.toques++; audio.baque(0.8); cams.treme(1);
            aviso(J.toques < 3 ? (u.cidade ? 'Raspou nos telhados!' : 'Raspou nas copas!') + ' Jogue lastro' : 'O balão não aguenta mais');
            if (J.toques >= 3 && m) evento('caiu');
        }
        v.raspou ??= 0;
    }
}
function evento(e) {
    const m = J.missao;
    if (EVENTOS[e]) narra(EVENTOS[e], { ja: ['pane1', 'pane2', 'motor-voltou', 'contornou'].includes(e) });
    switch (e) {
        case 'bois-ida': objetivo('Sobre o Bois de Boulogne', 'O frio da mata pesa. Mantenha a altura'); break;
        case 'torre-vista': objetivo('Torre Eiffel à frente', 'Dê a volta por qualquer lado, sem encostar'); audio.prepara(['contorno', 'contornou', 'pane1', 'voltou']); break;
        case 'contorno': objetivo('Contorne a Torre', 'Passe pelos quatro lados'); povo.anima('torre', 0.8, 20); povo.anima('trocadero', 1, 30); break;
        case 'contornou': aviso(`Contornada em ${relogio(m.tTorre)}`); audio.viva(1, 6); povo.anima('trocadero', 1, 25); povo.anima('torre', 1, 20); objetivo('De volta a Saint-Cloud', 'Agora o vento está contra. Corrija o rumo'); audio.prepara(['pane2', 'multidao', 'longchamp', 'reta']); break;
        case 'pane1': case 'pane2':
            $('pane').hidden = false; $('paneConta').textContent = '0 de 2'; audio.baque(0.4);
            if (e === 'pane2') { povo.anima('auteuil', 1, 20); narra('multidao'); audio.viva(0.6, 4); }
            break;
        case 'motor-voltou': $('pane').hidden = true; aviso('Pegou!'); audio.viva(0.5, 3); break;
        case 'longchamp': objetivo('Longchamp', 'Depois do Sena, o parque do Aéro-Club'); audio.prepara(['ganhou', 'premio', 'tarde']); break;
        case 'reta': objetivo('Reta final', 'Passe por cima do parque'); povo.anima('aero', 1, 60); break;
        case 'estourou': aviso('Trinta minutos. O prazo acabou'); break;
        case 'chegada': termina(m.fim); break;
        case 'rasgou': termina('torre'); break;
        case 'caiu': termina('caiu'); break;
    }
}
function termina(fim) {
    if (J.estado !== 'voo') return;
    J.fim = fim; J.epi = 0; $('pane').hidden = true;
    if (J.missao) { J.missao.fim = fim; J.missao.pane = null; }
    if (J.voo) J.voo.motor = 1;
    estado('epilogo');
    if (fim === 'premio' || fim === 'tarde') {
        audio.viva(1, 8); povo.anima('aero', 1, 30);
        aviso(relogio(J.missao.t), 4);
        if (fim === 'premio') { narra('ganhou', { ja: true }); narra('premio'); } else narra('tarde', { ja: true });
        // tomada do gramado, com a comissão em primeiro plano
const g = povo.grupos.aero, dx = g.x - J.voo.x, dz = g.z - J.voo.z, d = Math.hypot(dx, dz) || 1;
        J.pontoCam = new THREE.Vector3(g.x + dx / d * (g.r + 5), 0, g.z + dz / d * (g.r + 5));
        if (J.voo.z < AERO.z - 10) J.pontoCam.set(AERO.x + (J.voo.x < AERO.x ? -62 : 62), 0, AERO.z + 50); // o hangar taparia o balão
        else if (Math.abs(J.pontoCam.x - AERO.x) < 30 && Math.abs(J.pontoCam.z - AERO.z) < 18) J.pontoCam.set(AERO.x - 22, 0, AERO.z + 66); // não filmar de dentro do hangar
        J.pontoCam.y = chao(J.pontoCam.x, J.pontoCam.z) + 2.3;
    } else if (fim === 'torre' || fim === 'caiu') { audio.rasga(); cams.treme(2); narra(fim === 'torre' ? 'rasgou' : 'caiu', { ja: true }); aviso('A seda rasgou!'); }
    objetivo('');
}
function epilogo(dt) {
    J.epi += dt;
    const v = J.voo;
    if (J.modo === 'bagatelle') { J.aviao.v *= Math.exp(-dt * 1.1); J.aviao.rpm *= Math.exp(-dt * 2); J.aviao.x += Math.sin(J.aviao.proa) * J.aviao.v * dt; J.aviao.z -= Math.cos(J.aviao.proa) * J.aviao.v * dt; if (J.aviao.fim === 'quebrou') J.aviao.arfagem += (-0.12 - J.aviao.arfagem) * dt * 4; if (J.aviao.fim === 'asa') J.aviao.rol += (Math.sign(J.aviao.rol) * 0.3 - J.aviao.rol) * dt * 5; if (J.epi > 7) fecha(); return; }
    if (J.fim === 'torre' || J.fim === 'caiu') {
        v.rpm *= Math.exp(-dt * 2); v.cheio = Math.max(0.05, 1 - J.epi * 0.5); v.w = Math.max(-9, v.w - dt * 5); v.arfagem += (-0.35 - v.arfagem) * dt * 0.5;
        const piso = chao(v.x, v.z) + (uso(v.x, v.z).cidade ? 19 : 2);
        if (v.y > piso) { v.y = Math.max(piso, v.y + v.w * dt); v.x += v.vx * dt * 0.4; v.z += v.vz * dt * 0.4; if (v.y === piso) { audio.baque(1); cams.treme(1.2); } }
        if (J.epi > 9) fecha();
    } else {
        passoVoo(v, { leme: 0, pesos: v.y > AERO.chao + 60 ? -0.6 : 0.1, gas: J.epi > 2 ? 0.25 : 1, guia: 40 }, AMB, dt * 1.4);
        if (J.epi > 11.5) fecha();
    }
}
async function fecha() {
    if (J.estado !== 'epilogo') return;
    estado('fim'); apagaLegenda(); $('hud').hidden = true;
    const linhas = [];
    let tag, tit, txt;
    $('fimJornal').hidden = true; $('btJornal').hidden = true;
    if (J.modo === 'bagatelle') {
        const a = J.aviao, d = Math.round(a.distancia), novo = d > dados.metros;
        if (novo && a.fim === 'pousou') { dados.metros = d; guarda(); }
        tag = 'Bagatelle, 12 de novembro de 1906';
        tit = a.fim !== 'pousou' ? 'Quebrou na grama' : d >= 220 ? 'Recorde do mundo!' : d >= 100 ? 'Passou dos cem metros' : d >= 25 ? 'Voou de verdade' : 'Foi um pulo';
        txt = a.fim !== 'pousou' ? 'Aconteceu com ele também. Toque o chão devagar e com as asas niveladas.' : d >= 220 ? 'Os 220 metros dele abriram a lista de recordes homologados de aviação.' : d >= 100 ? 'Isso já levava o prêmio do Aéro-Club para voos de cem metros. Os 220 estão perto.' : 'Em 23 de outubro ele fez cerca de 60 metros. Corra mais antes de puxar.';
        linhas.push(['Seu voo', `${d} m em ${a.tempo.toFixed(1).replace('.', ',')} s`], ['O dele', '220 m em 21,5 s'], ['Altura máxima', `${a.pico.toFixed(1).replace('.', ',')} m`], ['Melhor marca', `${dados.metros} m`]);
    } else if (J.modo === 'livre') {
        const n = 12 - cartoes.falta();
        tag = 'Voo livre'; tit = n === 12 ? 'Álbum completo' : 'A seda rasgou';
        txt = n === 12 ? 'Os doze cartões são seus. As histórias ficam guardadas no álbum.' : 'Dê uns cinquenta metros de folga. Ele também perdeu um balão assim, no telhado de um hotel.';
        linhas.push(['Cartões', `${n} de 12`]);
    } else {
        const m = J.missao, dif = Math.round(m.t - PREMIO.dele);
        tag = 'Prêmio Deutsch, 19 de outubro de 1901';
        tit = J.fim === 'premio' ? 'O prêmio é seu' : J.fim === 'tarde' ? 'Passou do prazo' : J.fim === 'torre' ? 'A seda rasgou' : 'O balão caiu';
        txt = J.fim === 'premio' ? (dif < 0 ? `Você foi ${folgaTempo(-dif)} mais rápido que Santos-Dumont.` : `Dentro do prazo, ${folgaTempo(dif)} depois da marca dele.`) : J.fim === 'tarde' ? 'Na volta, voe mais baixo, onde o vento é fraco, e aponte à esquerda do parque para compensar.' : J.fim === 'torre' ? 'Dê uns cinquenta metros de folga. Ele também perdeu um balão assim, no telhado de um hotel.' : 'Suba antes da cidade e guarde lastro para a volta.';
        if (J.fim === 'premio' && (!dados.melhor || m.t < dados.melhor)) { dados.melhor = m.t; guarda(); }
        linhas.push(['Seu tempo', relogio(m.t)], ['Santos-Dumont', relogio(PREMIO.dele)], ['Contorno da Torre', m.tTorre ? relogio(m.tTorre) : 'não chegou'], ['Lastro que sobrou', `${Math.round(J.voo.lastro)} kg`]);
        J.jornal = await jornal({ fim: J.fim, t: m.t, tTorre: m.tTorre, minTorre: J.minT, lastro: J.voo.lastro, foto: J.foto }).catch(() => null);
        if (J.estado !== 'fim') return; // voltou ao menu enquanto o jornal era impresso
        if (J.jornal) { $('fimJornal').src = J.jornal.toDataURL('image/jpeg', 0.85); $('fimJornal').alt = 'Primeira página do jornal fictício com a notícia do seu voo'; $('fimJornal').hidden = $('btJornal').hidden = false; }
    }
    $('fimTag').textContent = tag; $('fimTitulo').textContent = tit; $('fimTexto').textContent = txt;
    $('fimNumeros').replaceChildren(...linhas.map(([a, b]) => { const d = document.createElement('div'), x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; d.append(x, y); return d; }));
    tela('fimOverlay'); $('btDeNovo').focus();
}

// ---------- 14-Bis ----------
function voa14(dt) {
    const a = J.aviao, antes = a.ar;
    const n = Math.ceil(dt / 0.02);
    for (let i = 0; i < n; i++) passoAviao(a, { gas: J.gas14, ...(dados.assistida ? assisteAviao(a, eixoY(), eixoX()) : { canard: eixoY(), asas: eixoX() }) }, dt / n, Math.sin(a.t * 0.9) * 0.07 + Math.sin(a.t * 2.3 + 1) * 0.05);
    if (a.ar && !antes) { quatorze.joga(); audio.prato(); if (!J.marca) { J.marca = 1; narra('voou', { ja: true }); audio.viva(1, 6); povo.anima('bagatelle', 1, 30); objetivo('No ar!', 'Segure a altura entre 1 e 5 m, asas niveladas'); } }
    for (const [i, m] of [[2, 60], [3, 100], [4, 220]]) if (J.marca === i - 1 && a.distancia >= m) { J.marca = i; aviso(m === 220 ? '220 metros!' : `${m} metros`); audio.acerto(i - 2); if (m === 220) { narra('recorde', { ja: true }); audio.viva(1, 7); objetivo('Recorde!', 'Agora pouse: corte o motor e desça devagar'); } }
    if (a.distancia > 420 && !a.fim) { J.gas14 = 0; objetivo('As árvores chegaram', 'Pouse agora'); if (a.distancia > 520) a.fim = 'pousou'; }
    if (!a.ar && a.corrida > PISTA.comp - 60 && !a.decolou) a.fim = 'pousou';
    if (a.fim) {
        if (a.fim !== 'pousou') { audio.rasga(); cams.treme(2); } else audio.baque(0.4);
        quatorze.joga(); audio.prato(); J.gas14 = 0; J.fim = a.fim; J.epi = 0; estado('epilogo'); aviso(`${Math.round(a.distancia)} metros`, 5); if (a.fim === 'pousou') audio.viva(1, 6);
    }
}

// ---------- hangar ----------
let pedido = null;
async function hangar(id = 'numero6') {
    audio.liga(); audio.musica(true);
    if (J.estado !== 'hangar') { estado('hangar'); tela(null); $('hud').hidden = true; $('hangar').hidden = false; narra('hangar', { ja: true }); }
    const antes = J.maquina;
    J.maquina = id;
    if (id === 'demoiselle' && !demoiselle) {
        pedido ??= criaDemoiselle(mundo);
        try { demoiselle = await pedido; demoiselle.grupo.visible = false; } catch {
            pedido = null;
            if (J.maquina === id) { J.maquina = antes; $('hangarTexto').textContent = 'A Demoiselle não chegou. Confira a conexão e tente de novo.'; }
            return;
        }
    }
    if (J.estado !== 'hangar' || J.maquina !== id) return;
    balao.grupo.visible = id === 'numero6'; quatorze.grupo.visible = id === 'quatorze'; quatorze.carro.visible = false; if (demoiselle) demoiselle.grupo.visible = id === 'demoiselle';
    if (id !== 'numero6') balao.corda.visible = false;
    povo.piloto.visible = id !== 'demoiselle'; povo.farman.visible = povo.motorista.visible = false;
    const h = HANGAR[id];
    $('hangarAno').textContent = h.ano; $('hangarNome').textContent = h.nome; $('hangarFicha').textContent = h.ficha; $('hangarTexto').textContent = 'Toque num ponto dourado para saber mais. Arraste para girar.';
    $('hangarAbas').replaceChildren(...Object.entries(HANGAR).map(([k, m]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ficha'; b.textContent = m.nome; b.setAttribute('aria-pressed', String(k === id)); b.onclick = () => { audio.clique(); hangar(k); }; return b; }));
    $('hangarPontos').replaceChildren(...h.pontos.map((p, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ponto'; b.setAttribute('aria-label', p.t); b.title = p.t; b.setAttribute('aria-pressed', 'false'); b.onclick = () => { audio.clique(); for (const q of $('hangarPontos').children) q.setAttribute('aria-pressed', String(q === b)); $('hangarTexto').innerHTML = `<b>${p.t}.</b> ${p.d}`; J.ponto = i; }; return b; }));
    J.ponto = null;
    Object.assign(cams.s.orbita, { d: h.raio, yaw: 2.45, alt: id === 'numero6' ? 0.1 : 0.14 }); cams.s.dist = camera.aspect < 0.8 ? 1.45 : 1; cams.s.corte = true;
    stage.shadowRadius = 34;
    mundo.prepara(V.set(AERO.x, 60, AERO.z));
}
const EXPO = { x: AERO.x + 8, z: AERO.z + 34 };
function quadroHangar(dt) {
    const h = HANGAR[J.maquina], y = chao(EXPO.x, EXPO.z);
    let g;
    if (J.maquina === 'numero6') { balao.update({ x: EXPO.x, y: y + 1.45, z: EXPO.z, proa: 0.9, arfagem: 0, rpm: 0, leme: Math.sin(J.t * 0.4) * 0.5, guia: 0, cheio: 1, v: 1 }, dt, J.t, camera.fov, 20); g = balao.grupo; }
    else if (J.maquina === 'quatorze') { quatorze.update({ x: EXPO.x, z: EXPO.z, y: 0, proa: 0.9, arfagem: 0, rol: 0, rpm: 0, canard: Math.sin(J.t * 0.7) * 0.6, asas: Math.sin(J.t * 0.5) * 0.6, v: 0 }, dt, povo, { comCarro: false }); g = quatorze.grupo; }
    else if (demoiselle) { g = demoiselle.grupo; g.position.set(EXPO.x, y, EXPO.z); g.rotation.y = -0.9; g.updateMatrixWorld(true); }
    if (!g) return null;
    V.set(...h.alvo).applyMatrix4(g.matrixWorld);
    if (camera.aspect < 0.8) V.y -= h.raio * 0.28; // sobe a máquina para cima da ficha
    if (innerHeight <= 520 && camera.aspect > 1) { const yaw = cams.s.orbita.yaw, k = h.raio * 0.24; V.x -= Math.cos(yaw) * k; V.z += Math.sin(yaw) * k; } // deitado, a ficha ocupa a esquerda
    cams.orbita(V, dt, J.ponto == null);
    // Na volta a câmera passa por trás do galpão, que taparia a máquina: ele só aparece quando está ao fundo.
    const galpao = mundo.marcos.hangar?.grupo;
    if (galpao) galpao.visible = camera.position.distanceToSquared(galpao.position) > camera.position.distanceToSquared(g.position);
    const w = innerWidth, a = innerHeight;
    [...$('hangarPontos').children].forEach((b, i) => { A.set(...h.pontos[i].p).applyMatrix4(g.matrixWorld).project(camera); b.style.transform = `translate(${((A.x + 1) / 2 * w).toFixed(1)}px, ${((1 - A.y) / 2 * a).toFixed(1)}px)`; b.style.visibility = Math.abs(A.x) < 0.96 && Math.abs(A.y) < 0.86 ? '' : 'hidden'; });
    return g.position;
}

// ---------- quadro ----------
function pilotoNoCesto() { povo.piloto.parent.copy(balao.grupo.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(0, -0.74, -5.98)); povo.piloto.yaw = Math.PI; }

function instrumentos() {
    const p = J.painel;
    if (J.modo === 'bagatelle') {
        const a = J.aviao;
        aponta(p.dVel, a.v * 3.6 / 60, String(Math.round(a.v * 3.6))); aponta(p.dMetros, a.distancia / 240, String(Math.round(a.distancia))); aponta(p.dAlt, a.y / 9, a.y.toFixed(1).replace('.', ','));
        return;
    }
    const v = J.voo, h = Math.max(0, v.y - 27);
    aponta(p.dAlt, h / 400, `${Math.round(h)} m`);
    if (J.modo === 'livre') { const n = 12 - cartoes.falta(); aponta(p.dTempo, n / 12, `${n} de 12`); }
    else { const s = Math.floor(J.missao.t); aponta(p.dTempo, s / 1800, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); }
    aponta(p.dVar, (v.w + 3) / 6, `${v.w >= 0 ? '+' : '−'}${Math.abs(v.w).toFixed(1).replace('.', ',')}`, -110, 110);
    const l = $('cmLastro')?.querySelector('b'), tx = `${Math.round(v.lastro)} kg`;
    if (l && l.textContent !== tx) l.textContent = tx;
}
function retrato() { // o fotógrafo do jornal: balão na frente, Torre ao fundo
    const v = J.voo, a = Math.atan2(v.x, v.z), f = camera.fov;
    camera.position.set(v.x + Math.sin(a + 0.22) * 62, v.y - 3, v.z + Math.cos(a + 0.22) * 62);
    camera.up.set(0, 1, 0); camera.lookAt(v.x * 0.86, v.y - 12, v.z * 0.86); camera.fov = Math.min(100, 114.6 * Math.atan(0.72 / Math.max(0.4, camera.aspect))); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    stage.render(0.001);
    J.foto = foto(stage.renderer.domElement, 900, 506);
    camera.fov = f; camera.updateProjectionMatrix();
}

let quadros = 0, largura = 0, altura = 0;
let mira = 3.4; // altura do ponto de mira no dirigível
function quadro(dtBruto) {
    const dt = Math.min(0.05, dtBruto || 0.016);
    const { width, height } = stage.renderer.domElement;
    if (width !== largura || height !== altura) { largura = width; altura = height; if (J.pausado) stage.render(0.001); } // girar o aparelho apaga o canvas
    if (J.pausado) return;
    J.t += dt; quadros++;
    if (!J.mudoFila) andaFila();
    let foco = null, som = { vento: 3, povo: 0 };
    const e = J.estado;
    if (e === 'menu' || e === 'fim' && J.modo !== 'bagatelle' && !J.voo) {
        const o = 2.42 + Math.sin(J.t * 0.035) * 0.42, R = 205; // sempre do lado iluminado da Torre
        const v = { x: Math.cos(o) * R, z: Math.sin(o) * R, y: 262 + Math.sin(J.t * 0.11) * 5, proa: o + Math.PI + 0.1, arfagem: 0.05 + Math.sin(J.t * 0.2) * 0.02, rpm: 1, v: 7, leme: 0.3, cheio: 1, guia: 26, vx: 0, vz: 0 };
        balao.update(v, dt, J.t, camera.fov, 60); pilotoNoCesto();
        // balão e Torre lado a lado, à direita do texto (ou acima dele, em pé)
        const largo = camera.aspect > 1, a = o + (largo ? 0.13 : 0.1), D = R + (largo ? 78 : 66);
        camera.position.set(Math.cos(a) * D, v.y + 3, Math.sin(a) * D);
        const rumo = (x, z) => Math.atan2(z - camera.position.z, x - camera.position.x), rb = rumo(v.x, v.z), rt = rumo(0, 0);
        const meio = rb + Math.atan2(Math.sin(rt - rb), Math.cos(rt - rb)) * (largo ? 0.42 : 0.5), fov = largo ? 50 : 62;
        const vira = largo ? Math.atan(0.44 * Math.tan(fov / 114.6) * camera.aspect) : 0;
        V.set(camera.position.x + Math.cos(meio - vira) * 100, camera.position.y - (largo ? 11 : 44), camera.position.z + Math.sin(meio - vira) * 100);
        cams.parada(camera.position.clone(), V.clone(), fov);
        foco = balao.grupo.position; som = { m6: 0.35, dist: 120, vento: 2, povo: 0 };
    } else if (e === 'hangar') { foco = quadroHangar(dt); if (J.maquina === 'numero6') pilotoNoCesto(); som = { vento: 1.5, povo: 0.25 }; }
    else if (J.modo === 'bagatelle') {
        const a = J.aviao;
        if (e === 'voo') voa14(dt); else if (e === 'epilogo') epilogo(dt);
        quatorze.update(a, dt, povo);
        const y = chao(a.x, a.z) + a.y, alvo = { x: a.x, y, z: a.z, proa: a.proa };
        if (J.cam === 'bordo') cams.bordo(quatorze.grupo, V.set(0, 2.95, -0.25), dt);
        else if (J.cam === 'cine') cams.cinema(alvo, dt, { centro: 2, raio: 34 });
        else cams.segue(alvo, { tam: camera.aspect < 0.8 ? 21 : 17, centro: 2.1, alto: 0.13, lado: -0.62, frente: 0.12, ritmo: 2, fov: 50 }, dt);
        foco = quatorze.grupo.position; som = { m14: a.rpm, dist: camera.position.distanceTo(foco), vento: a.v * 0.6, povo: povo.rumor(camera.position) };
        instrumentos();
    } else if (J.voo) {
        const v = J.voo;
        if (e === 'voo') voa(dt); else if (e === 'epilogo') epilogo(dt);
        if (e === 'solo') v.rpm = Math.min(0.4, v.rpm + dt * 0.2);
        balao.update(v, dt, J.t, camera.fov, camera.position.distanceTo(balao.grupo.position)); pilotoNoCesto();
        if (J.missao && !J.foto && J.minT < 200 && J.estado === 'voo') { mundo.update(camera.position, J.t); povo.update(camera, balao.grupo.position, J.t, dt); retrato(); }
        const falha = v.motor < 0.5;
        // em pé os relógios ocupam o meio da tela: em voo a mira desce e o balão sobe para cima deles
        mira += ((e !== 'solo' && camera.aspect < 0.8 ? -3 : 3.4) - mira) * (1 - Math.exp(-dt * 1.2));
        if ((J.estado === 'epilogo') && J.pontoCam && (J.fim === 'premio' || J.fim === 'tarde')) { V.copy(balao.grupo.position); V.y = J.pontoCam.y + (V.y + 3 - J.pontoCam.y) * 0.58; cams.parada(J.pontoCam, V, camera.aspect < 0.8 ? 74 : 58); }
        else if (J.cam === 'bordo') cams.bordo(balao.grupo, V.set(0, 0.93, -6.15), dt);
        else if (J.cam === 'cine') cams.cinema({ ...v }, dt, { centro: 4, raio: 85 });
        else cams.segue(v, { tam: (camera.aspect < 0.8 ? 58 : 44) * (e === 'solo' ? 0.8 : 1), centro: mira, alto: e === 'solo' ? 0.1 : 0.2, lado: e === 'solo' ? -0.95 : 0.16, frente: 0.3, ritmo: 1 + J.k * 0.25 }, dt);
        foco = balao.grupo.position;
        som = { m6: v.rpm, falha, dist: camera.position.distanceTo(foco), vento: v.v + 1, povo: povo.rumor(camera.position) };
        if (e === 'solo' || e === 'voo') {
            instrumentos();
            const pn = J.missao?.pane;
            if (pn) { const x = ponteiro(pn, dt); $('paneAgulha').style.left = `${(x * 100).toFixed(1)}%`; $('paneFaixa').style.left = `${((pn.centro - pn.larg / 2) * 100).toFixed(1)}%`; $('paneFaixa').style.width = `${(pn.larg * 100).toFixed(1)}%`; $('pane').dataset.castigo = String(pn.castigo > 0); }
            let alvo = null;
            if (J.modo === 'livre') {
                const q = cartoes.proximo(v);
                if (q) alvo = [V.set(q.x, q.y + 12, q.z), q.lugar, q.d];
                const c = cartoes.update(v, camera, J.t, dt);
                if (c) { dados.postais.push(c.id); guarda(); audio.postal(); cartao(CURIOSIDADES.find((x) => x.id === c.c), c.lugar); if (!cartoes.falta()) J.album = 9; }
                if (J.album && e === 'voo' && (J.album -= dt) <= 0) { estado('epilogo'); fecha(); }
            } else if (J.missao.fase === 'volta') alvo = [V.set(AERO.x, AERO.chao + 45, AERO.z), 'Aéro-Club', J.missao.dist];
            else { const d = Math.hypot(v.x, v.z); alvo = [V.set(TORRE.x, TORRE.topo + 14, TORRE.z), d < 700 ? `${[1, 2, 4, 8].filter((b) => J.missao.lados & b).length} de 4 lados` : 'Torre Eiffel', d]; }
            cams.fecha(dt); // o marcador precisa da câmera deste quadro
            if (alvo && e === 'voo') marcador(camera, alvo[0], innerWidth, innerHeight, alvo[1], alvo[2]); else $('alvo').hidden = $('seta').hidden = true;
        } else $('alvo').hidden = $('seta').hidden = true;
    }
    cams.fecha(dt);
    if (gotas.t < 4) { gotas.t += dt; const p = gotas.m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const q = gotas.v[i]; q.y -= 9 * dt; q.multiplyScalar(1 - dt * 0.6); p.setXYZ(i, p.getX(i) + q.x * dt, p.getY(i) + q.y * dt, p.getZ(i) + q.z * dt); } p.needsUpdate = true; gotas.m.material.opacity = 0.75 * Math.max(0, 1 - gotas.t / 2.5); }
    gotas.m.visible = gotas.t < 2.5;
    const b = balao.grupo.position, s = sombraBalao;
    s.uBalao.value.set(b.x, b.y + CENTRO, b.z, balao.grupo.visible && b.y - chao(b.x, b.z) > 55 ? 1 : 0);
    s.uEixo.value.set(0, 0, 1).transformDirection(balao.grupo.matrixWorld);
    mundo.update(camera.position, J.t);
    povo.update(camera, foco, J.t, dt);
    audio.quadro(som);
    stage.focus = foco;
    stage.render(dt);
    if (J.querFoto) { J.querFoto = false; const lugar = J.modo === 'bagatelle' ? 'O 14-Bis em Bagatelle, 1906' : 'O Nº 6 sobre Paris, 1901'; postal(stage.renderer.domElement, lugar).then((c) => baixa(c, 'santos-dumont-postal.jpg')); aviso('Cartão-postal salvo', 1.6); audio.clique(); }
}

// ---------- início ----------
const progresso = (v, t) => { $('loadingFill').style.transform = `scaleX(${v})`; if (t) $('loadingText').textContent = `${t}…`; };
async function inicia() {
    estado('carregando');
    const q = new URLSearchParams(location.search).get('q') ?? (dados.qualidade === 'auto' ? undefined : dados.qualidade);
    mundo = await criaMundo({ canvas: $('scene'), tier: q, passo: progresso });
    if (!mundo) throw new Error('webgl');
    ({ stage, camera } = mundo);
    progresso(0.75, 'Costurando a seda do Nº 6');
    [balao, quatorze] = await Promise.all([criaDirigivel(mundo), criaQuatorze(mundo)]);
    if (mundo.tier === 'low') { // celular: só o balão e a gente fazem sombra; pontes, roda e treliça do Nº 6 não
        for (const g of [balao.grupo, mundo.marcos.roda?.grupo, stage.scene.getObjectByName('pontes')]) g?.traverse((o) => { if (o.isMesh && o.name !== 'involucro') o.castShadow = false; });
    }
    progresso(0.86, 'Chamando a comissão e os curiosos');
    povo = await criaPovo(mundo);
    cams = criaCameras(camera, $('scene'));
    cartoes = criaPostais(mundo, new Set(dados.postais));
    criaGotas();
    progresso(0.95, 'Esperando o vento');
    mundo.prepara(V.set(-180, 262, 140));
    audio.volume(dados.volume / 100); audio.mudo(dados.mudo);
    // compila tudo com as duas aeronaves visíveis para não engasgar na primeira troca
    quatorze.mostra(true);
    await stage.warmup?.();
    menu();
    let antes = performance.now();
    const laco = () => { const n = performance.now(), d = (n - antes) / 1000; antes = n; if (!window.__sdParado) quadro(d); };
    if (window.LabRuntime?.bindThreeLoop) window.LabRuntime.bindThreeLoop(stage.renderer, laco); else stage.renderer.setAnimationLoop(laco);
    progresso(1);
    window.__sd = { J, mundo, balao, quatorze, povo, cams, cartoes, comeca, evento, hangar, menu, largar, quadro, acao, dados, tecla };
}

for (const b of document.querySelectorAll('[data-modo]')) b.addEventListener('click', () => {
    audio.liga(); audio.clique();
    if (b.dataset.modo === 'album') { montaAlbum(); tela('albumOverlay'); $('albumFecha').focus(); audio.musica(true); } else if (b.dataset.modo === 'hangar') hangar(); else comeca(b.dataset.modo);
});
$('albumFecha').onclick = () => tela('menuOverlay');
$('hangarSai').onclick = menu;
$('btLargar').onclick = largar;
$('btPane').addEventListener('pointerdown', (e) => { e.preventDefault(); faisca(); });
$('btPane').addEventListener('click', (e) => { if (!e.detail) faisca(); }); // Enter e leitor de tela
// Depois do clique no HUD, Espaço volta a ser o comando de voo.
$('hud').addEventListener('click', (e) => { if (e.detail && !J.pausado && e.target.closest('button')) $('scene').focus({ preventScroll: true }); });
$('btPausa').onclick = () => pausa(); $('btContinua').onclick = () => pausa(false);
$('btCamera').onclick = trocaCam; $('btFoto').onclick = cartaoPostal; $('btSom').onclick = som;
$('btRecomeca').onclick = $('btDeNovo').onclick = () => { J.pausado = false; audio.pausa(false); comeca(J.modo); };
$('btMenuPausa').onclick = $('btMenuFim').onclick = menu;
$('btJornal').onclick = () => J.jornal && baixa(J.jornal, 'santos-dumont-jornal.jpg');
$('cartaoFecha').onclick = () => { $('cartao').hidden = true; };
$('btTenta').onclick = () => location.reload();
$('scene').addEventListener('click', () => { if (J.estado === 'epilogo' && J.epi > 2.5 && cams.clicou()) fecha(); });
$('qualidade').value = dados.qualidade; $('qualidade').onchange = (e) => { dados.qualidade = e.target.value; guarda(); location.reload(); };
$('volume').value = dados.volume; $('volumeValor').textContent = dados.volume;
$('volume').oninput = (e) => { dados.volume = +e.target.value; $('volumeValor').textContent = dados.volume; audio.volume(dados.volume / 100); guarda(); };
for (const k of ['assistida', 'narracao']) { $(k).checked = dados[k]; $(k).onchange = (e) => { dados[k] = e.target.checked; guarda(); }; }
$('btSom').setAttribute('aria-pressed', String(!dados.mudo));
document.addEventListener('visibilitychange', () => { if (document.hidden) pausa(true); if (!J.pausado) audio.pausa(document.hidden); });

inicia().catch(erro);
