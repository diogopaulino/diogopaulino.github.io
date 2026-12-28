/**
 * Fitas em WebGL sobre a loja renderizada em Cycles.
 *
 * Duas cenas no mesmo canvas transparente. BALCÃO usa a câmera da loja, no recorte que o CSS fez, e
 * a luz medida em cima do tampo (luz.bin): fita que chega, caixa indicada e rebobinadora caem na
 * madeira com perspectiva e sombra. MÃO tem câmera própria e mostra uma caixa ou fita de perto, que
 * gira com o dedo. Só há quadro novo enquanto algo se mexe.
 *
 * CARRETÉIS  a fita tem comprimento fixo, então a área de um rolo mais a do outro é constante:
 *   r = √(R_cubo² + p · (R_cheio² − R_cubo²)), com p a parte da fita naquele lado. Rebobinada = tudo
 *   no carretel da esquerda.
 */

import * as THREE from '../../shared/vendor/three-0.185.1/build/three.module.min.js';
import { VISTAS } from './layout.js?v=1';
import { GENEROS } from './filmes.js?v=1';

const V = VISTAS.balcao;
const RAD = Math.PI / 180;
const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const at = (x, y, z = V.tampo) => new THREE.Vector3(x, z, -y);
const lerp = (a, b, t) => a + (b - a) * t;
const suave = (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const CAIXA = { w: .105, h: .19, d: .027 };
const FITA = { w: .187, h: .103, d: .025 };
const CUBO = .0125;
const CHEIO = .0315;
const COR = { acao: '#c4161c', terror: '#2b1238', comedia: '#d98a00', romance: '#a8306c', ficcao: '#1b4b9c', infantil: '#178048' };

function quebra(ctx, texto, largura) {
    const linhas = [''];
    for (const palavra of texto.split(' ')) {
        const tenta = `${linhas.at(-1)} ${palavra}`.trim();
        if (ctx.measureText(tenta).width > largura) linhas.push(palavra);
        else linhas[linhas.length - 1] = tenta;
    }
    return linhas;
}

/** Verso da caixa: sinopse, ficha técnica e código de barras inventado. */
function verso(fm, frente) {
    const c = document.createElement('canvas');
    c.width = 660;
    c.height = 1200;
    const g = c.getContext('2d');
    g.fillStyle = '#0d0c10';
    g.fillRect(0, 0, 660, 1200);
    g.save();
    g.beginPath();
    g.rect(40, 40, 580, 330);
    g.clip();
    g.filter = 'saturate(.8) brightness(.85)';
    g.drawImage(frente, 0, 150, 440, 250, 40, 40, 580, 330);
    g.restore();
    g.fillStyle = COR[fm.g];
    g.fillRect(40, 370, 580, 10);
    g.fillStyle = '#f6f1e4';
    g.font = '700 40px Outfit, sans-serif';
    let y = 440;
    for (const l of quebra(g, fm.titulo, 580)) {
        g.fillText(l, 40, y);
        y += 46;
    }
    g.font = 'italic 400 28px Outfit, sans-serif';
    g.fillStyle = '#e9b949';
    for (const l of quebra(g, `“${fm.frase}”`, 580)) {
        g.fillText(l, 40, y);
        y += 36;
    }
    g.font = '400 30px Outfit, sans-serif';
    g.fillStyle = '#dcd6ca';
    y += 16;
    for (const l of quebra(g, fm.sinopse, 580)) {
        g.fillText(l, 40, y);
        y += 40;
    }
    g.fillStyle = '#1d1b22';
    g.fillRect(0, 1010, 660, 190);
    g.fillStyle = fm.idade ? '#c4161c' : '#178048';
    g.fillRect(40, 1040, 92, 92);
    g.fillStyle = '#fff';
    g.font = '700 48px Outfit, sans-serif';
    g.textAlign = 'center';
    g.fillText(fm.idade || 'L', 86, 1103);
    g.textAlign = 'left';
    g.font = '500 28px Outfit, sans-serif';
    [GENEROS[fm.g], `${fm.min} min · ${fm.ano}`, fm.som === 'D' ? 'Dublado' : 'Legendado'].forEach((t, i) => g.fillText(t, 156, 1062 + i * 34));
    g.fillStyle = '#fff';
    g.fillRect(430, 1036, 190, 104);
    g.fillStyle = '#111';
    let n = [...fm.id].reduce((s, l) => (s * 31 + l.charCodeAt(0)) >>> 0, 7);
    for (let x = 442; x < 606;) {
        n = (n * 1103515245 + 12345) >>> 0;
        const w = 2 + (n >>> 16) % 4;
        g.fillRect(x, 1046, w, 84);
        x += w + 2 + (n >>> 20) % 4;
    }
    return c;
}

function retangulo(w, h, r, forma = new THREE.Shape(), cx = 0, cy = 0) {
    const x = cx - w / 2;
    const y = cy - h / 2;
    forma.moveTo(x + r, y);
    forma.lineTo(x + w - r, y);
    forma.quadraticCurveTo(x + w, y, x + w, y + r);
    forma.lineTo(x + w, y + h - r);
    forma.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    forma.lineTo(x + r, y + h);
    forma.quadraticCurveTo(x, y + h, x, y + h - r);
    forma.lineTo(x, y + r);
    forma.quadraticCurveTo(x, y, x + r, y);
    return forma;
}

export class Fitas {
    constructor({ palco, sala, canvas }) {
        Object.assign(this, { palco, sala, canvas });
        this.simples = matchMedia('(pointer: coarse)').matches;
        this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
        this.renderer.toneMapping = THREE.NeutralToneMapping;
        this.renderer.toneMappingExposure = 1;
        this.renderer.autoClear = false;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.loja = new THREE.Scene();
        this.mao = new THREE.Scene();
        this.loja.environmentIntensity = .55;
        this.mao.environmentIntensity = .5;
        this.camera = new THREE.PerspectiveCamera(V.fov, 1, .05, 12);
        this.perto = new THREE.PerspectiveCamera(30, 1, .05, 4);
        this.perto.position.z = .62;
        this.anima = new Set();
        this.capas = new Map();
        this.quadro = this.quadro.bind(this);
        this.materiais();
        this.luzes();
        this.rebobinadora = this.fazMaquina();
        this.loja.add(this.rebobinadora);
        this.arrasta();
        canvas.addEventListener('webglcontextrestored', () => this.pede());
        this.ajusta();
    }

    materiais() {
        const plastico = { color: 0x151517, roughness: .48, bumpMap: this.grao(), bumpScale: .35 };
        this.m = {
            preto: new THREE.MeshStandardMaterial(plastico),
            fundo: new THREE.MeshStandardMaterial({ color: 0x74767c, roughness: .8 }),
            rolo: new THREE.MeshPhysicalMaterial({ color: 0x24120c, roughness: .3, clearcoat: .5, clearcoatRoughness: .25 }),
            cubo: new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: .5 }),
            vidro: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .12, roughness: .06, clearcoat: 1, depthWrite: false }),
            maquina: new THREE.MeshPhysicalMaterial({ color: 0x101114, roughness: .42, clearcoat: .3, clearcoatRoughness: .4 }),
            fume: new THREE.MeshPhysicalMaterial({ color: 0x0d0f14, transparent: true, opacity: .42, roughness: .08, clearcoat: 1, depthWrite: false }),
            led: new THREE.MeshBasicMaterial({ color: 0x3a0806, toneMapped: false })
        };
        this.borda = new THREE.MeshStandardMaterial({ color: 0x101012, roughness: .6 });
    }

    /** Textura fosca do plástico injetado. */
    grao() {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const g = c.getContext('2d');
        const d = g.createImageData(256, 256);
        for (let i = 0, n = 9; i < d.data.length; i += 4) {
            n = (n * 1103515245 + 12345) >>> 0;
            d.data[i] = d.data[i + 1] = d.data[i + 2] = 90 + (n >>> 16) % 90;
            d.data[i + 3] = 255;
        }
        g.putImageData(d, 0, 0);
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.setScalar(14);
        return t;
    }

    luzes() {
        const teto = new THREE.DirectionalLight(0xf0f5ff, 1.5);
        teto.position.copy(at(-.25, .55, 2.5));
        teto.target.position.copy(at(0, .75));
        teto.castShadow = true;
        teto.shadow.mapSize.setScalar(this.simples ? 1024 : 2048);
        Object.assign(teto.shadow.camera, { left: -.8, right: .8, top: .5, bottom: -.5, near: .8, far: 2 });
        teto.shadow.radius = 7;
        teto.shadow.bias = -.0004;
        teto.shadow.normalBias = .002;
        this.loja.add(teto, teto.target);
        this.tampo = new THREE.Mesh(new THREE.PlaneGeometry(5, .62), new THREE.ShadowMaterial({ opacity: .46, depthWrite: false }));
        this.tampo.rotation.x = -Math.PI / 2;
        this.tampo.position.copy(at(0, .73, V.tampo + .0004));
        this.tampo.receiveShadow = true;
        this.loja.add(this.tampo);
        const chave = new THREE.DirectionalLight(0xfffaf2, 2.4);
        chave.position.set(-.9, 1.3, 1.1);
        const contra = new THREE.DirectionalLight(0x9fb8ff, .9);
        contra.position.set(1, .2, .3);
        this.mao.add(chave, contra);
    }

    async luz(url) {
        const dados = new Uint16Array(await (await fetch(url)).arrayBuffer());
        const mapa = new THREE.DataTexture(dados, 128, 64, THREE.RGBAFormat, THREE.HalfFloatType);
        mapa.mapping = THREE.EquirectangularReflectionMapping;
        mapa.colorSpace = THREE.LinearSRGBColorSpace;
        mapa.magFilter = mapa.minFilter = THREE.LinearFilter;
        mapa.needsUpdate = true;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.loja.environment = this.mao.environment = pmrem.fromEquirectangular(mapa).texture;
        mapa.dispose();
        this.pede();
    }

    textura(fonte) {
        const t = new THREE.CanvasTexture(fonte);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        return t;
    }

    // --- Peças ------------------------------------------------------------

    /** Frente e lombada vêm no mesmo arquivo; o verso é desenhado aqui. */
    async capa(fm) {
        if (this.capas.has(fm.id)) return this.capas.get(fm.id);
        const im = new Image();
        im.src = `assets/capas/${fm.id}.webp`;
        await im.decode();
        const corte = (x, w) => {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = im.height;
            c.getContext('2d').drawImage(im, -x, 0);
            return c;
        };
        const frente = corte(0, 440);
        const papel = (fonte) => new THREE.MeshPhysicalMaterial({ map: this.textura(fonte), roughness: .42, clearcoat: .35, clearcoatRoughness: .3 });
        const m = [papel(corte(440, 112)), this.borda, this.borda, this.borda, papel(frente), papel(verso(fm, frente))];
        this.capas.set(fm.id, m);
        if (this.capas.size > 12) {
            const [velha, materiais] = this.capas.entries().next().value;
            for (const x of materiais) if (x !== this.borda) { x.map.dispose(); x.dispose(); }
            this.capas.delete(velha);
        }
        return m;
    }

    async caixa(fm) {
        this.geoCaixa ||= new THREE.BoxGeometry(CAIXA.w, CAIXA.h, CAIXA.d);
        const o = new THREE.Mesh(this.geoCaixa, await this.capa(fm));
        o.castShadow = true;
        return o;
    }

    /** Cartucho com janelas de verdade: a moldura é vazada e os carretéis ficam atrás do vidro. */
    fita(fm, rebobinada = true) {
        const o = new THREE.Group();
        const { w, h, d } = FITA;
        if (!this.geoFita) {
            const frente = retangulo(w, h, .003);
            for (const s of [-1, 1]) frente.holes.push(retangulo(.040, .062, .004, new THREE.Path(), s * .058, .004));
            this.geoFita = {
                moldura: new THREE.ExtrudeGeometry(frente, { depth: .005, bevelSize: .0008, bevelThickness: .0008, bevelSegments: 2, curveSegments: 6 }),
                corpo: new THREE.ExtrudeGeometry(retangulo(w, h, .003), { depth: .009, bevelSize: .0008, bevelThickness: .0008, bevelSegments: 2, curveSegments: 6 }),
                lado: [new THREE.BoxGeometry(w, .004, .012), new THREE.BoxGeometry(.004, h, .012)],
                disco: new THREE.CylinderGeometry(1, 1, .008, 56).rotateX(Math.PI / 2),
                dente: new THREE.BoxGeometry(.0035, .0035, .0092),
                vidro: new THREE.PlaneGeometry(.041, .063),
                rotulo: new THREE.PlaneGeometry(.066, .058),
                risca: new THREE.BoxGeometry(w - .02, .0012, .0008)
            };
        }
        const G = this.geoFita;
        const { preto, fundo, rolo, cubo, vidro } = this.m;
        const mesh = (geo, mat, x = 0, y = 0, z = 0, pai = o) => {
            const q = new THREE.Mesh(geo, mat);
            q.position.set(x, y, z);
            pai.add(q);
            return q;
        };
        mesh(G.corpo, preto, 0, 0, -d / 2).castShadow = true;
        mesh(G.moldura, preto, 0, 0, d / 2 - .005).castShadow = true;
        for (const s of [-1, 1]) {
            mesh(G.lado[0], preto, 0, s * (h / 2 - .002), .002);
            mesh(G.lado[1], preto, s * (w / 2 - .002), 0, .002);
            mesh(G.vidro, vidro, s * .058, .004, d / 2 - .0012).renderOrder = 2;
        }
        const claro = mesh(new THREE.PlaneGeometry(w - .008, h - .008), fundo, 0, 0, -.0022);
        claro.receiveShadow = true;
        for (let i = 0; i < 4; i++) mesh(G.risca, preto, 0, -.037 - i * .003, d / 2 + .0006);
        const rolos = [-1, 1].map((s) => {
            const r = new THREE.Group();
            r.position.set(s * .0465, .004, .0035);
            const pack = mesh(G.disco, rolo, 0, 0, 0, r);
            const c = mesh(G.disco, cubo, 0, 0, .0004, r);
            c.scale.set(CUBO, CUBO, 1);
            for (let i = 0; i < 6; i++) {
                const a = i / 6 * Math.PI * 2;
                mesh(G.dente, preto, Math.cos(a) * .0065, Math.sin(a) * .0065, .0006, r).rotation.z = a;
            }
            o.add(r);
            return { r, pack };
        });
        const papel = document.createElement('canvas');
        papel.width = 528;
        papel.height = 464;
        const g = papel.getContext('2d');
        g.fillStyle = '#efe7d3';
        g.fillRect(0, 0, 528, 464);
        g.fillStyle = COR[fm.g];
        g.fillRect(0, 0, 528, 84);
        g.fillStyle = '#fff';
        g.font = '700 46px Outfit, sans-serif';
        g.fillText('FITA BOA VÍDEO', 26, 58);
        g.fillStyle = '#1d1a18';
        g.font = '600 52px Outfit, sans-serif';
        quebra(g, fm.titulo, 476).slice(0, 4).forEach((l, i) => g.fillText(l, 26, 154 + i * 60));
        g.font = '500 34px Outfit, sans-serif';
        g.fillStyle = '#c4161c';
        g.fillText('Rebobine, por favor.', 26, 432);
        mesh(G.rotulo, new THREE.MeshStandardMaterial({ map: this.textura(papel), roughness: .8 }), 0, .012, d / 2 + .0012);
        o.enrola = (p) => {
            [p, 1 - p].forEach((parte, i) => {
                const r = Math.sqrt(CUBO ** 2 + (.05 + parte * .95) * (CHEIO ** 2 - CUBO ** 2));
                rolos[i].pack.scale.set(r, r, 1);
                rolos[i].r.rotation.z = p * 40;
            });
        };
        o.enrola(rebobinada ? 1 : .12);
        return o;
    }

    /** Rebobinadora: base com berço para a fita, tampa fumê e luz de aviso. */
    fazMaquina() {
        const o = new THREE.Group();
        const extr = (w, h, r, alto) => new THREE.ExtrudeGeometry(retangulo(w, h, r), { depth: alto, bevelSize: .002, bevelThickness: .002, bevelSegments: 3, curveSegments: 10 }).rotateX(-Math.PI / 2);
        const base = new THREE.Mesh(extr(.222, .15, .018, .030), this.m.maquina);
        base.castShadow = base.receiveShadow = true;
        const tampa = new THREE.Mesh(extr(.206, .122, .012, .020), this.m.fume);
        tampa.position.set(0, .034, -.008);
        tampa.renderOrder = 3;
        const led = new THREE.Mesh(new THREE.SphereGeometry(.0032, 14, 10), this.m.led);
        led.position.set(.088, .033, .066);
        o.led = led;
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 64;
        const g = c.getContext('2d');
        g.fillStyle = '#d8d4c8';
        g.font = '600 40px Outfit, sans-serif';
        g.fillText('AUTO REBOBINA', 4, 46);
        const nome = new THREE.Mesh(new THREE.PlaneGeometry(.084, .0105).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.textura(c), transparent: true, roughness: .5 }));
        nome.position.set(-.052, .0325, .066);
        o.add(base, tampa, led, nome);
        return o;
    }

    // --- Balcão -----------------------------------------------------------

    /** Posição da peça no tampo: em pé, só o meio do balcão aparece. */
    get lugares() {
        return this.estreito
            ? { maquina: [-.125, .93, .06], fita: [.10, .80, -.10], longe: [.05, 1.16], caixa: [.09, .84, .08] }
            : { maquina: [-.44, .92, .14], fita: [.06, .915, -.08], longe: [.05, 1.16], caixa: [.06, .90, .08] };
    }

    deita(o, [x, y, giro], alto) {
        o.position.copy(at(x, y, V.tampo + alto));
        o.rotation.set(-Math.PI / 2, 0, giro);
    }

    limpa() {
        if (this.peca) {
            this.loja.remove(this.peca);
            this.peca = null;
            this.pede();
        }
    }

    /** Desliza uma peça pelo tampo: de quem está do outro lado para cá, ou de volta. */
    async desliza(o, lugar, alto, { indo = false, dura = 420 } = {}) {
        this.limpa();
        this.peca = o;
        this.loja.add(o);
        const [x, y, giro] = lugar;
        const [lx, ly] = this.lugares.longe;
        await this.tempo(dura, (t) => {
            const k = indo ? suave(t) : 1 - suave(t);
            this.deita(o, [lerp(x, lx, k), lerp(y, ly, k), giro + k * .5], alto + Math.sin(t * Math.PI) * .012);
            o.visible = !indo || t < .97;
        });
        if (indo) this.limpa();
    }

    async chegaFita(fm, rebobinada) {
        const o = this.fita(fm, rebobinada);
        await this.desliza(o, this.lugares.fita, FITA.d / 2);
    }

    async mostraCaixa(fm) {
        await this.desliza(await this.caixa(fm), this.lugares.caixa, CAIXA.d / 2, { dura: 1 });
    }

    entrega() {
        return this.peca ? this.desliza(this.peca, this.lugares.caixa, CAIXA.d / 2, { indo: true, dura: 520 }) : undefined;
    }

    /** Põe a fita na máquina e enrola durante `segundos`. */
    rebobina(fm, segundos) {
        const m = this.rebobinadora;
        const o = this.fita(fm, false);
        o.scale.setScalar(.98);
        o.position.set(0, .040, -.008);
        o.rotation.x = -Math.PI / 2;
        m.add(o);
        m.led.material.color.setRGB(1, .12, .06);
        return this.tempo(segundos * 1000, (t) => o.enrola(lerp(.12, 1, t)), true).then(() => {
            m.remove(o);
            m.led.material.color.setHex(0x3a0806);
            this.pede();
        });
    }

    // --- Na mão -----------------------------------------------------------

    async pega(fm, tipo, rebobinada) {
        const o = tipo === 'fita' ? this.fita(fm, rebobinada) : await this.caixa(fm);
        this.solta();
        this.naMao = o;
        this.giro = { x: 0, y: 0, vx: 0, vy: 0 };
        this.mao.add(o);
        this.encaixa();
        const de = calmo.matches ? 0 : -.9;
        await this.tempo(calmo.matches ? 1 : 420, (t) => {
            this.giro.y = lerp(de, tipo === 'fita' ? 0 : .32, suave(t));
            o.position.z = lerp(-.12, 0, suave(t));
        });
    }

    solta() {
        if (!this.naMao) return;
        this.mao.remove(this.naMao);
        this.naMao = null;
        this.pede();
    }

    /** Vira a caixa: capa ou verso. */
    vira() {
        if (!this.naMao) return;
        const de = this.giro.y;
        const lado = Math.round((de - .32) / Math.PI);
        const ate = (lado + 1) * Math.PI + (lado % 2 ? .32 : -.05);
        this.giro.vx = this.giro.vy = 0;
        this.tempo(calmo.matches ? 1 : 520, (t) => {
            this.giro.y = lerp(de, ate, suave(t));
            this.giro.x = lerp(this.giro.x, 0, t);
        });
    }

    arrasta() {
        let antes = null;
        const { canvas } = this;
        canvas.addEventListener('pointerdown', (e) => {
            if (!this.naMao) return;
            antes = [e.clientX, e.clientY];
            canvas.setPointerCapture(e.pointerId);
        });
        canvas.addEventListener('pointermove', (e) => {
            if (!antes || !this.naMao) return;
            const g = this.giro;
            g.vy = (e.clientX - antes[0]) * .011;
            g.vx = (e.clientY - antes[1]) * .008;
            g.y += g.vy;
            g.x = Math.max(-.9, Math.min(.9, g.x + g.vx));
            antes = [e.clientX, e.clientY];
            this.pede();
        });
        for (const fim of ['pointerup', 'pointercancel']) canvas.addEventListener(fim, () => { antes = null; });
    }

    /** O CSS reserva a área (`#vitrine`); a peça enche essa área sem encostar na borda. */
    encaixa() {
        const area = this.area?.getBoundingClientRect();
        if (!area?.width || !this.naMao) return;
        const p = this.palco.getBoundingClientRect();
        this.perto.aspect = area.width / area.height;
        const fita = this.naMao.isGroup;
        const [w, h] = fita ? [FITA.w * 1.12, FITA.h * 1.3] : [CAIXA.w * 1.42, CAIXA.h * 1.12];
        const k = 2 * Math.tan(this.perto.fov * RAD / 2);
        this.perto.position.z = Math.max(h / k, w / k / this.perto.aspect) + .02;
        this.perto.updateProjectionMatrix();
        this.janela = [area.left - p.left, p.bottom - area.bottom, area.width, area.height];
        this.pede();
    }

    // --- Quadro -----------------------------------------------------------

    /** O CSS posiciona a loja; a câmera copia o recorte exato que ele fez. */
    ajusta() {
        const p = this.palco.getBoundingClientRect();
        const s = this.sala.getBoundingClientRect();
        if (!p.width || !s.width) return;
        this.estreito = p.width / p.height < .9;
        this.camera.aspect = s.width / s.height;
        this.camera.position.copy(at(...V.eye));
        this.camera.lookAt(at(...V.target));
        this.camera.setViewOffset(s.width, s.height, p.left - s.left, p.top - s.top, p.width, p.height);
        const folga = Math.sqrt((this.simples ? 2.8e6 : 5.6e6) / (p.width * p.height));
        this.renderer.setPixelRatio(Math.max(1, Math.min(devicePixelRatio, 3, folga)));
        this.renderer.setSize(p.width, p.height, false);
        this.tela = [p.width, p.height];
        const [x, y, giro] = this.lugares.maquina;
        this.rebobinadora.position.copy(at(x, y));
        this.rebobinadora.rotation.y = giro;
        this.encaixa();
        this.pede();
    }

    tempo(dura, passo, lento = false) {
        return new Promise((fim) => {
            this.anima.add({ dura, passo, fim, t: 0, lento });
            this.pede();
        });
    }

    pede() {
        this.marcado ||= requestAnimationFrame(this.quadro);
    }

    quadro(agora) {
        this.marcado = 0;
        const dt = Math.min(1000, agora - (this.antes || agora - 16));
        this.antes = agora;
        for (const a of [...this.anima]) {
            a.t = Math.min(1, a.t + (a.lento ? dt : Math.min(50, dt)) / a.dura);
            a.passo(a.t);
            if (a.t >= 1) {
                this.anima.delete(a);
                a.fim();
            }
        }
        const g = this.giro;
        let solto = false;
        if (this.naMao) {
            g.vy *= .92;
            g.vx *= .85;
            if (Math.abs(g.vy) + Math.abs(g.vx) > .0008) {
                g.y += g.vy * .5;
                solto = true;
            }
            this.naMao.rotation.set(g.x, g.y, 0);
        }
        const r = this.renderer;
        r.setScissorTest(false);
        r.setViewport(0, 0, ...this.tela);
        r.clear();
        if (!this.escondeLoja) r.render(this.loja, this.camera);
        if (this.naMao && this.janela) {
            r.setViewport(...this.janela);
            r.clearDepth();
            r.render(this.mao, this.perto);
        }
        if (this.anima.size || solto) this.pede();
        else this.antes = 0;
    }
}
