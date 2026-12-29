/** map — carta do Atlântico Norte em projeção de Mercator: terra (Natural Earth 1:50m), rota percorrida, escalas e destroço. */
import { ROUTE, PLACES, WRECK, navigate, T_HIT, clock } from './history.js?v=7';
import { loadJSON } from './assets.js?v=7';

const R = Math.PI / 180;
const mx = (lon) => lon * R;
const my = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * R / 2));
const fmt = (v, a, b) => { const k = Math.abs(v); const d = Math.floor(k); return `${d}°${String(Math.floor((k - d) * 60)).padStart(2, '0')}′${v >= 0 ? a : b}`; };
export const coords = (lat, lon) => `${fmt(lat, 'N', 'S')} ${fmt(lon, 'L', 'O')}`;

export async function createMap() {
    const land = (await loadJSON('land.json')).map((ring) => { const p = new Float32Array(ring.length); for (let i = 0; i < ring.length; i += 2) { p[i] = mx(ring[i]); p[i + 1] = my(ring[i + 1]); } return p; });

    /** view: {lat, lon, span} — centro e largura em graus de longitude. */
    function draw(canvas, T, view, { big = false, today = false } = {}) {
        const dpr = Math.min(3, window.devicePixelRatio || 1);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return;
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
        // traçado na CPU: a costa tem dezenas de milhares de pontos e só é redesenhada quando a pessoa mexe no mapa
        const g = canvas.getContext('2d', { willReadFrequently: true });
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const k = w / (view.span * R);
        const X = (lon) => (mx(lon) - mx(view.lon)) * k + w / 2;
        const Y = (lat) => h / 2 - (my(lat) - my(view.lat)) * k;
        const sea = g.createLinearGradient(0, 0, 0, h);
        sea.addColorStop(0, '#12273a');
        sea.addColorStop(1, '#0a1826');
        g.fillStyle = sea;
        g.fillRect(0, 0, w, h);
        const step = view.span > 40 ? 10 : view.span > 14 ? 5 : view.span > 4 ? 1 : .5;
        g.strokeStyle = 'rgba(214,190,140,.13)';
        g.lineWidth = 1;
        g.font = `500 ${big ? 11 : 9}px 'Libre Franklin', system-ui, sans-serif`;
        g.fillStyle = 'rgba(214,190,140,.5)';
        const half = view.span / 2;
        g.beginPath();
        for (let l = Math.ceil((view.lon - half) / step) * step; l < view.lon + half; l += step) { g.moveTo(X(l), 0); g.lineTo(X(l), h); if (big) g.fillText(`${Math.abs(l)}°${l > 0 ? 'L' : 'O'}`, X(l) + 4, h - 6); }
        for (let l = Math.floor((view.lat - half) / step) * step; l < view.lat + half; l += step) { const y = Y(l); if (y < 0 || y > h) continue; g.moveTo(0, y); g.lineTo(w, y); if (big) g.fillText(`${l}°N`, 6, y - 4); }
        g.stroke();
        g.beginPath();
        for (const p of land) {
            for (let i = 0; i < p.length; i += 2) {
                const x = (p[i] - mx(view.lon)) * k + w / 2;
                const y = h / 2 - (p[i + 1] - my(view.lat)) * k;
                if (i) g.lineTo(x, y); else g.moveTo(x, y);
            }
            g.closePath();
        }
        g.fillStyle = '#3a3a30';
        g.fill('evenodd');
        g.strokeStyle = 'rgba(226,200,150,.55)';
        g.lineWidth = big ? 1.1 : .8;
        g.stroke();

        // rota prevista até Nova York, rota feita e navio
        const nav = navigate(T);
        g.setLineDash([3, 5]);
        g.strokeStyle = 'rgba(255,255,255,.28)';
        g.beginPath();
        g.moveTo(X(-49.95), Y(41.73));
        g.lineTo(X(-66), Y(40.6));
        g.lineTo(X(-73.8), Y(40.5));
        g.stroke();
        g.strokeStyle = 'rgba(240,206,140,.35)';
        g.beginPath();
        ROUTE.forEach((p, i) => (i ? g.lineTo(X(p[2]), Y(p[1])) : g.moveTo(X(p[2]), Y(p[1]))));
        g.stroke();
        g.setLineDash([]);
        g.strokeStyle = '#f0ce8c';
        g.lineWidth = big ? 2.4 : 1.8;
        g.lineJoin = 'round';
        g.beginPath();
        for (const p of ROUTE) { if (p[0] > T) break; if (p === ROUTE[0]) g.moveTo(X(p[2]), Y(p[1])); else g.lineTo(X(p[2]), Y(p[1])); }
        g.lineTo(X(nav.lon), Y(nav.lat));
        g.stroke();

        const label = (name, x, y, align = 'left', c = '#efe6d2', sub) => {
            g.textAlign = align;
            g.font = `600 ${big ? 13 : 10}px 'Libre Franklin', system-ui, sans-serif`;
            let dx = align === 'left' ? 9 : align === 'right' ? -9 : 0;
            const over = align === 'left' ? x + dx + g.measureText(name).width - w + 6 : 0;
            if (over > 0 && x < w) { dx -= over; y += name === 'Southampton' ? -10 : 13; }     // rótulo que não cabe à direita recua e sai da linha do ponto
            if (align === 'right' && x < w + 12) dx = Math.min(dx, w - 6 - x);
            g.lineWidth = 3;
            g.strokeStyle = 'rgba(8,18,28,.85)';
            g.strokeText(name, x + dx, y + 4);
            g.fillStyle = c;
            g.fillText(name, x + dx, y + 4);
            if (sub && big) { g.font = "500 11px \'Libre Franklin\', system-ui, sans-serif"; g.strokeText(sub, x + dx, y + 19); g.fillStyle = 'rgba(239,230,210,.75)'; g.fillText(sub, x + dx, y + 19); }
            g.textAlign = 'left';
        };
        for (const p of PLACES) {
            const x = X(p.lon);
            const y = Y(p.lat);
            if (p.wreck) {
                if (T < T_HIT && !today) continue;
                g.strokeStyle = 'rgba(255,107,74,.8)';
                g.lineWidth = 1.6;
                g.beginPath();
                g.arc(x, y, big ? 11 : 7, 0, 7);
                g.stroke();
                g.beginPath();
                g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5);
                g.strokeStyle = '#ff7d5c';
                g.lineWidth = 2.2;
                g.stroke();
                if (big || (today && w > 130)) label(today ? 'Destroço' : 'Naufrágio', x + 6, y, 'left', '#ffb39e', `${coords(WRECK.lat, WRECK.lon)} · 3.800 m`);
                continue;
            }
            g.fillStyle = p.ghost ? 'rgba(255,255,255,.4)' : '#f0ce8c';
            g.beginPath();
            g.arc(x, y, big ? 4 : 2.6, 0, 7);
            g.fill();
            if (big || view.span < 30) label(p.name, x, y + (p.name === 'Southampton' ? -7 : 5), p.ghost ? 'left' : p.name === 'Queenstown' ? 'right' : 'left', p.ghost ? 'rgba(255,255,255,.6)' : '#efe6d2', w > 520 || view.span < 30 ? p.d : '');
        }
        if (!today && T < T_HIT + 9600) {
            const x = X(nav.lon);
            const y = Y(nav.lat);
            g.save();
            g.translate(x, y);
            g.rotate(nav.heading * R);
            g.shadowColor = '#fff';
            g.shadowBlur = 8;
            g.fillStyle = '#fff';
            g.beginPath();
            g.moveTo(0, -8); g.lineTo(4, 6); g.lineTo(0, 3.6); g.lineTo(-4, 6);
            g.closePath();
            g.fill();
            g.restore();
            const under = PLACES.filter((p) => !p.wreck && Math.abs(X(p.lon) - x) < 90 && Y(p.lat) > y - 6 && Y(p.lat) < y + 34).map((p) => Y(p.lat) + 27);     // não escreve por cima da escala vizinha
            if (big && T < T_HIT) label('Titanic', x, Math.max(y + 20, ...under), 'center', '#fff', clock(T).time);
        }
    }

    const whole = (w, h) => ({ lat: 46.4, lon: w < 520 ? -33 : -34, span: Math.max(w < 520 ? 94 : 82, 38 * w / h) });
    return { draw, whole };
}
