/**
 * Boletins de Dani. As fichas correspondentes do guia (catalogo.js)
 * trazem o histórico e as fontes. Cada local só entra uma vez por sessão.
 */
import { showTrails } from './passaporte.js';
import { spotById } from './catalogo.js';

const NOTES = {
    porchat: 'A ilha já foi chamada de Ilha das Cabras, do Mudo e das Cobras.',
    urubuquecaba: 'Na maré baixa, a areia quase liga a ilha à praia. Benedito Calixto pintou essa paisagem.',
    skatepark: 'A pista do Novo Quebra-Mar tem 2.400 m². Foi inaugurada na final do Brasileiro de Street de 2023.',
    tomie: 'A onda vermelha de 15 metros celebra o centenário da imigração japonesa. Tomie Ohtake deixou a obra sem título.',
    emissario: 'Sob o parque passa o emissário. A tubulação avança uns 4,5 km mar adentro.',
    museuSurfe: 'Nos anos 1930, Thomas Rittscher surfou no Gonzaga com uma prancha feita a partir de uma revista.',
    japoneses: 'Essa família de bronze quase foi parar numa moeda japonesa do centenário da imigração.',
    saturnino: 'Saturnino de Brito separou a água da chuva do esgoto. Os canais mudaram a saúde e o desenho da cidade.',
    canais: 'Na inauguração do primeiro trecho, em 1907, barcos iluminados navegaram pelo canal.',
    jardins: 'O Guinness reconheceu os jardins da orla em 2002. São 5.335 metros de jardim à beira-mar.',
    onca: 'Quer distinguir a onça do leão nos jardins? A pista é a cauda de 1,20 m da onça.',
    bonde: 'Os bondes de passageiros pararam em 1971. Este voltou em 1984 para levar turistas do Embaré ao Canal 5.',
    fonte9: 'A fonte do Gonzaga foi inaugurada em 1936. Seus jatos chegam a 12 metros.',
    parqueBalneario: 'O antigo hotel hospedou o rei Alberto da Bélgica. Em 1966, o Santos Futebol Clube comprou o imóvel.',
    concha: 'O palco de 1981 aponta para a avenida. O som refletia nos prédios e voltava até a plateia.',
    predios: 'Por baixo da areia há argila mole. Ela cedeu de forma desigual sob as fundações de vários prédios da orla.',
    relogioDoSol: 'A longitude gravada no relógio foi medida a partir do Rio de Janeiro.',
    pinacoteca: 'O casarão de 1900 já foi asilo, pensionato e cortiço. A Pinacoteca abriu em 1992.',
    basilica: 'O órgão da Basílica do Embaré tem cerca de 3.800 tubos.',
    'fonte-sapo': 'Alunos do Instituto Dona Escolástica Rosa fizeram as esculturas da antiga Lagoa do Sapo.',
    farois: 'Quando as torres do Canal 6 pareciam uma só, os práticos sabiam que o navio estava no rumo certo.',
    aquario: 'O Aquário de Santos abriu em 1945. É o mais antigo do Brasil.',
    muretas: 'Carlos Lang desenhou as muretas em 1941 para a Ponta da Praia. O desenho virou símbolo de Santos.',
    museuPesca: 'O esqueleto de 23 metros é de uma baleia encontrada em Peruíbe. Durante a guerra, pensaram que fosse um submarino.',
    perdigao: 'Olhe a fachada da ponte. Os versos são de Narciso de Andrade.',
    balsa: 'Já em 1927 se falava num túnel entre Santos e Guarujá.',
    palmas: 'Até 2013 as mulheres não podiam comprar título do clube da ilha.'
};

export const BULLETINS = Object.entries(NOTES).map(([id, text]) => ({ spot: spotById(id), text }));
const $ = id => document.getElementById(id);

export class Caderno {
    constructor(app) {
        this.app = app;
        this.shown = new Set();
        this.wait = 3;
        this.time = this.scan = 0;
        this.button = $('bulletin');
        this.button.onclick = () => {
            this.hide();
            app.city.showSpot(this.current.id);
        };
        $('walletButton').onclick = () => this.openWallet();
        $('repair').onclick = () => this.repair();
        $('walletClose').onclick = () => $('wallet').close();
        $('wallet').onkeydown = e => e.stopPropagation();
        $('factsEnabled').checked = app.settings.bulletins !== false;
        $('factsEnabled').onchange = e => {
            app.settings.bulletins = e.target.checked;
            if (!e.target.checked) this.hide();
            app.saveSettings();
        };
    }

    hide() {
        this.time = 0;
        this.button.hidden = true;
    }

    update(dt) {
        const a = this.app;
        if (dt <= 0 || a.rig.phase !== 'walk' || a.mode !== 'tourist' || a.patrol.active ||
            a.race.active || a.missions.id || a.actionKit?.armed || a.settings.bulletins === false) {
            if (this.time) this.hide();
            return;
        }
        this.wait -= dt;
        const c = a.driver.car;
        // Não disputar espaço com uma ordem de parada, uma manobra ou o roteiro.
        const hint = a.ui.els.hint;
        const busy = (!hint.hidden && !hint.classList.contains('is-faded')) || !a.ui.els.action.hidden || c && (c.v > 18 || c.v < 0 || Math.abs(c.steer) > .5 || c.brake > .45 ||
            (a.driver.fare && Math.abs(a.driver.fare.target.x - c.x) < 80));
        if (this.time) {
            this.time -= dt;
            if (this.time <= 0 || busy || !a.ui.els.toast.hidden) this.hide();
        }
        if (this.wait > 0 || busy || !a.ui.els.toast.hidden || (this.scan -= dt) > 0) return;
        this.scan = 0.4;
        const p = a.player;
        let best;
        let distance = c ? 74 : 45;
        for (const entry of BULLETINS) {
            const s = entry.spot;
            if (this.shown.has(s.id) || Math.abs(p.x - s.x) > distance) continue;
            const d = Math.hypot(p.x - s.x, p.z - s.z);
            if (d < distance) { best = entry; distance = d; }
        }
        if (!best) return;
        const { spot, text } = best;
        this.shown.add(spot.id);
        this.current = spot;
        this.button.querySelector('strong').textContent = 'Dani · ' + spot.short;
        this.button.querySelector('span').textContent = text;
        this.button.hidden = false;
        this.time = 8;
        this.wait = 22;
    }

    openWallet() {
        const a = this.app;
        const car = a.driver.car;
        showTrails(a, $('trails'), transact);
        const album = $('album');
        const cards = (a.settings.postcards || []).map(spotById).filter(Boolean);
        album.hidden = !cards.length;
        album.querySelector('div').replaceChildren(...cards.map(spot => {
            const b = document.createElement('button'), pic = document.createElement('img'), title = document.createElement('b');
            pic.src = spot.mini;
            pic.alt = '';
            pic.loading = 'lazy';
            title.textContent = spot.short;
            b.type = 'button';
            b.append(pic, title);
            b.onclick = () => {
                $('wallet').close();
                a.city.showSpot(spot.id);
            };
            return b;
        }));
        const history = $('walletList');
        history.replaceChildren();
        const records = a.settings.ledger;
        for (const r of Array.isArray(records) ? records.slice(0, 8) : []) {
            if (!r || typeof r.name !== 'string' || !Number.isSafeInteger(r.amount)) continue;
            const li = document.createElement('li');
            const value = document.createElement('b');
            value.textContent = (r.amount > 0 ? '+ ' : '− ') + 'R$ ' + Math.abs(r.amount);
            value.className = r.amount > 0 ? 'credit' : 'debit';
            li.append(String(r.name), value);
            history.append(li);
        }
        if (!history.children.length) history.textContent = 'As próximas movimentações aparecem aqui.';
        $('walletCash').textContent = 'R$ ' + a.driver.cash;
        const cost = repairCost(car);
        const repair = $('repair');
        repair.disabled = !cost || a.patrol.active || a.driver.cash < cost || Math.abs(car.v) > 0.5;
        repair.textContent = !car ? 'Entre em um carro para consertá-lo' : !cost ? 'Carro em bom estado' :
            a.patrol.active ? 'Aguarde o fim das buscas' : Math.abs(car.v) > 0.5 ? 'Pare para chamar a oficina' :
            (a.driver.cash < cost ? 'Saldo insuficiente · ' : 'Consertar carro · ') + 'R$ ' + cost;
        if (!$('wallet').open) $('wallet').showModal();
    }

    repair() {
        const a = this.app;
        const c = a.driver.car;
        const cost = repairCost(c);
        if (!cost || a.patrol.active || Math.abs(c.v) > 0.5 || a.driver.cash < cost) return;
        transact(a, 'Oficina móvel', -cost);
        c.punctures = null;
        c.faults = 0;
        c.damage = c.frontDent = c.rearDent = c.panes = c.holes = c.holeOffsets = c.burst = 0;
        a.driver.refresh();
        a.patrol.pauseOptions();
        this.openWallet();
        $('walletClose').focus({ preventScroll: true });
    }
}

export const repairCost = car => {
    let glass = 0;
    for (let bits = car?.panes || 0; bits; bits >>= 1) glass += bits & 1;
    return car?.damage > 0 || glass || car?.punctures?.length || car?.faults ? 5 + Math.round(35 * Math.min(1, car.damage || 0)) + 6 * glass : 0;
};

export function transact(app, name, amount) {
    const wallet = app.driver;
    if (!Number.isSafeInteger(amount) || amount === 0 || wallet.cash + amount < 0) return false;
    const s = app.settings;
    s.cash = wallet.cash += amount;
    s.ledger = [{ name, amount }, ...(Array.isArray(s.ledger) ? s.ledger.slice(0, 7) : [])];
    app.saveSettings();
    return true;
}
