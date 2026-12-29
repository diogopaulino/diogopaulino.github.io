import * as THREE from 'three';
import { modelo, textura, renderer, nivel } from './motor.js';

/** Malha digitalizada com cor, relevo e oclusão próprios, apoiada em y = 0 e centrada. */
export async function peca(id, dir = 'fosseis') {
    const p = `${dir}/${id}`, [g, map, normalMap, orm] = await Promise.all([modelo(`${p}.glb`), textura(`${p}-cor.webp`, { cor: true }), textura(`${p}-relevo.jpg`), textura(`${p}-orm.jpg`)]);
    const m = g.scene.getObjectByProperty('isMesh', true).clone(), r = new THREE.Group();
    m.material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, aoMap: orm, metalness: 0, side: THREE.DoubleSide }); m.castShadow = m.receiveShadow = true;
    r.add(m); m.updateMatrix(); const b = new THREE.Box3().setFromObject(r), c = b.getCenter(new THREE.Vector3()); m.position.sub(new THREE.Vector3(c.x, b.min.y, c.z)); r.userData.dim = b.getSize(new THREE.Vector3()); return r;
}

const FUNDO = 'vec3(.0125, .0112, .0098)';

/** Salão de museu: luz difusa de claraboia, refletor quente com sombra suave, parede em penumbra e piso de pedra. */
export class Vitrine {
    constructor(scene) {
        this.scene = scene; scene.background = null; scene.fog = null;
        const s = new THREE.Scene(), cx = (x, y, z, w, h, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
        s.background = new THREE.Color(0x24211d); cx(3, 6, 3, 5, 4, 0xfff4e6, 8); cx(-6, 3, 1.5, 3, 5, 0xdfe8ff, 4); cx(0, 4, -6, 7, 2, 0xffffff, 5); cx(0, -5, 0, 14, 14, 0x4a4038, .7);
        const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, .03).texture; scene.environmentIntensity = 1; scene.environmentRotation.set(0, 0, 0); pm.dispose();
        this.foco = new THREE.SpotLight(0xfff0de, 60, 0, .5, .8, 2); this.foco.castShadow = true; this.foco.shadow.mapSize.setScalar(nivel.sombra); this.foco.shadow.radius = 3; this.foco.shadow.bias = -.0004; this.foco.shadow.normalBias = .02;
        this.piso = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6f6b66, roughness: .5, metalness: 0 })); this.piso.receiveShadow = true;
        this.piso.material.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, pow(${FUNDO} * 1.55, vec3(1. / 2.2)), smoothstep(.22, .95, length(vP)));`); };
        this.parede = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 v; void main(){ vec3 d = normalize(v); float y = d.y; vec3 c = ${FUNDO} * (1. + 2.1 * exp(-pow((y - .20) / .26, 2.)) * (.72 + .28 * cos(atan(d.x, d.z) * 5.))) * smoothstep(1.1, .25, y); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 400.; gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}` })); this.parede.renderOrder = -2;
        scene.add(this.foco, this.foco.target, this.piso, this.parede);
        const dir = `/labs/shared/assets/tex/rough_plaster_03/${nivel.leve ? '512/' : ''}`, m = this.piso.material; Promise.all([textura(`${dir}diff.${nivel.leve ? 'webp' : 'jpg'}`, { cor: true, repete: true }), textura(`${dir}nor.jpg`, { repete: true }), textura(`${dir}arm.jpg`, { repete: true })]).then(([a, b, c]) => { const v = (t) => { const q = t.clone(); q.repeat.setScalar(5); q.needsUpdate = true; return q; }; m.map = v(a); m.normalMap = v(b); m.roughnessMap = m.aoMap = v(c); m.normalScale.setScalar(.7); m.needsUpdate = true; }).catch(() => {});
    }

    poe(r) {
        this.tira(); this.obj = r; r.traverse((o) => { if (o.isMesh) o.material.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), diffuseColor.rgb, .62);'); }; }); this.scene.add(r); const d = r.userData.dim, R = Math.max(d.x, d.y, d.z); this.foco.position.set(R * 1.3, R * 2.4, R * 1.2); this.foco.target.position.set(0, d.y * .4, 0); this.foco.intensity = 26 * R * R; this.foco.shadow.camera.near = R * .4; this.foco.shadow.camera.far = R * 6; this.piso.scale.setScalar(R * 5); this.parede.scale.setScalar(R * 16); return d;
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
