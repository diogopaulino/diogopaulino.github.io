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
 *   45 % andando · até 95 % parados (bancos, quiosques, areia, mar, jogos e rodas; 55 % no baixo)
 *   ciclistas = quality.cyclists · 2(R + 80) / 694                 (14 · 9 · 4)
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
 *   - mão brasileira no calçadão (+z indo para leste) e ninguém atravessa o visitante — abre
 *     ~0,9 m de lado e reduz o passo
 *       v = v_cruzeiro · clamp((distância − 0,6) / 2,5, 0,25, 1);
 *   - futevôlei: quatro por rede, passe de 1,35 s com arco de 2,6 m; frescobol: dupla a 7 m,
 *     batida de 0,75 s com arco de 0,7 m.  y(f) = y₀ + 4 · arco · f · (1 − f), 0 ≤ f ≤ 1;
 *   - ciclistas freiam para o visitante na ciclovia: v = v_cruzeiro · clamp((vão − 1,5) / 6, 0, 1);
 *   - gente: 17 avatares; cada pessoa sorteia altura (92–102 % da do avatar; crianças
 *     80–100 %), compleição (95–107 %) e o giro de matiz das cores frias da roupa (±0,8 rad);
 *   - cães: 1 a cada ~5 pedestres (teto 18 · 11 · 4), dez raças em rodízio, 0,7–1 m à frente do dono, do lado de fora;
 *     a guia é uma parábola de 4 trechos entre a mão e a coleira;
 *   - à noite a areia e o mar esvaziam (quem toma sol ou banho some com night > 0,6);
 *   - alcance: ao nível da rua a pessoa some depois de ~140 m (< 5 px), mais longe em voo;
 *   - aves: um único InstancedMesh; a batida de asa é feita no vertex shader
 *       y += |aWing| · sin(t·f + fase) · amplitude   (urubus planam: amplitude ≈ 0).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pose, ride, stride, takeOf } from './people.js';
import { clipOf, loadMotion, motionReady, play } from './motion.js';
import { Crowd } from './crowd.js';
import { loadAvatar, loadAvatarIndex, addCrowdKind, crowdHeight } from './avatars.js';
import { dogRig, dogStride, poseDog } from './dogs.js';
import { seeded, damp } from '../../shared/gfx/core.js';
import {
    ZONES, CANALS, LAND_Y, PLATFORMS, WALK, WALK_WEST, WALK_EAST, FOOTBRIDGE_Z,
    groundY, seaDepth, shoreline, warpZ, warpSlope, bandScale, hasSand, gardenKind
} from './config.js';
import { gardenPathA, gardenPathB, twoPaths } from './terrain.js';
import { P } from './props.js';


// A bicicleta do visitante anima ambas as rodas no mesmo lote. Para os
// demais ciclistas fundimos as rodas ao quadro de cada instância.
export function wheelGeometry(detail = false) {
    const tire = new THREE.TorusGeometry(0.33, 0.028, detail ? 9 : 6, detail ? 36 : 20);
    const rim = new THREE.TorusGeometry(0.3, 0.012, 4, detail ? 32 : 16);
    const parts = [
        P.geo(tire.rotateY(Math.PI / 2), 0x1d1f23),
        P.geo(rim.rotateY(Math.PI / 2), 0xb8bcc0)
    ];
    const pairs = detail ? 10 : 6;
    for (let s = 0; s < pairs; s++) {
        parts.push(P.box(0.005, 0.6, 0.005, 0, 0, 0, 0xb8bcc0, 0, s * Math.PI / pairs));
    }
    if (detail) {
        parts.push(P.cyl(0.028, 0.028, 0.11, 0, 0, 0, 0x94989d, 12, 0, Math.PI / 2));
        for (const side of [-1, 1]) {
            parts.push(P.box(0.009, 0.085, 0.022, 0, side * 0.238, 0, 0xf7a638));
        }
    }
    return P.merge(parts);
}

export function bikeGeometry(rolling = false, frameColor = 0xffffff) {
    const D = 0x1d1f23;
    const parts = [];
    if (rolling) {
        // Cubo, corrente e refletor traseiro. Apenas o quadro recebe a tinta.
        parts.push(P.cyl(0.06, 0.06, 0.018, 0.055, 0.36, -0.53, 0x65696c, 12, 0, Math.PI / 2));
        for (const side of [-1, 1]) {
            parts.push(P.tube([[0.055, 0.36 + side * 0.06, -0.53], [0.055, 0.34 + side * 0.09, -0.06]], 0.006, D));
            parts.push(P.box(0.12, 0.033, 0.033, side * 0.2, 1.02, 0.33, D));
        }
        parts.push(P.box(0.08, 0.045, 0.025, 0, 0.912, -0.265, 0xbc1e11));
    } else {
        const wheel = wheelGeometry();
        parts.push(wheel.clone().translate(0, 0.36, -0.53), wheel.translate(0, 0.36, 0.53));
    }
    const F = frameColor;
    parts.push(P.tube([[0, 0.36, -0.53], [0, 0.78, -0.2]], 0.018, F), P.tube([[0, 0.78, -0.2], [0, 0.84, 0.36]], 0.02, F));
    parts.push(P.tube([[0, 0.36, -0.53], [0, 0.34, -0.06], [0, 0.84, 0.36]], 0.02, F), P.tube([[0, 0.34, -0.06], [0, 0.78, -0.2], [0, 0.96, -0.24]], 0.018, F));
    parts.push(P.tube([[0, 0.36, 0.53], [0, 0.86, 0.37], [0, 1.02, 0.33]], 0.018, 0xb8bcc0));
    parts.push(P.box(0.5, 0.025, 0.025, 0, 1.02, 0.33, D), P.box(0.13, 0.04, 0.26, 0, 0.98, -0.25, D));
    parts.push(P.cyl(0.09, 0.09, 0.02, rolling ? 0.055 : 0, 0.34, -0.06, 0xb8bcc0, 10, 0, Math.PI / 2));
    return P.merge(parts);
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
const STREET = ['h1', 'h2', 'h3', 'h4', 'h7', 'm1', 'm2', 'm3', 'm4', 'm7', 'h1', 'm1', 'h2', 'm2', 'h3', 'm4', 'h6', 'm6'];
const SEATED = ['h1', 'h2', 'h3', 'h4', 'h7', 'm1', 'm2', 'm3', 'm4', 'h6', 'm6'];   // sem a saia da m7
const SPORT = ['h6', 'm6', 'h6', 'm6', 'h2', 'm3'];
const BEACH = ['h5', 'm5', 'h5', 'm5', 'h5', 'm5', 'h6', 'm6', 'c1', 'c2', 'c3'];
const SUN = ['h5', 'm5'];
const KIDS = ['c1', 'c2', 'c3'];
// aparelhos modestos carregam só nove avatares (menos memória e menos lotes)
const LITE = new Set(['h1', 'h3', 'h5', 'h6', 'm1', 'm2', 'm5', 'm6', 'c1']);
// ocupação dos lugares dos setores e da areia (fração dos lugares com alguém)
const P_BENCH = 0.3;
const P_SEAT = 0.3;
const P_CHAIR = 0.5;
const P_TOWEL = 0.45;
const BEACH_CELL = 9;        // m: uma chance de alguém em pé na areia e outra de banhista
const P_STAND = 0.34;
const P_BATH = 0.3;
const TALK_CELL = 46;        // m: uma chance de roda de conversa
const P_TALK = 0.55;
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
    const nSpot = Math.round(total * (low ? 0.55 : 0.95));
    const nBike = Math.max(2, Math.round((quality.cyclists * 2 * RC) / OLD_LENGTH));
    const nDog = Math.min(low ? 4 : quality.id === 'medium' ? 11 : 18, Math.floor(nWalk / 5));
    const crowd = new Crowd(nWalk + nSpot + nBike + nDog, low);
    root.add(crowd.root);
    const HAND_R = crowd.joints.findIndex((j) => j.bone.name === 'handR');
    const HAND_L = crowd.joints.findIndex((j) => j.bone.name === 'handL');

    // ---------- elenco: os avatares chegam em paralelo, sem segurar a entrada ----------
    const cast = new Map();      // id → avatar (com .info do index.json)
    const rigs = new Map();      // raça → esqueleto do cão
    const stats = { ms: 0, bytes: 0, avatars: 0, dogs: 0 };
    const pick = (list) => (low ? list.filter((id) => LITE.has(id)) : list);
    const ROSTER = { street: pick(STREET), seated: pick(SEATED), sport: pick(SPORT), beach: pick(BEACH), sun: pick(SUN), kids: pick(KIDS) };
    // de perto (< 7 m) o nível alto mostra a malha original; os outros ficam em dois níveis
    const lods = quality.id === 'high' ? [0, 1, 2] : [1, 2];
    const t0 = performance.now();
    loadMotion();
    const ready = loadAvatarIndex(new URL('../assets/gente/index.json', import.meta.url).href).then((list) => {
        const wanted = new Set(Object.values(ROSTER).flat());
        return Promise.all(list.filter((it) => wanted.has(it.id)).map(async (it) => {
            const avatar = await loadAvatar(it.url, { normalMap: false });
            avatar.info = it;
            addCrowdKind(crowd, it.id, avatar, lods);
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
            addCrowdKind(crowd, breed, avatar, lods);
            rigs.set(breed, dogRig(avatar.meta));
            stats.dogs++;
        }).catch((error) => console.warn('Vida: cão indisponível.', error));
    }

    const _look = { kind: '', height: 0, build: 1, tint: [1, 0, 1] };
    /** Decide quem é pelo endereço; a roupa só entra quando o avatar chega (`dress`). */
    function identify(p, who, roster) {
        p.kind = roster[Math.floor(hash(who, 1) * roster.length)];
        p.who = who;
        p.ready = false;
    }
    function dress(p) {
        const avatar = cast.get(p.kind);
        if (!avatar) return false;
        const r = hash(p.who, 2);
        const hue = (hash(p.who, 4) - 0.5) * 1.6;
        _look.kind = p.kind;
        _look.height = crowdHeight(avatar, avatar.info.alturaReal * (avatar.info.faixa === 'criança' ? 0.8 + 0.2 * r : 0.92 + 0.1 * r));
        _look.build = 0.95 + 0.12 * hash(p.who, 3);
        _look.tint[0] = Math.cos(hue);
        _look.tint[1] = Math.sin(hue);
        _look.tint[2] = 0.84 + 0.2 * hash(p.who, 5);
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
        if (!w.mate) w.speed = w.take.speed * w.scale * (0.94 + 0.12 * hash(w.who, 7));
    }
    /** Passo da tomada na velocidade atual; ao frear a passada encurta e o corpo volta ao repouso. */
    function step(w, dt, t) {
        const r = w.cur / (w.take.speed * w.scale);
        const short = Math.min(1, r);
        w.phase += (w.cur * dt) / (w.take.ciclo * w.scale * (0.5 + 0.5 * short) * Math.max(1, r) ** 0.5);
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
    const garden = (x) => gardenKind(x) === 0;
    const cityZ = (ZONES.cityWalk[0] + ZONES.cityWalk[1]) / 2;
    // dir 0 = sentido sorteado; w = peso no sorteio; run = serve a quem corre; beach = some à noite
    const LANES = [
        { z: () => -1.6, w: 5, dir: 1, run: true, ok: always, spread: 0.8 },
        { z: () => 1.3, w: 5, dir: -1, run: true, ok: always, spread: 0.8 },
        { z: () => ZONES.promenade[0] + 3, w: 4, dir: 0, run: true, ok: garden, spread: 1.5 },
        { z: (x) => viaBridge(x, gardenPathA(x)), w: 3, dir: 0, ok: garden, spread: 0.45 },
        { z: (x) => viaBridge(x, gardenPathB(x)), w: 2, dir: 0, ok: (x) => garden(x) && twoPaths(x), spread: 0.45 },
        { z: (x) => shoreline(x) - 3.5, w: 3, dir: 0, run: true, ok: beachOk, spread: 1.6, beach: true },
        { z: () => cityZ, w: 3, dir: 0, ok: always, spread: 0.9 }
    ];
    const bag = LANES.flatMap((lane) => Array(lane.w).fill(lane));

    const walkers = [];
    for (let i = 0; i < nWalk; i++) {
        const prev = walkers[i - 1];
        // um em cada três anda acompanhado: copia trilho, sentido e passo de quem veio antes
        const mate = prev && !prev.mate && (i % 4 === 1 || i % 7 === 3) ? prev : null;
        const lane = mate ? mate.lane : rnd.pick(bag);
        const run = mate ? mate.run : !!lane.run && rnd() < 0.2;
        const w = {
            h: crowd.add(), id: i, gen: 0, lane, run, mate, dog: null,
            child: !!mate && !run && rnd() < 0.35,
            dir: mate ? mate.dir : lane.dir || rnd.sign(),
            speed: mate ? mate.speed : run ? 2.6 + rnd() * 1.3 : 1.0 + rnd() * 0.45,
            x: mate ? mate.x + 0.2 : rnd() * span,
            off: mate ? mate.off + (mate.off > 0 ? -0.95 : 0.95) : (rnd() - 0.5) * 2 * lane.spread,
            cur: 0, phase: rnd() * 6.28, dodge: 0, zc: 0, yaw: 0, lx: 0, lz: 0, seen: false,
            kind: '', who: 0, ready: false, scale: 1
        };
        w.cur = w.speed;
        walkers.push(w);
    }
    const renew = (w) => {
        w.gen++;
        identify(w, w.id * 131 + w.gen, w.child ? ROSTER.kids : w.run ? ROSTER.sport : w.lane.beach ? ROSTER.beach : ROSTER.street);
        w.seen = false;
        w.take = null;
    };
    walkers.forEach(renew);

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
    const spots = Array.from({ length: nSpot }, () => ({
        h: crowd.add(), x: 0, y: 0, z: 0, zc: 0, ry: 0, mode: 'idle', t0: 0, lift: 0, seated: false, day: false, water: false,
        kind: '', who: 0, ready: false, scale: 1
    }));
    let used = 0;
    function place(roster, who, mode, x, y, zc, ry, lift, seated, day, water) {
        if (used >= spots.length) return;
        const s = spots[used++];
        s.x = x;
        s.y = y;
        s.zc = zc;
        s.z = warpZ(x, zc);
        s.ry = ry;
        s.mode = mode;
        s.lift = lift;
        s.seated = seated;
        s.day = day;
        s.water = water;
        s.t0 = hash(who, 9) * 40;
        identify(s, who, roster);
    }
    // celular na palma de quem lê mensagem ou fala
    const phones = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.145, 0.009), new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.25, metalness: 0.4 }), 16);
    phones.frustumCulled = false;
    phones.count = 0;
    root.add(phones);
    const grip = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.35, Math.PI / 2, 0)).setPosition(0.03, -0.1, 0.035);

    // ---------- bolas em jogo (futevôlei e frescobol) ----------
    const MAX_BALLS = 24;
    const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.6 }), MAX_BALLS);
    balls.setColorAt(0, new THREE.Color());
    balls.frustumCulled = false;
    balls.castShadow = false;
    balls.count = 0;
    root.add(balls);
    const rallies = [];
    /** Bola que visita os pontos de `team` em roda: arco de `rise` m, `beat` s por passe. */
    function rally(team, rise, beat, r, color) {
        if (rallies.length < MAX_BALLS) rallies.push({ team, rise, beat, r, color: new THREE.Color(color) });
    }
    function playBalls(t) {
        balls.visible = night < 0.6 && rallies.length > 0;
        if (!balls.visible) return;
        balls.count = rallies.length;
        rallies.forEach(({ team, rise, beat, r, color }, i) => {
            const u = t / beat + i * 0.37;
            const k = Math.floor(u);
            const f = u - k;
            const a = team[k % team.length];
            const b = team[(k + 1) % team.length];
            m.makeScale(r, r, r).setPosition(a[0] + (b[0] - a[0]) * f, 1.25 + a[1] + (b[1] - a[1]) * f + 4 * rise * f * (1 - f), a[2] + (b[2] - a[2]) * f);
            balls.setMatrixAt(i, m);
            balls.setColorAt(i, color);
        });
        balls.instanceMatrix.needsUpdate = balls.instanceColor.needsUpdate = true;
    }
    const STAND = ['hips', 'phone', 'idle', 'talk'];
    const BATHE = ['idle', 'wave', 'hips', 'idle'];
    const CHAT = ['talk', 'hips', 'idle', 'phone'];
    /** Refaz a lista de quem está parado a até `R` do foco, de dentro para fora. */
    function settle(fx, sectors) {
        used = 0;
        rallies.length = 0;
        for (let pass = 0; pass < 2; pass++) {
            const near = pass === 0 ? 0 : 110;
            const far = pass === 0 ? 110 : R;
            const within = (x) => {
                const d = Math.abs(x - fx);
                return d >= near && d < far;
            };
            for (const sector of sectors) {
                const { benches, seats, chairs, towels, courts } = sector.props;
                for (const b of benches || []) {
                    const who = address(b.x, b.z);
                    if (!within(b.x) || hash(who, 20) >= P_BENCH) continue;
                    const side = hash(who, 21) < 0.5 ? -1 : 1;
                    place(ROSTER.seated, who, hash(who, 22) < 0.4 ? 'cross' : 'sit', b.x + side * 0.42, b.y, b.z - 0.06, b.ry || 0, 0.56, true, false, false);
                    if (hash(who, 23) < 0.4) place(ROSTER.seated, who + 1, 'sit', b.x - side * 0.36, b.y, b.z - 0.06, (b.ry || 0) + side * 0.25, 0.56, true, false, false);
                }
                for (const c of seats || []) {
                    const who = address(c.x, c.z);
                    if (!within(c.x) || hash(who, 24) >= P_SEAT) continue;
                    place(ROSTER.seated, who, hash(who, 25) < 0.45 ? 'drink' : 'sit', c.x, LAND_Y, c.z, c.ry || 0, 0.53, true, false, false);
                }
                for (const c of chairs || []) {
                    const who = address(c.x, c.z);
                    if (!within(c.x) || hash(who, 26) >= P_CHAIR) continue;
                    place(ROSTER.sun, who, 'lounge', c.x, c.y, c.z - 0.05, c.ry || 0, 0.36, true, true, false);
                }
                for (const c of towels || []) {
                    const who = address(c.x, c.z);
                    if (!within(c.x) || hash(who, 27) >= P_TOWEL) continue;
                    place(ROSTER.sun, who, 'lie', c.x, c.y + 0.03, c.z, (c.ry || 0) + Math.PI, 0, false, true, false);
                }
                for (const c of courts || []) {
                    if (!within(c.x)) continue;
                    const who = address(c.x, c.z);
                    const team = [];
                    for (const [dx, dz] of [[-3.2, -2], [3.4, 1.8], [-5.8, 2.2], [5.6, -2.1]]) {
                        const zc = c.z + dz / Math.max(0.35, bandScale(c.x, c.z));
                        place(ROSTER.beach, who + team.length + 1, 'play', c.x + dx, groundY(c.x + dx, zc), zc, dx < 0 ? Math.PI / 2 : -Math.PI / 2, 0, false, true, false);
                        team.push([c.x + dx, groundY(c.x + dx, zc), warpZ(c.x + dx, zc)]);
                    }
                    rally(team, 2.6, 1.35, 0.11, 0xf2d23c);
                }
            }
            for (let k = Math.ceil((fx - far) / BEACH_CELL); k * BEACH_CELL < fx + far; k++) {
                const x = k * BEACH_CELL + (hash(k, 30) - 0.5) * 7;
                if (!within(x) || !beachOk(x)) continue;
                if (hash(k, 31) < P_STAND) {
                    const zc = 58 + hash(k, 32) * (shoreline(x) - 66);
                    place(ROSTER.beach, k * 4 + 1, STAND[Math.floor(hash(k, 33) * 4)], x, groundY(x, zc), zc, hash(k, 34) * 6.28, 0, false, true, false);
                }
                if (hash(k, 35) < P_BATH) {
                    const xb = x + 3;
                    const zc = shoreline(xb) + 5 + hash(k, 36) * 16;
                    place(ROSTER.beach, k * 4 + 2, BATHE[Math.floor(hash(k, 37) * 4)], xb, groundY(xb, zc), zc, (hash(k, 38) - 0.5) * 2.4, 0, false, true, true);
                }
            }
            // frescobol na areia molhada: uma dupla a cada ~70 m, bola de um lado para o outro
            for (let k = Math.ceil((fx - far) / 70); k * 70 < fx + far; k++) {
                const x = k * 70 + hash(k, 60) * 40;
                if (!within(x) || !beachOk(x) || !beachOk(x + 7) || hash(k, 61) > 0.62) continue;
                const zc = shoreline(x) - 7 - hash(k, 62) * 9;
                const pair = [];
                for (const dx of [0, 7]) {
                    place(ROSTER.beach, k * 4 + 7001 + dx, 'play', x + dx, groundY(x + dx, zc), zc, dx ? -Math.PI / 2 : Math.PI / 2, 0, false, true, false);
                    pair.push([x + dx, groundY(x + dx, zc), warpZ(x + dx, zc)]);
                }
                rally(pair, 0.7, 0.75, 0.035, 0x1c2a3c);
            }
            for (let k = Math.ceil((fx - far) / TALK_CELL); k * TALK_CELL < fx + far; k++) {
                const x = k * TALK_CELL + hash(k, 40) * 30;
                if (!within(x) || hash(k, 41) >= P_TALK || canalAt(x, 6) || x < WALK_WEST + 8 || x > WALK_EAST - 8) continue;
                const onWalk = hash(k, 42) < 0.4 || !garden(x);
                const zc = onWalk ? (hash(k, 43) < 0.5 ? -2.2 : 2.1) : ZONES.promenade[0] + 1.6 + hash(k, 43) * 2.4;
                const n = 2 + Math.floor(hash(k, 44) * 2);
                const turn = hash(k, 45) * 6.28;
                for (let j = 0; j < n; j++) {
                    const a = turn + (j / n) * Math.PI * 2;
                    place(ROSTER.seated, k * 8 + j + 4096, CHAT[Math.floor(hash(k * 8 + j, 46) * 4)],
                        x + Math.cos(a) * 0.62, groundY(x, zc), zc + Math.sin(a) * 0.62, Math.atan2(-Math.cos(a), -Math.sin(a)), 0, false, false, false);
                }
            }
        }
    }

    // ---------- ciclistas ----------
    const bikeMid = (ZONES.bike[0] + ZONES.bike[1]) / 2;
    const bikes = new THREE.InstancedMesh(bikeGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5 }), nBike);
    bikes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nBike * 3), 3);
    bikes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bikes.instanceColor.setUsage(THREE.DynamicDrawUsage);
    bikes.castShadow = true;
    bikes.frustumCulled = false;
    bikes.count = 0;
    root.add(bikes);
    const cyclists = [];
    for (let i = 0; i < nBike; i++) {
        const dir = i % 2 ? 1 : -1;
        const c = {
            h: crowd.add(), x: rnd() * 2 * RC, dir, zc: bikeMid + dir * 0.7, speed: 4.6 + rnd() * 2.6, cur: 0, phase: rnd() * 6.28,
            color: new THREE.Color(rnd.pick([0xd8283a, 0x1f6fb8, 0xf2c230, 0x15171a, 0x22aa88, 0xf4f1ea])),
            kind: '', who: 0, ready: false, scale: 1, gen: 0
        };
        c.cur = c.speed;
        identify(c, 9000 + i, i % 3 ? ROSTER.sport : ROSTER.street);
        cyclists.push(c);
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
            w: (vulture ? 0.12 : 0.3 + rnd() * 0.25) * rnd.sign(), ph: rnd() * 6.28, scale: vulture ? 2.3 : 1.25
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
    let night = 0;
    let cell = NaN;
    let census = '';
    let checked = -1;
    let spread = 1;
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
            const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - depth * depth));
            if (off > depth * spread + 2.5) return -1;
        }
        return Math.sqrt(d2);
    }

    function update(t, dt, ctx) {
        const { camera, player, ocean, world } = ctx;
        const fx = ctx.focus.x;
        cam.copy(camera.position);
        camera.getWorldDirection(fwd);
        spread = Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, camera.aspect) * 1.2;
        // Fora do campo só importa quem ainda projeta sombra no quadro. Uma pessoa a mais de
        // 140 m tem menos de 5 px; em voo o alcance cresce com a altura.
        const maxDist = Math.min(R, (low ? 105 : 140) + Math.max(0, Math.min(75, (cam.y - 12) * 1.4)));
        maxD2 = maxDist * maxDist;
        shadowD2 = (low ? 14 : 24) ** 2;
        const pcz = player ? player.cz ?? player.z : 1e9;
        const px = player ? player.x : 1e9;

        // quem está parado: revisão a cada 30 m de foco ou quando os setores em volta mudam
        const here = Math.floor(fx / SETTLE);
        if (here !== cell || t - checked > 1 || t < checked) {
            checked = t;
            const sectors = world.sectors.around(fx, Math.ceil(R / 176));
            let now = '';
            for (const sector of sectors) now += sector.index + ',';
            if (here !== cell || now !== census) {
                cell = here;
                census = now;
                settle(fx, sectors);
            }
        }

        crowd.begin();
        leashCount = 0;
        let phoneCount = 0;

        // ---------- pedestres e corredores ----------
        for (let i = 0; i < walkers.length; i++) {
            const w = walkers[i];
            let brake = 1;
            let aside = 0;
            if (Math.abs(w.x - px) < 5) {
                const ahead = (px - w.x) * w.dir;
                const lateral = w.zc - pcz;
                if (ahead > -0.5 && ahead < 4 && Math.abs(lateral) < 1.1) {
                    brake = Math.min(1, Math.max(0.25, (ahead - 0.6) / 2.5));
                    aside = lateral >= 0 ? 0.9 : -0.9;
                }
            }
            w.dodge = damp(w.dodge, aside, 4, dt);
            w.cur = w.mate ? w.mate.cur : damp(w.cur, w.speed * brake, 5, dt);
            w.x += w.dir * w.cur * dt;
            if (w.x > fx + R || w.x < fx - R) {
                w.x = fx - R + mod(w.x - (fx - R), span);
                renew(w);
            }
            if (!w.take && motionReady() && w.ready) gait(w);
            if (Math.abs(w.x - cam.x) > maxDist || (!w.ready && !dress(w))
                || w.x < WALK_WEST + 6 || w.x > WALK_EAST - 6 || !w.lane.ok(w.x) || (w.lane.beach && night > 0.6)) {
                w.seen = false;
                continue;
            }
            const zc = w.lane.z(w.x) + w.off + w.dodge;
            const z = warpZ(w.x, zc);
            w.zc = zc;
            if (w.seen) {
                const dx = w.x - w.lx;
                const dz = z - w.lz;
                if (dx * dx + dz * dz > 1e-8) {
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
            const distance = sight(o.position);
            if (distance < 0) continue;
            if (w.take) step(w, dt, t);
            else {
                w.phase += (w.cur * dt) / ((w.run ? WALK.cycleRun : WALK.cycleWalk) * w.scale);
                stride(w.h, w.phase * Math.PI * 2, w.cur);
            }
            if (w.dog) {
                // o braço da guia vai meio dobrado à frente
                const right = w.dog.side * w.dir > 0;
                (right ? w.h.bones.armR : w.h.bones.armL).rotation.x = -0.3;
                (right ? w.h.bones.foreR : w.h.bones.foreL).rotation.x = -0.5;
            }
            crowd.write(w.h);
            crowd.show(w.h, distance, casts);
            if (w.dog) walkDog(w, t, dt, distance, casts);
        }
        leashGeo.setDrawRange(0, leashCount * 8);
        leashGeo.attributes.position.needsUpdate = leashCount > 0;
        leashes.visible = leashCount > 0;

        // ---------- parados ----------
        for (let i = 0; i < used; i++) {
            const p = spots[i];
            if ((p.day && night > 0.6) || Math.abs(p.x - cam.x) > maxDist || (!p.ready && !dress(p))) continue;
            const o = p.h.object;
            let y = p.y + (p.seated ? p.lift - 0.52 * p.scale : 0);
            if (p.water) y = Math.max(y, ocean.surfaceAt(p.x, p.z, t, seaDepth(p.zc, p.x)) - 1.05 * p.scale);
            o.position.set(p.x, y, p.z);
            o.rotation.y = p.ry;
            const distance = sight(o.position);
            if (distance < 0) continue;
            pose(p.h, p.mode, t + p.t0, p.sex, p.who >>> 0);
            crowd.write(p.h);
            crowd.show(p.h, distance, casts);
            if (p.mode === 'phone' && phoneCount < phones.instanceMatrix.count && distance < 40 && takeOf('phone', p.sex, p.who >>> 0)) {
                phones.setMatrixAt(phoneCount++, m.multiplyMatrices(crowd.joints[HAND_R].world, grip));
            }
        }
        phones.count = phoneCount;
        phones.visible = phoneCount > 0;
        phones.instanceMatrix.needsUpdate = phoneCount > 0;

        // ---------- ciclistas ----------
        let nb = 0;
        const riding = !player?.onCourse;
        for (let i = 0; i < cyclists.length; i++) {
            const c = cyclists[i];
            let target = c.speed;
            if (Math.abs(pcz - c.zc) < 0.9) {
                const gap = (px - c.x) * c.dir;
                if (gap > 0 && gap < 9) target *= Math.min(1, Math.max(0, (gap - 1.5) / 6));
            }
            c.cur = damp(c.cur, target, target < c.cur ? 4 : 1, dt);
            c.x += c.dir * c.cur * dt;
            if (c.x > fx + RC || c.x < fx - RC) {
                c.x = fx - RC + mod(c.x - (fx - RC), 2 * RC);
                identify(c, 9000 + i + 97 * ++c.gen, i % 3 ? ROSTER.sport : ROSTER.street);
            }
            c.phase += c.cur * dt * 1.197;
            if (!riding || Math.abs(c.x - cam.x) > maxDist || (!c.ready && !dress(c))
                || c.x < WALK_WEST + 30 || c.x > WALK_EAST - 30 || bandScale(c.x, c.zc) < 0.35) continue;
            const o = c.h.object;
            o.position.set(c.x, groundY(c.x, c.zc), warpZ(c.x, c.zc));
            o.rotation.y = Math.atan2(c.dir, c.dir * warpSlope(c.x, c.zc));
            const distance = sight(o.position);
            if (distance < 0) continue;
            ride(c.h, c.phase);
            crowd.write(c.h);
            crowd.show(c.h, distance, casts);
            bikes.setMatrixAt(nb, m.compose(o.position, q.setFromAxisAngle(up, o.rotation.y), one));
            bikes.setColorAt(nb++, c.color);
        }
        bikes.count = nb;
        bikes.visible = nb > 0;
        bikes.instanceMatrix.needsUpdate = bikes.instanceColor.needsUpdate = true;
        crowd.end();
        playBalls(t);

        // ---------- aves: presas ao mundo num anel de 2R em volta do foco ----------
        uBird.value = t;
        for (let i = 0; i < birdList.length; i++) {
            const b = birdList[i];
            const a = t * b.w + b.ph;
            const cx = fx - R + mod(b.x - (fx - R), span);
            const x = cx + Math.cos(a) * b.r;
            const z = warpZ(cx, b.zc) + Math.sin(a) * b.r * 0.7;
            const y = b.h + Math.sin(a * 2.3 + b.ph) * 2.2;
            e.set(0, -a + (b.w > 0 ? 0 : Math.PI), (b.w > 0 ? -1 : 1) * 0.28, 'XYZ');
            q.setFromEuler(e);
            m.compose(v.set(x, y, z), q, s.setScalar(b.scale));
            birdMesh.setMatrixAt(i, m);
        }
        birdMesh.instanceMatrix.needsUpdate = true;
    }

    return {
        root, update, ready, stats, radius: R, walkers, spots, cyclists,
        setNight(k) { night = k; },
        count: walkers.length + spots.length + cyclists.length + dogs.length
    };
}
