/**
 * Grão — companheiro de cafeína
 *
 * Modelo farmacocinético de um compartimento com absorção de 1ª ordem
 * (função de Bateman), o padrão para cafeína oral:
 *
 *   A(t) = F · D · ka / (ka − ke) · (e^(−ke·t) − e^(−ka·t))      t ≥ 0
 *
 *   D   dose ingerida (mg)              F  biodisponibilidade ≈ 0,99 → 1
 *   ke  eliminação = ln 2 / t½          t½ ajustável (3–7 h; média ≈ 5 h)
 *   ka  absorção   = ln 2 / t½abs       t½abs ≈ 9,5 min → ka ≈ 4,4 /h
 *
 * Com t½ = 5 h o pico (Tmax = ln(ka/ke) / (ka − ke)) cai ~49 min depois da
 * xícara, com ~89% da dose no corpo — bate com a literatura (pico em 30–60 min).
 * Antes o modelo era “absorção instantânea”: a curva saltava para 100% da dose
 * no minuto zero, o que não acontece.
 *
 * “Último café” (dose D, teto L, hora de deitar B):
 *   existente(B) + D · g(B − T) ≤ L,  com g = A/D (curva de uma dose unitária)
 * Só vale o ramo DESCENDENTE de g (B − T ≥ Tmax): uma xícara tomada logo antes
 * de deitar ainda estaria subindo durante o sono. Se D · gmax ≤ folga, qualquer
 * horário serve. Resolvido por bisseção (g é monotônica nesse ramo).
 */

const STORAGE_KEY = 'grao:v1';
const DAY_START_HOUR = 4;
const HISTORY_DAYS = 14;
const WEEK_LABELS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const CHART_SAMPLES = 280;
const ABSORB_HALF_LIFE_H = 0.158; // ≈ 9,5 min
const KA_PER_MS = Math.LN2 / (ABSORB_HALF_LIFE_H * 36e5);
const BIOAVAILABILITY = 1;

const CATALOG = [
    { id: 'espresso', name: 'Espresso', hint: '50 ml', mg: 63, icon: '☕' },
    { id: 'coado', name: 'Café coado', hint: 'xícara 150 ml', mg: 95, icon: '🫖' },
    { id: 'pingado', name: 'Pingado', hint: 'com leite', mg: 80, icon: '🥛' },
    { id: 'cappuccino', name: 'Cappuccino', hint: 'copo médio', mg: 75, icon: '🫧' },
    { id: 'soluvel', name: 'Solúvel', hint: 'uma colher', mg: 60, icon: '🥄' },
    { id: 'cha-preto', name: 'Chá preto', hint: 'xícara', mg: 47, icon: '🍵' },
    { id: 'cha-verde', name: 'Chá verde', hint: 'xícara', mg: 28, icon: '🌿' },
    { id: 'mate', name: 'Mate / chimarrão', hint: 'cuia', mg: 85, icon: '🧉' },
    { id: 'energetico', name: 'Energético', hint: 'lata 250 ml', mg: 80, icon: '⚡' },
    { id: 'cola', name: 'Refrigerante cola', hint: 'lata 350 ml', mg: 34, icon: '🥤' },
    { id: 'chocolate', name: 'Chocolate', hint: 'barra 40 g', mg: 24, icon: '🍫' },
    { id: 'descafeinado', name: 'Descafeinado', hint: 'xícara', mg: 4, icon: '🌱' }
];

const DEFAULTS = {
    halfLifeHours: 5,
    sleepThresholdMg: 50,
    bedtime: '23:00',
    defaultDoseMg: 80
};

const $ = (id) => document.getElementById(id);

const store = {
    read() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return null;
            return JSON.parse(raw);
        } catch {
            return null;
        }
    },
    write(state) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {
            /* modo privado / cota */
        }
    }
};

function uid() {
    if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
    return `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
}

function loadState() {
    const saved = store.read();
    const settings = { ...DEFAULTS, ...(saved?.settings || {}) };
    settings.halfLifeHours = clamp(Number(settings.halfLifeHours) || 5, 3, 7);
    settings.sleepThresholdMg = clamp(Number(settings.sleepThresholdMg) || 50, 10, 120);
    settings.defaultDoseMg = clamp(Number(settings.defaultDoseMg) || 80, 40, 200);
    if (!/^\d{2}:\d{2}$/.test(settings.bedtime || '')) settings.bedtime = DEFAULTS.bedtime;

    const cutoff = Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000;
    const drinks = Array.isArray(saved?.drinks)
        ? saved.drinks
            .filter((d) => d && Number.isFinite(d.mg) && Number.isFinite(d.at) && d.at >= cutoff)
            .map((d) => ({
                id: String(d.id || uid()),
                name: String(d.name || 'Dose'),
                icon: String(d.icon || '☕'),
                mg: clamp(Number(d.mg), 1, 500),
                at: Number(d.at)
            }))
            .sort((a, b) => a.at - b.at)
        : [];

    return { settings, drinks };
}

let state = loadState();

function persist() {
    store.write(state);
}

function halfLifeMs() {
    return state.settings.halfLifeHours * 60 * 60 * 1000;
}

/** Fração de uma dose unitária no corpo Δt ms depois da ingestão (Bateman). */
function unitCurve(dt, tau) {
    if (dt <= 0) return 0;
    const ke = Math.LN2 / tau;
    const ka = KA_PER_MS;
    return BIOAVAILABILITY * (ka / (ka - ke)) * (Math.exp(-ke * dt) - Math.exp(-ka * dt));
}

/** Instante do pico (ms após a dose) e fração da dose nesse pico. */
function unitPeak(tau) {
    const ke = Math.LN2 / tau;
    const tmax = Math.log(KA_PER_MS / ke) / (KA_PER_MS - ke);
    return { tmax, gmax: unitCurve(tmax, tau) };
}

/** Cafeína de uma dose no corpo no instante `at` (0 antes de tomar). */
function remainingFromDose(mg, takenAt, at, tau) {
    return mg * unitCurve(at - takenAt, tau);
}

function totalAt(at, drinks = state.drinks) {
    const tau = halfLifeMs();
    let sum = 0;
    for (const drink of drinks) {
        sum += remainingFromDose(drink.mg, drink.at, at, tau);
    }
    return sum;
}

function caffeineDayStart(now = new Date()) {
    const start = new Date(now);
    start.setHours(DAY_START_HOUR, 0, 0, 0);
    if (now < start) start.setDate(start.getDate() - 1);
    return start;
}

function nextBedtime(now = new Date()) {
    const [hh, mm] = state.settings.bedtime.split(':').map(Number);
    const bed = new Date(now);
    bed.setHours(hh, mm, 0, 0);
    if (bed <= now) bed.setDate(bed.getDate() + 1);
    return bed;
}

function formatTime(date) {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function formatDayLabel(date) {
    return date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}

function greetingFor(date) {
    const h = date.getHours();
    if (h < 5) return 'Boa madrugada';
    if (h < 12) return 'Bom dia';
    if (h < 18) return 'Boa tarde';
    return 'Boa noite';
}

function statusFor(mg, threshold) {
    if (mg < 2) return 'Cafeína zerada — o corpo está livre.';
    if (mg < threshold) return 'Abaixo do teto do sono. Pode deitar tranquilo.';
    if (mg < 80) return 'Descendo. Ainda dá para sentir um resto de alerta.';
    if (mg < 160) return 'Alerta. Bom para foco — evite outra xícara perto da noite.';
    return 'Pico alto. Água, luz e movimento ajudam mais do que mais café.';
}

function toast(message, action) {
    const region = $('toast-region');
    const el = document.createElement('div');
    el.className = 'toast';
    const text = document.createElement('span');
    text.textContent = message;
    el.appendChild(text);
    let timer = 0;
    if (action) {
        el.classList.add('has-action');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'toast-action';
        btn.textContent = action.label;
        btn.addEventListener('click', () => {
            clearTimeout(timer);
            el.remove();
            action.run();
        });
        el.appendChild(btn);
    }
    while (region.childElementCount >= 3) region.firstElementChild.remove();
    region.appendChild(el);
    timer = setTimeout(() => el.remove(), action ? 5200 : 2400);
}

function announce(message) {
    $('live-region').textContent = message;
}

function drinksToday(now = new Date()) {
    const start = caffeineDayStart(now).getTime();
    const end = start + 24 * 60 * 60 * 1000;
    return state.drinks.filter((d) => d.at >= start && d.at < end);
}

function addDrink({ name, mg, icon, at }) {
    const id = uid();
    state.drinks.push({
        id,
        name,
        mg: clamp(mg, 1, 500),
        icon: icon || '☕',
        at: at || Date.now()
    });
    state.drinks.sort((a, b) => a.at - b.at);
    persist();
    render();
    toast(`${name} · ${Math.round(mg)} mg`, { label: 'Desfazer', run: () => removeDrink(id) });
    announce(`Registrado ${name}, ${Math.round(mg)} miligramas.`);
}

function removeDrink(id) {
    const removed = state.drinks.find((d) => d.id === id);
    if (!removed) return;
    state.drinks = state.drinks.filter((d) => d.id !== id);
    persist();
    render();
    announce(`Removido ${removed.name}.`);
    toast(`${removed.name} removido`, {
        label: 'Desfazer',
        run: () => {
            if (state.drinks.some((d) => d.id === removed.id)) return;
            state.drinks.push(removed);
            state.drinks.sort((a, b) => a.at - b.at);
            persist();
            render();
            announce(`${removed.name} restaurado.`);
        }
    });
}

function catalogById(id) {
    return CATALOG.find((d) => d.id === id);
}

/* ---------- Corte para o sono ---------- */

function cutoffForDose(now, bed, doseMg) {
    const threshold = state.settings.sleepThresholdMg;
    const existingAtBed = totalAt(bed.getTime());
    const slack = threshold - existingAtBed;

    if (slack <= 0) {
        return { kind: 'over', existingAtBed };
    }

    const tau = halfLifeMs();
    const { tmax, gmax } = unitPeak(tau);
    if (doseMg * gmax <= slack) {
        return { kind: 'anytime', existingAtBed, slack };
    }

    // Bisseção no ramo descendente: menor espera Δ ≥ Tmax com D·g(Δ) ≤ folga.
    const target = slack / doseMg;
    let lo = tmax;
    let hi = tmax + 12 * tau;
    for (let i = 0; i < 40; i += 1) {
        const mid = (lo + hi) / 2;
        if (unitCurve(mid, tau) > target) lo = mid;
        else hi = mid;
    }
    const latest = new Date(bed.getTime() - hi);
    if (latest < now) {
        return { kind: 'late', latest, existingAtBed, slack };
    }
    return { kind: 'ok', latest, existingAtBed, slack };
}

/**
 * Primeiro instante a partir de agora em que o total fica abaixo do teto e não
 * volta a subir acima dele (doses recentes ainda estão sendo absorvidas, então
 * a curva pode subir antes de cair). Varre em passos de 5 min e refina.
 */
function clearAt(now) {
    const threshold = state.settings.sleepThresholdMg;
    const start = now.getTime();
    const step = 5 * 60 * 1000;
    const horizon = start + 48 * 36e5;
    let lastAbove = -1;
    for (let t = start; t <= horizon; t += step) {
        if (totalAt(t) > threshold) lastAbove = t;
    }
    if (lastAbove < 0) return now;
    let lo = lastAbove;
    let hi = Math.min(horizon, lastAbove + step);
    for (let i = 0; i < 20; i += 1) {
        const mid = (lo + hi) / 2;
        if (totalAt(mid) > threshold) lo = mid;
        else hi = mid;
    }
    return new Date(hi);
}

/** Próximo pico (se a curva ainda está subindo por causa de uma dose recente). */
function upcomingPeak(now) {
    const t0 = now.getTime();
    const tau = halfLifeMs();
    const { tmax } = unitPeak(tau);
    const recent = state.drinks.filter((d) => d.at <= t0 && t0 - d.at < tmax);
    if (!recent.length) return null;
    let best = { t: t0, mg: totalAt(t0) };
    const end = Math.max(...recent.map((d) => d.at)) + tmax * 1.4;
    for (let t = t0; t <= end; t += 60 * 1000) {
        const mg = totalAt(t);
        if (mg > best.mg) best = { t, mg };
    }
    return best.t > t0 + 60 * 1000 ? best : null;
}

/* ---------- Render ---------- */

// Os identificadores antigos continuam válidos nos registros do diário.
// Só os traçados deste catálogo entram no SVG.
const vessels = new Map([
    ['☕', 'M3 10h14v3a7 6 0 0 1-14 0zM17 11h2a3 3 0 0 1 0 6h-3M2 21h17M8 7Q6 5 8 3m4 4q-2-2 0-4'],
    ['🫖', 'M4 3h16l-5 8H9ZM3 11h18M7 14h10l2 7H5zM10 18h4'],
    ['🥛', 'M5 3h14l-2 18H7zM6 10h12M7 14h10'],
    ['🫧', 'M3 10h15v3a7.5 7 0 0 1-15 0zM18 11q8 1 1 6h-2M4 10Q4 4 8 6q3-6 6 0 3-1 3 4'],
    ['🥄', 'M7 13C2 10 3 4 7 3s8 4 5 8l9 8-2 2-9-9z'],
    ['🍵', 'M2 10h20Q21 20 12 20T2 10ZM8 6q-2-2 0-4m4 4q-2-2 0-4m4 4q-2-2 0-4'],
    ['🌿', 'M4 17C0 8 11 4 21 3c-1 10-5 19-14 16M3 22l13-13M9 16v-5'],
    ['🧉', 'M6 8h12l-1 3q7 10-5 10T7 11zM6 11h12M13 8l3-6h4'],
    ['⚡', 'M6 3h12v18H6zM6 6h12M13 8l-4 6h6l-4 5'],
    ['🥤', 'M4 7h16l-2 14H6zM3 7h18M13 7l2-5h4M6 13h12'],
    ['🍫', 'M5 3h14v18H5zM5 9h14M5 15h14M12 3v18'],
    ['🌱', 'M3 12h17q-1 9-8 9t-9-9ZM12 12Q10 3 4 4q0 6 8 6M12 10q1-8 8-8-1 7-8 8']
]);

function drinkIcon(id) {
    const path = vessels.get(id) || 'M4 12h16M12 4v16';
    return `<svg viewBox="0 0 24 24" class="vessel" aria-hidden="true"><path d="${path}"/></svg>`;
}

// A simulação nunca entra no diário. Toda projeção usa o mesmo modelo
// de absorção das doses registradas e a próxima hora de dormir configurada.
let previewDose = null;
function setPreview(drink) {
    previewDose = drink;
    $('dose-add').ariaPressed = String(!drink);
    $('dose-plan').ariaPressed = String(!!drink);
    $('projection').hidden = !drink;
    for (const button of $('drink-grid').children) {
        if (drink) button.ariaPressed = String(button.dataset.drink === drink.id);
        else button.removeAttribute('aria-pressed');
    }
    hideHover();
    drawChart(new Date());
}

function renderDrinks() {
    const grid = $('drink-grid');
    grid.innerHTML = CATALOG.map((drink) => `
        <button class="drink-btn" type="button" data-drink="${drink.id}">
            ${drinkIcon(drink.icon)}
            <span class="dose">${drink.mg}<small> mg</small></span>
            <span class="name">${drink.name}</span>
            <span class="meta">${drink.hint}</span>
        </button>
    `).join('');
}

function renderHero(now) {
    const mg = totalAt(now.getTime());
    const rounded = mg < 10 ? mg.toFixed(1).replace('.', ',') : Math.round(mg);
    $('current-mg').textContent = rounded;
    $('greeting').textContent = greetingFor(now);
    $('status-label').textContent = statusFor(mg, state.settings.sleepThresholdMg);

    const today = drinksToday(now);
    const ingested = today.reduce((sum, d) => sum + d.mg, 0);
    const tau = halfLifeMs();
    const { tmax } = unitPeak(tau);
    // Pico do dia: maior valor da curva desde o início do dia (amostras de 5 min).
    let peak = mg;
    if (today.length) {
        const from = caffeineDayStart(now).getTime();
        const to = Math.max(now.getTime(), today[today.length - 1].at + tmax * 1.5);
        for (let t = from; t <= to; t += 5 * 60 * 1000) peak = Math.max(peak, totalAt(t));
    }
    const tauH = String(state.settings.halfLifeHours).replace('.', ',');
    const rising = upcomingPeak(now);
    if (rising) {
        $('status-label').textContent = `Subindo — a última xícara ainda está sendo absorvida. Pico de ~${Math.round(rising.mg)} mg às ${formatTime(new Date(rising.t))}.`;
    }
    $('hero-level').dataset.trend = rising ? 'up' : mg >= 2 ? 'down' : 'flat';

    $('hero-meta').textContent = today.length
        ? `Hoje: ${Math.round(ingested)} mg ingeridos · pico ~${Math.round(peak)} mg · meia-vida ${tauH} h`
        : `Cada dose atinge o pico ~${Math.round(tmax / 60000)} min depois e cai pela metade a cada ${tauH} h. Toque numa xícara para começar.`;
}

function renderSleep(now) {
    const bed = nextBedtime(now);
    const dose = state.settings.defaultDoseMg;
    const cutoff = cutoffForDose(now, bed, dose);
    const clear = clearAt(now);
    const lead = $('sleep-lead');
    const cutoffEl = $('cutoff-time');
    const cutoffHint = $('cutoff-hint');
    const clearEl = $('clear-time');
    const clearHint = $('clear-hint');
    const cutoffBox = cutoffEl.closest('.sleep-stat');

    cutoffBox.classList.toggle('is-late', cutoff.kind === 'late' || cutoff.kind === 'over');

    if (cutoff.kind === 'over') {
        cutoffEl.textContent = 'já passou';
        cutoffHint.textContent = `${Math.round(cutoff.existingAtBed)} mg na hora de deitar`;
        lead.textContent = `Com o que já está no corpo, você chega às ${formatTime(bed)} acima do teto de ${state.settings.sleepThresholdMg} mg.`;
    } else if (cutoff.kind === 'anytime') {
        cutoffEl.textContent = formatTime(bed);
        cutoffHint.textContent = `${dose} mg ainda cabem`;
        lead.textContent = `Dá para tomar mais um (${dose} mg) e mesmo assim deitar às ${formatTime(bed)} abaixo do teto.`;
    } else if (cutoff.kind === 'late') {
        cutoffEl.textContent = formatTime(cutoff.latest);
        cutoffHint.textContent = `já passou · ${dose} mg`;
        lead.textContent = `O último café de ${dose} mg deveria ter sido às ${formatTime(cutoff.latest)} para deitar às ${formatTime(bed)}.`;
    } else {
        cutoffEl.textContent = formatTime(cutoff.latest);
        cutoffHint.textContent = `para ${dose} mg`;
        lead.textContent = `Para deitar às ${formatTime(bed)} com no máximo ${state.settings.sleepThresholdMg} mg, o último café (${dose} mg) é às ${formatTime(cutoff.latest)}.`;
    }

    if (clear <= now) {
        clearEl.textContent = 'agora';
        clearHint.textContent = 'já abaixo do teto';
    } else {
        clearEl.textContent = formatTime(clear);
        const hours = (clear - now) / 36e5;
        clearHint.textContent = hours >= 1
            ? `em ${hours.toFixed(1).replace('.', ',')} h`
            : `em ${Math.round((clear - now) / 60000)} min`;
    }
}

function renderLog(now) {
    const today = [...drinksToday(now)].sort((a, b) => b.at - a.at);
    const list = $('log-list');
    const ingested = today.reduce((sum, d) => sum + d.mg, 0);
    $('today-total').textContent = `${Math.round(ingested)} mg`;

    if (!today.length) {
        list.innerHTML = '<li class="log-empty">Nada ainda. O primeiro café do dia vira o ponto de partida da curva.</li>';
        return;
    }

    const template = $('log-entry');
    list.replaceChildren(...today.map((d) => {
        const item = template.content.firstElementChild.cloneNode(true);
        const left = remainingFromDose(d.mg, d.at, now.getTime(), halfLifeMs());
        item.querySelector('.icon').innerHTML = drinkIcon(d.icon);
        item.querySelector('.name').textContent = d.name;
        item.querySelector('.when').textContent = `${formatTime(new Date(d.at))} · restam ${left < 10 ? left.toFixed(1) : Math.round(left)} mg`;
        item.querySelector('.mg').textContent = `${d.mg} mg`;
        const remove = item.querySelector('.remove');
        remove.dataset.remove = d.id;
        remove.setAttribute('aria-label', `Remover ${d.name}`);
        return item;
    }));
}

function renderWeek(now) {
    const start = caffeineDayStart(now);
    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
        const day = new Date(start);
        day.setDate(start.getDate() - i);
        const from = day.getTime();
        const to = from + 24 * 60 * 60 * 1000;
        const total = state.drinks
            .filter((d) => d.at >= from && d.at < to)
            .reduce((sum, d) => sum + d.mg, 0);
        days.push({ date: day, total, isToday: i === 0 });
    }

    const max = Math.max(120, ...days.map((d) => d.total));
    const avg = days.reduce((sum, d) => sum + d.total, 0) / days.length;
    $('week-avg').textContent = `média ${Math.round(avg)} mg`;

    $('week-bars').innerHTML = days.map((d) => {
        const h = d.total ? Math.max(6, Math.round((d.total / max) * 88)) : 0;
        return `
            <div class="week-day${d.isToday ? ' is-today' : ''}">
                <strong>${d.total ? Math.round(d.total) : '–'}</strong>
                <div class="week-col" aria-hidden="true">
                    <div class="week-fill" style="height:${h}px"></div>
                </div>
                <span>${WEEK_LABELS[d.date.getDay()]}</span>
            </div>
        `;
    }).join('');
}

function renderSettings() {
    $('setting-halflife').value = state.settings.halfLifeHours;
    $('halflife-label').textContent = `${String(state.settings.halfLifeHours).replace('.', ',')} h`;
    $('setting-threshold').value = state.settings.sleepThresholdMg;
    $('threshold-label').textContent = `${state.settings.sleepThresholdMg} mg`;
    $('setting-dose').value = state.settings.defaultDoseMg;
    $('dose-label').textContent = `${state.settings.defaultDoseMg} mg`;
    $('bedtime').value = state.settings.bedtime;
}

/* ---------- Canvas ---------- */

const chart = {
    canvas: $('curve'),
    ctx: null,
    start: 0,
    end: 0,
    maxY: 120,
    points: [],
    width: 0,
    height: 0,
    pad: { t: 24, r: 18, b: 32, l: 48 }
};

function cssVar(name, fallback) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
}

function resizeCanvas() {
    const { canvas } = chart;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
    }
    chart.width = rect.width;
    chart.height = rect.height;
    chart.ctx = canvas.getContext('2d');
    chart.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function xOf(t) {
    const { start, end, pad, width } = chart;
    const inner = width - pad.l - pad.r;
    return pad.l + ((t - start) / (end - start)) * inner;
}

function yOf(mg) {
    const { maxY, pad, height } = chart;
    const inner = height - pad.t - pad.b;
    return pad.t + (1 - mg / maxY) * inner;
}

function drawChart(now) {
    resizeCanvas();
    const ctx = chart.ctx;
    if (!ctx) return;

    const dayStart = caffeineDayStart(now);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    chart.start = dayStart.getTime();
    chart.end = dayEnd.getTime();

    const doseMg = previewDose?.mg || 0;
    const instant = now.getTime();
    const tau = halfLifeMs();
    if (previewDose) {
        const bed = nextBedtime(now);
        const base = totalAt(bed.getTime());
        const estimated = base + remainingFromDose(doseMg, instant, bed.getTime(), tau);
        $('forecast').textContent = `Às ${formatTime(bed)}, cerca de ${Math.round(base)} mg sem a dose ou ${Math.round(estimated)} mg com ela. A linha tracejada mostra a simulação.`;
        $('dose-save').textContent = 'Registrar ' + previewDose.name;
    }
    chart.points = [];
    let peak = state.settings.sleepThresholdMg;
    for (let i = 0; i <= CHART_SAMPLES; i += 1) {
        const t = chart.start + ((chart.end - chart.start) * i) / CHART_SAMPLES;
        const mg = totalAt(t);
        const estimate = mg + remainingFromDose(doseMg, instant, t, tau);
        peak = Math.max(peak, estimate);
        chart.points.push({ t, mg, estimate });
    }
    chart.maxY = Math.max(80, Math.ceil((peak * 1.18) / 20) * 20);

    const bean = cssVar('--bean', '#8a4b2a');
    const crema = cssVar('--crema', '#d9a36a');
    const text = cssVar('--text-tertiary', '#64748b');
    const track = cssVar('--ring-track', 'rgba(15,23,42,0.08)');
    const { width, height, pad } = chart;

    ctx.clearRect(0, 0, width, height);

    ctx.strokeStyle = track;
    ctx.lineWidth = 1;
    const ticks = 4;
    ctx.font = '600 11.5px Outfit, system-ui, sans-serif';
    ctx.fillStyle = text;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= ticks; i += 1) {
        const mg = (chart.maxY * i) / ticks;
        const y = yOf(mg);
        ctx.beginPath();
        ctx.moveTo(pad.l, y);
        ctx.lineTo(width - pad.r, y);
        ctx.stroke();
        ctx.fillText(i === ticks ? `${Math.round(mg)} mg` : `${Math.round(mg)}`, pad.l - 8, y);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '500 11px Outfit, system-ui, sans-serif';
    for (let h = 0; h < 24; h += 4) {
        const t = chart.start + h * 36e5;
        const x = xOf(t);
        const labelDate = new Date(t);
        ctx.fillText(formatTime(labelDate), x, height - pad.b + 10);
    }

    const threshold = state.settings.sleepThresholdMg;
    const ty = yOf(threshold);
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = bean;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(pad.l, ty);
    ctx.lineTo(width - pad.r, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.85;
    ctx.font = '600 10px Outfit, system-ui, sans-serif';
    ctx.fillStyle = bean;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('limite sono', pad.l + 4, ty - 3);
    ctx.restore();

    const bed = nextBedtime(now).getTime();
    if (bed >= chart.start && bed <= chart.end) {
        const bx = xOf(bed);
        ctx.save();
        ctx.strokeStyle = text;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.moveTo(bx, pad.t);
        ctx.lineTo(bx, height - pad.b);
        ctx.stroke();
        ctx.globalAlpha = 0.8;
        ctx.font = '600 10px Outfit, system-ui, sans-serif';
        ctx.fillStyle = text;
        const flip = bx + 40 > width - pad.r;
        ctx.textAlign = flip ? 'right' : 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('dormir', bx + (flip ? -5 : 5), pad.t + 2);
        ctx.restore();
    }

    ctx.beginPath();
    chart.points.forEach((p, i) => {
        const x = xOf(p.t);
        const y = yOf(p.mg);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.lineTo(xOf(chart.end), height - pad.b);
    ctx.lineTo(xOf(chart.start), height - pad.b);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, pad.t, 0, height - pad.b);
    fill.addColorStop(0, crema);
    fill.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.38;
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    chart.points.forEach((p, i) => {
        const x = xOf(p.t);
        const y = yOf(p.mg);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = bean;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    if (previewDose) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(xOf(instant), yOf(totalAt(instant)));
        for (const p of chart.points) if (p.t > instant) ctx.lineTo(xOf(p.t), yOf(p.estimate));
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = cssVar('--projection', '#137764');
        ctx.stroke();
        ctx.restore();
    }
    const nx = xOf(now.getTime());
    const ny = yOf(totalAt(now.getTime()));
    if (now.getTime() >= chart.start && now.getTime() <= chart.end) {
        ctx.beginPath();
        ctx.arc(nx, ny, 9, 0, Math.PI * 2);
        ctx.fillStyle = cssVar('--crema', '#d9a36a');
        ctx.globalAlpha = 0.28;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(nx, ny, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = bean;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = cssVar('--bg-card', '#fff');
        ctx.stroke();
    }

    const today = drinksToday(now);
    ctx.fillStyle = bean;
    for (const drink of today) {
        ctx.beginPath();
        ctx.arc(xOf(drink.at), yOf(totalAt(drink.at)), 3.2, 0, Math.PI * 2);
        ctx.fill();
    }

    chart.canvas.setAttribute('aria-valuemax', Math.round((chart.end - chart.start) / 60000));
    $('chart-range').textContent = formatDayLabel(dayStart);
}

function chartAtX(clientX) {
    const rect = chart.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const inner = chart.width - chart.pad.l - chart.pad.r;
    const ratio = clamp((x - chart.pad.l) / inner, 0, 1);
    const t = chart.start + ratio * (chart.end - chart.start);
    return { t, mg: totalAt(t), x };
}

function showHover(clientX) {
    if (!chart.end) return;
    const hover = $('chart-hover');
    const { t, mg } = chartAtX(clientX);
    hover.hidden = false;
    $('chart-hover-time').textContent = formatTime(new Date(t));
    $('chart-hover-mg').textContent = `${mg < 10 ? mg.toFixed(1) : Math.round(mg)} mg`;
    if (previewDose && t > Date.now()) {
        const simulated = mg + remainingFromDose(previewDose.mg, Date.now(), t, halfLifeMs());
        $('chart-hover-mg').textContent += ' · sim. ' + Math.round(simulated) + ' mg';
    }
    chart.cursorTime = t;
    chart.canvas.setAttribute('aria-valuenow', Math.round((t - chart.start) / 60000));
    chart.canvas.setAttribute('aria-valuetext', $('chart-hover-time').textContent + ', ' + $('chart-hover-mg').textContent);
    // Mira: linha vertical + ponto sobre a curva (DOM, sem redesenhar o canvas).
    const x = xOf(t);
    const y = yOf(mg);
    const cursor = $('chart-cursor');
    cursor.hidden = false;
    cursor.style.transform = `translateX(${x.toFixed(1)}px)`;
    const dot = $('chart-dot');
    dot.style.transform = `translateY(${y.toFixed(1)}px)`; // o X vem do cursor pai
    // Balão fica do lado oposto ao dedo para não ficar embaixo dele.
    hover.classList.toggle('is-right', x < chart.width * 0.45);
}

function hideHover() {
    $('chart-hover').hidden = true;
    $('chart-cursor').hidden = true;
}

function render() {
    const now = new Date();
    renderSettings();
    renderHero(now);
    renderSleep(now);
    renderLog(now);
    renderWeek(now);
    drawChart(now);
}

/* ---------- Modais ---------- */

let modalOpener = null;

function openModal(id) {
    const el = $(id);
    modalOpener = document.activeElement;
    el.hidden = false;
    document.body.classList.add('has-modal');
    const close = el.querySelector('.icon-btn');
    close?.focus();
}

function closeModal(id) {
    const el = $(id);
    if (el.hidden) return;
    el.hidden = true;
    if (!document.querySelector('.modal-backdrop:not([hidden])')) document.body.classList.remove('has-modal');
    if (modalOpener && document.contains(modalOpener)) modalOpener.focus({ preventScroll: true });
    modalOpener = null;
}

function toLocalInput(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function bind() {
    renderDrinks();

    $('dose-plan').addEventListener('click', () => setPreview(previewDose || CATALOG[0]));
    $('dose-add').addEventListener('click', () => setPreview(null));
    $('dose-save').addEventListener('click', () => {
        if (!previewDose) return;
        const drink = previewDose;
        setPreview(null);
        addDrink(drink);
        $('dose-add').focus({ preventScroll: true });
    });
    $('drink-grid').addEventListener('click', (event) => {
        const btn = event.target.closest('[data-drink]');
        if (!btn) return;
        const drink = catalogById(btn.dataset.drink);
        if (!drink) return;
        if (previewDose) setPreview(drink);
        else addDrink(drink);
    });

    $('log-list').addEventListener('click', (event) => {
        const btn = event.target.closest('[data-remove]');
        if (!btn) return;
        removeDrink(btn.dataset.remove);
    });

    $('bedtime').addEventListener('change', () => {
        state.settings.bedtime = $('bedtime').value || DEFAULTS.bedtime;
        persist();
        render();
    });

    $('btn-settings').addEventListener('click', () => openModal('settings-modal'));
    $('btn-close-settings').addEventListener('click', () => closeModal('settings-modal'));
    $('settings-modal').addEventListener('click', (event) => {
        if (event.target.id === 'settings-modal') closeModal('settings-modal');
    });

    $('btn-custom').addEventListener('click', () => {
        $('custom-name').value = '';
        $('custom-mg').value = '80';
        $('custom-when').value = toLocalInput(new Date());
        openModal('custom-modal');
        $('custom-name').focus();
    });
    $('btn-close-custom').addEventListener('click', () => closeModal('custom-modal'));
    $('custom-modal').addEventListener('click', (event) => {
        if (event.target.id === 'custom-modal') closeModal('custom-modal');
    });

    $('custom-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const name = $('custom-name').value.trim() || 'Dose';
        const mg = Number($('custom-mg').value);
        let when = $('custom-when').value ? new Date($('custom-when').value) : new Date();
        if (!Number.isFinite(when.getTime())) when = new Date();
        if (!Number.isFinite(mg) || mg <= 0) {
            $('custom-mg').focus();
            return;
        }
        // Registro é do que já foi bebido: no máximo “agora”, no mínimo 14 dias atrás.
        const at = clamp(when.getTime(), Date.now() - HISTORY_DAYS * 864e5, Date.now());
        addDrink({ name, mg, icon: '✨', at });
        closeModal('custom-modal');
    });

    const syncRange = (inputId, labelId, key, suffix, renderAfter = true) => {
        const input = $(inputId);
        const apply = () => {
            const value = Number(input.value);
            state.settings[key] = value;
            $(labelId).textContent = `${String(value).replace('.', ',')} ${suffix}`;
            persist();
            if (renderAfter) render();
        };
        input.addEventListener('input', apply);
    };
    syncRange('setting-halflife', 'halflife-label', 'halfLifeHours', 'h');
    syncRange('setting-threshold', 'threshold-label', 'sleepThresholdMg', 'mg');
    syncRange('setting-dose', 'dose-label', 'defaultDoseMg', 'mg');

    $('btn-export').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `grao-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        // Revogar no mesmo tick cancela o download no Safari/Firefox.
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        toast('Histórico exportado');
    });

    $('btn-clear').addEventListener('click', () => {
        if (!state.drinks.length) {
            toast('Nada para apagar');
            return;
        }
        const backup = state.drinks.slice();
        state.drinks = [];
        persist();
        closeModal('settings-modal');
        render();
        toast('Histórico apagado', {
            label: 'Desfazer',
            run: () => {
                state.drinks = [...backup, ...state.drinks].sort((a, b) => a.at - b.at);
                persist();
                render();
            }
        });
    });

    const canvas = $('curve');
    const inspect = t => showHover(canvas.getBoundingClientRect().left + xOf(clamp(t, chart.start, chart.end)));
    canvas.addEventListener('focus', () => {
        // Clique e toque também focam o canvas: ali vale o ponto apontado, não o "agora".
        if (canvas.matches(':focus-visible')) inspect(Date.now());
    });
    canvas.addEventListener('blur', hideHover);
    canvas.addEventListener('keydown', event => {
        const t = chart.cursorTime ?? Date.now();
        const step = 15 * 60000;
        const times = {
            ArrowLeft: t - step, ArrowRight: t + step, ArrowDown: t - step, ArrowUp: t + step,
            PageDown: t - 4 * step, PageUp: t + 4 * step, Home: chart.start, End: chart.end
        };
        if (!Object.hasOwn(times, event.key)) return;
        event.preventDefault();
        inspect(times[event.key]);
    });
    canvas.addEventListener('pointermove', (event) => showHover(event.clientX));
    let hideTimer = 0;
    canvas.addEventListener('pointerdown', (event) => {
        clearTimeout(hideTimer);
        // Best-effort: lança InvalidStateError se o ponteiro já terminou.
        try {
            canvas.setPointerCapture(event.pointerId);
        } catch (err) {
            /* segue sem captura */
        }
        showHover(event.clientX);
    });
    canvas.addEventListener('pointerup', (event) => {
        clearTimeout(hideTimer);
        if (event.pointerType !== 'mouse') hideTimer = setTimeout(hideHover, 1400);
    });
    canvas.addEventListener('pointerleave', (event) => {
        // No toque, o leave chega junto do pointerup: quem esconde é o temporizador.
        if (event.pointerType === 'mouse') hideHover();
    });
    canvas.addEventListener('pointercancel', hideHover);

    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        closeModal('settings-modal');
        closeModal('custom-modal');
    });

    const redrawChart = () => drawChart(new Date());
    if (window.LabRuntime) LabRuntime.debounceResize(redrawChart);
    else window.addEventListener('resize', redrawChart);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') render();
    });

    if (window.LabTheme) {
        LabTheme.onChange(() => drawChart(new Date()));
    } else {
        const mo = new MutationObserver(() => drawChart(new Date()));
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }
}

bind();
render();
// 15 s: a curva com absorção muda rápido na primeira hora depois de uma xícara.
if (window.LabRuntime) LabRuntime.createInterval(render, 15_000).start();
else setInterval(render, 15_000);
