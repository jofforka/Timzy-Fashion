/* Photo-first tailoring brief. Reference only; never creates a cart or order. */
(function(root){
 'use strict';
 const status=p=>String(p?.status||'').toLowerCase();
 const live=p=>['published','out of stock'].includes(status(p))&&!p?.sampleListing&&!p?.raw?.sampleListing;
 function safePhoto(value,base='https://timzyfashion.store/'){
  try{const url=new URL(String(value||''),base),origin=new URL(base).origin;
   return value&&(url.protocol==='https:'||url.origin===origin&&url.protocol==='http:')&&!url.username&&!url.password?url.href:'';
  }catch{return '';}
 }
 function illustrative(p){return String(p?.badge||'')==='Design concept · enquiry only'||/AI.generated.*concept/i.test(String(p?.raw?.imageSource?.type||p?.imageSource?.type||''));}
 function gallery(p,base){return [...new Set((p?.images||[]).map(v=>safePhoto(v,base)).filter(Boolean))];}
 function designs(rows,base){return rows.filter(p=>live(p)&&/\b(agbada|senator|kaftan|outfits?|ready.made|clothing|shirts?|polo|suits?|traditional wear|native wear|tailoring|garment)\b/i.test([p.category,p.productType,p.name].join(' '))&&!/\b(fabrics?|materials?|shoes?|watch(?:es)?|cufflinks?|perfumes?|belts?|caps?|sunglasses?|accessories)\b/i.test(p.category||'')&&gallery(p,base).length).sort((a,b)=>(status(a)==='out of stock')-(status(b)==='out of stock'));}
 function options(p){
  const agbada=/agbada/i.test(p?.name+' '+p?.productType+' '+p?.category),polo=/polo/i.test(p?.name+' '+p?.productType);
  return [
   [agbada?'Inner tunic neckline':'Neckline / collar',['Match reference',...(polo?['Polo collar','Ask tailor']:['Round neckline','Stand collar','V neckline','Ask tailor'])]],
   [agbada?'Inner tunic cuffs':'Sleeves / cuffs',['Match reference','Plain cuff','Button cuff','Ask tailor']],
   ['Embroidery / detailing',['Match reference','Request minimal detailing','Request prominent detailing','No embroidery requested','Ask tailor']],
   [agbada?'Outer robe length':'Garment length',['Match reference','Request shorter length','Request longer length','Ask tailor']]
  ];
 }
 function materials(rows){return rows.filter(p=>live(p)&&/^(fabrics?|materials?)$/i.test(p.category||''));}
 const wearingConcepts={
  'executive-gold-wristwatch':['Royal Ivory Agbada','royal-ivory'],
  'french-lace-premium-bundle':['Obsidian Agbada','obsidian'],
  'executive-sunglasses':['The Majestic Pearl Agbada','majestic'],
  'brocade-senator-fabric':['Imperial Teal Agbada','teal']
 };
 function wearingConcept(p){
  const item=wearingConcepts[String(p?.id)];
  return item&&live(p)&&status(p)==='published'&&gallery(p).length&&String(p.name)===item[0]&&p.category==='Agbada'?'assets/img/design-studio/'+item[1]+'-wearing-concept.webp':'';
 }
 const api={safePhoto,gallery,designs,options,materials,wearingConcept,illustrative};
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 const doc=root.document,app=root.Timzy,holder=doc.querySelector('#designWorkbench');
 if(!app||!holder)return;
 const params=new URLSearchParams(root.location.search),base=root.location.href;
 // Preserve legacy deep links and previous optional experimental direct-link behaviour.
 const legacy=doc.querySelector('#fabricBriefDisclosure');
 if(params.has('material'))legacy.open=true;
 const preview=doc.querySelector('#senator3dPreview');
 if(preview){
  let loaded=false;
  const openStudio=()=>{if(loaded||!preview.open)return;loaded=true;const img=doc.querySelector('#studioStillImage');if(img?.dataset.src)img.src=img.dataset.src;
   const script=doc.createElement('script');script.type='module';script.src='assets/js/virtual-tailoring-studio.js?v=24';doc.body.append(script);};
  preview.addEventListener('toggle',openStudio);
  if(params.get('studio')==='1'){preview.open=true;openStudio();}
 }
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const add=(parent,...nodes)=>{parent.append(...nodes);return parent;};
 function select(label,id,choices){const n=el('label','design-field',label),s=el('select','field');s.id=id;choices.forEach(([v,t])=>{const o=el('option','',t);o.value=v;s.append(o);});return [add(n,s),s];}
 function button(label,cls,action){const b=el('button',cls,label);b.type='button';b.onclick=action;return b;}
 function detailsLink(p){const a=el('a','design-link','View original product details ↗');a.href=app.url(p);return a;}
 function img(url,alt){const i=el('img');i.alt=alt;i.src=url;i.decoding='async';return i;}
 const original=app.builder.init.bind(app.builder);
 app.builder.init=()=>{
  original();
  const rows=designs(app.products,base),fabrics=materials(app.products);
  holder.replaceChildren();
  if(!rows.length){add(holder,el('p','design-empty','No published garment photos are currently available. We will not substitute a sample or invented image.'),legacy?button('Prepare a fabric brief','btn btn-outline',()=>{legacy.open=true;legacy.scrollIntoView({block:'start'});}):el('span'));return;}
  let selected=rows.find(p=>String(p.id)===params.get('design'))||rows[0],index=0;
  const [styleField,style]=select('Choose a catalogue design','designChoice',rows.map(p=>[String(p.id),p.name+(illustrative(p)?' · illustrative concept':status(p)==='out of stock'?' · remake enquiry':'')]));
  style.value=String(selected.id);holder.append(styleField);
  const work=el('div','design-work'),photoPanel=el('div','design-photo-panel'),brief=el('div','design-brief');add(work,photoPanel,brief);holder.append(work);
  const visual=el('div','design-visual'),caption=el('p','design-caption'),thumbs=el('div','design-thumbs'),concept=el('details','design-concept');add(photoPanel,visual,caption,thumbs,concept);
  const heading=el('h2'),availability=el('p','design-stock'),description=el('p','design-description'),originalLink=el('div'),alter=el('div','design-alter');add(brief,heading,availability,description,originalLink,el('h3','','Requested tailoring details'),el('p','design-note','Match the reference or specify changes. The tailor will confirm construction, pattern and fit; illustrative concepts are not actual garment photographs.'),alter);
  const [fabricField,fabric]=select('Fabric reference (optional)','designFabric',[['','Ask Timzy to recommend'],...fabrics.map(p=>[String(p.id),p.name+(status(p)==='out of stock'?' · availability enquiry':'')])]);
  const [colorField,color]=select('Colour reference','designColor',[['','Ask Timzy to confirm']]);
  const swatch=el('div','design-swatch'),materialNote=el('p','design-note');
  add(brief,el('h3','','Material & colour'),fabricField,colorField,swatch,materialNote);
  const notesField=el('label','design-field','Additional sewing notes (optional)'),notes=el('textarea','field');notes.id='designNotes';notes.rows=2;notes.maxLength=400;notes.placeholder='e.g. keep the embroidery subtle';add(notesField,notes);brief.append(notesField);
  add(brief,el('p','design-note','Ask your tailor to confirm the hidden construction, ease, fabric quantity and measurements. Photos and colour references do not guarantee fit or availability.'));
  const response=el('p','design-note');response.setAttribute('role','status');
  const actions=el('div','design-actions');
  const changes=()=>Array.from(alter.querySelectorAll('select')).map(s=>s.parentElement.firstChild.textContent+': '+s.value).join('\n');
  const fabricSelected=()=>fabrics.find(p=>String(p.id)===fabric.value);
  const urlOf=p=>new URL(app.url(p),base).href;
  const send=button('Prepare WhatsApp enquiry','btn btn-primary',()=>{
   const m=fabricSelected();app.whatsapp.send('Timzy design enquiry\nReference garment: '+selected.name+'\nProduct: '+urlOf(selected)+'\nReference '+(illustrative(selected)?'concept image':'photo')+' '+(index+1)+' of '+gallery(selected,base).length+': '+gallery(selected,base)[index]+'\nRequested tailoring details:\n'+changes()+'\nFabric: '+(m?m.name+' — '+urlOf(m):'Please advise')+'\nColour: '+(color.value||'Please confirm')+'\nNotes: '+(notes.value.trim()||'None')+'\nPlease confirm availability, suitability, measurements and quotation. This is an enquiry, not an order.');
   response.textContent='WhatsApp opened with your draft. Review and send it there if you wish.';});
  const print=button('Print design brief','btn btn-outline',()=>root.print());
  add(actions,send,print);add(brief,actions,response);
  function renderGallery(){
   const urls=gallery(selected,base);visual.replaceChildren();thumbs.replaceChildren();
   const link=el('a','design-zoom');link.href=urls[index];link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label','Open reference '+(illustrative(selected)?'concept image ':'photo ')+(index+1)+' at full size');
   const picture=img(urls[index],selected.name+' — reference '+(illustrative(selected)?'concept image ':'photo ')+(index+1));picture.addEventListener('error',()=>{visual.replaceChildren(el('p','design-empty','Photo could not load. Choose another reference or view the product details.'));});
   add(link,picture,el('span','design-zoom-label',illustrative(selected)?'View full concept ↗':'View full photo ↗'));visual.append(link);
   caption.textContent=(illustrative(selected)?'Illustrative concept image — not a finished garment photo · ':'Actual catalogue photo ')+(index+1)+' of '+urls.length+' · '+selected.name;
   urls.forEach((url,i)=>{const b=button((illustrative(selected)?'Image ':'Photo ')+(i+1),'design-thumb',()=>{index=i;renderGallery();});b.setAttribute('aria-pressed',String(i===index));const pic=img(url,'');pic.loading='lazy';b.prepend(pic);thumbs.append(b);});
  }
  function renderConcept(){concept.replaceChildren();concept.open=false;concept.hidden=!wearingConcept(selected);if(concept.hidden)return;concept.append(el('summary','','See illustrative wearing concept')); }
  concept.addEventListener('toggle',()=>{if(!concept.open||concept.hidden||concept.querySelector('img'))return;const photo=img(wearingConcept(selected),'AI-generated wearing concept inspired by '+selected.name);add(concept,photo,el('p','design-note','Illustrative AI wearing concept — not a photograph of the actual outfit or guarantee of fit. Model, accessories and drape are illustrative; use the original catalogue photo for sewing details.'));});
  function renderStyle(){index=0;heading.textContent=selected.name;availability.textContent=illustrative(selected)?'Illustrative design concept — confirm fabric, construction and quotation with Timzy.':status(selected)==='out of stock'?'Out of stock — reference for a remake enquiry.':'Published catalogue design — confirm current availability with Timzy.';description.textContent=selected.raw?.description||'';originalLink.replaceChildren(detailsLink(selected));alter.replaceChildren();options(selected).forEach(([label,values],i)=>alter.append(select(label,'designAlter'+i,values.map(v=>[v,v]))[0]));renderGallery();renderConcept();}
  function renderSwatch(){
   const p=fabricSelected(),variant=p?.variants?.find(v=>String(v.color)===color.value),photo=safePhoto(variant?.image,base)||gallery(p,base)[0];
   swatch.replaceChildren();if(p){if(photo){const i=img(photo,p.name+(color.value?' — '+color.value:''));i.onerror=()=>i.remove();swatch.append(i);}add(swatch,el('span','',p.name+(color.value?' · '+color.value:'')));materialNote.textContent=(status(p)==='out of stock'?'Out of stock — request availability. ':'')+'Fabric photo is a reference only; confirm actual shade and suitability.';}else materialNote.textContent='No fabric selected. Ask the tailor which material works for this construction.';
  }
  function renderMaterial(){const p=fabricSelected();color.replaceChildren();color.append(new Option('Ask Timzy to confirm',''));const choices=[...new Set((p?.variants||[]).map(v=>String(v.color||'').trim()).filter(Boolean))];if(!choices.length&&p?.raw?.color&&p.raw.color!=='As shown')choices.push(String(p.raw.color));choices.forEach(v=>color.append(new Option(v,v)));renderSwatch();}
  style.onchange=()=>{selected=rows.find(p=>String(p.id)===style.value)||rows[0];renderStyle();};
  fabric.onchange=renderMaterial;color.onchange=renderSwatch;
  if(fabrics.some(p=>String(p.id)===params.get('material')))fabric.value=params.get('material');
  renderStyle();renderMaterial();if(Array.from(color.options).some(o=>o.value===params.get('color'))){color.value=params.get('color');renderSwatch();}
 };
})(typeof window==='undefined'?null:window);
