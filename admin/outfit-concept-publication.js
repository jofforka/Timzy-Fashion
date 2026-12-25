/* Owner only, exact previously prepared designs; publication never sets commerce fields. */
(function(root){
  "use strict";
  const rows=[
    ["Heritage Isi Agu","Outfits","Black and gold","Isi Agu velvet; plain black trousers"],
    ["Charcoal Executive Suit","Outfits","Charcoal","Luxury Wool (proposed)"],
    ["Midnight Navy Senator","Senator","Navy","TR Superfine Navy Blue"],
    ["Burgundy Signature Senator","Senator","Burgundy","TR Superfine Dark Burgundy"],
    ["Slate Blue Senator","Senator","Slate blue","Supplier slate blue sample"],
    ["Chocolate Signature Senator","Senator","Chocolate brown","TR Superfine Coffee Brown"]
  ].map(([name,category,color,fabricType],i)=>{
    const sku="TF-CONCEPT-"+String(i+1).padStart(3,"0"),id=sku.toLowerCase(),path="assets/img/outfit-concepts/"+sku+".webp";
    return {name,category,color,fabricType,id,sku,path,url:"https://jofforka.github.io/Timzy-Fashion/"+path,oldDescription:"Made-to-measure "+name+". AI design preview; fabric match and availability subject to confirmation."};
  });
  const badge="Design concept · enquiry only";
  const empty=v=>v==null||v===""||(Array.isArray(v)&&v.length===0);
  const unpriced=v=>empty(v)||v===0;
  // Accept only known repository/current first-party paths of the exact approved image.
  function sameImage(v,r){
    return typeof v==="string" && [r.url,r.path,"../"+r.path,"https://timzyfashion.store/"+r.path,"https://www.timzyfashion.store/"+r.path].includes(v);
  }
  function gallery(p){return [...new Set([...(Array.isArray(p.images)?p.images:[]),p.image,...Array.from({length:8},(_,i)=>p["image"+(i+1)])].filter(Boolean))];}
  function issues(r,p){
    if(!p)return ["record not found"];
    const result=[];
    if(p.name!==r.name)result.push("name mismatch");
    if(p.status!=="Draft")result.push("status is not Draft");
    if(p.category!==r.category)result.push("category mismatch");
    if(p.storeSection!=="outfits"||p.productType!=="Custom Sewing")result.push("not an exact custom sewing outfit");
    if(p.sku!==r.sku)result.push("SKU mismatch");
    if(p.description!==r.oldDescription)result.push("description mismatch");
    if(!empty(p.badge))result.push("existing badge is nonempty");
    if(p.color!==r.color||p.fabricType!==r.fabricType)result.push("design material or colour metadata changed");
    if(p.sizes!=="Custom"||!empty(p.size))result.push("selling size changed");
    if(!["price","salePrice","stockOnHand","quantity"].every(k=>unpriced(p[k])))result.push("confirmed price or stock exists");
    if(!empty(p.variants))result.push("variants exist");
    if(p.measurementRequired!==true)result.push("bespoke measurement setting changed");
    const images=gallery(p);
    if(!images.length||images.some(v=>!sameImage(v,r))||(p.images!=null&&!Array.isArray(p.images)))result.push("gallery does not match approved design image");
    return result;
  }
  function description(r){return "Illustrative bespoke design concept for "+r.name+". This AI-generated design visualization is not a photograph of a finished garment or a claim of ready-made stock. Actual fabric, colour, fit, price, production timing and availability are confirmed with Timzy before ordering.";}
  function patchFor(r,p,timestamp){
    if(issues(r,p).length)return null;
    return {status:"Published",badge,description:description(r),updatedAt:timestamp};
  }
  function alreadyApplied(r,p){return !!p&&p.name===r.name&&p.category===r.category&&p.status==="Published"&&p.badge===badge&&p.description===description(r)&&gallery(p).length&&gallery(p).every(v=>sameImage(v,r));}
  async function publishExisting({db,collection,check,timestamp}) {
    check();
    return db.runTransaction(async tx=>{
      check();
      const refs=rows.map(r=>collection.doc(r.id));
      const snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));
      check();
      const updated=[],diagnostics={};
      rows.forEach((r,i)=>{
        const p=snapshots[i].exists?snapshots[i].data():null,patch=patchFor(r,p,timestamp());
        if(!patch){diagnostics[r.id]=alreadyApplied(r,p)?["already applied"]:issues(r,p);return;}
        tx.update(refs[i],patch);updated.push(r.id);
      });
      return {updated,diagnostics};
    });
  }
  const api={rows,badge,issues,patchFor,publishExisting};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.TimzyOutfitPublication=api;
})(typeof globalThis!=="undefined"?globalThis:this);
