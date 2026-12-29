/**
 * voyage — cena externa: navio, mar, céu, iceberg, portos, botes e câmeras de cinema.
 * O navio fica na origem com a proa em +z; quem se move é a água (uFlow), o céu (rumo) e o cenário.
 */
import * as THREE from 'three';
import { createAtmosphere } from './atmosphere.js?v=8';
import { createSea } from './sea.js?v=8';
import { createSurge } from './surge.js?v=8';
import { createSplash } from './splash.js?v=8';
import { createShip, MID } from './ship.js?v=8';
import { createPort, createCalls, landMaterial } from './port.js?v=8';
import { createIce, iceLamp } from './ice.js?v=8';
import { createCollision, swing } from './collision.js?v=8';
import { createPlume, createRockets, createStars, glowTex } from './fx.js?v=8';
import { loadGLB, loadJSON, tex } from './assets.js?v=8';
import { createPeople } from './people.js?v=8';
import { createBreakup } from './breakup.js?v=8';
import { at, T_HIT, T_BREAK, T_SINK, T_LIGHTS, ROCKETS, navigate, astro, keys, power, breakPose, attitude } from './history.js?v=8';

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
    const sky = createAtmosphere({ renderer, scene, north, east, tier, software });
    const [ship, ice, starList] = await Promise.all([createShip(), loadGLB('ice.glb'), loadJSON('stars.json')]);
    ship.attach(scene);
    const stars = createStars(starList);
    scene.add(stars.pts);
    const surge = createSurge(renderer, { tier, time: 6000 });
    const sea = createSea(renderer, scene, sky, { reflect: tier !== 'low', size: 1024, samples: software ? 0 : tier === 'high' ? 4 : 2, tier, surge });

    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.castShadow = tier !== 'low';
    sun.shadow.mapSize.setScalar(tier === 'high' ? 4096 : 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 700;
    scene.add(sun, sun.target);
    const sunDir = new THREE.Vector3(0, 1, 0);
    /**
     * De longe o mapa de sombra cobre o navio inteiro (300 m). A bordo cobre 140 m à frente da câmera, com o dobro da nitidez
     * e folga menor: sem isso o sol vaza no alto das paredes dos passeios cobertos.
     */
    function fitShadow() {
        const p = camera.position;
        const aboard = Math.abs(p.x) < 26 && Math.abs(p.z) < 142 && p.y < 42;
        const half = aboard ? 70 : 150;
        const cam = sun.shadow.camera;
        if (cam.right !== half) {
            Object.assign(cam, { left: -half, right: half, top: half, bottom: -half });
            cam.updateProjectionMatrix();
            sun.shadow.bias = aboard ? -.00016 : -.0006;
            sun.shadow.normalBias = aboard ? .07 : .2;
        }
        sun.target.position.set(0, 0, 0);
        if (aboard) {
            camera.getWorldDirection(sun.target.position).setY(0).normalize().multiplyScalar(42).add(p);
            const step = 8;                                                   // anda de 8 em 8 m, para a sombra não tremer com a câmera
            sun.target.position.set(Math.round(sun.target.position.x / step) * step, 12, Math.round(sun.target.position.z / step) * step);
        }
        sun.position.copy(sunDir).multiplyScalar(320).add(sun.target.position);
        sun.target.updateMatrixWorld();
    }

    // ---- icebergs
    const frozen = createIce(ice, scene, { tier, sea: sea.uniforms });
    const { berg, field } = frozen;
    const crash = createCollision(scene, ship.group, frozen, { tier });

    // ---- as 2.208 pessoas
    const people = await createPeople({ ship, scene, tier });

    // ---- halos das lâmpadas de convés e do casco (barato e correto à distância)
    const haloN = 150;
    const halos = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 3.4, map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1.1, .72, .4), opacity: .22 }));
    { const p = []; for (let i = 0; i < haloN / 2; i++) for (const sx of [1, -1]) p.push(sx * (13.7 - (i > 62 ? (i - 62) * .3 : 0)), i % 2 ? 16.2 : 13.4, MID - (66 + i * 2.05)); halos.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
    halos.renderOrder = 15;
    ship.group.add(halos);

    // ---- plumas
    const smoke = createPlume({ n: tier === 'low' ? 200 : 520, life: 30, size: [3.4, 24], color: 0x35312d, alpha: .5, vel: [0, 4.4, 0], spread: 1.7, wind: 1 });
    const steam = createPlume({ n: 170, life: 6, size: [1, 9], color: 0xe8ecee, alpha: .42, vel: [0, 13, 0], spread: .8, wind: 1 });
    const splash = createSplash(scene, sea, surge, tier);
    const dust = createPlume({ n: 90, life: 5, size: [1.6, 8], color: 0x2c2926, alpha: .22, vel: [0, 6, 0], spread: 9, gravity: -1.5, wind: .2 });

    scene.add(smoke.mesh, steam.mesh, dust.mesh);
    const rockets = createRockets(ROCKETS, tier);
    const breakup = createBreakup(scene, { tier, sea });
    const flare = new THREE.PointLight(0xffffff, 0, 0, 1.6);               // foguetes e arcos da quebra nunca coincidem: uma luz serve aos dois
    scene.add(rockets.pts, flare);

    // ---- terra: cais de Southampton e costas distantes
    const air = { k: { value: 1 / 11000 }, c: { value: sky.horizonColor } };
    const land = createCoast(scene, air);
    let harbour = null;
    let docking = null;
    /** O cais (3 MB) só existe até 12h25 do dia 10: chega depois da abertura, ou antes se a cena pedir. */
    const dock = () => docking ??= loadGLB('port.glb', true).then((g) => { harbour = createPort(g, scene, ship.shared.uPixel, air); loadGLB('town.glb', true).then((c) => harbour.town(c, tier === 'low')).catch(() => {}); }).catch(() => {});

    let calls = null;
    let calling = null;
    /** Cherbourg e Queenstown: só vêm quando a viagem chega perto da hora. */
    const visit = () => calling ??= Promise.all([loadGLB('calls.glb', true), loadJSON('calls-points.json')]).then(async ([g, p]) => { calls = await createCalls(g, scene, ship.shared.uPixel, air); people.visit(p); }).catch(() => {});

    const tmp = new THREE.Vector3();
    const wind = new THREE.Vector3();
    const smokeLight = new THREE.Color();
    const org = [0, 1, 2, 3].map(() => new THREE.Vector3());
    const flow = new THREE.Vector2();
    let lastT = null;
    let lastSun = 9;
    let lastHead = 999;
    const state = { nav: null, astro: null, night: 0, rocket: 0, arc: 0, speed: 0, walking: false };

    const FUN = [75, 111.4, 148.3, 182.8];
    const sect = (s) => (ship.group.children.includes(ship.whole) && ship.whole.visible ? ship.group : s < 141 ? ship.bow : ship.stern) ?? ship.group;

    function setSky(T, nav) {
        const a = astro(T, nav.lat, nav.lon);
        state.astro = a;
        const h = nav.heading * D2R;
        north.set(Math.sin(h), 0, Math.cos(h));
        east.set(-Math.cos(h), 0, Math.sin(h));
        if (Math.abs(a.el - lastSun) > .0006 || Math.abs(nav.heading - lastHead) > .5) {
            lastSun = a.el; lastHead = nav.heading;
            sky.setSun(a.el, a.az);
        }
        sky.setWeather(T);
        sky.setBodies(T, nav.lat * D2R, a.lst);
        state.night = sky.night;
        stars.u.uV.value = ss(-.1, -.24, a.el) * (1 - .0) + ss(-.02, -.1, a.el) * .25;
        stars.u.uT.value = performance.now() / 1000;
        stars.orient(nav.lat * D2R, a.lst, north, east);
        const night = state.night;
        if (sky.daylight > .02) {
            sun.color.copy(sky.lightColor); sun.intensity = sky.lightIntensity * .95; sun.shadow.intensity = 1;
            tmp.copy(sky.sunDir); tmp.y = Math.max(tmp.y, .06);
        } else {
            sun.color.setRGB(.74, .84, 1); sun.intensity = .24 * night; sun.shadow.intensity = .45;                  // luz das estrelas, reforçada para leitura
            tmp.set(-.55, .72, .42).normalize();
        }
        sunDir.copy(tmp).normalize();
        fitShadow();
        const su = sea.uniforms;
        su.uSun.value.copy(sky.sunDir);
        su.uSunC.value.copy(sky.lightColor).multiplyScalar(sky.lightIntensity);
        su.uNight.value = night;
        scene.environmentIntensity = lerp(1.15, 2.3, night);
        // fotômetro: a lente abre no crepúsculo conforme o horizonte escurece; à noite fica travada
        state.exposure = lerp(sky.exposure, lerp(3.5 + 2.1 * clamp((T - T_SINK) / 240), 2.2, power(T)), night);                  // apagadas as luzes, o olho se adapta ao escuro
        smokeLight.copy(sky.lightColor).multiplyScalar(sky.daylight * 1.5).add(sky.zenithColor).multiplyScalar(1).addScalar(.012);
    }

    function wave(T) {
        if (T > at(14, 20)) return keys([[at(14, 20), .22], [at(14, 23), .03], [at(15, 3, 30), .03], [at(15, 5, 0), .2]], T);
        if (T < at(10, 14)) return .06;
        if ((T > at(10, 18) && T < at(10, 20, 30)) || (T > at(11, 10) && T < at(11, 14))) return .16;
        return .62;
    }

    function update(T, dt, realDt) {
        const nav = navigate(T);
        const ti = T - T_HIT;
        nav.heading -= swing(ti);                                            // guinada de Murdoch: bombordo diminui o rumo
        state.nav = nav;
        setSky(T, nav);
        const v = nav.kn * KN;
        const dT = lastT === null ? 0 : T - lastT;
        lastT = T;
        const vis = Math.sign(dT) * Math.min(Math.abs(dT), realDt * 3.2);      // em tempo acelerado o mar corre no máximo a 3,2×
        flow.y += v * vis;
        const su = sea.uniforms;
        su.uFlow.value.y = flow.y;
        su.uTime.value += Math.min(Math.abs(dT), realDt * 1.6) || realDt * 0;
        su.uSpeed.value = Math.abs(dT) > 600 ? v / (22 * KN) : lerp(su.uSpeed.value, v / (22 * KN), 1 - Math.exp(-realDt * 2));
        const w = wave(T);
        su.uAmp.value = w;
        ship.update(T, dt, su.uTime.value);
        surge.solve(T, T >= T_BREAK ? 1 : ss(3, 6.5, attitude(T).trim));
        // a água recebe a mesma luz de estrelas que ilumina o navio
        su.uStar.value.copy(sun.color).multiplyScalar(surge.on && sky.daylight <= .02 ? sun.intensity * surge.ease(T) : 0);
        su.uStarD.value.copy(sunDir);
        if (surge.on) for (const b of ship.boats) if (b.afloat) b.g.position.y += surge.surge(b.g.position.x, b.g.position.z);
        ship.lod(camera, tier === 'high' ? 95 : tier === 'low' ? 28 : 60);
        const broken = T >= T_BREAK;
        const sunk = T > T_SINK + 6;
        su.uHull.value = broken ? 0 : 1 - ss(3, 6.5, attitude(T).trim);          // com a popa no ar, o mar embaixo dela volta a ondular
        if (broken) su.uSpeed.value = 0;
        const pw = power(T);
        su.uLampC.value.setRGB(.3, .2, .1).multiplyScalar(state.night * pw * (sunk ? 0 : 1) * .25);
        ship.shared.uLamp.value = lerp(.05, .55, state.night);
        ship.shared.uGlow.value = lerp(.02, 1, ss(.12, -.06, state.astro.el));
        halos.material.opacity = .2 * pw * state.night;
        halos.visible = halos.material.opacity > .01 && !broken;

        const t = T - T_BREAK;
        splash.update(T);

        // iceberg, lascas, pó e borrifo
        state.hit = crash.update(ti, { night: state.night, lamp: pw, sky: iceSky.copy(sky.zenithColor).multiplyScalar(lerp(.9, 6, state.night)).add(tmpC2.copy(sky.horizonColor).multiplyScalar(.6)), ripple: sea.ripple });
        su.uBerg.value.set(state.hit.x, state.hit.z, 34, berg.visible ? .25 : 0);
        frozen.showField(T > at(15, 3, 50));
        frozen.update(camera, { night: state.night, red: ss(1, 8, ti), haze: lerp(16000, 60000, state.night), hazeColor: sky.horizonColor });

        // fumaça e vapor
        wind.set(1.1, .2, -v * .82 - 1.4);
        const heat = T < T_HIT ? (v > .2 ? 1 : .35) : keys([[T_HIT, .9], [T_HIT + 600, .4], [at(15, 1, 30), .2], [at(15, 2, 10), .1], [T_BREAK, .5], [T_BREAK + 20, 0]], T);
        for (let i = 0; i < 3; i++) { sect(FUN[i]).updateMatrixWorld(); org[i].set(0, 43.2, MID - FUN[i] - 4.2).applyMatrix4(sect(FUN[i]).matrixWorld); }
        org[3].copy(org[0]);
        const st = su.uTime.value;
        const alive = (i) => (org[i].y > 1 ? 1 : 0) * (i === 0 && T > at(15, 2, 15, 26) ? 0 : 1) * (i === 1 && T > at(15, 2, 17, 10) ? 0 : 1);
        smoke.set(st, org, [heat * alive(0), heat * alive(1), heat * alive(2), 0], wind, smokeLight);
        const blow = T > T_HIT + 300 && T < at(15, 0, 50) ? 1 - ss(at(15, 0, 40), at(15, 0, 50), T) : 0;
        for (let i = 0; i < 3; i++) org[i].set(0, 42.6, MID - FUN[i] + 1.4).applyMatrix4(ship.group.matrixWorld);
        steam.set(st, org, [blow, blow, blow, 0], wind, tmpColor(smokeLight, state.night * pw * .22));
        // fuligem que a ruptura solta: pouca, escura e por poucos segundos
        org[0].set(0, 16, MID - 141); org[1].set(5, 10, MID - 143); org[2].set(-6, 12, MID - 139); org[3].set(0, 22, MID - 141);
        dust.set(st, org, broken && t < 16 ? [1, 1, 1, 1].map((k) => k * (1 - ss(3, 16, t))) : [0, 0, 0, 0], wind, tmpColor(smokeLight, .02));

        // foguetes: soquete na borda de boreste, junto à asa da ponte
        const tall = renderer.domElement.height;
        flare.intensity = 0;
        tmp.set(-13.6, 20, MID - 62).applyMatrix4(ship.group.matrixWorld);
        state.rocket = rockets.update(T, tmp, tall, flare);
        state.arc = breakup.update(T, st, broken ? ship.bow : null, broken ? ship.stern : null, ship.group, tall, flare);
        su.uGlowL.value.set(flare.position.x, flare.position.y, flare.position.z, state.rocket ? 30000 * state.rocket : 700 * state.arc);
        su.uGlowC.value.copy(flare.color);
        smokeLight.add(tmpC2.copy(flare.color).multiplyScalar(state.rocket * .1 + state.arc * .3));
        iceLamp.value.set(MID - 60, MID - 205, broken ? 0 : pw * state.night, sunk ? 0 : 1);

        people.update(T, realDt, st, camera, tall, { night: state.night, power: pw, near: state.walking, quay: harbour?.quay, surge: surge.surge });
        const close = (x, z) => Math.hypot(x - camera.position.x, z - camera.position.z) < 160;
        for (const [x, z, k] of people.blades) if (close(x, z)) sea.ripple(x, z, k);
        for (const [x, z, k, flat = .4] of people.live.splash) if (close(x, z)) sea.ripple(x, z, k * (.55 + 1.1 * flat));      // em pé corta fino; de chapa abre o anel
        updateScenery(T, nav);
        state.speed = v;
        sky.update(performance.now() / 1000, realDt);
    }
    const tc = new THREE.Color();
    const tmpColor = (c, warm) => tc.copy(c).add(tmpC2.setRGB(1, .72, .42).multiplyScalar(warm));
    const tmpC2 = new THREE.Color();
    const iceSky = new THREE.Color();

    function updateScenery(T, nav) {
        harbour?.update(T, 1 - state.night);
        if (T > at(10, 17) && T < at(11, 15)) visit();
        calls?.update(T);
        const show = (id, a, b, x, z) => land.show(id, T > a && T < b, x, z);
        show('soton', -1e6, at(10, 14, 30), 0, -Math.max(0, T) * 1.2 % 9000);
        show('cherbourg', at(10, 17, 40), at(10, 21), 0, 0);
        show('queenstown', at(11, 10, 30), at(11, 15), 0, 0);
    }

    const dry = [sky.dome, stars.pts];
    /** Fora do reflexo: o céu, que já vem do mapa dele, e o que o cais esconde da água. */
    const unmirrored = () => harbour?.dry.length ? [...dry, ...harbour.dry] : dry;

    /** Avisa quando a onda e os respingos do naufrágio estão prontos, para compilá-los antes da cena. */
    const onWaves = (fn) => { surge.ready = () => { splash.make(); fn(); }; };
    return { onWaves, dock, visit, unmirrored, scene, camera, sky, sea, ship, people, sun, state, update, berg, field, ice: frozen, crash, rockets, breakup, halos, stars, renderer, software, dispose() { sea.dispose(); sky.dispose(); } };
}

/** Costas: faixas de colinas a 1,5–6 km. A forma vem daqui; pasto, sebes, bosque e rocha, do material. */
function createCoast(scene, air) {
    const mk = (seed, x0, x1, hgt, cliff, tint) => {
        const nu = 420;
        const nv = 34;
        const g = new THREE.PlaneGeometry(1, 1, nu, nv);
        const p = g.attributes.position;
        const rock = new Float32Array(p.count);
        const n = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233 + seed) * 43758.5453; return s - Math.floor(s); };
        const vn = (x, y) => { const i = Math.floor(x); const j = Math.floor(y); const f = x - i; const h = y - j; const u = f * f * (3 - 2 * f); const v = h * h * (3 - 2 * h); return lerp(lerp(n(i, j), n(i + 1, j), u), lerp(n(i, j + 1), n(i + 1, j + 1), u), v); };
        for (let i = 0; i < p.count; i++) {
            const u = p.getX(i) + .5;
            const v = (p.getY(i) + .5) ** 1.5;                              // mais malha perto da praia
            const a = lerp(x0, x1, u);
            const r = 2100 + v * 3400 + vn(u * 14, 3) * 700 + (vn(u * 90, 7) - .5) * 160 * (1 - v);
            const tip = ss(0, .06, u) * ss(1, .94, u);                      // as pontas morrem no mar, sem corte
            const h = -4 + tip * (ss(.004, .035, v) * cliff * (.6 + .8 * vn(u * 55, 9)) + ss(.03, .9, v) * hgt * (.35 + .9 * vn(u * 22, v * 3 + 5) + .25 * vn(u * 70, v * 9) + .1 * vn(u * 190, v * 26)));
            p.setXYZ(i, Math.sin(a) * r, h, Math.cos(a) * r);
            rock[i] = 1 - ss(.03, .05, v);
        }
        g.setAttribute('aCliff', new THREE.BufferAttribute(rock, 1));
        g.computeVertexNormals();
        const m = new THREE.Mesh(g);
        m.material = landMaterial(tint, { value: m.position }, air);
        m.visible = false;
        m.frustumCulled = false;
        scene.add(m);
        return m;
    };
    const L = { soton: [mk(3, .2, 2.7, 46, 8, [1, 1, 1]), mk(8, -2.7, -.2, 38, 6, [1, 1, .95]), mk(5, 2.6, 3.7, 44, 6, [.95, 1, .95])], cherbourg: [mk(12, 1.2, 3.7, 120, 14, [.95, .95, .9])], queenstown: [mk(21, -.1, 2.6, 130, 34, [.85, 1.25, .8]), mk(29, 3.2, 4.4, 90, 30, [.85, 1.2, .8])] };
    return { show(id, on, x, z) { for (const m of L[id]) { m.visible = on; m.position.set(x, 0, z); } } };
}
