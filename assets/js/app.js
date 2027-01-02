
(() => {"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const C=()=>{const c=window.TIMZY_CONFIG||{};return{currency:c.currency||c.currencySymbol||"₦",whatsapp:c.whatsappNumber||c.whatsapp||"2347062607455",productDataUrl:c.productDataUrl||"data/products.json",pickupAddress:c.pickupAddress||"Timzy Fashion Studio, Abuja",paymentGatewayUrl:c.paymentGatewayUrl||""}};
const K={cart:"timzy.v6.cart",wishlist:"timzy.v6.wishlist",orders:"timzy.v6.orders"};
const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;");
const num=v=>Number(String(v||0).replace(/[^0-9.-]/g,""))||0, money=v=>`${C().currency}${num(v).toLocaleString()}`;
const store={get(k,f){try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}},set(k,v){localStorage.setItem(k,JSON.stringify(v))}};
function toast(m){let h=$("#toastHost");if(!h){document.body.insertAdjacentHTML("beforeend",'<div class="toast-host" id="toastHost"></div>');h=$("#toastHost")}const id="t"+Date.now();h.insertAdjacentHTML("beforeend",`<div class="toast compact-toast" id="${id}"><span class="toast-icon">✓</span><p>${esc(m)}</p></div>`);setTimeout(()=>$("#"+id)?.remove(),2200)}
const App={products:[],activeCategory:"All",search:"",sort:"featured",async init(){App.nav();App.year();App.cart.mount();App.cart.render();App.bindGlobalActions();await App.loadProducts();App.featured();App.catalog.init();App.product.init();App.builder.init();App.checkout.init();App.videoViewer.init();App.contact.init();},
nav(){const t=$(".nav-toggle"),l=$(".nav-links");t?.addEventListener("click",()=>l?.classList.toggle("open"));const p=location.pathname.split("/").pop()||"index.html";$$('a[href]').forEach(a=>{const h=(a.getAttribute('href')||'').split('?')[0].split('#')[0].split('/').pop();if(h===p)a.classList.add('active')})},year(){const y=$("#year");if(y)y.textContent=new Date().getFullYear()},
bindGlobalActions(){
  if(App._globalActionsBound)return;
  App._globalActionsBound=true;
  document.addEventListener('click',e=>{
    const add=e.target.closest('[data-add-bag]');
    if(add){
      e.preventDefault();
      e.stopPropagation();
      App.cart.add(add.dataset.addBag);
      return;
    }
    const wish=e.target.closest('[data-wishlist]');
    if(wish){
      e.preventDefault();
      e.stopPropagation();
      App.wishlist.toggle(wish.dataset.wishlist);
      return;
    }
    const buy=e.target.closest('[data-buy-now]');
    if(buy){
      e.preventDefault();
      const id=buy.dataset.buyNow || buy.dataset.addBag;
      if(id)App.cart.add(id);
      window.location.href='checkout.html';
    }
  });
},
async loadProducts({forceFresh=false}={}){
  if(/\/(?:training|contact|policies)\.html$/.test(location.pathname)&&!App.cart.list().length){App.products=[];return;}
  const fb=window.TIMZY_FIREBASE;
  const collectionName=window.TIMZY_CONFIG?.collections?.products||"products";

  if(fb?.db){
    try{
      // Browse-to-product navigation may reuse the public collection context for
      // related-product links, but always fetch the selected product from the server.
      // Checkout and catalogue refreshes always use a fresh public query.
      const productId = document.querySelector('#productDetails') ? new URLSearchParams(location.search).get('id') : null;
      const cacheKey='timzy.public.catalogue.v1';
      let cached=null;
      try{cached=JSON.parse(sessionStorage.getItem(cacheKey)||'null');}catch{}
      if(!forceFresh&&productId&&cached&&Array.isArray(cached.rows)&&Date.now()-cached.time>=0&&Date.now()-cached.time<90000){
        const others=cached.rows.filter(p=>p.id!==productId&&['Published','Out of Stock'].includes(p.status));
        // Related products are browse context only. Never use cached selected-product
        // stock or price, including after the product is unpublished or inaccessible.
        try{
          const detail=await fb.db.collection(collectionName).doc(productId).get({source:'server'});
          const selected=detail.exists?{id:detail.id,...detail.data()}:null;
          App.products=App.normalize(selected&&['Published','Out of Stock'].includes(selected.status)?[selected,...others.map(p=>({...p,sampleListing:true}))]:others.map(p=>({...p,sampleListing:true})));
        }catch(error){
          App.products=App.normalize(others.map(p=>({...p,sampleListing:true})));
        }
        return;
      }
      // Firestore rules are not filters. Public queries must explicitly
      // constrain status so draft product data cannot be fetched.
      const snapshot=await fb.db.collection(collectionName)
        .where('status','in',['Published','Out of Stock']).get({source:'server'});
      const firestoreProducts=snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));
      if(document.querySelector('#productGrid')){
        try{sessionStorage.setItem(cacheKey,JSON.stringify({time:Date.now(),rows:firestoreProducts}));}catch{}
      }

      App.products=App.normalize(firestoreProducts);
      console.log(`Loaded ${App.products.length} products from Firestore.`);
      return;
    }catch(error){
      console.warn("Firestore product load failed. Falling back to products.json.",error);
    }
  }

  try{
    const response=await fetch(C().productDataUrl,{cache:"no-store"});
    if(!response.ok)throw new Error(response.status);
    const data=await response.json();
    // Bundled JSON is demonstration data, not verified live inventory.
    // Every fallback product is marked non-orderable until approved in CMS.
    App.products=App.normalize(Array.isArray(data)
      ? data.map(p=>({...p,sampleListing:true})) : []);
    const disclosure=$('#catalogSampleNotice');
    if(disclosure)disclosure.hidden=false;
    console.log(`Loaded ${App.products.length} sample products from products.json fallback.`);
  }catch(error){
    console.error(error);
    const grid=$("#productGrid");
    if(grid)grid.innerHTML=`<div class="empty">Products could not load.</div>`;
  }
},
normalize(rows){return rows.filter(p=>p&&!['hidden','deleted','draft'].includes(String(p.status||'').toLowerCase())).map((p,i)=>{const id=p.id||p.sku||`TF-${i+1}`;let imgs=[...(Array.isArray(p.images)?p.images:[]),p.image,p.image1,p.image2,p.image3,p.image4,p.image5,p.image6,p.image7,p.image8].filter(Boolean).map(x=>String(x).trim()).filter(Boolean).map(x=>{
  if(/^https?:\/\//i.test(x)||x.startsWith('data:')||x.startsWith('blob:'))return x;
  if(x.startsWith('assets/'))return x;
  if(x.startsWith('img/'))return 'assets/'+x;
  return 'assets/img/'+x;
});return{id,sku:p.sku||id,name:p.name||p.productName||'Timzy Product',category:p.category||'Collection',productType:p.productType||'',status:p.status||'Published',stockOnHand:Number.isSafeInteger(p.stockOnHand)?p.stockOnHand:null,price:num(p.salePrice)>0?p.salePrice:p.price,color:p.color||p.colour||'As shown',sizes:p.sizes??p.size??'',badge:p.badge||'',featured:p.featured===true||String(p.featured).toLowerCase()==='true',tags:p.tags||'',fabricType:p.fabricType||p.fabric||'',measurementRequired:p.measurementRequired===true||String(p.measurementRequired).toLowerCase()==='true',deliveryEstimate:p.deliveryEstimate||'7–14 business days after confirmation',description:p.description||'Premium Timzy Fashion piece.',instagramVideoUrl:p.instagramVideoUrl||p.videoUrl||'',images:[...new Set(imgs)],variants:Array.isArray(p.variants)?p.variants:[],raw:p}})},
image(p){return p.images?.[0]||p.variants?.[0]?.image||'assets/img/product-photo-unavailable.svg'},url(p){return`product.html?id=${encodeURIComponent(p.id)}`},
isExplicitEnquiry(p){return /^(Design concept|Reference image) · enquiry only$/.test(String(p?.badge || '')) || String(p?.tags||'').split(',').some(t=>t.trim()==='Warehouse sourcing');},
card(p){return`<article class="product-card" data-product-id="${esc(p.id)}"><a class="product-card-link" href="${App.url(p)}"><div class="product-media"><img loading="lazy" src="${esc(App.image(p))}" alt="${esc(p.name)}" onerror="this.onerror=null;this.src='assets/img/product-photo-unavailable.svg';this.alt='Product photo unavailable'">${p.badge?`<span class="product-badge">${esc(p.badge)}</span>`:''}</div><div class="product-info"><h3>${esc(p.name)}</h3><div class="product-meta"><span>${esc(p.category)}</span><span class="price">${num(p.price)>0?money(p.price):"Enquire for price"}</span></div></div></a><div class="product-actions"><button type="button" class="icon-btn" data-wishlist="${esc(p.id)}">♡</button>${p.variants.length?`<a class="btn btn-small btn-soft" href="${App.url(p)}">Choose color</a>`:`<button type="button" class="btn btn-small btn-soft" data-add-bag="${esc(p.id)}">Add</button>`}</div></article>`},
featured(){const el=$("#featuredProducts");if(!el)return;const rows=App.products.filter(p=>p.featured).slice(0,8);el.innerHTML=(rows.length?rows:App.products.slice(0,8)).map(App.card).join('')||'<div class="empty">No products yet.</div>'},
catalog:{init(){if(!$("#productGrid"))return;const c=new URLSearchParams(location.search).get('category');if(c)App.activeCategory=c;App.catalog.chips();App.catalog.bind();App.catalog.render()},categories(){return['All',...new Set(App.products.map(p=>p.category).filter(Boolean))]},chips(){const el=$("#chips");if(!el)return;el.innerHTML=App.catalog.categories().map(c=>`<button class="chip ${c===App.activeCategory?'active':''}" type="button" data-category="${esc(c)}">${esc(c)}</button>`).join('')},bind(){$("#chips")?.addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(!b)return;App.activeCategory=b.dataset.category;App.catalog.chips();App.catalog.render()});$("#search")?.addEventListener('input',e=>{App.search=e.target.value.toLowerCase().trim();App.catalog.render()});$("#sortProducts")?.addEventListener('change',e=>{App.sort=e.target.value;App.catalog.render()})},filtered(){let r=App.products.filter(p=>(App.activeCategory==='All'||p.category===App.activeCategory)&&(!App.search||JSON.stringify(p).toLowerCase().includes(App.search)));if(App.sort==='price-low')r.sort((a,b)=>num(a.price)-num(b.price));if(App.sort==='price-high')r.sort((a,b)=>num(b.price)-num(a.price));if(App.sort==='name')r.sort((a,b)=>a.name.localeCompare(b.name));if(App.sort==='newest')r.reverse();if(App.sort==='featured')r.sort((a,b)=>Number(b.featured)-Number(a.featured));return r},render(){const g=$("#productGrid");if(!g)return;const rows=App.catalog.filtered();g.innerHTML=rows.length?rows.map(App.card).join(''):'<div class="empty">No matching products.</div>';const c=$("#productCount");if(c)c.textContent=`${rows.length} product${rows.length===1?'':'s'}`}},
product:{init(){const root=$("#productDetails");if(!root)return;const id=new URLSearchParams(location.search).get('id');const p=id?App.products.find(x=>String(x.id)===String(id)):App.products[0];if(!p){root.innerHTML='<div class="empty">Product not found.</div>';return}const imgs=p.images.length?p.images:[App.image(p)];const variantMarkup=p.variants.length?`<div class="fabric-variants"><label for="fabricColor">Available colors</label><select id="fabricColor" class="field">${p.variants.map((v,i)=>`<option value="${i}">${esc(v.color)}</option>`).join("")}</select><p id="fabricVariantInfo" role="status"></p></div>`:"";root.innerHTML=`<div class="product-gallery"><div class="gallery-main"><img id="mainImage" src="${esc(imgs[0])}" alt="${esc(p.name)}" onerror="this.onerror=null;this.src='assets/img/product-photo-unavailable.svg';this.alt='Product photo unavailable'"></div><div class="thumbs">${imgs.map((im,i)=>`<button type="button" class="thumb-btn ${i===0?'active':''}" data-thumb="${i}"><img class="thumb" src="${esc(im)}" onerror="this.onerror=null;this.src='assets/img/product-photo-unavailable.svg';this.alt='Product photo unavailable'" alt="${esc(p.name)}"></button>`).join('')}</div>${p.instagramVideoUrl?`<button class="product-video-trigger" type="button" data-product-video="${esc(p.instagramVideoUrl)}" data-product-video-title="${esc(p.name)}"><span class="product-video-icon">▶</span><span><b>Watch this look in motion</b><small>View the live Instagram presentation</small></span></button>`:''}</div><aside class="detail-card"><span class="eyebrow">${esc(p.badge||p.category)}</span><h1>${esc(p.name)}</h1><p class="lead">${esc(p.description)}</p>${variantMarkup}<div class="detail-list"><div class="detail-row"><span>Price</span><b class="price">${p.variants.length?"Select color for price":num(p.price)>0?money(p.price):"Enquire for price"}</b></div><div class="detail-row"><span>Includes</span><b>${p.variants.length||/fabric|material/i.test(p.category)?"Fabric only":"Material + Sewing"}</b></div><div class="detail-row"><span>Category</span><b>${esc(p.category)}</b></div><div class="detail-row"><span>Fabric</span><b>${esc(p.fabricType||'Premium Fabric')}</b></div><div class="detail-row"><span>Colour</span><b>${esc(p.color)}</b></div><div class="detail-row"><span>Delivery</span><b>${esc(p.deliveryEstimate)}</b></div></div><div class="sticky-actions"><button class="btn btn-primary" type="button" data-add-bag="${esc(p.id)}">Add to Bag</button><a class="btn btn-outline" href="checkout.html">Checkout</a></div><div class="mini-price-note"><b>Price includes fabric/material + tailoring.</b><span>Complete finished work unless stated otherwise.</span></div><div class="product-inline-tools">
<div class="inline-accessories">
<div class="inline-accessories-head"><span class="eyebrow">Complete The Style</span><h3>Add matching accessories</h3><p>Optional extras — open a category and add what completes the look.</p></div>
<div class="accordion style-accordion compact-accessory-accordion">
<details><summary>👞 Shoes</summary><div id="shoeRecommendations" class="product-grid accessory-grid"></div></details>
<details><summary>⌚ Wristwatches</summary><div id="watchRecommendations" class="product-grid accessory-grid"></div></details>
<details><summary>💎 Cufflinks</summary><div id="cufflinkRecommendations" class="product-grid accessory-grid"></div></details>
<details><summary>🧢 Caps</summary><div id="capRecommendations" class="product-grid accessory-grid"></div></details>
<details><summary>🕶 Sunglasses</summary><div id="glassRecommendations" class="product-grid accessory-grid"></div></details>
<details><summary>👔 Belts</summary><div id="beltRecommendations" class="product-grid accessory-grid"></div></details>
<details><summary>🌸 Perfumes</summary><div id="perfumeRecommendations" class="product-grid accessory-grid"></div></details>
</div></div>
<div class="inline-measurements">
<div class="inline-accessories-head"><span class="eyebrow">Measurements</span><h3>Add your measurement</h3><p>Open one option. You can also complete this later at checkout.</p></div>
<div class="accordion compact-measurement-accordion">
<details><summary>📍 Request Measurement Visit <small>Abuja only</small></summary><div class="measurement-mini-card"><p>Available within Abuja. Add your address and preferred date during checkout.</p><a class="btn btn-primary btn-small" href="checkout.html#measurements">Request Visit</a></div></details>
<details><summary>📏 Enter Measurements Manually</summary><div class="measurement-mini-grid">
<label>Neck <input class="field" name="neck"></label><label>Shoulder <input class="field" name="shoulder"></label><label>Chest <input class="field" name="chest"></label><label>Sleeve <input class="field" name="sleeve"></label><label>Wrist <input class="field" name="wrist"></label><label>Top Length <input class="field" name="top_length"></label><label>Waist <input class="field" name="waist"></label><label>Hip <input class="field" name="hip"></label><label>Thigh <input class="field" name="thigh"></label><label>Trouser Length <input class="field" name="trouser_length"></label><label>Ankle <input class="field" name="ankle"></label><label>Height <input class="field" name="height"></label><label class="measurement-notes">Notes <textarea class="field" rows="3" name="measurement_notes"></textarea></label>
</div></details>
</div></div>
</div></aside>`;if(p.variants.length){const selector=$('#fabricColor',root),info=$('#fabricVariantInfo',root);const change=()=>{const v=p.variants[Number(selector.value)];if(!v)return;const buyButton=root.querySelector("[data-add-bag]");const available=v.price!=null&&Number(v.price)>0&&v.stockOnHand!=null&&Number.isSafeInteger(Number(v.stockOnHand))&&Number(v.stockOnHand)>0;if(buyButton){buyButton.disabled=!available;buyButton.title=available?"":"Price and stock must be confirmed";}const image=String(v.image||'');if(image && (/^https:\/\//i.test(image)||/^assets\//.test(image))){$('#mainImage',root).src=image;$('#mainImage',root).alt=p.name+' — '+v.color;const matchedThumb=imgs.findIndex(src=>src===image);$$('.thumb-btn',root).forEach((button,index)=>{button.classList.toggle('active',index===matchedThumb);button.setAttribute('aria-pressed',String(index===matchedThumb));});}info.textContent=[v.stockOnHand===null||v.stockOnHand===undefined?'Stock: confirm availability': 'Stock: '+v.stockOnHand,v.price===null||v.price===undefined?'Price: enquire':'Price: '+money(v.price),v.sizes?.length?'Sizes: '+v.sizes.join(', '):'Sizes: enquire'].join(' · ');};selector.addEventListener('change',change);change();}$$('.thumb-btn',root).forEach(b=>b.onclick=()=>{const i=+b.dataset.thumb;if(p.variants.length){const selector=$('#fabricColor',root);const index=p.variants.findIndex(v=>v.image===imgs[i]);if(index>=0){selector.value=String(index);selector.dispatchEvent(new Event('change'));}}$('#mainImage').src=imgs[i];$$('.thumb-btn',root).forEach(x=>x.classList.remove('active'));b.classList.add('active')});App.fillAccessorySections();const rel=$("#relatedProducts");if(rel)rel.innerHTML=App.products.filter(x=>x.id!==p.id&&x.category===p.category).slice(0,4).map(App.card).join('')||'<div class="empty">No related products.</div>'}},
fillAccessorySections(){const acc=App.products.filter(p=>/accessor|shoe|watch|belt|cap|cuff|sun|perfume|ring|sandals/i.test(`${p.category} ${p.name} ${p.tags}`));const by=t=>acc.filter(p=>JSON.stringify(p).toLowerCase().includes(t)).slice(0,4);const fill=(id,rows)=>{const el=$(id);if(el)el.innerHTML=rows.length?rows.map(App.card).join(''):'<div class="empty">Coming soon.</div>'};fill('#recommendedProducts',acc.slice(0,8));fill('#shoeRecommendations',[...by('shoe'),...by('sandals')].slice(0,4));fill('#watchRecommendations',by('watch'));fill('#cufflinkRecommendations',by('cuff'));fill('#capRecommendations',by('cap'));fill('#glassRecommendations',by('sunglass'));fill('#beltRecommendations',by('belt'));fill('#perfumeRecommendations',by('perfume'))},
builder:{init(){if(!$('#mainOutfitGrid'))return;const outfits=App.products.filter(p=>/senator|agbada|kaftan|fabric|wear/i.test(`${p.category} ${p.productType} ${p.tags}`)).slice(0,8);const fill=(id,rows)=>{const el=$(id);if(el)el.innerHTML=rows.length?rows.map(App.card).join(''):'<div class="empty">Coming soon.</div>'};fill('#mainOutfitGrid',outfits.length?outfits:App.products.slice(0,8));App.fillAccessorySections();fill('#builderShoes',[...App.products.filter(p=>/shoe|sandals/i.test(JSON.stringify(p))).slice(0,4)]);fill('#builderWatches',App.products.filter(p=>/watch/i.test(JSON.stringify(p))).slice(0,4));fill('#builderCufflinks',App.products.filter(p=>/cuff/i.test(JSON.stringify(p))).slice(0,4));fill('#builderGlasses',App.products.filter(p=>/sunglass/i.test(JSON.stringify(p))).slice(0,4));fill('#builderCaps',App.products.filter(p=>/cap/i.test(JSON.stringify(p))).slice(0,4));fill('#builderBelts',App.products.filter(p=>/belt/i.test(JSON.stringify(p))).slice(0,4));fill('#builderPerfumes',App.products.filter(p=>/perfume/i.test(JSON.stringify(p))).slice(0,4))}},
wishlist:{list(){return store.get(K.wishlist,[])},toggle(id){const l=App.wishlist.list();store.set(K.wishlist,l.includes(id)?l.filter(x=>x!==id):[...l,id]);toast(l.includes(id)?'Removed from saved items.':'Saved to wishlist.')}},
cart:{validationError(){
 const rows=App.cart.list(), totals=new Map();
 for(const item of rows){
  if(item.sampleListing===true)return 'Remove sample preview items before placing an order.';
  const p=App.products.find(p=>String(p.id)===String(item.productId||item.sourceProductId||item.id));
  if(!p||p.raw?.sampleListing||String(p.status).toLowerCase()!=='published'||!Number.isSafeInteger(item.qty)||item.qty<1)return 'An item changed availability. Refresh your bag before checkout.';
  const variants=p.variants||[];
  const v=variants.length?variants.find(v=>item.variantId?v.id===item.variantId:v.color===item.variantColor):null;
  if(App.isExplicitEnquiry(p))return 'This design or material is enquiry-only. Remove it from your bag and contact Timzy.';
  if(variants.length&&!v)return 'Choose a valid color before checkout.';
  const price=v?v.price:p.price, stock=v?v.stockOnHand:p.stockOnHand;
  const sizes=v?(v.sizes||[]):Array.isArray(p.sizes)?p.sizes:String(p.sizes||'').split(',').map(s=>s.trim());
  if(v&&(!sizes.length||!sizes.includes(item.size)))return 'The selected size or selling unit changed. Refresh your bag.';
  if(price==null||!Number.isFinite(Number(price))||Number(price)<=0||Number(price)!==Number(item.price))return 'An item changed price. Refresh your bag before checkout.';
  const key=p.id+'::'+(v?.id||v?.color||'');
  totals.set(key,(totals.get(key)||0)+item.qty);
  if(v&&(stock==null||!Number.isSafeInteger(stock))||stock!=null&&(!Number.isSafeInteger(stock)||totals.get(key)>stock))return 'An item changed stock. Refresh your bag before checkout.';
 }
 return '';
},list(){const rows=store.get(K.cart,[]);if(!Array.isArray(rows))return [];return rows.filter(x=>x&&typeof x==='object'&&(typeof x.id==='string'||typeof x.id==='number')&&Number.isSafeInteger(x.qty)&&x.qty>0&&Number.isFinite(Number(x.price))&&Number(x.price)>0).map(x=>({...x,price:Number(x.price),stockLimit:Number.isSafeInteger(x.stockLimit)&&x.stockLimit>0?x.stockLimit:null}))},save(x){store.set(K.cart,x);App.cart.render();App.checkout.summaryRender()},add(id){const p=App.products.find(x=>String(x.id)===String(id));if(!p)return toast('Product not found.');if(App.isExplicitEnquiry(p))return toast('This item is enquiry-only. Contact Timzy for details.');if(String(p.status).toLowerCase()==='out of stock')return toast('This product is sold out.');const v=p.variants.length?p.variants[Number($('#fabricColor')?.value||0)]:null;if(p.variants.length&&!$('#fabricColor'))return toast('Choose a color on the product page before adding to bag.');if(p.variants.length&&!v)return toast('Select a valid color.');if(v&&(v.price==null||!Number.isFinite(Number(v.price))||Number(v.price)<=0||v.stockOnHand==null||!Number.isSafeInteger(Number(v.stockOnHand))||Number(v.stockOnHand)<=0))return toast('This color is not available for purchase yet.');if(!v&&p.stockOnHand===0)return toast("This product is sold out.");if(!v&&(!Number.isFinite(Number(p.price))||Number(p.price)<=0))return toast('Price is not confirmed.');const itemId=v?p.id+'::'+v.color:p.id;const c=App.cart.list(),ex=c.find(x=>String(x.id)===String(itemId));if(!v&&ex&&Number.isSafeInteger(p.stockOnHand)&&ex.qty>=p.stockOnHand)return toast('Only '+p.stockOnHand+' units are available.');if(v&&ex&&ex.qty>=Number(v.stockOnHand))return toast('Only '+v.stockOnHand+' units are available.');if(ex)ex.qty+=1;else c.push({id:itemId,productId:p.id,variantColor:v?.color||null,name:p.name+(v?' — '+v.color:''),category:p.category,price:v?Number(v.price):p.price,image:v?.image||App.image(p),stockLimit:v?Number(v.stockOnHand):p.stockOnHand,sampleListing:p.raw?.sampleListing===true,qty:1});App.cart.save(c);toast(`${p.name} added to cart.`)},remove(id){App.cart.save(App.cart.list().filter(x=>String(x.id)!==String(id)))},qty(id,d){App.cart.save(App.cart.list().map(x=>String(x.id)===String(id)?{...x,qty:Math.min(x.stockLimit??Infinity,Math.max(1,x.qty+d))}:x))},total(){return App.cart.list().reduce((s,x)=>s+num(x.price)*x.qty,0)},count(){return App.cart.list().reduce((s,x)=>s+x.qty,0)},mount(){if($('.cart-drawer'))return;document.body.insertAdjacentHTML('beforeend',`<dialog class="cart-drawer" id="cartDrawer" role="dialog" aria-modal="true" aria-labelledby="cartTitle" aria-hidden="true" inert><div class="cart-head"><div><span class="eyebrow">Shopping Bag</span><h3 id="cartTitle">Your Look</h3></div><button class="btn btn-small" type="button" data-cart-close autofocus>Close</button></div><div class="cart-items" id="cartItems"></div><div class="cart-footer"><div class="order-line"><b>Total</b><b class="price" id="cartTotal">₦0</b></div><a class="btn btn-primary btn-block" id="cartCheckout" href="checkout.html">Proceed to Checkout</a><button class="btn btn-outline btn-block" type="button" id="cartWhatsApp">Send to WhatsApp</button><a class="btn btn-primary btn-block" id="cartBrowse" href="shop.html" hidden>Browse collection</a></div></dialog>`);$$('[data-open-bag],.floating-bag,.cart-fab').forEach(button=>{button.setAttribute('aria-controls','cartDrawer');button.setAttribute('aria-expanded','false');});document.addEventListener('click',e=>{const opener=e.target.closest('[data-open-bag],.floating-bag,.cart-fab');if(opener)App.cart.open(opener);if(e.target.closest('[data-cart-close]'))App.cart.close();const m=e.target.closest('[data-cart-minus]');if(m)App.cart.qty(m.dataset.cartMinus,-1);const p=e.target.closest('[data-cart-plus]');if(p)App.cart.qty(p.dataset.cartPlus,1);const r=e.target.closest('[data-cart-remove]');if(r)App.cart.remove(r.dataset.cartRemove)});$('#cartWhatsApp')?.addEventListener('click',App.whatsapp.sendBag);
$('#cartDrawer')?.addEventListener('cancel',e=>{e.preventDefault();App.cart.close();});
document.addEventListener('keydown',e=>{
 const drawer=$('#cartDrawer'); if(!drawer?.classList.contains('open'))return;
 if(e.key==='Escape'){e.preventDefault();App.cart.close();return;}
 if(e.key!=='Tab')return;
 const targets=$$('button:not([disabled]),a[href],input:not([disabled]),[tabindex="0"]',drawer).filter(el=>!el.hidden&&el.getClientRects().length);
 if(!targets.length)return;
 const first=targets[0],last=targets[targets.length-1],active=document.activeElement;
 if(e.shiftKey&&(active===first||!drawer.contains(active))){e.preventDefault();last.focus();}
 else if(!e.shiftKey&&(active===last||!drawer.contains(active))){e.preventDefault();first.focus();}
});
},open(trigger=document.activeElement){
 const drawer=$('#cartDrawer');if(!drawer||drawer.classList.contains('open'))return;
 App.cart._returnFocus=trigger;
 drawer.inert=false;drawer.removeAttribute('inert');drawer.setAttribute('aria-hidden','false');drawer.classList.add('open');
 if(typeof drawer.showModal==='function'){
   // Native top-layer modal makes the background inert and focuses autofocus.
   drawer.showModal();
 }else{
   drawer.setAttribute('open','');
   App.cart._inertBackground=$$('body > header,body > main,body > footer,body > .floating-whatsapp,body > .showcase-skip-link').filter(el=>!el.inert);
   App.cart._inertBackground.forEach(el=>{el.inert=true;});
 }
 $$('[data-open-bag],.floating-bag,.cart-fab').forEach(button=>button.setAttribute('aria-expanded','true'));
 $('[data-cart-close]',drawer)?.focus({preventScroll:true});
 requestAnimationFrame(()=>{if(drawer.classList.contains('open')&&(!drawer.contains(document.activeElement)||document.activeElement===drawer))$('[data-cart-close]',drawer)?.focus({preventScroll:true});});
},close(){
 const drawer=$('#cartDrawer');if(!drawer||!drawer.classList.contains('open'))return;
 drawer.classList.remove('open');
 if(typeof drawer.close==='function'&&drawer.open)drawer.close();else drawer.removeAttribute('open');
 (App.cart._inertBackground||[]).forEach(el=>{el.inert=false;});
 App.cart._inertBackground=[];
 $$('[data-open-bag],.floating-bag,.cart-fab').forEach(button=>button.setAttribute('aria-expanded','false'));
 drawer.inert=true;drawer.setAttribute('aria-hidden','true');
 (App.cart._returnFocus?.isConnected?App.cart._returnFocus:$('[data-open-bag]'))?.focus({preventScroll:true});
},render(){const count=App.cart.count();['#bagCount','#cartCount'].forEach(s=>{const e=$(s);if(e)e.textContent=count});const total=$('#cartTotal');if(total)total.textContent=money(App.cart.total());const el=$('#cartItems');if(!el)return;const c=App.cart.list();
for(const id of ['cartCheckout','cartWhatsApp']){const el=$('#'+id);if(el)el.hidden=!c.length;}
if($('#cartBrowse'))$('#cartBrowse').hidden=!!c.length;
const focused=document.activeElement?.closest?.('[data-cart-minus],[data-cart-plus],[data-cart-remove]');
const action=focused&&['data-cart-minus','data-cart-plus','data-cart-remove'].find(a=>focused.hasAttribute(a));
const oldId=action&&focused.getAttribute(action);el.innerHTML=c.length?c.map(x=>`<div class="cart-item"><img src="${esc(x.image)}" onerror="this.onerror=null;this.src='assets/img/product-photo-unavailable.svg';this.alt='Product photo unavailable'" alt="${esc(x.name)}"><div><b>${esc(x.name)}</b><small>${esc(x.category)} • ${money(x.price)}</small><div class="qty"><button type="button" data-cart-minus="${esc(x.id)}" aria-label="Decrease quantity of ${esc(x.name)}">−</button><span>${x.qty}</span><button type="button" data-cart-plus="${esc(x.id)}" aria-label="Increase quantity of ${esc(x.name)}">+</button></div></div><button type="button" class="btn btn-small" data-cart-remove="${esc(x.id)}" aria-label="Remove ${esc(x.name)} from bag">×</button></div>`).join(''):'<div class="empty">Your bag is empty.</div>';
if(action){const replacement=$$('['+action+']',el).find(b=>b.getAttribute(action)===oldId);(replacement||$('[data-cart-close]'))?.focus({preventScroll:true});}
$$('[data-open-bag]').forEach(button=>button.setAttribute('aria-label','Open shopping bag, '+count+' '+(count===1?'item':'items')));
}},
checkout:{
init(){
  const f=$('#checkoutForm');
  if(!f)return;
  App.checkout.summaryRender();
  App.checkout.bindCheckoutUI();

  let submitting = false;
  f.addEventListener('submit',async e=>{
    e.preventDefault();
    if (submitting) return;
    submitting = true;
    const button = f.querySelector('[type="submit"]');
    if (button) button.disabled = true;
    try {
    await App.loadProducts({forceFresh:true});
    const d=Object.fromEntries(new FormData(f).entries());
    if(!App.cart.list().length)return toast('Your bag is empty.');
    const problem=App.cart.validationError();
    if(problem)return toast(problem);
    if(!d.name?.trim()||!d.phone?.trim())return toast('Name and phone are required.');
    if(d.delivery==='Home Delivery'&&!d.address?.trim())return toast('Enter your delivery address.');
    if(d.measurement==='Request Measurement Visit'&&!d.visit_address?.trim())return toast('Enter your visit address.');
    if(d.delivery==='Pickup'&&d.payment==='Pay on Delivery'||d.delivery==='Home Delivery'&&d.payment==='Pay on Pickup')return toast('Choose a payment method that matches your delivery option.');
    App.whatsapp.send(App.checkout.message(d));
    toast('Send the WhatsApp message to submit your order.');
    } catch {
      toast('Unable to prepare your order. Please try again.');
    } finally {
      submitting = false;
      if (button) button.disabled = false;
    }
  });

  $('#clearCartBtn')?.addEventListener('click',()=>{
    if(!App.cart.list().length||!confirm('Remove all products from your bag?'))return;
    App.cart.save([]);
    App.checkout.summaryRender();
  });
},

fabricOnly(){
  const rows=App.cart.list();
  return rows.length>0&&rows.every(item=>{
    const p=App.products.find(p=>String(p.id)===String(item.productId||item.sourceProductId||item.id));
    return !!p&&/^(fabrics?|materials?)$/i.test(String(p.category||''))&&!p.measurementRequired&&!/custom sewing/i.test(String(p.productType||''));
  });
},
syncMeasurementSection(){
  const section=$('#measurements');if(!section)return;
  const skip=!App.cart.list().length||App.checkout.fabricOnly();
  section.hidden=skip;
  const step=$('#measurementStep');if(step)step.hidden=skip;
  $$('input[name="measurement"]',section).forEach(x=>x.disabled=skip);
  const selected=$('input[name="measurement"]:checked',section)?.value||'Manual Measurement';
  $$('[data-measurement-box]',section).forEach(box=>{
    box.hidden=skip||box.dataset.measurementBox!==selected;
    $$('input,textarea,select',box).forEach(field=>{field.disabled=box.hidden;});
  });
  const visitAddress=$('[name="visit_address"]',section);
  if(visitAddress)visitAddress.required=!skip&&selected==='Request Measurement Visit';
},
bindCheckoutUI(){
  const sync=()=>{
    const delivery=$('input[name="delivery"]:checked')?.value || 'Home Delivery';
    const toggle = (box, hidden) => {
      box.hidden = hidden;
      box.querySelectorAll('input,textarea,select').forEach(field => { field.disabled = hidden; });
    };
    $$('[data-delivery-box]').forEach(x=>toggle(x,x.dataset.deliveryBox!==delivery));
    const address = $('[name="address"]');
    if (address) address.required = delivery === 'Home Delivery';

    App.checkout.syncMeasurementSection();

    $$('input[name="payment"]').forEach(input=>{
      const disabled=(delivery==='Pickup'&&input.value==='Pay on Delivery')||(delivery==='Home Delivery'&&input.value==='Pay on Pickup');
      if(disabled&&input.checked)$('input[name="payment"][value="Bank Transfer — Confirm Details"]').checked=true;
      input.disabled=disabled;
      input.closest('label')?.classList.toggle('choice-unavailable',disabled);
    });
    const payment=$('input[name="payment"]:checked')?.value || 'Pay Now';
    $$('[data-payment-box]').forEach(x=>x.hidden=x.dataset.paymentBox!==payment);
  };

  $$('input[name="delivery"],input[name="measurement"],input[name="payment"]').forEach(x=>x.addEventListener('change',sync));
  sync();

  $('#copyAccountBtn')?.addEventListener('click',async()=>{
    const number=$('#accountNumber')?.textContent?.trim() || '';
    if(!number || !navigator.clipboard?.writeText) return toast('Copy the displayed account number manually.');
    try { await navigator.clipboard.writeText(number); toast('Account number copied.'); }
    catch { toast('Could not copy. Select and copy the account number manually.'); }
  });
},

summaryRender(){
  const el=$('#checkoutItems');
  if(!el)return;
  const c=App.cart.list();
  const empty=$('#checkoutEmpty'),layout=$('#checkoutLayout'),steps=$('.checkout-steps');
  if(empty)empty.hidden=!!c.length;
  if(layout)layout.hidden=!c.length;
  if(steps)steps.hidden=!c.length;
  el.innerHTML=c.length?c.map(x=>`<div class="order-line"><span>${esc(x.name)} × ${x.qty}${x.sampleListing?' (reference preview)':''}</span><b>${money(num(x.price)*x.qty)}</b></div>`).join(''):'<p class="notice">Your bag is empty.</p>';
  if(c.some(x=>x.sampleListing))el.insertAdjacentHTML('afterbegin','<p class="notice" role="note">Reference previews cannot be submitted as real orders. Remove them to place an order.</p>');
  const t=$('#checkoutTotal');
  if(t)t.textContent=money(App.cart.total());
  App.checkout.syncMeasurementSection();
},

message(d){
  const measurementLines=[
    ['Neck',d.m_neck],['Shoulder',d.m_shoulder],['Chest',d.m_chest],['Sleeve',d.m_sleeve],
    ['Wrist',d.m_wrist],['Top Length',d.m_top_length],['Waist',d.m_waist],['Hip',d.m_hip],
    ['Thigh',d.m_thigh],['Trouser Length',d.m_trouser_length],['Ankle',d.m_ankle],['Height',d.m_height]
  ].filter(x=>x[1]).map(x=>`${x[0]}: ${x[1]}`).join('\\n');

  return`New Timzy Fashion Order

Customer: ${d.name}
Phone: ${d.phone}
Email: ${d.email||'N/A'}
City: ${d.city||'N/A'}

Items:
${App.cart.list().map(x=>`- ${x.name} x${x.qty} = ${money(num(x.price)*x.qty)}`).join('\\n')}

Total: ${money(App.cart.total())}

Delivery Method: ${d.delivery||'N/A'}
Delivery Address: ${d.address||'N/A'}
Landmark: ${d.landmark||'N/A'}

Measurement Option: ${d.measurement||'N/A'}
${measurementLines ? `Measurements:\\n${measurementLines}` : ''}
Visit Date: ${d.visit_date||'N/A'}
Visit Time: ${d.visit_time||'N/A'}
Visit Address: ${d.visit_address||'N/A'}

Payment: ${d.payment||'N/A'}
Special Notes: ${d.notes||'N/A'}

Order Ref: TF-${Date.now().toString().slice(-7)}`;
}},contact:{init(){const f=$('#contactForm');if(!f)return;f.addEventListener('submit',e=>{e.preventDefault();const d=Object.fromEntries(new FormData(f).entries());if(!d.name||!d.phone||!d.message)return toast('Please complete the required fields.');App.whatsapp.send(`Timzy Fashion Enquiry\n\nName: ${d.name}\nPhone: ${d.phone}\nEmail: ${d.email||'N/A'}\nEnquiry: ${d.type||'General Enquiry'}\n\nMessage:\n${d.message}`);toast('Opening WhatsApp.');})}},
videoViewer:{
init(){
  if(App._videoViewerBound)return;
  App._videoViewerBound=true;

  document.addEventListener('click',e=>{
    const trigger=e.target.closest('[data-product-video]');
    if(trigger){
      e.preventDefault();
      App.videoViewer.open(trigger.dataset.productVideo,trigger.dataset.productVideoTitle||'Timzy Fashion');
      return;
    }
    if(e.target.closest('[data-video-close]')||e.target.classList.contains('video-modal')){
      App.videoViewer.close();
      return;
    }
    if(e.target.closest('[data-video-maximize]')){
      App.videoViewer.toggleMaximize();
      return;
    }
  });

  document.addEventListener('keydown',e=>{
    if(e.key==='Escape')App.videoViewer.close();
  });
},

embedUrl(url){
  try{
    const parsed=new URL(url,location.href);
    if(!/instagram\.com$/i.test(parsed.hostname.replace(/^www\./,'')))return '';
    const parts=parsed.pathname.split('/').filter(Boolean);
    if(!['p','reel','tv'].includes(parts[0])||!parts[1])return '';
    return `https://www.instagram.com/${parts[0]}/${parts[1]}/embed/captioned/`;
  }catch{
    return '';
  }
},

open(url,title){
  const embed=App.videoViewer.embedUrl(url);
  if(!embed){
    toast('This product video link is not available yet.');
    return;
  }

  App.videoViewer.close();

  document.body.insertAdjacentHTML('beforeend',`
    <div class="video-modal" id="productVideoModal" role="dialog" aria-modal="true" aria-label="${esc(title)} video">
      <div class="video-modal-card">
        <div class="video-modal-head">
          <div>
            <span class="eyebrow">Timzy In Motion</span>
            <h3>${esc(title)}</h3>
          </div>
          <div class="video-modal-actions">
            <button class="video-modal-control" type="button" data-video-maximize aria-label="Maximize video">⛶</button>
            <button class="video-modal-control" type="button" data-video-close aria-label="Close video">×</button>
          </div>
        </div>

        <div class="instagram-frame-wrap">
          <iframe
            src="${esc(embed)}"
            title="${esc(title)} Instagram video"
            loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowfullscreen>
          </iframe>
        </div>

        <div class="video-modal-footer">
          <p>Enjoying the look? Kindly like the post and follow our Instagram page for more Timzy styles.</p>
          <a href="${esc(url)}" target="_blank" rel="noopener" class="btn btn-outline btn-small">Open on Instagram</a>
        </div>
      </div>
    </div>
  `);

  document.body.classList.add('modal-open');
  setTimeout(()=>$('#productVideoModal')?.classList.add('is-visible'),10);
},

toggleMaximize(){
  const modal=$('#productVideoModal');
  if(!modal)return;
  modal.classList.toggle('is-maximized');
  const button=$('[data-video-maximize]',modal);
  if(button)button.textContent=modal.classList.contains('is-maximized')?'↙':'⛶';
},

close(){
  const modal=$('#productVideoModal');
  if(!modal)return;
  modal.classList.remove('is-visible');
  document.body.classList.remove('modal-open');
  setTimeout(()=>modal.remove(),180);
}},
whatsapp:{number(){return String(C().whatsapp).replace(/[^0-9]/g,'')},send(m){window.open(`https://wa.me/${App.whatsapp.number()}?text=${encodeURIComponent(m)}`,'_blank','noopener')},async sendBag(){if(App.cart.list().length)await App.loadProducts({forceFresh:true});const c=App.cart.list();const problem=App.cart.validationError();if(problem)return toast(problem);App.whatsapp.send(c.length?`Hi Timzy Fashion, I want to order:\n\n${c.map(x=>`- ${x.name} x${x.qty}`).join('\n')}\n\nTotal: ${money(App.cart.total())}`:'Hi Timzy Fashion, I want to make an enquiry.')}}};
document.addEventListener('DOMContentLoaded',App.init);window.Timzy=App;
})();


