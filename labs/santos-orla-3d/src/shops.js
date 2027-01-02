/**
 * Comércio da orla: vitrines no térreo da 1ª fila e quatro estabelecimentos em lote próprio.
 *
 * MEDIDA: nome e posição de cada loja (Overture Maps); lotes do McDonald's, da Churrascaria
 * Tertúlia, do posto Rede Sete e da Escolástica Rosa (OpenStreetMap), com a altura de 7 a 8 m
 * e as cores que o mapa traz (Escolástica Rosa amarela de telhado vermelho).
 * ESTIMATIVA (sem foto livre): desenho das vitrines, dos toldos e desses quatro prédios; o
 * McDonald's segue o padrão atual da rede. O quiosque D'Boa Açaí tem o nome e a avenida na
 * base, mas o ponto exato no passeio da Ponta da Praia é do modelo.
 */
import { storeMenu } from './cardapio.js';
import * as THREE from 'three';
import { S0, X_WEST, X_EAST, ZONES, LAND_Y, warpZ, unwarpZ, mapX, mapZ } from './config.js';
import { BUILDINGS, buildingFrame } from './city.js';
import { BRANDS } from './fachadas.js';
import { surf, steel, glass, lit, cloth, fragile } from './batch.js';
import { S } from './ground.js';
import { P } from './props.js';
import { WHITE, dressed, frame, boxGeo, hipRoofGeo } from './masonry.js';
import { kioskParts, kioskSign, KIOSK_BAY } from './kiosks.js';

const COLORS = {
    comida: [['#a3231f', '#fff3d6'], ['#1f2a36', '#f4c95d'], ['#7a3b12', '#ffe9c2']], bar: [['#15191f', '#f0a91e'], ['#0f3d2e', '#f3e6c0'], ['#8a1c1c', '#ffffff']],
    padaria: [['#6b3e1d', '#ffe8bd'], ['#b5651d', '#fff8ea']], sorvete: [['#d63384', '#ffffff'], ['#1c9bb8', '#ffffff'], ['#6a2c91', '#e9ff70']], mercado: [['#0c7a3f', '#ffffff']],
    hotel: [['#1b2b44', '#e8d9a8'], ['#ede6d6', '#3a2f22']], loja: [['#ffffff', '#1b1b1f'], ['#22577a', '#ffffff'], ['#f2c230', '#2b2118']], servico: [['#e9eef0', '#1c4a63'], ['#2f3b46', '#ffffff']]
};
const pick = (list, name) => {
    let h = 7;
    for (const c of name) h = (h * 33 + c.charCodeAt(0)) >>> 0;
    return list[h % list.length];
};
const hex = (c) => new THREE.Color(c).getHex();

/** Letreiro de fachada; a arte tem 208 × 34 px. */
function fascia(batch, name, [bg, fg], w, h, x, y, z, glow = 3) {
    return surf(batch.sign(208, 34, w, h, (g, sw, sh) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, sw, sh);
        g.fillStyle = fg;
        let size = 25;
        do g.font = `700 ${size}px Arial, sans-serif`; while (g.measureText(name).width > sw - 14 && --size > 8);
        g.fillText(name, sw / 2, sh / 2 + 1);
    }, { glow, key: `loja:${name}` }), 0.5, 0, glow).translate(x, y, z);
}

/** Recortes de interior no atlas compartilhado. Os planos ficam atrás
 * das esquadrias e continuam no lugar quando o vidro se desprende. */
function interior(batch, type, segment, w) {
    const key = type + '-' + segment;
    return batch.sign(144, 192, w, 2.11, (g, W, H) => {
        const warm = type === 'cafe' || type === 'hotel';
        const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x,y,w,h); };
        const shade = (a,b) => {
            const grad = g.createLinearGradient(0,0,0,H);
            grad.addColorStop(0,a);
            grad.addColorStop(1,b);
            return grad;
        };
        box(0,0,W,H,shade(warm ? '#262120' : '#192630', warm ? '#977560' : '#72899a'));
        box(0,29,W,113,shade(warm ? '#996345' : '#456173', '#161d21'));
        box(0,29,W,3,'#ecb976');
        box(0,34,W,1,'#231c1e');
        // Piso, rodapé e luz rasante da sanca.
        box(0,143,W,49,shade('#18191b', warm ? '#e2ac79' : '#687682'));
        for (let i = 0; i < 9; i++) box(0,143+i*i,W,1,'#171b2238');
        for (let i = 0; i < 2; i++) {
            const cx = 28 + i*85;
            const glow = g.createRadialGradient(cx,32,1,cx,32,61);
            glow.addColorStop(0,'#ffe1a396'); glow.addColorStop(1,'#ffcb7000');
            box(0,0,W,H,glow);
            box(cx-6,17,12,2,'#ffe7af');
        }
        if (type === 'hotel') {
            for (let i=0;i<36;i++) box(4*i,36,1.4,100,'#28191694');
            if (segment) {
                box(14,49,116,47,'#3e3937'); box(17,52,110,41,shade('#345869','#ecdeab'));
                box(17,76,110,17,'#375e65');
                for (let i=0;i<22;i++) box(18+5*i,79+Math.sin(12*i)*2,4,.8,'#edede262');
            }
            box(0,111,W,43,'#664332'); box(0,115,W,4,'#f6bc74'); box(0,108,W,7,'#cab59c');
            box(0,151,W,5,'#2c2120');
            if (!segment) {
                box(42,88,37,19,'#172027'); box(57,105,7,7,'#2e343b');
                box(103,101,17,10,'#b88a4a');
            }
        } else {
            // Prateleiras com embalagens, garrafas e pequenos expositores.
            for (let j=0;j<4;j++) {
                const y = 64 + j*20;
                box(0,y-3,W,7,'#342924'); box(0,y+3,W,1,'#ffd795');
                for (let i=0;i<15;i++) {
                    const id = i*13 + j*7 + segment*17, x = 6 + i*9, h = 6 + id%8;
                    const color = ['#254736','#774129','#998569','#282c3c','#a68152','#685853','#d4b48d'][id%7];
                    box(x,y-h,6,h,color);
                    if (type === 'cafe') box(x+2,y-h-3,2,4,color);
                    box(x,y-h*.7,6,h*.4,'#e9debead');
                    box(x+1,y-h,1,h,'#ffe9b742');
                }
            }
            if (segment || warm) {
                box(0,121,W,37,'#30241f');
                for (let i=0;i<24;i++) box(6*i,123,4,28,'#6e4631');
                box(0,116,W,6,'#c2a783');
            }
        }
        if (warm) {
            const x = segment ? 38 : 101;
            box(x,0,1,23,'#141c26');
            g.fillStyle='#201e20'; g.beginPath(); g.arc(x,33,11,Math.PI,2*Math.PI); g.fill();
            box(x-9,33,18,2,'#fff1b3');
        }
        box(0,0,4,H,'#1c202959');
    }, { glow: 1.15, key: 'interior-' + key });
}

/** Mesa de calçada com duas cadeiras. */
function table(x, z, color) {
    const out = [steel(P.cyl(0.34, 0.34, 0.04, x, 0.74, z, 0xe9e6df, 12), 0.5), steel(P.cyl(0.03, 0.03, 0.72, x, 0.37, z, 0x5d6266, 6)), steel(P.cyl(0.2, 0.22, 0.03, x, 0.02, z, 0x5d6266, 10))];
    for (const s of [-1, 1]) {
        out.push(P.box(0.4, 0.04, 0.4, x + s * 0.62, 0.45, z, color), P.box(0.04, 0.42, 0.4, x + s * 0.82, 0.68, z, color));
        for (const u of [-0.16, 0.16]) for (const v of [-0.16, 0.16]) out.push(P.box(0.03, 0.45, 0.03, x + s * 0.62 + u, 0.22, z + v, color));
    }
    return out;
}

/**
 * Base comercial de um prédio: volume de 1,6 m à frente da torre, dividido entre as lojas.
 * `b.loja` (retratos.js) traz o que a foto mostra: `corpo` cor da parede, `pilar` entre lojas,
 * `marquise` laje colorida contínua, `toldo` de uma cor só, `viga` letreiro no alto, `rua` leva o
 * volume até a calçada e `alto` é o pé-direito (acima de 6 m há sobreloja envidraçada).
 */
function storefront(site, b) {
    const { batch } = site;
    const o = b.loja || {};
    const m = buildingFrame({ ...b, lean: 0 }, new THREE.Matrix4());
    const free = warpZ(b.x, ZONES.buildFront) - (b.z + Math.cos(b.ry) * b.d / 2);
    const out = o.rua ? Math.max(1.6, Math.min(8, free - 0.6)) : 1.6;
    const F = b.d / 2 + out;
    const W = Math.min(b.w - 0.2, 34);
    const n = b.shops.length;
    const each = W / n;
    const high = o.alto ?? 3.95;
    const body = o.corpo ?? 0xe9e5dc;
    const parts = [P.box(W, high, out, 0, high / 2, F - out / 2, body), P.box(W + 0.3, 0.2, out + 0.5, 0, high + 0.05, F - out / 2 + 0.15, o.corpo ? body : 0xf2efe7)];
    if (high > 6) {
        // sobreloja: fita de vidro entre pilares e a viga do letreiro
        parts.push(lit(P.box(W - 0.8, 1.7, 0.08, 0, 5.05, F + 0.01, 0x56656c), 2.6, 0.1));
        const c = Math.round(W / 1.5);
        for (let i = 0; i <= c; i++) parts.push(steel(P.box(0.06, 1.7, 0.1, -W / 2 + 0.4 + ((W - 0.8) * i) / c, 5.05, F + 0.05, 0xe4e6e6)));
        if (o.viga) parts.push(fascia(batch, o.viga, ['#c9ccca', '#33414c'], 7.4, 7.4 * 34 / 208 * 0.62, 0, high - 0.5, F + 0.06, 1.5));
    }
    if (o.pilar) for (let k = 0; k <= n; k++) parts.push(P.box(0.5, high - 0.3, 0.3, Math.max(-W / 2 + 0.25, Math.min(W / 2 - 0.25, -W / 2 + each * k)), (high - 0.3) / 2, F + 0.12, o.pilar));
    if (o.marquise) parts.push(P.box(W + 0.5, 0.26, 1.9, 0, 3.92, F + 0.95, o.marquise), P.box(W + 0.4, 0.04, 1.8, 0, 3.77, F + 0.95, 0xf2efe7));
    if (o.toldo !== undefined) {
        // toldo corrido: pano inclinado e saia, com varões a cada 3 m
        parts.push(cloth(P.box(W, 0.035, 2.1, 0, 2.86, F + 1.0, o.toldo, 0, 0.3)), cloth(P.box(W, 0.3, 0.025, 0, 2.42, F + 2.0, o.toldo)));
        for (let u = -W / 2 + 0.1; u <= W / 2; u += Math.max(2.4, W / 8)) parts.push(steel(P.cyl(0.025, 0.025, 2.5, u, 1.25, F + 1.96, 0xd9dcdc, 6)));
    }
    const list = [...b.shops].sort((a, c) => a.s - c.s);
    list.forEach((shop, k) => {
        const cx = -W / 2 + each * (k + 0.5);
        const w = Math.min(each - 0.35, 13);
        const colors = BRANDS[shop.name] || pick(COLORS[shop.type], shop.name);
        const tone = hex(colors[0]);
        const eats = shop.type !== 'loja' && shop.type !== 'servico' && shop.type !== 'mercado' && shop.type !== 'hotel';
        // vitrine iluminada, montantes, porta e soleira
        parts.push(lit(P.box(w, 2.55, 0.06, cx, 1.42, F + 0.01, eats ? 0x6b4a2c : 0x51626a), 3.2, 0.08), P.box(w, 0.16, 0.12, cx, 0.08, F + 0.04, 0x55514a),
            P.box(w + 0.1, 0.98, 0.16, cx, 3.25, F + 0.05, tone), steel(P.box(w, 0.06, 0.08, cx, 2.3, F + 0.06, 0x2c3236)));
        const m2 = Math.max(2, Math.round(w / 1.6));
        for (let i = 0; i <= m2; i++) parts.push(steel(P.box(0.07, 2.6, 0.1, cx - w / 2 + (w * i) / m2, 1.42, F + 0.06, 0x2c3236)));
        const canopy = o.toldo !== undefined;
        const sw = Math.min(w * .94, canopy ? 3.12 : 5.6);
        // Na frente de uma marquise baixa o nome precisa ficar na testeira.
        if (canopy) parts.push(P.box(sw + .14, .55, .07, cx, 2.55, F + 2.028, tone));
        parts.push(fascia(batch, shop.name, colors, sw, sw * 34 / 208, cx, canopy ? 2.55 : 3.25, F + (canopy ? 2.075 : .15)));
        const type = shop.type === 'hotel' ? 'hotel' : eats ? 'cafe' : 'loja';
        for (let i=0;i<m2;i++) {
            const x = cx - w/2 + w * (i+.5) / m2;
            const pane = interior(batch, type, (i+k)%2, w/m2-.066);
            const backing = pane.clone().translate(x,1.216,F+.048);
            const color = backing.attributes.color;
            for (let j=0;j<color.count;j++) color.setXYZ(j,.68,.65,.63);
            // A película tem metalicidade própria para a reflexão rasante.
            parts.push(backing, fragile(surf(pane.translate(x,1.216,F+.084), .05, 60 / 255, 1.25),'pane'));
            if (i === Math.floor(m2/2)) {
                parts.push(steel(P.cyl(.017,.017,.42,x-w/m2*.36,1.09,F+.178,0xb7b0a4,8)));
                for (const y of [.905,1.275]) parts.push(steel(P.cyl(.019,.019,.083,x-w/m2*.36,y,F+.137,0x958876,8,Math.PI/2)));
            }
        }
        if (eats) {
            // toldo listrado e mesas na calçada
            const stripes = o.toldo !== undefined || o.marquise ? 0 : Math.max(4, Math.round(w / 0.55));
            for (let i = 0; i < stripes; i++) {
                parts.push(cloth(P.box(w / stripes, 0.03, 1.5, cx - w / 2 + (i + 0.5) * (w / stripes), 2.62, F + 0.72, i % 2 ? 0xf5f1e6 : tone, 0, 0.3)),
                    cloth(P.box(w / stripes, 0.24, 0.02, cx - w / 2 + (i + 0.5) * (w / stripes), 2.29, F + 1.44, i % 2 ? 0xf5f1e6 : tone)));
            }
            const gap = free - out;
            if (gap > 1.4) for (let i = 0; i < Math.min(4, Math.floor(w / 2.3)); i++) parts.push(...table(cx + (i - (Math.min(4, Math.floor(w / 2.3)) - 1) / 2) * 2.3, F + Math.min(gap - 0.5, 1.5), shop.type === 'bar' ? 0xd9a514 : 0x7a4a26));
        } else if (shop.type === 'hotel' && !canopy) {
            parts.push(P.box(Math.min(w, 5), 0.2, 2.2, cx, 2.75, F + 1.1, tone));
            for (const s of [-1, 1]) parts.push(steel(P.cyl(0.07, 0.07, 2.7, cx + s * Math.min(w, 5) * 0.44, 1.35, F + 2.0, 0xc9ccce, 8)));
        }
        const at = new THREE.Vector3(cx, 0, F + 1).applyMatrix4(m);
        // Recepção junto à porta. Deixar a faixa das cadeiras livre para quem chega.
        const door = new THREE.Vector3(cx + Math.min(.85, w * .2), 0, F + .59).applyMatrix4(m);
        site.counters.push({ name: shop.name, menu: storeMenu(shop), ry: b.ry, x: door.x, z: door.z });
        site.halo(at.x, LAND_Y + 1.2, at.z, 1.6);
    });
    batch.add(dressed(parts, 0.9), m, { real: true });
}

/** McDonald's: loja de 12,9 × 26,8 m no lote do mapa, painel ripado, faixa amarela e totem. */
function mcdonalds(site) {
    const { batch, ground } = site;
    const f = frame(mapX(4970.9), mapZ(-45.5), 0.12);
    const W = 13.4;
    const D = 26.8;
    const H = 6.4;
    ground.add(f.ground(boxGeo(26, 0.06, 40, 1, 0.01, 0, 3)), S.asphalt);
    ground.add(f.ground(boxGeo(W, H, D, 0, H / 2, 0, 3)), S.wall, 0x55514c, true);
    const RED = ['#da291c', '#ffc72c'];
    const YELLOW = 0xffc72c;
    const z = D / 2;
    const parts = [P.box(W + 0.4, 0.35, D + 0.4, 0, H + 0.1, 0, 0x2f2d2b), P.box(W + 1.2, 0.3, 3.4, 0, 3.5, z + 1.4, YELLOW), P.box(W + 1.1, 0.06, 3.2, 0, 3.32, z + 1.4, 0xf4efe4)];
    // painel ripado de madeira na esquina e pano de vidro
    parts.push(P.box(4.6, H - 0.3, 0.3, -W / 2 + 2.4, H / 2, z + 0.12, 0x5e3b22));
    for (let k = 0; k < 15; k++) parts.push(P.box(0.14, H - 0.4, 0.12, -W / 2 + 0.35 + k * 0.3, H / 2, z + 0.3, 0x9b6a3d));
    parts.push(lit(P.box(8.2, 2.9, 0.1, 2.3, 1.55, z + 0.05, 0x7d5a34), 3.6, 0.07));
    for (let k = 0; k <= 6; k++) parts.push(steel(P.box(0.08, 2.9, 0.12, -1.8 + k * 1.37, 1.55, z + 0.1, 0x24272a)));
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) parts.push(lit(P.box(0.1, 1.9, 3.2, s * (W / 2 + 0.03), 1.7, 8.5 - k * 4.6, 0x6d5236), 3, 0.08));
    const arches = (cx, cy, cz, h, d = 0.24) => {
        for (const s of [-1, 1]) {
            const pts = [];
            for (let i = 0; i <= 14; i++) {
                const a = Math.PI * i / 14;
                pts.push([cx + s * h * 0.29 - Math.cos(a) * h * 0.29, cy - h / 2 + Math.sin(a) ** 0.75 * h, cz]);
            }
            parts.push(lit(P.tube(pts, d / 2 + h * 0.03, YELLOW, 7), 5, 0.4));
        }
    };
    arches(-W / 2 + 2.4, 4.6, z + 0.55, 1.7);
    parts.push(fascia(batch, 'McDonald’s', RED, 5.2, 0.85, 2.4, 4.9, z + 0.06, 4));
    // totem com os arcos, na beira da calçada
    parts.push(steel(P.cyl(0.16, 0.2, 7.4, 9.4, 3.7, z + 5.2, 0x3a3d40, 10)), P.box(3.4, 3.2, 0.4, 9.4, 8.4, z + 5.2, 0xda291c), P.box(3.4, 0.8, 0.36, 9.4, 6.3, z + 5.2, 0x25272a));
    for (const s of [-1, 1]) arches(9.4, 8.45, z + 5.2 + s * 0.3, 2.1, 0.16);
    parts.push(fascia(batch, 'DRIVE-THRU', ['#25272a', '#ffffff'], 3.2, 0.52, 9.4, 6.3, z + 5.39), fascia(batch, 'DRIVE-THRU', ['#25272a', '#ffffff'], 3.2, 0.52, 0, 0, 0.19).rotateY(Math.PI).translate(9.4, 6.3, z + 5.2));
    for (let k = 0; k < 3; k++) parts.push(...table(-0.6 + k * 2.6, z + 2.2, 0xb3221f));
    batch.add(dressed(parts, 0.9), f.m, { real: true });
    site.box(f, 0, 0, W, D);
    site.counters.push({ name: 'McDonald’s', menu: 'lanchonete', ry: f.ry, ...f.point(-2, z + .9) });
    site.dot(f, 9.4, z + 5.2, 0.4);
}

/** Churrascaria Tertúlia: dois pavimentos no lote da esquina, de frente para o mar. */
function tertulia(site) {
    const { batch, ground } = site;
    const f = frame(mapX(6078), mapZ(-33.5), 0.42);
    const W = 23;
    const D = 32;
    const H = 7;
    ground.add(f.ground(boxGeo(W + 4, 0.06, 9, 0, 0.01, D / 2 + 3, 3)), S.path, 0xc9b9a4);
    ground.add(f.ground(boxGeo(W, H, D, 0, H / 2, 0, 3)), S.wall, 0xe8dcc4, true);
    ground.add(f.ground(hipRoofGeo(W, D, 3.2, 0, H, 0, 0.9)), S.tile, 0xc9826a, true);
    const z = D / 2;
    const parts = [P.box(W + 0.2, 1.1, 0.2, 0, 0.55, z + 0.06, 0x8b5a3a), P.box(W + 0.4, 0.3, 0.5, 0, 3.6, z + 0.15, 0x5b3521)];
    // colunas de madeira, vidro corrido nos dois pavimentos e varanda com telhado
    for (let k = 0; k <= 7; k++) {
        const x = -W / 2 + 0.4 + k * (W - 0.8) / 7;
        parts.push(P.box(0.34, H, 0.4, x, H / 2, z + 0.16, 0x5b3521));
        if (k < 7) for (const y of [2.1, 5.2]) parts.push(lit(P.box((W - 0.8) / 7 - 0.5, 2.0, 0.08, x + (W - 0.8) / 14, y, z + 0.05, 0x6e4a2a), 3.4, 0.08));
    }
    parts.push(P.box(7.4, 0.3, 4.2, 0, 3.75, z + 2.1, 0x5b3521), P.box(2.6, 2.7, 0.12, 0, 1.35, z + 0.16, 0x3a2417));
    for (const s of [-1, 1]) parts.push(P.box(0.36, 3.6, 0.36, s * 3.3, 1.8, z + 3.8, 0x5b3521));
    parts.push(P.box(9.6, 1.7, 0.2, 0, 5.4, z + 0.42, 0x7a1d17), fascia(batch, 'Churrascaria Tertúlia', ['#7a1d17', '#f6dfa4'], 9.2, 1.5, 0, 5.4, z + 0.54, 4));
    batch.add(dressed(parts, 0.9), f.m, { real: true });
    site.box(f, 0, 0, W, D);
    site.counters.push({ name: 'Churrascaria Tertúlia', menu: 'bar', ry: f.ry, ...f.point(1, z + .95) });
}

/** Posto Rede Sete: cobertura de 33 × 11 m, seis bombas e loja. */
function posto(site) {
    const { batch, ground } = site;
    const f = frame(mapX(5331), mapZ(-24), 0.08);
    const BLUE = 0x173f8a;
    ground.add(f.ground(boxGeo(34, 0.06, 34, 0, 0.01, -4, 3)), S.concrete, 0xc4c1b9);
    const parts = [P.box(33, 0.95, 11, 0, 5.6, 4, 0xf3f4f4), P.box(33.1, 0.4, 11.1, 0, 5.5, 4, BLUE), P.box(33.12, 0.1, 11.12, 0, 5.22, 4, 0xf2b51d), lit(P.box(30, 0.04, 8, 0, 5.1, 4, 0xf7f7f2), 5)];
    for (const x of [-11, 0, 11]) {
        parts.push(P.box(0.55, 5.1, 0.55, x, 2.55, 4, 0xe4e6e7), P.box(4.6, 0.2, 1.3, x, 0.1, 4, 0xbdb9ae));
        for (const s of [-1, 1]) parts.push(P.box(0.85, 1.75, 0.6, x + s * 1.45, 1.05, 4, 0xf3f4f4), P.box(0.87, 0.5, 0.62, x + s * 1.45, 1.75, 4, BLUE), lit(P.box(0.5, 0.26, 0.64, x + s * 1.45, 1.35, 4, 0x9fc3cf), 3));
    }
    parts.push(P.box(24, 3.8, 8, 0, 1.9, -12, 0xeceef0), P.box(24.3, 0.7, 8.3, 0, 3.7, -12, BLUE), lit(P.box(21, 2.2, 0.08, 0, 1.4, -7.97, 0x51626a), 3.4, 0.08));
    for (let k = 0; k <= 9; k++) parts.push(steel(P.box(0.08, 2.3, 0.12, -10.5 + k * 21 / 9, 1.4, -7.93, 0x2c3236)));
    const RS = ['#173f8a', '#ffffff'];
    parts.push(fascia(batch, 'REDE SETE', RS, 5, 0.8, 0, 5.62, 9.57, 5), fascia(batch, 'CONVENIÊNCIA', RS, 4, 0.62, 0, 3.7, -7.8, 4));
    parts.push(steel(P.box(0.3, 6, 0.3, -15, 3, 12.5, 0xc9ccce)), P.box(2.6, 4, 0.4, -15, 5.4, 12.5, BLUE), fascia(batch, 'REDE SETE', RS, 2.4, 0.4, -15, 6.8, 12.72, 5));
    batch.add(dressed(parts, 0.9), f.m, { real: true });
    site.counters.push({ name: 'Conveniência Rede Sete', menu: 'mercado', ry: f.ry, ...f.point(2, -7.1) });
    site.box(f, 0, -12, 24, 8);
    for (const x of [-11, 0, 11]) site.dot(f, x, 4, 1.9);
}

/**
 * Escolástica Rosa (1908): 71 × 17,6 m, creme com molduras ocre, telha de barro, frontões de voluta
 * no centro e na ponta oeste, alpendre até a calçada e mureta de pedra com gradil branco.
 */
function escolastica(site) {
    const { batch, ground } = site;
    const f = frame(mapX(5040.1), mapZ(-34), -0.005);
    const W = 71;
    const D = 17.6;
    const H = 8;
    const CREME = 0xefe2c2;
    const OCRE = 0xcda75a;
    const PEDRA = 0x7d6a55;
    const z = D / 2;
    const arch = (r, depth, sy, x, y, zz, c) => P.geo(new THREE.CylinderGeometry(r, r, depth, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, sy, 1).translate(x, y, zz), c);
    ground.add(f.ground(boxGeo(W, H, D, 0, H / 2, 0, 3)), S.wall, CREME, true);
    ground.add(f.ground(hipRoofGeo(W, D, 3.4, 0, H, 0, 1.1)), S.tile, 0xd0694a, true);
    ground.add(f.ground(boxGeo(13, H + 1.6, 3, 0, (H + 1.6) / 2, z + 0.9, 3)), S.wall, CREME, true);
    ground.add(f.ground(boxGeo(11, H + 1.2, 1.6, -W / 2 + 6, (H + 1.2) / 2, z + 0.3, 3)), S.wall, CREME, true);
    const parts = [P.box(W + 0.5, 0.45, D + 0.5, 0, H - 0.1, 0, OCRE), P.box(W + 0.3, 0.8, D + 0.3, 0, 0.4, 0, PEDRA), P.box(W + 0.24, 0.22, D + 0.24, 0, 4.15, 0, OCRE)];
    // mãos-francesas do beiral
    for (let x = -W / 2 + 0.6; x < W / 2; x += 1.4) parts.push(P.box(0.12, 0.3, 0.8, x, H - 0.35, z + 0.45, 0x5a3a24));
    // frontão barroco: cimalha, arco, volutas e vasos
    const gable = (x, y, zz, w) => {
        const r = w * 0.27;
        parts.push(P.box(w + 0.5, 0.36, 0.7, x, y, zz, OCRE), arch(r + 0.22, 0.4, 0.95, x, y + 0.16, zz - 0.08, OCRE), arch(r, 0.5, 0.95, x, y + 0.16, zz - 0.05, CREME));
        for (const s of [-1, 1]) {
            parts.push(arch(w * 0.13, 0.42, 1.1, x + s * w * 0.36, y + 0.16, zz - 0.05, CREME), P.geo(new THREE.CylinderGeometry(w * 0.055, w * 0.055, 0.56, 16).rotateX(Math.PI / 2).translate(x + s * w * 0.36, y + 0.16 + w * 0.06, zz - 0.05), OCRE));
            parts.push(P.cyl(0.12, 0.2, 0.4, x + s * w * 0.48, y + 0.38, zz - 0.05, OCRE, 10), P.cyl(0.3, 0.16, 0.44, x + s * w * 0.48, y + 0.8, zz - 0.05, CREME, 10), P.cyl(0.04, 0.26, 0.24, x + s * w * 0.48, y + 1.14, zz - 0.05, OCRE, 10));
        }
        parts.push(P.geo(new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.56, 18).rotateX(Math.PI / 2).translate(x, y + r * 0.5, zz - 0.04), OCRE));
    };
    gable(0, H + 1.7, z + 2.2, 13);
    gable(-W / 2 + 6, H + 1.3, z + 0.95, 11);
    const window_ = (x, y, zz) => {
        parts.push(P.box(1.75, 2.35, 0.12, x, y, zz, OCRE), lit(P.box(1.3, 1.95, 0.14, x, y, zz, 0x33454d), 4, 0.1), P.box(0.08, 1.95, 0.18, x, y, zz, 0xe9e2cc),
            arch(0.87, 0.14, 0.55, x, y + 1.15, zz, OCRE), P.box(2.0, 0.16, 0.3, x, y - 1.25, zz + 0.06, OCRE));
        for (const dy of [-0.5, 0, 0.5]) parts.push(P.box(1.3, 0.06, 0.18, x, y + dy, zz, 0xe9e2cc));
    };
    for (let k = 0; k < 20; k++) {
        const x = -W / 2 + 2.2 + k * (W - 4.4) / 19;
        if (Math.abs(x) < 7.2) continue;
        const front = x < -W / 2 + 11.5 ? z + 1.15 : z + 0.05;
        for (const y of [2.35, 5.95]) window_(x, y, front);
        if (k % 3 === 0 && front < z + 1) parts.push(P.box(0.5, H, 0.24, x - 1.65, H / 2, z + 0.08, OCRE));
    }
    for (const x of [-4.2, 4.2]) for (const y of [2.35, 6.1]) window_(x, y, z + 2.45);
    window_(0, 6.1, z + 2.45);
    parts.push(P.box(2.6, 3.5, 0.16, 0, 1.75, z + 2.46, 0x4a2f20), P.box(3.4, 0.3, 0.4, 0, 3.65, z + 2.5, OCRE), fascia(batch, 'ESCOLÁSTICA ROSA', ['#e6d3a3', '#5a3d1c'], 6, 0.8, 0, 8.75, z + 2.42, 1));

    // alpendre de telha sobre pilares de pedra, da porta até a calçada
    const edge = warpZ(f.x, ZONES.buildFront) - f.z - 0.3;
    const from = z + 2.6;
    const long = edge - from;
    if (long > 2) {
        ground.add(f.ground(hipRoofGeo(4.6, long, 1.3, 0, 3.5, from + long / 2, 0.4)), S.tile, 0xd0694a, true);
        parts.push(P.box(4.6, 0.26, long, 0, 3.38, from + long / 2, 0x5a3a24));
        for (let k = 0; k <= 2; k++) for (const s of [-1, 1]) parts.push(P.box(0.6, 3.3, 0.6, s * 2, 1.65, from + 0.3 + ((long - 0.6) * k) / 2, PEDRA));
        gable(0, 3.6, edge + 0.3, 4.8);
    }
    // mureta de pedra e gradil branco
    for (const s of [-1, 1]) {
        const w = W / 2 - 2.6;
        const cx = s * (2.6 + w / 2);
        parts.push(P.box(w, 0.9, 0.4, cx, 0.45, edge, PEDRA), P.box(w, 0.08, 0.5, cx, 0.93, edge, 0x9a8870), P.box(w, 0.06, 0.05, cx, 2.16, edge, 0xeceae2), P.box(w, 0.06, 0.05, cx, 1.12, edge, 0xeceae2));
        for (let x = 0.15; x < w; x += 0.3) parts.push(P.box(0.03, 1.2, 0.03, cx - w / 2 + x, 1.6, edge, 0xeceae2));
    }
    batch.add(dressed(parts), f.m, { real: true });
    site.box(f, 0, 0.8, W, D + 2);
}

/** Quiosque D'Boa Açaí no passeio da Ponta da Praia: mesmo módulo, com o nome nos dois lados. */
function dboa(site) {
    const x = mapX(6283);
    const f = frame(x, warpZ(x, ZONES.wall) - 7.5, Math.PI);
    const name = 'D’Boa Açaí';
    const parts = [...kioskParts(P)];
    for (const u of [-1, 1]) {
        site.counters.push({ name, menu: 'cocos', kiosk: true, ry: f.ry, ...f.point(u * KIOSK_BAY, .55), front: f.point(u * KIOSK_BAY, 2.6) });
        parts.push(kioskSign(site.batch, name).translate(u * KIOSK_BAY, 2.72, 1.75), kioskSign(site.batch, name).rotateY(Math.PI).translate(u * KIOSK_BAY, 2.3, -1.76));
    }
    for (const [tx, tz] of [[-3.5, 4.5], [0, 4.9], [3.5, 4.5]]) parts.push(...table(tx, tz, 0x6a2c91));
    site.batch.add(dressed(parts, 0.8), f.m, { real: true });
    site.box(f, 0, -0.1, 10, 3.4);
    site.halo(f.x, LAND_Y + 1.6, f.z, 2.2);
}

const LOTS = [[4970.9, mcdonalds], [6078, tertulia], [5331, posto], [5040.1, escolastica], [6283, dboa]];

/** Gerador de setor: vitrines dos prédios e lotes que caem em [X_WEST, X_EAST). */
export function shopSector({ batch, terrain, props }) {
    const blockers = [];
    const site = {
        batch, ground: terrain.ground, counters: props?.counters ?? [],
        halo: (x, y, z, s) => batch.halos.push({ x, y, z: unwarpZ(x, z), s }),
        // retângulo girado vira discos ao longo do eixo maior
        box(f, cx, cz, w, d) {
            const r = Math.min(w, d) / 2;
            const long = Math.max(w, d) - 2 * r;
            const n = Math.max(1, Math.ceil(long / r));
            for (let k = 0; k <= n; k++) {
                const t = (k / n - 0.5) * long;
                blockers.push({ ...f.point(cx + (w > d ? t : 0), cz + (w > d ? 0 : t)), r });
            }
        },
        dot: (f, x, z, r) => blockers.push({ ...f.point(x, z), r })
    };
    let any = false;
    for (const b of BUILDINGS) {
        if (!b.shops || b.x < X_WEST || b.x >= X_EAST) continue;
        storefront(site, b);
        any = true;
    }
    for (const [s, make] of LOTS) {
        const x = s - S0;
        if (x < X_WEST || x >= X_EAST) continue;
        make(site);
        any = true;
    }
    return any ? { root: new THREE.Group(), blockers } : null;
}
