/** Uma corrida pelas ruas molhadas. Cada carroça fecha só metade da rua. */
import * as THREE from 'three';
import { Batch, trs, block } from './build.js?v=41';
import { ChapterWorld, own, makePage, addFire, halo } from './world.js?v=41';
import { makeBlackHorse, makeDarkRider, mount, Rider } from './actors.js?v=41';

export function buildTown(ctx) {
    const w = new ChapterWorld(ctx);
    w.spawn = { x: 0, z: 1, yaw: 0 };
    w.bounds = { minX: -4.8, maxX: 4.8, minZ: -2, maxZ: 81 };
    w.overview.set(1, 5, -13);
    w.overviewLook.set(0, 1.5, 18);
    w.gear = { lantern: true, drawn: false };
    const b = new Batch();
    const box = (m, x, y, z, sx, sy, sz, tint = 0xffffff, rz = 0) =>
        b.add(m, new THREE.BoxGeometry(sx, sy, sz), trs(x,y,z,0,1,0,rz), tint);
    box('cobble', 0, -.15, 40, 62, .3, 112);
    for (const s of [-1,1]) {
        const x = s * 5.55;
        w.addWall(x, -9, x, 88, .35, { top: 9 });
        for (let i = -1; i < 11; i++) {
            const z = 4 + i * 8;
            const h = 5.2 + Math.cos(i * 7.7 + s);
            box('plaster', x + s * 3, h / 2, z, 6, h, 7.96, i % 3 ? 0xd5b892 : 0xa4a89a);
            box('stoneWall', x + s * 3, .6, z, 6.1, 1.2, 7.96);
            for (const y of [2.55,h]) box('woodDark', x, y, z, .31,.26,8.05);
            for (const dz of [-3.8, -1, 1, 3.8]) box('woodDark', x, h/2, z+dz, .19,h,.17);
            for (const dz of [-2.35,2.35]) {
                box('woodDark', x, 1.7, z+dz, .22,1.44,1.17);
                box('glow', x - s*.13, 1.7, z+dz, .09,1.12,.93);
                box('wood', x - s*.2, 1.7, z+dz, .08,1.25,.08);
                box('wood', x - s*.2, 1.7, z+dz, .08,.09,1.14);
                box(i % 3 === 0 ? 'glow' : 'woodDark', x, h - 1, z+dz, .19,1.12,1.05);
            }
            box('woodOld', x, 1.13, z, .21,2.26,1.6);
            box('brass', x - s*.16, 1.12, z-.55, .18,.11,.11);
            for (const slope of [-1,1])
                box('slateDark', x + s * 3 + slope * 1.86,h+1.24,z,4.7,.35,8.18,0xffffff,-slope*.6);
            box('stoneWall', x + s*3.3,h+2.3,z-2.7,.8,4.4,.82);
            if (i % 2 === (s > 0 ? 0 : 1)) {
                box('woodDark', x - s*.72, 3.1, z, 1.55,.15,.15);
                box('iron', x - s*1.39, 2.82, z, .14,.7,.14);
                box('glow', x - s*1.39, 2.44, z,.29,.47,.29);
                const lamp = halo(0xffa44d, 2.4,.56);
                lamp.position.set(x - s*1.39, 2.44,z);
                w.group.add(lamp);
            }
        }
    }
    // Carroças e tábuas baixas. A altura do tabuleiro define a colisão no salto.
    for (const [s,z] of [[-1,15],[1,32],[-1,49],[1,66]]) {
        const x = s*3.4;
        box('woodOld',x,.72,z,2.1,.32,3.8);
        for (const side of [-1,1]) {
            box('wood', x + side,1.15,z,.16,.76,3.8);
            for (const axle of [-1.14,1.14])
                b.add('woodDark', new THREE.CylinderGeometry(.59,.59,.16,14), trs(x+side*1.2,.59,z+axle,0,1,0,Math.PI/2));
        }
        w.addWall(x, z-1.2, x, z+1.2, 1.22, { top: 1.4, block: true });
        box('wood',s*.98,.33,z,2.46,.66,.36);
        w.decks.push((px,pz) => Math.abs(px-s*.98)<1.24 && Math.abs(pz-z)<.2 ? .66 : 0);
        w.addLight(-s*3,3,z,0xffa143,32,14);
    }
    box('stoneWall',0,3.7,85,15,7.4,6);
    for(const x of [-4,-2.2,2.2,4]) box('glow',x,3.8,82,1.1,1.85,.17);
    b.add('wood',block(2.65,3.5,.35),trs(0,1.7,82));
    box('woodDark',0,4,81,8,.34,2.6);
    for(const x of [-2,2]) {
        box('iron',x,.72,80,.21,1.44,.21);
        addFire(w,x,1.42,80,{light:false});
    }
    const sign = halo(0xffd587, 3.7,.75);
    sign.position.set(0,1.5,81);
    w.group.add(sign,own(b.build()));
    // Chuva em um único lote de segmentos. O volume acompanha a rua no eixo z.
    const points = new Float32Array((w.low ? 460 : 1100)*6);
    for (let i = 0; i < points.length; i+=6) {
        const x = Math.random()*12-6, z = Math.random()*32-9;
        points.set([x,0,z,x+.036,0,z],i);
    }
    const geo = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(points,3);
    geo.setAttribute('position', position);
    const rain = new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xbce4ff,transparent:true,opacity:.36,depthWrite:false}));
    rain.frustumCulled = false;
    w.disposers.push(()=>{geo.dispose();rain.material.dispose();});
    w.group.add(rain);
    w.updateFns.push((t,dt,p)=>{
        rain.position.z = Math.floor(p.z/32)*32;
        for(let i=0;i<points.length;i+=6) {
            const y = 9 - (i*1.71 + t*15)%9;
            points[i+1] = y;
            points[i+4] = y-.37;
            const z = points[i+2] + rain.position.z - p.z;
            if(z < -9 || z > 23) points[i+2] = points[i+5] = points[i+2] + (z < -9 ? 32 : -32);
        }
        position.needsUpdate = true;
    });
    for(const [i,z] of [23,55].entries()) {
        const horse = makeBlackHorse(w.q.npc,i);
        const rider = mount(horse, makeDarkRider(w.q.npc));
        w.disposers.push(() => {
            rider.dispose();
            horse.dispose?.();
        });
        const ai = new Rider(horse,rider,0,z,[{x:0,z:z-6},{x:0,z:z+7}]);
        ai.yaw = Math.PI;
        w.riders.push(ai);
        horse.object.position.set(0,0,z);
        w.group.add(horse.object);
    }
    // Zigue-zague pelo lado livre. No meio de cada par, o arco passa sobre a tábua.
    w.route = [[0,3],[2.6,15],[1,23],[-2.6,32],[-1,40],[2.6,49],[1,57],[-2.6,66],[0,78]];
    w.routeOptions = { step: 3.6, sway: .3 };
    makePage(w,3.2,41,'town-page');
    w.goal = 'inn';
    w.addInteract({id:w.goal,kind:'goal',x:0,z:80,r:2.2,label:'Entrar na pousada',done:false});
    return w;
}
