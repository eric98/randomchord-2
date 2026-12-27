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
  const panel = document.getElementById('panel');
  let active = null, cursor = -1;

  function close() {
    if (!active) return;
    active.button.setAttribute('aria-expanded', 'false');
    active.button.removeAttribute('aria-activedescendant');
    popup.hidden = true;
    if (active.inPanel) document.body.append(popup);
    active = null;
  }

  // A Seqüència obrim el selector al costat on té més espai lliure.
  function position() {
    if (!active) return;
    const { button, mode, inPanel } = active;
    const rect = button.getBoundingClientRect();
    const down = mode || (inPanel && innerHeight - rect.bottom >= rect.top);
    const offset = (down ? rect.bottom : innerHeight - rect.top) + 6;
    popup.style.top = down ? offset + 'px' : 'auto';
    popup.style.bottom = down ? 'auto' : offset + 'px';
    popup.style.maxHeight = Math.max(0, innerHeight - offset - 8) + 'px';
    popup.style.setProperty('--anchor', (mode ? rect.left : rect.right - popup.offsetWidth) + 'px');
  }

  function highlight(index) {
    const options = list.querySelectorAll('[role=option]');
    cursor = Math.max(0, Math.min(index, options.length - 1));
    const option = options[cursor];
    for (const item of options) item.classList.toggle('highlight', item === option);
    active.button.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function open(control) {
    close();
    const { select, button } = control;
    if (select.disabled) return;
    active = control;
    button.focus({ preventScroll: true });
    button.setAttribute('aria-expanded', 'true');
    // Un diàleg modal només admet la interacció amb els seus descendents.
    if (control.inPanel) panel.append(popup);
    // A Seqüència ja hi ha l’etiqueta al costat del control. El lector de
    // pantalla també la pot consultar en obrir la llista amb aria-labelledby.
    title.hidden = control.inPanel;
    title.textContent = button.getAttribute('aria-label');
    popup.dataset.picker = select.id;
    list.style.setProperty('--rows', Math.ceil(select.length / 2));
    list.textContent = '';
    let group = list;
    for (const option of select.options) {
      // Les capçaleres de família no ocupen cap posició al teclat ni al selector natiu.
      if (option.parentElement === select) group = list;
      else if (!option.previousElementSibling) {
        group = document.createElement('div');
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', option.parentElement.label);
        list.append(group);
      }
      const item = document.createElement('div');
      item.id = 'picker-option-' + option.index;
      item.dataset.index = option.index;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(option.selected));
      item.textContent = option.text;
      group.append(item);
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
    // Tornar a triar el mateix músic en recupera l'instrument predeterminat.
    if (select.disabled || (select.selectedIndex === index && select.id !== 'f-articulation')) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function onKey(e, control) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key;
    if (key === 'Tab') { close(); return; }
    if (active || key.startsWith('Arrow') || key === ' ' || (key === 'Escape' && !control.inPanel)) e.stopPropagation();
    if (key === 'Escape') {
      if (active) { e.preventDefault(); close(); }
      return;
    }
    if (!['Enter', ' ', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    e.preventDefault();
    if (key === 'Enter' || key === ' ') {
      if (!e.repeat) active ? choose(cursor) : open(control);
      return;
    }
    if (!active) open(control);
    const count = control.select.length;
    const rows = getComputedStyle(list).gridAutoFlow === 'column' ? Math.ceil(count / 2) : 1;
    const index = { ArrowDown: cursor + 1, ArrowUp: cursor - 1, ArrowLeft: cursor - rows,
      ArrowRight: cursor + rows, Home: 0, End: count - 1 };
    highlight(index[key]);
  }

  for (const id of ['quick-mode', 'g-mode', 's-beats', 's-group', 's-style', 'f-articulation', 'f-solo', 'f-prog', 'f-keymode']) {
    const select = document.getElementById(id);
    const mode = id === 'quick-mode' || id === 'g-mode';
    const native = mode ? select.closest('label') : select;
    const button = document.createElement('button');
    const control = { select, button, mode, inPanel: panel.contains(select) };
    button.type = 'button';
    button.id = id + '-toggle';
    button.className = mode ? 'picker-toggle drop' : 'picker-toggle';
    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', list.id);
    if (control.inPanel) panel.querySelector('label[for="' + id + '"]').htmlFor = button.id;
    if (id === 'f-solo' || id === 'f-articulation') button.setAttribute('aria-describedby', 'solo-help');
    button.onclick = () => active === control ? close() : open(control);
    button.onkeydown = e => onKey(e, control);
    native.after(button);
    native.hidden = true;

    // Els canvis de compàs, de nivell i d'idioma també poden reconstruir les opcions.
    function sync() {
      if (active === control) close();
      const label = select.getAttribute('aria-label');
      if (!control.inPanel) button.title = label;
      button.setAttribute('aria-label', label);
      button.disabled = select.disabled;
      button.textContent = select.options[select.selectedIndex]?.text || '';
    }
    sync();
    select.addEventListener('change', sync);
    new MutationObserver(sync).observe(select, { childList: true, attributeFilter: ['aria-label', 'disabled'] });
  }

  panel.addEventListener('close', () => { if (active?.inPanel) close(); });
  document.getElementById('sequence-fields').addEventListener('scroll', () => { if (active?.inPanel) close(); });
  popup.onmousedown = e => e.preventDefault();
  list.onclick = e => {
    const option = e.target.closest('[role=option]');
    if (active && option) choose(Number(option.dataset.index), true);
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
