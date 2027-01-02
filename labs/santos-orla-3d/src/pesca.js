/** Pesca no Deck. Os pés têm endereço, a vara pertence à mão e a boia acompanha o mar. */
import * as THREE from 'three';
import { smoothstep } from '../../shared/gfx/core.js';
import { ANGLERS, LAND_Y, seaDepth, unwarpZ } from './config.js';
import { P } from './props.js';
import { HOLD, limb } from './bike.js';

const TAU = 2 * Math.PI, ROD = 8, LINE = 8;
const poles = [0x162330, 0x882f27, 0x24334c, 0x1b4941];
const cork = 0xc78a4b, rubber = 0x1a1c1f, metal = 0xaeb8be, gold = 0xe7ae42;

// Cada lugar tem uma cadência. O ciclo depende só do relógio da orla, mesmo saindo de vista.
export function fishingMotion(id, t, rain = 0, s = {}, cast) {
    const period = 26 + (id * 7 % 12), elapsed = t + (id + 2) * 11 + id % 3;
    const p = cast?.phase ?? elapsed % period;
    const sway = t * 1.65 + id * 2.7;
    const bite = smoothstep(0.4, 0.9, p) - smoothstep(1.65, 1.95, p);
    const nibble = bite * (0.55 + 0.45 * Math.sin(p * 15));
    const hook = smoothstep(1.8, 2.12, p) - smoothstep(2.16, 2.98, p);
    const haul = smoothstep(1.84, 2.1, p) - smoothstep(6, 7.2, p);
    const pump = haul * (0.55 + 0.45 * Math.cos((p - 2.2) * 4.2));
    const up = smoothstep(5.8, 7.8, p) - smoothstep(9.35, 10.72, p);
    const back = smoothstep(10.7, 11.52, p) - smoothstep(11.52, 11.95, p);
    const snap = smoothstep(11.5, 11.92, p) - smoothstep(11.92, 12.68, p);
    const flight = smoothstep(11.66, 13.12, p);
    // Nem toda tentativa dá peixe. Nas demais, traz a isca para perto e lança de novo.
    s.caught = cast?.caught ?? ((Math.floor(elapsed / period) + id) % 3 === 2);
    s.retrieved = smoothstep(2.1, 6.9, p) - flight;
    s.lift = up * (s.caught ? 1 : 0.36);
    s.flight = 4 * flight * (1 - flight);
    s.hook = p - 1.85;
    s.returning = p < 13.12;
    s.splash = p - (s.returning ? 10.65 : 13.12);
    s.tension = haul + 0.6 * up;
    s.winding = TAU * (0.37 * id + 7 * smoothstep(2.3, 7.55, p) + smoothstep(10, 11.32, p));
    s.wind = (0.09 + rain * 0.34) * (1 + 0.4 * Math.sin(1.31 * t + id));
    const pull = 0.45 * hook + 0.46 * pump + 0.79 * up + back;
    s.raise = 0.305 * pull - 0.065 * snap + 0.018 * Math.sin(sway);
    s.lean = 0.075 - 0.2 * pull + 0.1 * snap + 0.05 * nibble;
    s.pitch = 0.3 + 0.076 * (id % 4) + 0.046 * Math.sin(sway) - 0.12 * nibble
        + 0.83 * pull + 0.17 * haul - 0.22 * snap;
    s.flex = 0.1 + 0.15 * nibble + 0.59 * haul + 0.24 * hook + 0.31 * up - 0.28 * back + 0.26 * snap;
    s.yaw = (id % 3 - 1) * 0.12 + 0.043 * Math.sin(sway * 0.5) + 0.08 * pump;
    s.dip = nibble * 0.095 + 0.05 * haul;
    s.focus = smoothstep(0.38, 1.55, p) - smoothstep(13.1, 14.4, p);
    return s;
}

// Cabo de cortiça ao longo de +Z. Molinete sob a haste, manivela à esquerda de quem pesca.
function tackle() {
    return P.merge([
        P.cyl(0.021, 0.026, 0.41, 0, 0, -0.096, cork, 10, Math.PI / 2),
        P.cyl(0.029, 0.028, 0.045, 0, 0, -0.29, rubber, 10, Math.PI / 2),
        P.cyl(0.025, 0.026, 0.13, 0, 0, -0.033, rubber, 10, Math.PI / 2),
        P.cyl(0.023, 0.023, 0.025, 0, 0, 0.104, gold, 10, Math.PI / 2),
        P.box(0.021, 0.09, 0.021, 0, -0.048, 0, metal),
        P.sphere(0.044, 0, -0.09, 0, rubber, 0.94, 0.92, 1.26),
        P.cyl(0.036, 0.036, 0.073, 0, -0.09, 0.06, gold, 12, Math.PI / 2),
        P.cyl(0.044, 0.044, 0.017, 0, -0.09, 0.096, metal, 12, Math.PI / 2),
        P.cyl(0.014, 0.014, 0.078, 0.038, -0.09, 0, metal, 8, 0, Math.PI / 2)
    ]);
}

// Pequena tainha prateada, origem na boca.
function fish() {
    const parts = [
        P.sphere(0.051, 0, -0.169, 0, 0xbacbca, 0.66, 3.36, 1.07, 12, 10),
        P.sphere(0.04, 0, -0.166, -0.026, 0x476375, 0.7, 3.8, 0.82),
        P.sphere(0.036, 0, -0.16, 0.028, 0xeef2e4, 0.63, 3.92, 0.89),
        P.geo(new THREE.ConeGeometry(0.035, 0.058, 4).scale(0.1, 1, 1).rotateX(-2.03).translate(0, -0.195, -0.056), 0x607e85)
    ];
    for (const d of [-1, 1]) parts.push(
        P.sphere(0.009, d * 0.025, -0.062, -0.006, 0x121d23, 0.56, 1, 1, 7, 5),
        P.sphere(0.004, d * 0.031, -0.168, -0.008, 0x7d949b, 0.9, 26, 0.7, 6, 6),
        P.geo(new THREE.ConeGeometry(0.022, 0.094, 4).scale(0.35, 1, 1).rotateX(d * 2.46).translate(0, -0.356, d * 0.027), 0x577981),
        P.sphere(0.015, d * 0.032, -0.138, 0.012, 0x899c9b, 0.38, 2.3, 1, 6, 6)
    );
    return P.merge(parts);
}

export function createFishing(N = ANGLERS.length) {
    const root = new THREE.Group();
    root.name = 'pesca';
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.57 });
    const batch = (name, geo, n = N, mat = material) => {
        const mesh = new THREE.InstancedMesh(geo, mat, n);
        mesh.name = name;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0;
        root.add(mesh);
        return mesh;
    };
    const handle = batch('molinetes', tackle());
    const rods = batch('varas', P.cyl(0.9, 1, 1, 0, 0, 0, 0xffffff, 6), N * (ROD + 2 + 6));
    const float = batch('boias', P.merge([
        P.sphere(0.051, 0, 0, 0, 0xff4812, 0.83, 1.38, 0.83),
        P.cyl(0.044, 0.044, 0.024, 0, 0, 0, 0xf7f9dd),
        P.cyl(0.01, 0.01, 0.098, 0, 0.084, 0, 0xffb423)
    ]));
    const catchMesh = batch('tainhas', fish());
    const ripple = batch('respingos', new THREE.RingGeometry(0.94, 1, 20).rotateX(-Math.PI / 2), N,
        new THREE.MeshBasicMaterial({ color: 0xe2fbff, opacity: 0.42, transparent: true, depthWrite: false }));
    const lineGeo = new THREE.BufferGeometry();
    const vertices = new THREE.BufferAttribute(new Float32Array(N * (LINE + 2) * 6), 3).setUsage(THREE.DynamicDrawUsage);
    lineGeo.setAttribute('position', vertices);
    const line = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0xdce8e6, opacity: 0.58, transparent: true, depthWrite: false }));
    line.frustumCulled = false;
    // O mar é translúcido e escreve profundidade na ordem 5. Desenhar depois preserva o fio
    // na frente da água e esconde só a parte submersa.
    line.renderOrder = ripple.renderOrder = 6;
    line.name = 'linhas';
    root.add(line);

    // Reaproveita os vetores inclusive no baixo. Os dois braços usam o mesmo IK da bicicleta.
    const m = new THREE.Matrix4(), trunk = new THREE.Matrix4(), euler = new THREE.Euler(), color = new THREE.Color();
    const goal = new THREE.Vector3(), pole = new THREE.Vector3(), q = new THREE.Quaternion();
    const grip = new THREE.Quaternion(), across = new THREE.Vector3(1, 0, 0);
    const base = new THREE.Vector3(), tip = new THREE.Vector3(), next = new THREE.Vector3(), lure = new THREE.Vector3();
    const axis = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), center = new THREE.Vector3(), scale = new THREE.Vector3();
    const s = {};
    let count = 0;

    function section(a, b, radius, tint) {
        const len = dir.subVectors(b, a).length();
        q.setFromUnitVectors(axis, dir.normalize());
        center.lerpVectors(a, b, 0.5);
        rods.setColorAt(rods.count, color.setHex(tint));
        rods.setMatrixAt(rods.count++, m.compose(center, q, scale.set(radius, len + 0.004, radius)));
    }
    function strand(a, b) {
        vertices.setXYZ(count++, a.x, a.y, a.z);
        vertices.setXYZ(count++, b.x, b.y, b.z);
    }
    return {
        root,
        begin() {
            count = 0;
            handle.count = rods.count = float.count = catchMesh.count = ripple.count = 0;
        },
        pose(h, { id }, t, rain, cast) {
            fishingMotion(id, t, rain, s, cast);
            const b = h.bones, size = h.object.scale;
            b.spine.rotation.x += s.lean;
            b.chest.rotation.y += s.yaw * 0.75;
            b.neck.rotation.x += 0.18 - s.raise * 0.25;
            b.head.rotation.y += s.yaw;
            b.hips.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix();
            trunk.copy(b.hips.matrix).multiply(b.spine.matrix).multiply(b.chest.matrix);
            // A captura de repouso olha pros lados. Ao fisgar, acompanha a linha.
            q.setFromRotationMatrix(trunk).multiply(b.neck.quaternion).multiply(b.head.quaternion);
            dir.set(0, 0, 1).applyQuaternion(q);
            const turn = s.focus * (s.yaw - Math.atan2(dir.x, dir.z));
            b.neck.rotation.y += turn * 0.48;
            b.head.rotation.y += turn * 0.52;
            // Punho alinhado com o antebraço, acima do corrimão de 1,09 m.
            const x = -0.087 + 0.14 * s.yaw, y = Math.max(1.248, 1.255 * size.y) + s.raise;
            const z = 0.266 - 0.06 * s.raise;
            grip.setFromAxisAngle(across, -0.85 - s.raise * 1.35);
            goal.set(x / size.x, y / size.y, z / size.z);
            limb(trunk, b.armR, b.foreR, b.handR, goal, pole.set(-0.85, -0.96, -0.4), 0.6, q);
            b.handR.quaternion.copy(q).invert().multiply(grip).multiply(HOLD[0]);
            goal.set((x + 0.169) / size.x, (y - 0.09 * Math.cos(s.pitch) + 0.052 * Math.sin(s.winding)) / size.y,
                (z + 0.09 * Math.sin(s.pitch) + 0.052 * Math.cos(s.winding)) / size.z);
            limb(trunk, b.armL, b.foreL, b.handL, goal, pole.set(0.84, -0.93, -0.35), -0.59, q);
            b.handL.quaternion.copy(q).invert().multiply(grip).multiply(HOLD[1]);
        },
        // Chamado logo após a escrita das juntas. A primeira haste sai da palma e a última
        // determina de onde pende a linha, inclusive quando a vara se curva sob tração.
        hold({ id, x, z, out }, right, left, t, ocean, distance, dt = 0, sound) {
            const yaw = s.yaw + (out < 0 ? Math.PI : 0), dx = Math.sin(yaw), dz = Math.cos(yaw);
            base.set(0, -0.067, 0).applyMatrix4(right);
            m.makeRotationFromEuler(euler.set(-s.pitch, yaw, 0, 'YXZ')).setPosition(base);
            if (distance < 38) {
                handle.setMatrixAt(handle.count++, m);
                tip.set(0.076, -0.09, 0).applyMatrix4(m);
                next.set(0, -0.067, 0).applyMatrix4(left);
                lure.set(0, -0.09, 0.096).applyMatrix4(m);
                section(tip, next, 0.012, metal);
                tip.copy(next);
                tip.x += out * 0.037;
                next.x -= out * 0.031;
                section(tip, next, 0.021, rubber);
            }
            const step = (2.54 + (id % 4) * 0.19) / ROD;
            tip.copy(base);
            for (let i = 0; i < ROD; i++) {
                const u = i / (ROD - 1), a = s.pitch - s.flex * u * u, reach = Math.cos(a) * step;
                next.set(tip.x + reach * dx, tip.y + Math.sin(a) * step, tip.z + reach * dz);
                section(tip, next, 0.017 - 0.009 * u, i === ROD - 1 ? 0xf37a25 : poles[id % poles.length]);
                tip.copy(next);
                if (i === 1 && distance < 38) strand(lure, tip);
            }
            if (distance >= 38) return;
            const far = 6.8 + (id * 3 % 5) + 0.22 * Math.sin(0.8 * t + id);
            const bx = x + (id % 3 - 1) * 0.64 + s.wind + 0.12 * Math.sin(t + id);
            lure.set(bx, 0, z + out * far).lerp(tip, s.retrieved);
            // Mesmo com a vara quase vertical a isca fica do lado de fora da grade.
            lure.z = z + out * Math.max(0.96, out * (lure.z - z) + 0.15 * s.retrieved);
            const sea = ocean.surfaceAt(lure.x, lure.z, t, seaDepth(unwarpZ(lure.x, lure.z), lure.x));
            lure.y = sea + 0.035 - s.dip + s.lift * (LAND_Y + 2.02 - sea) + s.flight * 5.1;
            float.setMatrixAt(float.count++, m.makeTranslation(lure.x, lure.y, lure.z));
            if (s.caught && s.lift > 0.003) {
                const wiggle = Math.sin(t * 19);
                m.makeRotationFromEuler(euler.set(0.26 * wiggle, yaw + 0.76 * Math.sin(9 * t), 0.29 * wiggle, 'YXZ'));
                catchMesh.setMatrixAt(catchMesh.count++, m.setPosition(lure.x, lure.y - 0.19, lure.z));
                next.copy(lure); next.y -= 0.19;
                strand(lure, next);
            }
            const fishBack = s.returning && s.caught;
            if (distance < 18 && dt > 0) {
                if (s.hook >= 0 && s.hook < dt) sound?.('reel', x, z);
                if (s.splash >= 0 && s.splash < dt) sound?.(fishBack ? 'fish' : 'float', lure.x, lure.z);
            }
            if (s.splash >= 0 && s.splash < .85) {
                const age = s.splash;
                const r = .08 + (fishBack ? .88 : .65) * age;
                ripple.setMatrixAt(ripple.count++, m.makeScale(r, 1, r).setPosition(lure.x, sea + .044, lure.z));
                // Gotas em queda livre, no mesmo lote das hastes. A tainha
                // devolvida à água desloca mais água que a boia sozinha.
                if (distance < 18 && age < .48) {
                    for (let i = 0; i < (fishBack ? 6 : 3); i++) {
                        const v = (fishBack ? 1.58 : 1.1) + .15 * (i % 5);
                        const height = age * (v - 4.905 * age);
                        if (height <= 0) continue;
                        const a = i * 2.4 + id, d = age * (.59 + .12 * i);
                        center.set(lure.x + d * Math.sin(a), sea + .04 + height, lure.z + d * Math.cos(a));
                        const radius = .013 - .017 * age;
                        rods.setColorAt(rods.count, color.setHex(0xd8f1f8));
                        rods.setMatrixAt(rods.count++, m.makeScale(radius, .018 + .012 * Math.abs(v - 9.81 * age), radius).setPosition(center));
                    }
                }
            }
            // A linha solta faz uma barriga na direção da chuva. Sob tração fica quase reta.
            const slack = 1 - 0.84 * s.tension;
            base.copy(tip);
            for (let i = 1; i <= LINE; i++) {
                const u = i / LINE, arc = 4 * u * (1 - u) * slack;
                next.lerpVectors(tip, lure, u);
                next.x += arc * s.wind;
                next.y -= arc * 0.29;
                next.z -= arc * s.wind * 0.75;
                strand(base, next);
                base.copy(next);
            }
        },
        end() {
            root.visible = rods.count > 0;
            if (!root.visible) return;
            for (const mesh of root.children) {
                if (mesh === line) continue;
                mesh.visible = mesh.count > 0;
                if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
            }
            rods.instanceColor.needsUpdate = true;
            line.visible = count > 0;
            lineGeo.setDrawRange(0, count);
            if (count) vertices.needsUpdate = true;
        }
    };
}
