/**
 * Menus de contexto do Windows 98.
 *
 * Item: { label, hotkey, checked, radio, disabled, action, items, href } ou
 * "-" para o separador. A letra depois de "&" vira a de acesso, sublinhada.
 */

let levels = [];
let opener = null;

const itemsOf = (menu) => [...menu.querySelectorAll(":scope > [role^=menuitem]:not([aria-disabled=true])")];

export const isMenuOpen = () => levels.length > 0;

const dismiss = () => closeMenu({ restore: false });

export function closeMenu({ restore = true } = {}) {
    if (!levels.length) return;
    levels.forEach((level) => level.remove());
    levels = [];
    document.removeEventListener("pointerdown", onOutside, true);
    window.removeEventListener("blur", dismiss);
    window.removeEventListener("resize", dismiss);
    opener?.setAttribute("aria-expanded", "false");
    if (restore) opener?.focus({ preventScroll: true });
    opener = null;
}

function onOutside(event) {
    if (levels.some((level) => level.contains(event.target))) return;
    /* Clicar de novo no botão que abriu o menu só fecha. */
    const again = opener?.contains(event.target) ? opener : null;
    dismiss();
    if (!again) return;
    const swallow = (click) => click.stopImmediatePropagation();
    window.addEventListener("click", swallow, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 700);
}

function labelNodes(label) {
    const at = label.indexOf("&");
    if (at < 0) return [label];
    const underline = document.createElement("u");
    underline.textContent = label[at + 1];
    return [label.slice(0, at), underline, label.slice(at + 2)];
}

function build(items, depth) {
    const menu = document.createElement("div");
    menu.className = "w98-menu";
    menu.setAttribute("role", "menu");
    menu.tabIndex = -1;
    for (const item of items) {
        if (item === "-") {
            const line = document.createElement("hr");
            line.setAttribute("role", "separator");
            menu.append(line);
            continue;
        }
        const row = document.createElement(item.href ? "a" : "button");
        if (item.href) row.href = item.href;
        else row.type = "button";
        row.className = "w98-item";
        row.tabIndex = -1;
        row.setAttribute("role", item.radio ? "menuitemradio" : item.checked === undefined ? "menuitem" : "menuitemcheckbox");
        if (item.checked !== undefined) row.setAttribute("aria-checked", String(!!item.checked));
        if (item.disabled) row.setAttribute("aria-disabled", "true");
        const label = document.createElement("span");
        label.append(...labelNodes(item.label));
        row.append(label);
        if (item.hotkey) {
            const hotkey = document.createElement("kbd");
            hotkey.textContent = item.hotkey;
            row.append(hotkey);
        }
        if (item.items) {
            row.setAttribute("aria-haspopup", "menu");
            row.classList.add("has-sub");
            row.openSub = (focus) => openSub(row, item.items, depth, focus);
        }
        row.addEventListener("pointerenter", (event) => {
            if (event.pointerType !== "mouse") return;
            if (row.openSub) row.openSub(false);
            else trim(depth);
        });
        row.addEventListener("pointermove", (event) => {
            if (event.pointerType === "mouse" && document.activeElement !== row) row.focus({ preventScroll: true });
        });
        row.addEventListener("click", (event) => {
            if (item.disabled) {
                event.preventDefault();
                return;
            }
            if (row.openSub) {
                row.openSub(true);
                return;
            }
            closeMenu();
            item.action?.();
        });
        menu.append(row);
    }
    menu.addEventListener("keydown", (event) => onKeydown(event, menu, depth));
    menu.addEventListener("contextmenu", (event) => event.preventDefault());
    return menu;
}

/* Fecha os níveis abaixo de `depth`. */
function trim(depth) {
    while (levels.length > depth + 1) levels.pop().remove();
    levels[depth]?.querySelectorAll(".is-open").forEach((row) => row.classList.remove("is-open"));
}

function openSub(row, items, depth, focus) {
    if (!row.classList.contains("is-open")) {
        trim(depth);
        row.classList.add("is-open");
        const menu = build(items, depth + 1);
        document.body.append(menu);
        levels.push(menu);
        const anchor = row.getBoundingClientRect();
        const right = anchor.right - 3;
        const x = right + menu.offsetWidth <= innerWidth ? right : Math.max(0, anchor.left - menu.offsetWidth + 3);
        place(menu, x, anchor.top - 3);
    }
    if (focus) itemsOf(levels[depth + 1])[0]?.focus();
}

function place(menu, x, y) {
    menu.style.left = `${Math.round(Math.max(0, Math.min(x, innerWidth - menu.offsetWidth)))}px`;
    menu.style.top = `${Math.round(Math.max(0, Math.min(y, innerHeight - menu.offsetHeight)))}px`;
}

function onKeydown(event, menu, depth) {
    const rows = itemsOf(menu);
    const at = rows.indexOf(document.activeElement);
    const focus = (index) => rows[(index + rows.length) % rows.length]?.focus();
    event.stopPropagation();
    if (event.key === "ArrowDown") focus(at + 1);
    else if (event.key === "ArrowUp") focus(at < 0 ? rows.length - 1 : at - 1);
    else if (event.key === "Home") focus(0);
    else if (event.key === "End") focus(rows.length - 1);
    else if (event.key === "ArrowRight") rows[at]?.openSub?.(true);
    else if (event.key === "ArrowLeft" || event.key === "Escape") {
        if (depth) {
            const parent = levels[depth - 1].querySelector(".is-open");
            trim(depth - 1);
            parent?.focus();
        } else if (event.key === "Escape") closeMenu();
    } else if (event.key === "Tab") closeMenu();
    else if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey) {
        const letter = event.key.toLowerCase();
        const match = rows.filter((row) => (row.querySelector("u")?.textContent || row.textContent[0]).toLowerCase() === letter);
        if (match.length === 1) match[0].click();
        else match[0]?.focus();
    } else return;
    event.preventDefault();
}

/** Abre um menu em (x, y) da tela. Com `up`, a base do menu fica em y. */
export function openMenu(items, { x, y, up = false, from = null, label = "Menu", focus = false }) {
    dismiss();
    opener = from;
    opener?.setAttribute("aria-expanded", "true");
    const menu = build(items, 0);
    menu.setAttribute("aria-label", label);
    document.body.append(menu);
    levels = [menu];
    place(menu, x, up ? y - menu.offsetHeight : y);
    document.addEventListener("pointerdown", onOutside, true);
    window.addEventListener("blur", dismiss);
    window.addEventListener("resize", dismiss);
    if (focus) itemsOf(menu)[0]?.focus();
    else menu.focus({ preventScroll: true });
}
