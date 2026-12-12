// Window chrome: tabs, ribbon panels, drop-down menus, File menu, dialogs and the centre peek.
import { getTheme, toggleTheme } from './theme';

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) =>
  root.querySelector(sel) as T | null;
const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll(sel)) as T[];

const root = document.documentElement;
const app = $('#app')!;
const ribbon = $('#ribbon')!;
const isHome = app.dataset.page === 'home';

/* ---------------------------------------------------------------- menus */

let openMenu: { menu: HTMLElement; trigger: HTMLElement } | null = null;

export function closeMenus() {
  if (!openMenu) return;
  openMenu.menu.hidden = true;
  openMenu.trigger.setAttribute('aria-expanded', 'false');
  openMenu.trigger.classList.remove('open');
  openMenu = null;
}

function showMenu(menu: HTMLElement, trigger: HTMLElement) {
  const same = openMenu?.menu === menu;
  closeMenus();
  if (same) return;
  menu.hidden = false;
  const r = trigger.getBoundingClientRect();
  const mw = menu.offsetWidth;
  menu.style.left = `${Math.max(4, Math.min(r.left, innerWidth - mw - 4))}px`;
  menu.style.top = `${r.bottom + 2}px`;
  trigger.setAttribute('aria-expanded', 'true');
  trigger.classList.add('open');
  openMenu = { menu, trigger };
}

document.addEventListener('click', (e) => {
  const t = e.target as Element;
  const trigger = t.closest<HTMLElement>('[data-menu]');
  if (trigger) {
    const menu = $(`#menu-${trigger.dataset.menu}`);
    if (menu) showMenu(menu, trigger);
    return;
  }
  if (t.closest('#file-btn')) {
    showMenu($('#file-menu')!, $('#file-btn')!);
    return;
  }
  // Clicking an item inside a menu closes it (after the item's own handler ran).
  if (openMenu && (!openMenu.menu.contains(t) || t.closest('button, a'))) closeMenus();
});
addEventListener('resize', closeMenus);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenus();
});

/* ---------------------------------------------------------------- dialogs */

const msg = $<HTMLDialogElement>('#msg')!;

export function showMessage(title: string, html: string) {
  closeMenus();
  $('#msg-title')!.textContent = title;
  $('#msg-body')!.innerHTML = html;
  if (!msg.open) msg.showModal();
}

// Any [data-close] button closes its dialog; a click on the backdrop closes it too.
for (const d of $$<HTMLDialogElement>('dialog.win-dialog')) {
  d.addEventListener('click', (e) => {
    if (e.target === d || (e.target as Element).closest('[data-close]')) d.close();
  });
}

/* ---------------------------------------------------------------- centre peek */

const peek = $<HTMLDialogElement>('#peek')!;
const peekBody = $('#peek-body')!;
const peekTitle = $('#peek-title')!;
const peekPage = $<HTMLAnchorElement>('#peek-page')!;
let pushedHash = false;

function openPeek(id: string): boolean {
  const tpl = document.getElementById(`peek-${id}`) as HTMLTemplateElement | null;
  if (!tpl) return false;
  closeMenus();
  peekBody.replaceChildren(tpl.content.cloneNode(true));
  peekTitle.textContent = tpl.dataset.title ?? '';
  const href = tpl.dataset.href;
  peekPage.hidden = !href;
  if (href) peekPage.href = href;
  if (!peek.open) peek.showModal();
  peekBody.scrollTop = 0;
  return true;
}

document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLElement>('[data-peek]');
  if (!link || e.defaultPrevented) return;
  if (e instanceof MouseEvent && (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) return;
  const id = link.dataset.peek!;
  if (!document.getElementById(`peek-${id}`)) return;
  e.preventDefault();
  const wasOpen = peek.open;
  openPeek(id);
  const url = `${location.pathname}${location.search}#${encodeURIComponent(id)}`;
  if (wasOpen && pushedHash) history.replaceState({ peek: id }, '', url);
  else {
    history.pushState({ peek: id }, '', url);
    pushedHash = true;
  }
});

peek.addEventListener('close', () => {
  peekBody.replaceChildren();
  if (!location.hash) return;
  if (pushedHash) {
    pushedHash = false;
    history.back();
  } else {
    history.replaceState(null, '', location.pathname + location.search);
  }
});

addEventListener('popstate', () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (id && openPeek(id)) return;
  pushedHash = false;
  if (peek.open) peek.close();
});

if (location.hash) openPeek(decodeURIComponent(location.hash.slice(1)));

/* ---------------------------------------------------------------- tabs and ribbon */

const viewTab = $('#view-tab')!;

function setPanel(panel: 'home' | 'view') {
  ribbon.dataset.panel = panel;
  viewTab.setAttribute('aria-pressed', String(panel === 'view'));
  app.classList.toggle('view-panel', panel === 'view');
}

viewTab.addEventListener('click', () => {
  if (root.classList.contains('ribbon-collapsed')) setCollapsed(false);
  setPanel(ribbon.dataset.panel === 'view' ? 'home' : 'view');
});

// Clicking the tab of the page you are already on brings back the tools.
for (const tab of $$<HTMLAnchorElement>('.tab[aria-current="page"]')) {
  tab.addEventListener('click', (e) => {
    e.preventDefault();
    if (root.classList.contains('ribbon-collapsed')) setCollapsed(false);
    setPanel('home');
  });
}

function setCollapsed(c: boolean) {
  root.classList.toggle('ribbon-collapsed', c);
  localStorage.setItem('ribbon-collapsed', c ? '1' : '0');
  dispatchEvent(new Event('resize'));
}

// Keep the active tab in view on narrow screens.
$('.tab[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });

/* ---------------------------------------------------------------- view toggles */

for (const box of $$<HTMLInputElement>('[data-toggle]')) {
  const key = `view-${box.dataset.toggle}`;
  const saved = localStorage.getItem(key);
  if (saved !== null) box.checked = saved === '1';
  const apply = () => {
    app.classList.toggle(`show-${box.dataset.toggle}`, box.checked);
    localStorage.setItem(key, box.checked ? '1' : '0');
    dispatchEvent(new Event('resize'));
  };
  box.addEventListener('change', apply);
  app.classList.toggle(`show-${box.dataset.toggle}`, box.checked);
}

function syncThemeLabel() {
  const label = $('.theme-label');
  if (label) label.innerHTML = getTheme() === 'dark' ? 'Light<br>mode' : 'Dark<br>mode';
}
syncThemeLabel();
addEventListener('themechange', syncThemeLabel);

/* ---------------------------------------------------------------- chrome actions */

const HELP = `
  <p><b>The tabs are pages.</b> Education, Projects, Blogs and the rest each open a page of this site.</p>
  <p><b>Click a card</b> to open it in the middle of the screen. Click outside it or press Esc to close.</p>
  <p><b>Everything is a canvas.</b> Pick a tool on the ribbon and draw anywhere there is no card. Left click uses Color 1, right click uses Color 2.</p>
  <p><b>Nothing is saved.</b> Your drawing disappears when you leave or reload the page.</p>
  <p>Shortcuts: Ctrl+Z undo, Ctrl+Y redo, Ctrl+A select all, Ctrl+C / X / V, Delete, Enter to finish a curve or polygon.</p>`;

export async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    /* not allowed here */
  }
}

document.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLElement>('[data-action]');
  if (!btn) return;
  switch (btn.dataset.action) {
    case 'theme':
      toggleTheme();
      break;
    case 'help':
      showMessage('Paint Help', HELP);
      break;
    case 'collapse':
      setCollapsed(!root.classList.contains('ribbon-collapsed'));
      break;
    case 'fullscreen':
      toggleFullscreen();
      break;
    case 'minimize':
      showMessage('Paint', '<p>Minimizing would hide the whole website. Let us not.</p>');
      break;
    case 'close':
      if (isHome) showMessage('Paint', '<p>You are already home. There is nowhere to close to!</p>');
      else location.href = '/';
      break;
  }
});

/* ---------------------------------------------------------------- course filters */

for (const f of $$('[data-filter]')) {
  f.addEventListener('click', () => {
    const value = f.dataset.filter;
    for (const other of $$('[data-filter]')) other.setAttribute('aria-pressed', String(other === f));
    for (const card of $$('.card[data-group]')) card.hidden = !!value && card.dataset.group !== value;
  });
}

/* ---------------------------------------------------------------- home note */

const note = $('#intro-note');
if (note) {
  const sheet = $('#sheet')!;
  note.querySelector('.note-close')?.addEventListener('click', () => note.remove());
  const grip = note.querySelector<HTMLElement>('.note-grip')!;
  grip.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button')) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const scale = sheet.getBoundingClientRect().width / sheet.offsetWidth || 1;
    const sx = e.clientX, sy = e.clientY;
    const ox = note.offsetLeft, oy = note.offsetTop;
    const move = (ev: PointerEvent) => {
      const x = Math.max(0, Math.min(sheet.offsetWidth - 40, ox + (ev.clientX - sx) / scale));
      const y = Math.max(0, Math.min(sheet.offsetHeight - 30, oy + (ev.clientY - sy) / scale));
      note.style.left = `${x}px`;
      note.style.top = `${y}px`;
    };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
  });
}
