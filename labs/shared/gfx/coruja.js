import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const url = new URL('../assets/coruja.glb', import.meta.url).href;
let request;

// Personagem de cenário. O pivô de cada peça está no GLB. A cabeça
// acompanha o jogador sem girar o tronco, com os olhos presos ao crânio.
export function perch(parent, x, y, z, yaw) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.y = yaw;
    parent.add(pivot);
    let head, eyes, body, time = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    request ??= new GLTFLoader().loadAsync(url).then(({ scene }) => {
        const feathers = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 });
        const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .24 });
        scene.traverse(part => {
            if (!part.isMesh) return;
            part.material = part.name === 'Olhos' ? glass : feathers;
            part.receiveShadow = true;
            part.castShadow = part.name !== 'Olhos';
        });
        return scene;
    });
    request.then(scene => {
        const model = scene.clone();
        head = model.getObjectByName('Cabeca');
        eyes = model.getObjectByName('Olhos');
        body = model.getObjectByName('Plumagem');
        head.attach(eyes);
        pivot.add(model);
    }).catch(() => { request = null; pivot.removeFromParent(); });

    return (dt, player) => {
        if (!head) return;
        const dx = player.x - x, dz = player.z - z;
        const distance2 = dx * dx + dz * dz;
        pivot.visible = distance2 < 42 * 42;
        if (!pivot.visible || still) return;
        time += dt;
        const a = Math.atan2(dx, dz) - yaw;
        const tracking = distance2 < 10 * 10;
        const desired = tracking ? THREE.MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.65, 1.65)
            : .45 * Math.sin(time * .89);
        head.rotation.y = THREE.MathUtils.damp(head.rotation.y, desired, 5.2, dt);
        head.rotation.z = tracking ? .15 * Math.sin(time * 1.7) : 0;
        const lift = .003 * Math.sin(time * 3.1);
        body.scale.y = 1 + lift * 2.5;
        head.position.y = 1.187 + lift;
        eyes.scale.y = THREE.MathUtils.clamp(Math.abs((time % 4.7) - 2) * 11, .065, 1);
    };
}
