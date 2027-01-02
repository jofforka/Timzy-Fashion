/* Product-first buying flow: choose a size and quantity before checkout.
 * Reuses Timzy's existing basket, checkout and Firestore-backed product data.
 */
(() => {
  'use strict';

  const app = window.Timzy;
  if (!app || !document.body.classList.contains('page-product')) return;

  const esc = value => String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

  function sizeOptions(value) {
    const raw = (Array.isArray(value) ? value.join(',') : String(value || '')).trim();
    const range = raw.match(/^(\d{2})\s*[–-]\s*(\d{2})$/);
    if (range) {
      const first = Number(range[1]), last = Number(range[2]);
      if (last >= first && last - first <= 12) {
        return Array.from({ length: last - first + 1 }, (_, i) => String(first + i));
      }
    }
    return raw.split(',').map(x => x.trim()).filter(Boolean);
  }

  function addSelectedItem(p, choice, quantity) {
    const qty = Number(quantity);
    if (!p || !choice || !Number.isInteger(qty) || qty < 1 || qty > 10) return false;
    if (String(p.status).toLowerCase() !== 'published' || app.isExplicitEnquiry(p)) return false;
    const variants = p.variants || [];
    const variant = variants.length ? variants[Number(document.querySelector('#fabricColor')?.value)] : null;
    if (variants.length && (!variant || !variant.sizes?.includes(choice))) return false;
    if (isMaterial(p) && !variant && (!sizeOptions(p.sizes).includes(choice) || !Number.isSafeInteger(p.stockOnHand))) return false;
    const price = variant ? variant.price : p.price;
    const stock = variant ? variant.stockOnHand : p.stockOnHand;
    if (price == null || !Number.isFinite(Number(price)) || Number(price) <= 0) return false;
    if (variant && (stock == null || !Number.isSafeInteger(stock))) return false;
    const id = String(p.id) + '::' + (variant ? (variant.id || variant.color) + '::' : '') + choice;
    const rows = app.cart.list();
    const total = rows.filter(item => String(item.productId || item.sourceProductId) === String(p.id) &&
      (!variant || (item.variantId ? item.variantId === variant.id : item.variantColor === variant.color)))
      .reduce((n, item) => n + item.qty, 0);
    if (stock != null && (!Number.isSafeInteger(stock) || stock < total + qty)) return false;
    const previous = rows.find(item => item.id === id);
    if (previous) previous.qty += qty;
    else rows.push({
      id, productId: p.id, sourceProductId: p.id,
      variantId: variant?.id || null, variantColor: variant?.color || null,
      name: p.name + ' — ' + (variant ? variant.color + ' — ' : '') + choice,
      category: p.category, image: variant?.image || app.image(p), price: Number(price),
      size: choice, stockLimit: stock, sampleListing: p.raw?.sampleListing === true, qty
    });
    app.cart.save(rows);
    return true;
  }

  const isMaterial = p => /^(fabrics?|materials?)$/i.test(String(p?.category || ''));

  const isOutfit = p => /^(senator|agbada|outfits?|ready-made|clothing)$/i.test(String(p?.category || '')) || /^(ready-made|custom sewing)$/i.test(String(p?.productType || ''));
  const isEnquiryOnly = p => (isMaterial(p) || isOutfit(p)) && String(p.status).toLowerCase() === 'published' && !p.raw?.sampleListing && (app.isExplicitEnquiry(p) || (!(Number(p.price)>0) && !p.variants?.length));

  // Only a verified product-to-material ID is an exact match.
  // A shared fabric family (Brocade/Aso Oke) is offered as related, not identical.
  function resolveMaterial(p, products = app.products) {
    const fabrics = products.filter(isMaterial);
    const id = String(p?.materialProductId || p?.raw?.materialProductId || '').trim();
    if (id) {
      const exact = fabrics.find(f => String(f.id) === id);
      return exact ? { product: exact, exact: true } : null;
    }
    const fabricText = String(p?.fabricType || '').toLowerCase();
    for (const family of ['brocade', 'aso oke']) {
      if (!fabricText.includes(family)) continue;
      const related = fabrics.find(f =>
        String(f.fabricType || '').toLowerCase() === family ||
        String(f.name || '').toLowerCase().includes(family));
      if (related) return { product: related, exact: false };
    }
    return null;
  }

  const originalInit = app.product.init.bind(app.product);
  app.product.init = () => {
    const requestedId = new URLSearchParams(location.search).get('id');
    const product = app.products.find(p => String(p.id) === String(requestedId));
    if (requestedId && !product) {
      const root = document.querySelector('#productDetails');
      if (root) root.innerHTML = '<div class="empty" role="status">This product was not found. <a href="shop.html">Return to shop</a>.</div>';
      return;
    }

    originalInit();

    const p = product || app.products[0];
    const detail = document.querySelector('#productDetails .detail-card');
    const existingActions = detail?.querySelector('.sticky-actions');
    if (!p || !existingActions) return;
    if (p.raw?.sampleListing === true) {
      const notice = document.createElement('p');
      notice.className = 'product-sample-notice';
      notice.setAttribute('role', 'note');
      notice.textContent = 'Sample preview for testing. Product photos, price and stock are not verified; you cannot submit this item as a real order.';
      detail.prepend(notice);
    }

    // The material name links into the matching card in the Materials section.
    // Never describe a related/approximate fabric as the exact fabric used.
    const fabricRow = Array.from(detail.querySelectorAll('.detail-row'))
      .find(row => row.firstElementChild?.textContent?.trim() === 'Fabric');
    const colourRow = Array.from(detail.querySelectorAll('.detail-row'))
      .find(row => row.firstElementChild?.textContent?.trim() === 'Colour');
    const matchedMaterial = !isMaterial(p) ? resolveMaterial(p) : null;
    if (colourRow && fabricRow) fabricRow.before(colourRow);
    if (fabricRow) {
      fabricRow.firstElementChild.textContent = 'Material';
      const value = fabricRow.querySelector('b');
      if (value && matchedMaterial) {
        const link = document.createElement('a');
        link.className = 'product-material-link';
        link.href = 'shop.html?section=materials&product=' +
          encodeURIComponent(matchedMaterial.product.id) + '#products';
        link.textContent = p.fabricType || matchedMaterial.product.name;
        link.title = matchedMaterial.exact ? 'View this fabric listing' :
          'Explore a related fabric; colour and specifications may differ';
        value.replaceChildren(link);
        if (!matchedMaterial.exact) {
          const hint = document.createElement('small');
          hint.className = 'product-material-hint';
          hint.textContent = 'Related fabric · confirm exact match';
          value.appendChild(hint);
        }
      } else if (value && !isMaterial(p)) {
        const link = document.createElement('a');
        link.className = 'product-material-browse';
        link.href = 'shop.html?section=materials#products';
        link.textContent = 'Browse available materials';
        value.appendChild(link);
      }
    }

    // Keep useful accessories available, but out of the main shopping journey.
    const extras = detail.querySelector('.product-inline-tools');
    if (extras) {
      extras.querySelector('.inline-measurements')?.remove();
      const disclosure = document.createElement('details');
      disclosure.className = 'product-optional-extras';
      const summary = document.createElement('summary');
      summary.textContent = 'Matching accessories (optional)';
      disclosure.appendChild(summary);
      extras.before(disclosure);
      disclosure.appendChild(extras);
    }
    detail.querySelector('.mini-price-note')?.remove();
    if (isMaterial(p)) {
      const back = document.querySelector('.product-return');
      if (back) { back.href = 'shop.html?section=materials#products'; back.textContent = '← Back to materials'; }
    }

    if (isEnquiryOnly(p)) {
      const material=isMaterial(p), concept=p.badge==="Design concept · enquiry only", reference=p.badge==="Reference image · enquiry only";
      detail.querySelectorAll('.detail-row').forEach(row => {
        const label=row.firstElementChild?.textContent?.trim(), value=row.querySelector('b');
        if (!value) return;
        const text={Material:'Confirm sample with Timzy',Colour:'Confirm actual shade',Delivery:'Confirm availability and timing',Includes:material?'Fabric only':concept?'Bespoke design · quote required':'Enquiry required'}[label];
        if(text)value.textContent=text;
      });
      const heading=material?'Enquire about this material':concept?'Enquire about this bespoke design':'Enquire about this outfit';
      const copy=material?(reference?'Category reference image only — not a photograph of current stock. Contact Timzy to confirm the exact sample, price, stock, colour and selling unit.':'Confirm price, stock, colour, selling unit and exact fabric with Timzy. Photographs may be reference examples, not confirmed stock.'):concept?'Illustrative design concept, not a finished-garment photograph or ready-made inventory. Confirm fabric, measurements, price and making time with Timzy.':reference?'Reference photograph only, not a finished Timzy garment. Confirm fabric, fit, price and making time with Timzy.':'Confirm availability, fabric, fit and price with Timzy.';
      existingActions.outerHTML = '<section class="product-purchase" aria-label="Product enquiry"><h2>'+heading+'</h2><p>'+copy+'</p><button type="button" class="btn btn-primary" id="materialEnquiryBtn">Enquire on WhatsApp</button></section>';
      const enquiryActions=detail.querySelector('.product-purchase');const dataList=detail.querySelector('.detail-list');
      if(enquiryActions&&dataList)dataList.before(enquiryActions);
      detail.querySelector('#materialEnquiryBtn')?.addEventListener('click',()=>app.whatsapp.send('Hi Timzy Fashion, I would like to enquire about '+p.name+'. '+(material?'Please confirm the available sample, price and selling unit.':'Please confirm fabric, fitting options, price and making time.')));
      return;
    }
    const options = p.variants?.length ? [] : sizeOptions(p.sizes);
    const oneOption = options.length === 1;
    const material = isMaterial(p);
    const custom = String(p.sizes || '').toLowerCase() === 'custom';
    const outfit = ['Senator', 'Agbada'].includes(p.category);
    const sizeMarkup = oneOption
      ? `<div class="product-choice-fixed"><span>${material ? 'Selling unit' : 'Size / selection'}</span><strong>${esc(options[0])}</strong></div>
         <input type="hidden" name="selectedSize" value="${esc(options[0])}">`
      : `<label class="product-choice-label" for="selectedSize">${material ? 'Selling unit *' : 'Select size *'}
          <select class="field" name="selectedSize" id="selectedSize" required>
            <option value="">${material ? 'Choose a selling unit' : 'Choose a size'}</option>
            ${options.map(size => `<option value="${esc(size)}">${esc(size)}</option>`).join('')}
          </select>
        </label>`;

    existingActions.outerHTML = `<form id="productPurchaseForm" class="product-purchase" aria-label="Purchase options">
      <h2>Choose your options</h2>
      ${sizeMarkup}
      ${custom ? '<p class="product-choice-hint">Made to measure: provide your measurements during checkout.</p>' : ''}
      <label class="product-choice-label" for="selectedQuantity">${material ? 'Quantity of selected units' : 'Quantity'}
        <input class="field" id="selectedQuantity" type="number" name="quantity" inputmode="numeric" min="1" max="10" step="1" value="1" required>
      </label>
      <div class="product-purchase-actions">
        <button class="btn btn-outline" type="button" data-purchase-action="bag">Add to Bag</button>
        <button class="btn btn-primary" type="submit" data-purchase-action="checkout">Buy Now — Checkout</button>
      </div>
      <p class="product-purchase-status" id="purchaseStatus" role="status" aria-live="polite"></p>
    </form>`;

    // Existing product HTML assumes that all products include tailoring.
    // Correct the wording for standalone fabrics and accessories.
    if (!outfit) {
      detail.querySelectorAll('.detail-row').forEach(row => {
        if (row.firstElementChild?.textContent?.trim() === 'Includes') {
          const value = row.querySelector('b');
          if (value) value.textContent = material ? 'Fabric only' : 'Product only';
        }
      });
      const note = detail.querySelector('.mini-price-note');
      if (note) note.textContent = 'Price is for the product shown. Delivery is confirmed at checkout.';
    }

    const form = detail.querySelector('#productPurchaseForm');
    const dataList=detail.querySelector('.detail-list');if(form&&dataList)dataList.before(form);
    const status = detail.querySelector('#purchaseStatus');
    function syncChoice() {
      const variant = p.variants?.length ? p.variants[Number(detail.querySelector('#fabricColor')?.value)] : null;
      let available = String(p.status).toLowerCase() === 'published' && Number(p.price) > 0;
      if (variant) {
        const select = form.elements.selectedSize;
        select.innerHTML = '<option value="">'+(material?'Choose a selling unit':'Choose a size')+'</option>' +
          (variant.sizes || []).map(size => `<option value="${esc(size)}">${esc(size)}</option>`).join('');
        const price = detail.querySelector('.detail-row .price');
        if (price) price.textContent = variant.price == null ? 'Enquire for price' :
          (window.TIMZY_CONFIG?.currency || '₦') + Number(variant.price).toLocaleString();
        available = String(p.status).toLowerCase() === 'published' && Number(variant.price) > 0 &&
          Number.isSafeInteger(variant.stockOnHand) && variant.stockOnHand > 0 && variant.sizes?.length > 0;
        form.elements.quantity.max = available ? Math.min(10, variant.stockOnHand) : 10;
        form.elements.quantity.value = 1;
      } else if (p.variants?.length) available = false;
      if (Number.isSafeInteger(p.stockOnHand) && p.stockOnHand === 0) available = false;
      if (material && !variant && (!Number.isSafeInteger(p.stockOnHand) || p.stockOnHand <= 0 || !options.length)) available = false;
      if (material && !variant && available) form.elements.quantity.max = Math.min(10,p.stockOnHand);
      form.querySelectorAll('[data-purchase-action]').forEach(button => { button.disabled = !available; });
      if (status) status.textContent = available ? '' : 'Price, stock and selling units must be confirmed before purchase.';
    }
    detail.querySelector('#fabricColor')?.addEventListener('change', syncChoice);
    syncChoice();

    function process(action) {
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const size = String(data.get('selectedSize') || '').trim();
      const qty = Number(data.get('quantity'));
      if (!addSelectedItem(p, size, qty)) {
        if (status) status.textContent = 'Select a valid size and quantity within available stock.';
        return;
      }
      if (action === 'checkout') {
        window.location.href = 'checkout.html';
      } else if (status) {
        status.textContent = 'Added to your bag. You can continue shopping or checkout.';
      }
    }

    form.addEventListener('submit', event => {
      event.preventDefault();
      process('checkout');
    });
    form.querySelector('[data-purchase-action="bag"]')?.addEventListener('click', () => process('bag'));
  };

  window.TimzyPurchase = { sizeOptions, addSelectedItem, resolveMaterial, isEnquiryOnly };
})();
