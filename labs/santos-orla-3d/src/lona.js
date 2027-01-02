/** Duas barracas ambulantes da história Maré. Uma malha por ponto, sem textura externa. */
import * as THREE from 'three';
import { P } from './props.js';
import { warpZ, groundY, sectorOf } from './config.js';
import { litByLamps } from './lights.js';

const IVORY = 0xfff5d7, FRAME = 0xc2c8c5, WOOD = 0xb57541;
const locations = [
    { x: -1260, cz: 81, paint: 0x1669ad, trim: 0x104664 },
    { x: -1030, cz: 84, paint: 0xffbf24, trim: 0xcc5a22 }
];

// Tecido entre costuras, com a beirada em ondas e uma dobra leve no vão.
function canvas(parts, width, depth, peak, paint, trim, angle) {
    const strips = width > depth ? 10 : 8;
    for (let i = 0; i < strips; i++) {
        const g = new THREE.PlaneGeometry(1, 1, 5, 7);
        const attr = g.attributes.position;
        for (let j = 0; j < attr.count; j++) {
            const u = attr.getX(j) + 0.5;
            const x = ((i + u) / strips * 2 - 1) * width;
            const row = Math.round((0.5 - attr.getY(j)) * 7);
            const v = Math.min(1, row / 6);
            const fold = Math.sin(Math.PI * u);
            const hem = row === 7 ? 0.175 + 0.065 * fold : 0;
            const y = 2.24 + peak * (1 - v) - hem - 0.068 * Math.sin(v * Math.PI) - 0.018 * fold * v;
            attr.setXYZ(j, x * v, y, depth * v + (row === 7 ? 0.024 * fold : 0));
        }
        g.computeVertexNormals();
        parts.push(P.geo(g.rotateY(angle), i % 2 ? paint : IVORY));
    }
    for (let j = 0; j < 4; j++) {
        parts.push(P.box(width / 2, .037, .037, (j - 1.5) * width / 2, 2.24, depth, trim).rotateY(angle));
    }
}

function build(site) {
    const { paint, trim } = site;
    const blue = site === locations[0];
    const parts = [], joints = [];
    let vertex = 0, marked = 0;
    function tag(part) {
        const start = vertex;
        while (marked < parts.length) vertex += parts[marked++].attributes.position.count;
        if (part) joints.push({ part, start, end: vertex });
    }
    const peak = blue ? 0.88 : 0.65;
    for (const angle of [0, Math.PI]) {
        canvas(parts, 1.92, 1.43, peak, paint, trim, angle);
        canvas(parts, 1.43, 1.92, peak, paint, trim, angle + Math.PI / 2);
    }
    tag();
    for (const x of [-1.82, 1.82]) for (const z of [-1.34, 1.34]) {
        parts.push(P.cyl(0.025, 0.031, 2.45, x, 1.07, z, FRAME),
            P.cyl(0.086, 0.11, 0.24, x, 0.045, z, trim));
        tag('pé' + ((z > 0 ? 2 : 0) + (x > 0 ? 1 : 0)));
        parts.push(P.tube([[x, 1.82, z], [x * 0.71, 2.22, z]], 0.018, FRAME));
        tag();
    }
    parts.push(P.cyl(0.035, 0.035, 0.79, 0, 2.69, 0, FRAME),
        P.sphere(0.061, 0, 2.24 + peak, 0, trim));
    tag();
    parts.push(P.box(2.84, 0.062, 0.84, 0, 0.9, 0.52, WOOD),
        P.box(2.64, 0.68, 0.02, 0, 0.555, 0.928, paint),
        P.box(2.64, 0.054, 0.023, 0, 0.33, 0.928, IVORY),
        P.box(2.64, 0.025, 0.023, 0, 0.27, 0.928, trim));
    for (const x of [-1.26, 1.26]) for (const z of [0.2, 0.85]) {
        parts.push(P.box(0.066, 1.05, 0.066, x, 0.36, z, WOOD));
    }
    tag('balcão');
    if (blue) {
        // Caixa térmica, copos empilhados, garrafas e latas de suco.
        parts.push(P.box(0.81, 0.45, 0.55, -0.77, 1.16, 0.46, trim),
            P.box(0.84, 0.065, 0.58, -0.77, 1.411, 0.46, IVORY),
            P.box(0.29, 0.057, 0.055, -0.77, 1.31, 0.744, FRAME));
        for (const x of [-0.14, 0, 0.14]) {
            parts.push(P.cyl(0.047, 0.048, 0.24, x, 1.05, 0.31, 0x90cad4, 10),
                P.cyl(0.02, 0.048, 0.055, x, 1.196, 0.31, 0xb5dfdc),
                P.cyl(0.021, 0.021, 0.031, x, 1.236, 0.31, paint));
        }
        for (let i = 0; i < 6; i++) {
            const x = .59 + i % 3 * .154, z = i < 3 ? .62 : .43;
            parts.push(P.cyl(.041, .041, .147, x, 1.005, z, i % 2 ? 0xe88a23 : 0x4da34c, 12),
                P.cyl(.037, .041, .014, x, 1.085, z, FRAME, 12),
                P.cyl(.042, .042, .018, x, 1.02, z, IVORY, 12),
                P.cyl(.009, .009, .002, x, 1.093, z + .013, 0x666d72, 8),
                P.cyl(0.052, 0.046, 0.13, 0.08, 1 + i * 0.016, 0.67, IVORY));
        }
    } else {
        // Toalhas dobradas, chapéus de palha e bolsas penduradas.
        for (let i = 0; i < 5; i++) {
            parts.push(P.box(0.69, 0.064, 0.52, -0.77, 0.968 + i * 0.065, 0.48, [trim, IVORY, paint, 0x278b86, IVORY][i], Math.sin(i) * 0.07));
        }
        for (const x of [0.25, 0.88]) {
            parts.push(P.cyl(0.266, 0.266, 0.025, x, 0.95, 0.56, 0xdbad62, 22),
                P.cyl(0.12, 0.149, 0.162, x, 1.041, 0.56, 0xecc17e, 18),
                P.cyl(0.148, 0.152, 0.044, x, 0.994, 0.56, trim, 18));
        }
        tag('carga');
        for (const x of [-1.25, -0.65, 0, 0.65, 1.25]) {
            parts.push(P.tube([[x - 0.15, 1.75, -1.34], [x, 2.24, -1.34], [x + 0.15, 1.75, -1.34]], 0.012, WOOD),
                P.box(0.43, 0.43, 0.11, x, 1.54, -1.34, Math.abs(x) > 1 ? trim : x ? 0x328688 : IVORY));
        }
    }
    if (blue) tag('carga');
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
    litByLamps(material);
    const mesh = new THREE.Mesh(P.merge(parts), material);
    mesh.name = blue ? 'Barraca azul' : 'Barraca amarela';
    mesh.position.set(site.x, groundY(site.x, site.cz), warpZ(site.x, site.cz));
    mesh.receiveShadow = mesh.castShadow = true;
    const { x, z } = mesh.position;
    const solids = [{ x0: x - 1.42, x1: x + 1.42, z0: z + 0.1, z1: z + 0.95 }];
    for (const dx of [-1.82, 1.82]) for (const dz of [-1.34, 1.34]) solids.push({ x: x + dx, z: z + dz, r: 0.1 });
    return { mesh, solids, joints, x, z: site.cz, y: mesh.position.y, ry: 0 };
}

export class Barracas {
    constructor(app) {
        this.app = app;
        this.sites = [];
    }

    update() {
        const { missions, player, scene } = this.app;
        const active = missions.id === 'mare';
        if (!active && !this.visible) return;
        this.visible = active;
        locations.forEach((location, i) => {
            const near = active && Math.abs(location.x - player.x) < 190;
            if (near && !this.sites[i]) this.sites[i] = build(location);
            const site = this.sites[i];
            if (!site) return;
            const { mesh, solids } = site;
            const list = player.blockers;
            const sector = near && this.app.world?.sectors?.loaded?.get(sectorOf(location.x));
            if (site.sector !== sector) {
                site.detach?.();
                site.detach = null;
                site.sector = sector;
                if (sector?.street?.mountTent) {
                    const unmount = sector.street.mountTent(site);
                    sector.surfaces.push(mesh);
                    site.detach = () => {
                        unmount();
                        const idx = sector.surfaces.indexOf(mesh);
                        if (idx >= 0) sector.surfaces.splice(idx, 1);
                    };
                }
            }
            if (near && !mesh.parent) scene.add(mesh);
            if (!near) mesh.removeFromParent();
            // Até o setor carregar, o visitante ainda não pode atravessar a barraca.
            if (near && !site.detach) {
                if (!list.includes(solids[0])) list.push(...solids);
            } else if (list.includes(solids[0])) {
                for (const b of solids) {
                    const index = list.indexOf(b);
                    if (index >= 0) list.splice(index, 1);
                }
            }
        });
    }
}
