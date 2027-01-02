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

  // Facets reflect the text explicitly recorded in the catalogue, not a fibre
  // or inventory guarantee. Multi-colour descriptions contribute listed terms.
  const typeTerms = [
    ['Brocade', /\bbrocades?\b/i], ['Satin', /\bsatins?\b/i], ['Linen', /\blinen\b/i],
    ['Chiffon', /\bchiffon\b/i], ['Velvet', /\bvelvet\b/i], ['Tweed', /\btweed\b/i],
    ['Crepe', /\bcr[eê]pes?\b/i], ['Cotton', /\bcotton\b/i], ['Wool', /\bwool\b/i],
    ['Lace', /\blace\b/i], ['Silk', /\bsilk\b/i], ['Jacquard', /\bjacquard\b/i],
    ['Wax print', /\bwax\b|\bankara\b/i], ['Adire', /\badire\b/i],
    ['Suiting', /\bsuiting\b/i], ['Shirting', /\bshirting\b/i],
    ['Houndstooth', /\bhoundstooth\b/i], ['Plissé', /\bpliss[eé](?![a-z])/i],
    ['Akwete', /\bakwete\b/i], ['Jonkoso', /\bjonkoso\b/i],
    ['Isi Agu', /\bisi[ -]?agu\b|\bishagu\b/i], ['Aso Oke', /\baso[ -]?oke\b/i], ['Atiku', /\batiku\b/i],
    ['Cashmere', /\bcashmere\b/i], ['Lining', /\blining\b/i], ['Damask', /\bdamask\b/i],
    ['Voile', /\bvoile\b/i], ['Herringbone', /\bherringbone\b/i], ['Sharkskin', /\bsharkskin\b/i]
  ];
  const colours = ['Black','White','Ivory','Cream','Beige','Grey','Gray','Silver','Gold','Yellow','Orange','Red','Burgundy','Maroon','Pink','Purple','Lilac','Blue','Navy','Teal','Green','Brown','Multicolour','Multicolor'];
  const fabricTypes = p => {
    const label = [p.fabricType,p.name].filter(Boolean).join(' ');
    const groups = typeTerms.filter(([,rx])=>rx.test(label)).map(([name])=>name);
    return groups.length ? groups : [String(p.fabricType||p.name||'Other fabrics').trim()].filter(Boolean);
  };
  const fabricColours = p => {
    const variantLabels=(p.variants||[]).map(v=>v.color).filter(Boolean);
    const labels = (variantLabels.length?variantLabels:[p.color]).map(v=>String(v||'').replace(/\s*\(reference only\)\s*$/i,'').trim())
      .filter(v=>v&&!/^(as shown|not provided|confirm|multiple colo[u]?rs|various|reference only)/i.test(v));
    return [...new Set(labels.flatMap(label=>{
      const matches=colours.filter(c=>new RegExp('(?:^|[^a-z])'+c+'(?:$|[^a-z])','i').test(label))
        .map(c=>c==='Gray'?'Grey':c==='Multicolor'?'Multicolour':c);
      return matches.length?matches:[label];
    }))];
  };
  const positive = n => n!==null && n!==undefined && String(n).trim()!=='' && Number.isFinite(Number(n)) && Number(n)>0;
  const recordedStock = n => n!==null && n!==undefined && String(n).trim()!=='' && Number.isSafeInteger(Number(n)) && Number(n)>=0;
  const warehouseSourcing=p=>String(p.tags||'').split(',').some(t=>t.trim()==='Warehouse sourcing');
  const stockState = p => {
    if (p.raw?.sampleListing) return 'enquiry';
    if (String(p.status||'').toLowerCase()==='out of stock') return 'soldout';
    // A reference listing cannot promise available stock even if it carries a price.
    if (explicitEnquiry(p)||warehouseSourcing(p)) return 'enquiry';
    const variants = Array.isArray(p.variants)?p.variants:[];
    if (variants.length) {
      if (variants.some(v=>positive(v.price)&&recordedStock(v.stockOnHand)&&Number(v.stockOnHand)>0)) return 'listed';
      if (variants.every(v=>recordedStock(v.stockOnHand)&&Number(v.stockOnHand)===0)) return 'soldout';
      return 'enquiry';
    }
    if (recordedStock(p.stockOnHand)&&Number(p.stockOnHand)===0) return 'soldout';
    return positive(p.price)&&recordedStock(p.stockOnHand)&&Number(p.stockOnHand)>0?'listed':'enquiry';
  };
  const unitLabel = value => {
    const raw=Array.isArray(value)?value:[value];
    const normal = raw.map(s=>String(s||'').trim().toLowerCase()).filter(Boolean);
    if(normal.length!==1)return '';
    return /^(?:per )?yards?$/.test(normal[0])?'yard':/^(?:per )?met(?:re|er)s?$/.test(normal[0])?'metre':/^(?:per )?pieces?$/.test(normal[0])?'piece':'';
  };
  const pricedFabricRows = p => {
    const variants=p.variants||[];
    if(!variants.length)return positive(p.price)?[p]:[];
    const priced=variants.filter(v=>positive(v.price));
    const listed=!explicitEnquiry(p)?priced.filter(v=>recordedStock(v.stockOnHand)&&Number(v.stockOnHand)>0):[];
    return listed.length?listed:priced;
  };
  const fabricPrice = p => {
    const variants=Array.isArray(p.variants)?p.variants:[];
    const priced=pricedFabricRows(p);
    if(!priced.length)return 'Enquire for price';
    const nums=priced.map(v=>Number(v.price));
    const range=nums.some(n=>n!==nums[0])||priced.length<(variants.length||1);
    const units=[...new Set(priced.map(v=>unitLabel((Array.isArray(v.sizes)?v.sizes.length>0:v.sizes)?v.sizes:v.size||p.sizes)))];
    const suffix=units.length===1&&units[0]?' / '+units[0]:'';
    return (range?'From ':'')+money(Math.min(...nums))+suffix;
  };
  const availabilityLabels={listed:'Price & stock listed', enquiry:'Confirm availability', soldout:'Sold out'};
  const filters={type:'',colour:'',occasion:'',stock:''};
  const facetIds={type:'#fabricTypeFilter',colour:'#fabricColourFilter',occasion:'#fabricOccasionFilter',stock:'#fabricStockFilter'};
  function matchesFabric(p, values=filters) {
    const selectedVariants=values.colour?(p.variants||[]).filter(v=>fabricColours({variants:[v]}).includes(values.colour)):[];
    const availability=values.colour&&(p.variants||[]).length&&selectedVariants.length?stockState({...p,variants:selectedVariants}):stockState(p);
    return (!values.type||fabricTypes(p).includes(values.type))
      && (!values.colour||fabricColours(p).includes(values.colour))
      && (!values.occasion||window.TimzyFabric?.profile(p).occasions.includes(values.occasion))
      && (!values.stock||availability===values.stock);
  }
  function setOptions(node, rows, placeholder) {
    if(!node)return;
    const old=node.value;
    node.innerHTML='<option value="">'+esc(placeholder)+'</option>'+rows.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join('');
    if(rows.some(([value])=>value===old))node.value=old;
  }
  function resetFacets() {
    for(const key of Object.keys(filters)){filters[key]='';const node=document.querySelector(facetIds[key]);if(node)node.value='';}
    const studio=document.querySelector('#studioOccasion');if(studio)studio.value='';
  }
  function syncFacets() {
    const root=document.querySelector('#fabricDiscovery');
    if(!root)return;
    root.hidden=app.activeCategory!=='Materials';
    if(root.hidden)return;
    const rows=app.products.filter(materials).filter(p=>!p.raw?.sampleListing);
    const unique=selector=>[...new Set(rows.flatMap(selector))].sort((a,b)=>a.localeCompare(b,'en'));
    const types=unique(fabricTypes), names=unique(fabricColours);
    setOptions(document.querySelector(facetIds.type),types.map(x=>[x,x]),'All fabrics');
    setOptions(document.querySelector(facetIds.colour),names.map(x=>[x,x]),'All colours');
    const occasions=Object.entries(window.TimzyFabric?.occasions||{});
    setOptions(document.querySelector(facetIds.occasion),occasions,'Occasion');
    // Both the existing comparison panel and the compact quick filter share a
    // single occasion state; changing either never leaves a hidden stale filter.
    const studio=document.querySelector('#studioOccasion');
    if(studio)filters.occasion=studio.value;
    for(const key of Object.keys(filters)){
      const node=document.querySelector(facetIds[key]);if(node)node.value=filters[key];
    }
    const active=Object.values(filters).filter(Boolean).length;
    const status=document.querySelector('#fabricActive');if(status)status.hidden=!active;
    const label=document.querySelector('#fabricActiveText');
    if(label)label.textContent=[filters.type,filters.colour,window.TimzyFabric?.occasions[filters.occasion],availabilityLabels[filters.stock]].filter(Boolean).join(' · ');
  }
  function bindFacets() {
    for(const key of Object.keys(facetIds)){
      document.querySelector(facetIds[key])?.addEventListener('change',event=>{
        filters[key]=event.target.value;
        if(key==='occasion'){const studio=document.querySelector('#studioOccasion');if(studio)studio.value=filters.occasion;}
        app.catalog.render();
      });
    }
    document.querySelector('#fabricClear')?.addEventListener('click',()=>{
      resetFacets();app.catalog.render();document.querySelector(facetIds.type)?.focus();
    });
  }
  // Exposed on the existing catalogue object for deterministic unit tests.
  app.catalog.fabricDiscovery={fabricTypes,fabricColours,stockState,fabricPrice,matchesFabric};

  const params = new URLSearchParams(location.search);
  const section = String(params.get('section') || params.get('category') || '').toLowerCase();
  app.activeCategory = section === 'materials' || section === 'fabrics' ? 'Materials' : 'Outfits';
  const applyTheme=()=>document.body.classList.toggle?.('collection-materials',app.activeCategory==='Materials');
  applyTheme();

  const contact = document.querySelector('.floating-whatsapp');
  const phone = String(window.TIMZY_CONFIG?.whatsappNumber || '').replace(/[^0-9]/g, '');
  if (contact && phone) {
    contact.href = 'https://wa.me/' + phone;
    contact.rel = 'noopener noreferrer';
  }

  app.card = (p, index=99) => {
    const name = esc(p.name);
    const material=materials(p);
    const availability=material?stockState(p):'';
    const cardPrice=material?fabricPrice(p):Number(p.price)>0?money(p.price):'Enquire for price';
    const url = app.url(p);
    const image = esc(app.image(p));
    const referenceLabel = explicitEnquiry(p) ? esc(p.badge) : warehouseSourcing(p) ? "Available on request" : "Enquiry only";
    const knownReference = p.badge==="Reference image · enquiry only";
    const referenceNote = knownReference ? (p.id==="hollandis" ? "Historical reference · exact sample not confirmed" : p.id==="high-target" ? "Reference patterns · exact sample not confirmed" : "Reference image · exact sample not confirmed") : image.includes("sample-photo-pending.svg") ? "Exact sample photo pending" : "";
    const soldOut = String(p.status || '').toLowerCase() === 'out of stock' ||
      (Number.isSafeInteger(p.stockOnHand) && p.stockOnHand === 0);
    const preview = p.raw?.sampleListing === true;
    const enquiry = isEnquiryOnly(p) || (material&&(warehouseSourcing(p)||cardPrice==='Enquire for price')&&availability!=='soldout');
    const confirm = material && availability==='enquiry' && !enquiry;
    const action = preview?'View Sample':material&&availability==='soldout'?'View Details':enquiry?'View &amp; Enquire':soldOut||confirm?'View Details':'View &amp; Buy';
    const actionLabel = preview?' sample preview':material&&availability==='soldout'?' details':enquiry?' and enquire':soldOut||confirm?' details':' and buy';
    const swatches=material?(p.variants||[]).filter(v=>v.color&&v.image&&(/^(?:https:\/\/|assets\/)/i.test(String(v.image)))).slice(0,3):[];
    const tag = preview
      ? '<span class="showcase-card__badge">Sample preview</span>'
      : enquiry ? '<span class="showcase-card__badge">'+referenceLabel+'</span>'
      : soldOut ? '<span class="showcase-card__badge">Sold out</span>'
        : outfits(p) && /custom sewing/i.test(String(p.productType || ''))
          ? '<span class="showcase-card__badge">Made to measure</span>' : '';
    const variants=Array.isArray(p.variants)?p.variants:[];
    const kinds=new Set(variants.map(v=>String(v.color||"").split(" | ")).filter(parts=>parts.length===2&&parts[0]).map(parts=>parts[0]));
    const variantLabel=kinds.size?kinds.size+" varieties · "+variants.length+" colour options":variants.length+" colours";
    return `<article class="showcase-card${material?' showcase-card--fabric':''}" data-product-id="${esc(p.id)}" tabindex="-1">
      <a class="showcase-card__media" href="${url}" aria-label="View ${name}">
        <img src="${image}" alt="${name}" loading="${index<2?"eager":"lazy"}" ${index===0?'fetchpriority="high"':''} decoding="async"
          onerror="this.onerror=null;this.src='assets/img/product-photo-unavailable.svg';this.alt='Product photo unavailable'">
        ${material?'':tag}
      </a>
      <div class="showcase-card__body">
        <h3 class="showcase-card__title"><a href="${url}">${name}</a></h3>
        ${material&&tag&&!referenceNote?'<span class="showcase-card__kind">'+(preview?'Sample preview':enquiry?referenceLabel:soldOut?'Sold out':'')+'</span>':''}
        ${referenceNote?'<span class="showcase-card__reference" role="note" aria-label="'+(knownReference?referenceLabel:esc(referenceNote))+'">'+esc(referenceNote)+'</span>':''}
        <strong class="showcase-card__price">${esc(cardPrice)}</strong>
        ${material&&!preview?'<span class="showcase-card__availability">'+esc(warehouseSourcing(p)&&availability!=="soldout"?"Available on request":availabilityLabels[availability])+'</span>':''}
        ${swatches.length?'<div class="showcase-card__swatches" aria-label="Listed colour photographs">'+swatches.map(v=>'<img src="'+esc(v.image)+'" alt="'+esc(v.color)+'" title="'+esc(v.color)+'" loading="lazy" decoding="async" onerror="this.hidden=true">').join('')+'</div>':''}
        ${Array.isArray(p.variants)&&p.variants.length>1?'<span class="showcase-card__varieties">'+esc(variantLabel)+'</span>':''}
        ${material?'<div class="showcase-card__actions">':''}<a class="showcase-card__buy" href="${url}" aria-label="View ${name}${actionLabel}">${action} <span aria-hidden="true">→</span></a>
        ${material?'<!-- fabric-save-slot --></div>':''}
      </div>
    </article>`;
  };

  app.catalog.categories = () => ['Outfits', 'Materials'];
  app.catalog.chips = () => {
    applyTheme();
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
    let rows = app.products.filter(p => active(p) && (app.activeCategory!=='Materials'||matchesFabric(p)) &&
      (!app.search || [p.name,p.category,p.productType,p.description,p.color,p.fabricType,p.badge,p.tags,...(p.variants||[]).map(v=>v.color)].filter(Boolean).join(' ').toLowerCase().includes(app.search)));
    const num = value => Number(String(value || 0).replace(/[^0-9.-]/g, '')) || 0;
    const priceValue=p=>materials(p)?(pricedFabricRows(p).length?Math.min(...pricedFabricRows(p).map(v=>Number(v.price))):0):num(p.price);
    if (app.sort === 'price-low' || app.sort === 'price-high') {
      const rank = p => priceValue(p)>0 ? 0 : 1;
      const direction = app.sort === 'price-low' ? 1 : -1;
      rows.sort((a,b) => rank(a)-rank(b) || direction*(priceValue(a)-priceValue(b)));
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
  let visibleLimit=24,lastFilter='';
  app.catalog.render = () => {
    syncFacets();
    const rows=app.catalog.filtered(), key=JSON.stringify([app.activeCategory,app.search,app.sort,filters,rows.map(p=>p.id)]);
    if(key!==lastFilter){visibleLimit=24;lastFilter=key;}
    const target=params.get('product');if(target&&app.activeCategory==='Materials'){const i=rows.findIndex(p=>String(p.id)===target);if(i>=visibleLimit)visibleLimit=Math.ceil((i+1)/24)*24;}
    const more=document.querySelector('#showMoreProducts');
    if(more&&rows.length>visibleLimit){
      const oldFiltered=app.catalog.filtered;
      try {app.catalog.filtered=()=>rows.slice(0,visibleLimit);originalRender();}
      finally {app.catalog.filtered=oldFiltered;}
      const count=document.querySelector('#productCount');if(count)count.textContent=rows.length+' products · showing '+visibleLimit;
      more.hidden=false;more.textContent='Show '+Math.min(24,rows.length-visibleLimit)+' more products';
    }else{originalRender();if(more)more.hidden=true;}
    const notice = document.querySelector('#catalogSampleNotice');
    if (notice) notice.hidden = !rows.some(p => p.raw?.sampleListing === true);
  };

  app.catalog.init = () => {
    if (!document.querySelector('#productGrid')) return;
    app.catalog.chips();
    const discovery = document.querySelector('#shopDiscovery');
    document.querySelector('#chips')?.addEventListener('click', e => {
      const tab = e.target.closest('[data-category]');
      if (!tab || tab.dataset.category === app.activeCategory) return;
      app.search = '';
      resetFacets();
      const search = document.querySelector('#search');
      if (search) search.value = '';
      if (discovery) discovery.open = false;
    });
    app.catalog.bind();
    document.querySelector('#showMoreProducts')?.addEventListener('click',()=>{visibleLimit+=24;app.catalog.render();});
    bindFacets();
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



