/** Percursos opcionais do guia. As visitas já feitas valem como carimbos,
 * inclusive ao carregar uma partida anterior à criação do passaporte. */
import { spotById } from './catalogo.js';

export const TRAILS = [
    { key: 'ondas', name: 'Ondas do José Menino', prize: 60, ids: ['skatepark', 'tomie', 'emissario', 'museuSurfe'] },
    { key: 'centro', name: 'Do bonde à Pinacoteca', prize: 80, ids: ['bonde', 'fonte9', 'bandeiras', 'concha', 'pinacoteca'] },
    { key: 'porto', name: 'Caminho do Estuário', prize: 100, ids: ['aquario', 'muretas', 'deck', 'museuPesca', 'perdigao', 'balsa'] }
];

export function progress(app, trail) {
    const missing = trail.ids.filter(id => !app.visited.has(id));
    const paid = app.settings.stamps?.[trail.key] === true;
    return { count: trail.ids.length - missing.length, paid, next: missing.length ? spotById(missing[0]) : null };
}

export function redeem(app, trail, pay) {
    const state = progress(app, trail);
    if (state.paid || state.count !== trail.ids.length) return false;
    const s = app.settings, previous = s.stamps;
    // O carimbo e o crédito entram na mesma gravação, inclusive no último
    // circuito. Reiniciar as descobertas do guia não repõe o prêmio.
    s.stamps = { ...previous, [trail.key]: true };
    if (pay(app, trail.name, trail.prize)) return true;
    s.stamps = previous;
    return false;
}

/** Ponto serializável sem copiar a ficha, a imagem e as fontes do guia. */
export function trailStop(app, key) {
    const trail = TRAILS.find(t => t.key === key);
    if (!trail) return null;
    const { next, paid } = progress(app, trail);
    if (!next || paid) return null;
    const { id, name, x, z, lx, lz } = next;
    return { id, name, x, z, lx, lz, trail: key };
}

export function showTrails(app, holder, pay) {
    const busy = app.missions?.id || app.driver.fare || app.race?.active || app.patrol.active;
    holder.replaceChildren();
    for (const trail of TRAILS) {
        const { count, paid, next } = progress(app, trail);
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.state = paid ? 'paid' : next ? 'route' : 'ready';
        const label = document.createElement('b'), note = document.createElement('small');
        const mark = document.createElement('span');
        label.textContent = trail.name;
        note.textContent = paid ? 'Prêmio recebido' : !next ? 'Receber R$ ' + trail.prize :
            busy ? 'Conclua a atividade para traçar a rota' : 'Rota até ' + next.short + ' · R$ ' + trail.prize;
        mark.textContent = paid ? '✓' : count + '/' + trail.ids.length;
        button.disabled = paid || !!(next && busy);
        button.append(label, note, mark);
        button.onclick = () => {
            if (!next) {
                if (redeem(app, trail, pay)) {
                    app.audio.chime(true);
                    app.caderno.openWallet();
                    document.getElementById('walletClose').focus({ preventScroll: true });
                }
                return;
            }
            document.getElementById('wallet').close();
            app.setPaused(false);
            app.applyMode('tourist');
            app.pinned = app.target = trailStop(app, trail.key);
            app.ui.toast('Destino · ' + next.name, 2400);
        };
        holder.append(button);
    }
}
