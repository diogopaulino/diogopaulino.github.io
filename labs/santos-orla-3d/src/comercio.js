/**
 * Compras e informações na orla, da calçada dos prédios à beira da água.
 *
 *   1. a até 3,2 m do balcão e virado para ele aparece "Pedir · <o que vende>"
 *   2. o vendedor cumprimenta e mostra o cardápio (cardapio.js), com a foto do produto da mão
 *   3. escolhe o item e o jeito (com vinagrete, na manteiga, sem gelo) e paga na hora
 *   4. o produto vai para a mão e é consumido andando (comida.js)
 * Sem dinheiro, sem venda. Depois de um tiro a até 90 m o balcão fica vazio por 40 s.
 */
import * as THREE from 'three';
import { SPOTS, spotDistance } from './catalogo.js';
import { vendorAt, tentAt, closed } from './fila.js';
import { cartMenu, CART_MENUS, MENUS } from './cardapio.js';
import { transact } from './caderno.js';
import { Comida } from './comida.js';
import { KIOSK_BAY } from './kiosks.js';
import { warpZ } from './config.js';
import { DUSK } from './batch.js';
import { canServe } from './ambulantes.js';

const REACH = 3.2, CLOSED = 40;
const ASK = { crepe: 'crepe', milho: 'milho', sorvete: 'sorvete', mercado: 'bebida', acai: 'açaí', padaria: 'lanche', lanchonete: 'lanche', bar: 'porção', churros: 'churros', pastel: 'pastel', bebida: 'bebida', quiosque: 'lanche', cocos: 'coco ou suco', mate: 'mate ou suco' };
const HELLO = {
    crepe: ['Quer um crepe no palito? Tem queijo, misto e chocolate.'],
    milho: ['Olha o milho verde! Tá quentinho, vai na espiga ou no prato?', 'Fala, campeão! Milho saindo agora da panela.'],
    sorvete: ['Sorvete geladinho pra esse calor! Vai de quê?', 'Picolé, casquinha, geladinho. Escolhe aí, freguesia!'],
    mercado: ['Uma água gelada pra caminhada?'],
    acai: ['Açaí batido na hora! Também tem vitamina e suco.'],
    padaria: ['Vai um misto na chapa com suco?'],
    lanchonete: ['O que vai querer de lanche hoje?'],
    bar: ['Uma porção pra dividir? Também tem bebida gelada.'],
    postal: ['Quer levar uma lembrança de Santos? Cada postal custa R$ 4 e fica na sua carteira.'],
    atendimento: ['Posso te mostrar o que tem aqui perto. Qual lugar você quer conhecer?'],
    churros: ['Churros na hora! Doce de leite ou chocolate?', 'Chega mais, tá saindo do óleo agora.'],
    pastel: ['Boa! Pastel frito na hora. Qual sabor hoje?', 'E aí, beleza? O de queijo tá saindo, mas tem de tudo.'],
    bebida: ['Senta aí na sombra! Vai uma batida ou uma gelada?', 'Fala, meu querido! O que vai ser hoje?'],
    quiosque: ['Opa, suave? Cardápio tá na mão. Fome de quê?', 'Boa! O smash aqui é o mais pedido. Vai encarar?'],
    cocos: ['Coco gelado, suco e açaí. O que manda?', 'Calor desse pede um coco, hein!'],
    mate: ['Olha o mate! Olha o suco de abacaxi! Tá geladinho.', 'Mate com limão mata a sede de verdade, prova aí.']
};
const BYE = ['Valeu, brother! Volta sempre.', 'Tamo junto! Bom apetite.', 'Aí sim! Aproveita a praia.', 'Pode crê, até a próxima!', 'Obrigado, viu? Deus abençoe.'];
/** Pergunta de quem atende e as respostas possíveis, por jeito de servir ou nome do produto. */
const HOW = [
    [/pastel/i, 'Vai com vinagrete e pimenta?', ['Com tudo', 'Só vinagrete', 'Puro']],
    [/espiga|prato/i, 'Manteiga e sal?', ['Manteiga e sal', 'Só sal', 'Sem nada']],
    [/caip|batida/i, 'Capricho no gelo?', ['Muito gelo', 'Pouco gelo']],
    [/suco|mate|cana|vitamina|laranja/i, 'Gelo e açúcar?', ['Com gelo', 'Sem gelo', 'Sem açúcar']],
    [/smash|burger/i, 'Completo?', ['Completo', 'Sem cebola', 'Sem molho']],
    [/porção|frita|isca|camar/i, 'Que molho acompanha?', ['Maionese da casa', 'Limão', 'Barbecue']],
    [/casquinha/i, 'Qual massa?', ['Creme', 'Chocolate', 'Mista']],
    [/açaí/i, 'O que vai em cima?', ['Banana e granola', 'Leite condensado', 'Só o açaí']]
];
export const kioskMenu = (name) => (/coco|suco|açaí|shake|d’boa/i.test(name) ? 'cocos' : /past/i.test(name) ? 'pastel' : 'quiosque');
const any = (list) => list[Math.floor(Math.random() * list.length)];
const real = (v) => 'R$ ' + v;
const title = (s) => s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m) => m.toUpperCase());

export class Comercio {
    constructor(app) {
        this.app = app;
        this.food = new Comida(app);
        this.el = document.getElementById('balcao');
        this.pics = new Map();
        this.scare = null;
        this.el.querySelector('[data-close]').onclick = () => this.close();
        this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
        this.el.addEventListener('close', () => {
            if (this.el.open) return;
            this.shop = this.who = null;
            app.input.clear();
        });
    }

    /** Balcões perto do jogador: { x, z, menu, name, seller: { x, z } } em coordenadas reais. */
    *shops() {
        const { world, player } = this.app;
        const day = world.sky.night <= DUSK;
        for (const s of world.sectors.around(player.x, 1)) {
            if (day) for (const c of s.props.carts || []) {
                if (c.broken || Math.abs(c.x - player.x) > 5 || (c.sells !== 'bebida' && !CART_MENUS.includes(c.sells))) continue;
                const z = warpZ(c.x, c.z);
                yield { x: c.x, z, cart: c, menu: cartMenu(c.sells, c.name), name: c.name ? title(c.name) : MENUS[c.sells].name, seller: vendorAt(c) };
            }
            if (day) for (const t of s.props.tents || []) {
                if (closed(t) || Math.abs(t.x - player.x) > 5) continue;
                const at = tentAt(t);
                yield { ...at, counter: t, name: t.name ? title(t.name) : 'Barraca de praia', menu: 'mercado', seller: at };
            }
            for (const c of s.props.counters || []) {
                const at = c.front || c.door || c;
                if (Math.abs(at.x - player.x) > 5 || closed(c)) continue;
                if (['quiosque', 'cocos'].includes(c.menu) && !c.kiosk) continue;
                yield { x: at.x, z: at.z, counter: c, name: c.name, menu: c.menu, seller: c.door || c };
            }
            for (const k of s.props.kiosks || []) {
                if (Math.abs(k.x - player.x) > 9) continue;
                const cz = warpZ(k.x, k.z), cs = Math.cos(k.ry || 0), sn = Math.sin(k.ry || 0);
                for (const u of [0, 1]) {
                    const name = k.names[u], lx = u ? KIOSK_BAY : -KIOSK_BAY, at = (lz) => ({ x: k.x + lx * cs + lz * sn, z: cz - lx * sn + lz * cs });
                    if (name) yield { ...at(2.6), kiosk: k, menu: kioskMenu(name), name, seller: at(0.55) };
                }
            }
        }
        if (day) yield* world.parts.life.hawkers?.() || [];
    }

    /** Tiro ou confusão: quem vende por perto some do balcão. */
    alarm(x, z) { this.scare = { x, z, t: CLOSED }; }

    find() {
        const { player, missions, race, patrol, actionKit } = this.app;
        if (missions.id || race.active || actionKit.armed || patrol.state.level > 1 || player.riding || player.vehicle || player.seat || player.air || this.food.item) return null;
        const s = Math.sin(player.look), c = Math.cos(player.look);
        let best = null, score = REACH;
        for (const shop of this.shops()) {
            const dx = shop.x - player.x, dz = shop.z - player.z, d = Math.hypot(dx, dz);
            if (d >= score || (d > 0.9 && (dx * s + dz * c) / d < 0.25)) continue;
            if (this.scare && Math.hypot(shop.x - this.scare.x, shop.z - this.scare.z) < 90) continue;
            const who = this.seller(shop);
            if (!canServe(who)) continue;
            shop.who = who;
            best = shop;
            score = d;
        }
        return best;
    }

    get action() {
        const shop = this.find();
        if (!shop) return '';
        if (shop.menu === 'atendimento') return 'Pedir informação';
        if (shop.menu === 'postal') return 'Ver postais';
        return 'Pedir ' + ASK[shop.menu];
    }

    act() {
        const shop = this.find();
        if (!shop) return false;
        this.open(shop);
        return true;
    }

    /** Quem está atrás do balcão, para o balão sair da pessoa certa. */
    seller(shop) {
        if (shop.who) return shop.who;
        let best = null, near = 1.5;
        this.app.world.parts.life.forEachTarget((o, type) => {
            // Um cliente sentado ou um pedestre que passa não assume um balcão vazio.
            if (type !== 'person' || (shop.counter ? o.counter !== shop.counter : shop.cart ? o.cart !== shop.cart : o.kiosk !== shop.kiosk)) return;
            const p = o.h.object.position, d = Math.hypot(p.x - shop.seller.x, p.z - shop.seller.z);
            if (d < near) { near = d; best = o; }
        });
        return best;
    }

    open(shop) {
        this.shop = shop;
        this.who = shop.who;
        this.sellerId = this.who.who;
        if (this.who.lane) this.who.talk = 1;
        this.app.input.clear();
        this.el.querySelector('h2').textContent = shop.name;
        this.speak(any(HELLO[shop.menu]));
        this.list();
        if (!this.el.open) this.el.showModal();
        this.el.scrollTop = 0;
    }

    close() { if (this.el.open) this.el.close(); }

    /** O mundo continua rodando durante a compra e os corpos podem mudar de dono. */
    serving() {
        if (!this.el.open || !this.who || this.who.who !== this.sellerId) return false;
        const at = this.find();
        return at?.who === this.who && at.menu === this.shop.menu;
    }

    speak(text) {
        this.el.querySelector('[data-line]').textContent = text;
        this.app.talk?.speak(this.who, text, true);
    }

    cash() { this.el.querySelector('[data-cash]').textContent = real(this.app.driver.cash); }

    list() {
        this.cash();
        const host = this.el.querySelector('[data-items]');
        if (this.shop.menu === 'atendimento' || this.shop.menu === 'postal') return this.sights(host);
        host.className = 'menu-items' + (MENUS[this.shop.menu].items.length > 6 ? ' is-long' : '');
        host.replaceChildren(...MENUS[this.shop.menu].items.map((item) => {
            const b = document.createElement('button'), pic = this.picture(item), name = document.createElement('b'), price = document.createElement('span'), gain = document.createElement('small');
            const lack = item.price - this.app.driver.cash;
            b.type = 'button';
            name.textContent = item.name;
            price.textContent = real(item.price);
            gain.textContent = lack > 0 ? 'faltam ' + real(lack) : item.drunk ? 'deixa tonto' : '+' + Math.round(item.energy * 70) + ' de vida';
            b.append(pic, name, price, gain);
            b.classList.toggle('is-short', this.app.driver.cash < item.price);
            b.onclick = () => this.choose(item);
            return b;
        }));
    }

    /** O guia é gratuito. A banca e as lojas vendem a foto como lembrança da partida. */
    sights(host) {
        const { x, z, menu } = this.shop;
        const sale = menu === 'postal';
        const nearby = SPOTS.map(spot => ({ spot, d: spotDistance(spot, x, z) }))
            .sort((a, b) => a.d - b.d).slice(0, 6);
        host.className = 'menu-items postcards';
        host.replaceChildren(...nearby.map(({ spot, d }) => {
            const b = document.createElement('button'), pic = document.createElement('img');
            const name = document.createElement('b'), detail = document.createElement('span');
            const owned = this.app.settings.postcards?.includes(spot.id);
            pic.src = spot.mini;
            pic.alt = '';
            b.type = 'button';
            name.textContent = spot.short;
            detail.textContent = sale ? owned ? 'Na carteira' : 'R$ 4' : Math.round(d) + ' m';
            b.append(pic, name, detail);
            b.onclick = () => {
                if (!this.serving()) return this.close();
                if (sale && !owned) {
                    if (!this.buyPostcard(spot)) return this.speak('Faltou dinheiro. Volte quando tiver R$ 4.');
                    this.speak('Guardei na sua carteira. Você pode abrir a foto por lá.');
                    return this.list();
                }
                this.close();
                this.app.city.showSpot(spot.id);
            };
            return b;
        }));
    }

    buyPostcard(spot) {
        const { settings, driver } = this.app;
        if (this.shop?.menu !== 'postal' || !this.serving() || !SPOTS.includes(spot) || driver.cash < 4) return false;
        const cards = settings.postcards || [];
        if (cards.includes(spot.id)) return false;
        settings.postcards = [...cards, spot.id];
        transact(this.app, 'Postal · ' + spot.short, -4);
        this.app.audio.coin?.();
        return true;
    }

    choose(item) {
        if (!this.serving()) return this.close();
        if (this.app.driver.cash < item.price) {
            this.speak(`Ih, faltou ${real(item.price - this.app.driver.cash)}. Abre o mapa, faz um bico e volta, que eu guardo.`);
            return;
        }
        const how = HOW.find(([r]) => r.test(item.name));
        if (!how) return this.pay(item);
        this.speak(how[1]);
        const host = this.el.querySelector('[data-items]');
        host.className = 'menu-how';
        const pic = this.picture(item), back = document.createElement('button');
        back.type = 'button';
        back.className = 'is-back';
        back.textContent = 'Voltar ao cardápio';
        back.onclick = () => this.list();
        host.replaceChildren(pic, ...how[2].map((label) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = label;
            b.onclick = () => this.pay(item, label);
            return b;
        }), back);
        host.querySelector('button').focus({ preventScroll: true });
    }

    pay(item, how = '') {
        if (!this.serving() || !MENUS[this.shop.menu]?.items.includes(item)) return this.close();
        const { app, who } = this;
        if (!transact(app, item.name, -item.price)) return this.list();
        app.audio.coin?.();
        this.close();
        this.food.start({ ...item, how });
        app.actionT = 0;
        app.ui.toast(`${item.name}${how ? ' · ' + how.toLowerCase() : ''} · ${real(item.price)}`, 2400);
        if (who) app.talk?.say(who, any(BYE), { voice: true });
    }

    /** Foto do produto: o mesmo modelo que vai para a mão, iluminado como em estúdio, uma vez só. */
    picture(item) {
        const id = item.use + ':' + item.name, img = document.createElement('img');
        img.alt = '';
        img.width = img.height = 96;
        let src = this.pics.get(id);
        if (!src) this.pics.set(id, src = this.shoot(item));
        img.src = src;
        return img;
    }

    shoot(item) {
        const studio = this.studio ??= this.stage(), { scene, camera, target, pixels, canvas, size } = studio, { renderer } = this.app;
        const mesh = this.food.model(item.use, item.name).clone(), { boundingBox: box } = mesh.geometry;
        const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
        const eaten = this.food.eaten.value, keep = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()), shadow: renderer.shadowMap.autoUpdate, tone: renderer.toneMapping };
        mesh.material = this.food.mat;
        mesh.castShadow = false;
        scene.add(mesh);
        const flat = /porcao|prato|tigela/.test(item.use);
        // pastel e churro aparecem mordidos, para mostrar o recheio
        const cut = item.use === 'pastel';
        mesh.rotation.z = /pastel|crepe|churro|espiga|picole|pamonha/.test(item.use) ? -0.42 : 0;
        mesh.position.copy(c).applyEuler(mesh.rotation).negate().add(c);
        camera.position.set(c.x + r * 1.25, c.y + r * (flat ? 2.3 : cut ? 2.0 : 1.25), c.z + r * (flat ? 2.4 : 3.0));
        camera.lookAt(c);
        this.food.eaten.value = cut ? box.max.y - 0.034 : 9;
        renderer.shadowMap.autoUpdate = false;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(target);
        renderer.setClearColor(0xffffff, 0);
        renderer.clear();
        renderer.render(scene, camera);
        renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
        renderer.setRenderTarget(keep.target);
        renderer.setClearColor(keep.color, keep.alpha);
        renderer.shadowMap.autoUpdate = keep.shadow;
        renderer.toneMapping = keep.tone;
        this.food.eaten.value = eaten;
        scene.remove(mesh);
        const g = canvas.getContext('2d'), image = g.createImageData(size, size), srgb = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const i = ((size - 1 - y) * size + x) * 4, o = (y * size + x) * 4, a = pixels[i + 3] / 255;
            for (let k = 0; k < 3; k++) image.data[o + k] = a ? srgb(Math.min(1, pixels[i + k] / 255 / a)) : 0;
            image.data[o + 3] = pixels[i + 3];
        }
        g.putImageData(image, 0, 0);
        return canvas.toDataURL('image/png');
    }

    stage() {
        const size = 256, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(31, 1, 0.01, 5);
        const sun = new THREE.DirectionalLight(0xffefd8, 3.1), fill = new THREE.DirectionalLight(0xdfeaff, 0.7);
        sun.position.set(-1.8, 2.2, 0.9);
        fill.position.set(2, 0.6, 1.4);
        scene.add(new THREE.HemisphereLight(0xffffff, 0xa88f6c, 0.95), sun, fill);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        return { size, scene, camera, canvas, target: new THREE.WebGLRenderTarget(size, size, { samples: 4 }), pixels: new Uint8Array(size * size * 4) };
    }

    update(dt) {
        if (this.scare && (this.scare.t -= dt) <= 0) this.scare = null;
        if (this.el.open) {
            if (!this.serving()) this.close();
            else if (this.who.lane) this.who.talk = 1;
        }
        this.food.update(dt);
    }

    reset() {
        this.close();
        this.food.stop();
    }

    restore() {
        this.reset();
        this.shop = this.who = this.scare = null;
        this.app.world.parts.life.restoreVendors();
    }
}
