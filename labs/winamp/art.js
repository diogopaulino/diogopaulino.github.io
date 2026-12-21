// Capas em uma grade de 128 px, ampliadas sem interpolação para a Media Session.
const covers = new Map();

export function cover(index) {
    if (covers.has(index)) return covers.get(index);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const g = canvas.getContext("2d");
    g.scale(2, 2);
    let seed = 239 + index;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const rect = (x, y, w, h, c) => {
        g.fillStyle = c;
        g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const sky = (top, bottom) => {
        const fill = g.createLinearGradient(0, 0, 0, 85);
        fill.addColorStop(0, top);
        fill.addColorStop(1, bottom);
        rect(0, 0, 128, 128, fill);
        for (let i = 0; i < 88; i++) {
            const x = rnd() * 128, y = rnd() * 72;
            rect(x, y, 1, 1, "#ffffff99");
            if (i % 11 === 0) {
                rect(x - 1, y, 3, 1, "white");
                rect(x, y - 1, 1, 3, "white");
            }
        }
    };
    const disc = (x, y, radius, color, stripes = false) => {
        for (let j = -radius; j <= radius; j++) {
            if (stripes && j > -4 && j % 5 === 0) continue;
            const half = Math.round(Math.sqrt(radius * radius - j * j));
            rect(x - half, y + j, half * 2, 1, color);
        }
    };
    if (index === 0 || index === 2) {
        const race = index === 2;
        sky(race ? "#06122e" : "#231457", race ? "#fc4f17" : "#ff43b5");
        disc(64, 54, 31, race ? "#ffdd6f" : "#ffaf73", true);
        for (const color of ["#512575", "#110c3b"]) {
            for (let x = 0; x < 128;) {
                const w = 4 + Math.floor(rnd() * 12);
                const y = 74 - Math.abs(x - 64) * rnd() * 0.81 - rnd() * 12;
                rect(x, y, w, 85 - y, color);
                rect(x + 2, y - 5, 1, 5, color);
                for (let j = y + 2; j < 80; j += 3) {
                    for (let k = 1; k < w - 1; k += 3) {
                        if (rnd() < 0.46) rect(x + k, j, 2, 1, rnd() < 0.5 ? "#51eaff" : "#ff658f");
                    }
                }
                x += w;
            }
        }
        rect(0, 80, 128, 48, "#1c1147");
        for (let y = 0; y < 48; y++) {
            const shift = race ? Math.sin(y * 0.11) * 16 : 0;
            const x = 64 + shift;
            if (Math.sqrt(y) % 1 < 0.16) rect(0, 80 + y, 128, 1, "#f326a7");
            for (const side of [-1, 1]) {
                rect(x + side * y * 1.32 - 2, 80 + y, 4, 1, race && y % 10 < 5 ? "#ff5d15" : "#70fdff");
                rect(x + side * y * 0.62, 80 + y, 2, 1, "#ef29b8");
            }
            if (y % 12 > 4) rect(x, 80 + y, 2, 1, "white");
        }
        if (race) {
            for (let y = 0; y < 3; y++) for (let x = 0; x < 16; x++) {
                rect(x * 8, 8 * y, 8, 8, (x + y) % 2 ? "#fffdf3" : "#131325");
            }
        }
    } else if (index === 1) {
        sky("#050524", "#3269c9");
        for (let i = 0; i < 30; i++) {
            const x = Math.floor(rnd() * 128);
            const h = i === 13 ? 90 : Math.floor(rnd() * 68 + 18);
            const w = 4 + Math.floor(rnd() * 12);
            const dir = i < 12 ? -1 : 1;
            for (let y = 0; y < h; y++) {
                const r = Math.min(w, Math.floor((h - y) / 2));
                const mid = x + (x - 64) * y * 0.003;
                const z = dir === 1 ? 127 - y : y;
                rect(mid - r, z, r, 1, dir === 1 ? "#46e9fe" : "#27255e");
                rect(mid, z, r, 1, dir === 1 ? "#7758ec" : "#3e4099");
                rect(mid - r, z, 1, 1, dir === 1 ? "#c2ffff" : "#61deff");
            }
        }
    } else if (index >= 3) {
        const day = index === 3;
        sky(day ? "#6d36ae" : "#0a103c", day ? "#ffc780" : "#60c4cf");
        disc(day ? 76 : 39, 40, 24, day ? "#fff5b5" : "#c7f5ff");
        for (let j = 0; j < 4; j++) for (let x = 0; x < 128; x++) {
            const y = 56 + 7 * j + Math.sin(x * 0.1 + j * 5) * 6 + Math.sin(x * 0.035 + j) * 9 + rnd() * 2;
            rect(x, y, 1, 92 - y, ["#a55d9a", "#6f508d", "#37336b", "#131744"][j]);
        }
        rect(0, 90, 128, 38, "#332a68");
        for (let i = 0; i < 185; i++) {
            const x = rnd() * 128;
            rect(x, 90 + rnd() * 38, rnd() * 12 + 2, 1,
                Math.abs(x - (day ? 76 : 39)) < rnd() * 30 ? (day ? "#ffb973" : "#62eaff") : "#6151a1");
        }
        if (!day) for (let y = 0; y < 60; y++) {
            const w = Math.floor(y / 7);
            rect(96 - w, y + 28, 2, 1, "#101438");
            rect(96 + w, y + 28, 2, 1, "#101438");
            if (y % 9 === 0) rect(96 - w, y + 28, 2 * w, 1, "#101438");
            if (!y) disc(97, 27, 2, "#ff5171");
        }
    } else {
        sky("#210f42", "#cf448f");
        rect(8, 32, 112, 72, "#16182f");
        rect(12, 36, 104, 41, "#ffb252");
        rect(12, 40, 104, 7, "#f1555a");
        rect(19, 50, 90, 24, "#242054");
        for (const x of [36, 92]) {
            disc(x, 62, 11, "white");
            disc(x, 62, 6, "#141535");
        }
        rect(32, 86, 64, 18, "#383760");
    }
    const url = canvas.toDataURL("image/png");
    covers.set(index, url);
    return url;
}

// O custo da leitura não cresce indefinidamente para arquivos de áudio longos.
export function drawPeaks(canvas, buffer) {
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = "white";
    if (!buffer) return;
    const samples = buffer.getChannelData(0);
    const step = samples.length / 160;
    const stride = Math.max(1, Math.ceil(step / 1024));
    for (let i = 0; i < 160; i++) {
        let peak = 0;
        for (let j = Math.floor(i * step); j < (i + 1) * step; j += stride) {
            peak = Math.max(peak, Math.abs(samples[j]));
        }
        const h = Math.max(1, Math.round(Math.sqrt(peak) * 43));
        g.fillRect(i * 4, 44 - h, 3, h * 2);
    }
}
