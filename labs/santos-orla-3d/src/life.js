/**
 * Vida na orla: gente de verdade (avatares de avatars.js na multidão instanciada de crowd.js,
 * movimento capturado de pessoas reais, motion.js) — pedestres no calçadão, no passeio da praia, nos
 * caminhos do jardim e na calçada dos prédios, corredores, ciclistas na ciclovia, gente nos
 * bancos, nas mesas dos quiosques, nas cadeiras e cangas da praia, rodas de conversa,
 * banhistas com água pela cintura, cães na guia (dogs.js) e gaivotas/urubus planando.
 *
 * Janela: a orla tem 7,5 km e a vida só existe a ±R do foco da câmera (R = 260 m no nível
 * alto, 230 no médio, 170 no baixo; ciclistas R + 80). A densidade por metro é a de antes,
 * quando quality.people valia para 694 m de praia e a cena punha ~2,2 figurantes por unidade:
 *   figurantes na janela = 2,2 · quality.people · 2R / 694        (263 · 128 · 28)
 *   45 % andando e vagas de bancos, quiosques, areia, mar, jogos e rodas.
 *   A areia recebe orçamento próprio de verão, sem retirar moradores da cidade.
 *   ciclistas = quality.cyclists · 2(R + 80) / 694                 (34 · 22 · 11)
 * Quem anda vive num anel de 2R: ao sair por uma ponta da janela reaparece na outra como
 * outra pessoa (outro avatar, altura e roupa), sempre a mais de 140 m de quem olha. Quem está
 * parado tem endereço: cada banco, cadeira, canga e mesa dos setores carregados, e cada
 * célula de 9 m de areia, sorteia pelo próprio lugar se há alguém e quem é — voltar ao mesmo
 * banco encontra a mesma pessoa. A lista é refeita quando o foco anda 30 m; nada dos setores
 * fica guardado (eles entram e saem), só as coordenadas copiadas.
 *
 * Coordenadas: a simulação corre no corte canônico (faixas de ZONES) e cada pessoa é escrita
 * em z real = warpZ(x, z canônico); o rumo vem do próprio deslocamento real, então acompanha
 * a avenida onde ela desvia. Nos canais os caminhos do jardim convergem para a passarela.
 *
 * Regras:
 *   - quem anda segue um "trilho" z = f(x); a fase da marcha avança com a distância
 *     (um laço da captura a cada `ciclo` m, vezes a escala da pessoa) → o pé não desliza;
 *   - cada um anda no próprio jeito: a tomada é sorteada e a velocidade é a natural dela ±6 %
 *     (0,7–1,6 m/s andando, 2,3–3,3 correndo); bike 4,6–7,2 m/s (16–26 km/h);
 *   - cada pedestre estima a aproximação do visitante antes de ceder passagem. Dá mais
 *     espaço a bicicletas, ajusta o ritmo ao par e olha na direção de buzinas próximas;
 *   - bola só existe com quem joga: a partida entra inteira na lista ou não entra (games.js);
 *   - objeto tem dono: guarda-sol com alguém embaixo, vendedor no carrinho e no balcão do
 *     quiosque, gente no ponto de ônibus. As vagas vão para o que está mais perto do foco;
 *   - ciclistas freiam para o visitante na ciclovia: v = v_cruzeiro · clamp((vão − 1,5) / 6, 0, 1);
 *   - gente: 17 avatares; cada pessoa sorteia altura (92–102 % da do avatar; crianças
 *     80–100 %), compleição (95–107 %) e o giro de matiz das cores frias da roupa (±0,8 rad);
 *   - cães: 1 a cada ~5 pedestres (teto 18 · 11 · 4), dez raças em rodízio, 0,7–1 m à frente do dono, do lado de fora;
 *     a guia é uma parábola de 4 trechos entre a mão e a coleira;
 *   - ninguém atravessa nada: os trilhos contornam o que o mapa de ocupação acusa (space.js);
 *   - quem passa a menos de 4 m do visitante vira o rosto para ele;
 *   - na água só entra quem está em roupa de banho;
 *   - famílias vão embora em horários distintos. À noite, alguns ainda caminham na areia;
 *   - alcance: ao nível da rua a pessoa some depois de ~140 m (< 5 px), mais longe em voo;
 *   - aves: um único InstancedMesh; a batida de asa é feita no vertex shader
 *       y += |aWing| · sin(t·f + fase) · amplitude   (urubus planam: amplitude ≈ 0).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pose, skate, stride, takeOf } from './people.js';
import { bikeGeometry, ride, AXLE_Y, HUB } from './bike.js';
import { lightScene, litByLamps } from './lights.js';
import { clipOf, loadMotion, locomotion, motionReady, play, strideLength } from './motion.js';
import { cover, umbrellas } from './chuva-na-rua.js';
import { Crowd } from './crowd.js';
import { createFishing } from './pesca.js';
import { beachAttendance } from './veraneio.js';
import { loadAvatar, loadAvatarIndex, addCrowdKind, crowdHeight } from './avatars.js';
import { dogRig, dogStride, poseDog } from './dogs.js';
import { seeded, damp, clamp, smoothstep } from '../../shared/gfx/core.js';
import {
    ZONES, CANALS, LAND_Y, PLATFORMS, WALK, WALK_WEST, WALK_EAST, FOOTBRIDGE_Z,
    SECTOR, SECTOR_ORIGIN, ANGLERS, sectorOf, groundY, worldGroundY, seaDepth, shoreline, warpZ, unwarpZ, warpSlope, bandScale, bandGone, hasSand, sandWidth, onSand, gardenKind
} from './config.js';
import { gardenPathA, gardenPathB, twoPaths } from './terrain.js';
import { JUNCTIONS } from './signals.js';
import { SKATE_LINES, skateHole } from './emissario.js';
import { P } from './props.js';
import { KIOSK_BAY } from './kiosks.js';
import { Adornos } from './visual.js';
import { DUSK } from './batch.js';
import { createGames } from './games.js';
import { Reacoes, fallenBike } from './queda.js';
import { FROTA } from './frota.js';
import { CAR_KINDS, carBody, carMaterial, lamps } from './cars.js';
import { MOTOS } from './motos.js';
import { pilot, RiderGear } from './piloto.js';
import { terrainStops } from './livre.js';
import { skateboardGeometry } from './skate.js';
import { REGULARS, exercise, stroke } from './ginastica.js';
import { bodyOf, childShape, stampCloth } from './corpo.js';
import { createScenes, isScene, poseScene, setRunner } from './cenas.js';
import { PLAY, travel } from './parque.js';
import { HOLD, createBabies } from './bebes.js';
import { createPigeons } from './pombas.js';
import { belongings, createBelongings } from './pertences.js';
import { ASSENTO, cower, sitOn } from './assento.js';
import { detail, liteShadow, split } from './lod.js';
import { Corpos } from './corpos.js';
import { antecipa, atender, impacto, olhar } from './atencao.js';
import { advanceLine, closed, planLine, tentAt, vendorAt } from './fila.js';
import { canServe, HAWKS, createHawkers, hawkerShop, hitCart } from './ambulantes.js';

/** Quem treina na estação: séries de repetições e uma pausa com os pés no chão. */
const WORKOUT = { barra: { time: 2.3, reps: 7, rest: 9 }, flexao: { time: 1.6, reps: 12, rest: 8 } };
function train(h, id, t, sex, who) {
    const w = WORKOUT[id];
    const set = w.time * w.reps;
    const at = t % (set + w.rest);
    if (at > set) return pose(h, 'hips', t, sex, who);
    exercise(h, id, stroke((at % w.time) / w.time), { t, tired: at / set * 0.7 });
}


function birdGeometry() {
    const body = new THREE.SphereGeometry(1, 8, 6);
    body.scale(0.09, 0.08, 0.3);
    const parts = [];
    const add = (g, wingFn) => {
        const n = g.index ? g.toNonIndexed() : g;
        n.deleteAttribute('uv');
        const p = n.attributes.position;
        const w = new Float32Array(p.count);
        for (let i = 0; i < p.count; i++) w[i] = wingFn(p.getX(i));
        n.setAttribute('aWing', new THREE.BufferAttribute(w, 1));
        n.computeVertexNormals();
        parts.push(n);
    };
    add(body, () => 0);
    for (const s of [-1, 1]) {
        const g = new THREE.BufferGeometry();
        // asa em 2 segmentos (braço + mão), afilando
        const v = [
            [0, 0, 0.1], [0, 0, -0.1], [s * 0.38, 0, 0.11], [0, 0, -0.1], [s * 0.38, 0, -0.07], [s * 0.38, 0, 0.11],
            [s * 0.38, 0, 0.11], [s * 0.38, 0, -0.07], [s * 0.78, 0, 0.0]
        ];
        const order = s > 0 ? v : v.map((_, i, a) => a[i - (i % 3) + (2 - (i % 3))]);
        g.setAttribute('position', new THREE.Float32BufferAttribute(order.flat(), 3));
        add(g, (x) => Math.abs(x));
    }
    const tail = new THREE.BufferGeometry();
    tail.setAttribute('position', new THREE.Float32BufferAttribute([0.05, 0, -0.26, -0.05, 0, -0.26, 0, 0, -0.44], 3));
    add(tail, () => 0);
    return mergeGeometries(parts);
}

function footShadowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,0.9)');
    gr.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
}

/** Sorteio fixo por endereço (lugar, pessoa, geração): inteiro + sal → [0, 1). */
function hash(k, salt) {
    let h = Math.imul(k | 0, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const address = (x, z) => Math.imul(Math.round(x * 4), 73856093) ^ Math.imul(Math.round(z * 4), 19349663);
const mod = (v, n) => ((v % n) + n) % n;

const OLD_LENGTH = 694;      // m de orla para os quais quality.people/cyclists foram calibrados
// Elencos por situação (ids de assets/gente/index.json; repetição = peso no sorteio).
const STREET = ['h1', 'h2', 'h3', 'h4', 'h7', 'm1', 'm2', 'm3', 'm4', 'm5', 'h1', 'm1', 'h2', 'm2', 'h3', 'm4', 'h6', 'm6', 'h5', 'm5', 'm5'];
// jardim e calçadão: metade está indo ou voltando da areia
const PROMENADE = ['h1', 'h2', 'h3', 'h4', 'h7', 'm1', 'm2', 'm3', 'm4', 'm5', 'h5', 'm5', 'h5', 'm5', 'h5', 'm5', 'h5', 'm5', 'h5', 'm5', 'm5', 'h6', 'm6'];
const SEATED = ['h1', 'h2', 'h3', 'h4', 'h7', 'm1', 'm2', 'm3', 'm4', 'h6', 'm6'];   // sem a saia da m7
const SPORT = ['h6', 'm6', 'h6', 'm6', 'h2', 'm3'];
const BEACH = ['h5', 'm5', 'h5', 'm5', 'h5', 'm5', 'h6', 'm6', 'c1', 'c2', 'c3'];
const SUN = ['h5', 'm5'];            // em roupa de banho: só eles entram na água
const PLAYERS = ['h5', 'm5', 'h5', 'm5', 'h6'];
const KIDS = ['c1', 'c2', 'c3'];
// aparelhos modestos carregam só nove avatares (menos memória e menos lotes)
const LITE = new Set(['h1', 'h3', 'h5', 'h6', 'm1', 'm2', 'm5', 'm6', 'c1']);
// Mantêm o corpo e a roupa mesmo se a história reencontrar a pessoa em outro bairro.
// Só modelos de LITE: os outros não carregam em aparelhos modestos.
const STORY = new Map([
    ['Lia', { who: 31001, roster: ['m6'] }],
    ['Beto', { who: 31002, roster: ['h6'] }],
    ['Nina', { who: 31003, roster: ['m1'] }],
    ['Nair', { who: 31004, roster: ['m2'] }],
    ['Cris', { who: 31005, roster: ['m1'] }],
    ['Dani', { who: 31009, roster: ['m5'] }],
    ['Jô', { who: 31011, roster: ['m2'] }],
    ['Tonho', { who: 31010, roster: ['h3'] }],
    ['Brandão', { who: 31006, roster: ['h3'] }],
    ['Capanga', { who: 31007, roster: ['h1'] }],
    ['Ladrão', { who: 31008, roster: ['h5'] }]
]);
// ocupação dos lugares dos setores e da areia (fração dos lugares com alguém)
const P_BENCH = 0.3;
const P_SEAT = 0.3;
const P_LEAD = 0.92;         // a primeira cadeira de cada guarda-sol
const P_CHAIR = 0.45;
const P_TOWEL = 0.45;
const BEACH_CELL = 9;        // m: uma chance de alguém em pé na areia e outra de banhista
const P_STAND = 0.34;
const P_BATH = 0.3;
const TALK_CELL = 46;        // m: uma chance de roda de conversa
const P_TALK = 0.55;
const GANG = 6;              // capangas que uma missão pode pôr em cena
const SETTLE = 30;           // m andados pelo foco entre duas revisões de quem está parado

export function createLife(quality) {
    const root = new THREE.Group();
    root.name = 'life';
    const rnd = seeded(0x51fe);
    const low = quality.id === 'low';
    const R = low ? 170 : quality.id === 'medium' ? 230 : 260;
    const span = 2 * R;
    const RC = R + 80;
    const total = Math.round((2.2 * quality.people * span) / OLD_LENGTH);
    const nWalk = Math.round(total * 0.45);
    const nShore = low ? 16 : 24;
    const nSummer = low ? 120 : quality.id === 'medium' ? 160 : 184;
    const nSpot = low ? 76 : Math.round(total * (quality.id === 'medium' ? 1.75 : 1.4));
    const nBike = Math.max(2, Math.round((quality.cyclists * 2 * RC) / OLD_LENGTH));
    const nDog = Math.min(low ? 4 : quality.id === 'medium' ? 11 : 18, Math.floor(nWalk / 5));
    const nFallen = low ? 6 : 12;
    const nCross = low ? 4 : quality.id === 'medium' ? 9 : 14;
    const nSkate = low ? 2 : SKATE_LINES.length;
    const crowd = new Crowd(nWalk + nShore + nSpot + nSummer + nBike + nDog + nCross + nSkate + 5 + GANG + nFallen, low);
    const passenger = { h: crowd.add() };
    const reactions = new Reacoes();
    reactions.onLeave = (p) => {
        // Reacoes limpa a queda logo após entregar o corpo, inclusive se estava fugindo.
        if (p.mode && !p.lane) forget(p.who);
        fallen.keep(p);
    };
    reactions.onEscape = scare;
    root.add(crowd.root);
    crowd.adorn = new Adornos(crowd, low);
    root.add(crowd.adorn.root);
    litByLamps(crowd.adorn.material);
    const caps = umbrellas(root, nWalk + nShore);
    const HAND_R = crowd.joints.findIndex((j) => j.bone.name === 'handR');
    const FOOT_L = crowd.joints.findIndex((j) => j.bone.name === 'footL');
    const FOOT_R = crowd.joints.findIndex((j) => j.bone.name === 'footR');
    const hips = crowd.joints.find((j) => j.bone.name === 'hips');
    const chest = crowd.joints.find((j) => j.bone.name === 'chest');
    const head = crowd.joints.find((j) => j.bone.name === 'head');
    const HAND_L = crowd.joints.findIndex((j) => j.bone.name === 'handL');

    // ---------- elenco: os avatares chegam em paralelo, sem segurar a entrada ----------
    const cast = new Map();      // id → avatar (com .info do index.json)
    const rigs = new Map();      // raça → esqueleto do cão
    const stats = { ms: 0, bytes: 0, avatars: 0, dogs: 0 };
    const pick = (list) => (low ? list.filter((id) => LITE.has(id)) : list);
    const ROSTER = { street: pick(STREET), promenade: pick(PROMENADE), seated: pick(SEATED), sport: pick(SPORT), beach: pick(BEACH), sun: pick(SUN), players: pick(PLAYERS), kids: pick(KIDS) };
    // de perto (< 7 m) o nível alto mostra a malha original; os outros ficam em dois níveis
    const lods = quality.id === 'high' ? [0, 1, 2] : [1, 2];
    const t0 = performance.now();
    loadMotion();
    const ready = loadAvatarIndex(new URL('../assets/gente/index.json', import.meta.url).href).then((list) => {
        const wanted = new Set(Object.values(ROSTER).flat());
        return Promise.all(list.filter((it) => wanted.has(it.id)).map(async (it) => {
            const avatar = await loadAvatar(it.url, { normalMap: false });
            avatar.info = it;
            // Chegam depois de a orla já ter acendido os postes. Os níveis dividem o material.
            litByLamps(addCrowdKind(crowd, it.id, avatar, lods)[0].mesh.material);
            cast.set(it.id, avatar);
            stats.bytes += it.bytes.bin + it.bytes.webp;
            stats.avatars++;
        }));
    }).then(() => { stats.ms = Math.round(performance.now() - t0); })
        .catch((error) => console.warn('Vida: avatares indisponíveis.', error));
    // vira-lata caramelo primeiro; no nível leve, quatro raças
    const BREEDS = ['caramelo', 'labrador', 'salsicha', 'poodle', 'pastor', 'pug', 'collie', 'beagle', 'husky', 'chocolate'].slice(0, nDog);
    for (const breed of BREEDS) {
        loadAvatar(new URL(`../assets/caes/${breed}.bin`, import.meta.url).href).then((avatar) => {
            litByLamps(addCrowdKind(crowd, breed, avatar, lods)[0].mesh.material);
            rigs.set(breed, dogRig(avatar.meta));
            stats.dogs++;
        }).catch((error) => console.warn('Vida: cão indisponível.', error));
    }

    // ---------- pânico ----------
    // Quem morreu não volta a aparecer no mesmo banco, roda ou guarda-sol.
    const lost = new Set();
    function forget(who) {
        lost.add(who);
        if (lost.size > 80) lost.delete(lost.values().next().value);
    }
    /**
     * Corre para longe de (x, z) por qualquer piso livre: a cada 0,18 s escolhe, entre nove rumos,
     * o mais próximo do oposto ao perigo que esteja aberto 0,6 e 1,5 m adiante.
     */
    const RUMOS = [0, 0.45, -0.45, 0.95, -0.95, 1.55, -1.55, 2.3, -2.3];
    const open = (x, z) => x > WALK_WEST + 2 && x < WALK_EAST - 2 && !space.solid(x, z, 0.28) && !terrainStops(x, z, 0.3) && seaDepth(unwarpZ(x, z), x) < 0.35;
    function flee(p, x, z, delay = 0) {
        const o = p.h.object;
        p.flee = {
            x: o.position.x, z: o.position.z, y: o.position.y, yaw: o.rotation.y, dx: x, dz: z,
            t: -delay, look: 0, v: 0, turn: 0, speed: 4.1 + 1.3 * hash(p.who, 51), phase: hash(p.who, 52)
        };
        // Levanta e sai de cima da cadeira, do banco ou do aparelho antes de qualquer outra coisa.
        const f = p.flee;
        // O endereço continua disponível quando a equipe já saiu do setor.
        if (p.cart || p.kiosk || p.counter || p.queue) f.vendor = true;
        if (!open(f.x, f.z)) f.exit = space.nearest(f.x, f.z, 0.3, 3.2);
    }
    /** O dono do carrinho recua do balcão antes de correr, mesmo se o impacto veio de lado. */
    function leaveCart(p) {
        const cart = p.cart;
        if (!cart?.broken || !p.ready || p.fall || p.flee || p.threat) return;
        const z = warpZ(cart.x, cart.z);
        p.h.object.position.set(p.x, p.y, p.z);
        p.h.object.rotation.y = p.ry;
        flee(p, cart.x, z, 0.07 + 0.09 * (1 - p.caution));
        const f = p.flee;
        f.vendor = true;
        for (const a of [0, 0.7, -0.7]) {
            const dx = -Math.sin(p.ry + a), dz = -Math.cos(p.ry + a);
            if (!open(f.x + dx * .5, f.z + dz * .5) || !open(f.x + dx, f.z + dz)) continue;
            f.exit = [f.x + dx, f.z + dz];
            break;
        }
        p.cart = null;
    }
    /** Tira a pessoa do lugar ou do trilho dela e a deixa solta para brigar, filmar ou correr. */
    function engage(p) {
        if (p.flee) return true;
        const free = p.lane ? !p.dog : p.taken ? false : ousted.includes(p) || (!!p.mode && !p.water);
        if (!free || !p.h.object.visible) return false;
        const { position } = p.h.object;
        flee(p, position.x, position.z);
        if (p.opening) p.opening = 0;
        return true;
    }
    /** Só esta pessoa se assusta com (x, z). */
    function scare(p, x, z, delay) {
        if (p.lane) {
            p.panic = 5;
            p.dir = Math.sign(p.h.object.position.x - x) || p.dir;
        } else if (p.mode && !p.water && !p.flee) flee(p, x, z, delay);
    }
    /** Quem está solto: foge, briga ou filma. Desenha e devolve a distância à câmera. */
    function loose(p, t, dt, posed) {
        runAway(p, dt);
        p.x = p.flee.x;
        p.z = p.flee.z;
        p.zc = unwarpZ(p.x, p.z);
        reactions.register(p);
        const distance = sight(p.h.object.position);
        if (distance < 0) return;
        if (!posed?.()) runPose(p, dt, t);
        if (p.stagger && !p.fall) brawl.flinch(p, dt);
        reactions.pose(p);
        crowd.write(p.h);
        crowd.show(p.h, distance, casts);
        treadCrowd(p, distance);
        if (p.rider) {
            gear.put(p.rider.shell, head.world);
            if (p.rider.pack) gear.cargo(p.rider.pack, p.drop, p.flee.t);
        }
        if (p.flee.foe?.role === 'filma' && p.flee.foe.t > 0 && distance < 40) phoneInHand();
    }

    let brawl = null;
    let phoneCount = 0;
    function phoneInHand() {
        if (phoneCount < phones.instanceMatrix.count) phones.setMatrixAt(phoneCount++, m.multiplyMatrices(crowd.joints[HAND_R].world, grip));
    }
    function runAway(p, dt) {
        const f = p.flee;
        f.t += dt;
        const o = p.h.object;
        if (f.cower > 0 && !p.fall && !f.foe && f.t > 0) {
            f.cower -= dt;
            f.v = 0;
        } else if (f.exit && !p.fall && (f.t > 0 || f.foe)) {
            const dx = f.exit[0] - f.x, dz = f.exit[1] - f.z, d = Math.hypot(dx, dz);
            const go = Math.min(d, 2.4 * dt);
            if (d > 0.02) {
                f.x += dx / d * go;
                f.z += dz / d * go;
                f.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - f.yaw), Math.cos(Math.atan2(dx, dz) - f.yaw)) * (1 - Math.exp(-7 * dt));
            }
            f.v = 1.6;
            if (d <= 0.05) f.exit = null;
        } else if (f.foe && !p.fall) brawl.move(p, dt, open);
        else if (!p.fall && f.t > 0) {
            if ((f.look -= dt) <= 0) {
                f.look = 0.18;
                const away = Math.atan2(f.x - f.dx, f.z - f.dz) + (hash(p.who, 53) - 0.5) * 0.9;
                f.turn = null;
                for (const a of RUMOS) {
                    const s = Math.sin(away + a), c = Math.cos(away + a);
                    if (!open(f.x + 0.6 * s, f.z + 0.6 * c) || !open(f.x + 1.5 * s, f.z + 1.5 * c)) continue;
                    f.turn = away + a;
                    break;
                }
            }
            f.v = damp(f.v, f.turn === null ? 0 : f.speed * (f.t > 11 ? 0.55 : 1), 4, dt);
            if (f.turn !== null) f.yaw += Math.atan2(Math.sin(f.turn - f.yaw), Math.cos(f.turn - f.yaw)) * (1 - Math.exp(-9 * dt));
            const nx = f.x + Math.sin(f.yaw) * f.v * dt, nz = f.z + Math.cos(f.yaw) * f.v * dt;
            if (open(nx, nz)) {
                f.x = nx;
                f.z = nz;
            } else f.v *= 0.5;
        } else if (p.fall) f.v = 0;
        o.position.set(f.x, damp(f.y, groundY(f.x, unwarpZ(f.x, f.z)), 12, Math.max(0, f.t) ? dt : 0), f.z);
        f.y = o.position.y;
        o.rotation.y = f.yaw;
    }
    /** Pose da corrida, saindo da postura em que a pessoa estava. */
    function runPose(p, dt, t) {
        const f = p.flee;
        if (f.foe && !p.fall) return brawl.pose(p, dt, t);
        if (f.cower > 0 && f.t > 0) return cower(p.h, t, p.who);
        const rest = clipOf(p.sex, 'idle1');
        if (!rest) return stride(p.h, t * 9, f.v);
        const v = f.v / p.scale;
        f.phase += f.v * dt / (strideLength(p.sex, v) * p.scale);
        locomotion(p.h, p.sex, f.phase, v, { clip: rest, u: t / rest.dur });
    }
    let shots = 0, ctxTraffic = null;
    /**
     * Tiro em (x, z): ouvido a 90 m. O som leva d / 340 s e cada um reage no próprio tempo. A até
     * 60 m, uma em cada seis pessoas se encolhe por 4 a 9 s antes de fugir e as outras correm por
     * onde der, fora da fila; mais longe, apertam o passo. Tiro novo renova o susto de quem já fugia.
     */
    function gunfire(x, z) {
        shots++;
        let near = 0;
        const yell = [];
        reactions.startle(x, z);
        reactions.forEachTarget((p) => {
            const { position } = p.h.object;
            const d = Math.hypot(position.x - x, position.z - z);
            if (d > 90 || p.threat || p === passenger || p.targetType !== 'person' || p.fall) return;
            if (d < 45) near++;
            if (d < 30 && !p.child) yell.push(p);
            const f = p.flee, delay = d / 340 + 0.12 + 0.5 * hash(p.who, 54);
            if (f) {
                if (f.foe) return;
                Object.assign(f, { dx: x, dz: z, t: Math.min(f.t, 1), look: 0 });
                return;
            }
            if (p.lane && (p.dog || p.baby || p.child || d > 60)) {
                p.panic = 9 + 5 * hash(p.who, 55);
                p.dir = Math.sign(position.x - x) || p.dir;
            } else if (p.away) p.away.t = Math.min(p.away.t, 4);
            else if (p.lane || (p.mode && !p.water)) {
                flee(p, x, z, delay + (p.seated || p.mode === 'lie' ? 0.35 : 0));
                if (!p.child && hash(p.who, 56 + shots % 7) < 0.17) p.flee.cower = 4 + 5 * hash(p.who, 57);
                p.flee.speed *= 1.12;
            } else p.panic = 9;
        });
        for (const c of cyclists) if (!c.taken && Math.abs(c.x - x) < 80) c.panic = 8;
        ctxTraffic?.scare(x, z);
        return { near, yell };
    }
    /** Perigo em (x, z): 85% de quem está a até 38 m foge; o resto se encolhe. */
    function panic(x, z, range = 38) {
        reactions.startle(x, z);
        reactions.forEachTarget((p) => {
            const { position } = p.h.object;
            const d = Math.hypot(position.x - x, position.z - z);
            if (d > range || p.threat || p === passenger || p.targetType !== 'person' || p.caution < 0.15) return;
            const delay = 0.12 + d * 0.012 + 0.35 * p.caution;
            if (p.lane) {
                p.panic = 7 + 5 * p.caution;
                p.dir = Math.sign(position.x - x) || p.dir;
            } else if (p.away) p.away.t = Math.min(p.away.t, 4);
            else if (p.mode && !p.water && !p.flee) flee(p, x, z, delay + (p.seated || p.mode === 'lie' ? 0.35 : 0));
        });
    }

    // ---------- motoristas tirados do carro ----------
    const ousted = Array.from({ length: 4 }, () => ({ h: crowd.add(), active: false, kind: '', who: 0, ready: false, scale: 1 }));
    const gear = new RiderGear(root, ousted.length);
    const fallen = new Corpos(Array.from({ length: nFallen }, () => ({ h: crowd.add(), relic: null })), (slot, r) => {
        slot.fall = null;
        identify(slot, r.who, [r.kind], r.place);
        if (!dress(slot)) return false;
        stampCloth(slot.h, r.fall.cloth);
        slot.h.object.position.set(r.x, groundY(r.x, unwarpZ(r.x, r.z)), r.z);
        return true;
    });
    /** Quem corre só sai de cena longe ou fora do quadro: ninguém some à vista do jogador. */
    const slipped = (p, player, near) => {
        const d = player ? Math.hypot(p.flee.x - player.x, p.flee.z - player.z) : 999;
        return d > 150 || (d > near && sight(p.h.object.position) < 0);
    };
    /** O motorista cai ao lado da porta, levanta e corre. Com `speed` 0 ele já sai correndo. */
    function eject(id, x, z, yaw, dx, dz, speed = 3, how, rider) {
        const p = ousted.find((o) => !o.active) ?? ousted.reduce((a, b) => (a.flee.t > b.flee.t ? a : b));
        // O piloto conserva o avatar da moto na transição para a queda.
        p.rider = rider;
        if (rider?.avatar && cast.has(rider.avatar)) identify(p, 40000 + id * 17, [rider.avatar], 'moto');
        else identify(p, 40000 + id * 17, ROSTER.street);
        p.gone = false;
        if (!dress(p)) return;
        p.active = true;
        p.h.object.position.set(x, groundY(x, unwarpZ(x, z)), z);
        p.h.object.rotation.y = yaw;
        flee(p, x - dx * 4, z - dz * 4, 0);
        reactions.frame === undefined || reactions.register(p);
        if (speed) reactions.hit(p, 'person', dx, dz, speed, how, rider?.part);
        if (p.fall && rider?.cloth) {
            p.fall.cloth = rider.cloth;
            stampCloth(p.h, rider.cloth);
        }
        // A mochila escapa enquanto a pessoa cai. O deslocamento lateral
        // fica do lado do piloto, afastado das rodas e sujeito ao espaço da rua.
        if (rider?.pack) {
            const sn = Math.sin(yaw), cs = Math.cos(yaw);
            const away = .9 * (p.fall?.side || 1), along = Math.min(4, (p.fall?.slide || 0) * .55);
            const ox = x - sn * .42, oz = z - cs * .42;
            const vx = sn * along + cs * away, vz = cs * along - sn * away;
            let t = 0;
            for (let i = 1; i <= 16 && !space.solid(ox + vx * i / 16, oz + vz * i / 16, .21); i++) t = i / 16;
            p.drop = { x: ox, z: oz, yaw, dx: vx * t, dz: vz * t };
        }
        return p.fall?.dead;
    }
    function runOusted(t, dt, player) {
        for (const p of ousted) {
            if (!p.active) continue;
            if (p.gone || slipped(p, player, p.flee.t > 24 ? 30 : 80)) {
                fallen.keep(p);
                p.active = false;
                p.fall = null;
                continue;
            }
            loose(p, t, dt);
        }
    }

    // ---------- capangas ----------
    // Elenco das missões. Parados, esperam; depois de `engage`, seguem a briga como qualquer pessoa.
    const gang = Array.from({ length: GANG }, () => ({ h: crowd.add(), active: false, kind: '', who: 0, ready: false, scale: 1, thug: true }));
    const THUGS = low ? ['h1', 'h3'] : ['h1', 'h2', 'h3', 'h4', 'h7'];
    function rally(who, x, z, yaw, hp = 100) {
        // Ao repetir logo, a turma anterior ainda pode estar saindo de cena.
        // Recicle só quem já foi dispensado, nunca um adversário da leva atual.
        const p = gang.find((o) => !o.active) ?? gang.find((o) => o.leaving);
        if (!p) return null;
        identify(p, 52000 + who * 29, THUGS);
        p.leaving = false;
        p.stall = 0;
        p.wasX = x;
        p.wasZ = z;
        p.hp = hp;
        p.active = true;
        p.h.object.position.set(x, groundY(x, unwarpZ(x, z)), z);
        p.h.object.rotation.y = yaw;
        flee(p, x, z);
        p.flee.t = -1e6;
        return p;
    }
    /** Fim da missão: quem caiu fica no chão, quem está em pé vai embora. */
    function disband() {
        for (const p of gang) {
            if (!p.active) continue;
            if (p.fall) continue;
            if (p.flee.foe) brawl.drop(p, 'foge');
            p.flee.t = Math.max(p.flee.t, 0.2);
        }
        for (const p of gang) p.leaving = p.active;
    }
    function runGang(t, dt, player) {
        for (const p of gang) {
            if (!p.active || (!p.ready && !dress(p))) continue;
            if (p.leaving && (p.fall?.dead || slipped(p, player, 40))) {
                fallen.keep(p);
                p.active = p.leaving = false;
                p.fall = null;
                continue;
            }
            loose(p, t, dt, () => {
                if (p.flee.foe || p.flee.t > 0 || p.fall) return false;
                pose(p.h, 'idle', t + p.who, p.sex, p.who >>> 0);
                return true;
            });
        }
    }

    const _look = { kind: '', height: 0, build: 1, tint: [1, 0, 1] };
    /** Decide quem é pelo endereço; a roupa só entra quando o avatar chega (`dress`). */
    function identify(p, who, roster, place) {
        p.place = place || (roster === ROSTER.sun ? 'areia' : roster === ROSTER.beach || roster === ROSTER.players ? 'areia' : roster === ROSTER.sport ? 'corrida' : 'rua');
        if (p.fall?.dead) fallen.keep(p);
        p.fall = p.alarm = p.aimFear = p.threat = p.flee = p.stagger = null;
        p.hp = 100;
        p.panic = p.talk = 0;
        p.gone = false;
        p.kind = roster[Math.floor(hash(who, 1) * roster.length)];
        p.who = who;
        p.caution = hash(who, 8);
        p.gaze = p.tilt = 0;
        p.ready = false;
    }
    function dress(p) {
        const avatar = cast.get(p.kind);
        if (!avatar) return false;
        const r = hash(p.who, 2);
        const hue = p.place === 'moto' ? 0 : (hash(p.who, 4) - 0.5) * 1.6;
        _look.kind = p.kind;
        _look.height = crowdHeight(avatar, avatar.info.alturaReal * (avatar.info.faixa === 'criança' ? (p.place === 'pequeno' ? 0.6 + 0.12 * r : p.place === 'parque' ? 0.61 + 0.24 * r ** 1.4 : 0.8 + 0.2 * r) : 0.92 + 0.1 * r));
        _look.build = 0.95 + 0.12 * hash(p.who, 3);
        _look.body = bodyOf(p.who, avatar.info, p.place, p.body ||= {});
        if (p.cart && !p.body.hat && !p.body.style && ['h1', 'h2', 'h6'].includes(p.kind)) p.body.hat = 'bone';
        if (p.angler && !p.body.hat && !p.body.style && ['h1', 'h2', 'h6'].includes(p.kind)) {
            p.body.hat = p.angler.id % 2 ? 'balde' : 'bone';
        }
        p.body.eyes = avatar.meta.olhos;
        if (p.body.kid) _look.build = childShape(p.body, _look.height * avatar.meta.topo / 1.75);
        _look.height *= p.body.height;
        _look.tint[0] = Math.cos(hue);
        _look.tint[1] = Math.sin(hue);
        _look.tint[2] = p.place === 'moto' ? 1 : 0.84 + 0.2 * hash(p.who, 5);
        crowd.dress(p.h, _look);
        p.scale = p.h.object.scale.y;
        p.sex = avatar.info.sexo;
        p.ready = true;
        return true;
    }

    const WALK_TAKES = ['walk1', 'walk2', 'walk3', 'walk1', 'walk5', 'walk4', 'walk6', 'walk2'];
    /** Jeito de andar da pessoa e, para quem puxa o passo, a velocidade natural dele. */
    function gait(w) {
        const r = hash(w.who, 6);
        const old = w.child ? 'walk1' : WALK_TAKES[Math.floor(r * WALK_TAKES.length)];
        w.take = clipOf(w.sex, w.run ? (r < 0.6 ? 'jog' : 'run') : old);
        w.rest = clipOf(w.sex, 'idle1');
        const slow = 1 - (w.body?.old ? 0.26 : 0) - Math.max(0, (w.body?.fat ?? 0) - 0.5) * 0.18;
        if (!w.mate && !w.hawk) w.speed = w.take.speed * w.scale * (0.94 + 0.12 * hash(w.who, 7)) * slow;
    }
    /** Passo da tomada na velocidade atual; ao frear a passada encurta e o corpo volta ao repouso. */
    function step(w, dt, t, pace = w.cur) {
        if (w.threat?.done || w.panic > 0) {
            const speed = pace / w.scale;
            w.phase += pace * dt / (strideLength(w.sex, speed) * w.scale);
            return locomotion(w.h, w.sex, w.phase, speed, { clip: w.rest, u: t / w.rest.dur });
        }
        const r = pace / (w.take.speed * w.scale);
        const short = Math.min(1, r);
        w.phase += (pace * dt) / (w.take.ciclo * w.scale * (0.5 + 0.5 * short) * Math.max(1, r) ** 0.5);
        if (r > 0.92) return play(w.h, w.take, w.phase);
        play(w.h, w.rest, t / w.rest.dur);
        play(w.h, w.take, w.phase, short ** 0.7);
    }

    // ---------- trilhos de quem anda (z canônico em função de x) ----------
    const bridgeZ = (FOOTBRIDGE_Z[0] + FOOTBRIDGE_Z[1]) / 2;
    /** Nos canais o caminho do jardim converge para a passarela: peso 1 sobre o canal, 0 a 16 m. */
    function viaBridge(x, z) {
        for (const c of CANALS) {
            const d = Math.abs(x - c.x) - c.width / 2 - 2.5;
            if (d < 13.5) {
                const k = d <= 0 ? 1 : 1 - d / 13.5;
                return z + (bridgeZ - z) * k * k * (3 - 2 * k);
            }
        }
        return z;
    }
    function canalAt(x, margin) {
        for (const c of CANALS) if (Math.abs(x - c.x) < c.width / 2 + margin) return true;
        return false;
    }
    function beachOk(x) {
        if (!hasSand(x) || canalAt(x, 8)) return false;
        for (const p of PLATFORMS) if (x > p.x0 - 2 && x < p.x1 + 2) return false;
        return true;
    }
    const always = () => true;
    let space = { solid: () => false, nearest: (x, z) => [x, z] };
    const garden = (x) => gardenKind(x) === 0;
    const cityZ = (ZONES.cityWalk[0] + ZONES.cityWalk[1]) / 2;
    // dir 0 = sentido sorteado; w = peso no sorteio; run = serve a quem corre; beach = some à noite
    const bikeMid = (ZONES.bike[0] + ZONES.bike[1]) / 2;
    const LANES = [
        { z: () => -1.6, lo: -2.6, hi: 3.2, w: 5, dir: 1, run: true, ok: always, spread: 0.8 },
        { z: () => 1.3, lo: -2.6, hi: 3.2, w: 5, dir: -1, run: true, ok: always, spread: 0.8 },
        { z: () => ZONES.promenade[0] + 3, lo: ZONES.promenade[0] - 6, hi: ZONES.wall - 0.6, w: 4, dir: 0, run: true, ok: garden, spread: 1.5 },
        { z: (x) => viaBridge(x, gardenPathA(x)), lo: ZONES.garden[0] + 0.6, hi: ZONES.wall - 0.6, w: 3, dir: 0, ok: garden, spread: 0.45 },
        { z: (x) => viaBridge(x, gardenPathB(x)), lo: ZONES.garden[0] + 0.6, hi: ZONES.wall - 0.6, w: 2, dir: 0, ok: (x) => garden(x) && twoPaths(x), spread: 0.45 },
        { z: (x) => shoreline(x) - 3.5, lo: ZONES.sandTop + 4, hi: 400, w: 4, dir: 0, run: true, ok: beachOk, spread: 1.6, beach: true },
        // ambulantes: areia firme, acima de quem corre na beira
        { z: (x) => shoreline(x) - 9, lo: ZONES.sandTop + 4, hi: 400, w: 0, dir: 0, ok: beachOk, spread: 0.7, beach: true, hawk: true },
        { z: () => cityZ, lo: ZONES.cityWalk[0] + 0.4, hi: ZONES.cityWalk[1] - 0.3, w: 3, dir: 0, ok: always, spread: 0.9 },
        // ciclovia: ninguém caminha nela (peso 0), mas o ciclista contorna o que a interrompe
        ...[-1, 1].map((dir) => ({ z: () => bikeMid + dir * 0.7, lo: ZONES.walk[0] + 0.5, hi: ZONES.wall - 0.6, w: 0, dir, ok: always, spread: 0, bike: dir }))
    ];
    const bikeLane = (dir) => LANES.find((lane) => lane.bike === dir);
    /**
     * Desvio de cada trilho em volta do que está no caminho (fonte, árvore, monumento), em
     * metros reais, um valor por metro de setor. Em cada trecho bloqueado escolhe-se o lado que
     * pede o menor desvio; a rampa de entrada e saída sobe no máximo 0,8 m por metro andado
     * (0,35 m para a bicicleta).
     */
    const BODY = 0.75;
    LANES.forEach((lane, i) => { lane.id = i; });
    function detours(sector) {
        const out = LANES.map(() => new Float32Array(SECTOR + 1));
        LANES.forEach((lane, li) => {
            const table = out[li];
            const n = table.length;
            const need = [new Float32Array(n), new Float32Array(n)];
            const base = (i) => warpZ(sector.x0 + i, lane.z(sector.x0 + i));
            const blocked = (i, o) => {
                const x = sector.x0 + i;
                const z = base(i) + o;
                const zc = unwarpZ(x, z);
                return zc < lane.lo || zc > lane.hi || space.solid(x, z, BODY);
            };
            for (let i = 0; i < n; i++) {
                if (!lane.ok(sector.x0 + i) || !blocked(i, 0)) continue;
                for (const side of [0, 1]) {
                    let o = 0.3;
                    while (o < 16 && blocked(i, side ? o : -o)) o += 0.3;
                    need[side][i] = o;
                }
            }
            for (let i = 0; i < n;) {
                if (!need[0][i]) { i++; continue; }
                // trecho bloqueado (vãos de até 5 m contam como o mesmo obstáculo)
                let j = i;
                const top = [0, 0];
                for (let gap = 0, k = i; k < n && gap < 5; k++) {
                    if (!need[0][k]) { gap++; continue; }
                    gap = 0;
                    j = k;
                    top[0] = Math.max(top[0], need[0][k]);
                    top[1] = Math.max(top[1], need[1][k]);
                }
                const side = top[1] < top[0] ? 1 : 0;
                for (let k = i; k <= j; k++) if (need[0][k]) table[k] = (side ? 1 : -1) * need[side][k];
                i = j + 1;
            }
            const ramp = () => {
                for (const [from, to, d] of [[1, n, 1], [n - 2, -1, -1]]) {
                    for (let i = from; i !== to; i += d) {
                        const p = table[i - d];
                        const slack = Math.sign(p) * Math.max(0, Math.abs(p) - (lane.bike ? 0.35 : 0.8));
                        if (Math.abs(slack) > Math.abs(table[i])) table[i] = slack;
                    }
                }
            };
            ramp();
            // quem anda desvia sozinho do que surgir na rampa; a bicicleta não, então a rampa se afasta
            for (let pass = 0; lane.bike && pass < 3; pass++) {
                let moved = false;
                for (let i = 0; i < n; i++) {
                    if (!table[i] || !blocked(i, table[i])) continue;
                    const side = Math.sign(table[i]);
                    let o = Math.abs(table[i]);
                    while (o < 16 && blocked(i, side * o)) o += 0.3;
                    if (o < 16) table[i] = side * o;
                    moved = true;
                }
                if (!moved) break;
                ramp();
            }
        });
        return out;
    }
    let mapped = new Map();
    function detour(lane, x) {
        const i = sectorOf(x);
        const table = mapped.get(i)?.[lane.id];
        if (!table) return 0;
        const f = Math.min(SECTOR - 0.001, Math.max(0, x - (SECTOR_ORIGIN + i * SECTOR)));
        const k = Math.floor(f);
        return table[k] + (table[k + 1] - table[k]) * (f - k);
    }
    const bag = LANES.flatMap((lane) => Array(lane.w).fill(lane));

    const walkers = [];
    for (let i = 0; i < nWalk; i++) {
        const prev = walkers[i - 1];
        // um em cada três anda acompanhado: copia trilho, sentido e passo de quem veio antes
        // e às vezes chega um terceiro: anda ao lado do mesmo líder
        const trio = prev?.mate && !prev.child && !prev.run && i % 5 === 2 ? prev.mate : null;
        const mate = trio ?? (prev && !prev.mate && (i % 4 === 1 || i % 7 === 3) ? prev : null);
        const lane = mate ? mate.lane : rnd.pick(bag);
        const run = mate ? mate.run : !!lane.run && rnd() < (lane.beach ? 0.42 : 0.36);
        const w = {
            h: crowd.add(), id: i, gen: 0, lane, run, mate, dog: null,
            child: !!mate && !trio && !run && rnd() < 0.35, trio: !!trio,
            dir: mate ? mate.dir : lane.dir || rnd.sign(),
            speed: mate ? mate.speed : run ? 2.6 + rnd() * 1.3 : 1.0 + rnd() * 0.45,
            x: mate ? mate.x + 0.2 : rnd() * span,
            off: mate ? mate.off + (mate.off > 0 ? -0.95 : 0.95) : (rnd() - 0.5) * 2 * lane.spread,
            cur: 0, phase: rnd() * 6.28, dodge: 0, side: 0, sidestep: 0, zc: 0, yaw: 0, lx: 0, lz: 0, seen: false,
            kind: '', who: 0, ready: false, scale: 1
        };
        if (trio) w.off = 2 * prev.off - mate.off;
        if (w.child) w.off = mate.off + (mate.off > 0 ? -HOLD : HOLD);
        // de cada nove que passeiam, um empurra carrinho; colo é de quem está sentado (`settle`)
        w.baby = run || w.child || mate || lane.beach ? null : i % 9 === 2 ? 'carrinho' : null;
        w.cur = w.speed;
        w.baseDir = w.dir;
        walkers.push(w);
    }
    // ambulantes: um a cada ~14 pedestres sozinhos, espalhados pelo trecho
    {
        const alone = walkers.filter((w, i) => !w.mate && walkers[i + 1]?.mate !== w && walkers[i + 2]?.mate !== w && !w.baby);
        const n = Math.min(8, alone.length, Math.max(3, Math.round(nWalk / 14))), lane = LANES.find((l) => l.hawk);
        for (let k = 0; k < n; k++) {
            const w = alone[Math.floor((k * alone.length) / n)];
            Object.assign(w, { hawk: HAWKS[k % HAWKS.length], lane, run: false, speed: 0.55 + rnd() * 0.25, off: (rnd() - 0.5) * 1.4, x: ((k + 0.5) / n) * span });
        }
    }
    // Caminhadas na areia firme em duplas. Semente à parte para preservar
    // trajetos, vendedores e elenco das missões já em andamento.
    const shore = LANES.find(l => l.beach && !l.hawk);
    for (let j = 0; j < nShore; j++) {
        const mate = j % 2 ? walkers.at(-1) : null;
        const dir = j % 4 < 2 ? 1 : -1, run = j % 8 < 2;
        const x = mate ? mate.x + .18 : (j + hash(j, 88)) / nShore * span;
        const off = mate ? mate.off + .95 : (hash(j, 89) - .5) * 3.6;
        const speed = mate ? mate.speed : (run ? 2.7 : .96) + .48 * hash(j, 90);
        walkers.push({
            h: crowd.add(), id: nWalk + j, gen: 0, lane: shore, run, mate, dog: null,
            child: false, trio: false, dir, baseDir: dir, speed, cur: speed, x, off,
            phase: hash(j, 91) * 6.28, dodge: 0, side: 0, sidestep: 0, zc: 0, yaw: 0, lx: 0, lz: 0,
            seen: false, kind: '', who: 0, ready: false, scale: 1,
            // Uma dupla de corredores permanece na orla depois de escurecer.
            season: mate ? mate.season : j === 0 ? 0 : .08 + .85 * hash(j, 92)
        });
    }
    const pushcarts = walkers.filter(w => w.hawk && w.hawk !== 'mate');
    /**
     * Conversa de quem anda junto: a cada ~4 s a palavra troca de lado. Quem fala gesticula com a
     * mão livre e olha para o outro de tempos em tempos; quem ouve vira mais a cabeça e concorda.
     */
    const near = new THREE.Vector3();
    function chat(w, next, t) {
        const other = w.mate && !w.mate.child ? w.mate : next?.mate === w && !next.child ? next : null;
        if (!other?.seen || w.threat || w.panic > 0 || w.alarm || w.danger || Math.abs(w.gaze) > 0.15 || w.item === 'celular') return;
        near.set(other.lx - w.lx, 0, other.lz - w.lz);
        if (near.lengthSq() > 4) return;
        const pair = w.mate ? w.mate.id : w.id, turn = (Math.floor(t / 4.1 + hash(pair, 13) * 9) % 2 === 0) === !w.mate;
        const a = Math.atan2(near.x, near.z) - w.yaw, side = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.25, 1.25);
        const look = turn ? 0.35 + 0.35 * Math.sin(t * 1.1 + w.id) : 0.6 + 0.25 * Math.sin(t * 0.7 + w.id), b = w.h.bones;
        b.neck.rotation.y += side * look * 0.4;
        b.head.rotation.y += side * look * 0.5;
        if (!turn) { b.head.rotation.x += 0.07 * Math.max(0, Math.sin(t * 3.4 + w.id)); return; }
        const go = Math.sin(t * 2.3 + w.id), beat = Math.sin(t * 5.1 + w.id * 2);
        b.armL.rotation.x -= 0.22 + 0.16 * go;
        b.foreL.rotation.x -= 0.75 + 0.3 * beat;
        b.head.rotation.x += 0.04 * beat;
    }
    const renew = (w) => {
        w.gen++;
        w.dir = w.baseDir;
        w.left = w.danger = w.neighbor = null;
        w.service = w.greeting = w.patience = 0;
        const roster = w.hawk ? ROSTER.promenade : w.child ? ROSTER.kids : w.run ? ROSTER.sport : w.lane.beach ? ROSTER.beach : w.lane.z() > ZONES.garden[1] || w.lane.id < 5 ? ROSTER.promenade : ROSTER.street;
        identify(w, w.id * 131 + w.gen, roster, w.run ? (w.lane.beach ? 'corrida-areia' : 'corrida') : w.child && w.id % 3 ? 'pequeno' : w.lane.beach && !w.hawk ? 'areia' : 'calcada');
        if (w.mate?.kind === w.kind) w.kind = roster.find(id => id !== w.kind) ?? w.kind;
        w.pedestrian = !w.child && !KIDS.includes(w.kind) ? 'via-' + w.who : null;
        const place = w.lane.beach ? 'areia' : w.lane.id < 5 ? 'calcada' : 'rua';
        w.item = w.baby || w.hawk || w.dog || (w.child && w.id % 3) ? null : belongings(hash(w.who, 11), hash(w.who, 12), place, w.child, w.run);
        w.alert = w.dodge = w.sidestep = w.side = 0;
        w.seen = w.covered = false;
        w.opening = 0;
        w.take = null;
    };
    walkers.forEach(renew);

    // Mesma fotografia para todos, inclusive os pares. Basta consultar a faixa de 6 m
    // atual e as adjacentes. O índice é reutilizado, sem comparar cada pessoa com a praia inteira.
    const BUCKET = 6;
    const heads = Array(Math.ceil((WALK_EAST - WALK_WEST) / BUCKET) + 2);
    function indexPerson(p, x, z, pace) {
        p.prevX = x;
        p.prevZ = z;
        p.prevLaneZ = p.zc;
        p.pace = pace;
        p.bucket = 1 + Math.floor((x - WALK_WEST) / BUCKET);
        p.next = heads[p.bucket];
        heads[p.bucket] = p;
    }
    function indexPeople() {
        heads.fill(null);
        for (const w of walkers) if (w.seen) {
            w.danger = w.neighbor = null;
            indexPerson(w, w.lx, w.lz, w.cur);
        }
        for (let i = 0; i < used; i++) {
            const p = spots[i];
            if (p.seated || p.water || p.game || absent(p) || p.x < WALK_WEST || p.x > WALK_EAST) continue;
            indexPerson(p, p.x, p.z, 0);
        }
    }

    // Só o veículo livre e os que foram arremessados podem sair das faixas. Percorra
    // os mesmos setores da multidão na extensão que o veículo pode alcançar em 1,3 s.
    function watchCar(car, vx, vz) {
        if (vx * vx + vz * vz < 1 || car.boat) return;
        const start = 1 + (car.x - WALK_WEST) / BUCKET, end = start + 1.3 * vx / BUCKET;
        const pad = Math.ceil((6 + car.len / 2) / BUCKET);
        const lo = Math.max(0, Math.floor(Math.min(start, end)) - pad);
        const hi = Math.min(heads.length - 1, Math.floor(Math.max(start, end)) + pad);
        for (let i = lo; i <= hi; i++) {
            for (let w = heads[i]; w; w = w.next) {
                if (!w.lane || w.fall || w.flee || w.threat || Math.abs(w.prevZ - car.z) > 10 + 1.3 * Math.abs(vz)) continue;
                antecipa(w, car, vx, vz, warpSlope(w.prevX, w.prevLaneZ));
            }
        }
    }

    // O deslocamento é medido a partir do trilho. Assim, depois de abrir caminho,
    // a pessoa não volta para a frente de quem ainda está passando.
    function yieldWay(w, player, dt) {
        let aside = 0;
        let brake = 1 - w.alert * (0.32 + 0.38 * w.caution);
        const base = w.prevZ - w.dodge;
        const bike = player?.riding;
        if (player && !player.vehicle && Math.abs(player.x - w.prevX) < (bike ? 25 : 13)) {
            if (w.left && Math.abs(w.left.z - player.z) < 0.8) {
                const gap = (player.x - w.left.x) * w.dir;
                if (gap > -0.2) brake = Math.min(brake, clamp((gap - 0.87) / 0.85));
            }
            const dx = player.x - w.prevX;
            const dz = player.z - base;
            const vx = (player.vx || 0) - w.dir * w.pace;
            const vz = (player.vz || 0) - w.dir * w.pace * warpSlope(w.prevX, w.zc);
            const horizon = (bike ? 1.3 : 0.95) + w.caution * 0.5;
            const eta = clamp(-(dx * vx + dz * vz) / (vx * vx + vz * vz + 0.01), 0, horizon);
            const lateral = dz + eta * vz;
            const gap = dx + eta * vx;
            const room = (bike ? 1.25 : 0.85) + 0.25 * w.caution;
            if (gap * gap + lateral * lateral < room * room) {
                const side = Math.abs(lateral) < 0.14 ? w.dir : -Math.sign(lateral);
                aside = side * (room - Math.abs(lateral));
                if (Math.abs(player.z - w.prevZ) < 0.7) {
                    brake = Math.min(brake, clamp((Math.abs(dx) - 0.6) / (bike ? 4 : 2.2)));
                }
            }
        }
        let nearest = 5, glance = 9;
        let pass = 0;
        for (let cell = w.bucket - 1; cell <= w.bucket + 1; cell++) {
            for (let o = heads[cell]; o; o = o.next) {
                if (o === w) continue;
                const gap = (o.prevX - w.prevX) * w.dir;
                if (gap < -0.2 || gap >= 5) continue;
                if (o.dir === -w.dir && gap < 3) {
                    const d2 = gap * gap + (o.prevZ - w.prevZ) ** 2;
                    if (d2 < glance) {
                        w.neighbor = o;
                        glance = d2;
                    }
                }
                if (gap >= nearest) continue;
                const same = o.dir === w.dir;
                if (same && (gap > 2.6 || (gap > 0.75 && o.pace >= w.pace))) continue;
                // Medir no mesmo corte da orla, mesmo em curvas da avenida.
                const otherZ = warpZ(w.prevX, o.prevLaneZ);
                const lateral = base - otherZ;
                if (Math.abs(lateral) > 0.8) continue;
                nearest = gap;
                const tie = same ? (w.id < o.id ? 1 : -1) : w.dir;
                const side = Math.abs(lateral) > 0.15 ? Math.sign(lateral) : tie;
                pass = side * (same || !o.dir ? 0.9 : 0.63);
                if (Math.abs(w.prevZ - otherZ) < 0.56) brake = Math.min(brake, clamp((gap - 0.48) / 1.2));
            }
        }
        if (w.danger) {
            aside = w.escape;
            if (w.wait) brake = Math.min(brake, clamp(w.eta - 0.27));
        } else if (!aside) aside = pass;
        if (aside) {
            // Nas passarelas e calçadas estreitas, não sair do piso para dar passagem.
            const bridge = (w.lane.id === 3 || w.lane.id === 4) && canalAt(w.prevX, 2);
            const lo = warpZ(w.prevX, bridge ? FOOTBRIDGE_Z[0] + 0.28 : w.lane.lo);
            const hi = warpZ(w.prevX, bridge ? FOOTBRIDGE_Z[1] - 0.28 : w.lane.hi);
            const fits = z => z >= lo && z <= hi && !space.solid(w.prevX, z, 0.28);
            if (!fits(base + aside)) {
                if (fits(base + aside * 0.6)) aside *= 0.6;
                else aside = !w.danger && fits(base - aside) ? -aside : 0;
            }
        }
        const limit = dt * (w.danger ? 3.2 : bike ? 2.7 : 1.65);
        const target = damp(w.dodge, aside, w.danger ? 6 : aside ? (bike ? 5 : 3.8) : 2.4, dt);
        w.dodge += clamp(target - w.dodge, -limit, limit);
        return brake;
    }

    // ---------- cães na guia ----------
    const dogs = [];
    for (let i = 0; i < walkers.length && dogs.length < nDog; i++) {
        const w = walkers[i];
        if (w.mate || w.run || w.lane.beach || w.child || i % 2) continue;
        const next = walkers[i + 1];
        const side = next?.mate === w ? -Math.sign(next.off - w.off) : w.off >= 0 ? 1 : -1;
        w.dog = {
            h: crowd.add(), breed: BREEDS[dogs.length % BREEDS.length], side, seed: rnd() * 40,
            size: 0.9 + rnd() * 0.18, shade: 0.82 + rnd() * 0.2, phase: 0, rig: null
        };
        dogs.push(w.dog);
    }
    const leashGeo = new THREE.BufferGeometry();
    const leashPos = new Float32Array(Math.max(1, nDog) * 8 * 3);
    leashGeo.setAttribute('position', new THREE.BufferAttribute(leashPos, 3).setUsage(THREE.DynamicDrawUsage));
    const leashes = new THREE.LineSegments(leashGeo, new THREE.LineBasicMaterial({ color: 0x1d1a18 }));
    leashes.frustumCulled = false;
    leashes.visible = false;
    root.add(leashes);
    let leashCount = 0;

    function walkDog(w, t, dt, distance, shadow) {
        const d = w.dog;
        if (!d.rig) {
            d.rig = rigs.get(d.breed);
            if (!d.rig) return;
            _look.kind = d.breed;
            _look.height = 1.75 * d.size;
            _look.build = 1;
            _look.tint[0] = 1;
            _look.tint[1] = 0;
            _look.tint[2] = d.shade;
            crowd.dress(d.h, _look);
            d.h.joints = d.rig.joints;
        }
        // mão do dono no mundo: as juntas da multidão guardam a última pessoa gravada (ele)
        const hand = crowd.joints[d.side * w.dir > 0 ? HAND_R : HAND_L].world.elements;
        const hx = hand[12];
        const hy = hand[13];
        const hz = hand[14];
        const x = w.x + w.dir * (0.78 + 0.18 * Math.sin(t * 0.37 + d.seed));
        const zc = w.zc + d.side * (0.5 + 0.14 * Math.sin(t * 0.23 + d.seed * 2));
        const o = d.h.object;
        o.position.set(x, groundY(x, zc), warpZ(x, zc));
        o.rotation.y = w.yaw + 0.1 * Math.sin(t * 0.5 + d.seed);
        const v = w.cur / d.size;
        if (v > 0.05) d.phase += (dt * v) / dogStride(d.rig.hip, v);
        poseDog(d.rig, d.phase, v, t + d.seed);
        // Quando o dono para o cão fareja o chão. A buzina interrompe o gesto.
        const sniff = (1 - w.alert) * clamp(1 - v / 0.65);
        d.rig.bones.pescoco.rotation.x += sniff * (0.45 + 0.08 * Math.sin(t * 7 + d.seed)) - 0.32 * w.alert;
        d.rig.bones.cabeca.rotation.z += w.alert * d.side * 0.24;
        crowd.write(d.h);
        crowd.show(d.h, distance, shadow);
        // guia: parábola de 4 trechos entre a mão e a coleira, com 12 cm de barriga
        const neck = d.rig.joints[d.rig.neck].world.elements;
        const cx = neck[12];
        const cy = neck[13] + 0.05 * d.size;
        const cz = neck[14];
        let o3 = leashCount++ * 24;
        for (let k = 0; k < 4; k++) {
            for (let e = 0; e < 2; e++) {
                const s = (k + e) / 4;
                leashPos[o3++] = hx + (cx - hx) * s;
                leashPos[o3++] = hy + (cy - hy) * s - 0.48 * s * (1 - s);
                leashPos[o3++] = hz + (cz - hz) * s;
            }
        }
    }

    // ---------- parados: bancos, quiosques, cadeiras, cangas, areia, mar e rodas ----------
    const spots = Array.from({ length: nSpot + nSummer }, () => ({
        h: crowd.add(), x: 0, y: 0, z: 0, zc: 0, ry: 0, mode: 'idle', t0: 0, lift: 0, seated: false, day: false, water: false,
        kind: '', who: 0, ready: false, scale: 1
    }));
    let used = 0;
    /**
     * Quem quer lugar entra em grupos ({ d, people, game }) e `seat` dá as vagas do mais perto do
     * foco para o mais longe. `d` é a distância vezes um peso (< 1 passa na frente). O grupo é
     * indivisível: sem vaga ou sem chão livre para um, não entra ninguém.
     */
    let groups = [];
    let group = null;
    function gather(x, weight, fx, game = null) {
        group = { d: Math.abs(x - fx) * weight, people: [], game };
        groups.push(group);
    }
    // Vagas de verão por distância em duas dimensões. Só medir x deixava
    // muitas pessoas a 150 m de quem já tinha descido até a beira d'água.
    function summerGroup(x, z, fx, fz, weight, rank) {
        gather(x, 0, fx);
        group.summer = true;
        group.d = Math.hypot(x - fx, z - fz) * weight;
        group.rank = rank;
    }
    function place(roster, who, mode, x, y, zc, ry, lift, seated, day, water, z = null, tag = null) {
        group.people.push({ roster, who, mode, x, y, zc: z === null ? zc : unwarpZ(x, z), ry, lift, seated, day, water, z, tag, bench: group.bench });
    }
    /** No banco `b`, a `side` metros do meio, já no giro do banco. */
    function seatOn(roster, who, mode, b, side, kind) {
        const ry = b.ry || 0, z = warpZ(b.x, b.z) - side * Math.sin(ry);
        place(roster, who, mode, b.x + side * Math.cos(ry), b.y, 0, ry, kind, true, false, false, z);
    }
    /** Pose de quem está parado, no chão ou num assento. */
    function still(p, t) {
        if (isScene(p.mode)) poseScene(p.h, p.mode, t, p.who >>> 0, p.act);
        else if (p.seat) sitOn(p.h, p.seat, p.mode, t, { sex: p.sex, who: p.who >>> 0, fat: p.body?.fat });
        else pose(p.h, p.mode, t, p.sex, p.who >>> 0);
    }
    // Ritmo curto de preparo no tampo, com a mão esquerda dando apoio.
    function prepare(p, t) {
        const b = p.h.bones, a = Math.sin(t * 2.2), reach = .5 + .5 * Math.sin(t * 1.34);
        b.spine.rotation.x += .09 * reach;
        b.chest.rotation.y += .13 * a;
        b.armR.rotation.set(-.52 - .32 * reach, -.16, -.13);
        b.foreR.rotation.set(-.72 + .2 * a, .08, .21 + a * .14);
        b.armL.rotation.set(-.43 - .1 * a, .1, .18);
        b.foreL.rotation.set(-.72, .16, -.18);
        b.head.rotation.x += .13 * reach;
    }

    let lines = new WeakMap();
    function staff(who, at, ry, fx, day, job, site, y) {
        gather(at.x, 0, fx);
        // Um endereço comercial por trabalhador. A reserva vem antes dos figurantes.
        group.d = -R - 1 + Math.abs(at.x - fx);
        // Balcões fechados de quiosque são ocos por dentro. No passeio desvia da mobília.
        const shop = job === 'counter' && site.menu && !site.kiosk;
        const free = job !== 'kiosk' && !site.kiosk && !site.mesh && space.nearest(at.x, at.z, .24, shop ? 3.2 : job === 'cart' ? .4 : 1.2);
        const x = free ? free[0] : at.x, z = free ? free[1] : at.z;
        if (shop) site.door = { x, z };
        place(ROSTER.seated, who, 'idle', x, y ?? worldGroundY(x, z), 0, ry || 0, 0, true, day, false, z);
        const person = group.people[0];
        person[job] = site;
    }

    function seat() {
        groups.sort((a, b) => a.d - b.d);
        const free = new Map();
        // Quem está caído ou correndo continua em cena até sair de vista.
        const pinned = [];
        for (let i = 0; i < used; i++) {
            const s = spots[i];
            if (s.gone) continue;
            // O impacto pode coincidir com a troca de setor e tirar o carrinho da lista.
            if (s.cart?.broken) leaveCart(s);
            if (s.fall?.dead || s.flee) pinned.push(s);
            free.set(s.who, s);
        }
        const taken = new Set(pinned);
        const list = [];
        const plans = [];
        const staffed = new Map();
        let regular = 0, summer = 0;
        for (const g of groups) {
            if (!g.people.length || (g.line && !staffed.has(g.line.cart))) continue;
            if (g.summer ? summer + g.people.length > nSummer : regular + g.people.length > nSpot) continue;
            if (list.length + g.people.length > spots.length - pinned.length) continue;
            if (g.people.some((n) => lost.has(n.who) || pinned.some((s) => s.who === n.who))) continue;
            const ok = g.people.every((n) => {
                if (n.seated || n.water) return true;
                // ninguém fica em pé dentro de árvore, fonte, barraca ou canteiro
                const at = space.nearest(n.x, warpZ(n.x, n.zc), 0.3);
                if (!at) return false;
                n.x = at[0];
                n.zc = unwarpZ(n.x, at[1]);
                if (n.mode !== 'lie') n.y = groundY(n.x, n.zc);
                return true;
            });
            if (!ok) continue;
            // Só há atendimento simulado se a turma inteira conseguiu vaga.
            if (g.line) staffed.get(g.line.cart).line = g.line;
            if (g.summer) summer += g.people.length;
            else regular += g.people.length;
            // Uma turma chega e parte junto. Sem dispersar uma equipe de
            // vôlei nem retirar um vendedor enquanto o carrinho ainda está lá.
            const rank = g.rank ?? hash(g.people[0].who, 94);
            for (const n of g.people) {
                if (n.cart) staffed.set(n.cart, n);
                n.summer = g.summer;
                n.rank = n.day && !g.game && !n.cart && !n.counter && !n.queue && !isScene(n.mode) && !WORKOUT[n.mode]
                    ? .02 + .96 * rank : 0;
            }
            if (g.game) plans.push({ game: g.game, from: list.length, n: g.people.length });
            list.push(...g.people);
        }
        // quem continua na lista fica no mesmo corpo: ninguém troca de roupa quando o foco anda
        const bodies = list.map((n) => {
            const s = free.get(n.who);
            if (!s || taken.has(s)) return null;
            taken.add(s);
            return s;
        });
        const rest = spots.filter((s) => !taken.has(s));
        used = list.length + pinned.length;
        list.forEach((n, i) => {
            const s = bodies[i] || rest.pop();
            spots[i] = s;
            s.x = n.x;
            s.y = n.y;
            s.zc = n.zc;
            s.z = n.z ?? warpZ(n.x, n.zc);
            s.ry = n.ry;
            s.mode = n.mode;
            s.seat = n.lift?.h ? n.lift : null;
            s.lift = s.seat ? 0 : n.lift;
            s.seated = n.seated;
            s.bench = n.bench;
            s.cart = n.cart;
            s.kiosk = n.kiosk;
            s.counter = n.counter;
            s.queue = n.queue;
            s.line = n.line;
            if (s.queue) s.queue.actor = s;
            s.day = n.day;
            s.rank = n.rank;
            s.summer = n.summer;
            s.water = n.water && n.tag !== 'ducha';
            s.game = null;
            s.angler = n.angler;
            s.t0 = hash(n.who, 9) * 40;
            if (!bodies[i] || s.roster !== n.roster) identify(s, n.who, n.roster, n.tag || (n.water ? 'agua' : null));
            // Os balcões usam uma vaga fixa, mas quem trabalha ou espera está de pé.
            const standing = !s.seated || s.cart || s.kiosk || s.counter || s.queue;
            s.pedestrian = standing && !s.water && s.mode !== 'lie' && s.mode !== 'play' && !KIDS.includes(s.kind) ? 'local-' + s.who : null;
            s.roster = n.roster;
            s.baby = n.tag === 'colo' ? 'colo' : null;
            s.item = !n.seated && !n.water && ['idle', 'talk'].includes(n.mode) && !KIDS.includes(s.kind) ? belongings(hash(n.who, 11), hash(n.who, 12), s.place === 'areia' ? 'areia' : n.roster === ROSTER.street ? 'rua' : 'calcada', false, false) : null;
        });
        pinned.forEach((s, i) => {
            s.game = s.bench = s.cart = s.kiosk = s.counter = s.queue = s.line = null;
            spots[list.length + i] = s;
        });
        rest.forEach((s, i) => {
            s.game = null;
            s.bench = s.cart = s.kiosk = s.counter = s.queue = s.line = null;
            spots[used + i] = s;
        });
        games.reset();
        for (const { game, from, n } of plans) games.add(game, spots.slice(from, from + n));
        groups = [];
    }
    // celular na palma de quem lê mensagem ou fala
    const phones = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.145, 0.009), new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.25, metalness: 0.4 }), 16);
    phones.frustumCulled = false;
    phones.count = 0;
    root.add(phones);
    const grip = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.35, Math.PI / 2, 0)).setPosition(0.03, -0.1, 0.035);
    const wallet = new THREE.Mesh(P.merge([
        P.box(0.105, 0.074, 0.022, 0, 0, 0, 0x723829),
        P.box(0.094, 0.018, 0.01, 0, 0.037, 0, 0xc6d6aa),
        P.box(0.038, 0.018, 0.006, 0.036, 0, 0.012, 0x431f12)
    ]), new THREE.MeshStandardMaterial({ vertexColors: true }));
    wallet.matrixAutoUpdate = wallet.visible = false;
    root.add(wallet);
    function handover(p) {
        const s = p.threat;
        if (!s?.amount || s.done || s.age < s.time - 0.57) return;
        wallet.visible = wallet.matrixWorldNeedsUpdate = true;
        wallet.matrix.multiplyMatrices(crowd.joints[HAND_R].world, grip);
    }

    // Um único lote para o contato de solas, pneus e corpos com o piso. A opacidade
    // vem da altura de cada junta; ao levantar, a sombra se dissipa gradualmente.
    const feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
        map: footShadowTexture(), transparent: true, vertexColors: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8
    }), low ? 96 : 192);
    const shade = new THREE.InstancedBufferAttribute(new Uint8Array(feet.instanceMatrix.count * 4).fill(255), 4, true);
    feet.geometry.setAttribute('color', shade.setUsage(THREE.DynamicDrawUsage));
    feet.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    feet.name = 'pes';
    feet.frustumCulled = false;
    feet.count = 0;
    root.add(feet);

    const imprint = new THREE.Matrix4();
    function contact(x, y, z, angle, w, d, alpha, tilt) {
        if (alpha <= 0 || feet.count >= feet.instanceMatrix.count) return;
        q.setFromAxisAngle(up, angle);
        if (tilt) q.premultiply(tilt);
        shade.setW(feet.count, alpha);
        feet.setMatrixAt(feet.count++, imprint.compose(v.set(x, y + 0.022, z), q, s.set(w, 1, d)));
    }

    /** Mancha do pé cuja junta (matriz `foot`, a 8,5 cm da sola) está sobre o piso `y`; some a 22 cm do chão. */
    function tread(foot, y, tilt = null) {
        const f = foot.elements;
        const lift = f[13] - y - 0.085;
        if (lift > 0.22 || lift < -0.2 || feet.count >= feet.instanceMatrix.count) return;
        const k = 1 - Math.max(0, lift) / 0.22;
        const a = Math.atan2(f[8], f[10]);
        contact(f[12] + Math.sin(a) * 0.055, y, f[14] + Math.cos(a) * 0.055, a, 0.34, 0.54, k, tilt);
    }

    function resting(hip, torso, skull) {
        const a = hip.elements, b = torso.elements, c = skull.elements;
        const x = (a[12] + b[12]) / 2, z = (a[14] + b[14]) / 2;
        const y = worldGroundY(x, z);
        const angle = Math.atan2(b[12] - a[12], b[14] - a[14]);
        contact(x, y, z, angle, 0.79, 1.32, 0.78 * clamp((y + 0.59 - (a[13] + b[13]) / 2) * 3));
        const floor = worldGroundY(c[12], c[14]);
        contact(c[12], floor, c[14], angle, 0.44, 0.5, 0.7 * clamp((floor + 0.4 - c[13]) * 4));
    }

    function treadCrowd(p, distance) {
        if (distance >= 32 || p.water) return;
        if (p.fall || p.mode === 'lie') resting(hips.world, chest.world, head.world);
        tread(crowd.joints[FOOT_L].world, p.h.object.position.y);
        tread(crowd.joints[FOOT_R].world, p.h.object.position.y);
    }

    function treadBike(matrix, ev) {
        const f = matrix.elements;
        const angle = Math.atan2(f[8], f[10]);
        const side = 1 - f[5] * f[5];
        const axle = ev ? ev.r : AXLE_Y;
        for (const hub of ev ? [ev.back, ev.front] : [-HUB, HUB]) {
            const x = f[12] + axle * f[4] + hub * f[8];
            const z = f[14] + axle * f[6] + hub * f[10];
            contact(x, worldGroundY(x, z), z, angle, 0.18 + side * 0.72, 0.55 + side * 0.35, 0.87 - side * 0.5);
        }
    }

    const slope = new THREE.Quaternion();
    const normal = new THREE.Vector3();
    let visitor = null;
    let officers = [];
    function treadOfficers() {
        for (const o of officers) {
            if (!o.active || !o.h.object.visible || (o.x - cam.x) ** 2 + (o.z - cam.z) ** 2 > 32 ** 2) continue;
            o.h.object.updateWorldMatrix(true, true);
            const b = o.h.bones;
            const y = worldGroundY(o.x, o.z);
            if (o.fall) resting(b.hips.matrixWorld, b.chest.matrixWorld, b.head.matrixWorld);
            tread(b.footL.matrixWorld, y);
            tread(b.footR.matrixWorld, y);
        }
    }
    /** Pés do visitante, com a mancha deitada na inclinação do piso (rampas da pista de skate). */
    function treadPlayer(player) {
        const b = player?.human?.bones;
        if (!b || player.vehicle || player.seat || player.alt - player.ground > 0.25) return;
        if (player.riding) {
            for (const wheel of [player.bike.wheelF, player.bike.wheelR]) {
                wheel.getWorldPosition(v);
                contact(v.x, worldGroundY(v.x, v.z), v.z, player.yaw + (wheel === player.bike.wheelF ? player.steer : 0), 0.18, 0.55, 0.87);
            }
            return;
        }
        player.mesh.updateWorldMatrix(true, true);
        const { x, cz } = player;
        normal.set(groundY(x - 0.1, cz) - groundY(x + 0.1, cz), 0.2, groundY(x, cz - 0.1) - groundY(x, cz + 0.1)).normalize();
        slope.setFromUnitVectors(up, normal);
        for (const bone of [b.footL, b.footR]) {
            const f = bone.matrixWorld.elements;
            tread(bone.matrixWorld, groundY(f[12], unwarpZ(f[12], f[14])), slope);
        }
    }

    // ---------- vôlei e frescobol ----------
    const games = createGames(crowd, low ? 6 : 24);
    root.add(games.root);
    setRunner((h, phase, speed) => stride(h, phase * Math.PI * 2, speed));
    const babies = createBabies(crowd, low);
    root.add(babies.root);
    const hawkers = createHawkers(low);
    root.add(hawkers.root);
    const goods = createBelongings(crowd, low);
    root.add(goods.root);
    let fishing;
    const pigeons = createPigeons(low);
    root.add(pigeons.root);
    const scenes = createScenes(crowd, low);
    root.add(scenes.root);
    const cast4 = { ...ROSTER, beachAdult: ROSTER.beach.filter((id) => !KIDS.includes(id)) };
    const STAND = ['hips', 'phone', 'idle', 'talk'];
    const WAIT = ['phone', 'idle', 'hips', 'phone'];
    const BATHE = ['idle', 'wave', 'hips', 'idle'];
    const CHAT = ['talk', 'hips', 'idle', 'phone'];
    /** Refaz a lista de quem está parado a até `R` do foco, de dentro para fora. */
    function settle(fx, fz, sectors, sites) {
        {
            const far = R;
            const within = (x) => Math.abs(x - fx) < far;
            for (const site of sites) {
                if (!site?.mesh.parent || closed(site)) continue;
                const { x, y, z } = site.mesh.position;
                staff(address(x, z), { x, z: z - .42 }, 0, fx, false, 'counter', site, y);
            }
            for (const sector of sectors) {
                for (const c of sector.props.counters || []) {
                    if (!within(c.x)) continue;
                    staff(address(c.x, c.z), c, c.ry, fx, false, 'counter', c, LAND_Y);
                }
                const { benches, seats, chairs, towels, groups: turmas, courts, carts, kiosks, tents, stops, gyms, plasticSeats } = sector.props;
                for (const b of benches || []) {
                    const who = address(b.x, b.z);
                    if (!within(b.x) || hash(who, 20) >= P_BENCH) continue;
                    gather(b.x, 0.9, fx);
                    group.bench = b;
                    const side = hash(who, 21) < 0.5 ? -1 : 1;
                    seatOn(ROSTER.seated, who, hash(who, 22) < 0.4 ? 'cross' : 'sit', b, side * 0.42, ASSENTO.banco);
                    if (hash(who, 28) < 0.16) group.people[0].tag = 'colo';
                    if (hash(who, 23) < 0.4) seatOn(ROSTER.seated, who + 1, 'sit', b, -side * 0.36, ASSENTO.banco);
                }
                for (const c of seats || []) {
                    const who = address(c.x, c.z);
                    if (!within(c.x) || hash(who, 24) >= P_SEAT) continue;
                    gather(c.x, 1, fx);
                    place(ROSTER.seated, who, hash(who, 25) < 0.45 ? 'drink' : 'sit', c.x, LAND_Y, c.z, c.ry || 0, ASSENTO.quiosque, true, false, false);
                }
                for (const c of chairs || []) {
                    if (c.shelter?.roofDown) continue;
                    const who = address(c.x, c.z);
                    if (!within(c.x) || hash(who, 26) >= (c.lead ? P_LEAD : c.summer ? .79 : P_CHAIR)) continue;
                    if (c.summer) {
                        const z = warpZ(c.x, c.z);
                        if (Math.abs(z - fz) > far) continue;
                        summerGroup(c.x, z, fx, fz, c.lead ? .83 : 1, c.host);
                    } else gather(c.x, c.lead ? 0.55 : 1.4, fx);
                    group.bench = c;
                    const roster = c.summer && hash(who, 19) < .37 ? cast4.beachAdult : ROSTER.sun;
                    const mode = hash(who, 25) < .24 ? 'cross' : 'lounge';
                    place(roster, who, mode, c.x, c.y, c.z, c.ry || 0, ASSENTO.praia, true, true, false, null, 'areia');
                }
                for (const c of towels || []) {
                    const who = address(c.x, c.z);
                    if (!within(c.x) || hash(who, 27) >= P_TOWEL) continue;
                    gather(c.x, 1.3, fx);
                    place(ROSTER.sun, who, 'lie', c.x, c.y + 0.03, c.z, (c.ry || 0) + Math.PI, 0, false, true, false);
                }
                for (const g of turmas || []) {
                    if (!within(g.x)) continue;
                    const who = address(g.x, g.z);
                    gather(g.x, 0.75, fx);
                    g.seats.forEach((s, i) => {
                        const x = g.x + s.dx, zr = g.zr + s.dz;
                        const list = s.who === 'adulto' ? ROSTER.sun : ROSTER.kids;
                        place(list, who + i + 11, s.mode, x, worldGroundY(x, zr) + (s.mode === 'lie' ? 0.03 : 0.015), 0, s.ry, 0, true, true, false, zr, s.who === 'pequeno' ? 'pequeno' : 'areia');
                    });
                }
                for (const c of courts || []) {
                    if (!within(c.x)) continue;
                    const who = address(c.x, c.z);
                    gather(c.x, 0.4, fx, 'volley');
                    [[-3.2, -2], [3.4, 1.8], [-5.8, 2.2], [5.6, -2.1]].forEach(([dx, dz], i) => {
                        const zc = c.z + dz / Math.max(0.35, bandScale(c.x, c.z));
                        place(ROSTER.players, who + i + 1, 'play', c.x + dx, groundY(c.x + dx, zc), zc, dx < 0 ? Math.PI / 2 : -Math.PI / 2, 0, false, true, false);
                    });
                }
                for (const g of gyms || []) for (const [id, dx, dz, ry] of REGULARS) {
                    if (!within(g.x)) continue;
                    const who = address(g.x + dx, g.z + dz * 9);
                    gather(g.x, 0.45, fx);
                    place(ROSTER.sport, who, id, g.x + dx, g.y, g.z, ry, 0, true, true, false, warpZ(g.x, g.z) + dz);
                }
                for (const c of carts || []) {
                    if (c.broken || !within(c.x)) continue;
                    const who = address(c.x, c.z);
                    staff(who, vendorAt(c), c.ry, fx, true, 'cart', c);
                    if (night > DUSK || Math.hypot(c.x - fx, warpZ(c.x, c.z) - fz) > 75) {
                        lines.delete(c);
                        continue;
                    }
                    if (!lines.has(c)) lines.set(c, planLine(c, who >>> 0, open));
                    const line = lines.get(c);
                    if (!line) continue;
                    gather(c.x, .17, fx);
                    group.line = line;
                    for (const q of line.people) {
                        const id = who ^ Math.imul(1 + q.i, 1597334677);
                        const roster = c.z > ZONES.sandTop && hash(id, 12) < .58 ? cast4.beachAdult : ROSTER.promenade;
                        place(roster, id, hash(id, 8) < .4 ? 'hips' : 'idle', q.x, worldGroundY(q.x, q.z), 0, q.yaw, 0, true, true, false, q.z);
                        Object.assign(group.people.at(-1), { queue: q, line });
                    }
                }
                for (const t of tents || []) {
                    if (!within(t.x) || closed(t)) continue;
                    staff(address(t.x, t.z), tentAt(t), 0, fx, true, 'counter', t, t.y + .03);
                }
                for (const c of plasticSeats || []) {
                    if (c.shelter?.roofDown) continue;
                    const who = address(c.x, c.z);
                    if (!within(c.x) || hash(who, 26) >= (c.lead ? 0.7 : c.club ? 0.34 : 0.5)) continue;
                    gather(c.x, c.lead ? 0.7 : 1.3, fx);
                    group.bench = c;
                    place(ROSTER.beach, who, hash(who, 25) < 0.5 ? 'drink' : 'sit', c.x, c.y, c.z, c.ry || 0, ASSENTO.plastico, true, true, false);
                }
                if (sector.x0 <= ANGLERS[0].x && ANGLERS[0].x < sector.x0 + SECTOR) for (const a of ANGLERS) {
                    if (!within(a.x)) continue;
                    const who = address(a.x, a.z);
                    // Reserva inclusive no baixo quando se chega ao Deck. Mantém o pé junto à grade.
                    gather(a.x, Math.abs(a.x - fx) < 90 ? 0 : 0.5, fx);
                    place(ROSTER.seated, who, 'idle', a.x, LAND_Y, unwarpZ(a.x, a.z), a.out > 0 ? 0 : Math.PI, 0, true, false, false, a.z, 'pesca');
                    group.people[0].angler = a;
                }
                for (const k of kiosks || []) {
                    if (!within(k.x)) continue;
                    for (const u of [-1, 1]) {
                        const lx = u * KIOSK_BAY + (u < 0 ? 0.55 : 0);
                        const lz = 0.55;
                        const x = k.x + lx * Math.cos(k.ry) + lz * Math.sin(k.ry);
                        const z = warpZ(k.x, k.z) - lx * Math.sin(k.ry) + lz * Math.cos(k.ry);
                        const who = address(k.x, k.z) + 9 + u;
                        staff(who, { x, z }, k.ry, fx, false, 'kiosk', k, k.y + .075);
                    }
                }
                for (const b of stops || []) {
                    if (!within(b.x)) continue;
                    const who = address(b.x, b.z);
                    const n = Math.floor(0.7 + hash(who, 66) * 2.7);
                    for (let j = 0; j < n; j++) {
                        const side = b.z < 0 && b.ry === 0 ? 1 : -1;
                        const x = b.x + (j - 1) * 1.05 + (hash(who + j, 67) - 0.5) * 0.4;
                        const zc = b.z + side * (0.55 + hash(who + j, 68) * 0.3);
                        gather(x, 0.9, fx);
                        place(ROSTER.street, who + j + 1, WAIT[Math.floor(hash(who + j, 69) * 4)], x, b.y, zc, (side > 0 ? 0 : Math.PI) + (hash(who + j, 70) - 0.5), 0, false, false, false);
                    }
                }
            }
            scenes.plan(fx, far, {
                hash, gather, place, roster: cast4, within, free: (x, z, r) => (canalAt(x, r + 1) ? null : space.nearest(x, z, r)),
                showers: sectors.flatMap((sector) => sector.props.showers || [])
            });
            for (let k = Math.ceil((fx - far) / BEACH_CELL); k * BEACH_CELL < fx + far; k++) {
                const x = k * BEACH_CELL + (hash(k, 30) - 0.5) * 7;
                if (!within(x) || !beachOk(x)) continue;
                if (hash(k, 31) < P_STAND) {
                    gather(x, 1, fx);
                    const zc = onSand(x, 6 + hash(k, 32) * (sandWidth(x) - 10));
                    place(ROSTER.beach, k * 4 + 1, STAND[Math.floor(hash(k, 33) * 4)], x, groundY(x, zc), zc, hash(k, 34) * 6.28, 0, false, true, false);
                }
                if (hash(k, 35) < P_BATH) {
                    const xb = x + 3;
                    gather(xb, 1, fx);
                    const zc = shoreline(xb) + 5 + hash(k, 36) * 16;
                    place(ROSTER.sun, k * 4 + 2, BATHE[Math.floor(hash(k, 37) * 4)], xb, groundY(xb, zc), zc, (hash(k, 38) - 0.5) * 2.4, 0, false, true, true);
                }
            }
            // Conversas em duplas entre a água e a faixa de caminhada.
            // Os banhistas ficam no raso, com a altura corrigida pelas ondas.
            for (let k = Math.ceil((fx - far) / 14); k * 14 < fx + far; k++) {
                const x = k * 14 + hash(k, 95) * 5;
                if (!beachOk(x) || !beachOk(x + 1.3) || sandWidth(x) < 22) continue;
                const coast = warpZ(x, shoreline(x));
                if (Math.abs(coast - fz) > far) continue;
                const water = k % 3 === 0;
                const zr = coast + (water ? 3.8 + hash(k, 96) * 8 : -1.2 - hash(k, 96) * 1.5);
                const who = address(x, zr);
                const late = !water && k % 5 === 0;
                summerGroup(x, zr, fx, fz, .64, hash(who, 97));
                const turn = Math.PI / 2 + (hash(who, 99) - .5) * 1.6;
                const gap = .56 + .3 * hash(k, 100);
                for (const dir of [-1, 1]) {
                    const px = x - gap * Math.sin(turn) * dir, pz = zr - gap * Math.cos(turn) * dir;
                    const mood = hash(who + dir, 98);
                    const mode = water ? (mood < .3 ? 'wave' : 'idle') : (mood < .5 ? 'talk' : 'hips');
                    place(water ? ROSTER.sun : late ? ROSTER.promenade : cast4.beachAdult,
                        who + dir, mode, px, worldGroundY(px, pz), 0, turn + (dir < 0 ? Math.PI : 0) + .42 * (mood - .5),
                        0, false, !late, water, pz, water ? 'agua' : 'areia');
                }
            }
            // frescobol na areia molhada: uma dupla a cada ~70 m, bola de um lado para o outro
            for (let k = Math.ceil((fx - far) / 70); k * 70 < fx + far; k++) {
                const x = k * 70 + hash(k, 60) * 40;
                if (!within(x) || !beachOk(x) || !beachOk(x + 7) || hash(k, 61) > 0.62) continue;
                const zc = shoreline(x) - 7 - hash(k, 62) * 9;
                gather(x, 0.5, fx, 'frescobol');
                for (const dx of [0, 7]) {
                    place(ROSTER.players, k * 4 + 7001 + dx, 'play', x + dx, groundY(x + dx, zc), zc, dx ? -Math.PI / 2 : Math.PI / 2, 0, false, true, false);
                }
            }
            for (let k = Math.ceil((fx - far) / TALK_CELL); k * TALK_CELL < fx + far; k++) {
                const x = k * TALK_CELL + hash(k, 40) * 30;
                if (!within(x) || hash(k, 41) >= P_TALK || canalAt(x, 6) || x < WALK_WEST + 8 || x > WALK_EAST - 8) continue;
                const onWalk = hash(k, 42) < 0.4 || !garden(x);
                const zc = onWalk ? (hash(k, 43) < 0.5 ? -2.2 : 2.1) : ZONES.promenade[0] + 1.6 + hash(k, 43) * 2.4;
                const n = 2 + Math.floor(hash(k, 44) * 2);
                gather(x, 0.8, fx);
                const turn = hash(k, 45) * 6.28;
                for (let j = 0; j < n; j++) {
                    const a = turn + (j / n) * Math.PI * 2;
                    place(ROSTER.seated, k * 8 + j + 4096, CHAT[Math.floor(hash(k * 8 + j, 46) * 4)],
                        x + Math.cos(a) * 0.62, groundY(x, zc), zc + Math.sin(a) * 0.62, Math.atan2(-Math.cos(a), -Math.sin(a)), 0, false, false, false);
                }
            }
        }
        seat();
    }

    // ---------- ciclistas ----------
    const bikes = new THREE.InstancedMesh(bikeGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5 }), nBike);
    bikes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nBike * 3), 3);
    bikes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bikes.instanceColor.setUsage(THREE.DynamicDrawUsage);
    bikes.castShadow = true;
    bikes.frustumCulled = false;
    bikes.count = 0;
    root.add(bikes);
    // Moto elétrica e patinete dividem a ciclovia com as bikes, com a mesma malha da frota.
    const EV = ['eletrica', 'patinete'].map((id) => FROTA.findIndex((k) => k.id === id));
    const evs = new Map(EV.map((kind) => {
        const { geometry } = carBody(CAR_KINDS[kind]);
        geometry.setAttribute('aCrew', new THREE.InstancedBufferAttribute(new Float32Array(nBike * 4), 4));
        split(geometry, 0.06);
        const mesh = liteShadow(new THREE.InstancedMesh(geometry, carMaterial(undefined, lamps), nBike));
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nBike * 3), 3);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        root.add(mesh);
        return [kind, mesh];
    }));
    const EV_SPEED = { eletrica: 7.2, patinete: 5.4 };
    function mounted(c, i) {
        identify(c, 9000 + i + 97 * c.gen, i % 3 ? ROSTER.sport : ROSTER.street);
        const u = hash(c.who, 6);
        c.ev = u < 0.17 ? EV[0] : u < 0.42 ? EV[1] : 0;
        c.cycle = c.ev ? evs.get(c.ev).geometry : bikes.geometry;
        c.speed = c.ev ? EV_SPEED[CAR_KINDS[c.ev]] * (0.9 + 0.2 * hash(c.who, 7)) : 4.6 + 2.6 * hash(c.who, 7);
    }
    const cyclists = [];
    /**
     * Fluxo da ciclovia de mão dupla (faixa de 1,5 m): quem vem mais rápido encosta no da frente,
     * espera a contramão ficar livre por 3,2 s de aproximação e ultrapassa pelo meio; sem brecha, segue
     * atrás na velocidade dele. Dupla que pedala junta anda na mesma velocidade, em diagonal.
     */
    function flow(c, target, dt) {
        let ahead = null, gap = 11, blocked = false, beside = false;
        for (const o of cyclists) {
            if (o === c || o.taken || o.gone) continue;
            const d = (o.x - c.x) * c.dir;
            if (o.dir === c.dir) {
                if (d > 0 && d < gap && Math.abs((o.side || 0) - (c.side || 0)) < 0.55) { gap = d; ahead = o; }
                if (Math.abs(d) < 2.4 && Math.abs(o.side || 0) < 0.4) beside = true;
            } else if (d > -2 && d < (c.cur + o.cur) * 3.2) blocked = true;
        }
        const pass = !blocked && ((ahead && target > ahead.cur + 0.4 && gap < 9) || (beside && Math.abs(c.side || 0) > 0.3));
        const aim = pass ? -c.dir * 0.78 : (hash(c.who, 11) - 0.5) * 0.3;
        c.side = damp(c.side || 0, aim, 1.8, dt);
        if (ahead && !pass) target = Math.min(target, Math.max(0, ahead.cur + (gap - 2.6) * 0.7));
        return target;
    }
    for (let i = 0; i < nBike; i++) {
        const dir = i % 2 ? 1 : -1;
        const c = {
            h: crowd.add(), x: rnd() * 2 * RC, dir, lane: bikeLane(dir), zc: bikeMid + dir * 0.7, speed: 4.6 + rnd() * 2.6, cur: 0, turn: 0, phase: rnd() * 6.28,
            color: new THREE.Color(rnd.pick([0xd8283a, 0x1f6fb8, 0xf2c230, 0x15171a, 0x22aa88, 0xf4f1ea, 0x15171a, 0x6b7078, 0xe07a2a, 0x7a2430])).multiplyScalar(0.8 + rnd() * 0.25),
            kind: '', who: 0, ready: false, scale: 1, gen: 0
        };
        c.cur = c.speed;
        mounted(c, i);
        cyclists.push(c);
    }

    // ---------- skatistas da pista do emissário ----------
    // v² = v0² − 2·g·Δy: perdem velocidade ao subir a parede do bowl e ganham ao descer
    const boardMesh = new THREE.InstancedMesh(skateboardGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), nSkate);
    boardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    boardMesh.castShadow = true;
    boardMesh.frustumCulled = false;
    boardMesh.count = 0;
    root.add(boardMesh);
    const skaters = Array.from({ length: nSkate }, (_, i) => {
        const k = { h: crowd.add(), u: rnd() * 6.28, y0: 0, kind: '', who: 0, ready: false, scale: 1 };
        identify(k, 12000 + i * 7, ROSTER.sport);
        return k;
    });
    const _p0 = new THREE.Vector3();
    const _p1 = new THREE.Vector3();
    const _n = new THREE.Vector3();
    const _side = new THREE.Vector3();
    const _basis = new THREE.Matrix4();
    const parkX = (skateHole().x0 + skateHole().x1) / 2;
    function rideBoards(t, dt) {
        let count = 0;
        for (let i = 0; i < nSkate && Math.abs(parkX - cam.x) < 260; i++) {
            const k = skaters[i];
            if (!k.ready && !dress(k)) continue;
            const line = SKATE_LINES[i];
            line(k.u + 0.02, _p1, _n);
            line(k.u, _p0, _n);
            const climb = _p0.y - LAND_Y + (i ? 0 : 1.55);
            const v0 = i ? 3.6 : 6.6;
            const speed = Math.sqrt(Math.max(4, v0 * v0 - 19.6 * climb));
            if (!k.fall) k.u += (speed * dt * 0.02) / Math.max(0.02, _p1.distanceTo(_p0));
            const o = k.h.object;
            // x do corpo = rumo do skate; y = normal do piso
            _p1.sub(_p0).normalize();
            _side.crossVectors(_p1, _n).normalize();
            _n.crossVectors(_side, _p1).normalize();
            _basis.makeBasis(_p1, _n, _side);
            o.quaternion.setFromRotationMatrix(_basis);
            o.position.copy(_p0);
            reactions.register(k);
            const distance = sight(o.position);
            if (distance < 0) continue;
            skate(k.h, 0.35 + 0.4 * Math.max(0, 1 - climb) + 0.12 * Math.sin(t * 2.1 + i), Math.sin(t * 1.7 + i * 2));
            reactions.pose(k);
            crowd.write(k.h);
            crowd.show(k.h, distance, casts);
            if (k.fall) treadCrowd(k, distance);
            boardMesh.setMatrixAt(count++, m.compose(o.position, o.quaternion, one));
        }
        boardMesh.count = count;
        boardMesh.visible = count > 0;
        boardMesh.instanceMatrix.needsUpdate = count > 0;
    }

    // ---------- quem atravessa a avenida ----------
    /**
     * Vai da calçada dos prédios ao calçadão pela faixa e volta: anda pela calçada, espera no
     * meio-fio, cruza uma pista, espera no canteiro, cruza a outra e segue pelo calçadão. `s` é
     * a distância andada nessa linha quebrada. Só desce do meio-fio quando `traffic.mayCross`
     * diz que dá tempo.
     */
    const crossers = Array.from({ length: nCross }, (_, i) => ({
        h: crowd.add(), id: i, gen: 0, j: null, s: 0, dir: 1, cur: 0, pause: 0, phase: rnd() * 6, yaw: 0, x: 0, z: 0, cz: 0, vz: 0, onRoad: false,
        kind: '', who: 0, ready: false, scale: 1, take: null
    }));
    const ROADS = [{ z: [ZONES.roadN[0], ZONES.roadN[1]], dir: -1 }, { z: [ZONES.roadS[0], ZONES.roadS[1]], dir: 1 }];
    const DEPTH = ZONES.walk[0] + 1.3 - cityZ;
    function deploy(c, fx) {
        const near = JUNCTIONS.filter((j) => Math.abs(j.x - fx) < R - 20);
        c.j = near.length ? near[(c.id * 5 + c.gen * 3) % near.length] : null;
        if (!c.j) return;
        const r = (k) => hash(c.id * 57 + c.gen, k);
        c.gen++;
        c.a = (r(70) < 0.5 ? -1 : 1) * (12 + r(71) * 30);
        c.b = (r(72) < 0.5 ? -1 : 1) * (12 + r(73) * 30);
        // Faixa própria por pessoa: quem espera o sinal não ocupa o lugar do vizinho.
        c.dx = ((c.id * 4) % 9 - 4) * 0.4 + (r(74) - 0.5) * 0.08;
        c.len = Math.abs(c.a) + DEPTH + Math.abs(c.b);
        c.dir = r(75) < 0.5 ? 1 : -1;
        c.s = r(76) * c.len;
        const zc = cityZ + c.s - Math.abs(c.a);
        if (ROADS.some((q) => zc > q.z[0] - 0.8 && zc < q.z[1] + 0.8)) c.s = Math.abs(c.a) - 1;
        c.pause = 0;
        c.take = null;
        identify(c, 20000 + c.id * 131 + c.gen, ROSTER.street);
    }
    function crossStreet(t, dt, ctx, maxDist) {
        const { traffic } = ctx.world.parts;
        ctxTraffic = traffic;
        const fx = ctx.focus.x;
        if (traffic) traffic.people.length = 0;
        for (const c of crossers) {
            if (!c.j || c.gone || Math.abs(c.j.x - fx) > R) deploy(c, fx);
            if (!c.j || (!c.ready && !dress(c))) continue;
            if (!c.take && motionReady()) {
                gait(c);
                c.cur = 0;
            }
            if (!c.take) continue;
            const A = Math.abs(c.a);
            const depth = c.s - A;           // m de calçada a calçada
            const zc = cityZ + Math.min(DEPTH, Math.max(0, depth));
            let go = c.speed;
            c.onRoad = false;
            c.peek = 0;
            if (depth > 0 && depth < DEPTH) {
                for (const road of ROADS) {
                    if (zc > road.z[0] && zc < road.z[1]) {
                        c.onRoad = true;
                        continue;
                    }
                    const edge = c.dir > 0 ? road.z[0] - zc : zc - road.z[1];
                    if (edge < 0 || edge > 0.75) continue;
                    if (!traffic?.mayCross(c.j, road.dir, (road.z[1] - road.z[0] + 1) / c.speed)) {
                        c.peek = -road.dir;
                        go = Math.min(go, Math.max(0, (edge - 0.35) * 2));
                    }
                }
            }
            if (c.pause > 0) {
                c.pause -= dt;
                go = 0;
            }
            if (c.panic > 0) {
                c.panic -= dt;
                go = 4.4;
            }
            c.cur = c.fall ? 0 : damp(c.cur, go, go < c.cur ? 7 : 4, dt);
            if (c.cur < 0.02) c.cur = 0;
            c.s += c.dir * c.cur * dt;
            if (c.s < 0 || c.s > c.len) {
                c.s = Math.min(c.len, Math.max(0, c.s));
                c.dir *= -1;
                c.pause = 4 + hash(c.gen * 31 + c.id, 77) * 18;
                c.gen++;
            }
            const end = depth - DEPTH;
            const x = c.j.x + c.dx + (depth < 0 ? (-depth / A) * c.a : end > 0 ? Math.sign(c.b) * end : 0);
            const z = warpZ(x, zc);
            const mx = x - c.x;
            const mz = z - c.z;
            c.vz = c.onRoad ? c.dir * c.cur : 0;
            if (c.cur > 0.1 && mx * mx + mz * mz < 1) {
                const turn = Math.atan2(mx, mz) - c.yaw;
                c.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-7 * dt));
            }
            c.x = x;
            c.z = z;
            c.cz = zc;
            if (c.onRoad && !c.fall) traffic?.people.push(c);
            if (Math.abs(x - cam.x) > maxDist || x < WALK_WEST || x > WALK_EAST) continue;
            const o = c.h.object;
            o.position.set(x, groundY(x, zc), z);
            o.rotation.y = c.yaw;
            reactions.register(c);
            const distance = sight(o.position);
            if (distance < 0) continue;
            step(c, dt, t);
            if (!c.fall) notice(c, ctx.player, dt, t, heard(x, z, c.caution));
            reactions.pose(c);
            crowd.write(c.h);
            crowd.show(c.h, distance, casts);
            treadCrowd(c, distance);
        }
    }

    // ---------- aves ----------
    const birdMat = new THREE.MeshStandardMaterial({ vertexColors: false, color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
    const uBird = { value: 0 };
    birdMat.onBeforeCompile = (sh) => {
        sh.uniforms.uBirdTime = uBird;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aWing;\nattribute vec2 aFlap;\nuniform float uBirdTime;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                float bw = sin(uBirdTime * aFlap.x + aFlap.y);
                transformed.y += aWing * (bw * aFlap.x * 0.055 + 0.12 + aWing * 0.1);`);
    };
    birdMat.customProgramCacheKey = () => 'orlaBird';
    const birdGeo = birdGeometry();
    const nBirds = quality.birds;
    const flap = new Float32Array(nBirds * 2);
    const birdList = [];
    const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, nBirds);
    birdMesh.frustumCulled = false;
    const bc = new THREE.Color();
    for (let i = 0; i < nBirds; i++) {
        const vulture = i % 4 === 3;
        flap[i * 2] = vulture ? 0.6 : 7 + rnd() * 4;
        flap[i * 2 + 1] = rnd() * 6.28;
        birdMesh.setColorAt(i, bc.set(vulture ? 0x1a1a1c : 0xf2f2ee));
        // urubus sobre a cidade e o jardim; gaivotas da areia ao raso (z canônico)
        birdList.push({
            x: rnd() * span, zc: vulture ? -40 + rnd() * 80 : ZONES.waterline - 150 + rnd() * 190,
            r: vulture ? 40 + rnd() * 50 : 14 + rnd() * 30, h: vulture ? 70 + rnd() * 60 : LAND_Y + 6 + rnd() * 16,
            w: (vulture ? 0.12 : 0.3 + rnd() * 0.25) * rnd.sign(), ph: rnd() * 6.28, scale: vulture ? 2.3 : 1.25,
            vulture, rise: 0, climb: 0
        });
    }
    birdGeo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(flap, 2));
    if (birdMesh.instanceColor) birdMesh.instanceColor.needsUpdate = true;
    root.add(birdMesh);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const fwd = new THREE.Vector3();
    const cam = new THREE.Vector3();
    // quem está a menos de 4 m do visitante: barra a passagem e olha para ele
    const bodies = [];
    let frame = 0;
    let hornX = 0;
    let hornZ = 0;
    let hornAge = Infinity;
    const dangers = [];
    let flutter = null;
    function honk(x, z) {
        hornX = x;
        hornZ = z;
        hornAge = 0;
    }
    // Origem fixa da buzina, mesmo depois de o carro passar. Cada pessoa reage
    // com atraso, alcance e duração próprios, sem temporizadores fora da simulação.
    function heard(x, z, caution) {
        if (hornAge > 1.6) return 0;
        const age = hornAge - 0.08 - 0.19 * (1 - caution);
        const d2 = (x - hornX) ** 2 + (z - hornZ) ** 2;
        const strength = Math.max(0, 1 - d2 / (17 + 12 * caution) ** 2);
        return strength * clamp(Math.min(age * 6, (0.7 + caution * 0.7 - age) * 3));
    }
    // Quem não olha de volta também ocupa lugar; deitado, o corpo inteiro (cabeça para trás do rumo).
    function occupy(p, player) {
        if ((player.x - p.x) ** 2 + (player.z - p.z) ** 2 > 16) return;
        for (const k of p.mode === 'lie' ? [-0.62, -0.18, 0.26, 0.7] : [0]) {
            bodies.push({ x: p.x + Math.sin(p.ry) * k, z: p.z + Math.cos(p.ry) * k, r: 0.22 });
        }
    }
    function occupyCart(w, player) {
        const at = w.left;
        if (player && at && (at.x - player.x) ** 2 + (at.z - player.z) ** 2 < 16) {
            bodies.push({ x: at.x, z: at.z, r: 0.37 });
        }
    }
    function notice(p, player, dt, t, alarm = 0) {
        if (!player) return;
        const { position, rotation } = p.h.object;
        const { x, z } = position;
        const dx = player.x - x, dz = player.z - z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= 16) bodies.push({ x, z, r: 0.24 });
        if (p.threat || p.aimFear || p.alarm || p.panic > 0) {
            p.gaze = p.tilt = 0;
            return;
        }
        const yaw = rotation.y;
        if (p.danger) return olhar(p, yaw, p.danger.x - x, p.danger.z - z, 1, dt, 0.1);
        if (alarm > 0) return olhar(p, yaw, hornX - x, hornZ - z, alarm, dt, -0.11);
        if (p.peek) {
            // No meio-fio confira de onde vem a corrente desta pista antes de atravessar.
            return olhar(p, yaw, p.peek, 0, 0.6 + 0.29 * Math.sin(t * 2.3 + p.who), dt);
        }
        if (p.item !== 'celular' && d2 <= 16) {
            const weight = clamp((4 - Math.sqrt(d2)) / 1.5);
            return olhar(p, yaw, dx, dz, weight, dt, p.child ? -0.2 : p.seated ? -0.15 : 0);
        }
        if (p.neighbor && !p.mate && p.item !== 'celular' && p.caution > 0.25) {
            return olhar(p, yaw, p.neighbor.prevX - x, p.neighbor.prevZ - z, 0.3 + 0.28 * p.caution, dt);
        }
        olhar(p, yaw, 0, 0, 0, dt);
    }
    let night = 0, attendance = 1, beachCell = NaN;
    function absent(p) {
        return p.day && (night > DUSK || p.rank > attendance) && !p.fall && !p.threat;
    }
    let cell = NaN;
    let census = '';
    let stallMask = 0;
    let checked = -1;
    let halfX, halfY, basis;
    let maxD2 = 0;
    let shadowD2 = 0;
    let casts = false;

    /** Distância à câmera se a pessoa em `p` pode aparecer no quadro (ou projetar sombra nele); senão −1. */
    function sight(p) {
        const dx = p.x - cam.x;
        const dy = p.y - cam.y;
        const dz = p.z - cam.z;
        const d2 = dx * dx + dz * dz + dy * dy * 0.25;
        if (d2 > maxD2) return -1;
        casts = d2 < shadowD2;
        if (!casts) {
            const depth = dx * fwd.x + (dy + 0.9) * fwd.y + dz * fwd.z;
            // Planos independentes da tela em vez de um cone. Em retrato o
            // cone sustentava muitos banhistas fora das laterais do quadro.
            const side = dx * basis[0] + (dy + .9) * basis[1] + dz * basis[2];
            const up = dx * basis[4] + (dy + .9) * basis[5] + dz * basis[6];
            if (Math.abs(side) > depth * halfX + 2.5 || Math.abs(up) > depth * halfY + 2.5) return -1;
        }
        return Math.sqrt(d2);
    }

    function update(t, dt, ctx) {
        const { camera, player, ocean, world } = ctx;
        const fx = ctx.focus.x;
        cam.copy(camera.position);
        camera.getWorldDirection(fwd);
        basis = camera.matrixWorld.elements;
        halfY = Math.tan((camera.fov * Math.PI) / 360) / (camera.zoom || 1);
        halfX = halfY * camera.aspect;
        // Fora do campo só importa quem ainda projeta sombra no quadro. Uma pessoa a mais de
        // 140 m tem menos de 5 px; em voo o alcance cresce com a altura.
        const maxDist = Math.min(R, (low ? 105 : 140) * (0.4 + 0.6 * detail.k) + Math.max(0, Math.min(75, (cam.y - 12) * 1.4)));
        maxD2 = maxDist * maxDist;
        shadowD2 = (low ? 14 : 24) ** 2;
        const pcz = player ? player.cz ?? player.z : 1e9;
        const px = player ? player.x : 1e9;

        // quem está parado: revisão a cada 30 m de foco ou quando os setores em volta mudam
        attendance = beachAttendance(world.hour, night, ctx.rain);
        const fz = ctx.focus.z;
        const beachRow = Math.floor(Math.max(0, fz) / SETTLE);
        const here = Math.floor(fx / SETTLE);
        const sites = world.stalls?.sites || [];
        const mask = sites.reduce((bits, s, i) => s?.mesh.parent ? bits | (1 << i) : bits, 0);
        if (mask !== stallMask) { stallMask = mask; cell = NaN; }
        if (here !== cell || beachRow !== beachCell || t - checked > 1 || t < checked) {
            checked = t;
            const sectors = world.sectors.around(fx, Math.ceil(R / 176));
            let now = '';
            for (const sector of sectors) now += sector.index + ',';
            if (now !== census) {
                space = world.sectors.space;
                const kept = new Map();
                for (const sector of sectors) kept.set(sector.index, mapped.get(sector.index) ?? detours(sector));
                mapped = kept;
            }
            if (here !== cell || beachRow !== beachCell || now !== census) {
                beachCell = beachRow;
                cell = here;
                census = now;
                settle(fx, fz, sectors, sites);
            }
        }

        crowd.begin();
        // O aviso precisa alcançar as testemunhas do último quadro antes de renovar a lista.
        if (player?.vehicle && night <= DUSK) {
            for (const w of pushcarts) if (w.seen) hitCart(w, player.vehicle, dt, space);
        }
        reactions.begin(dt, player, space);
        wallet.visible = false;
        feet.count = 0;
        if (player?.mesh && visitor !== player.mesh) {
            lightScene(player.root);
            visitor = player.mesh;
        }
        treadPlayer(player);
        treadOfficers();
        frame++;
        hornAge += dt;
        bodies.length = 0;
        leashCount = 0;
        phoneCount = 0;

        // ---------- pedestres e corredores ----------
        babies.begin();
        hawkers.begin();
        goods.begin();
        indexPeople();
        if (player?.vehicle) watchCar(player.vehicle, player.vx, player.vz);
        for (const c of world.parts.traffic?.wrecks || []) if (c.active && c.loose) watchCar(c, c.loose.vx, c.loose.vz);
        for (let i = 0; i < walkers.length; i++) {
            const w = walkers[i];
            if (w.left?.broken && !w.flee && !w.fall && !w.threat) flee(w, w.left.x, w.left.z, .08);
            if (w.flee) {
                if (!w.gone && (!player || w.flee.t < 9 || w.flee.foe || !slipped(w, player, 45))) {
                    loose(w, t, dt);
                    if (w.hawk && night <= DUSK) {
                        hawkers.left(w, dt);
                        occupyCart(w, player);
                    }
                    w.lx = w.x;
                    w.lz = w.z;
                    w.seen = true;
                    continue;
                }
                w.flee = null;
                w.gone = true;
            }
            w.alert = w.seen ? heard(w.lx, w.lz, w.caution) : 0;
            const held = (w.threat && !w.threat.done) || w.aimFear?.age > 0;
            const serving = w.hawk && atender(w, player, dt);
            const brake = serving ? 0 : w.seen && !w.fall && !held ? yieldWay(w, player, dt) : 1;
            // e desvia do que restar no caminho (poste, banco, mesa)
            if (w.seen && !w.fall && !serving && (i + frame) % 6 === 0) {
                w.side = 0;
                const xa = w.x + w.dir * 1.3;
                const za = warpZ(xa, w.lane.z(xa)) + detour(w.lane, xa) + w.off + w.dodge;
                if (space.solid(xa, za, 0.3)) {
                    for (const o of [0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2, -2]) {
                        const zc = unwarpZ(xa, za + o);
                        if (zc > w.lane.lo && zc < w.lane.hi && !space.solid(xa, za + o, 0.3)) {
                            w.side = o;
                            break;
                        }
                    }
                }
            }
            if (!w.fall && !serving) w.sidestep = damp(w.sidestep, w.side, 3.5, dt);
            // Quem acompanha pode frear sozinho e depois retoma a posição ao lado do par.
            cover(w, ctx.rain, dt);
            // Sem proteção, cada pessoa aperta o passo em proporção diferente.
            let pace = w.speed * (1 + (w.covered || w.run ? 0 : ctx.rain * (.15 + .38 * w.caution)));
            if (w.mate) {
                const lag = (w.mate.x + 0.2 - w.x) * w.dir;
                pace = w.mate.cur + (Math.abs(lag) < R ? clamp(lag, -0.5, 0.5) : 0);
            }
            if (w.danger && !w.wait) pace = Math.max(pace, 2.85);
            else if (w.alarm?.age > 0 && w.alarm.age < 0.8) pace *= 1 - 0.9 * w.alarm.strength;
            if (w.threat?.done) {
                if (!w.threat.turned) {
                    w.threat.turned = true;
                    w.dir = Math.sign(w.x - w.threat.x) || w.dir;
                    // A dupla sai pelo mesmo lado do passeio e volta ao fluxo ao ser reciclada.
                    if (w.mate) w.mate.dir = w.dir;
                    if (walkers[i + 1]?.mate === w) walkers[i + 1].dir = w.dir;
                }
                const run = clamp((w.threat.time + 3.8 - w.threat.age) / 1.5);
                pace += Math.max(0, 4.15 - pace) * run;
            }
            if (w.talk > 0) {
                w.talk = w.panic > 0 || w.threat ? 0 : w.talk - dt;
                pace = 0;
            }
            if (w.panic > 0) {
                w.panic -= dt;
                pace += Math.max(0, 4.6 - pace) * clamp(w.panic / 1.5);
            }
            w.cur = damp(w.cur, held || w.fall ? 0 : Math.max(0, pace) * brake, held || w.fall ? 12 : brake < 0.3 ? 9 : 5, dt);
            w.x += w.dir * w.cur * dt;
            if (w.gone) w.x = fx + R * w.dir * -1.0001;
            if (w.x > fx + R || w.x < fx - R) {
                w.x = fx - R + mod(w.x - (fx - R), span);
                renew(w);
            }
            if (!w.take && motionReady() && w.ready) gait(w);
            if (Math.abs(w.x - cam.x) > maxDist || (!w.ready && !dress(w))
                || w.x < WALK_WEST + 6 || w.x > WALK_EAST - 6 || !w.lane.ok(w.x) || (w.lane.beach && (w.season == null ? night > DUSK : w.season > attendance) && !w.fall && !w.threat)) {
                w.seen = false;
                continue;
            }
            const z = warpZ(w.x, w.lane.z(w.x)) + detour(w.lane, w.x) + w.off + w.dodge + w.sidestep;
            const zc = unwarpZ(w.x, z);
            w.zc = zc;
            let strideSpeed = w.cur;
            // O carrinho continua na direção da marcha mesmo quando o cliente está ao lado.
            if (w.talk > 0 && player && w.seen && (!w.hawk || w.hawk === 'mate')) {
                const turn = Math.atan2(player.x - w.x, player.z - z) - w.yaw;
                w.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-5 * dt));
            } else if (w.seen) {
                const dx = w.x - w.lx;
                const dz = z - w.lz;
                // A passada acompanha também os desvios laterais. Limite a transição entre setores.
                if (dt > 0) strideSpeed = Math.min(6, Math.sqrt(dx * dx + dz * dz) / dt);
                if (dx * dx + dz * dz > 1e-8 && !serving) {
                    const turn = Math.atan2(dx, dz) - w.yaw;
                    w.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-8 * dt));
                }
            } else w.yaw = w.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
            w.lx = w.x;
            w.lz = z;
            w.seen = true;
            const o = w.h.object;
            o.position.set(w.x, groundY(w.x, zc), z);
            o.rotation.y = w.yaw;
            reactions.register(w);
            const distance = sight(o.position);
            if (distance < 0) continue;
            if (w.take) step(w, dt, t, strideSpeed);
            else {
                w.phase += (strideSpeed * dt) / ((w.run ? WALK.cycleRun : WALK.cycleWalk) * w.scale);
                stride(w.h, w.phase * Math.PI * 2, strideSpeed);
            }
            if (w.dog) {
                // o braço da guia vai meio dobrado à frente
                const right = w.dog.side * w.dir > 0;
                (right ? w.h.bones.armR : w.h.bones.armL).rotation.x = -0.3;
                (right ? w.h.bones.foreR : w.h.bones.foreL).rotation.x = -0.5;
            }
            if (!w.fall && !w.threat && !w.aimFear && distance < 60) {
                if (w.item && !w.stagger && !(w.opening > 0)) goods.pose(w, t, Math.sin((w.phase || 0) * Math.PI * 2));
                if (!w.run && !w.child) chat(w, walkers[i + 1], t);
                const next = walkers[i + 1], hold = w.child ? w.mate : next?.mate === w && next.child ? next : null;
                if (w.hawk) hawkers.pose(w);
                if (w.baby || hold) babies.pose(w, hold?.seen && !hold.fall && !hold.flee ? hold : null);
            }
            if (!w.fall) notice(w, player, dt, t, w.alert);
            if (w.stagger && !w.fall) brawl.flinch(w, dt);
            if (w.opening > 0) caps.grip(w);
            else if (!w.fall && !w.threat) w.h.bones.head.rotation.x += ctx.rain * .18;
            reactions.pose(w);
            crowd.write(w.h);
            if (w.baby && !w.fall && distance < 90) babies.hold(w);
            if (w.hawk) {
                if (w.fall || w.threat) hawkers.left(w, dt);
                else if (distance < 110) hawkers.hold(w);
                occupyCart(w, player);
            }
            if (w.item && !w.fall && !w.threat && !w.aimFear && !(w.opening > 0)) goods.hold(w, distance);
            if (w.opening > 0) caps.add(w, crowd.joints[HAND_R].world, t);
            crowd.show(w.h, distance, casts);
            treadCrowd(w, distance);
            if (w.threat) handover(w);
            if (w.dog) walkDog(w, t, dt, distance, casts);
        }
        caps.finish();
        leashGeo.setDrawRange(0, leashCount * 8);
        leashGeo.attributes.position.needsUpdate = leashCount > 0;
        leashes.visible = leashCount > 0;

        // O passageiro usa o mesmo lote e o mesmo limite de distância da multidão.
        const pickup = player?.pickup;
        if (pickup && Math.abs(pickup.x - cam.x) < maxDist) {
            if (passenger.stop !== pickup) {
                passenger.stop = pickup;
                pickup.body = passenger;
                passenger.take = null;
                passenger.phase = 0;
                passenger.run = !(pickup.speed < 3);
                const actor = STORY.get(pickup.who);
                if (actor) identify(passenger, actor.who, actor.roster);
                else identify(passenger, Math.round(pickup.x * 10), pickup.water ? ROSTER.beach : ROSTER.street);
            }
            if (passenger.ready || dress(passenger)) {
                const h = passenger.h;
                h.object.position.set(pickup.x, pickup.y ?? LAND_Y, pickup.sidewalk ?? pickup.z);
                h.object.rotation.y = pickup.ry ?? (pickup.dir > 0 ? Math.PI : 0);
                reactions.register(passenger);
                const distance = sight(h.object.position);
                if (distance >= 0) {
                    if (pickup.speed > 0 && motionReady()) {
                        if (!passenger.take) gait(passenger);
                        passenger.cur = pickup.speed;
                        step(passenger, dt, t);
                    } else pose(h, 'idle', t, passenger.sex, passenger.who >>> 0);
                    if (!passenger.fall && !(pickup.speed > 0)) notice(passenger, player, dt, t);
                    // Acena para o carro que se aproxima.
                    if (pickup.waving !== false) {
                        h.bones.armR.rotation.x = -2.35;
                        h.bones.foreR.rotation.z = 0.32 * Math.sin(5.5 * t);
                    }
                    reactions.pose(passenger);
                    crowd.write(h);
                    crowd.show(h, distance, casts);
                    treadCrowd(passenger, distance);
                }
            }
        }
        // ---------- parados ----------
        games.step(t, dt, cam, maxDist, night);
        fishing?.begin();
        scenes.begin();
        for (let i = 0; i < used; i++) {
            const p = spots[i];
            if (p.gone) {
                if (!p.flee?.vendor || p.fall?.dead) forget(p.who);
                continue;
            }
            if (p.cart?.broken) leaveCart(p);
            if (!p.flee && p.ready && !p.fall && !p.threat && (p.counter && closed(p.counter) || p.queue && p.line.cart.broken)) {
                const source = p.counter || p.line.cart;
                flee(p, source.x, warpZ(source.x, source.z), .16);
            }
            if (p.bench?.shelter?.roofDown && p.ready && !p.fall && !p.threat && !p.flee && !absent(p)) {
                // Saem de baixo da lona antes que o vão feche. O mesmo
                // desvio de quem deixa um banco evita correr pelas mesas.
                const at = p.bench.shelter;
                p.h.object.position.set(p.x, p.y, p.z);
                flee(p, at.x, warpZ(at.x, at.z), .035 + .09 * (1 - p.caution));
            }
            if (p.flee) {
                if (p.flee.t > 9 && player && slipped(p, player, 45)) {
                    p.gone = true;
                    continue;
                }
                loose(p, t, dt, () => {
                    if (p.flee.t >= 0.1 || p.flee.foe) return false;
                    still(p, t + p.t0);
                    return true;
                });
                continue;
            }
            if (absent(p) || Math.abs(p.x - cam.x) > maxDist || (!p.ready && !dress(p))) continue;
            if (p.cart && p.line) {
                // Um cliente em pânico não termina o pedido nem anda enquanto se protege.
                const serving = canServe(p) && p.line.people.every(q => q.actor?.queue === q && canServe(q.actor));
                if (serving) advanceLine(p.line, dt, player);
                else for (const q of p.line.people) q.pace = 0;
            }
            if (p.queue && canServe(p)) {
                const q = p.queue;
                p.x = q.x;
                p.z = q.z;
                p.zc = unwarpZ(q.x, q.z);
                p.y = groundY(q.x, p.zc);
                p.ry = q.yaw;
                p.item = q.target < 0 ? (p.line.cart.sells === 'sorvete' ? 'picole' : 'papel') : null;
            }
            if (p.bench?.broken) {
                p.bench = p.seat = null;
                p.mode = 'idle';
                p.lift = 0;
                p.seated = false;
                reactions.startle(p.x, p.z);
            }
            if (PLAY.includes(p.mode)) travel(p, t);
            const o = p.h.object;
            let y = p.y + (p.lift ? p.lift - 0.52 * p.scale : 0);
            if (p.water) y = Math.max(y, ocean.surfaceAt(p.x, p.z, t, seaDepth(p.zc, p.x)) - 1.05 * p.scale);
            o.position.set(p.x, y, p.z);
            o.rotation.y = p.ry;
            reactions.register(p);
            const distance = sight(o.position);
            if (distance < 0) continue;
            if (p.game) games.pose(p, t + p.t0);
            else if (WORKOUT[p.mode] && !p.fall) train(p.h, p.mode, t + p.t0, p.sex, p.who >>> 0);
            else if (p.queue?.pace > 0 && canServe(p)) {
                const speed = p.queue.pace / p.scale, rest = clipOf(p.sex, 'idle1');
                p.queue.phase = (p.queue.phase || 0) + speed * dt / strideLength(p.sex, speed);
                locomotion(p.h, p.sex, p.queue.phase, speed, { clip: rest, u: t / rest.dur });
            } else still(p, t + p.t0);
            if ((p.cart || p.kiosk || p.counter?.len) && distance < 32 && canServe(p)) prepare(p, t + p.t0);
            const angling = p.angler && !p.fall && !p.threat && distance < 90;
            if (angling) {
                if (!fishing) {
                    fishing = createFishing();
                    root.add(fishing.root);
                }
                fishing.pose(p.h, p.angler, t, ctx.rain);
            }
            const carry = p.item && !p.fall && !p.threat && !p.aimFear && distance < 60;
            if (carry) goods.pose(p, t + p.t0, 0);
            const lap = p.place === 'colo' && !p.fall && !p.threat && distance < 70;
            if (lap) babies.cradle(p);
            if (!p.fall && player && (p.mode === 'lie' || p.mode === 'phone')) occupy(p, player);
            if (!p.fall && p.mode !== 'lie' && p.mode !== 'phone' && p.mode !== 'play' && !WORKOUT[p.mode] && !isScene(p.mode)) notice(p, player, dt, t, heard(p.x, p.z, p.caution));
            reactions.pose(p);
            crowd.write(p.h);
            // Sentados sob a lona ocupam poucos pixels. No baixo, preserve
            // o nível de perto até 10 m e os adereços até 14 m. O corpo
            // continua registrado à distância real para colisões e reações.
            const lod = low && p.summer && p.seated && !p.threat && !p.fall && distance > 6
                ? 6 + (distance - 6) * 2.4 : distance;
            crowd.show(p.h, lod, casts);
            treadCrowd(p, distance);
            if (angling) fishing.hold(p.angler, crowd.joints[HAND_R].world, crowd.joints[HAND_L].world, t, ocean, distance, dt, world.parts.life?.onFishing);
            if (carry) goods.hold(p, distance);
            if (lap) {
                babies.hold(p);
                const side = 1.28, c = Math.cos(p.ry), s = Math.sin(p.ry), bx = p.x + c * side + s * 0.25, bz = p.z - s * side + c * 0.25;
                babies.park(bx, worldGroundY(bx, bz), bz, p.ry + 0.5);
            }
            if (!p.fall && isScene(p.mode)) scenes.hold(p, t, distance);
            if (p.game) games.hold(p, crowd.joints[HAND_R].world);
            if (p.threat) handover(p);
            else if (!p.fall && !p.aimFear && p.mode === 'phone' && phoneCount < phones.instanceMatrix.count && distance < 40 && takeOf('phone', p.sex, p.who >>> 0)) {
                phones.setMatrixAt(phoneCount++, m.multiplyMatrices(crowd.joints[HAND_R].world, grip));
            }
        }
        babies.end();
        hawkers.end();
        goods.end();
        fishing?.end();
        scenes.end(night, cam.x, t);
        // ---------- pombos ----------
        let danger = 0;
        const menace = (x, z, r) => {
            if (Math.abs(x - cam.x) > 75) return;
            const d = dangers[danger] ||= { x: 0, z: 0, r: 0 };
            danger++;
            d.x = x; d.z = z; d.r = r;
        };
        if (player) menace(player.x, player.z, player.vehicle ? 6 : player.riding ? 3 : 1.7 + 0.35 * (player.speed || 0));
        for (const w of walkers) if (w.seen) menace(w.lx, w.lz, w.flee ? 3 : w.run ? 1.3 : 0.75);
        for (const c of cyclists) menace(c.h.object.position.x, c.h.object.position.z, 1.7);
        for (const c of world.parts.traffic?.cars || []) if (Math.abs(c.v) > 1) menace(c.x, c.z, 3.4);
        dangers.length = danger;
        flutter = pigeons.update(dt, cam.x, cam.z, { frustum: world.pool.frustum, threats: dangers, noise: (x, z) => heard(x, z, 0.5), kiosks: world.parts.kiosks || [], space, night, rain: ctx.rain }) || flutter;
        phones.count = phoneCount;
        phones.visible = phoneCount > 0;
        phones.instanceMatrix.needsUpdate = phoneCount > 0;

        // ---------- ciclistas ----------
        let nb = 0;
        for (const mesh of evs.values()) mesh.count = 0;
        for (let i = 0; i < cyclists.length; i++) {
            const c = cyclists[i];
            let target = c.speed * (1 - ctx.wet * (.12 + .22 * c.caution));
            if (c.panic > 0) {
                c.panic -= dt;
                target *= 1.45;
            }
            if (!c.taken && !c.fall) target = flow(c, target, dt);
            if (Math.abs(pcz - c.zc) < 0.9) {
                const gap = (px - c.x) * c.dir;
                if (gap > 0 && gap < 9) target *= Math.min(1, Math.max(0, (gap - 1.5) / 6));
            }
            // na curva do desvio ninguém passa a 25 km/h
            if (detour(c.lane, c.x + c.dir * 6)) target = Math.min(target, 3.6);
            if (c.taken) {
                c.walkTime += dt;
                target = c.walkTime < 1.4 ? 0 : 1.36;
                if (c.panic > 0) c.panic -= dt;
                else if (c.walkTime < 9) target = c.fall ? 0 : 3.4;
            } else if (c.alarm?.age > 0 && c.alarm.age < 1.2) target *= 0.34;
            c.cur = c.fall?.motion ? 0 : damp(c.cur, c.fall ? 0 : target, c.fall ? 10 : target < c.cur ? 4 : 1, dt);
            c.x += c.dir * c.cur * dt;
            if (c.gone) c.x = fx - RC * c.dir * 1.0001;
            if (c.x > fx + RC || c.x < fx - RC) {
                c.x = fx - RC + mod(c.x - (fx - RC), 2 * RC);
                // Só recicla uma bicicleta depois que o antigo dono saiu da janela.
                c.taken = false;
                c.gen++;
                mounted(c, i);
            }
            c.phase += c.cur * dt * 1.197;
            if (Math.abs(c.x - cam.x) > maxDist || (!c.ready && !dress(c))
                || c.x < WALK_WEST + 30 || c.x > WALK_EAST - 30 || bandGone(c.x, c.zc)) continue;
            const o = c.h.object;
            const off = detour(c.lane, c.x);
            const turn = detour(c.lane, c.x + 0.5) - detour(c.lane, c.x - 0.5);
            let z = warpZ(c.x, c.zc) + off + (c.side || 0);
            if (c.taken) {
                // O ex-ciclista sai da ciclovia pelo lado do passeio. Em frente a uma
                // barreira, continua paralelo até encontrar uma passagem.
                const sidewalk = warpZ(c.x, LANES[1].z(c.x)) + detour(LANES[1], c.x);
                const next = o.position.z + clamp(sidewalk - o.position.z, -1.5 * dt, 1.5 * dt);
                z = c.fall || space.solid(c.x, next, 0.25) ? o.position.z : next;
            }
            o.position.set(c.x, groundY(c.x, unwarpZ(c.x, z)), z);
            c.turn = damp(c.turn, turn, 5, dt);
            o.rotation.y = Math.atan2(c.dir, c.dir * (warpSlope(c.x, c.zc) + c.turn));
            if (c.taken && c.walkTime < 1.4 && player) o.rotation.y = Math.atan2(player.x - c.x, player.z - z);
            reactions.register(c, c.taken ? 'person' : 'bike');
            const distance = sight(o.position);
            if (distance < 0) continue;
            if (!c.taken && c.ev) pilot(c.h, CAR_KINDS[c.ev], { foot: 1 - smoothstep(0.2, 1.4, c.cur), steer: clamp(c.turn, -0.3, 0.3) });
            else if (!c.taken) ride(c.h, c.phase);
            else {
                if (c.cur > 0.18) stride(c.h, c.phase * 3.52, c.cur);
                else pose(c.h, 'idle', t, c.sex, c.who >>> 0);
                if (!c.fall) notice(c, player, dt, t);
            }
            reactions.pose(c);
            crowd.write(c.h);
            crowd.show(c.h, distance, casts);
            if (c.taken || c.fall) treadCrowd(c, distance);
            if (c.taken) continue;
            const place = c.fall ? fallenBike(c, m, v, one) : m.compose(o.position, q.setFromAxisAngle(up, o.rotation.y), one);
            if (c.ev) {
                const mesh = evs.get(c.ev);
                mesh.setMatrixAt(mesh.count, place);
                mesh.setColorAt(mesh.count, c.color);
                mesh.geometry.attributes.aCrew.setXYZW(mesh.count++, 0.5, 0, 0, 1);
                if (distance < 32) treadBike(m, MOTOS[CAR_KINDS[c.ev]]);
                continue;
            }
            bikes.setMatrixAt(nb, place);
            if (distance < 32) treadBike(m);
            bikes.setColorAt(nb++, c.color);
        }
        crossStreet(t, dt, ctx, maxDist);
        rideBoards(t, dt);
        gear.begin();
        runOusted(t, dt, player);
        gear.end();
        runGang(t, dt, player);
        fallen.update(dt, player?.x ?? fx, player?.z ?? 0, maxDist, (p) => loose(p, t, dt));
        shade.needsUpdate = feet.instanceMatrix.needsUpdate = feet.count > 0;
        feet.visible = feet.count > 0;
        for (const mesh of evs.values()) {
            mesh.visible = mesh.count > 0;
            if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = mesh.geometry.attributes.aCrew.needsUpdate = true;
        }
        bikes.count = nb;
        bikes.visible = nb > 0;
        bikes.instanceMatrix.needsUpdate = bikes.instanceColor.needsUpdate = true;
        crowd.end();
        games.end();

        // ---------- aves: presas ao mundo num anel de 2R em volta do foco ----------
        uBird.value = t;
        for (let i = 0; i < birdList.length; i++) {
            const b = birdList[i];
            const a = t * b.w + b.ph;
            const cx = fx - R + mod(b.x - (fx - R), span);
            const x = cx + Math.cos(a) * b.r;
            const z = warpZ(cx, b.zc) + Math.sin(a) * b.r * 0.7;
            // Gaivotas baixas ganham altura perto de gente ou ao ouvir a buzina.
            // O mergulho de volta é mais lento. Os urubus continuam planando alto.
            if (!b.vulture && b.h < LAND_Y + 13) {
                const near = player ? clamp(1 - ((x - px) ** 2 + (z - player.z) ** 2) / 180) : 0;
                const lift = Math.max(near, heard(x, z, 0.8));
                b.climb = damp(b.climb, lift * 4.5 - b.rise * 0.48, 4, dt);
                b.rise += b.climb * dt;
            }
            const y = b.h + Math.sin(a * 2.3 + b.ph) * 2.2 + b.rise;
            const pitch = -Math.atan2(b.climb + 5.06 * b.w * Math.cos(a * 2.3 + b.ph), b.r * Math.abs(b.w));
            e.set(pitch, -a + (b.w > 0 ? 0 : Math.PI), (b.w > 0 ? -1 : 1) * 0.28, 'YXZ');
            q.setFromEuler(e);
            m.compose(v.set(x, y, z), q, s.setScalar(b.scale));
            birdMesh.setMatrixAt(i, m);
        }
        birdMesh.instanceMatrix.needsUpdate = true;
    }

    return {
        /** Último bando que levantou voo, { x, z }; quem toca o som o consome. */
        takeFlutter() { const f = flutter; flutter = null; return f; },
        root, update, ready, cast, stats, radius: R, walkers, spots, cyclists, crossers, bodies, honk,
        impact(x, z, speed) { impacto(reactions, x, z, speed); },
        trackOfficers(list) { officers = list; },
        fallen,
        /** Uma partida pode repor o carrinho no mesmo setor. Na próxima atualização,
         * refaz os balcões pela lista restaurada e solta as vagas presas em fugas antigas. */
        restoreVendors() {
            // Uma partida anterior também pode restaurar endereços já fora da janela.
            lost.clear();
            fallen.clear();
            lines = new WeakMap();
            for (let i = 0; i < used; i++) {
                const p = spots[i];
                if (!p.cart && !p.kiosk && !p.counter && !p.queue && !p.flee?.vendor && !p.fall?.dead) continue;
                if (p.flee?.foe) brawl.drop(p, 'foge');
                reactions.active.delete(p);
                p.cart = p.kiosk = p.counter = p.queue = p.line = p.flee = p.fall = p.alarm = p.aimFear = p.threat = p.stagger = null;
                p.gone = true;
            }
            cell = NaN;
        },
        /** Ambulantes ao alcance da conversa, no formato de `comercio.js`. */
        *hawkers() {
            if (night > DUSK) return;
            for (const w of walkers) {
                const shop = hawkerShop(w);
                if (shop) yield shop;
            }
        },
        forEachTarget: reactions.forEachTarget.bind(reactions),
        hasTarget: p => p.targetFrame === reactions.frame,
        hit: reactions.hit.bind(reactions),
        pointed: reactions.pointed.bind(reactions),
        startle: reactions.startle.bind(reactions),
        gunfire, panic, eject, engage, scare, rally, disband,
        setBrawl(b) { brawl = b; },
        forEachBody: reactions.forEachBody.bind(reactions),
        forEachDown: reactions.forEachDown.bind(reactions),
        /** Crianças e personagens de missão nunca são feridos. */
        spared: (p) => !!p.child || p === passenger || KIDS.includes(p.kind),
        nearBike: reactions.nearBike.bind(reactions),
        takeBike: reactions.takeBike.bind(reactions),
        /** Alguém ocupa o lugar em (x, z)? */
        taken(x, z) {
            for (let i = 0; i < used; i++) if (Math.hypot(spots[i].x - x, spots[i].z - z) < 0.45 && !absent(spots[i])) return true;
            return false;
        },
        setNight(k) {
            if ((night > DUSK) !== (k > DUSK)) cell = NaN;
            night = k;
        },
        count: walkers.length + spots.length + cyclists.length + dogs.length
    };
}
