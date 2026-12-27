// The arrows, 1 to 9 and ?, and the buttons that do the same things for people
// without a keyboard.

import { el } from './site.js';

export function createKeys({ sound, step, room, lasso }) {
  const help = el('dialog', { id: 'help', 'aria-labelledby': 'h-help' });
  const rows = [
    ['↑  ↓', 'the room before, the room after'],
    ['1 – 9', 'jump to one of the first nine rooms'],
    ['Esc', 'close whatever is open'],
    ['?', 'this list'],
  ];
  const list = el('dl');
  rows.forEach(([k, what]) => list.append(el('dt', {}, k), el('dd', {}, what)));
  help.append(el('h2', { id: 'h-help' }, 'Keys'), list,
    el('p', {}, 'Inside a room, Tab reaches everything you can play with. A drawing that has focus takes the arrows for itself, and Space presses.'),
    el('button', { type: 'button', class: 'btn', onclick: () => help.close() }, 'close'));
  help.addEventListener('click', (e) => { if (e.target === help) help.close(); });
  document.body.append(help);

  const soundButton = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'true', onclick: toggleSound }, 'sound on');
  document.querySelector('#menu ol').append(
    el('li', { class: 'gap' }, soundButton),
    el('li', { class: 'gap' }, el('button', { type: 'button', class: 'btn', onclick: () => help.showModal() }, 'keys')),
  );
  function toggleSound() {
    const on = sound.toggle();
    soundButton.textContent = on ? 'sound on' : 'sound off';
    soundButton.setAttribute('aria-pressed', String(on));
  }

  function escape() {
    const d = document.querySelector('#menu details');
    if (d.open) { d.open = false; d.querySelector('summary').focus(); } else lasso.close();
  }

  // Anything that uses a key for itself calls preventDefault first.
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || help.open) return;
    if (e.key === 'Escape') { escape(); return; }
    if (e.target.closest?.('textarea, select, input:not([type="checkbox"])')) return;
    const act = {
      ArrowDown: () => step(1), ArrowUp: () => step(-1), '?': () => { help.showModal(); return true; },
    }[e.key] ?? (/^[1-9]$/.test(e.key) ? () => { room(+e.key - 1); return true; } : null);
    if (act?.()) e.preventDefault();
  });
}
