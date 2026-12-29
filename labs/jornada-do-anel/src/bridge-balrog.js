/** Balrog vertebrado com pele mineral, chifres curvos e membranas costeladas. */
import * as THREE from 'three';
import { pbrMaterial } from '../../shared/gfx/assets.js';
import { createHero } from '../../shared/gfx/hero.js';
import { addAmbient, own } from './world.js?v=43';

function coalMaterial() {
    const heating = { value: 0.78 };
    const material = pbrMaterial('cliff_side', {
        color: 0x5b4941, repeat: 1.48, normalScale: 1.95, roughness: 0.93,
        envMapIntensity: 0.34, emissive: 0x2f1008
    });
    material.onBeforeCompile = shader => {
        shader.uniforms.heat = heating;
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vChar;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvChar = position;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */ `
            #include <common>
            varying vec3 vChar;
            uniform float heat;
            vec2 charHash(vec2 p) {
                return fract(sin(vec2(dot(p, vec2(151.3, 99.7)), dot(p, vec2(43.7, 231.8)))) * 9783.21);
            }
            float fractures(vec2 p) {
                vec2 i = floor(p), f = fract(p);
                float a = 8.0, b = 8.0;
                for (int x = -1; x <= 1; x++) {
                    for (int y = -1; y <= 1; y++) {
                        vec2 off = vec2(float(x), float(y));
                        vec2 d = off + charHash(i + off) - f;
                        float r = dot(d, d);
                        if (r < a) { b = a; a = r; } else { b = min(b,r); }
                    }
                }
                return b - a;
            }
        `).replace('#include <emissivemap_fragment>', /* glsl */ `
            #include <emissivemap_fragment>
            vec2 seam = vec2(vChar.y * 15.9 + vChar.x * 2.3, (vChar.x + vChar.z * 0.63) * 14.1);
            seam += vec2(0.22 * sin(vChar.z * 77.0), 0.21 * sin(vChar.y * 54.0));
            float bed = sin(seam.x * 0.5 + seam.y * 0.7) * sin(seam.y * 1.36 - seam.x * 0.36);
            float fissure = (1.0 - smoothstep(0.018, 0.082, fractures(seam))) * smoothstep(0.21, 0.82, bed);
            totalEmissiveRadiance += heat * fissure * vec3(1.62, 0.28, 0.033);
        `);
    };
    return { material, heating };
}

/** Afina o tubo pela mesma curva utilizada na geração, sem ponta cônica reta. */
function taper(points, radius, detail, material, end = 0.025) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
    const radial = 9;
    const geometry = new THREE.TubeGeometry(curve, detail, radius, radial, false);
    const positions = geometry.attributes.position;
    const point = new THREE.Vector3();
    const axis = new THREE.Vector3();
    for (let i = 0; i < positions.count; i++) {
        const u = Math.floor(i / (radial + 1)) / detail;
        curve.getPointAt(u, axis);
        const ridge = 1 + 0.085 * Math.sin(56 * u + i * 0.9);
        point.fromBufferAttribute(positions, i).sub(axis).multiplyScalar((end + (1 - end) * (1 - u) ** 0.84) * ridge).add(axis);
        positions.setXYZ(i, point.x, point.y, point.z);
    }
    geometry.computeVertexNormals();
    return own(new THREE.Mesh(geometry, material));
}

function membrane(material, bone, side) {
    const frame = new THREE.Group();
    frame.scale.x = side;
    frame.position.set(side * 1.08, 4.49, -1.0);
    const edge = new THREE.Shape();
    edge.moveTo(0, 0);
    edge.bezierCurveTo(1.4, 2.64, 3.68, 3.6, 5.46, 3.36);
    edge.bezierCurveTo(4.72, 2.4, 4.16, 1.21, 5.58, 0.84);
    edge.bezierCurveTo(4.17, 1.28, 3.4, 0.08, 4.09, -1.71);
    edge.bezierCurveTo(3.34, -0.65, 2.33, -0.44, 2.56, -2.62);
    edge.bezierCurveTo(1.7, -1.77, 1.02, -1.14, 0.02, -0.59);
    const ribs = [
        [[0, 0, 0.15], [1.28, 1.76, 0.39], [3.31, 3.05, 0.19], [5.46, 3.36, 0.0]],
        [[1.15, 1.58, 0.29], [2.68, 2.07, 0.27], [4.78, 0.89, 0.04], [5.58, 0.84, 0.0]],
        [[1.1, 1.44, 0.31], [2.44, 0.8, 0.39], [3.29, -0.3, 0.19], [4.09, -1.71, 0.0]],
        [[0.84, 0.92, 0.24], [1.65, 0.16, 0.3], [2.31, -1.04, 0.2], [2.56, -2.62, 0.0]]
    ];
    const hide = new THREE.ShapeGeometry(edge, 22);
    const positions = hide.attributes.position;
    const uv = hide.attributes.uv;
    for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i), y = positions.getY(i);
        positions.setZ(i, 0.19 * Math.sin(x * 1.2) * Math.cos(y * 1.1));
        uv.setXY(i, x / 4.2, y / 3.7);
    }
    hide.computeVertexNormals();
    frame.add(own(new THREE.Mesh(hide, material)));
    ribs.forEach((rib, i) => frame.add(taper(rib, i ? 0.12 : 0.22, 16, bone)));
    return frame;
}

function blade(material) {
    const shape = new THREE.Shape();
    shape.moveTo(-0.19, 0.32);
    shape.bezierCurveTo(-0.3, 0.85, -0.13, 2.39, 0.18, 3.09);
    shape.quadraticCurveTo(0.43, 2.94, 0.48, 2.58);
    shape.quadraticCurveTo(0.42, 1.35, 0.29, 0.38);
    shape.lineTo(0.65, 0.24);
    shape.lineTo(0.49, 0.08);
    shape.lineTo(0.1, 0.1);
    shape.lineTo(0.12, -0.48);
    shape.lineTo(-0.13, -0.54);
    shape.lineTo(-0.14, 0.1);
    shape.lineTo(-0.49, 0.12);
    shape.lineTo(-0.56, 0.28);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape,
        { depth: 0.12, bevelSize: 0.063, bevelThickness: 0.046, bevelSegments: 2, curveSegments: 10 });
    return own(new THREE.Mesh(geometry, material));
}

export function createBalrog(world) {
    const body = createHero({
        preset: 'giant', detail: world.low ? 1 : 2, height: 6.95, build: 1, fat: 0.25, skin: 0x2a2623,
        hairStyle: 'bald', beard: 'none', top: 'none', bottom: 'loincloth', bottomColor: 0x24201e,
        shoes: 'barefoot', proportions: { shoulders: 1.55, arms: 1.31, neck: 1.5, head: 0.91, hunch: 0.34 },
        face: { jaw: 1.55, brow: 2.3, ear: 0.13, mouthW: 1.23, noseW: 1.24, eye: 0.82, tusks: 1 }
    });
    const { material: coal, heating } = coalMaterial();
    const leather = pbrMaterial('brown_leather', { color: 0x483127, side: THREE.DoubleSide, roughness: 0.96,
        normalScale: 0.78, envMapIntensity: 0.16, emissive: 0x120604 });
    const horn = pbrMaterial('aerial_rocks_02', { color: 0x3c342b, normalScale: 1.36, roughness: 0.91, emissive: 0x160a05 });
    const iron = pbrMaterial('rusty_metal_02', { color: 0x936045, metal: true, roughness: 0.86, emissive: 0x95220b, emissiveIntensity: 0.87 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff9f36).multiplyScalar(1.8), toneMapped: false });
    body.mesh.material = coal;
    const horns = new THREE.Group();
    for (const side of [-1, 1]) {
        const sweep = [[0.37, -0.54, 0.07], [0.73, -0.27, -0.24], [1.19, 0.17, -0.34],
            [1.41, 0.77, -0.24], [1.24, 1.19, -0.08], [0.98, 1.52, 0.03]];
        const curved = taper(sweep.map(([x, y, z]) => [side * x, y, z]), 0.35, 27, horn);
        horns.add(curved);
        const eye = own(new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 7), glow));
        eye.scale.set(1.2, 0.49, 0.6);
        eye.position.set(side * 0.24, -0.64, 0.66);
        eye.rotation.z = side * 0.24;
        horns.add(eye);
    }
    body.attach('head', horns);
    body.attach('handR', blade(iron), { rotation: [0.08, -0.17, -0.46] });
    const wings = [-1, 1].map(side => membrane(leather, horn, side));
    body.object.add(...wings);
    world.group.add(body.object);
    world.disposers.push(() => {
        body.object.traverse(node => {
            if (node.userData.own && node.geometry) node.geometry.dispose();
        });
        body.dispose();
        [coal, leather, horn, iron, glow].forEach(material => material.dispose());
    });
    const fumes = addAmbient(world, {
        count: 128, life: 3.45, spread: new THREE.Vector3(1.34, 0.72, 0.98), velocity: new THREE.Vector3(0.44, 2.05, 0.18),
        velocitySpread: new THREE.Vector3(0.9, 1.27, 0.67), turbulence: 2.35, size: [0.68, 3.9],
        color: 0x362219, opacity: 0.48
    }, { follow: false });
    const embers = addAmbient(world, {
        count: 175, life: 2.55, spread: new THREE.Vector3(1.47, 1.33, 1.07), velocity: new THREE.Vector3(0.28, 3.54, 0.12),
        velocitySpread: new THREE.Vector3(1.32, 1.77, 0.85), turbulence: 1.33, size: [0.15, 0.034],
        color: 0xff883d, opacity: 0.96, additive: true, stretch: 0.27
    }, { follow: false });
    const state = { mode: 'idle', speed: 0, phase: undefined, jaw: 0.12, blend: 0.18 };
    const target = new THREE.Vector3();
    const fireLight = new THREE.PointLight(0xff752c, 166, 36, 1.3);
    world.group.add(fireLight);

    return {
        root: body.object,
        pose(t, dt, heat, attack, falling, player) {
            const at = body.object.position;
            state.mode = falling ? 'fall' : attack === undefined ? 'idle' : 'attack';
            state.phase = attack;
            state.jaw = attack === undefined ? 0.09 : 0.53 * Math.sin(Math.PI * attack);
            body.lookAt(player ? target.set(player.x, player.y + 1.55, player.z) : null);
            body.update(dt, state);
            heating.value = heat;
            iron.emissiveIntensity = 0.42 + heat * 0.44;
            wings.forEach((wing, i) => {
                const side = i ? 1 : -1;
                const spread = falling ? 0.11 : 0.42 + 0.13 * Math.sin(t * 2 + i) + Math.max(0, heat - 1) * 0.12;
                wing.rotation.y = side * spread;
                wing.rotation.z = side * (Math.sin(t * 1.7) * 0.075 - 0.31 * falling);
            });
            fumes.uniforms.uOrigin.value.set(at.x, at.y + 5.6, at.z + 0.34);
            embers.uniforms.uOrigin.value.set(at.x, at.y + 4.15, at.z - 0.55);
            fumes.mesh.visible = embers.mesh.visible = body.object.visible;
            fireLight.position.set(at.x, at.y + 3.95, at.z - 1.22);
            fireLight.intensity = 164 * (0.51 + heat * 0.66 + 0.12 * Math.sin(t * 9.8));
        }
    };
}
