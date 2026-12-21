/**
 * Boia de cortiça com tiras de lona e cabo de segurança. Malhas autorais
 * em metros, exportadas do Blender 4.3.2 com cores de vértice em glTF.
 * Um único desenho instanciado por conjunto, inclusive no perfil leve.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function installLifebuoys(parent, positions, low) {
    const file = low ? 'lifebuoy-low.glb' : 'lifebuoy.glb';
    let geometry;
    try {
        const model = await new GLTFLoader().loadAsync(new URL('../assets/' + file, import.meta.url).href);
        geometry = model.scene.children[0].geometry;
        model.scene.children[0].material.dispose();
    } catch {
        // Em caso de falha de rede, os pontos de salvamento continuam marcados.
        geometry = new THREE.TorusGeometry(0.33, 0.09, 6, 24);
    }
    const hasColors = !!geometry.attributes.color;
    const material = new THREE.MeshStandardMaterial({
        color: hasColors ? 0xffffff : 0xdb4c20, vertexColors: hasColors, roughness: 0.76
    });
    const rings = new THREE.InstancedMesh(geometry, material, positions.length);
    rings.name = 'Boias de salvamento';
    rings.castShadow = rings.receiveShadow = true;
    const m = new THREE.Matrix4();
    positions.forEach(([x, y, z, angle = 0], index) => {
        rings.setMatrixAt(index, m.makeRotationY(angle).setPosition(x, y, z));
    });
    parent.add(rings);
}
