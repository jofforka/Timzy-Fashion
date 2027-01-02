/* Owner-only, non-commercial men's fabric sourcing drafts. */
(function(root){
 "use strict";
 const norm=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const blank=v=>v==null||v==="";
 const reference="Reference image · enquiry only";
 const validImage=s=>/^assets\/img\/materials\/mens-drafts\/[a-z0-9-]+\.webp$/.test(s);
 function validate(manifest){
   if(manifest?.schemaVersion!==1||!Array.isArray(manifest.products)||manifest.products.length!==21)throw Error("Invalid men's material catalogue.");
   const ids=new Set(),names=new Set(),photos=new Set();
   for(const r of manifest.products){
     if(!/^tf-men-[a-z0-9-]+$/.test(r.id)||ids.has(r.id)||!r.name||names.has(norm(r.name))||
       !r.description||!r.fabricType||!r.tags||!Array.isArray(r.aliases)||!r.aliases.length||r.aliases.some(a=>!norm(a))||
       /guinea brocade|gabardine|gambadin/i.test(r.name+" "+r.aliases.join(" "))||
       r.category!=="Fabrics"||r.storeSection!=="materials"||r.productType!=="Fabric / Material"||
       r.status!=="Draft"||r.badge!==reference||r.price!==null||r.salePrice!==null||r.stockOnHand!==null||
       r.sizes!==""||r.featured!==false||r.measurementRequired!==false||!r.imageSource?.includes("not a photograph of Timzy stock")||
       !Array.isArray(r.images)||!r.images.length||r.images.length>8||r.image1!==r.images[0]||
       !Array.isArray(r.variants)||r.variants.length>8||
       (r.variants.length&&r.variants.length!==r.images.length))throw Error("Invalid draft: "+r.name);
     ids.add(r.id);names.add(norm(r.name));
     const colors=new Set(),variantIds=new Set();
     for(const [i,v] of r.variants.entries()){
       if(!v.id?.startsWith(r.id+"--")||variantIds.has(v.id)||!norm(v.color)||colors.has(norm(v.color))||v.image!==r.images[i]||
         v.price!==null||v.stockOnHand!==null||!Array.isArray(v.sizes)||v.sizes.length)throw Error("Invalid variety: "+r.name);
       variantIds.add(v.id);colors.add(norm(v.color));
     }
     for(const p of r.images){
       const m=manifest.media?.[p];
       if(!validImage(p)||photos.has(p)||!m||!/^[a-f0-9]{64}$/.test(m.sha256)||!Number.isSafeInteger(m.bytes)||m.bytes<1000)throw Error("Invalid photo: "+p);
       photos.add(p);
     }
   }
   if(photos.size!==32||Object.keys(manifest.media||{}).length!==photos.size)throw Error("Incomplete image catalogue.");
   return manifest.products;
 }
 const isMaterial=p=>/^(fabric|fabrics|material|materials)$/.test(norm(p.category))||norm(p.storeSection)==="materials"||norm(p.productType)==="fabric material";
 function matches(row,id,p){
   if(id===row.id||norm(p.sku)===norm(row.sku))return true;
   if(!isMaterial(p))return false;
   const name=norm(p.name||p.productName);
   return name===norm(row.name)||row.aliases.some(a=>(" "+name+" ").includes(" "+norm(a)+" "));
 }
 function documentFor(row,stamp){
   const {id,aliases,...fields}=row;
   return {...fields,description:row.description+"\n\n"+row.imageSource,createdAt:stamp,updatedAt:stamp};
 }
 // Add options only to an existing private, unpriced and unstocked draft, if it has no options.
 // Never modify public items, real prices, existing options or existing primary photograph.
 function canEnrich(row,p){
   if(!row.variants.length||p.status!=="Draft"||!blank(p.price)||!blank(p.salePrice)||!blank(p.stockOnHand)||!blank(p.quantity)||
      (p.variants?.length||0)!==0||!isMaterial(p))return false;
   const oldImages=Array.isArray(p.images)?p.images.filter(Boolean):[];
   const first=p.image1||oldImages[0]||p.image||"";
   // Do not replace merchant imagery or add an uncertain option to a confirmed sample.
   return !first&&!oldImages.length;
 }
 async function createOnly({db,collection,manifest,timestamp,check}){
   const rows=validate(manifest);check();
   const all=await collection.get();check();
   const choices=rows.map(row=>({row,existing:all.docs.filter(d=>matches(row,d.id,d.data()))}));
   return db.runTransaction(async tx=>{
     check();
     const planned=choices.map(({row,existing})=>({row,existing,ref:collection.doc(existing.length===1?existing[0].id:row.id)}));
     const snaps=await Promise.all(planned.map(p=>tx.get(p.ref)));
     check();
     const created=[],enriched=[],skipped=[];
     for(const [i,{row,existing,ref}] of planned.entries()){
       const s=snaps[i];
       if(existing.length>1){skipped.push(row.name+" (multiple matching records; review manually)");continue;}
       if(s.exists){
         const p=s.data();
         if(matches(row,s.id||ref.id,p)&&canEnrich(row,p)){
           tx.update(ref,{variants:row.variants,images:row.images,image1:row.image1,badge:reference,imageSource:row.imageSource,
             description:[p.description||row.description,row.imageSource].join("\n\n"),updatedAt:timestamp()});
           enriched.push(row.name);
         }else skipped.push(row.name+" (existing record preserved)");
       }else if(existing.length===0){
         tx.set(ref,documentFor(row,timestamp()));created.push(row.name);
       }else skipped.push(row.name+" (existing record changed; retry)");
     }
     return {created,enriched,skipped};
   });
 }
 const api={validate,matches,documentFor,canEnrich,createOnly};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.TimzyMensFabricDrafts=api;
})(typeof globalThis!=="undefined"?globalThis:this);
