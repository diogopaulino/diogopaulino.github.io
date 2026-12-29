// A mesa, a luz, o aparelho e os cartuchos. Trabalha em milímetros: a frente do aparelho fica em z = D / 2 e o
// centro dele em (0, 0). O enquadramento diz quantos pixels vale um milímetro na frente e em que ponto da tela
// ela cai; a câmera olha sempre de frente e só o plano de projeção desliza, então nada entorta nas bordas.
//
// Custo: a cena só é redesenhada quando algo se move. Durante a partida, apenas o retângulo do visor é refeito.
import * as THREE from 'three';
import { criaAparelho, criaCartucho, CARTUCHO, COMANDOS, VISOR, W, H, D, borra } from './modelo.js?v=2';
import { criaEnfeites } from './enfeites.js?v=1';
import { acendeForno } from './materia.js?v=2';
import { criaMesa } from './mesa.js?v=1';
import { rotulo } from './rotulos.js?v=1';
import { LARG, ALT } from './visor.js?v=1';

const ABERTURA = 21, FRENTE = D / 2, MESA = -D / 2 - .1, PI = Math.PI;
const TAN = Math.tan(ABERTURA * PI / 360);
const suave = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const chega = t => 1 - (1 - t) ** 3;
const cai = t => t * t;
const mistura = (a, b, t) => a + (b - a) * t;

export function criaCena(tela, ids, { fino = true, calmo = false, som = () => {}, virou = () => {} } = {}) {
    const render = new THREE.WebGLRenderer({ canvas: tela, antialias: true, preserveDrawingBuffer: true });
    render.toneMapping = THREE.NeutralToneMapping;
    render.shadowMap.enabled = true;
    render.shadowMap.type = THREE.PCFShadowMap;
    render.shadowMap.autoUpdate = false;
    acendeForno(render);
    const cena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(ABERTURA, 1, 5, 2000);
    camera.layers.enable(1);

    // ------------------------------------------------------------ visor
    const lcd = new Uint8Array(LARG * ALT), pontos = new Float32Array(LARG * ALT);
    const texVisor = new THREE.DataTexture(lcd, LARG, ALT, THREE.RedFormat);
    texVisor.minFilter = texVisor.magFilter = THREE.LinearFilter;
    texVisor.unpackAlignment = 1;
    const gb = criaAparelho({ fino, texturaVisor: texVisor });
    cena.add(gb.raiz);
    for (const o of [gb.visor, gb.vidro]) o.layers.enable(1);

    // ------------------------------------------------------------ luz
    const sol = new THREE.DirectionalLight('#fff', 1);
    sol.castShadow = true;
    sol.shadow.mapSize.setScalar(fino ? 2048 : 1024);
    sol.shadow.radius = fino ? 5 : 3;
    sol.shadow.normalBias = .5;
    sol.shadow.bias = -.0004;
    const volta = new THREE.DirectionalLight('#cfe0ff', .2);
    volta.position.set(200, -60, 260);
    cena.add(sol, sol.target, volta);
    sol.layers.enable(1); volta.layers.enable(1);

    // O que se reflete no plástico e no acrílico: um quarto com janela à esquerda e a luminária à direita.
    const pmrem = new THREE.PMREMGenerator(render), quartos = {};
    function quarto(noite) {
        if (quartos[+noite]) return quartos[+noite];
        const s = new THREE.Scene(), luz = (cor, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(k), side: THREE.DoubleSide });
        const sala = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), ['#a6a19b', '#8e8a85', '#dedbd6', '#6e5e50', '#b9b5af', '#4a443d'].map(c => { const m = luz(c, noite ? .26 : 1.12); m.side = THREE.BackSide; return m; }));
        s.add(sala);
        const poe = (w, h, x, y, z, cor, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), luz(cor, k)); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
        // Quatro vidros separados pela esquadria.
        for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) poe(2.7, 3, -8.8, 3.2 + j * 3.3, 3 + i * 3, noite ? '#5470b8' : '#eaf3ff', noite ? .8 : 7);
        poe(3, 3, 7, 7.6, 5, '#ffe0b8', noite ? 9 : 2.4);
        // Rebatida do teto: é ela que risca o brilho comprido nas pilhas.
        poe(15, 2.6, 0, 8.8, 4.6, noite ? '#ffd9ae' : '#fff8ec', noite ? 1.1 : 4.2);
        return quartos[+noite] = pmrem.fromScene(s, .03).texture;
    }

    // ------------------------------------------------------------ mesa
    const mesa = criaMesa(MESA, fino);
    cena.add(mesa.tampo);

    // Sombra de contato: escurece a fresta entre a peça e a mesa, onde a luz do quarto não chega.
    const manchas = {};
    function contato(w, h, folga) {
        const k = `${w}x${h}`;
        manchas[k] ||= (() => {
            const c = document.createElement('canvas'), e = 2; c.width = (w + folga * 2) * e; c.height = (h + folga * 2) * e;
            const x = c.getContext('2d'); x.scale(e, e);
            for (const [b, a] of [[folga * .42, .5], [folga * .13, .6]]) borra(x, b * e, `rgba(18,8,2,${a})`, () => { x.beginPath(); x.roundRect(folga, folga, w, h, 5); x.fill(); });
            const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
        })();
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w + folga * 2, h + folga * 2), new THREE.MeshBasicMaterial({ map: manchas[k], transparent: true, depthWrite: false }));
        m.position.z = MESA + .05;
        cena.add(m);
        return m;
    }
    const sobAparelho = contato(W, H, 14);

    // ------------------------------------------------------------ cartuchos
    const carts = {};
    ids.forEach((id, i) => {
        const g = criaCartucho(rotulo(id), fino);
        cena.add(g);
        carts[id] = { id, g, sombra: contato(CARTUCHO.w, CARTUCHO.h, 9), casa: { x: 160, y: 0, s: 1, gira: [-.035, .028, .012, -.022, .034, -.012, .02][i % 7] }, m: 0, fora: 0, ergue: 0, alvoErgue: 0 };
    });
    let dentro = null;

    // ------------------------------------------------------------ enfeites
    const enfeites = criaEnfeites(cena, contato, MESA, fino);

    // ------------------------------------------------------------ estado
    const pose = { giro: 0, tomba: 0, sobe: 0, bate: 0 };
    let larg = 1, alto = 1, sujo = true, visorSujo = true, noite = false, ocupado = false, pressa = 1, rumo = 0;
    let quadro = { k: 4, ax: 0, ay: 0, cx: 0, cy: 0 };
    const andamentos = [];
    const agita = () => { sujo = true; render.shadowMap.needsUpdate = true; };

    function anima(dura, passo, curva = suave) {
        if (calmo) { passo(1); agita(); return Promise.resolve(); }
        return new Promise(fim => andamentos.push({ t: 0, dura, passo, curva, fim }));
    }
    const espera = ms => anima(ms, () => {});

    const altura = k => alto / (2 * k * TAN);
    function enquadra(q) {
        quadro = q;
        const d = altura(q.k);
        camera.position.set(q.ax, q.ay, FRENTE + d);
        camera.near = Math.max(4, d - 170); camera.far = d + 160;
        camera.setViewOffset(larg, alto, larg / 2 - q.cx, alto / 2 - q.cy, larg, alto);
        const v = Math.max(larg, alto) / q.k * .75, s = sol.shadow.camera;
        Object.assign(s, { left: -v, right: v, top: v, bottom: -v, near: 60, far: 900 });
        s.updateProjectionMatrix();
        sol.target.position.set(q.ax + (larg / 2 - q.cx) / q.k, q.ay - (alto / 2 - q.cy) / q.k, 0);
        sol.position.copy(sol.target.position).add(new THREE.Vector3(-190, 230, 330));
        agita();
    }
    /** Pixel de um ponto do mundo no enquadramento q. */
    function projeta(x, y, z, q = quadro) {
        const d = altura(q.k), f = d / (d + FRENTE - z);
        return [q.cx + (x - q.ax) * q.k * f, q.cy - (y - q.ay) * q.k * f, q.k * f];
    }

    // Pousado na mesa quando está reto; na volta sobe só o quanto a quina precisa para não raspar.
    function assenta() {
        const s = Math.abs(Math.sin(pose.giro)), c = Math.abs(Math.cos(pose.giro)), t = Math.abs(Math.sin(pose.tomba));
        const sobe = W / 2 * s + D / 2 * (c - 1) + H / 2 * t + s * 7 + pose.sobe;
        gb.raiz.position.set(0, pose.bate, sobe);
        gb.raiz.rotation.set(pose.tomba, pose.giro, 0);
        gb.raiz.updateMatrixWorld();
        sobAparelho.scale.set(mistura(1, Math.max(.35, c + s * D / W), .9), 1, 1);
        sobAparelho.material.opacity = 1 / (1 + sobe * .06);
    }
    const lugar = new THREE.Vector3(), giroLugar = new THREE.Quaternion(), meiaVolta = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), PI);
    const mesaPos = new THREE.Vector3(), mesaGiro = new THREE.Quaternion(), eixoZ = new THREE.Vector3(0, 0, 1);
    function poeCartucho(c) {
        const { casa, g, sombra } = c, z = MESA + CARTUCHO.d / 2 * casa.s;
        mesaPos.set(casa.x, casa.y, z + c.ergue * 9);
        mesaGiro.setFromAxisAngle(eixoZ, casa.gira * (1 - c.ergue));
        lugar.copy(gb.encaixe); lugar.y += c.fora;
        gb.raiz.localToWorld(lugar);
        giroLugar.copy(gb.raiz.quaternion).multiply(meiaVolta);
        const m = c.m;
        g.position.lerpVectors(mesaPos, lugar, m);
        g.position.z += Math.sin(m * PI) * 46;
        g.quaternion.slerpQuaternions(mesaGiro, giroLugar, m);
        g.scale.setScalar(mistura(casa.s, 1, m));
        sombra.visible = m < .98;
        sombra.position.set(g.position.x, g.position.y, MESA + .04);
        sombra.rotation.z = casa.gira;
        sombra.scale.setScalar(casa.s * (1 + c.ergue * .05));
        sombra.material.opacity = (1 - c.ergue * .45) * Math.max(0, 1 - m * 2.5);
    }

    // ------------------------------------------------------------ giro e troca
    const perto = a => Math.round(a / PI) * PI;
    const deCostas = () => Math.abs(Math.round(pose.giro / PI)) % 2 === 1;
    let pegou = null;

    function vira(costas = !deCostas(), sentido = 1) {
        if (ocupado) return Promise.resolve();
        const de = pose.giro, para = perto(de) + (costas === deCostas() ? 0 : sentido * PI), t0 = pose.tomba;
        if (Math.abs(para - de) > .3) som('gira');
        ocupado = true;
        virou(costas, true);
        return anima(calmo ? 0 : 260 + 560 * Math.abs(para - de) / PI, t => { pose.giro = mistura(de, para, t); pose.tomba = mistura(t0, 0, t); }).then(() => {
            pose.giro = costas ? PI : 0;
            ocupado = false;
            som('pancada');
            virou(costas, false);
        });
    }

    async function voa(c, para, dura) { const de = c.m; await anima(dura, t => { c.m = mistura(de, para, t); }); }

    async function troca(id, aoVoltar) {
        if (ocupado || dentro === id) return false;
        ocupado = true;
        const novo = carts[id], velho = carts[dentro];
        gb.energia(0);
        if (calmo) {
            if (velho) velho.m = velho.fora = 0;
            Object.assign(novo, { m: 1, fora: 0, ergue: 0, alvoErgue: 0 });
            pose.giro = pose.tomba = 0;
        } else {
            const de = pose.giro, t0 = pose.tomba;
            som('gira');
            novo.alvoErgue = 0;
            const costas = anima(680, t => { pose.giro = mistura(de, PI, t); pose.tomba = mistura(t0, 0, t); pose.sobe = t * 12; });
            if (velho) {
                await espera(430);
                som('solta');
                await anima(260, t => { velho.fora = t * 66; }, cai);
                velho.fora = 0;
                // Parte de onde a mão o largou: o deslocamento some no caminho até a mesa.
                const topo = 66; velho.fora = topo;
                anima(560, t => { velho.m = 1 - t; velho.fora = topo * (1 - t); });
            } else await espera(260);
            novo.fora = 70;
            await voa(novo, 1, 620);
            await costas;
            await anima(230, t => { novo.fora = 70 * (1 - t); }, cai);
            som('encaixa');
            navigator.vibrate?.(18);
            await anima(150, t => { pose.bate = -1.8 * Math.sin(t * PI); }, x => x);
            await espera(90);
            som('gira');
            aoVoltar?.();
            await anima(640, t => { pose.giro = mistura(PI, PI * 2, t); pose.sobe = 12 * (1 - t); });
            pose.giro = pose.sobe = pose.bate = 0;
            som('pancada');
            await espera(110);
        }
        dentro = id;
        som('chave');
        await anima(110, t => gb.energia(t), x => x);
        ocupado = false;
        pressa = 1;
        return true;
    }

    // ------------------------------------------------------------ desenho
    function recorteVisor() {
        const z = FRENTE - 1.8, x0 = VISOR.x + VISOR.margem[0] - .3 - W / 2, y0 = H / 2 - VISOR.y - VISOR.margem[1] + .3;
        const [a, b] = projeta(x0, y0, z), [c, d] = projeta(x0 + 47.6, y0 - 43.6, z);
        return [Math.floor(a), Math.floor(alto - d), Math.ceil(c - a) + 1, Math.ceil(d - b) + 1];
    }
    // O atalho do visor só vale com o aparelho reto: inclinado, o retângulo pegaria a lente em volta.
    const reto = () => !(pose.giro % (2 * PI)) && !pose.tomba && !pose.sobe && !pose.bate;
    function desenha() {
        if (sujo || (visorSujo && !reto())) {
            camera.layers.enableAll();
            render.setScissorTest(false);
            render.autoClear = true;
            render.render(cena, camera);
        } else if (visorSujo) {
            camera.layers.set(1);
            render.setScissor(...recorteVisor());
            render.setScissorTest(true);
            render.autoClear = false;
            render.clearDepth();
            render.render(cena, camera);
        }
        sujo = visorSujo = false;
    }

    enquadra(quadro);
    assenta();

    return {
        render, cena, gb, carts, pose, COMANDOS,
        pronta: mesa.pronta,
        get ocupado() { return ocupado; },
        get dentro() { return dentro; },
        get deCostas() { return deCostas(); },
        get quadro() { return quadro; },
        projeta, vira, troca,

        mede(w, h, dpr) {
            larg = w; alto = h;
            render.setPixelRatio(dpr);
            render.setSize(w, h, false);
            camera.aspect = w / h;
        },
        /** Vai até o enquadramento pedido; com dura = 0, chega na hora. */
        vai(q, dura = 0) {
            const este = ++rumo; // um destino novo cancela o anterior: girar o celular no meio do caminho não pode voltar atrás
            if (!dura || calmo) { enquadra(q); return Promise.resolve(); }
            const de = { ...quadro };
            return anima(dura, t => este === rumo && enquadra(Object.fromEntries(Object.keys(q).map(k => [k, k === 'k' ? 1 / mistura(1 / de.k, 1 / q.k, t) : mistura(de[k], q[k], t)]))));
        },
        arruma(casas) { for (const id in casas) Object.assign(carts[id].casa, casas[id]); agita(); },
        enfeita: (lugares) => { enfeites(lugares); agita(); },
        /** Posição do cartucho em repouso, em pixels do enquadramento q. */
        caixa(id, q = quadro) {
            const { x, y, s } = carts[id].casa, [px, py, k] = projeta(x, y, MESA + CARTUCHO.d * s, q);
            return { x: px - CARTUCHO.w * s * k / 2, y: py - CARTUCHO.h * s * k / 2, w: CARTUCHO.w * s * k, h: CARTUCHO.h * s * k };
        },
        realca(id) { for (const c of Object.values(carts)) c.alvoErgue = c.id === id && c.id !== dentro && !ocupado ? 1 : 0; },
        apressa() { if (ocupado) pressa = 4; },
        /** Milímetros da frente do aparelho sob um pixel, ou null se ele não está de frente e parado. */
        toque(px, py) {
            if (ocupado || Math.abs(pose.giro) > .02 || pegou) return null;
            return { x: (px - quadro.cx) / quadro.k + quadro.ax + W / 2, y: H / 2 - quadro.ay + (py - quadro.cy) / quadro.k };
        },
        sobre(px, py) {
            const [cx, cy, k] = projeta(0, 0, 0);
            return Math.abs(px - cx) < W / 2 * k && Math.abs(py - cy) < H / 2 * k;
        },
        pega() { if (ocupado) return false; pegou = { giro: pose.giro, tomba: pose.tomba, v: 0 }; return true; },
        arrasta(dx, dy, v) {
            if (!pegou) return;
            pegou.v = v;
            pose.giro = pegou.giro + dx / (W * quadro.k) * PI * .9;
            pose.tomba = Math.max(-.42, Math.min(.42, dy / (H * quadro.k) * 1.3));
            agita();
        },
        larga() {
            if (!pegou) return;
            const antes = pegou.giro, empurra = pose.giro + Math.max(-1.3, Math.min(1.3, pegou.v * .32));
            pegou = null;
            const para = Math.max(-1, Math.min(1, Math.round((empurra - antes) / PI)));
            // Reaproveita o giro animado a partir de onde o dedo soltou.
            const base = Math.round(antes / PI), costas = Math.abs(base + para) % 2 === 1, de = pose.giro, alvo = (base + para) * PI, t0 = pose.tomba;
            ocupado = true;
            virou(costas, true);
            return anima(180 + 380 * Math.min(1, Math.abs(alvo - de) / PI), t => { pose.giro = mistura(de, alvo, t); pose.tomba = mistura(t0, 0, t); }, chega).then(() => {
                pose.giro = costas ? PI : 0; ocupado = false;
                som('pancada');
                virou(costas, false);
            });
        },
        abertura() {
            if (calmo) return;
            pose.giro = -PI * .92; pose.tomba = .16;
            ocupado = true;
            return anima(1250, t => { pose.giro = mistura(-PI * .92, 0, t); pose.tomba = mistura(.16, 0, t); pose.sobe = 26 * (1 - t); }).then(() => { pose.giro = pose.tomba = pose.sobe = 0; ocupado = false; });
        },
        botoes: p => gb.botoes(p),
        energia(q) { gb.energia(q); agita(); },
        gira(volume, contraste) { gb.volume.rotation.y = volume * 4.6; gb.contraste.rotation.y = contraste * 4.6; gb.uniforms.contraste.value = .55 + contraste * .7; agita(); },
        tema(escuro) {
            noite = escuro;
            cena.environment = quarto(escuro);
            cena.environmentIntensity = escuro ? 1.7 : .78;
            sol.color.set(escuro ? '#ffe3c2' : '#fffaf3');
            sol.intensity = escuro ? 1.75 : 2.3;
            volta.color.set(escuro ? '#5f7dd6' : '#dfe9ff');
            volta.intensity = escuro ? .32 : .2;
            mesa.tema(escuro);
            gb.uniforms.luz.value = escuro ? .86 : 1;
            agita();
        },
        /** Recebe os tons 0 a 3 do jogo. O cristal demora a clarear, como no original: sobra um rastro curto. */
        mostra(px) {
            let mudou = false;
            for (let o = 0; o < lcd.length; o++) {
                const a = px[o] * 85, v = pontos[o];
                if (a === v) continue;
                pontos[o] = Math.abs(a - v) < .5 ? a : a > v ? v + (a - v) * .72 : v + (a - v) * .5;
                if (lcd[o] !== (pontos[o] | 0)) { lcd[o] = pontos[o]; mudou = true; }
            }
            if (mudou) texVisor.needsUpdate = visorSujo = true;
        },
        /** Um quadro da página. Devolve true se redesenhou a cena inteira. */
        quadroNovo(dt) {
            for (let i = andamentos.length - 1; i >= 0; i--) {
                const a = andamentos[i];
                a.t += dt * 1000 * pressa;
                const t = Math.min(1, a.t / a.dura);
                a.passo(a.curva(t));
                agita();
                if (t === 1) { andamentos.splice(i, 1); a.fim(); }
            }
            if (gb.anima(dt)) sujo = true;
            for (const c of Object.values(carts)) {
                const d = c.alvoErgue - c.ergue;
                if (Math.abs(d) > .003) { c.ergue += calmo ? d : d * (1 - Math.exp(-dt * 16)); agita(); } else c.ergue = c.alvoErgue;
            }
            const inteira = sujo;
            if (sujo) { assenta(); for (const c of Object.values(carts)) poeCartucho(c); }
            desenha();
            return inteira;
        },
        redesenha: agita,
        info: () => render.info
    };
}
