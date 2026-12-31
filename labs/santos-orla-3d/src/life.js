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
 *   45 % andando · até 95 % parados (bancos, quiosques, areia, mar, jogos e rodas; no baixo, 60 vagas)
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
 *   - à noite a areia e o mar esvaziam (quem toma sol ou banho some com night > 0,6);
 *   - alcance: ao nível da rua a pessoa some depois de ~140 m (< 5 px), mais longe em voo;
 *   - aves: um único InstancedMesh; a batida de asa é feita no vertex shader
 *       y += |aWing| · sin(t·f + fase) · amplitude   (urubus planam: amplitude ≈ 0).
 */
import * as THREE from 'three';
import { createActors, threat } from './atores.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pose, skate, stride, takeOf } from './people.js';
import { bikeGeometry, ride } from './bike.js';
import { clipOf, loadMotion, motionReady, play } from './motion.js';
import { Crowd } from './crowd.js';
import { loadAvatar, loadAvatarIndex, addCrowdKind, crowdHeight } from './avatars.js';
import { dogRig, dogStride, poseDog } from './dogs.js';
import { seeded, damp } from '../../shared/gfx/core.js';
import {
    ZONES, CANALS, LAND_Y, PLATFORMS, WALK, WALK_WEST, WALK_EAST, FOOTBRIDGE_Z,
    SECTOR, SECTOR_ORIGIN, ANGLERS, sectorOf, groundY, seaDepth, shoreline, warpZ, unwarpZ, warpSlope, bandScale, hasSand, gardenKind
} from './config.js';
import { gardenPathA, gardenPathB, twoPaths } from './terrain.js';
import { JUNCTIONS } from './signals.js';
import { SKATE_LINES, skateHole } from './emissario.js';
import { P } from './props.js';
import { KIOSK_BAY } from './kiosks.js';
import { DUSK } from './batch.js';
import { createGames } from './games.js';


/** Skate de 80 cm ao longo de x: shape com pontas erguidas, trucks e rodas; topo a 10,5 cm. */
function skateboardGeometry() {
    const g = new THREE.BoxGeometry(0.8, 0.012, 0.2, 14, 1, 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const end = Math.max(0, Math.abs(x) - 0.27) / 0.13;
        p.setY(i, p.getY(i) + 0.098 + end * end * 0.045);
        p.setZ(i, p.getZ(i) * Math.sqrt(Math.max(0.12, 1 - end * end * 0.8)));
    }
    g.computeVertexNormals();
    const parts = [P.geo(g, 0x23211f)];
    for (const x of [-0.2, 0.2]) {
        parts.push(P.box(0.05, 0.035, 0.1, x, 0.072, 0, 0x9aa0a3), P.box(0.02, 0.02, 0.2, x, 0.05, 0, 0x9aa0a3));
        for (const z of [-0.095, 0.095]) parts.push(P.geo(new THREE.CylinderGeometry(0.027, 0.027, 0.032, 14).rotateX(Math.PI / 2).translate(x, 0.028, z), 0xf1ede0));
    }
    return mergeGeometries(parts.map((q2) => q2.index ? q2.toNonIndexed() : q2));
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
const STREET = ['h1', 'h2', 'h3', 'h4', 'h7', 'm1', 'm2', 'm3', 'm4', 'm7', 'h1', 'm1', 'h2', 'm2', 'h3', 'm4', 'h6', 'm6'];
const SEATED = ['h1', 'h2', 'h3', 'h4', 'h7', 'm1', 'm2', 'm3', 'm4', 'h6', 'm6'];   // sem a saia da m7
const SPORT = ['h6', 'm6', 'h6', 'm6', 'h2', 'm3'];
const BEACH = ['h5', 'm5', 'h5', 'm5', 'h5', 'm5', 'h6', 'm6', 'c1', 'c2', 'c3'];
const SUN = ['h5', 'm5'];            // em roupa de banho: só eles entram na água
const PLAYERS = ['h5', 'm5', 'h5', 'm5', 'h6'];
const KIDS = ['c1', 'c2', 'c3'];
// aparelhos modestos carregam só nove avatares (menos memória e menos lotes)
const LITE = new Set(['h1', 'h3', 'h5', 'h6', 'm1', 'm2', 'm5', 'm6', 'c1']);
// personagens da história (historia.js): vêm também no nível leve
const STORY = ['m7', 'h4', 'h7', 'h2', 'm4'];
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
    const nSpot = low ? 60 : Math.round(total * (quality.id === 'medium' ? 1.2 : 0.95));
    const nBike = Math.max(2, Math.round((quality.cyclists * 2 * RC) / OLD_LENGTH));
    const nDog = Math.min(low ? 4 : quality.id === 'medium' ? 11 : 18, Math.floor(nWalk / 5));
    const nCross = low ? 4 : quality.id === 'medium' ? 9 : 14;
    const nSkate = low ? 2 : SKATE_LINES.length;
    const nActor = low ? 9 : quality.id === 'medium' ? 14 : 18;
    const crowd = new Crowd(nWalk + nSpot + nBike + nDog + nCross + nSkate + nActor, low);
    root.add(crowd.root);
    const HAND_R = crowd.joints.findIndex((j) => j.bone.name === 'handR');
    const FOOT_L = crowd.joints.findIndex((j) => j.bone.name === 'footL');
    const FOOT_R = crowd.joints.findIndex((j) => j.bone.name === 'footR');
    const HAND_L = crowd.joints.findIndex((j) => j.bone.name === 'handL');

    // ---------- elenco: os avatares chegam em paralelo, sem segurar a entrada ----------
    const cast = new Map();      // id → avatar (com .info do index.json)
    const rigs = new Map();      // raça → esqueleto do cão
    const stats = { ms: 0, bytes: 0, avatars: 0, dogs: 0 };
    const pick = (list) => (low ? list.filter((id) => LITE.has(id)) : list);
    const ROSTER = { street: pick(STREET), seated: pick(SEATED), sport: pick(SPORT), beach: pick(BEACH), sun: pick(SUN), players: pick(PLAYERS), kids: pick(KIDS) };
    // de perto (< 7 m) o nível alto mostra a malha original; os outros ficam em dois níveis
    const lods = quality.id === 'high' ? [0, 1, 2] : [1, 2];
    const t0 = performance.now();
    loadMotion();
    const ready = loadAvatarIndex(new URL('../assets/gente/index.json', import.meta.url).href).then((list) => {
        const wanted = new Set([...Object.values(ROSTER).flat(), ...STORY]);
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
        _look.tint[2] = 0.84 + 0.2 * hash(p.who, 5) + (p.uniform ? 4 : 0);
        crowd.dress(p.h, _look);
        p.scale = p.h.object.scale.y;
        p.sex = avatar.info.sexo;
        p.minor = avatar.info.faixa === 'criança';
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
        { z: (x) => shoreline(x) - 3.5, lo: ZONES.sandTop + 4, hi: 400, w: 3, dir: 0, run: true, ok: beachOk, spread: 1.6, beach: true },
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
            cur: 0, phase: rnd() * 6.28, dodge: 0, side: 0, sidestep: 0, zc: 0, yaw: 0, lx: 0, lz: 0, seen: false,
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
    function place(roster, who, mode, x, y, zc, ry, lift, seated, day, water, z = null) {
        group.people.push({ roster, who, mode, x, y, zc, ry, lift, seated, day, water, z });
    }
    function seat() {
        groups.sort((a, b) => a.d - b.d);
        const free = new Map();
        for (const s of spots.slice(0, used)) free.set(s.who, s);
        const taken = new Set();
        const list = [];
        const plans = [];
        for (const g of groups) {
            if (list.length + g.people.length > spots.length) continue;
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
        used = list.length;
        list.forEach((n, i) => {
            const s = bodies[i] || rest.pop();
            spots[i] = s;
            s.x = n.x;
            s.y = n.y;
            s.zc = n.zc;
            s.z = n.z ?? warpZ(n.x, n.zc);
            s.ry = n.ry;
            s.mode = n.mode;
            s.lift = n.lift;
            s.seated = n.seated;
            s.day = n.day;
            s.water = n.water;
            s.game = null;
            s.t0 = hash(n.who, 9) * 40;
            if (!bodies[i] || s.roster !== n.roster) identify(s, n.who, n.roster);
            s.roster = n.roster;
        });
        rest.forEach((s, i) => {
            s.game = null;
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

    // sombra de contato sob cada pé: o mapa de sombras não resolve os últimos centímetros e o corpo parecia flutuar
    const feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
        map: footShadowTexture(), transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8
    }), low ? 72 : 160);
    feet.name = 'pes';
    feet.frustumCulled = false;
    feet.count = 0;
    root.add(feet);

    /** Mancha do pé cuja junta (matriz `foot`, a 8,5 cm da sola) está sobre o piso `y`; some a 22 cm do chão. */
    function tread(foot, y, tilt = null) {
        const f = foot.elements;
        const lift = f[13] - y - 0.085;
        if (lift > 0.22 || lift < -0.2 || feet.count >= feet.instanceMatrix.count) return;
        const k = 1 - Math.max(0, lift) / 0.22;
        const a = Math.atan2(f[8], f[10]);
        q.setFromAxisAngle(up, a);
        if (tilt) q.premultiply(tilt);
        feet.setMatrixAt(feet.count++, m.compose(v.set(f[12] + Math.sin(a) * 0.055, y + 0.022, f[14] + Math.cos(a) * 0.055), q, s.set(0.34 * k, 1, 0.54 * k)));
    }

    const slope = new THREE.Quaternion();
    const normal = new THREE.Vector3();
    /** Pés do visitante, com a mancha deitada na inclinação do piso (rampas da pista de skate). */
    function treadPlayer(player) {
        if (player?.car) return;
        const b = player?.human?.bones;
        if (!b || player.riding || player.seat || player.alt - player.ground > 0.25) return;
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
    const STAND = ['hips', 'phone', 'idle', 'talk'];
    const WAIT = ['phone', 'idle', 'hips', 'phone'];
    const BATHE = ['idle', 'wave', 'hips', 'idle'];
    const CHAT = ['talk', 'hips', 'idle', 'phone'];
    /** Refaz a lista de quem está parado a até `R` do foco, de dentro para fora. */
    function settle(fx, sectors) {
        {
            const far = R;
            const within = (x) => Math.abs(x - fx) < far;
            for (const sector of sectors) {
                const { benches, seats, chairs, towels, courts, carts, kiosks, tents, stops } = sector.props;
                for (const b of benches || []) {
                    const who = address(b.x, b.z);
                    if (b.gone || !within(b.x) || hash(who, 20) >= P_BENCH) continue;
                    gather(b.x, 0.9, fx);
                    const side = hash(who, 21) < 0.5 ? -1 : 1;
                    place(ROSTER.seated, who, hash(who, 22) < 0.4 ? 'cross' : 'sit', b.x + side * 0.42, b.y, b.z - 0.06, b.ry || 0, 0.56, true, false, false);
                    if (hash(who, 23) < 0.4) place(ROSTER.seated, who + 1, 'sit', b.x - side * 0.36, b.y, b.z - 0.06, (b.ry || 0) + side * 0.25, 0.56, true, false, false);
                }
                for (const c of seats || []) {
                    const who = address(c.x, c.z);
                    if (!within(c.x) || hash(who, 24) >= P_SEAT) continue;
                    gather(c.x, 1, fx);
                    place(ROSTER.seated, who, hash(who, 25) < 0.45 ? 'drink' : 'sit', c.x, LAND_Y, c.z, c.ry || 0, 0.53, true, false, false);
                }
                for (const c of chairs || []) {
                    const who = address(c.x, c.z);
                    if (c.gone || !within(c.x) || hash(who, 26) >= (c.lead ? P_LEAD : P_CHAIR)) continue;
                    gather(c.x, c.lead ? 0.55 : 1.4, fx);
                    place(ROSTER.sun, who, 'lounge', c.x, c.y, c.z - 0.05, c.ry || 0, 0.36, true, true, false);
                }
                for (const c of towels || []) {
                    const who = address(c.x, c.z);
                    if (!within(c.x) || hash(who, 27) >= P_TOWEL) continue;
                    gather(c.x, 1.3, fx);
                    place(ROSTER.sun, who, 'lie', c.x, c.y + 0.03, c.z, (c.ry || 0) + Math.PI, 0, false, true, false);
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
                for (const c of carts || []) {
                    if (!within(c.x)) continue;
                    const who = address(c.x, c.z);
                    gather(c.x, 0.5, fx);
                    place(ROSTER.seated, who, hash(who, 63) < 0.5 ? 'idle' : 'hips', c.x - 0.15, c.y, c.z - 0.8, c.ry, 0, true, true, false, warpZ(c.x, c.z) - 0.8);
                }
                for (const t of tents || []) {
                    if (!within(t.x)) continue;
                    const who = address(t.x, t.z);
                    gather(t.x, 0.6, fx);
                    place(ROSTER.players, who, hash(who, 64) < 0.5 ? 'hips' : 'idle', t.x + 0.4, t.y + 0.03, t.z + 0.35, 0, 0, true, true, false, warpZ(t.x, t.z) + 0.35);
                }
                if (sector.x0 <= ANGLERS[0].x && ANGLERS[0].x < sector.x0 + SECTOR) for (const a of ANGLERS) {
                    if (!within(a.x)) continue;
                    const who = address(a.x, a.z);
                    gather(a.x, 0.5, fx);
                    place(ROSTER.seated, who, 'idle', a.x, LAND_Y, unwarpZ(a.x, a.z), a.out > 0 ? 0 : Math.PI, 0, true, false, false, a.z);
                }
                for (const k of kiosks || []) {
                    if (!within(k.x)) continue;
                    for (const u of [-1, 1]) {
                        const lx = u * KIOSK_BAY + (u < 0 ? 0.55 : 0);
                        const lz = 0.55;
                        const x = k.x + lx * Math.cos(k.ry) + lz * Math.sin(k.ry);
                        const z = warpZ(k.x, k.z) - lx * Math.sin(k.ry) + lz * Math.cos(k.ry);
                        const who = address(k.x, k.z) + 9 + u;
                        gather(x, 0.4, fx);
                        place(ROSTER.seated, who, hash(who, 65) < 0.4 ? 'talk' : 'idle', x, k.y + 0.075, unwarpZ(x, z), k.ry, 0, true, false, false, z);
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
            for (let k = Math.ceil((fx - far) / BEACH_CELL); k * BEACH_CELL < fx + far; k++) {
                const x = k * BEACH_CELL + (hash(k, 30) - 0.5) * 7;
                if (!within(x) || !beachOk(x)) continue;
                if (hash(k, 31) < P_STAND) {
                    gather(x, 1, fx);
                    const zc = 58 + hash(k, 32) * (shoreline(x) - 66);
                    place(ROSTER.beach, k * 4 + 1, STAND[Math.floor(hash(k, 33) * 4)], x, groundY(x, zc), zc, hash(k, 34) * 6.28, 0, false, true, false);
                }
                if (hash(k, 35) < P_BATH) {
                    const xb = x + 3;
                    gather(xb, 1, fx);
                    const zc = shoreline(xb) + 5 + hash(k, 36) * 16;
                    place(ROSTER.sun, k * 4 + 2, BATHE[Math.floor(hash(k, 37) * 4)], xb, groundY(xb, zc), zc, (hash(k, 38) - 0.5) * 2.4, 0, false, true, true);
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
    const cyclists = [];
    for (let i = 0; i < nBike; i++) {
        const dir = i % 2 ? 1 : -1;
        const c = {
            h: crowd.add(), x: rnd() * 2 * RC, dir, lane: bikeLane(dir), zc: bikeMid + dir * 0.7, speed: 4.6 + rnd() * 2.6, cur: 0, turn: 0, phase: rnd() * 6.28,
            color: new THREE.Color(rnd.pick([0xd8283a, 0x1f6fb8, 0xf2c230, 0x15171a, 0x22aa88, 0xf4f1ea])),
            kind: '', who: 0, ready: false, scale: 1, gen: 0
        };
        c.cur = c.speed;
        identify(c, 9000 + i, i % 3 ? ROSTER.sport : ROSTER.street);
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
            k.u += (speed * dt * 0.02) / Math.max(0.02, _p1.distanceTo(_p0));
            const o = k.h.object;
            // x do corpo = rumo do skate; y = normal do piso
            _p1.sub(_p0).normalize();
            _side.crossVectors(_p1, _n).normalize();
            _n.crossVectors(_side, _p1).normalize();
            _basis.makeBasis(_p1, _n, _side);
            o.quaternion.setFromRotationMatrix(_basis);
            o.position.copy(_p0);
            const distance = sight(o.position);
            if (distance < 0) continue;
            skate(k.h, 0.35 + 0.4 * Math.max(0, 1 - climb) + 0.12 * Math.sin(t * 2.1 + i), Math.sin(t * 1.7 + i * 2));
            crowd.write(k.h);
            crowd.show(k.h, distance, casts);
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
        c.dx = (r(74) - 0.5) * 2.4;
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
        const fx = ctx.focus.x;
        if (traffic) traffic.people.length = 0;
        for (const c of crossers) {
            if (!c.j || Math.abs(c.j.x - fx) > R) deploy(c, fx);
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
            if (depth > 0 && depth < DEPTH) {
                for (const road of ROADS) {
                    if (zc > road.z[0] && zc < road.z[1]) {
                        c.onRoad = true;
                        continue;
                    }
                    const edge = c.dir > 0 ? road.z[0] - zc : zc - road.z[1];
                    if (edge < 0 || edge > 0.75) continue;
                    if (!traffic?.mayCross(c.j, road.dir, (road.z[1] - road.z[0] + 1) / c.speed)) go = Math.min(go, Math.max(0, (edge - 0.35) * 2));
                }
            }
            if (c.pause > 0) {
                c.pause -= dt;
                go = 0;
            }
            c.cur = damp(c.cur, go, go < c.cur ? 7 : 4, dt);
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
            if (startle(c, x, z, c.yaw)) {
                deploy(c, fx);
                continue;
            }
            if (c.onRoad) traffic?.people.push(c);
            if (Math.abs(x - cam.x) > maxDist || x < WALK_WEST || x > WALK_EAST) continue;
            const o = c.h.object;
            o.position.set(x, groundY(x, zc), z);
            o.rotation.y = c.yaw;
            const distance = sight(o.position);
            if (distance < 0) continue;
            step(c, dt, t);
            notice(c.h, c.yaw, x, z, ctx.player);
            crowd.write(c.h);
            crowd.show(c.h, distance, casts);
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
    // quem está a menos de 4 m do visitante: barra a passagem e olha para ele
    const bodies = [];
    let frame = 0;
    function notice(h, yaw, x, z, player) {
        if (!player) return;
        const dx = player.x - x;
        const dz = player.z - z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 16) return;
        bodies.push({ x, z, r: 0.24 });
        let a = Math.atan2(dx, dz) - yaw;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        if (Math.abs(a) > 1.5) return;
        const k = Math.min(1, (4 - Math.sqrt(d2)) / 1.5) * Math.min(1, (1.5 - Math.abs(a)) * 3);
        const look = Math.max(-0.95, Math.min(0.95, a)) * k;
        h.bones.neck.rotation.y += look * 0.4;
        h.bones.head.rotation.y += look * 0.5;
    }
    let night = 0;
    let cell = NaN;
    let census = '';
    let checked = -1;
    let spread = 1;
    let maxD2 = 0;
    let shadowD2 = 0;
    let casts = false;
    let now = 0;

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

    // ---------- quem sai da rotina (atores.js) ----------
    const actors = createActors({
        n: nActor, crowd, identify, dress, sight,
        show(a, distance) {
            bodies.push({ x: a.x, z: a.z, r: a.state === 'down' ? 0.1 : 0.24, actor: a });
            crowd.write(a.h);
            crowd.show(a.h, distance, casts);
            if (a.gun && a.state !== 'down') onArmed?.(crowd.joints[HAND_R].world);
            if (distance < 32 && a.state !== 'down') for (const j of [FOOT_L, FOOT_R]) tread(crowd.joints[j].world, a.y);
        }
    });
    const cars = [];             // carros que assustam: { x, z, vx, vz, yaw, hl, hw }
    const absent = new Set();    // `who` de quem estava parado e saiu do lugar
    let onArmed = null;          // (matriz da mão) de quem está com arma neste quadro
    let onUnseat = null;         // ({ x, z, yaw, v, color }) bike que ficou sem ciclista
    let alarm = null;            // { x, z, r } de uma batida neste quadro
    /** A pessoa em (x, z) larga a rotina por causa de um carro ou de uma batida? Devolve o ator ou null. */
    function startle(p, x, z, yaw) {
        const level = cars.length ? threat(x, z, cars) : 0;
        const scared = alarm && (x - alarm.x) ** 2 + (z - alarm.z) ** 2 < alarm.r ** 2;
        if (!level && !scared) return null;
        const a = actors.cast(p, x, z, yaw, 'flee', { tx: alarm?.x ?? 0, tz: alarm?.z ?? 0 }, level === 2);
        if (a && level) {
            let near = cars[0];
            for (const c of cars) if (Math.hypot(c.x - x, c.z - z) < Math.hypot(near.x - x, near.z - z)) near = c;
            actors.react(a, level, near);
        }
        return a;
    }
    /** O ciclista já virou ator: a bike cai ali e outro entra pela ponta da ciclovia. */
    function unseat(c) {
        onUnseat?.({ x: c.x, z: c.z, yaw: c.h.object.rotation.y, v: c.cur * c.dir, color: c.color });
        const i = cyclists.indexOf(c);
        c.x = cam.x - c.dir * (RC - 2);
        c.seenAt = -9;
        identify(c, 9000 + i + 97 * ++c.gen, i % 3 ? ROSTER.sport : ROSTER.street);
    }
    /** Todos à vista: fn(pessoa, tipo, x, z, altura do topo). */
    function everyone(fn) {
        for (const w of walkers) if (w.seen) fn(w, 'walker', w.lx, w.lz, 1.72 * (w.scale || 1));
        for (let i = 0; i < used; i++) {
            const p = spots[i];
            if (p.water || absent.has(p.who) || !p.ready || (p.day && night > DUSK)) continue;
            fn(p, 'spot', p.x, p.z, p.mode === 'lie' ? 0.4 : p.seated || p.lift ? 1.3 : 1.72);
        }
        for (const c of cyclists) if (now - c.seenAt < 0.3) fn(c, 'rider', c.x, c.z, 1.85);
        for (const c of crossers) if (c.j && c.ready) fn(c, 'crosser', c.x, c.z, 1.72);
        for (const a of actors.list) if (a.on && a.state !== 'down') fn(a, 'actor', a.x, a.z, 1.72);
    }
    /** Tira a pessoa da rotina no estado pedido e devolve o ator (ou o próprio, se já era). */
    function take({ p, kind, x, z }, state, extra) {
        if (kind === 'actor') return actors.set(p, state, extra);
        const yaw = kind === 'spot' ? p.ry : kind === 'rider' ? p.h.object.rotation.y : p.yaw;
        const a = actors.cast(p, x, z, yaw, state, extra, true);
        if (!a) return null;
        if (kind === 'walker') vacate(p, cam.x);
        else if (kind === 'rider') unseat(p);
        else if (kind === 'crosser') deploy(p, cam.x);
        else absent.add(p.who);
        return a;
    }
    /** Quem anda some do trilho e outra pessoa entra pela ponta da janela. */
    function vacate(w, fx) {
        w.x = fx - w.dir * (R - 2);
        renew(w);
    }

    function update(t, dt, ctx) {
        const { camera, player, ocean, world } = ctx;
        const fx = ctx.focus.x;
        now = t;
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
            if (now !== census) {
                space = world.sectors.space;
                const kept = new Map();
                for (const sector of sectors) kept.set(sector.index, mapped.get(sector.index) ?? detours(sector));
                mapped = kept;
            }
            if (here !== cell || now !== census) {
                cell = here;
                census = now;
                settle(fx, sectors);
            }
        }

        crowd.begin();
        feet.count = 0;
        treadPlayer(player);
        frame++;
        bodies.length = 0;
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
            // quem vem atrás de alguém mais lento abre para o lado; de frente, cada um cede à sua direita
            if (!aside && !w.mate && w.seen) {
                for (let k = 0; k < walkers.length; k++) {
                    const o = walkers[k];
                    if (o === w || o.mate === w || !o.seen) continue;
                    const d = (o.x - w.x) * w.dir;
                    if (d < 0.1 || d > (o.dir === w.dir ? 2.4 : 5)) continue;
                    const lateral = w.zc - o.zc;
                    if (Math.abs(lateral) > 0.75 || (o.dir === w.dir && o.cur >= w.cur)) continue;
                    aside = o.dir === w.dir ? (lateral >= 0 ? 0.8 : -0.8) : w.dir * 0.5;
                    break;
                }
            }
            // e desvia do que restar no caminho (poste, banco, mesa)
            if (w.seen && (i + frame) % 6 === 0) {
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
            w.sidestep = damp(w.sidestep, w.side, 3.5, dt);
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
            const z = warpZ(w.x, w.lane.z(w.x)) + detour(w.lane, w.x) + w.off + w.dodge + w.sidestep;
            const zc = unwarpZ(w.x, z);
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
            if (startle(w, w.x, z, w.yaw)) {
                vacate(w, fx);
                continue;
            }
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
            notice(w.h, w.yaw, w.x, z, player);
            crowd.write(w.h);
            crowd.show(w.h, distance, casts);
            if (distance < 32) for (const j of [FOOT_L, FOOT_R]) tread(crowd.joints[j].world, o.position.y);
            if (w.dog) walkDog(w, t, dt, distance, casts);
        }
        leashGeo.setDrawRange(0, leashCount * 8);
        leashGeo.attributes.position.needsUpdate = leashCount > 0;
        leashes.visible = leashCount > 0;

        // ---------- parados ----------
        games.step(t, dt, cam, maxDist, night);
        for (let i = 0; i < used; i++) {
            const p = spots[i];
            if ((p.day && night > DUSK) || Math.abs(p.x - cam.x) > maxDist || absent.has(p.who) || (!p.ready && !dress(p))) continue;
            if (!p.water && startle(p, p.x, p.z, p.ry)) {
                absent.add(p.who);
                continue;
            }
            const o = p.h.object;
            let y = p.y + (p.lift ? p.lift - 0.52 * p.scale : 0);
            if (p.water) y = Math.max(y, ocean.surfaceAt(p.x, p.z, t, seaDepth(p.zc, p.x)) - 1.05 * p.scale);
            o.position.set(p.x, y, p.z);
            o.rotation.y = p.ry;
            const distance = sight(o.position);
            if (distance < 0) continue;
            if (p.game) games.pose(p, t + p.t0);
            else pose(p.h, p.mode, t + p.t0, p.sex, p.who >>> 0);
            if (p.mode !== 'lie' && p.mode !== 'phone' && p.mode !== 'play') notice(p.h, p.ry, p.x, p.z, player);
            crowd.write(p.h);
            crowd.show(p.h, distance, casts);
            if (distance < 32 && !p.water) for (const j of [FOOT_L, FOOT_R]) tread(crowd.joints[j].world, p.y);
            if (p.game) games.hold(p, crowd.joints[HAND_R].world);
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
            // na curva do desvio ninguém passa a 25 km/h
            if (detour(c.lane, c.x + c.dir * 6)) target = Math.min(target, 3.6);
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
            const off = detour(c.lane, c.x);
            const turn = detour(c.lane, c.x + 0.5) - detour(c.lane, c.x - 0.5);
            const z = warpZ(c.x, c.zc) + off;
            o.position.set(c.x, off ? groundY(c.x, unwarpZ(c.x, z)) : groundY(c.x, c.zc), z);
            c.turn = damp(c.turn, turn, 5, dt);
            o.rotation.y = Math.atan2(c.dir, c.dir * (warpSlope(c.x, c.zc) + c.turn));
            c.z = z;
            if (startle(c, c.x, z, o.rotation.y)) {
                unseat(c);
                continue;
            }
            c.seenAt = t;
            const distance = sight(o.position);
            if (distance < 0) continue;
            ride(c.h, c.phase);
            crowd.write(c.h);
            crowd.show(c.h, distance, casts);
            bikes.setMatrixAt(nb, m.compose(o.position, q.setFromAxisAngle(up, o.rotation.y), one));
            bikes.setColorAt(nb++, c.color);
        }
        crossStreet(t, dt, ctx, maxDist);
        actors.update(t, dt, { space, player, cars, maxDist, cam });
        alarm = null;
        if (absent.size > 60) absent.clear();
        rideBoards(t, dt);
        feet.instanceMatrix.needsUpdate = feet.count > 0;
        feet.visible = feet.count > 0;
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
            const y = b.h + Math.sin(a * 2.3 + b.ph) * 2.2;
            e.set(0, -a + (b.w > 0 ? 0 : Math.PI), (b.w > 0 ? -1 : 1) * 0.28, 'XYZ');
            q.setFromEuler(e);
            m.compose(v.set(x, y, z), q, s.setScalar(b.scale));
            birdMesh.setMatrixAt(i, m);
        }
        birdMesh.instanceMatrix.needsUpdate = true;
    }

    return {
        root, update, ready, stats, radius: R, walkers, spots, cyclists, crossers, bodies, actors, cars, ROSTER,
        /** Dos avatares pedidos, os que já chegaram (o nível leve traz menos gente). */
        casting(ids) {
            const here = ids.filter((id) => cast.has(id));
            return here.length ? here.slice(0, 1) : ROSTER.street;
        },
        /** Batida ou buzinada em (x, z): quem está a menos de `r` m corre. */
        scare(x, z, r) { alarm = { x, z, r }; },
        /** Pessoa em pé mais perto de (x, z), a até `reach` m: { p, kind, x, z, d }. */
        nearest(x, z, reach) {
            let best = null;
            let bestD = reach;
            const offer = (p, kind, px, pz) => {
                const d = Math.hypot(px - x, pz - z);
                if (d < bestD) {
                    bestD = d;
                    best = { p, kind, x: px, z: pz, d };
                }
            };
            for (const w of walkers) if (w.seen && !w.run) offer(w, 'walker', w.lx, w.lz);
            for (let i = 0; i < used; i++) {
                const p = spots[i];
                if (!p.water && !p.seated && !p.game && p.mode !== 'lie' && !absent.has(p.who) && !(p.day && night > DUSK)) offer(p, 'spot', p.x, p.z);
            }
            for (const a of actors.list) if (a.on && a.state !== 'down' && a.state !== 'flee' && a.role !== 'cop') offer(a, 'actor', a.x, a.z);
            return best;
        },
        /** Traz quem `nearest` achou para uma conversa; devolve o ator. */
        engage(found, wait = 5) {
            const { p, kind, x, z } = found;
            if (kind === 'actor') return p.keep ? p : actors.set(p, 'chat', { wait });
            const a = actors.cast(p, x, z, kind === 'walker' ? p.yaw : p.ry, 'chat', { wait }, true);
            if (!a) return null;
            if (kind === 'walker') vacate(p, cam.x);
            else absent.add(p.who);
            return a;
        },
        everyone, take,
        /** Ciclista mais perto de (x, z), a até `reach` m: { p, kind: 'rider', x, z }. */
        rider(x, z, reach) {
            let best = null;
            for (const c of cyclists) {
                const d = Math.hypot(c.x - x, c.z - z);
                if (now - c.seenAt < 0.3 && d < reach) {
                    reach = d;
                    best = { p: c, kind: 'rider', x: c.x, z: c.z, d };
                }
            }
            return best;
        },
        set onArmed(cb) { onArmed = cb; },
        set onUnseat(cb) { onUnseat = cb; },
        bikeGeometry: bikes.geometry, bikeMaterial: bikes.material,
        /** Alguém ocupa o lugar em (x, z)? */
        taken(x, z) {
            for (let i = 0; i < used; i++) if (Math.hypot(spots[i].x - x, spots[i].z - z) < 0.45 && (!spots[i].day || night < 0.6)) return true;
            return false;
        },
        setNight(k) { night = k; },
        count: walkers.length + spots.length + cyclists.length + dogs.length
    };
}
