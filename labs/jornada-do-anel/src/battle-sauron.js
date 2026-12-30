/** Armadura articulada de Sauron e arena do duelo no fim do prólogo. */
import * as THREE from 'three';
import { pbrMaterial } from '../../shared/gfx/assets.js';
import { Batch, trs, turned } from './build.js?v=42';
import { addAmbient, halo, makeRing, own } from './world.js?v=45';
import { turnTo } from './actors.js?v=45';

const clamp = THREE.MathUtils.clamp;
const ease = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const BOSS_Z = 26.3;
const WINDUP = 1.45;
const REACH = 3.2;
const OPEN = 3.6;
const FALL = 1.22;

/**
 * Perfis da chapa forjada em metros relativos à junta. Cada seção
 * elíptica controla a largura, profundidade, centro e vinco da silhueta.
 */
function shell(profile, { detail = 32, arc = Math.PI * 2, turn = 0, flutes = 0, depth = .035 } = {}) {
    const positions = [], index = [];
    for (const [y, a, b, center = 0, hem = 0] of profile) {
        for (let i = 0; i <= detail; i++) {
            const u = i / detail;
            const phi = turn + arc * (u - .5);
            const fold = 1 + depth * Math.cos(phi * flutes);
            positions.push(a * Math.sin(phi) * fold, y + hem * Math.cos(phi * 2), center + b * Math.cos(phi) * fold);
        }
    }
    const stride = detail + 1;
    for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < detail; i++) {
        const a = j * stride + i;
        index.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
}

function forgedEdge(points, thickness = .012) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    return new THREE.TubeGeometry(curve, 14, thickness, 6, false);
}

function plateBlade(outline, thickness = .04, bevel = .009) {
    const shape = new THREE.Shape();
    shape.moveTo(...outline[0]);
    for (const point of outline.slice(1)) shape.lineTo(...point);
    shape.closePath();
    const blade = new THREE.ExtrudeGeometry(shape, {
        depth: thickness, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel,
        bevelSegments: 2, steps: 1, curveSegments: 3
    });
    blade.translate(0, 0, -.5 * thickness);
    return blade;
}

function armor(world) {
    const iron = pbrMaterial('rusty_metal_02', {
        color: 0xa2a6ad, roughness: .74, normalScale: .5, envMapIntensity: 1.48, vertexColors: true
    });
    iron.metalness = .64;
    const edge = new THREE.MeshStandardMaterial({
        color: 0x6d737a, roughness: .43, metalness: .86, vertexColors: true
    });
    const leather = pbrMaterial('brown_leather', {
        color: 0x302a29, roughness: .94, normalScale: .7, vertexColors: true
    });
    const mail = pbrMaterial('fabric_pattern_07', {
        color: 0x47484e, normalScale: .8, roughness: .80, vertexColors: true
    });
    mail.metalness = .57;
    const root = new THREE.Group();
    root.name = 'Sauron';
    const band = (batch, coords, x = 0, y = 0, z = 0, tone = 0xa9a9ab, options = {}) => {
        batch.add(iron, shell(coords, options), trs(x, y, z), tone, .64);
    };
    const seam = (batch, points, width = .012, tone = 0x8d929b) => {
        batch.add(edge, forgedEdge(points, width), null, tone);
    };
    const pin = (batch, x, y, z, r = .021, tint = 0xc5b9a6) =>
        batch.add(edge, new THREE.SphereGeometry(r, 8, 5), trs(x, y, z, 0, [1,.93,.51]), tint);

    const body = new Batch();
    body.add(mail, shell([[1.35,.31,.23], [1.7,.41,.29], [2.33,.49,.35], [2.77,.36,.31], [3,.20,.165]]), null, 0x818285, .25);
    // Peitoral abobadado com uma quilha e relevos laterais forjados.
    band(body, [[2.06,.34,.30,-.01,.020], [2.18,.47,.373,.004,.039], [2.36,.52,.407,.018,.044],
        [2.55,.56,.412,.027,.044], [2.70,.56,.36,.018,.068], [2.83,.47,.32,-.014,.057],
        [2.92,.31,.230,-.019,.031]], 0,0,0, 0xb8b6b5, { flutes: 8, depth: .098 });
    band(body, [[2.87,.21,.179], [2.94,.26,.24], [3.04,.22,.197], [3.08,.19,.171]],
        0,0,0, 0x777a80, { flutes: 16, depth: .052 });
    for (let i = 0; i < 4; i++) {
        const y = 1.65 + .125 * i;
        band(body, [[-.060,.385 + .019*i,.258 + .023*i,0,.045], [.015,.419 + .018*i,.291 + .022*i,0,.062],
            [.082,.369 + .020*i,.261 + .025*i,0,.051]], 0,y,0, 0x919194, { flutes: 8, depth: .069 });
    }
    body.add(leather, shell([[1.54,.385,.284], [1.58,.426,.313], [1.69,.407,.287]]), null, 0xa89a82, .33);
    body.add(edge, new THREE.BoxGeometry(.164,.098,.040), trs(0,1.61,.331), 0x999081);
    for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
            const y = 2.27 + .155 * i;
            seam(body, [[side*.042,y+.068,.438], [side*.179,y-.029,.414], [side*.345,y+.014,.322],
                [side*.468,y+.118,.228]], .011, 0x8d8e94);
            pin(body, side*.351,y+.031,.351, .019);
        }
        for (let i = 0; i < 4; i++) {
            const y = 1.43 - i * .104;
            const x = side * (.28 + i*.040);
            const tone = i % 2 ? 0x81838a : 0x98999b;
            band(body, [[-.067,.192,.175,0,.024],[.02,.215,.221,.075,.033],[.10,.177,.191,.068,.024]],
                x,y,.072, tone, { detail: 18, arc: 2.9, turn: side * .6, flutes: 4 });
            pin(body, x,y,.365, .014);
        }
    }
    seam(body, [[0,2.196,.32],[0,2.353,.451],[0,2.623,.476],[0,2.839,.353]], .015);
    root.add(own(body.build({ name: 'couraça cinzelada e faixa de placas' })));

    const legs = [-1, 1].map(side => {
        const thigh = new Batch();
        thigh.add(mail, shell([[-.75,.13,.13],[-.58,.17,.173],[0,.219,.217], [.095,.17,.175]]), null, 0x8a8987, .30);
        band(thigh, [[-.67,.116,.142,.022],[-.55,.179,.190,.014],[-.24,.205,.215,.015],[-.025,.176,.196,0,.054]],
            0,0,0,0xaeadad, { detail: 24, arc: 4.6, turn: side*.25, flutes: 5, depth: .099 });
        seam(thigh, [[0,-.65,.151],[side*.016,-.48,.224],[side*.038,-.22,.244],[side*.06,-.04,.210]], .014);
        const thighMesh = own(thigh.build({ name: 'coxa blindada' }));
        thighMesh.position.set(.27 * side, 1.55, -.015);
        const calf = new Batch();
        band(calf, [[-.71,.132,.123,.022],[-.60,.154,.140,.018],[-.39,.166,.168,-.017],
            [-.22,.175,.178,-.029],[-.08,.151,.157,-.01]], 0,0,0,0x96979a,
        { flutes: 6, depth: .107 });
        band(calf, [[-.147,.091,.112,.065],[-.099,.181,.168,.018],[.031,.198,.211,.049],[.122,.159,.169,.061],
            [.17,.090,.131,.045]], 0,0,0,0x9e9d9d, { detail: 24, arc: 3.95, flutes: 5 });
        seam(calf, [[0,-.649,.151],[0,-.487,.178],[side*.014,-.265,.169],[side*.031,-.124,.172]], .014);
        for (let i = 0; i < 4; i++) {
            const toe = i * .057;
            band(calf, [[-.773,.115 - .012*i,.089,.022],[-.695 + .009*i,.140 - .012*i,.119,.03],
                [-.603 + .050*i,.127 - .011*i,.068,0]], side*.020,-.01,.096 + toe,0x96928f,
            { detail: 20, arc: 4.13, flutes: 5, depth: .05 });
        }
        const calfMesh = own(calf.build({ name: 'greva estriada' }));
        calfMesh.position.y = -.76;
        thighMesh.add(calfMesh);
        root.add(thighMesh);
        return { side, thighMesh, calfMesh };
    });

    const helmet = new Batch();
    band(helmet, [[-.38,.147,.187,-.038],[-.32,.204,.209,-.009],[-.13,.23,.232,-.029],
        [.06,.282,.265,-.027],[.204,.289,.264,-.041],[.331,.243,.23,-.062],[.42,.106,.142,-.056],[.449,.020,.024,-.048]],
        0,0,0,0x82878d, { detail: 36, flutes: 7, depth: .095 });
    // Viseira em camadas: o fundo escuro faz a fenda sem um rosto visível.
    const visor = new THREE.MeshStandardMaterial({ color: 0x131413, roughness: .89, vertexColors: true });
    const slit = [[-.227,.046],[-.109,.022],[-.017,.060],[.017,.060],[.109,.022],[.227,.046],
        [.184,-.042],[.083,-.050],[0,-.022],[-.083,-.050],[-.184,-.042]];
    helmet.add(visor, plateBlade(slit, .026, .004), trs(0,.034,.249));
    for (const side of [-1, 1]) {
        const cheek = [[.025,-.016],[.092,-.074],[.218,-.040],[.238,.033],[.236,-.114],
            [.163,-.272],[.104,-.412],[.049,-.325],[.050,-.184]].map(([x, y]) => [side*x, y]);
        helmet.add(iron, plateBlade(cheek, .074, .013), trs(0,0,.200,-side*.29), 0xa5a7ad, .32);
        seam(helmet, [[side*.049,.096,.293],[side*.134,.077,.282],[side*.215,.117,.246],[side*.277,.178,.173]],
            .014, 0x9c9fa3);
        seam(helmet, [[side*.223,-.07,.220],[side*.145,-.14,.283],[side*.109,-.287,.281],
            [side*.085,-.382,.207]], .009, 0x918f8d);
        for (let i = 0; i < 4; i++) pin(helmet, side*(.17 + i*.026), .162 + i*.023,.239 - i*.028, .013, 0x9c9fa4);
        // As lâminas da coroa saem da carcaça como tiras de aço chanfrado.
        for (let i = 0; i < 3; i++) {
            const outer = .075 + .079 * i;
            const h = .65 + .104 * (2-i);
            const point = [[-.043,0],[.051,.017],[.061,.232],[.011,h*.70],[-.008,h],
                [-.015,h*.71],[-.030,h*.41],[-.076,.171]];
            helmet.add(iron, plateBlade(point, .047, .008), trs(side*outer,.159 - .035*i,-.036 + .083*i,
                side * (.37 + .15*i), .86, -.22 + .058*i, -side*(.090 + .108*i)), 0x91949a, .26);
        }
    }
    helmet.add(edge, plateBlade([[-.038,-.16],[0,-.32],[.038,-.16],[.048,.14],[0,.39],[-.048,.14]], .034, .006),
        trs(0,0,.271), 0xa8aaae, .29);
    const head = own(helmet.build({ name: 'viseira forjada, costuras e pontas laminadas' }));
    head.position.set(0, 3.17, -.01);
    root.add(head);

    const capeGeometry = new THREE.PlaneGeometry(1.1, 2.74, 23, 26);
    const capeMaterial = pbrMaterial('fabric_pattern_07', {
        color: 0x262027, roughness: .98, side: THREE.DoubleSide, repeat: [2,4], normalScale: .38
    });
    const cape = own(new THREE.Mesh(capeGeometry, capeMaterial));
    cape.position.set(0, 1.51, -.36);
    cape.castShadow = !world.low;
    root.add(cape);
    const capePosition = capeGeometry.attributes.position;
    const capeUv = capeGeometry.attributes.uv;

    const arms = [-1, 1].map(side => {
        const mesh = new Batch();
        mesh.add(mail, shell([[-1.06,.103,.12],[-.75,.14,.164],[-.35,.169,.169],[-.12,.225,.207],[.12,.15,.16]]),
            null, 0x919296, .23);
        for (let i = 0; i < 4; i++) {
            const low = i * -.128;
            band(mesh, [[low-.12,.193 - .014*i,.235 - .016*i,.047,.035],[low-.038,.250 - .016*i,.278 - .011*i,.024,.038],
                [low+.106,.274 - .034*i,.238 - .023*i,.050,.047],[low+.166,.151,.157,.021,.033]], side*.073,0,0,
            i % 2 ? 0xa9a8a9 : 0xb6b3b3, { detail: 25, arc: 5.18, turn: side*.54, flutes: 7, depth: .086 });
            pin(mesh, side*(.197 - i*.018),low-.028,.234-i*.015,.019);
        }
        band(mesh, [[-.918,.109,.121,.024],[-.875,.124,.146,.038],[-.700,.164,.192,.013],
            [-.576,.171,.192,-.004],[-.537,.146,.142,.023]], 0,0,0,0xa7a9ac, { flutes: 8, depth: .121 });
        seam(mesh, [[side*.029,-.902,.158],[side*.023,-.782,.198],[side*.064,-.627,.193],[side*.108,-.548,.142]], .009);
        band(mesh, [[-1.025,.096,.103,.064],[-.957,.132,.138,.065],[-.917,.122,.134,.044]], 0,0,0,0x96979b);
        for (let i = 0; i < 4; i++) {
            const x = (i - 1.5) * .054;
            const curl = i % 3 * .014;
            band(mesh, [[-1.157+curl,.022,.022,.05],[-1.129,.026,.027,.092],[-1.066,.031,.039,.107],
                [-.994,.025,.032,.065]], x,0,0,0x93969b, { detail: 12, flutes: 3 });
            pin(mesh, x,-1.042,.145,.013,0x918e87);
        }
        if (side === -1) {
            mesh.add(leather, new THREE.CylinderGeometry(.055,.063,1.21,16), trs(-.012,-1.055,.53,0,1,Math.PI/2), 0x746654,.24);
            for (let i = 0; i < 4; i++) mesh.add(edge, new THREE.TorusGeometry(.056,.012,6,18),
                trs(-.012,-1.055,.12+.225*i), 0x73757b);
            mesh.add(iron, turned([[0,0],[.098,0],[.118,.054],[.114,.09],[.072,.147],[0,.156]], 20),
                trs(-.012,-1.055,-.080,0,1,-Math.PI/2), 0x8a8b8e, .38);
            mesh.add(iron, turned([[.073,0],[.132,.045],[.162,.18],[.146,.421],[.081,.53],[0,.56]], 24),
                trs(-.012,-1.055,1.082,0,1,Math.PI/2), 0xa7a8a9, .47);
            const flange = [[-.01,0],[.086,.036],[.164,.13],[.298,.178],[.246,.238],
                [.277,.304],[.132,.429],[.061,.479],[-.008,.504]];
            for (let i = 0; i < 6; i++) {
                const a = i * Math.PI / 3;
                mesh.add(iron, plateBlade(flange, .043, .011), trs(-.012,-1.055,1.105,0,1,Math.PI/2,a), 0xb1afb0, .36);
            }
        }
        const limb = own(mesh.build({ name: side === -1 ? 'maça flangeada e manopla' : 'manopla do anel' }));
        limb.position.set(side * .61, 2.83, -.02);
        root.add(limb);
        return limb;
    });
    const ring = makeRing(.31);
    ring.position.set(.034, -1.075, .117);
    ring.userData.mesh.rotation.x = Math.PI / 2;
    ring.userData.halo.visible = false;
    arms[1].add(ring);
    const handGlow = halo(0xffbc59, .68, .6);
    handGlow.position.copy(ring.position);
    handGlow.visible = false;
    arms[1].add(handGlow);
    const hand = new THREE.Vector3();
    world.disposers.push(() => {
        for (const material of [iron, edge, leather, mail, visor, capeMaterial, ring.userData.halo.material, handGlow.material]) {
            material.dispose();
        }
    });
    world.group.add(root);
    return {
        root, head, ring, handGlow,
        pose(t, windup, strike, exposed, fall, yaw, z, x, gait, stride) {
            const breath = Math.sin(t * 1.8) * .023;
            root.position.set(x, world.heightAt(x, z) - exposed * .26 - .10 * fall + Math.abs(Math.cos(gait)) * .04 * stride, z);
            root.rotation.set(.04 + .34 * strike + .31 * exposed - 1.48 * fall, yaw, -.46 * fall, 'YXZ');
            head.rotation.x = .15 * windup - .25 * exposed + .08 * Math.sin(t * 2.2);
            arms[0].rotation.set(-.18 - 2.15 * windup + 1.12 * strike + breath, .24 * windup, -.19 - .58 * strike);
            arms[1].rotation.set(.06 - 1.06 * exposed + breath, .06, .19 + .11 * strike);
            handGlow.visible = exposed > .8 && fall === 0;
            for (const { side, thighMesh, calfMesh } of legs) {
                const phase = Math.sin(gait) * side;
                thighMesh.rotation.x = .44 * phase * stride - .4 * exposed;
                calfMesh.rotation.x = .32 * Math.max(0, -phase) * stride + .62 * exposed;
            }
        },
        cloth(t, strike) {
            for (let i = 0; i < capePosition.count; i++) {
                const u = capeUv.getX(i);
                const k = 1 - capeUv.getY(i);
                const x = (u - .5) * (1.06 + k * .76);
                const ripple = Math.sin(t * 3.3 + 9 * u - 2 * k) * .18 + Math.cos(t * 2.4 + 11 * k) * .13;
                const tear = Math.max(0, .092 * Math.sin(u * 83) + .051 * Math.sin(u * 143)) * Math.pow(k, 14);
                const folds = .069 * Math.cos(19 * u + .48*k) + .038 * Math.sin(u * 56 + 3.3 * k);
                capePosition.setXYZ(i, x, 1.36 - 2.69 * k + (.15 * Math.abs(x) + tear) * k,
                    -.053 - k * (.30 + .58 * strike + ripple) + folds * (.35 + k));
            }
            capePosition.needsUpdate = true;
            capeGeometry.computeVertexNormals();
        },
        hand() { return ring.getWorldPosition(hand); }
    };
}

function shockwave(world) {
    const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uAge: { value: 0 }, uImpact: { value: 0 } },
        vertexShader: `
            varying vec2 vUv;
            void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
            varying vec2 vUv;
            uniform float uAge, uImpact;
            void main() {
                vec2 p = 2.0 * vUv - 1.0;
                float d = length(p);
                float rim = 1.0 - smoothstep(.011,.028,abs(d - .971));
                float sweep = (1.0 - smoothstep(.012,.09,abs(d - uAge))) * (.94 - uAge * .52);
                float marks = smoothstep(.86, .91, d) * (1.0 - smoothstep(.94, .98, d))
                    * smoothstep(.86,.91,sin(atan(p.y,p.x) * 24.0));
                float warning = .095 + .69 * rim + .24 * sweep + .42 * marks;
                float impact = (1.0 - smoothstep(.035,.14,abs(d - uAge))) * (1.0 - uAge) * 2.7;
                vec3 color = mix(vec3(1.0,.19,.024), vec3(1.4,.56,.12), uImpact);
                gl_FragColor = vec4(color, mix(warning, impact, uImpact) * (1.0 - step(1.0,d)));
            }
        `
    });
    const geo = new THREE.CircleGeometry(REACH, 60).rotateX(-Math.PI / 2);
    const positions = geo.attributes.position;
    const mesh = own(new THREE.Mesh(geo, material));
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 8;
    world.group.add(mesh);
    world.disposers.push(() => material.dispose());
    return {
        hide() { mesh.visible = false; },
        show(x, z, age, impact) {
            mesh.visible = true;
            mesh.position.set(x, .08, z);
            material.uniforms.uAge.value = age;
            material.uniforms.uImpact.value = impact ? 1 : 0;
            for (let i = 0; i < positions.count; i++) {
                positions.setY(i, world.heightAt(x + positions.getX(i), z + positions.getZ(i)));
            }
            positions.needsUpdate = true;
        }
    };
}

function contactShadow(world) {
    const mesh = own(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.3).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            varying vec2 vUv;
            void main() {
                float d = length(vUv - vec2(.5)) * 2.0;
                float shadow = .42 * (1.0-smoothstep(.13,1.0,d));
                gl_FragColor = vec4(.019,.013,.018,shadow);
            }
        `
    })));
    mesh.renderOrder = -4;
    world.group.add(mesh);
    world.disposers.push(() => mesh.material.dispose());
    return mesh;
}

export function createSauron(world) {
    const suit = armor(world);
    const shadow = contactShadow(world);
    const key = new THREE.PointLight(0xe1cdb9, 31, 8.4, 1.55);
    world.group.add(key);
    const wave = shockwave(world);
    const cinders = addAmbient(world, {
        count: 86, life: 1.4, spread: new THREE.Vector3(.88, .68, .47),
        velocity: new THREE.Vector3(.3, 2.3, -.4), velocitySpread: new THREE.Vector3(1.3, 2, 1.3),
        turbulence: .4, size: [.083, .023], color: 0xff9c41, opacity: .99, additive: true
    }, { follow: false });
    cinders.mesh.visible = false;
    const ring = makeRing(2.15);
    ring.visible = false;
    world.group.add(ring);
    world.disposers.push(() => ring.userData.halo.material.dispose());
    const pickup = world.addInteract({
        id: 'saurons-ring', kind: 'ring', x: 0, z: BOSS_Z - 2, name: 'Um Anel',
        r: 1.7, label: 'Tomar o Anel', done: true, mesh: ring
    });

    const weak = {
        alive: false, solo: true, hp: 3, x: 0, z: 0, group: new THREE.Group(), hero: { height: 0.12 },
        update() { return null; },
        hit() {
            if (!this.alive || --this.hp > 0) return false;
            this.alive = false;
            return true;
        }
    };
    world.goblins.push(weak);
    world.addCollider(0, BOSS_Z, .8, { top: 2.75 });
    const collider = world.colliders.at(-1);
    let x = 0, z = BOSS_Z, yaw = Math.PI;
    let action = 'wait', timer = 0, time = 0, aimX = x, aimZ = z - REACH;
    let windup = 0, swing = 0, exposed = 0, collapse = 0, gait = 0, stride = 0;

    function phase(name) {
        action = name;
        timer = 0;
    }

    const target = { x, z, name: 'Sauron', r: 3.45, kind: 'boss' };
    function place() {
        suit.pose(time, windup, swing, exposed, collapse, yaw, z, x, gait, stride);
        shadow.position.set(x, world.heightAt(x, z) + .023, z);
        shadow.scale.set(1, 1, 1 + .7*collapse);
        key.visible = action !== 'wait' && action !== 'ended';
        key.position.set(x + 2.9, world.heightAt(x,z) + 3.65, z - 3.1);
        collider.x = x;
        collider.z = z;
        collider.r = .8 * (1 - collapse);
        if (action === 'open' || action === 'fallen') {
            const at = suit.hand();
            weak.x = at.x;
            weak.z = at.z;
            weak.group.position.copy(at);
            if (action === 'open') {
                target.x = at.x;
                target.z = at.z;
            }
        }
    }
    place();

    world.updateFns.push((t) => {
        time = t;
        suit.cloth(t, swing);
        place();
        if (ring.visible) {
            ring.position.y = world.heightAt(pickup.x, pickup.z) + .63 + .108 * Math.sin(t * 2.9);
            ring.rotation.y = t * 1.75;
            ring.rotation.x = .21 * Math.cos(t * 1.45);
        }
    });

    return {
        begin() {
            phase('advance');
            world.goalItem = target;
            return { thunder: true, message: 'Sauron entrou no campo de batalha.', objective: 'Enfrente Sauron. Saia do círculo quando a maça subir.' };
        },
        play(dt, player) {
            timer += dt;
            let event;
            stride *= Math.exp(-7 * dt);
            if (action === 'advance') {
                const dx = player.x - x;
                const dz = player.z - z;
                const d = Math.hypot(dx, dz);
                const step = Math.min(dt * 1.85, Math.max(0, d - 3.15));
                yaw = turnTo(yaw, Math.atan2(dx, dz), Math.min(1, dt * 5));
                if (step && d < 14) {
                    const nextX = clamp(x + Math.sin(yaw) * step, -9.5, 9.5);
                    const nextZ = clamp(z + Math.cos(yaw) * step, 5, BOSS_Z);
                    const blocked = world.colliders.some(c => c !== collider && Math.hypot(c.x - nextX, c.z - nextZ) < c.r + .85);
                    if (!blocked && Math.hypot(nextX - x, nextZ - z) > .001) {
                        x = nextX;
                        z = nextZ;
                        gait += dt * 5;
                        stride = Math.min(1, stride + dt * 12);
                    }
                }
                swing *= Math.exp(-5 * dt);
                exposed *= Math.exp(-7 * dt);
                target.x = x;
                target.z = z;
                target.name = 'Sauron';
                target.r = 3.5;
                if (d < 4.1) phase('swing');
            } else if (action === 'swing') {
                if (timer < .66) {
                    yaw = turnTo(yaw, Math.atan2(player.x - x, player.z - z), Math.min(1, dt * 5));
                    aimX = x + 2.3 * Math.sin(yaw) - .49 * Math.cos(yaw);
                    aimZ = z + 2.3 * Math.cos(yaw) + .49 * Math.sin(yaw);
                }
                windup = ease(timer / .68) * (1 - ease((timer - 1.10) / .35));
                swing = ease((timer - 1.12) / .33);
                wave.show(aimX, aimZ, Math.min(1, timer / WINDUP), false);
                if (timer >= WINDUP) {
                    const safe = Math.hypot(player.x - aimX, player.z - aimZ) > REACH
                        || player.y - world.heightAt(player.x, player.z) > .42;
                    weak.alive = true;
                    target.name = 'Manopla do Anel';
                    target.r = 1.7;
                    phase('open');
                    event = { quake: .11, damage: !safe, objective: 'Ataque a mão do Anel enquanto Sauron se recupera.' };
                }
            } else if (action === 'open') {
                if (timer < .52) wave.show(aimX, aimZ, timer / .52, true);
                else wave.hide();
                swing *= Math.exp(-3 * dt);
                exposed = ease(timer / .26);
                if (!weak.alive && !weak.hp) {
                    const at = suit.hand();
                    suit.ring.visible = false;
                    pickup.x = at.x;
                    pickup.z = at.z;
                    cinders.uniforms.uOrigin.value.copy(at);
                    cinders.mesh.visible = true;
                    world.goalItem = { ...pickup, name: 'Um Anel', kind: 'boss' };
                    wave.hide();
                    phase('fallen');
                    event = { reward: 240, quake: .16, thunder: true, message: 'O Anel se soltou da mão de Sauron.' };
                } else if (timer >= OPEN) {
                    weak.alive = false;
                    weak.group.position.set(0, -100, 0);
                    phase('advance');
                    event = { objective: 'Enfrente Sauron. Saia do círculo quando a maça subir.' };
                }
            } else if (action === 'fallen') {
                collapse = ease(timer / FALL);
                if (timer - dt <= FALL && timer > FALL) {
                    ring.position.set(pickup.x, world.heightAt(pickup.x, pickup.z) + .63, pickup.z);
                    pickup.done = false;
                    ring.visible = true;
                    world.goalItem = pickup;
                    event = { objective: 'Tome o Anel.' };
                }
                if (timer > 1.65) {
                    cinders.mesh.visible = false;
                    phase('ended');
                }
            }
            place();
            return event;
        }
    };
}
