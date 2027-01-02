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
 // The live Isi Agu print draft has three options using a single shared
 // reference image. Apply only to that exact untouched draft; preserve its
 // commercial values, existing option identities, and original photo credit.
 function isiAguPatch(row,p,stamp){
   const original="assets/img/material-references/isi-agu-print.jpg";
   const expected=["Cobalt blue (reference only)","Dark navy / black (reference only)","Scarlet red (reference only)"];
   if(row.id!=="tf-men-isi-agu"||p.sku!=="TF-FINAL-ISI-AGU-PRINT"||p.name!=="Isi Agu Lion-Head Printed Fabric"||
     p.status!=="Draft"||p.badge!==reference||!isMaterial(p)||!Array.isArray(p.variants)||p.variants.length!==3||
     p.variants.some((v,i)=>v.color!==expected[i]||v.image!==original||!blank(v.stockOnHand))||
     !Array.isArray(p.images)||p.images.length!==1||p.images[0]!==original||p.image1!==original)return null;
   const bySuffix=suffix=>row.variants.find(v=>v.id.endsWith("--"+suffix));
   const used=["isi-agu-lion-blue","isi-agu-lion-black","isi-agu-lion-red"];
   const variants=p.variants.map((v,i)=>({...v,color:bySuffix(used[i]).color,image:bySuffix(used[i]).image}));
   variants.push(...row.variants.filter(v=>!used.some(suffix=>v.id.endsWith("--"+suffix))));
   const images=[...variants.map(v=>v.image),original];
   return {name:"Isi Agu (Ishagu) Fabric",fabricType:"Isi Agu",tags:[p.tags,"Men’s traditional and ceremonial fabrics"].filter(Boolean).join("; "),variants,images,image1:images[0],color:"Choose motif variety, then colour",badge:reference,
     description:[p.description,row.description,row.imageSource].filter(Boolean).join("\n\n"),imageSource:[p.imageSource,row.imageSource].filter(Boolean).join("\n"),updatedAt:stamp};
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
         const isiPatch=isiAguPatch(row,p,timestamp());
         if(isiPatch){tx.update(ref,isiPatch);enriched.push(row.name+" (seven pictured options; previous prices retained)");}
         else if(matches(row,s.id||ref.id,p)&&canEnrich(row,p)){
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
 const api={validate,matches,documentFor,canEnrich,isiAguPatch,createOnly};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.TimzyMensFabricDrafts=api;
})(typeof globalThis!=="undefined"?globalThis:this);
