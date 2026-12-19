import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Amostras das telas de entrada. O intervalo entre callbacks do navegador
// inclui a espera por vsync e não mede o custo de renderização da GPU.
function inspectView() {
    const visible = [...document.querySelectorAll('button,a[href],input,select,textarea,[role=button]')]
        .filter(el => el.offsetWidth && el.offsetHeight && !el.closest('[inert]')
            && getComputedStyle(el).visibility === 'visible' && el.getBoundingClientRect().top < innerHeight);
    const small = visible.filter(el => el.offsetWidth < 44 || el.offsetHeight < 44);
    const unnamed = visible.filter(el => !el.innerText?.trim() && !el.ariaLabel
        && !el.title && !el.labels?.length && !el.getAttribute('aria-labelledby'));
    return {
        width: innerWidth, height: innerHeight,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        load: Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),
        small: small.length, unnamed: unnamed.length,
        examples: small.slice(0, 6).map(el => (el.id || el.className || el.tagName) + ' ' + el.offsetWidth + 'x' + el.offsetHeight)
    };
}

function sampleFrames() {
    return new Promise(resolve => {
        const ts = [];
        function tick(t) {
            ts.push(t);
            if (ts.length < 50 && t - ts[0] <= 1200) return requestAnimationFrame(tick);
            resolve(ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b));
        }
        requestAnimationFrame(tick);
    });
}

export function createCapture(dir, path, errors) {
    const slug = (path.split('/')[2] ?? 'home') || 'galeria';
    let bytes = 0;
    const log = { slug, errors, failed: [], views: [] };
    return {
        receive({ method, params }) {
            if (method === 'Network.loadingFinished') bytes += params.encodedDataLength;
            if (method === 'Network.loadingFailed' && !params.canceled) log.failed.push(params.errorText);
        },
        async measure(send, evaluate, width) {
            if (process.env.CAPTURE_MODE === 'scene' && !['home','galeria'].includes(slug)) {
                const { prepareScene } = await import('./scene-capture.mjs');
                await prepareScene(slug, send, evaluate);
            } else {
                await delay(width === 375 ? 650 : 270);
            }
            for (let i = 0; i < 60 && await evaluate('!!document.querySelector("#loadingOverlay")?.offsetWidth'); i++) {
                await delay(150);
            }
            const view = await evaluate(`(${inspectView})()`);
            view.bytes = bytes;
            if (width === 1280) {
                const times = await evaluate(`(${sampleFrames})()`);
                view.p50 = +times[Math.floor(times.length * 0.50)].toFixed(2);
                view.p95 = +times[Math.floor(times.length * 0.95)].toFixed(2);
                view.samples = times.length;
                view.heap = (await send('Runtime.getHeapUsage')).usedSize;
            }
            log.views.push(view);
            const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 89 });
            await mkdir(dir, { recursive: true });
            await writeFile(join(dir, slug + '-' + width + '.jpg'), Buffer.from(shot.data, 'base64'));
        },
        async save() {
            if (log.failed.length) console.warn(slug, log.failed);
            await writeFile(join(dir, slug + '.json'), JSON.stringify(log, null, 2));
        }
    };
}
