/* Photo viewer, not a 3D render. Only supplied non-reference photographs may
 * be enlarged. Prepared recoloured catalogue shades never become exact
 * photographs just because a merchant enters price or stock. */
(function(root){
 'use strict';
 const clean=value=>String(value??'').trim();
 const normalPath=value=>{try{return new URL(String(value),'https://timzyfashion.store/').pathname.toLowerCase();}catch{return '';}};
 const unverifiedPath=/\/assets\/img\/materials\/(?:(?:alabamu|sanrose|tr-superfine)--[^/]+|mens-drafts\/[^/]+)\.webp$/i;
 function photoKind(p,src){
   if(!p||p.raw?.sampleListing||p.sampleListing)return 'sample';
   if(/^(Design concept|Reference image) · enquiry only$/.test(clean(p.badge)))return 'reference';
   const path=normalPath(src);
   if(!path||!p.images?.length||/sample-photo-pending\.svg|product-photo-unavailable\.svg/i.test(path))return 'missing';
   const variant=(p.variants||[]).find(v=>normalPath(v.image)===path);
   if(unverifiedPath.test(path)||/unverified|draft|reference|pending/i.test(clean(variant?.imageStatus)))return 'prepared-shade';
   // Only paths supplied on this exact listing may be used.
   if(!p.images.some(im=>normalPath(im)===path)&&!variant)return 'missing';
   return 'supplied';
 }
 const api={photoKind};
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(!root?.document?.body.classList.contains('page-product'))return;
 root.TimzyPhotoPolicy=api;
 const doc=root.document;
 const area=doc.getElementById('productDetails');
 if(!area)return;
 let dialog,scale=1,opener=null;
 const applyScale=()=>{if(dialog)dialog.querySelector('.fabric-zoom-frame img').style.transform='scale('+scale+')';};
 const adjust=delta=>{scale=Math.max(1,Math.min(3,Math.round((scale+delta)*10)/10));applyScale();if(dialog)dialog.querySelector('[data-zoom-level]').textContent=Math.round(scale*100)+'%';};
 const close=()=>{if(dialog?.open)dialog.close();};
 const currentProduct=()=>{const id=new URLSearchParams(root.location.search).get('id');const items=root.Timzy?.products||[];return id?items.find(p=>String(p.id)===id):items[0];};
 const source=im=>im.getAttribute('src')||im.currentSrc||im.src;
 const setup=()=>{
   const main=area.querySelector('#mainImage');
   if(!main)return;
   const p=currentProduct(),kind=photoKind(p,source(main));
   const old=area.querySelector('.fabric-zoom-trigger');
   if(kind!=='supplied'||main.alt==='Product photo unavailable'){old?.remove();close();return;}
   if(old)return;
   const trigger=doc.createElement('button');
   trigger.type='button';
   trigger.className='fabric-zoom-trigger';
   trigger.textContent='Explore fabric detail';
   trigger.setAttribute('aria-label','Enlarge current supplied product photograph');
   main.closest('.gallery-main')?.appendChild(trigger);
   trigger.addEventListener('click',()=>{
     if(photoKind(currentProduct(),source(main))!=='supplied'||main.alt==='Product photo unavailable')return;
     if(!dialog){
       dialog=doc.createElement('dialog');
       dialog.className='fabric-zoom-dialog';
       dialog.setAttribute('aria-label','Product photograph detail viewer');
       dialog.innerHTML='<div class="fabric-zoom-toolbar"><strong>Fabric detail · photographic zoom</strong><div class="fabric-zoom-controls"><button type="button" data-zoom-out aria-label="Zoom out">−</button><output data-zoom-level aria-live="polite">100%</output><button type="button" data-zoom-in aria-label="Zoom in">+</button><button type="button" data-zoom-reset>Reset</button><button type="button" data-close-zoom aria-label="Close image detail" autofocus>Close ✕</button></div></div><div class="fabric-zoom-frame"><img alt=""></div><p>Enlarged supplied photograph, not a simulated texture. Confirm the actual colour and feel with Timzy before ordering.</p>';
       doc.body.appendChild(dialog);
       dialog.querySelector('[data-close-zoom]').addEventListener('click',close);
       dialog.querySelector('[data-zoom-in]').addEventListener('click',()=>adjust(.25));
       dialog.querySelector('[data-zoom-out]').addEventListener('click',()=>adjust(-.25));
       dialog.querySelector('[data-zoom-reset]').addEventListener('click',()=>{scale=1;applyScale();dialog.querySelector('[data-zoom-level]').textContent='100%';});
       dialog.addEventListener('click',event=>{if(event.target===dialog)close();});
       dialog.addEventListener('close',()=>{if(opener?.isConnected)opener.focus();opener=null;});
       dialog.addEventListener('keydown',event=>{
         if(event.key==='+'||event.key==='='){event.preventDefault();adjust(.25);}
         else if(event.key==='-'){event.preventDefault();adjust(-.25);}
         else if(event.key==='0'){event.preventDefault();scale=1;applyScale();dialog.querySelector('[data-zoom-level]').textContent='100%';}
       });
     }
     const image=dialog.querySelector('img');
     image.src=main.currentSrc||main.src;
     image.alt=main.alt;
     scale=1;applyScale();
     dialog.querySelector('[data-zoom-level]').textContent='100%';
     opener=trigger;
     dialog.showModal();
   });
 };
 new MutationObserver(setup).observe(area,{childList:true,subtree:true,attributes:true,attributeFilter:['src','alt']});
 setup();
})(typeof window==='undefined'?null:window);

