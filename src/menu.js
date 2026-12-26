// ============================================================
//  Menu — moves between the menu screens, and through the buttons of a screen
//  To add a screen: a <section class="screen hidden" data-screen="<name>"> in
//  index.html, and a button with data-open="<name>" that leads to it.
//  data-back="<name>" on the section: where Escape goes.
// ============================================================

import { state } from './state.js';

const screens = new Map([...document.querySelectorAll('[data-screen]')].map(el => [el.dataset.screen, el]));
export const screenEl = name => screens.get(name);

// Run something whenever a screen opens or closes
const hooks = new Map();
export const onScreen = (name, open, close) => hooks.set(name, { open, close });

// The race takes over: no menu screen is open
export function closeMenu() {
  hooks.get(state.menu)?.close?.();
  screens.get(state.menu)?.classList.add('hidden');
  state.menu = null;
}

const mainButton = el => el.querySelector('.primary:not(.hidden, .hidden *), .mode-card');

export function openScreen(name) {
  closeMenu();
  state.menu = name;
  const el = screens.get(name);
  el.classList.remove('hidden');
  mainButton(el)?.focus({ preventScroll: true, focusVisible: false });
  hooks.get(name)?.open?.();
}

for (const el of document.querySelectorAll('[data-open]')) {
  el.addEventListener('click', () => openScreen(el.dataset.open));
}

// The screen or the panel (pause, results) in front
const panels = document.querySelectorAll('.overlay');
const inFront = () => [...panels].find(el => !el.classList.contains('hidden')) ?? screens.get(state.menu);

function moveFocus(el, step) {
  const items = [...el.querySelectorAll('.controls button, .mode-card, .panel button')].filter(b => b.offsetParent && !b.disabled);
  const at = items.indexOf(document.activeElement);
  items[at < 0 ? 0 : (at + step + items.length) % items.length]?.focus();
}

window.addEventListener('keydown', (e) => {
  const el = inFront();
  if (!el || e.repeat) return;
  const typing = e.target.tagName === 'INPUT';
  if (e.code === 'Escape') {
    if (state.menu && el.dataset.back) openScreen(el.dataset.back);
  } else if (e.code === 'Enter' && !e.target.closest?.('button, a') && state.menu) {
    e.preventDefault(); // the next screen's button must not receive this press too
    (typing ? e.target.closest('form')?.querySelector('button') : mainButton(el))?.click();
  } else if (!typing) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.code];
    const sideways = state.menu === 'modes' && { ArrowRight: 1, ArrowLeft: -1 }[e.code];
    // on these two screens the arrows make a choice of their own
    if (step && !['tracks', 'driver'].includes(state.menu)) moveFocus(el, step);
    else if (sideways) moveFocus(el, document.documentElement.dir === 'rtl' ? -sideways : sideways);
  }
});
