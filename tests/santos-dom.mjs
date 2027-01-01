/** DOM mínimo para o controlador de missões: aceita tudo e não desenha nada. */
const noop = () => {};
export const node = () => ({
    style: { setProperty: noop }, dataset: {}, classList: { toggle: noop, add: noop, remove: noop }, hidden: false,
    querySelector: node, addEventListener: noop, setAttribute: noop, append: noop, replaceChildren: noop, focus: noop,
    close: noop, showModal: noop, remove: noop
});
export const fakeDom = () => {
    globalThis.document = { getElementById: node, querySelector: node, createElement: node };
    globalThis.matchMedia = () => ({ matches: false });
};
