/* Owner-only, exact-record final catalogue repair + private reference draft additions. */
(function(root){
 "use strict";
 const placeholder="assets/img/materials/sample-photo-pending.svg";
 const referenceBadge="Reference image · enquiry only";
 const correctedFabric="Fabric type to be confirmed by studio";
 const outfitRows=[
  {
    "id": "executive-gold-wristwatch",
    "name": "Royal Ivory Agbada",
    "sku": "TF-AGB-001",
    "price": 180000,
    "salePrice": 160000,
    "color": "Ivory White / Gold",
    "fabricType": "Stainless Steel",
    "materialProductId": "tr-superfine",
    "tags": "Agbada, Royal, Wedding, Ivory, Luxury",
    "description": "luxurious ivory Agbada featuring intricate gold embroidery. Designed for distinguished gentlemen attending weddings, traditional ceremonies and prestigious occasions."
  },
  {
    "id": "french-lace-premium-bundle",
    "name": "Obsidian Agbada",
    "sku": "TF-AGB-002",
    "price": 230000,
    "salePrice": 200000,
    "color": "Black / Silver Grey",
    "fabricType": "French Lace",
    "materialProductId": "alabamu",
    "tags": "Fabrics, Fabric / Material, Luxury Fabric, Imported / Nigerian Market, French Lace, lace, french lace, asoebi",
    "description": "A commanding black Agbada with refined silver-grey embroidery, combining traditional craftsmanship with modern masculine elegance.",
    "newTags": "Agbada, Black, Silver Grey, Embroidery, Made to measure"
  },
  {
    "id": "brocade-senator-fabric",
    "name": "Imperial Teal Agbada",
    "sku": "TF-AGB-003",
    "price": 150000,
    "salePrice": 130000,
    "color": "Deep Teal / Gold",
    "fabricType": "Brocade",
    "materialProductId": "sanrose",
    "tags": "Fabrics, Fabric / Material, Luxury Fabric, Nigerian Market, Brocade, brocade, senator fabric",
    "description": "A striking deep-teal Agbada distinguished by elaborate geometric gold embroidery. A statement of confidence, sophistication and African heritage.",
    "newTags": "Agbada, Teal, Gold, Embroidery, Made to measure"
  },
  {
    "id": "executive-sunglasses",
    "name": "The Majestic Pearl Agbada",
    "sku": "TF-AGB-004",
    "price": 100000,
    "salePrice": 90000,
    "color": "Pearl White / Light Blue",
    "fabricType": "Premium Frame",
    "materialProductId": "sanrose",
    "tags": "Accessories, Accessory, Men's Accessories, Global Style, Premium Frame, sunglasses, eyewear",
    "description": "An elegant pearl-white Agbada with subtle blue-toned embroidery, offering timeless sophistication for weddings, celebrations and special occasions.",
    "newTags": "Agbada, Pearl White, Light Blue, Celebration, Made to measure"
  }
];
 const pendingRows=[
  {
    "id": "high-target",
    "name": "High Target",
    "description": "High Target wax-print material is listed for garment making and other tailoring projects. Exact sample photograph pending. View an external Phoenix Hitarget example for reference only; Timzy’s exact print, shade, brand label, fibre, price and availability must be confirmed before ordering.",
    "imageSource": "Timzy Fashion sample-pending notice (not a fabric photograph); external reference: https://phoenixhitarget.net/product/10046/. No third-party photo copied or embedded. The exact physical sample remains to be confirmed."
  },
  {
    "id": "hollandis",
    "name": "Hollandis",
    "description": "Hollandis is a market name associated with Hollandais-style wax-print material for garment making. Exact sample photograph pending. View an external category example for reference only; Timzy’s manufacturer, print, shade, fibre, price and availability must be confirmed before ordering.",
    "imageSource": "Timzy Fashion sample-pending notice (not a fabric photograph); external reference: https://wellbornfabrics.com.ng/c/hollandais/. No third-party photo copied or embedded. The exact physical sample remains to be confirmed."
  }
];
 const knownImage=/^assets\/img\/material-references\/[a-z0-9-]+\.(jpg|png)$/;
 const normalize=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const blank=v=>v==null||v===""||(Array.isArray(v)&&!v.length);
 const unpriced=v=>blank(v)||v===0;
 const canonical=v=>String(v||"").replace(/^\.\.\//,"");
 const gallery=p=>[...new Set([...(Array.isArray(p?.images)?p.images:[]),p?.image,...Array.from({length:8},(_,i)=>p?.["image"+(i+1)])].filter(Boolean).map(canonical))].sort();
 const text=(x,max)=>typeof x==="string"&&x.trim().length>0&&x.length<=max;
 const validAsset=a=>a&&knownImage.test(a.path)&&text(a.author,260)&&text(a.license,80)&&text(a.changes,250)&&
   (/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(a.sourcePage||"")||a.sourcePage==="https://www.brooklynmuseum.org/opencollection/objects/125935")&&/^https:\/\/creativecommons\.org\//.test(a.licenseUrl||"")&&
   /^[a-f0-9]{64}$/.test(a.sha256||"")&&Number.isSafeInteger(a.bytes)&&a.bytes>1000;
 const credit=a=>a.author+" · "+a.license+" ("+a.licenseUrl+"). Source: "+a.sourcePage+". "+a.changes;
 function validate(manifest){
   if(manifest?.schemaVersion!==1||!Array.isArray(manifest.drafts)||manifest.drafts.length<5||manifest.drafts.length>14||
      !Array.isArray(manifest.references)||manifest.references.length!==2)throw Error("Invalid final catalogue manifest.");
   const ids=new Set(),names=new Set(),skus=new Set();
   for(const row of manifest.drafts){
     if(!/^tf-final-[a-z0-9-]+$/.test(row.id||"")||ids.has(row.id)||!text(row.name,150)||names.has(normalize(row.name))||
        row.sku!=="TF-FINAL-"+row.id.slice(9).toUpperCase()||skus.has(row.sku)||!["materials","outfits"].includes(row.section)||
        !text(row.description,1000)||!text(row.fabricType,300)||!text(row.color,200)||
        !validAsset(row.asset)||!Array.isArray(row.aliases)||row.aliases.some(a=>!normalize(a))||
        !Array.isArray(row.varieties)||row.varieties.length>8||
        row.varieties.some(v=>!text(v,100))||new Set(row.varieties.map(normalize)).size!==row.varieties.length||
        (row.section==="outfits"&&row.varieties.length))throw Error("Invalid reference draft.");
     ids.add(row.id);names.add(normalize(row.name));skus.add(row.sku);
   }
   const refs=new Set();
   for(const row of manifest.references){
     if(!pendingRows.some(p=>p.id===row.id)||refs.has(row.id)||!validAsset(row.asset)||
        row.asset.path!== (row.id==="hollandis"?"assets/img/material-references/dutch-wax-historical.jpg":"assets/img/material-references/wax-print-category.jpg")||
        !text(row.description,1000)||!row.description.includes("Exact Timzy sample photograph pending"))throw Error("Invalid category reference.");
     refs.add(row.id);
   }
   return manifest;
 }
 function documentFor(row,timestamp){
   const outfit=row.section==="outfits";
   return {name:row.name,sku:row.sku,category:outfit?"Outfits":"Fabrics",storeSection:row.section,productType:outfit?"Custom Sewing":"Fabric / Material",
     status:"Draft",price:null,salePrice:null,stockOnHand:null,sizes:"",color:row.color,fabricType:row.fabricType,materialProductId:"",
     badge:referenceBadge,measurementRequired:outfit,featured:false,description:row.description+"\n\nReference photograph, not actual Timzy stock or a finished Timzy garment. Confirm physical sample, colour, fibre, price and availability before publication. "+credit(row.asset),
     imageSource:credit(row.asset),images:[row.asset.path],image1:row.asset.path,
     variants:row.varieties.map((color,i)=>({id:row.id+"-"+(i+1),color,image:row.asset.path,price:null,stockOnHand:null,sizes:[]})),
     tags:"Private sourcing / design reference; availability unconfirmed",createdAt:timestamp,updatedAt:timestamp};
 }
 function duplicate(row,doc){
   const p=doc.data(),name=" "+normalize(p.name||p.productName)+" ";
   if(doc.id===row.id||normalize(p.name||p.productName)===normalize(row.name)||normalize(p.sku)===normalize(row.sku))return true;
   const material=["fabrics","fabric","materials","material"].includes(normalize(p.category))||p.storeSection==="materials";
   return row.section==="materials"&&material&&row.aliases.some(a=>name.includes(" "+normalize(a)+" "));
 }
 async function createOnly({db,collection,manifest,check,timestamp}){
   const rows=validate(manifest).drafts;
   check();const current=await collection.get();check();
   const candidates=rows.filter(row=>!current.docs.some(doc=>duplicate(row,doc)));
   if(!candidates.length)return {created:[],skipped:rows.map(row=>row.id)};
   return db.runTransaction(async tx=>{
     check();const refs=candidates.map(row=>collection.doc(row.id));
     const snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));check();
     const created=[];snapshots.forEach((snapshot,i)=>{if(!snapshot.exists){
       tx.set(refs[i],documentFor(candidates[i],timestamp()));created.push(candidates[i].id);
     }});
     return {created,skipped:rows.filter(row=>!created.includes(row.id)).map(row=>row.id)};
   });
 }
 function outfitPatch(row,p,timestamp){
   if(!p||p.category!=="Agbada"||p.status!=="Published"||p.productType!=="Custom Sewing"||
     (p.storeSection!=null&&p.storeSection!==""&&p.storeSection!=="outfits")||p.sizes!=="Custom"||
     !blank(p.variants)||!blank(p.stockOnHand)||
     ["name","sku","price","salePrice","color","fabricType","materialProductId","description"].some(k=>p[k]!==row[k])||(Array.isArray(p.tags)?p.tags.join(", "):p.tags)!==row.tags)return null;
   return {fabricType:correctedFabric,materialProductId:"",...(row.newTags?{tags:row.newTags}:{}),updatedAt:timestamp};
 }
 function referencePatch(row,p,timestamp) {
   const before=pendingRows.find(r=>r.id===row.id);
   if(!p||!before||p.name!==before.name||p.category!=="Fabrics"||p.status!=="Published"||
     (p.storeSection!=null&&p.storeSection!==""&&p.storeSection!=="materials")||
     (p.productType!=null&&p.productType!==""&&p.productType!=="Fabric / Material")||
     p.description!==before.description||p.imageSource!==before.imageSource||!blank(p.badge)||!blank(p.variants)||
     !["price","salePrice","stockOnHand","quantity"].every(k=>unpriced(p[k]))||
     (p.images!=null&&!Array.isArray(p.images))||JSON.stringify(gallery(p))!==JSON.stringify([placeholder]))return null;
   const staleAliases={};for(const k of ["image",...Array.from({length:7},(_,i)=>"image"+(i+2))]){if(canonical(p[k])===placeholder)staleAliases[k]="";}
   return {description:row.description+" "+credit(row.asset),imageSource:credit(row.asset),images:[row.asset.path],
     image1:row.asset.path,...staleAliases,badge:referenceBadge,updatedAt:timestamp};
 }
 async function repair({db,collection,manifest,check,timestamp}){
   const rows=[...outfitRows.map(row=>({...row,kind:"outfit"})),...validate(manifest).references.map(row=>({...row,kind:"reference"}))];
   return db.runTransaction(async tx=>{
     check();const refs=rows.map(row=>collection.doc(row.id));
     const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));check();
     const updated=[],skipped=[];
     rows.forEach((row,i)=>{const p=snaps[i].exists?snaps[i].data():null;
       const patch=row.kind==="outfit"?outfitPatch(row,p,timestamp()):referencePatch(row,p,timestamp());
       if(!patch){skipped.push(row.id);return;}tx.update(refs[i],patch);updated.push(row.id);
     });
     return {updated,skipped};
   });
 }
 const api={validate,duplicate,documentFor,createOnly,outfitPatch,referencePatch,repair,outfitRows,pendingRows,referenceBadge,credit,placeholder};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 else root.TimzyFinalCatalogue=api;
})(typeof globalThis!=="undefined"?globalThis:this);
