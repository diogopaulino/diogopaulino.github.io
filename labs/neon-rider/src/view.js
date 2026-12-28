/**
 * Montagem da cena: carrega as peças, troca a luz de bairro em bairro e desenha o quadro em três
 * passes (espelho do asfalto → cena em HDR → pós-processamento).
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Cars, Decals, Glows, Rider, Street, readKit } from './actors.js?v=30';
import { City } from './city.js?v=30';
import { Rain, Sparks, Trail } from './effects.js?v=30';
import { shared } from './glsl.js?v=30';
import { Post } from './post.js?v=30';
import { Road } from './road.js?v=30';
import { Sky } from './sky.js?v=30';
import { corridorTexture, noiseTexture, signAtlas } from './textures.js?v=30';

const color = new THREE.Color();
const mix = (target, a, b, t) => target.setHex(a).lerp(color.setHex(b), t);

export class View {
    constructor(canvas, quality) {
        this.quality = quality;
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
        this.renderer.autoClear = true;
        this.renderer.toneMapping = THREE.NoToneMapping;
        this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
        this.renderer.info.autoReset = false;
        this.scene = new THREE.Scene();
        this.scene.matrixWorldAutoUpdate = true;
        this.camera = new THREE.PerspectiveCamera(60, 1, 0.12, 1400);
        this.wind = 0;
        this.blend = {};
        this.velocity = new THREE.Vector3();
    }

    async load(progress) {
        const loader = new GLTFLoader();
        let done = 0;
        const get = name => loader.loadAsync(new URL(`../assets/${name}.glb`, import.meta.url).href).then(g => { progress(++done / 3); return readKit(g); });
        const [bike, cars, street] = await Promise.all([get('moto'), get('carros'), get('rua')]);
        this.kit = { ...bike, ...cars, ...street };
    }

    build() {
        const { renderer, scene, quality, kit } = this;
        shared.uNoise.value = noiseTexture();
        shared.uCorridor.value = corridorTexture();
        const signs = signAtlas(renderer, quality.id === 'low' ? 0.5 : 1);
        this.city = new City(scene, quality, signs, { ar: kit.ar.geometry, agua: kit.agua.geometry, antena: kit.antena.geometry });
        this.road = new Road(scene, quality);
        this.sky = new Sky(scene);
        this.decals = new Decals(scene);
        this.glows = new Glows(scene);
        this.street = new Street(scene, kit, quality, this.glows);
        this.cars = new Cars(scene, kit, this.glows, this.decals);
        this.rider = new Rider(scene, kit);
        this.sparks = new Sparks(scene, quality.sparks);
        this.trail = new Trail(scene);
        this.rain = new Rain(scene, quality.rain);
        this.post = new Post(renderer, quality);
    }

    setCourse(course) {
        this.course = course;
        this.city.setCourse(course);
        this.road.setCourse(course);
        this.street.setCourse(course);
        this.trail.reset();
        this.sparks.clear();
    }

    resize(w, h, ratio) {
        this.renderer.setPixelRatio(ratio);
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        const pw = Math.floor(w * ratio), ph = Math.floor(h * ratio);
        this.post.setSize(pw, ph);
        this.road.setSize(pw, ph);
    }

    /** Neblina, chuva e cor dominante do ponto s da pista. */
    atmosphere(s, dt) {
        const { a, b, t } = this.course.blend(s, this.blend);
        const k = t * t * (3 - 2 * t);
        mix(shared.uFogC.value, a.fog, b.fog, k);
        mix(shared.uFogZ.value, a.zenith, b.zenith, k);
        mix(this.sky.uniforms.uGlow.value, a.neonA, b.neonA, k).multiplyScalar(0.34);
        mix(this.rain.uniforms.uTone.value, a.lamp, b.lamp, k);
        shared.uFogD.value = a.density + (b.density - a.density) * k;
        this.sky.uniforms.uBridge.value = (a.id === 3 ? 1 - k : 0) + (b.id === 3 ? k : 0);
        const dry = (a.id === 1 ? 1 - k : 0) + (b.id === 1 ? k : 0);
        const rain = Math.max(0, 1 - dry * 1.6);
        const u = this.rain.uniforms.uAmount;
        u.value += (rain - u.value) * Math.min(1, dt * 4);
        this.tunnel = dry;
    }

    /**
     * pose: ver actors.js#Rider.draw · alpha: fração do passo de física · fx: { speed, nitro, shock, vhs, time }
     */
    draw({ pose, traffic, alpha, dt, fx }) {
        const { course, camera, renderer, post } = this;
        shared.uTime.value = post.uniforms.uTime.value = fx.time;
        this.city.update(pose.s);
        this.road.update(pose.s);
        this.street.update(pose.s);
        this.atmosphere(pose.s, dt);
        this.glows.begin();
        this.decals.begin();
        this.rider.draw(pose, dt, course);
        const { tail, root } = this.rider;
        this.decals.add(root.position.x, root.position.z, -root.rotation.y, 0.024, 0.50, 1.22, 0, 0, 0, 0, 0.88);
        const brake = pose.brake > 0.05 ? 1 : 0;
        this.glows.add(tail.x, tail.y, tail.z, 0.42 + brake * 0.35, 0.9 + brake * 1.5, 0.04, 0.03);
        this.cars.draw(traffic, course, alpha, pose.s);
        this.street.drawTapes(traffic.tapes, pose.s, fx.time);
        this.glows.end();
        this.decals.end();
        this.sparks.update(dt);
        this.trail.update(dt, tail, fx.trail, camera);
        const a = -root.rotation.y;
        this.velocity.set(Math.sin(a) * pose.v, 0, -Math.cos(a) * pose.v);
        this.rain.uniforms.uVel.value.copy(this.velocity);
        this.rain.mesh.visible = this.rain.uniforms.uAmount.value > 0.02;

        camera.updateMatrixWorld();
        this.sky.mesh.position.copy(camera.position);
        shared.uCam.value.copy(camera.position);
        renderer.info.reset();
        const light = [this.street, this.cars, this.rider];
        for (const o of light) o.mirror(true);
        this.road.renderMirror(renderer, this.scene, camera, [this.rain.mesh, this.decals.mesh]);
        for (const o of light) o.mirror(false);
        renderer.setRenderTarget(post.scene);
        renderer.render(this.scene, camera);
        const u = post.uniforms;
        u.uSpeed.value = fx.speed;
        u.uShock.value = fx.shock;
        u.uVhs.value = fx.vhs;
        u.uFade.value = fx.fade ?? 1;
        post.render();
    }
}
