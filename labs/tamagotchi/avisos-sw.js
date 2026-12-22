// Escopo restrito à pasta do jogo. A primeira aba ainda pode estar sem controle.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const game = tabs.find(tab => tab.url.startsWith(scope));
    return game ? game.focus() : self.clients.openWindow(scope);
  })());
});
