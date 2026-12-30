import { turnTo } from './actors.js?v=45';

/**
 * Companheiro de luta: acompanha o portador e golpeia o inimigo mais próximo a
 * cada 2,2 s. Nunca dá o último golpe, que fica para quem joga.
 */
export function addAlly(w, hero, side) {
    const a = { x: side * 2.4, z: w.spawn.z - .5, yaw: 0, t: 0, wait: 0 };
    const st = { mode: 'idle', speed: 0, phase: undefined };
    w.pending.push(hero.equip({ handR: 'sword' }));
    w.disposers.push(() => hero.dispose());
    w.group.add(hero.object);
    w.bodies.push(hero.object);
    w.updateFns.push((t, dt, p) => {
        const foes = w.goblins.filter(g => g.alive && !g.solo);
        const reach = g => Math.hypot(g.x - a.x, g.z - a.z);
        const foe = foes.filter(g => Math.hypot(g.x - p.x, g.z - p.z) < 6).sort((f, g) => reach(f) - reach(g))[0];
        st.speed = 0;
        st.phase = undefined;
        a.wait = Math.max(0, a.wait - dt);
        if (a.t > 0) {
            // 0,9 s de golpe, com contato na metade.
            const before = a.t;
            a.t = Math.max(0, a.t - dt);
            st.mode = 'attack';
            st.phase = 1 - a.t / .9;
            if (before > .45 && a.t <= .45 && foe?.hp > 1 && reach(foe) < 2.2) foe.hit(a.x, a.z);
        } else {
            const goal = foe || { x: p.x + side * 1.9, z: p.z - 1.3 };
            const d = reach(goal);
            st.mode = foes.length || w.fighting ? 'idle' : 'cheer';
            if (foe && d < 1.7) {
                a.yaw = turnTo(a.yaw, Math.atan2(foe.x - a.x, foe.z - a.z), Math.min(1, dt * 7));
                if (!a.wait) {
                    a.t = .9;
                    a.wait = 2.2;
                }
            } else if (d > (foe ? 1.5 : 1)) {
                const speed = Math.min(4.4, 1.6 + d);
                a.yaw = turnTo(a.yaw, Math.atan2(goal.x - a.x, goal.z - a.z), Math.min(1, dt * 7));
                const x = a.x + Math.sin(a.yaw) * speed * dt;
                const z = a.z + Math.cos(a.yaw) * speed * dt;
                const b = w.bounds;
                const y = w.heightAt(a.x, a.z) - .6;
                if (x > b.minX && x < b.maxX && !w.blockedAt(x, a.z, .3) && w.heightAt(x, a.z) > y) a.x = x;
                if (z > b.minZ && z < b.maxZ && !w.blockedAt(a.x, z, .3) && w.heightAt(a.x, z) > y) a.z = z;
                st.mode = 'run';
                st.speed = speed;
            }
        }
        hero.object.position.set(a.x, w.heightAt(a.x, a.z), a.z);
        hero.object.rotation.y = a.yaw;
        hero.update(dt, st);
    });
}
