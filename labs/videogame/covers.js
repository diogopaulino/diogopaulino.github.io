// Gravuras originais da biblioteca. A mesma chave produz a mesma composição
// mesmo depois de filtrar ou reordenar o catálogo. Só os números entram no SVG.
function cartridgeArt(id) {
    let seed = 137;
    for (const char of id) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
    const roll = n => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return Math.floor(seed / 4294967296 * n);
    };
    const inks = [
        ['171c36','b84055','f47e53','ffe2a2'], ['0a2945','347a96','50c6b6','fdca6a'],
        ['271842','804393','ed7f9f','f9ddab'], ['162e27','48725b','acc784','ffbb64'],
        ['211f44','3e5bb8','7fbcee','fff0d0'], ['2d2334','af4b39','eea344','fff0b8']
    ];
    const [ink, shade, light, paper] = inks[roll(inks.length)].map(hex => '#' + hex);
    const motifs = ['city', 'ridges', 'orbit', 'waves', 'forest', 'track'];
    const motif = motifs[roll(motifs.length)];
    const cx = 42 + roll(96), cy = 68 + roll(34), r = 30 + roll(25);
    const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
    const disc = (x,y,radius,fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
    const sky = motif === 'orbit' ? shade : light;
    let art = path('M0 0h180v240H0z', sky);
    for (let i = 0; i < 23; i++) art += disc(roll(180), roll(128), i % 3 ? .6 : 1.1, paper);
    art += disc(cx, cy, r, paper);
    if (motif === 'orbit') {
        art += disc(cx + r * .3, cy - r * .12, r * .94, ink);
        art += `<ellipse cx="${cx}" cy="${cy}" rx="${r * 1.6}" ry="${r / 4}" transform="rotate(-28 ${cx} ${cy})" fill="none" stroke="${light}" stroke-width="5"/>`;
        art += disc(180 - cx, 42, 6, paper);
    }
    if (motif === 'waves') {
        for (let i = 0; i < 9; i++) {
            const phase = roll(40);
            art += path(`M-${phase} ${99+i*8}q20-16 40 0t40 0t40 0t40 0t40 0t40 0V240H0Z`, [shade, paper, ink, light][i % 4]);
        }
    } else {
        for (let level = 0; level < 2; level++) {
            let d = '';
            const base = 128 + level * 26 + (motif === 'orbit' ? 16 : 0);
            for (let x = -4; x < 184;) {
                const w = 8 + roll(17);
                const h = 12 + roll(49 - 12 * level);
                if (motif === 'city') {
                    d += `M${x} ${base}v-${h}h${w}v${h}Z`;
                    if (roll(2)) d += `M${x+3} ${base-h}v-10h1v10Z`;
                } else if (motif === 'forest') {
                    d += `M${x-7} ${base}l14-${h} 14 ${h}Z`;
                } else {
                    d += `M${x-41} ${base}l50-${motif === 'orbit' ? h/3 : h} 60 ${motif === 'orbit' ? h/3 : h}Z`;
                }
                x += w;
            }
            art += path(d + `M0 ${base-1}h180v120H0Z`, level ? ink : shade);
        }
        if (motif === 'city') {
            for (let i = 0; i < 40; i++) art += path(`M${roll(44)*4} ${144+roll(6)*4}h2v2h-2Z`,paper);
        }
        if (motif === 'track') {
            art += path(`M${cx} 113L-25 195H204Z`,light);
            art += path(`M${cx} 113L0 195H180Z`,shade);
            art += path(`M${cx} 113L85 195H97Z`,paper);
        }
    }
    art += path('M0 179h180v61H0z',ink);
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480" viewBox="0 0 180 240">${art}</svg>`);
}
