/** Galeria de detalhes. Mantém uma só foto ativa e usa rolagem nativa no zoom. */
export function gallery(root, app, currentProduct) {
  const dialog = document.createElement('dialog');
  dialog.className = 'edition-photo';
  dialog.innerHTML = `
    <header><h2></h2><form method="dialog"><button type="submit">Fechar</button></form></header>
    <div class="photo-viewport" tabindex="0"><img alt="" draggable="false"></div>
    <div class="photo-tools" role="group" aria-label="Ver detalhes da edição">
      <button data-side="front">Frente</button><button data-side="back">Verso</button>
      <button class="photo-zoom" aria-pressed="false">Ampliar 2×</button>
    </div>`;
  root.append(dialog);
  const viewport = dialog.querySelector('.photo-viewport');
  const img = dialog.querySelector('img');
  const zoom = dialog.querySelector('.photo-zoom');
  let side = 'front';
  function resize(large, x = .5, y = .5) {
    viewport.classList.toggle('zoomed', large);
    zoom.setAttribute('aria-pressed', String(large));
    zoom.textContent = large ? 'Ajustar' : 'Ampliar 2×';
    viewport.scrollLeft = x * viewport.scrollWidth - viewport.clientWidth / 2;
    viewport.scrollTop = y * viewport.scrollHeight - viewport.clientHeight / 2;
  }
  function view(next) {
    const product = currentProduct();
    side = next;
    const title = product.promo.title;
    const label = (side === 'front' ? 'Frente' : 'Verso') + ' · ' + title;
    dialog.setAttribute('aria-label', label);
    dialog.querySelector('h2').textContent = title;
    img.alt = label;
    img.src = product.photography[side];
    for (const btn of dialog.querySelectorAll('[data-side]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.side === side));
    }
    resize(false);
  }
  for (const btn of dialog.querySelectorAll('[data-side]')) btn.onclick = () => view(btn.dataset.side);
  zoom.onclick = () => resize(!viewport.classList.contains('zoomed'));
  img.onclick = event => {
    const rect = img.getBoundingClientRect();
    resize(!viewport.classList.contains('zoomed'), (event.clientX - rect.x) / rect.width, (event.clientY - rect.y) / rect.height);
  };
  dialog.addEventListener('keydown', event => {
    if (viewport.classList.contains('zoomed')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      view(side === 'front' ? 'back' : 'front');
    }
  });
  dialog.addEventListener('close', () => {
    if (app.scene?.current && !document.body.classList.contains('no-webgl')) app.scene.start();
  });
  return next => {
    view(next);
    dialog.showModal();
    app.scene?.stop();
  };
}

/** Atalhos de orientação e luz. O giro usa o mesmo eixo do arraste manual. */
export function studioControls(app) {
  const panel = document.createElement('div');
  panel.className = 'studio-tools';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Inspecionar o modelo 3D');
  panel.innerHTML = `
    <button data-turn="0">Frente</button>
    <button data-turn="0.5">Perfil</button>
    <button data-turn="1">Verso</button>
    <button class="studio-light" title="Luz lateral" aria-label="Luz lateral" aria-pressed="false">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
        <circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>
      </svg>
    </button>`;
  panel.addEventListener('click', event => {
    const button = event.target.closest('button');
    const scene = app.scene;
    if (!button || !scene?.current || scene.transitioning) return;
    if (button.hasAttribute('data-turn')) scene.turnTo(Number(button.dataset.turn) * Math.PI);
    else {
      const side = button.getAttribute('aria-pressed') === 'false';
      button.setAttribute('aria-pressed', String(side));
      scene.lightFromSide(side);
    }
  });
  return panel;
}
