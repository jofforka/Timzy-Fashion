/* Fabric editorial detail. Only uses merchant records; no generated stock,
 * prices, colours or swatches. WhatsApp opens a reviewed enquiry, never a send. */
(function(root){
  'use strict';
  const isMaterial=p=>/^(fabrics?|materials?)$/i.test(String(p?.category||''));
  const isReference=p=>p?.badge==='Reference image · enquiry only';
  const sourced=p=>String(p?.tags||'').split(',').some(t=>t.trim()==='Warehouse sourcing');
  const clean=value=>String(value??'').trim();
  const positivePrice=value=>value!=null&&clean(value)!==''&&Number.isFinite(Number(value))&&Number(value)>0;
  const safeQuantity=value=>Number.isSafeInteger(Number(value))&&Number(value)>0&&Number(value)<=100000;
  const units=value=>(Array.isArray(value)?value:clean(value).split(',')).map(clean).filter(Boolean);
  const unitName=value=>clean(value).replace(/^(?:price\s+)?per\s+/i,'');
  const explicitUnit=value=>/^(yards?|metres?|meters?|m|pieces?|pc|pcs|rolls?|sets?|units?|each|yd|yds)$/i.test(unitName(value));
  const singularUnit=value=>({yards:'yard',metres:'metre',meters:'meter',pieces:'piece',rolls:'roll',sets:'set',units:'unit',yd:'yard',yds:'yard',pc:'piece',pcs:'piece',m:'metre',each:'piece'})[unitName(value).toLowerCase()]||unitName(value).toLowerCase();
  function variantParts(label){
    const parts=clean(label).split(' | ');
    return parts.length===2&&parts[0].trim()&&parts[1].trim()?{variety:parts[0].trim(),shade:parts[1].trim()}:{variety:'',shade:clean(label)};
  }
  function variantGroups(variants){
    const list=(variants||[]).map((v,index)=>({...variantParts(v.color),index}));
    return list.length&&list.every(v=>v.variety)?[...new Set(list.map(v=>v.variety))].map(name=>({name,options:list.filter(v=>v.variety===name)})):[];
  }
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
    if(sourced(p)&&clean(p.status).toLowerCase()!=='out of stock')return 'Available on request · confirm exact sample and quantity';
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
      ...(variantParts(selected.color).variety?['Variety: '+variantParts(selected.color).variety,'Colour: '+variantParts(selected.color).shade]:['Reference / colour: '+(selected.color||'Please advise')]),
      'Desired fabric quantity: '+length,
      'Selling unit: '+(unitLabel||'Please confirm'),
      isReference(p)?'I understand these are reference photographs, not a confirmed stocked sample.':'Please confirm the actual fabric and shade.',
      askingForSwatch?'Please confirm whether a sample swatch is available, any cost, and collection or delivery arrangements.':'Please confirm the exact sample, total quote, available quantity and delivery / collection options.',
      'This is an enquiry only, not an order or reservation.'
    ].join('\n');
  }

  const api={variantParts,variantGroups,selection,priceLabel,stockLabel,enquiryMessage,singularUnit,safeQuantity,explicitUnit};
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
    const groups=variantGroups(p.variants),grouped=groups.length>0;
    const label=variants?.querySelector('label[for="fabricColor"]');
    if (label&&isReference(p))label.textContent='Colour references';
    let groupControl,groupCards;
    if(grouped){
      const title=el('label','','Choose fabric variety');title.htmlFor='fabricVariety';
      groupControl=el('select','field');groupControl.id='fabricVariety';
      groups.forEach(g=>{const option=el('option','',g.name);option.value=g.name;groupControl.append(option);});
      if(label){label.before(title,groupControl);label.textContent='Choose colour';}else color.before(title,groupControl);
      groupCards=el('div','editorial-swatches editorial-variety-cards');groupCards.setAttribute('role','group');groupCards.setAttribute('aria-label','Pictured fabric varieties');
      for(const g of groups){
        const b=el('button','editorial-swatch editorial-variety-card');b.type='button';b.dataset.variety=g.name;b.setAttribute('aria-pressed','false');
        const photo=p.variants[g.options[0].index].image;
        if(safeImage(photo)){const im=el('img','editorial-swatch-image');im.alt='';im.src=photo;im.loading='lazy';b.append(im);}
        b.append(el('span','editorial-swatch-name',g.name));
        b.addEventListener('click',()=>{groupControl.value=g.name;groupControl.dispatchEvent(new Event('change',{bubbles:true}));});
        groupCards.append(b);
      }
      groupControl.after(groupCards);
      groupControl.addEventListener('change',()=>{
        const group=groups.find(g=>g.name===groupControl.value);
        if(group){Array.from(color.options).forEach(o=>{o.disabled=false;o.hidden=false;});color.value=String(group.options[0].index);color.dispatchEvent(new Event('change',{bubbles:true}));}
      });
      Array.from(color.options).forEach((option,i)=>{option.textContent=variantParts(p.variants[i].color).shade;});
    }
    const box=el('div','editorial-swatches');
    box.setAttribute('role','group');
    box.setAttribute('aria-label',isReference(p)?'Choose colour reference':'Choose colour');
    p.variants.forEach((v,i)=>{
      const button=el('button','editorial-swatch');
      button.type='button';
      button.dataset.variantIndex=String(i);
      button.setAttribute('aria-pressed','false');
      const name=(grouped?variantParts(v.color).shade:clean(v.color))||'Colour '+(i+1);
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
      const group=grouped?groups.find(g=>g.options.some(o=>o.index===selected)):null;
      if(group){
        groupControl.value=group.name;
        groupCards.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.variety===group.name)));
        Array.from(color.options).forEach((option,i)=>{const visible=group.options.some(o=>o.index===i);option.hidden=!visible;option.disabled=!visible;});
      }
      box.querySelectorAll('button').forEach(b=>{
        const index=Number(b.dataset.variantIndex);
        b.setAttribute('aria-pressed',String(index===selected));
        b.style.display=group&&!group.options.some(o=>o.index===index)?'none':'';
      });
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
      if(isReference(p)||sourced(p)){
        const info=detail.querySelector('#fabricVariantInfo');
        if(info)info.textContent='Selected variety / shade · confirm actual sample, selling unit and quote';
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


