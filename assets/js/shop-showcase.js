/* Minimal two-collection store.
   The existing Timzy catalogue, checkout and Firebase loading remain unchanged.
   Section tabs are virtual filters over the source product categories. */
(() => {
  'use strict';

  const app = window.Timzy;
  if (!app || !document.body.classList.contains('page-shop')) return;

  const esc = value => String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
  const money = value => {
    const n = Number(String(value ?? 0).replace(/[^0-9.-]/g, '')) || 0;
    return (window.TIMZY_CONFIG?.currency || '₦') + n.toLocaleString('en-NG');
  };

  const materials = p => /^(fabrics?|materials?)$/i.test(String(p.category || ''))
    || /^(fabrics?\s*\/\s*materials?)$/i.test(String(p.productType || ''));
  const explicitEnquiry = p => /^(Design concept|Reference image) · enquiry only$/.test(String(p?.badge || ''));
  const isEnquiryOnly = p => (materials(p) || outfits(p)) && String(p.status).toLowerCase() === 'published' && !p.raw?.sampleListing && (explicitEnquiry(p) || (!(Number(p.price)>0) && !p.variants?.length));
  const outfits = p => /^(senator|agbada|outfits?|ready-made|clothing)$/i.test(String(p.category || ''))
    || (/^(ready-made|custom sewing)$/i.test(String(p.productType || '')) && !materials(p));

  const params = new URLSearchParams(location.search);
  const section = String(params.get('section') || params.get('category') || '').toLowerCase();
  app.activeCategory = section === 'materials' || section === 'fabrics' ? 'Materials' : 'Outfits';

  const contact = document.querySelector('.floating-whatsapp');
  const phone = String(window.TIMZY_CONFIG?.whatsappNumber || '').replace(/[^0-9]/g, '');
  if (contact && phone) {
    contact.href = 'https://wa.me/' + phone;
    contact.rel = 'noopener noreferrer';
  }

  app.card = (p, index=99) => {
    const name = esc(p.name);
    const url = app.url(p);
    const image = esc(app.image(p));
    const referenceLabel = explicitEnquiry(p) ? esc(p.badge) : "Enquiry only";
    const knownReference = p.badge==="Reference image · enquiry only";
    const referenceNote = knownReference ? (p.id==="hollandis" ? "Historical reference · exact sample not confirmed" : p.id==="high-target" ? "Reference patterns · exact sample not confirmed" : "Reference image · exact sample not confirmed") : image.includes("sample-photo-pending.svg") ? "Exact sample photo pending" : "";
    const soldOut = String(p.status || '').toLowerCase() === 'out of stock' ||
      (Number.isSafeInteger(p.stockOnHand) && p.stockOnHand === 0);
    const preview = p.raw?.sampleListing === true;
    const enquiry = isEnquiryOnly(p);
    const tag = preview
      ? '<span class="showcase-card__badge">Sample preview</span>'
      : enquiry ? '<span class="showcase-card__badge">'+referenceLabel+'</span>'
      : soldOut ? '<span class="showcase-card__badge">Sold out</span>'
        : outfits(p) && /custom sewing/i.test(String(p.productType || ''))
          ? '<span class="showcase-card__badge">Made to measure</span>' : '';
    return `<article class="showcase-card" data-product-id="${esc(p.id)}" tabindex="-1">
      <a class="showcase-card__media" href="${url}" aria-label="View ${name}">
        <img src="${image}" alt="${name}" loading="${index<2?"eager":"lazy"}" ${index===0?'fetchpriority="high"':''} decoding="async"
          onerror="this.onerror=null;this.src='assets/img/product-photo-unavailable.svg';this.alt='Product photo unavailable'">
        ${tag}
      </a>
      <div class="showcase-card__body">
        <h3 class="showcase-card__title"><a href="${url}">${name}</a></h3>
        ${referenceNote?'<span class="showcase-card__reference" role="note">'+esc(referenceNote)+'</span>':''}
        <strong class="showcase-card__price">${Number(p.price)>0 ? money(p.price) : "Enquire for price"}</strong>
        ${Array.isArray(p.variants)&&p.variants.length>1?'<span class="showcase-card__varieties">'+p.variants.length+' listed varieties</span>':''}
        <a class="showcase-card__buy" href="${url}" aria-label="View ${name}${preview ? " sample preview" : enquiry ? " and enquire" : soldOut ? " details" : " and buy"}">${preview ? "View Sample" : enquiry ? "View &amp; Enquire" : soldOut ? "View Details" : "View &amp; Buy"} <span aria-hidden="true">→</span></a>
      </div>
    </article>`;
  };

  app.catalog.categories = () => ['Outfits', 'Materials'];
  app.catalog.chips = () => {
    const root = document.querySelector('#chips');
    if (!root) return;
    root.querySelectorAll('[data-category]').forEach(el => {
      const active = el.dataset.category === app.activeCategory;
      el.classList.toggle('active', active);
      el.setAttribute('aria-pressed', String(active));
    });
  };

  app.catalog.filtered = () => {
    const active = app.activeCategory === 'Materials' ? materials : outfits;
    let rows = app.products.filter(p => active(p) &&
      (!app.search || [p.name,p.category,p.productType,p.description,p.color,p.fabricType,p.badge,p.tags,...(p.variants||[]).map(v=>v.color)].filter(Boolean).join(' ').toLowerCase().includes(app.search)));
    const num = value => Number(String(value || 0).replace(/[^0-9.-]/g, '')) || 0;
    if (app.sort === 'price-low' || app.sort === 'price-high') {
      const rank = p => num(p.price)>0 ? 0 : 1;
      const direction = app.sort === 'price-low' ? 1 : -1;
      rows.sort((a,b) => rank(a)-rank(b) || direction*(num(a.price)-num(b.price)));
    }
    if (app.sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name));
    if (app.sort === 'newest') {
      const created=p=>{
        const value=p.raw?.createdAt;
        if(typeof value?.toMillis==='function')return value.toMillis();
        if(value instanceof Date)return value.getTime();
        if(typeof value==='string')return Date.parse(value)||0;
        if(Number.isFinite(Number(value?.seconds)))return Number(value.seconds)*1000;
        return 0;
      };
      rows.sort((a,b)=>created(b)-created(a));
    }
    if (app.sort === 'featured') rows.sort((a, b) => Number(b.featured) - Number(a.featured));
    return rows;
  };

  const originalRender = app.catalog.render;
  app.catalog.render = () => {
    originalRender();
    const notice = document.querySelector('#catalogSampleNotice');
    if (notice) notice.hidden = !app.catalog.filtered().some(p => p.raw?.sampleListing === true);
  };

  app.catalog.init = () => {
    if (!document.querySelector('#productGrid')) return;
    app.catalog.chips();
    const discovery = document.querySelector('#shopDiscovery');
    document.querySelector('#chips')?.addEventListener('click', e => {
      const tab = e.target.closest('[data-category]');
      if (!tab || tab.dataset.category === app.activeCategory) return;
      app.search = '';
      const search = document.querySelector('#search');
      if (search) search.value = '';
      if (discovery) discovery.open = false;
    });
    app.catalog.bind();
    app.catalog.render();
    const title = document.querySelector('#sectionTitle');
    const heading = () => {
      if (title) title.textContent = app.activeCategory === 'Materials' ? 'Fabrics & Materials' : 'Ready-made & Outfits';
    };
    heading();

    const root = document.querySelector('#chips');
    root?.addEventListener('click', e => {
      const tab = e.target.closest('[data-category]');
      if (tab) {
        heading();
        const url = new URL(location.href);
        url.searchParams.set('section', tab.dataset.category.toLowerCase());
        url.searchParams.delete('product');
        url.searchParams.delete('category');
        if (window.history?.replaceState) window.history.replaceState(null, '', url.pathname + url.search);
      }
    });

    const productId = params.get('product');
    if (productId && app.activeCategory === 'Materials') {
      const target = Array.from(document.querySelectorAll('#productGrid [data-product-id]'))
        .find(el => el.getAttribute('data-product-id') === productId);
      if (target) {
        target.classList.add('showcase-card--target');
        target.focus({ preventScroll: true });
        target.scrollIntoView?.({ behavior: 'auto', block: 'center' });
      }
    }
  };
})();
