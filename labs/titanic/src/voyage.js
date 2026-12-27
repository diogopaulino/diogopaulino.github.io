/**
 * voyage — cena externa: navio, mar, céu, iceberg, portos, botes e câmeras de cinema.
 * O navio fica na origem com a proa em +z; quem se move é a água (uFlow), o céu (rumo) e o cenário.
 */
import * as THREE from 'three';
import { createSky } from '../../shared/gfx/sky.js';
import { createSea } from './sea.js';
import { createShip, MID } from './ship.js';
import { createBerg, chipMaterial, iceLamp } from './ice.js';
import { createPlume, createRockets, createStars, glowTex } from './fx.js';
import { loadGLB, loadJSON, tex } from './assets.js';
import { at, T_HIT, T_BREAK, T_SINK, T_LIGHTS, ROCKETS, navigate, astro, keys, power, breakPose } from './history.js';

const KN = .514444;
const D2R = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export async function createVoyage(renderer, opts) {
    const { tier = 'high', software = false } = opts;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, .3, 24000);
    const north = new THREE.Vector3(0, 0, 1);
    const east = new THREE.Vector3(-1, 0, 0);
    const sky = createSky({ renderer, scene, north, east, turbidity: 2.4, rayleigh: 2.1, cloudCover: .4, ground: 0x24343c, envIntensity: 1 });
    sky.dome.material.fragmentShader = sky.dome.material.fragmentShader.replace('sc * star * tw * 1.6', 'sc * star * tw * 0.0');
    scene.add(sky.dome);
    const [ship, extras, ice, starList, port] = await Promise.all([createShip(), loadGLB('extras.glb'), loadGLB('ice.glb'), loadJSON('stars.json'), loadGLB('port.glb').catch(() => null)]);
    ship.attach(scene);
    const stars = createStars(starList);
    scene.add(stars.pts);
    const sea = createSea(renderer, scene, sky, { reflect: tier !== 'low', size: 1024, samples: software ? 0 : tier === 'high' ? 4 : 2, tier });
    sea.uniforms.uSkyLut.value = sky.lut;

    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.castShadow = tier !== 'low';
    sun.shadow.mapSize.setScalar(tier === 'high' ? 4096 : 2048);
    sun.shadow.bias = -.0009;
    sun.shadow.normalBias = .32;
    Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 700 });
    scene.add(sun, sun.target);

    // ---- gente e icebergs
    const P = {};
    extras.updateMatrixWorld(true);
    extras.traverse((o) => { if (o.isMesh) (P[(o.name.split('__')[0] || o.parent.name.split('__')[0])] ??= []).push({ g: o.geometry, m: o.matrixWorld.clone(), n: o.material.name }); });
    const skinMat = { skin: 0xc99a7c, hair: 0x35241a, hat: 0x16161a, scarf: 0x7c2c30, lifebelt: 0xd8cdb2, teak: 0xa9824f, coat: 0xffffff };
    const cloth = {};
    const matOf = (n) => cloth[n] ??= new THREE.MeshStandardMaterial({ color: skinMat[n] ?? 0x888888, roughness: .9 });
    const CO = [0x1b1c22, 0x2a2622, 0x23304a, 0x3a2a20, 0x4a4238, 0x30343a, 0x5a3b30, 0x2c3a30, 0x15161a, 0x6a5c48].map((c) => new THREE.Color(c));
    function crowd(kind, max, parent) {
        const list = P[kind].map((p) => {
            const m = new THREE.InstancedMesh(p.g, matOf(p.n), max);
            m.userData.pre = p.m;
            m.frustumCulled = false;
            m.castShadow = true;
            m.count = 0;
            if (p.n === 'coat') for (let i = 0; i < max; i++) m.setColorAt(i, CO[(i * 7 + kind.length) % CO.length]);
            parent.add(m);
            return m;
        });
        const t = new THREE.Matrix4();
        return { set(i, mat) { for (const m of list) m.setMatrixAt(i, t.multiplyMatrices(mat, m.userData.pre)); }, count(n) { for (const m of list) { m.count = n; m.instanceMatrix.needsUpdate = true; } }, list };
    }
    const berg = createBerg(ice, 'a', scene);
    const field = [['b', -900, 1500, 1.2], ['c', 700, 2300, 1.6], ['a', 1900, 600, 1.1], ['c', -2300, -700, 1.5], ['b', 1200, -1900, 1.4], ['a', -1500, 3600, 1.5], ['b', 420, 900, .7], ['c', -480, -620, .5]].map(([k, x, z, s], i) => { const g = createBerg(ice, k, scene); g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = i * 1.3; return g; });
    // lascas que caem no poço de proa e boiam em volta
    const iceMat = chipMaterial();
    const chipNode = ice.getObjectByName('chip_0');
    const chipMesh = chipNode.isMesh ? chipNode : chipNode.children[0];
    chipMesh.updateWorldMatrix(true, false);
    const chipGeo = plainGeometry(chipMesh);
    chipGeo.center();
    chipGeo.computeBoundingSphere();
    chipGeo.scale(...Array(3).fill(.5 / chipGeo.boundingSphere.radius));
    const CH = 130;
    const chips = new THREE.InstancedMesh(chipGeo, iceMat, CH);
    chips.frustumCulled = false; chips.castShadow = true;
    scene.add(chips);
    const chipR = Array.from({ length: CH }, () => [Math.random(), Math.random(), Math.random(), Math.random(), Math.random()]);

    // ---- multidão: passageiros no Convés dos Botes e nos botes
    const NP = tier === 'low' ? 160 : 420;
    const kinds = ['man', 'woman', 'crew'];
    const people = kinds.map((k) => crowd(k, NP, scene));
    const walkers = Array.from({ length: NP }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const r = (n) => { const s = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return s - Math.floor(s); };
        const aft = r(1) < .55;
        return { k: r(2) < .5 ? 0 : r(2) < .82 ? 1 : 2, x: side * (9.7 + r(3) * 2.3), s: aft ? 150 + r(4) * 58 : 62 + r(4) * 46, ry: r(5) * 6.28, ph: r(6) * 6.28, t0: at(15, 0, 12) + r(7) * 3300 };
    });
    const sitters = ['sit_m', 'sit_w'].map((k) => crowd(k, 420, scene));
    const oars = crowd('oar', 160, scene);
    const seats = [];
    for (let r = 0; r < 7; r++) for (const x of [-.72, 0, .72]) seats.push([x * (r === 0 || r === 6 ? .6 : 1), r]);

    // ---- halos das lâmpadas de convés e do casco (barato e correto à distância)
    const haloN = 150;
    const halos = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 3.4, map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1.1, .72, .4), opacity: .22 }));
    { const p = []; for (let i = 0; i < haloN / 2; i++) for (const sx of [1, -1]) p.push(sx * (13.7 - (i > 62 ? (i - 62) * .3 : 0)), i % 2 ? 16.2 : 13.4, MID - (66 + i * 2.05)); halos.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
    halos.renderOrder = 15;
    ship.group.add(halos);

    // ---- plumas
    const smoke = createPlume({ n: tier === 'low' ? 200 : 520, life: 30, size: [3.4, 24], color: 0x35312d, alpha: .5, vel: [0, 4.4, 0], spread: 1.7, wind: 1 });
    const steam = createPlume({ n: 170, life: 6, size: [1, 9], color: 0xe8ecee, alpha: .42, vel: [0, 13, 0], spread: .8, wind: 1 });
    const spray = createPlume({ n: 260, life: 3.4, size: [1.2, 6.5], color: 0xf2f7fa, alpha: .5, vel: [0, 9, 0], spread: 6, gravity: -7, wind: .3 });
    const dust = createPlume({ n: 170, life: 6, size: [2.5, 15], color: 0x5b554e, alpha: .5, vel: [0, 6, 0], spread: 9, gravity: -1.5, wind: .2 });
    const frost = createPlume({ n: 200, life: 2.6, size: [.5, 5.5], color: 0xeef5f8, alpha: .55, vel: [-2, 3.5, 0], spread: 3, gravity: -5, wind: 1 });
    scene.add(smoke.mesh, steam.mesh, spray.mesh, dust.mesh, frost.mesh);
    const rockets = createRockets(ROCKETS);
    scene.add(rockets.pts, rockets.light);

    // ---- terra: cais de Southampton e costas distantes
    const land = createCoast(scene);
    let quay = null;
    let carpathia = null;
    if (port) {
        const byName = {};
        port.updateMatrixWorld(true);
        const mats = portMaterials();
        for (const c of [...port.children]) {
            c.traverse((o) => { if (o.isMesh) { o.material = mats(o.material.name); o.castShadow = o.receiveShadow = true; } });
            const key = c.name.split('__')[0];
            (byName[key] ??= new THREE.Group()).add(c);
        }
        quay = byName.quay ?? null;
        carpathia = byName.carpathia ?? null;
        for (const g of [quay, carpathia]) if (g) { g.visible = false; scene.add(g); }
    }

    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();
    const m4 = new THREE.Matrix4();
    const m5 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const wind = new THREE.Vector3();
    const smokeLight = new THREE.Color();
    const org = [0, 1, 2, 3].map(() => new THREE.Vector3());
    const flow = new THREE.Vector2();
    let lastT = null;
    let lastSun = 9;
    let lastHead = 999;
    const state = { nav: null, astro: null, night: 0, rocket: 0, speed: 0 };

    const FUN = [75, 111.4, 148.3, 182.8];
    const sect = (s) => (ship.group.children.includes(ship.whole) && ship.whole.visible ? ship.group : s < 141 ? ship.bow : ship.stern) ?? ship.group;

    function setSky(T, nav) {
        const a = astro(T, nav.lat, nav.lon);
        state.astro = a;
        const h = nav.heading * D2R;
        north.set(Math.sin(h), 0, Math.cos(h));
        east.set(-Math.cos(h), 0, Math.sin(h));
        if (Math.abs(a.el - lastSun) > .0035 || Math.abs(nav.heading - lastHead) > 2) {
            lastSun = a.el; lastHead = nav.heading;
            sky.setSun(a.el, a.az);
            sky.uniforms.uMoonDir.value.set(0, -1, 0);
            const day = T / 86400;
            sky.setClouds(T > at(14, 19) ? 0 : .34 + .16 * Math.sin(day * 5.1 + 1));
        }
        state.night = sky.night;
        stars.u.uV.value = ss(-.1, -.24, a.el) * (1 - .0) + ss(-.02, -.1, a.el) * .25;
        stars.u.uT.value = performance.now() / 1000;
        stars.orient(nav.lat * D2R, a.lst, north, east);
        const night = state.night;
        sky.uniforms.uNightTint.value.setRGB(.0082, .0125, .0215);
        if (sky.daylight > .02) {
            sun.color.copy(sky.lightColor); sun.intensity = sky.lightIntensity * .95; sun.shadow.intensity = 1;
            tmp.copy(sky.sunDir); tmp.y = Math.max(tmp.y, .06);
        } else {
            sun.color.setRGB(.74, .84, 1); sun.intensity = .24; sun.shadow.intensity = .45;                  // luz das estrelas, reforçada para leitura
            tmp.set(-.55, .72, .42).normalize();
        }
        sun.position.copy(tmp).multiplyScalar(320);
        const su = sea.uniforms;
        su.uSun.value.copy(sky.daylight > .02 ? sky.sunDir : up);
        su.uSunC.value.copy(sky.lightColor).multiplyScalar(sky.daylight > .02 ? sky.lightIntensity : 0);
        su.uNight.value = night;
        scene.environmentIntensity = lerp(1, 1.9, night);
        // fotômetro: a lente abre no crepúsculo conforme o horizonte escurece; à noite fica travada
        const hz = sky.horizonColor.r * .2126 + sky.horizonColor.g * .7152 + sky.horizonColor.b * .0722;
        state.exposure = lerp(clamp(.92 * Math.sqrt(.385 / Math.max(.004, hz)), .85, 5.4), lerp(3.5, 2.2, power(T)), ss(.45, 1, night));                  // apagadas as luzes, o olho se adapta ao escuro
        smokeLight.copy(sky.lightColor).multiplyScalar(sky.daylight * 1.5).add(sky.zenithColor).multiplyScalar(1).addScalar(.012);
    }

    function wave(T) {
        if (T > at(14, 20)) return keys([[at(14, 20), .22], [at(14, 23), .03], [at(15, 3, 30), .03], [at(15, 5, 0), .2]], T);
        if (T < at(10, 14)) return .06;
        if ((T > at(10, 18) && T < at(10, 20, 30)) || (T > at(11, 10) && T < at(11, 14))) return .16;
        return .62;
    }

    /** Distância percorrida após o choque (m), para levar o iceberg para a popa. */
    const slide = (t) => (t < 0 ? t * 11.4 : t < 180 ? 11 * t - (11 - 3) * t * t / 360 : 11 * 180 - 8 * 90 + 3 * (t - 180) * Math.exp(-(t - 180) / 900));

    function update(T, dt, realDt) {
        const nav = navigate(T);
        state.nav = nav;
        setSky(T, nav);
        const v = nav.kn * KN;
        const dT = lastT === null ? 0 : T - lastT;
        lastT = T;
        const visDt = clamp(dT, -1, 1) * 1 || 0;                              // em tempo acelerado o mar corre no máximo a 60×/s visual
        const vis = Math.sign(visDt) * Math.min(Math.abs(dT), realDt * 3.2);
        flow.y += v * vis;
        const su = sea.uniforms;
        su.uFlow.value.y = flow.y;
        su.uTime.value += Math.min(Math.abs(dT), realDt * 1.6) || realDt * 0;
        su.uSpeed.value = Math.abs(dT) > 600 ? v / (22 * KN) : lerp(su.uSpeed.value, v / (22 * KN), 1 - Math.exp(-realDt * 2));
        const w = wave(T);
        su.uAmp.value = w;
        ship.update(T, dt);
        const broken = T >= T_BREAK;
        const sunk = T > T_SINK + 6;
        ship.group.visible = !broken || true;
        su.uHull.value = broken ? 0 : 1;
        if (broken) su.uSpeed.value = 0;
        const pw = power(T);
        su.uLampC.value.setRGB(.3, .2, .1).multiplyScalar(state.night * pw * (sunk ? 0 : 1) * .25);
        ship.shared.uLamp.value = lerp(.05, .55, state.night);
        ship.shared.uGlow.value = lerp(.04, 1, ss(.12, -.06, state.astro.el));
        halos.material.opacity = .2 * pw * state.night;
        halos.visible = halos.material.opacity > .01 && !broken;

        // redemoinho da ponte, quebra e popa
        const t = T - T_BREAK;
        if (T > at(15, 2, 12) && T < T_SINK + 300) {
            if (!broken) su.uBoil.value.set(0, MID - lerp(95, 128, ss(at(15, 2, 12), T_BREAK, T)), 34, ss(at(15, 2, 12), at(15, 2, 15), T) * .7);
            else su.uBoil.value.set(0, MID - (t < 20 ? 141 : 165), 26 + Math.min(46, t * .5), T < T_SINK ? 1 : Math.exp(-(T - T_SINK) / 90));
        } else su.uBoil.value.w = 0;

        // iceberg
        const ti = T - T_HIT;
        berg.visible = ti > -900 && ti < 5400;
        if (berg.visible) {
            const z = MID - 34 - slide(ti);
            const side = 14 + 26.6;
            const x = -side + ss(-46, -6, -Math.abs(Math.min(0, ti))) * 0 + (ti < 0 ? lerp(side * .86, 0, ss(-42, -3, ti)) : -Math.min(60, Math.max(0, ti - 12) * .22));
            berg.position.set(x, -.2, z);
            berg.rotation.y = ti < 12 ? 0 : (ti - 12) * .0006;
            su.uBerg.value.set(x, z, 34, 1);
        }
        const dawn = T > at(15, 3, 50);
        for (const f of field) f.visible = dawn;
        updateChips(T, ti);

        // fumaça e vapor
        const rel = -v * Math.min(1, Math.abs(dT) / Math.max(1e-3, realDt) > .01 ? 1 : 1);
        wind.set(1.1, .2, rel * .82 - 1.4);
        const heat = T < T_HIT ? (v > .2 ? 1 : .35) : keys([[T_HIT, .9], [T_HIT + 600, .4], [at(15, 1, 30), .2], [at(15, 2, 10), .1], [T_BREAK, .5], [T_BREAK + 20, 0]], T);
        for (let i = 0; i < 3; i++) { sect(FUN[i]).updateMatrixWorld(); org[i].set(0, 43.2, MID - FUN[i] - 4.2).applyMatrix4(sect(FUN[i]).matrixWorld); }
        org[3].copy(org[0]);
        const st = su.uTime.value;
        const alive = (i) => (org[i].y > 1 ? 1 : 0) * (i === 0 && T > at(15, 2, 15, 26) ? 0 : 1) * (i === 1 && T > at(15, 2, 17, 10) ? 0 : 1);
        smoke.set(st, org, [heat * alive(0), heat * alive(1), heat * alive(2), 0], wind, smokeLight);
        const blow = T > T_HIT + 300 && T < at(15, 0, 50) ? 1 - ss(at(15, 0, 40), at(15, 0, 50), T) : 0;
        for (let i = 0; i < 3; i++) org[i].set(0, 42.6, MID - FUN[i] + 1.4).applyMatrix4(ship.group.matrixWorld);
        steam.set(st, org, [blow, blow, blow, 0], wind, tmpColor(smokeLight, state.night * pw * .22));
        const brk = broken ? Math.exp(-Math.max(0, t - 6) / 26) : 0;
        const plunge = broken ? ss(60, 90, t) * (1 - ss(118, 150, t)) : ss(at(15, 2, 14), at(15, 2, 16), T) * .55;
        org[0].set(9, .2, broken ? MID - 146 : MID - 104); org[1].set(-9, .2, broken ? MID - 158 : MID - 112); org[2].set(0, .2, broken ? MID - 150 : MID - 108); org[3].set(4, .2, MID - 170);
        spray.set(st, org, [Math.max(brk, plunge), Math.max(brk, plunge), Math.max(brk, plunge), plunge], wind.set(0, 0, 0), tmpColor(smokeLight, state.night * .06));
        frost.set(st, [org[0].set(-14.6, 6, MID - 48), org[1].set(-14.6, 11, MID - 56), org[2].set(-14.8, 1, MID - 44), org[3].set(-14.8, 1, MID - 62)], ti > -.4 && ti < 13 ? [.8, .6, 1, 1].map((k) => k * ss(-.4, .6, ti) * (1 - ss(7, 13, ti))) : [0, 0, 0, 0], wind.set(0, 0, -v * .55), tmpColor(smokeLight, state.night * .11));
        org[0].set(0, 16, MID - 141); org[1].set(5, 10, MID - 143); org[2].set(-6, 12, MID - 139); org[3].set(0, 22, MID - 141);
        dust.set(st, org, broken && t < 30 ? [1, 1, 1, 1].map((k) => k * (1 - ss(8, 30, t))) : [0, 0, 0, 0], wind, tmpColor(smokeLight, .02));

        tmp.set(13, 24, MID - 60).applyMatrix4(ship.group.matrixWorld);
        state.rocket = rockets.update(T, tmp);
iceLamp.value.set(MID - 60, MID - 205, broken ? 0 : pw * state.night, sunk ? 0 : 1);

        updatePeople(T, st, broken);
        updateSitters(T, st);
        updateScenery(T, nav);
        state.speed = v;
        sky.update(performance.now() / 1000, realDt);
    }
    const tc = new THREE.Color();
    const tmpColor = (c, warm) => tc.copy(c).add(tmpC2.setRGB(1, .72, .42).multiplyScalar(warm));
    const tmpC2 = new THREE.Color();

    function updateChips(T, ti) {
        const on = ti > -1 && ti < 5400;
        chips.visible = on;
        if (!on) return;
        for (let i = 0; i < CH; i++) {
            const [a, b, c, d, e] = chipR[i];
            const s = (i < 70 ? .05 : .16) + d * d * d * (i < 70 ? .3 : .9);
            const t0 = a * 7;
            const t = ti - t0;
            q.setFromAxisAngle(tmp.set(b - .5, c - .5, .4).normalize(), e * 6 + (t > 0 && t < 1.6 ? t * 5 : 0));
            if (i < 70) {                                                        // poço de proa, boreste: s ≈ 42–56 m, convés a +10,5
                const lz = MID - (42 + c * 14);
                const land = new THREE.Vector3(-(4 + b * 6.4), 10.44 + (lz - 80) * .02 + s * .2, lz);
                if (t < 0) tmp.set(0, -90, 0);
                else if (t < 1.6) tmp.set(-14 + (land.x + 14) * (t / 1.6), lerp(19, land.y, (t / 1.6) ** 2), land.z);
                else tmp.copy(land);
                tmp.applyMatrix4(ship.group.matrixWorld);
                if (tmp.y < 0) tmp.y = -50;
            } else {
                if (t < 0) tmp.set(0, -90, 0);
                else tmp.set(-(16 + b * 26 + t * .05), s * .1, MID - 40 - c * 60 - Math.min(slide(Math.max(0, t)), 900) * .97);
            }
            m4.compose(tmp, q, tmp2.setScalar(s));
            chips.setMatrixAt(i, m4);
        }
        chips.instanceMatrix.needsUpdate = true;
    }

    /** Ocupação do Convés dos Botes: cresce a partir de 00:12 e recua para a popa quando a água chega. */
    function updatePeople(T, st, broken) {
        const n = [0, 0, 0];
        const near = camera.position.length() < 900;
        const boarding = T < at(10, 12, 40) || (T > at(15, 0, 10) && T < T_BREAK + 85);
        if (near && boarding) {
            for (const w of walkers) {
                if (T > at(14, 0) && T < w.t0) continue;
                let s = w.s;
                if (T > at(15, 1, 50)) s = Math.max(s, lerp(62, 172, ss(at(15, 1, 50), at(15, 2, 14), T)) + (w.ph * 5.4));
                const sec = broken ? (s < 141 ? null : ship.stern) : ship.group;
                if (!sec) continue;
                if (s > 210 && s < 232) s = 200 + (w.ph * 1.4);
                const sway = Math.sin(st * .22 + w.ph);
                tmp.set(w.x, 18.38, MID - s + sway * .6);
                q.setFromAxisAngle(up, w.ry + sway * .5);
                m5.compose(tmp, q, tmp2.setScalar(.96 + (w.ph % 1) * .08));
                m4.multiplyMatrices(sec.matrixWorld, m5);
                if (m4.elements[13] < -.3) continue;
                people[w.k].set(n[w.k]++, m4);
            }
        }
        people.forEach((p, i) => p.count(n[i]));
    }

    function updateSitters(T, st) {
        const n = [0, 0];
        let o = 0;
        for (const [bi, b] of ship.boats.entries()) {
            if (!b.load || b.roofed || !b.g.visible) continue;
            const total = Math.min(seats.length, Math.ceil(b.people / 65 * 21) + 2);
            const k = Math.floor(total * b.load);
            b.g.updateMatrixWorld();
            const L = b.cut || b.col ? .84 : 1;
            for (let i = 0; i < k; i++) {
                const [x, r] = seats[(i * 8) % 21];
                const wm = (i * 5 + bi) % 3 !== 0 && !b.cut ? 1 : 0;
                m5.makeRotationY(((i * 1.7) % .8) - .4 + (r > 3 ? Math.PI : 0)).setPosition(x * (b.col ? .8 : 1), .3, (r - 3) * 1.12 * L);
                m4.multiplyMatrices(b.g.matrixWorld, m5);
                if (n[wm] < 420) sitters[wm].set(n[wm]++, m4);
            }
            if (b.afloat && b.rowing > 0) {
                for (let j = 0; j < 6; j++) {
                    const side = j % 2 ? 1 : -1;
                    const ph = st * 1.5 * b.rowing + bi;
                    const sw = Math.sin(ph) * .42;
                    const dip = -.16 - .1 * Math.max(0, Math.cos(ph)) + .1;
                    m5.makeRotationFromEuler(new THREE.Euler(0, sw * side + (side > 0 ? 0 : Math.PI), dip, 'YXZ')).setPosition(side * 1.15 * (b.cut ? .8 : 1), .92, (Math.floor(j / 2) - 1) * 1.7);
                    m4.multiplyMatrices(b.g.matrixWorld, m5);
                    if (o < 160) oars.set(o++, m4);
                }
            }
        }
        sitters.forEach((s, i) => s.count(n[i]));
        oars.count(o);
    }

    function updateScenery(T, nav) {
        const dS = T / 60;                                                      // minutos desde a partida
        if (quay) {
            quay.visible = T < at(10, 12, 25);
            const run = T < 420 ? T * T * .0022 : 388 + (T - 420) * 3.4;
            quay.position.set(-16.6 - ss(60, 500, T) * 26, 0, -run);
        }
        const show = (id, a, b, x, z) => land.show(id, T > a && T < b, x, z);
        show('soton', 0 - 1, at(10, 14, 30), 0, -T * 1.2 % 9000);
        show('cherbourg', at(10, 17, 40), at(10, 21), 0, 0);
        show('queenstown', at(11, 10, 30), at(11, 15), 0, 0);
        void dS; void nav;
        if (carpathia) {
            carpathia.visible = T > at(15, 3, 30);
            carpathia.position.set(330, 0, lerp(-2600, -60, ss(at(15, 3, 30), at(15, 4, 5), T)));
            carpathia.rotation.y = -.35;
        }
    }

    return { scene, camera, sky, sea, ship, sun, state, update, berg, field, rockets, halos, stars, renderer, software, dispose() { sea.dispose(); sky.dispose(); } };
}

/** Malha comprimida (inteiros + matriz do nó) convertida para metros, para servir de instância. */
function plainGeometry(mesh) {
    const g = new THREE.BufferGeometry();
    const src = mesh.geometry;
    if (src.index) g.setIndex(src.index);
    const v = new THREE.Vector3();
    for (const [k, a] of Object.entries(src.attributes)) {
        const out = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
        g.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize));
    }
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); p.setXYZ(i, v.x, v.y, v.z); }
    return g;
}

function portMaterials() {
    const C = { q_stone: [0xb7ae9d, .92, 'concrete', 3], q_brick: [0xb08a78, .9, 'brick', 2.4], q_roof: [0x70757a, .62, 'plates', 3], q_wood: [0xa58a68, .85, 'planks', 2], q_glass: [0x1b2228, .15], q_iron: [0x2a2d30, .6], q_white: [0xd9d4c6, .7, 'plates', 4], c_black: [0x0c0d0f, .82, 'plates', 5], c_white: [0xe9e5da, .55, 'plates', 5], c_red: [0x9a3a2a, .55, 'plates', 5], c_top: [0x111112, .7], c_deck: [0xffffff, .8, 'planks', 2], c_boot: [0x6a2620, .7, 'plates', 5], c_mast: [0xb98b4e, .6], c_win: [0xffc070, .4] };
    const cache = {};
    return (n) => {
        if (cache[n]) return cache[n];
        const [color, roughness, t, s] = C[n] ?? [0x888888, .7];
        const m = cache[n] = n === 'c_black' ? new THREE.MeshPhysicalMaterial({ color, roughness, specularIntensity: .12 }) : new THREE.MeshStandardMaterial({ color, roughness });
        if (t) { m.normalMap = tex(t + '_n', s); if (t !== 'plates') m.map = tex(t + '_d', s, true); else m.normalScale.setScalar(.5); }
        return m;
    };
}

/** Costas: faixas de colinas a 1,5–6 km, com campo, sebes e falésia por altura e declividade. */
function createCoast(scene) {
    const mk = (seed, x0, x1, hgt, cliff, green) => {
        const nu = 220;
        const nv = 26;
        const g = new THREE.PlaneGeometry(1, 1, nu, nv);
        const p = g.attributes.position;
        const col = new Float32Array(p.count * 3);
        const n = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233 + seed) * 43758.5453; return s - Math.floor(s); };
        const vn = (x, y) => { const i = Math.floor(x); const j = Math.floor(y); const f = x - i; const h = y - j; const u = f * f * (3 - 2 * f); const v = h * h * (3 - 2 * h); return lerp(lerp(n(i, j), n(i + 1, j), u), lerp(n(i, j + 1), n(i + 1, j + 1), u), v); };
        const c = new THREE.Color();
        for (let i = 0; i < p.count; i++) {
            const u = p.getX(i) + .5;
            const v = p.getY(i) + .5;
            const a = lerp(x0, x1, u);
            const r = 2100 + v * 3400 + vn(u * 14, 3) * 700;
            const h = -4 + (ss(0, .12, v) * cliff + ss(.05, .9, v) * hgt) * (.35 + .9 * vn(u * 22, v * 3 + 5) + .25 * vn(u * 70, v * 9)) ;
            p.setXYZ(i, Math.sin(a) * r, h, Math.cos(a) * r);
            const f = vn(u * 260, v * 34);
            c.set(green).lerp(new THREE.Color(0x4c5a34), f > .55 ? .6 : .1).lerp(new THREE.Color(0x29331f), f > .8 ? .8 : 0);
            c.lerp(new THREE.Color(0x7d8f96), .34);                          // ar entre a costa e a câmera
            if (v < .09) c.set(0x7e766a).multiplyScalar(.7 + .5 * f);
            col.set([c.r, c.g, c.b], i * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
        m.visible = false;
        m.frustumCulled = false;
        scene.add(m);
        return m;
    };
    const L = { soton: [mk(3, .5, 2.7, 46, 8, 0x66793f), mk(8, -2.7, -.5, 38, 6, 0x6c7d45)], cherbourg: [mk(12, 1.3, 3.6, 120, 14, 0x5f7040)], queenstown: [mk(21, .1, 2.6, 130, 34, 0x5f8a3c), mk(29, 3.2, 4.4, 90, 30, 0x66903f)] };
    return { show(id, on, x, z) { for (const m of L[id]) { m.visible = on; m.position.set(x, 0, z); } } };
}
