const preference = 'dinokun:avisos';
const tag = 'dinokun:cuidados';
const hour = 60 * 60 * 1000;

// Em celulares, o construtor Notification pode falhar mesmo com permissão.
// O worker só exibe os avisos que a aba aberta enviar e trata o clique.
async function registerWorker() {
  try {
    const sw = navigator.serviceWorker;
    if (!sw) return null;
    const registration = await sw.register(new URL('./avisos-sw.js', import.meta.url));
    return registration.active ? registration : await sw.ready;
  } catch {
    return null;
  }
}

export function configureAlerts(button, status) {
  const supported = window.isSecureContext && typeof window.Notification?.requestPermission === 'function';
  let enabled = false, worker, notice, timer, current;
  const sent = new Map();

  function message(text) {
    status.textContent = text;
    status.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { status.hidden = true; }, 5000);
  }

  function dismiss() {
    current = null;
    notice?.close();
    notice = null;
    worker?.then(reg => reg?.getNotifications?.({ tag }))
      .then(items => items?.forEach(item => item.close())).catch(() => {});
  }

  function update(wanted, save = false) {
    enabled = wanted && supported && Notification.permission === 'granted';
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? 'Desativar notificações' : 'Ativar notificações';
    button.setAttribute('aria-label', button.title);
    if (enabled) worker ??= registerWorker();
    else dismiss();
    if (save) {
      try { localStorage.setItem(preference, enabled ? '1' : '0'); }
      catch { /* A preferência vale só nesta aba. */ }
    }
  }

  button.addEventListener('click', async () => {
    if (!supported) return message('Notificações indisponíveis neste navegador.');
    if (enabled) {
      update(false, true);
      return message('Notificações desativadas.');
    }
    button.disabled = true;
    try {
      let permission = Notification.permission;
      if (permission === 'default') permission = await Notification.requestPermission();
      if (permission === 'denied') return message('Libere as notificações nas permissões do site e toque no sino de novo.');
      if (permission !== 'granted') return message('Notificações desativadas.');
      update(true, true);
      message('Avisos ativos enquanto a aba estiver aberta em segundo plano.');
    } catch {
      message('Não foi possível ativar as notificações.');
    } finally {
      button.disabled = false;
    }
  });

  try { update(localStorage.getItem(preference) === '1'); }
  catch { update(false); }
  window.addEventListener('storage', event => {
    if (event.key === preference || event.key === null) update(event.newValue === '1');
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) dismiss();
  });

  // Um aviso por necessidade por hora real, mesmo após acertar o relógio
  // do aparelho. O mesmo identificador substitui o aviso anterior na bandeja.
  return async (key, text, now = Date.now()) => {
    if (!enabled) return;
    if (Notification.permission !== 'granted') return update(false, true);
    if (current && !key) dismiss();
    if (!key || !document.hidden) return;
    current = key;
    const reg = await worker;
    if (!enabled || !document.hidden || current !== key) return;
    const stamp = tag + ':' + key;
    let last = sent.get(key) || 0;
    try { last = Number(localStorage.getItem(stamp)) || last; } catch { /* Memória local. */ }
    if (last && now >= last && now - last < hour) return;
    sent.set(key, now);
    try { localStorage.setItem(stamp, String(now)); } catch { /* Memória local. */ }
    const title = 'Dino de Bolso';
    const options = { body: text, tag, icon: '/labs/marks/tamagotchi.svg' };
    if (reg?.showNotification) {
      try { return await reg.showNotification(title, options); }
      catch { /* Alguns navegadores só aceitam o construtor da página. */ }
    }
    try {
      notice = new Notification(title, options);
      notice.onclick = () => { window.focus(); dismiss(); };
    } catch {
      update(false, true);
      message('Este navegador não conseguiu exibir o aviso.');
    }
  };
}
