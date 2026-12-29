import * as THREE from 'three';
import { modelo, textura, renderer, nivel } from './motor.js';

/** Malha digitalizada com cor, relevo e oclusão próprios, apoiada em y = 0 e centrada. */
export async function peca(id, dir = 'fosseis') {
    const p = `${dir}/${id}`, [g, map, normalMap, orm] = await Promise.all([modelo(`${p}.glb`), textura(`${p}-cor.webp`, { cor: true }), textura(`${p}-relevo.jpg`), textura(`${p}-orm.jpg`)]);
    const m = g.scene.getObjectByProperty('isMesh', true).clone(), r = new THREE.Group();
    m.material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, aoMap: orm, metalness: 0, side: THREE.DoubleSide }); m.castShadow = m.receiveShadow = true;
    r.add(m); m.updateMatrix(); const b = new THREE.Box3().setFromObject(r), c = b.getCenter(new THREE.Vector3()); m.position.sub(new THREE.Vector3(c.x, b.min.y, c.z)); r.userData.dim = b.getSize(new THREE.Vector3()); return r;
}

/** Estúdio de museu: caixas de luz difusa, um refletor com sombra suave e piso escuro. */
export class Vitrine {
    constructor(scene) {
        this.scene = scene; scene.background = new THREE.Color(0x0b0a09); scene.fog = null;
        const s = new THREE.Scene(), cx = (x, y, z, w, h, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
        s.background = new THREE.Color(0x0d0c0b); cx(4, 5, 3, 4, 3, 0xffe9cf, 9); cx(-6, 2.5, 1, 2, 5, 0xbfd4ff, 3.2); cx(0, 3, -6, 6, 1.2, 0xffffff, 5); cx(0, -5, 0, 14, 14, 0x3a2c20, .5);
        const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, .03).texture; scene.environmentIntensity = 1; scene.environmentRotation.set(0, 0, 0); pm.dispose();
        this.foco = new THREE.SpotLight(0xffe6c8, 60, 0, .5, .8, 2); this.foco.castShadow = true; this.foco.shadow.mapSize.setScalar(nivel.sombra); this.foco.shadow.radius = 8; this.foco.shadow.bias = -.0004; this.foco.shadow.normalBias = .02;
        this.piso = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: .62, metalness: 0 })); this.piso.receiveShadow = true;
        this.piso.material.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.0423, .0392, .0353), smoothstep(.25, .98, length(vP)));'); };
        scene.add(this.foco, this.foco.target, this.piso);
    }

    poe(r) {
        this.tira(); this.obj = r; this.scene.add(r); const d = r.userData.dim, R = Math.max(d.x, d.y, d.z); this.foco.position.set(R * 1.3, R * 2.4, R * 1.2); this.foco.target.position.set(0, d.y * .4, 0); this.foco.intensity = 26 * R * R; this.foco.shadow.camera.near = R * .4; this.foco.shadow.camera.far = R * 6; this.piso.scale.setScalar(R * 5); return d;
    }

    tira() { this.obj?.removeFromParent(); this.obj = null; }
}

/** Mira de campo de dois metros, em faixas de 20 cm, para dar escala na cena. */
export function mira() {
    const g = new THREE.Group(), v = new THREE.MeshStandardMaterial({ color: 0xb3261a, roughness: .42 }), b = new THREE.MeshStandardMaterial({ color: 0xe9e5da, roughness: .42 }), f = new THREE.MeshStandardMaterial({ color: 0x55585a, roughness: .35, metalness: .9 });
    const m = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const c = new THREE.CylinderGeometry(.014, .014, .2, 20); for (let i = 0; i < 10; i++) m(c, i % 2 ? b : v, 0, .1 + i * .2, 0); m(new THREE.ConeGeometry(.014, .05, 20), f, 0, 2.025, 0); m(new THREE.CylinderGeometry(.03, .03, .035, 20), f, 0, .86, 0);
    for (let i = 0; i < 3; i++) { const a = i * 2.094, p = m(new THREE.CylinderGeometry(.007, .006, .95, 10), f, Math.sin(a) * .2, .43, Math.cos(a) * .2); p.rotation.set(0, a, 0); p.rotateX(-.44); } return g;
}
