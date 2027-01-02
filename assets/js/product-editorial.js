/* Fabric editorial detail. Only uses merchant records; no generated stock,
 * prices, colours or swatches. WhatsApp opens a reviewed enquiry, never a send. */
(function(root){
  'use strict';
  const isMaterial=p=>/^(fabrics?|materials?)$/i.test(String(p?.category||''));
  const isReference=p=>p?.badge==='Reference image · enquiry only';
  const clean=value=>String(value??'').trim();
  const positivePrice=value=>value!=null&&clean(value)!==''&&Number.isFinite(Number(value))&&Number(value)>0;
  const safeQuantity=value=>Number.isSafeInteger(Number(value))&&Number(value)>0&&Number(value)<=100000;
  const units=value=>(Array.isArray(value)?value:clean(value).split(',')).map(clean).filter(Boolean);
  const unitName=value=>clean(value).replace(/^(?:price\s+)?per\s+/i,'');
  const explicitUnit=value=>/^(yards?|metres?|meters?|m|pieces?|pc|pcs|rolls?|sets?|units?|each|yd|yds)$/i.test(unitName(value));
  const singularUnit=value=>({yards:'yard',metres:'metre',meters:'meter',pieces:'piece',rolls:'roll',sets:'set',units:'unit',yd:'yard',yds:'yard',pc:'piece',pcs:'piece',m:'metre',each:'piece'})[unitName(value).toLowerCase()]||unitName(value).toLowerCase();
  function selection(p,index){
    const variants=Array.isArray(p?.variants)?p.variants:[];
    const v=variants[Number(index)];
    const invalidVariant=variants.length&&!v;
    const choices=invalidVariant?[]:units(v?v.sizes:p?.sizes).filter(explicitUnit);
    return {variant:v||null,color:invalidVariant?'':clean(v?v.color:p?.color),price:invalidVariant?null:v?v.price:p?.price,stock:invalidVariant?null:v?v.stockOnHand:p?.stockOnHand,units:choices};
  }
  function priceLabel(p,selected,unit,currency='₦'){
    const price=selected.price;
    if(!positivePrice(price))return 'Enquire for price';
    const chosen=selected.units.find(u=>u===unit)||(selected.units.length===1?selected.units[0]:'');
    const amount=currency+Number(price).toLocaleString('en-NG');
    const suffix=chosen?' / '+singularUnit(chosen):selected.units.length?' / selected unit':' · confirm selling unit';
    return (isReference(p)?'Listed quote: ':'')+amount+suffix;
  }
  function stockLabel(p,selected){
    if(isReference(p))return 'Confirm sample and availability';
    if(clean(p.status).toLowerCase()==='out of stock')return 'Out of stock · ask about restock';
    if(Number.isSafeInteger(selected.stock)){
      return selected.stock>0?'In stock · '+selected.stock+' units recorded':'Out of stock · ask about restock';
    }
    return 'Availability to be confirmed';
  }
  function enquiryMessage(p,selected,unit,quantity,intent){
    const askingForSwatch=intent==='swatch';
    const unitLabel=selected.units.find(u=>u===unit)||(selected.units.length===1?selected.units[0]:'');
    const length=safeQuantity(quantity)?quantity+' '+(unitLabel||'selling units (please confirm)'):'Please advise';
    return [
      'Hi Timzy Fashion, I would like to '+(askingForSwatch?'ask about a fabric sample / swatch.':'enquire about a fabric.'),
      'Material: '+p.name,
      'Reference / colour: '+(selected.color||'Please advise'),
      'Desired fabric quantity: '+length,
      'Selling unit: '+(unitLabel||'Please confirm'),
      isReference(p)?'I understand these are reference photographs, not a confirmed stocked sample.':'Please confirm the actual fabric and shade.',
      askingForSwatch?'Please confirm whether a sample swatch is available, any cost, and collection or delivery arrangements.':'Please confirm the exact sample, total quote, available quantity and delivery / collection options.',
      'This is an enquiry only, not an order or reservation.'
    ].join('\n');
  }

  const api={selection,priceLabel,stockLabel,enquiryMessage,singularUnit,safeQuantity,explicitUnit};
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(!root?.document?.body.classList.contains('page-product')||!root.Timzy)return;
  root.TimzyEditorial=api;
  const app=root.Timzy, doc=root.document;
  const el=(tag,cls,text)=>{const node=doc.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
    const sameOriginAsset=/^assets\//;
  const safeImage=value=>/^https:\/\//i.test(clean(value))||sameOriginAsset.test(clean(value));
  const getIndex=()=>Number(doc.querySelector('#fabricColor')?.value??0);

  function addSwatches(p,detail){
    const color=detail.querySelector('#fabricColor');
    if(!color||!p.variants?.length)return;
    const variants=detail.querySelector('.fabric-variants');
    const designVariety=/\bisi[ -]?agu\b|\bishagu\b|\blining\b/i.test([p.name,p.fabricType].join(' '));
    if (isReference(p)||designVariety) { const label=variants?.querySelector('label[for="fabricColor"]'); if(label)label.textContent=designVariety?(isReference(p)?'Variety references':'Choose variety'):'Colour references'; }
    const box=el('div','editorial-swatches');
    box.setAttribute('role','group');
    box.setAttribute('aria-label',designVariety?(isReference(p)?'Choose variety reference':'Choose variety'):(isReference(p)?'Choose colour reference':'Choose colour'));
    p.variants.forEach((v,i)=>{
      const button=el('button','editorial-swatch');
      button.type='button';
      button.dataset.variantIndex=String(i);
      button.setAttribute('aria-pressed','false');
      const name=clean(v.color)||'Colour '+(i+1);
      button.setAttribute('aria-label',name);
      if(safeImage(v.image)&&!/product-photo-unavailable\.svg|sample-photo-pending\.svg/i.test(v.image)){
        const actual=el('img','editorial-swatch-image');
        actual.src=v.image;
        actual.alt='';
        actual.loading='lazy';
        actual.addEventListener('error',()=>{actual.remove();button.classList.add('editorial-swatch-text');},{once:true});
        button.append(actual);
      } else button.classList.add('editorial-swatch-text');
      button.append(el('span','editorial-swatch-name',name));
      button.addEventListener('click',()=>{
        color.value=String(i);
        color.dispatchEvent(new Event('change',{bubbles:true}));
      });
      box.append(button);
    });
    color.after(box);
    const info=variants?.querySelector('#fabricVariantInfo');
    if(info)info.setAttribute('aria-live','polite');
    const update=()=>{
      const selected=getIndex();
      box.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.variantIndex)===selected)));
    };
    color.addEventListener('change',update);
    update();
  }

  function addEnquiry(p,detail){
    const existing=detail.querySelector('.product-purchase[aria-label="Product enquiry"]');
    const buy=detail.querySelector('#productPurchaseForm');
    const section=el('section','product-purchase editorial-enquiry');
    section.setAttribute('aria-label','Product enquiry');
    section.innerHTML='<h2>Talk to the fabric studio</h2><p class="editorial-enquiry-copy">Ask us about your selected shade, a sample or an exact quote. Review your message in WhatsApp before sending.</p><form id="fabricEnquiryForm"><div class="editorial-enquiry-inputs"><label for="enquiryUnit">Selling unit<select id="enquiryUnit" name="unit" class="field"></select></label><label for="enquiryQuantity">Desired quantity (optional)<input id="enquiryQuantity" name="quantity" class="field" type="number" inputmode="numeric" min="1" max="100000" step="1" placeholder="e.g. 3"></label></div><p class="editorial-enquiry-selection" id="enquirySelection" role="status"></p><div class="editorial-enquiry-actions"><button class="btn btn-primary" id="materialEnquiryBtn" type="submit">Enquire on WhatsApp</button><button class="btn btn-outline" id="requestFabricSwatch" type="button">Request a swatch</button></div><p class="editorial-enquiry-note">A swatch request checks availability and any charge; it does not order a sample, reserve stock or confirm delivery.</p><p class="product-purchase-status" id="fabricEnquiryStatus" role="status" aria-live="polite"></p></form>';
    if(existing) existing.replaceWith(section);
    else if(buy) buy.after(section);
    else detail.append(section);
    const form=section.querySelector('form'), unit=form.elements.unit, quantity=form.elements.quantity;
    const color=detail.querySelector('#fabricColor'), purchaseUnit=buy?.elements.selectedSize;
    function sync(variantChanged){
      const state=selection(p,getIndex()),old=unit.value;
      unit.replaceChildren();
      const placeholder=el('option','',state.units.length?'Choose a unit':'Confirm with Timzy');placeholder.value='';unit.append(placeholder);
      for(const value of state.units){const choice=el('option','',value);choice.value=value;unit.append(choice);}
      const fromPurchase=purchaseUnit?.value;
      unit.value=state.units.includes(fromPurchase)?fromPurchase:state.units.includes(old)?old:state.units.length===1?state.units[0]:'';
      if(variantChanged)quantity.value='';
      section.querySelector('#enquirySelection').textContent='Selected: '+(state.color||'Confirm shade with Timzy');
    }
    color?.addEventListener('change',()=>sync(true));
    purchaseUnit?.addEventListener('change',()=>sync(false));
    sync(false);
    function open(intent){
      if(quantity.value!==''&&!safeQuantity(quantity.value)){
        quantity.reportValidity();return;
      }
      app.whatsapp.send(enquiryMessage(p,selection(p,getIndex()),unit.value,quantity.value,intent));
      section.querySelector('#fabricEnquiryStatus').textContent='Review the prepared message in WhatsApp and send it when ready. No order has been placed.';
    }
    form.addEventListener('submit',event=>{event.preventDefault();open('quote');});
    section.querySelector('#requestFabricSwatch').addEventListener('click',()=>open('swatch'));
  }

  function enhance(p){
    const area=doc.querySelector('#productDetails'), detail=area?.querySelector('.detail-card');
    const image=area?.querySelector('#mainImage');if(!detail||!image||!p)return;
    if(!isMaterial(p))return;
    doc.body.classList.add('fabric-editorial-page');
    // Keep the supplied image's provenance adjacent to the active view.
    // The shared photo policy blocks zoom on these known prepared shades.
    if(!app.isExplicitEnquiry(p)&&!p.raw?.sampleListing){
      const prepared=el('p','reference-photo-caption editorial-shade-caption','Prepared shade reference only. Confirm the actual colour and fabric sample with Timzy.');
      prepared.setAttribute('role','note');prepared.hidden=true;
      image.closest('.gallery-main')?.after(prepared);
      const refreshPhoto=()=>{prepared.hidden=root.TimzyPhotoPolicy?.photoKind(p,image.getAttribute('src')||image.src)!=='prepared-shade';};
      new MutationObserver(refreshPhoto).observe(image,{attributes:true,attributeFilter:['src']});
      refreshPhoto();
    }
    const badge=detail.querySelector('.eyebrow');
    if(badge&&!app.isExplicitEnquiry(p)&&!p.raw?.sampleListing)badge.textContent='Timzy fabric collection';
    const back=doc.querySelector('.product-return');
    if(back)back.textContent='← All fabrics & materials';
    addSwatches(p,detail);
    const existingList=detail.querySelector('.detail-list');
    const title=detail.querySelector('h1');
    const priceRow=existingList?[...existingList.querySelectorAll('.detail-row')].find(n=>n.firstElementChild?.textContent.trim()==='Price'):null;
    const block=el('div','editorial-price-summary');
    block.setAttribute('aria-live','polite');
    const small=el('span','editorial-price-kicker','Price & availability');
    const value=el('strong','editorial-price-value');
    const stock=el('span','editorial-stock');
    block.append(small,value,stock);
    title?.after(block);
    if(priceRow)priceRow.hidden=true;
    const colour=detail.querySelector('#fabricColor');
    const purchase=detail.querySelector('#productPurchaseForm');
    const sync=()=>{
      const state=selection(p,getIndex());
      const unit=purchase?.elements.selectedSize?.value||detail.querySelector('#enquiryUnit')?.value||'';
      const label=priceLabel(p,state,unit,root.TIMZY_CONFIG?.currency||'₦');
      value.textContent=label;stock.textContent=p.raw?.sampleListing?'Sample preview · not orderable':stockLabel(p,state);
      if(isReference(p)){
        const info=detail.querySelector('#fabricVariantInfo');
        if(info)info.textContent='Reference colour · confirm actual sample, selling unit and quote';
      }
      if(priceRow){const old=priceRow.querySelector('.price');if(old)old.textContent=label;}
    };
    colour?.addEventListener('change',sync);
    purchase?.elements.selectedSize?.addEventListener('change',sync);
    sync();
    if(!p.raw?.sampleListing && ['published','out of stock'].includes(String(p.status).toLowerCase())) {
      addEnquiry(p,detail);
      detail.querySelector('#enquiryUnit')?.addEventListener('change',sync);
    }
    if(p.raw?.sampleListing)return;
    const specs=detail.querySelector('section[aria-label="Fabric details and styling"]');
    if(specs){
      const h=specs.querySelector('h2');if(h)h.textContent='Fabric specifications';
      const eyebrow=specs.querySelector('.eyebrow');if(eyebrow)eyebrow.textContent='Textile notes · provided by Timzy';
    }
  }
  const init=app.product.init.bind(app.product);
  app.product.init=()=>{init();const id=new URLSearchParams(root.location.search).get('id');const p=id?app.products.find(product=>String(product.id)===id):app.products[0];enhance(p);};
})(typeof window==='undefined'?null:window);

