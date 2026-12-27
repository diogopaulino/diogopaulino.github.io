/** Conectar à internet: discador do provedor grátis e banda larga ADSL. */
import { mmss, para, rect, reais, rrect, text, vgrad } from '../gfx.js?v=1';
import { icon } from '../icons.js?v=1';
import { drawProgress, newText } from '../ui.js?v=1';
import { Net, PULSO } from '../net.js?v=1';

const WHY = {
    tone: 'Erro 680: não há sinal de linha.\nO telefone está fora do gancho. Coloque o fone no lugar (e peça desculpas para quem estava falando).',
    hook: 'Erro 619: a linha caiu no meio da negociação.\nAlguém tirou o telefone do gancho bem na hora do barulhinho.'
};

export function openConnect(os) {
    return os.single('connect', () => {
        const net = os.net;
        const S = { tab: net.link === 'adsl' ? 1 : 0, msg: '', err: '', user: newText('rafinha@gratisja'), pass: newText('rafinha123'), save: true, hist: new Array(60).fill(0), ht: 0 };
        S.dial = (msg, why) => {
            if (msg === 'erro') {
                S.err = WHY[why];
                S.msg = '';
            } else if (msg === 'ok') S.msg = '';
            else S.msg = msg;
            win.dirty = true;
        };
        const win = os.wm.open({
            title: 'Conectar à internet', icon: 'phone', fixed: true, cw: 400, ch: 396, center: true,
            onNet: () => { S.err = ''; },
            onClose: () => net.cancelDial(),
            tick(dt) {
                if (!net.online && !net.stage) return;
                S.ht += dt;
                if (S.ht < 0.25) return;
                S.ht = 0;
                S.hist.push(net.rate);
                S.hist.shift();
                win.dirty = true;
            },
            paint(ui, w, h) {
                const c = ui.c;
                // faixa ilustrada
                rect(c, 0, 0, w, 64, vgrad(c, 0, 64, '#1f57c9', '#5a95ee'));
                for (let i = 0; i < 7; i++) {
                    c.strokeStyle = `rgba(255,255,255,${0.25 - i * 0.03})`;
                    c.lineWidth = 1.5;
                    c.beginPath();
                    c.arc(w - 60, 74, 16 + i * 14, Math.PI, Math.PI * 2);
                    c.stroke();
                }
                icon(c, 'net', w - 80, 14, 42);
                text(c, 'Conectar à internet', 16, 14, { size: 18, bold: true, color: '#fff' });
                text(c, net.online ? net.label : 'Escolha como você quer entrar', 16, 38, { color: '#dbe8ff' });
                if (net.online) {
                    online(ui, w, h);
                    return;
                }
                const y = ui.tabs('t', 10, 76, w - 20, h - 88, ['Discada (56k)', 'Banda larga (ADSL)'], S.tab, (i) => {
                    if (net.stage) return;
                    S.tab = i;
                    S.err = '';
                });
                if (S.tab === 0) dial(ui, w, y);
                else adsl(ui, w, y);
            }
        });

        function dial(ui, w, y) {
            const c = ui.c;
            const row = (lb, yy, id, st, o) => {
                text(c, lb, 26, yy + 11, { mid: true });
                ui.field(id, 128, yy, w - 156, 23, st, o);
            };
            row('Usuário:', y, 'u', S.user);
            row('Senha:', y + 30, 'p', S.pass, { password: true });
            text(c, 'Discar para:', 26, y + 71, { mid: true });
            text(c, 'Grátis Já — 0,1500-2004', 128, y + 71, { mid: true, bold: true });
            ui.check('sv', 128, y + 90, S.save, 'Salvar a senha (a sua mãe já sabe)', (v) => { S.save = v; });
            rrect(c, 24, y + 116, w - 48, 72, 4, S.err ? '#fff0ec' : '#eef4ff', S.err ? '#e0957f' : '#a9c1ea');
            if (net.stage) {
                text(c, S.msg, 36, y + 128, { bold: true, max: w - 72 });
                drawProgress(c, 36, y + 154, w - 72, 16, net.stage.t / 10.4);
            } else if (S.err) para(c, S.err, 36, y + 124, w - 72, { color: '#8c1a05', lh: 16 });
            else {
                const cheap = Net.cheap(os.now());
                text(c, cheap ? 'Pulso único agora! (sábado depois das 14h)' : 'Tarifa normal: 1 pulso a cada 4 minutos', 36, y + 125, { bold: true, color: '#1f57c9', max: w - 72 });
                para(c, cheap ? `A ligação inteira custa ${reais(PULSO)}, até segunda às 6h. Só não pode deixar cair.` : 'Espere a meia-noite, como todo mundo.', 36, y + 144, w - 72, { lh: 16 });
            }
            if (net.stage) ui.button('dc', w - 126, y + 204, 100, 27, 'Cancelar', () => { net.cancelDial(); S.msg = ''; });
            else ui.button('dc', w - 126, y + 204, 100, 27, 'Discar', () => { S.err = ''; net.dial(S.dial); }, { def: true, icon: 'phone' });
            text(c, 'Provedor grátis: você paga só o pulso.', 26, y + 218, { mid: true, size: 11, color: '#666', max: w - 160 });
        }

        function adsl(ui, w, y) {
            const c = ui.c;
            const up = net.link === 'adsl';
            icon(c, 'phone', 26, y + 4, 34);
            text(c, 'Velocitá ADSL 256k', 72, y + 2, { bold: true, size: 14 });
            text(c, up ? 'Modem sincronizado. Luz do link acesa.' : 'Modem sem link.', 72, y + 24, { color: up ? '#1d7a1d' : '#a82010' });
            para(c, up ? 'Internet o dia inteiro sem ocupar o telefone. Franquia de 1 GB por mês (o Beto diz que ninguém nunca vai gastar tudo isso).' : 'O Nexus não encontrou o sinal da linha. Verifique se o modem ADSL do quarto está ligado e espere a luz de link ficar acesa.', 26, y + 58, w - 52, { lh: 17 });
            if (S.err) para(c, S.err, 26, y + 126, w - 52, { color: '#a82010', lh: 16 });
            text(c, 'R$ 89,90 por mês + assinatura do telefone', 26, y + 178, { size: 11, color: '#666' });
            ui.button('ac', w - 126, y + 204, 100, 27, 'Conectar', () => {
                if (net.link === 'adsl') net.connect('adsl');
                else {
                    S.err = 'Erro 678: o computador remoto não respondeu. Modem ADSL desligado.';
                    os.sound('error');
                }
            }, { def: true, icon: 'net' });
        }

        function online(ui, w, h) {
            const c = ui.c;
            const dialed = net.mode === 'dial';
            const L = [['Conexão', dialed ? 'Grátis Já (discada)' : 'Velocitá ADSL'], ['Duração', mmss(net.t)], ['Velocidade', dialed ? '49,3 Kbps' : '256 Kbps'], ['Recebidos', `${(net.received / 1024).toFixed(0)} KB`]];
            L.forEach(([a, b], i) => {
                text(c, `${a}:`, 24, 82 + i * 22);
                text(c, b, 116, 82 + i * 22, { bold: true });
            });
            // gráfico de tráfego
            const gx = 24;
            const gy = 176;
            const gw = w - 48;
            const gh = 74;
            rect(c, gx, gy, gw, gh, '#06140a', '#3c4a40');
            c.strokeStyle = 'rgba(70,170,90,.28)';
            c.lineWidth = 1;
            for (let i = 1; i < 4; i++) c.strokeRect(gx, gy + (gh * i) / 4 + 0.5, gw, 0.01);
            for (let i = 1; i < 12; i++) c.strokeRect(gx + (gw * i) / 12 + 0.5, gy, 0.01, gh);
            c.strokeStyle = '#5dff7a';
            c.lineWidth = 1.6;
            c.beginPath();
            S.hist.forEach((v, i) => c.lineTo(gx + 1 + (i / 59) * (gw - 2), gy + gh - 3 - (v / net.cap) * (gh - 10)));
            c.stroke();
            text(c, `${(net.rate / 1024).toFixed(1).replace('.', ',')} KB/s`, gx + gw - 8, gy + 7, { color: '#b7ffc4', align: 'right', bold: true });
            const y = gy + gh + 12;
            if (dialed) {
                const cheap = Net.cheap(os.now());
                rrect(c, 24, y, w - 48, 62, 4, '#fff8dc', '#d9b85a');
                text(c, `Pulsos: ${net.pulses}   Custo: ${reais(net.pulses * PULSO)}`, 36, y + 9, { bold: true, size: 13 });
                para(c, cheap ? `Pulso único. Em dia útil já ${net.fullPulses > 1 ? `seriam ${net.fullPulses} pulsos` : 'seria 1 pulso'} (${reais(net.fullPulses * PULSO)}).` : 'Horário comercial: a conta está rodando.', 36, y + 31, w - 72, { lh: 15, size: 11 });
            } else {
                rrect(c, 24, y, w - 48, 62, 4, '#e9f7e6', '#8cc57f');
                text(c, 'Sem pulso, sem barulhinho, sem briga.', 36, y + 9, { bold: true });
                text(c, 'O telefone de casa está livre.', 36, y + 32, { size: 11 });
            }
            ui.button('off', w - 134, h - 40, 110, 27, 'Desconectar', () => {
                if (net.mode === 'dial') os.sound('modemHang');
                net.drop('user');
            });
            ui.button('nav', 24, h - 40, 130, 27, 'Abrir o Órbita', () => os.open('browser'), { icon: 'globe' });
        }
        return win;
    });
}
