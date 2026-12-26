/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
// Els selectors natius continuen gestionant els valors, les traduccions i els canvis.
(function () {
  if (typeof MutationObserver !== 'function') return;

  const popup = document.createElement('div');
  popup.className = 'picker-popup';
  popup.hidden = true;
  popup.innerHTML = '<div id="picker-title"></div><div id="picker-list" role="listbox" aria-labelledby="picker-title"></div>';
  document.body.append(popup);
  const title = popup.firstElementChild, list = popup.lastElementChild;
  let active = null, cursor = -1;

  function close() {
    if (!active) return;
    active.button.setAttribute('aria-expanded', 'false');
    active.button.removeAttribute('aria-activedescendant');
    popup.hidden = true;
    active = null;
  }

  // El mode es desplega cap avall. A la barra de reproducció s'obre cap amunt.
  function position() {
    if (!active) return;
    const { button, mode } = active;
    const rect = button.getBoundingClientRect();
    const offset = (mode ? rect.bottom : innerHeight - rect.top) + 6;
    popup.style.top = mode ? offset + 'px' : 'auto';
    popup.style.bottom = mode ? 'auto' : offset + 'px';
    popup.style.maxHeight = Math.max(0, innerHeight - offset - 8) + 'px';
    popup.style.setProperty('--anchor', (mode ? rect.left : rect.right - popup.offsetWidth) + 'px');
  }

  function highlight(index) {
    cursor = Math.max(0, Math.min(index, list.children.length - 1));
    const option = list.children[cursor];
    for (const item of list.children) item.classList.toggle('highlight', item === option);
    active.button.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function open(control) {
    close();
    const { select, button } = control;
    active = control;
    button.focus({ preventScroll: true });
    button.setAttribute('aria-expanded', 'true');
    title.textContent = button.title;
    popup.dataset.picker = select.id;
    list.style.setProperty('--rows', Math.ceil(select.length / 2));
    list.textContent = '';
    for (const option of select.options) {
      const item = document.createElement('div');
      item.id = 'picker-option-' + option.index;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(option.selected));
      item.textContent = option.text;
      list.append(item);
    }
    popup.hidden = false;
    position();
    highlight(select.selectedIndex);
  }

  function choose(index, byPointer = false) {
    const { select, button } = active;
    close();
    // Amb ratolí o tacte, l'espai torna a controlar la reproducció. Amb teclat
    // mantenim el focus perquè es pugui continuar amb Tab o reobrir la llista.
    if (byPointer) button.blur();
    else button.focus({ preventScroll: true });
    if (select.selectedIndex === index) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function onKey(e, control) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key;
    if (key === 'Tab') { close(); return; }
    if (active || key.startsWith('Arrow') || key === ' ' || key === 'Escape') e.stopPropagation();
    if (key === 'Escape') { close(); return; }
    if (!['Enter', ' ', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    e.preventDefault();
    if (key === 'Enter' || key === ' ') {
      if (!e.repeat) active ? choose(cursor) : open(control);
      return;
    }
    if (!active) open(control);
    const rows = getComputedStyle(list).gridAutoFlow === 'column' ? Math.ceil(list.children.length / 2) : 1;
    const index = { ArrowDown: cursor + 1, ArrowUp: cursor - 1, ArrowLeft: cursor - rows,
      ArrowRight: cursor + rows, Home: 0, End: list.children.length - 1 };
    highlight(index[key]);
  }

  for (const id of ['quick-mode', 's-beats', 's-group', 's-style']) {
    const select = document.getElementById(id);
    const mode = id === 'quick-mode';
    const native = mode ? select.closest('label') : select;
    const button = document.createElement('button');
    const control = { select, button, mode };
    button.type = 'button';
    button.id = id + '-toggle';
    button.className = mode ? 'picker-toggle drop' : 'picker-toggle';
    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', list.id);
    button.onclick = () => active === control ? close() : open(control);
    button.onkeydown = e => onKey(e, control);
    native.after(button);
    native.hidden = true;

    // Els canvis de compàs, de nivell i d'idioma també poden reconstruir les opcions.
    function sync() {
      if (active === control) close();
      button.title = select.getAttribute('aria-label');
      button.setAttribute('aria-label', button.title);
      button.disabled = select.disabled;
      button.textContent = select.options[select.selectedIndex]?.text || '';
    }
    sync();
    select.addEventListener('change', sync);
    new MutationObserver(sync).observe(select, { childList: true, attributeFilter: ['aria-label', 'disabled'] });
  }

  popup.onmousedown = e => e.preventDefault();
  list.onclick = e => {
    const option = e.target.closest('[role=option]');
    if (active && option) choose(Array.from(list.children).indexOf(option), true);
  };
  for (const event of ['pointerdown', 'focusin']) {
    document.addEventListener(event, e => {
      if (active && !popup.contains(e.target) && !active.button.contains(e.target)) close();
    });
  }
  window.addEventListener('resize', position);
  window.addEventListener('hashchange', close);
  window.addEventListener('blur', close);
})();
