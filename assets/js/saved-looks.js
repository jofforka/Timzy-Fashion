/* Timzy saved looks: device-local only; no customer or investor data stored remotely. */
(() => {
  'use strict';
  const app = window.Timzy;
  if (!app || !document.body.classList.contains('page-shop')) return;
  const key = 'timzy.savedLooks.v1';
  const read = () => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(value) ? value.filter(x => typeof x === 'string' && x.length <= 200).slice(0, 100) : [];
    } catch { return []; }
  };
  let saved = new Set(read()), onlySaved = false;
  const originalCard = app.card;
  const originalFiltered = app.catalog.filtered;
  const safe = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const updateIndicator = () => {
    const indicator = document.getElementById('filterIndicator');
    if (indicator) indicator.textContent = app.search || onlySaved || app.sort !== 'featured' ? 'Filters active' : '';
  };
  const updateCount = () => {
    const button = document.getElementById('savedLooksFilter');
    if (button) {
      button.textContent = 'Saved looks (' + saved.size + ')';
      button.setAttribute('aria-pressed', String(onlySaved));
    }
  };
  app.card = (p,index) => {
    const id = String(p.id);
    const active = saved.has(id);
    const markup = originalCard(p,index);
    const compact = markup.includes('<!-- fabric-save-slot -->');
    const label = active ? 'Remove from saved looks: ' : 'Save look: ';
    const button = '<button class="saved-look-btn' + (compact ? ' saved-look-btn--compact' : '') +
      '" type="button" data-save-look="' + safe(id) + '" aria-pressed="' + active +
      '" aria-label="' + label + safe(p.name) + '" title="' + label + safe(p.name) + '">' +
      (compact ? (active ? '♥' : '♡') : (active ? '♥ Saved' : '♡ Save look')) + '</button>';
    return compact ? markup.replace('<!-- fabric-save-slot -->', button) : markup.replace('</article>', button+'</article>');
  };
  app.catalog.filtered = () => {
    const rows = originalFiltered();
    return onlySaved ? rows.filter(p => saved.has(String(p.id))) : rows;
  };
  const originalRender = app.catalog.render;
  app.catalog.render = () => { originalRender(); updateIndicator(); };
  document.querySelector('#chips')?.addEventListener('click', event => {
    const tab = event.target.closest('[data-category]');
    if (tab && tab.dataset.category !== app.activeCategory) { onlySaved = false; updateCount(); }
  });
  const controls = document.querySelector('.shop-controls');
  if (!controls) return;
  const filter = document.createElement('button');
  filter.type = 'button';
  filter.id = 'savedLooksFilter';
  filter.className = 'saved-looks-filter';
  filter.setAttribute('aria-pressed', 'false');
  controls.appendChild(filter);
  updateCount();
  filter.addEventListener('click', () => {
    onlySaved = !onlySaved;
    updateCount();
    app.catalog.render();
  });
  document.getElementById('productGrid')?.addEventListener('click', event => {
    const button = event.target.closest('[data-save-look]');
    if (!button) return;
    const id = button.getAttribute('data-save-look');
    if (!app.products.some(p => String(p.id) === id)) return;
    if (saved.has(id)) saved.delete(id);
    else saved.add(id);
    try { localStorage.setItem(key, JSON.stringify([...saved])); }
    catch { window.alert('Your browser could not save this look. Check storage settings.'); return; }
    updateCount();
    app.catalog.render();
  });
})();
