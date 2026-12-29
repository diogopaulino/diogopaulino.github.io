/**
 * lift — elevador da primeira classe, dos Conveses A a E.
 *
 * A cabine fica na origem e quem se move é o poço. Medidas, níveis e grades vêm de elevator.json (tools/elevator.py):
 * a grade pantográfica tem `bars` barras a `closed` m uma da outra, que se juntam até `open` m; o ponteiro gira `step` rad por convés.
 * Movimento com rampa: acelera a 0,7 m/s² até 1,5 m/s e freia na mesma medida para parar no nível.
 */
import * as THREE from 'three';
import { loadGLB, loadJSON } from './assets.js?v=8';
import { createGrid } from './collide.js?v=8';

const ACCEL = .7;
const TOP = 1.5;
/** Conveses servidos: para onde dá a porta e o que se avisa na chegada. */
export const FLOORS = {
    A: { to: 'staircase', label: 'Sair · Grande Escadaria', say: 'Convés A: Grande Escadaria, Salão e Fumoir.' },
    B: { to: 'suite', label: 'Sair · Suíte B-52', say: 'Convés B: suítes e restaurante.' },
    C: { to: null, label: '', say: 'Convés C: camarotes e escritório do comissário. Aqui só se passa.' },
    D: { to: 'reception', label: 'Sair · Sala de Recepção', say: 'Convés D: Recepção e Salão de Jantar.' },
    E: { to: 'scotland', label: 'Sair · Scotland Road', say: 'Convés E: Scotland Road, o corredor da tripulação.' }
};

/** context(scale) devolve { get(nome, tipo) } com os materiais de luz assada; room é o cômodo a preencher. */
export async function buildLift(room, context) {
    const [root, meta] = await Promise.all([loadGLB('elevator.glb'), loadJSON('elevator.json')]);
    root.updateMatrixWorld(true);
    const inCar = context(meta.scale.car);
    const inShaft = context(meta.scale.shaft);
    const car = new THREE.Group();
    const shaft = new THREE.Group();
    const landing = new THREE.Group();
    shaft.add(landing);
    room.scene.add(car, shaft);
    const parts = {};
    root.traverse((node) => {
        if (!node.isMesh) return;
        const [part, mt] = (node.name.includes('__') ? node.name : node.parent.name).split('__');
        const outside = part === 'poco' || part.startsWith('landing');
        const m = new THREE.Mesh(node.geometry, (outside ? inShaft : inCar).get(mt, 'v'));
        if (m.material.transparent) m.renderOrder = 4;
        // cada peça gira ou corre em torno da própria origem; a malha guarda a escala da quantização
        if (!parts[part]) { parts[part] = new THREE.Group(); (part === 'poco' ? shaft : outside ? landing : car).add(parts[part]); }
        const named = node.name.includes('__') ? node : node.parent;
        const home = parts[part];
        home.position.setFromMatrixPosition(named.matrixWorld);
        home.quaternion.setFromRotationMatrix(named.matrixWorld);
        m.applyMatrix4(new THREE.Matrix4().copy(named.matrixWorld).invert().multiply(node.matrixWorld));
        home.add(m);
    });
    const spin = {};
    for (const k of ['lever', 'needle']) spin[k] = parts[k].quaternion.clone();
    const gates = [['gate', meta.gate], ['landing', meta.landing]].map(([name, g]) => ({ ...g, bar: [...Array(g.bars).keys()].map((i) => parts[`${name}_bar_${i}`]), net: [...Array(g.bars - 1).keys()].map((i) => parts[`${name}_x_${i}`]) }));
    const names = Object.keys(meta.levels);
    const heights = names.map((n) => meta.levels[n]);

    const w = meta.size[0] / 2 - .04;
    const d = meta.size[2] / 2 - .04;
    const quad = (a, b, c, e) => [...a, ...b, ...c, ...a, ...c, ...e];
    room.col = createGrid(new Float32Array([
        ...quad([-w, 0, -d], [w, 0, -d], [w, 0, d], [-w, 0, d]),
        ...[[-w, -d, w, -d], [w, -d, w, d], [w, d, -w, d], [-w, d, -w, -d]].flatMap(([x0, z0, x1, z1]) => quad([x0, 0, z0], [x1, 0, z1], [x1, 2.3, z1], [x0, 2.3, z0]))
    ]));
    const door = { group: new THREE.Group(), mat: { opacity: 0 }, portal: { to: '', p: [0, 0, .4], r: .8, label: '', spawn: 'lift' }, x: 0, y: 0, z: .4 };

    let y = 0;
    let v = 0;
    let goal = 0;
    let gate = 1;
    let phase = 'open';
    let wait = 0;
    const turn = new THREE.Quaternion();
    const Z = new THREE.Vector3(0, 0, 1);
    /** Convés fracionário na altura h, para o ponteiro. */
    const dial = (h) => { let i = 0; while (i < heights.length - 2 && h < heights[i + 1]) i++; return i + (heights[i] - h) / (heights[i] - heights[i + 1]); };

    function pose() {
        shaft.position.y = -y;
        const near = heights.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));
        landing.position.y = near;
        gates.forEach((g, n) => {
            const k = n && near !== heights[goal] ? 0 : gate;
            const p = g.closed + (g.open - g.closed) * k;
            g.bar.forEach((b, i) => { b.position.x = g.x0 + i * p; });
            g.net.forEach((b, i) => { b.position.x = g.x0 + i * p; b.scale.x = p / g.closed; });
        });
        parts.lever.quaternion.copy(spin.lever).multiply(turn.setFromAxisAngle(Z, Math.abs(v) < .02 ? 0 : v > 0 ? meta.lever.up : meta.lever.down));
        parts.needle.quaternion.copy(spin.needle).multiply(turn.setFromAxisAngle(Z, meta.needle.A + meta.needle.step * dial(y)));
    }

    const lift = {
        names,
        get level() { return names[goal]; },
        get still() { return phase === 'open'; },
        /** Avisos para o app: 'close', 'start' (com a duração), 'arrive' (com o convés). */
        on: () => {},
        /** Coloca a cabine parada e aberta num convés, sem viagem. */
        set(name) { goal = Math.max(0, names.indexOf(name)); y = heights[goal]; v = 0; gate = 1; phase = 'open'; offer(); pose(); },
        go(name) {
            const i = names.indexOf(name);
            if (i < 0 || phase !== 'open' || i === goal) return false;
            goal = i;
            phase = 'closing';
            room.marks.length = 0;
            lift.on('close');
            return true;
        },
        tick(dt) {
            if (phase === 'closing') {
                gate = Math.max(0, gate - dt / 1.1);
                if (!gate) { phase = 'moving'; const s = Math.abs(heights[goal] - y); lift.on('start', s < TOP * TOP / ACCEL ? 2 * Math.sqrt(s / ACCEL) : s / TOP + TOP / ACCEL); }
            } else if (phase === 'moving') {
                const s = heights[goal] - y;
                const max = Math.sqrt(2 * ACCEL * Math.abs(s));
                v = Math.sign(s) * Math.min(TOP, Math.abs(v) + ACCEL * dt, Math.max(.05, max));
                if (Math.abs(s) <= Math.abs(v) * dt + .002) { y = heights[goal]; v = 0; phase = 'opening'; wait = .35; lift.on('arrive', names[goal]); } else y += v * dt;
            } else if (phase === 'opening') {
                wait -= dt;
                if (wait < 0) gate = Math.min(1, gate + dt / 1.1);
                if (gate === 1) { phase = 'open'; offer(); }
            } else return;
            pose();
        }
    };
    function offer() {
        const f = FLOORS[names[goal]];
        room.marks.length = 0;
        if (f.to) { Object.assign(door.portal, { to: f.to, label: f.label }); room.marks.push(door); }
    }
    Object.assign(room.meta, { spawn: [0, 0, -.12, 0], notes: [], portals: [], lamps: [], inst: {}, expo: 2.1 });
    room.lift = lift;
    room.tick = lift.tick;
    lift.set('A');
}
