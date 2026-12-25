/* New tailoring concepts: create-only drafts, never stock photographs. */
(function (root) {
  'use strict';
  const normalize=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const text=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
  const prefix='tf-atelier-';
  const photoSource='AI-generated original design concept — not a photograph of an actual Timzy garment.';
  function validate(manifest){
    if(manifest?.schemaVersion!==1||!Array.isArray(manifest.products)||manifest.products.length!==10)throw Error('Invalid ten-design atelier manifest.');
    const ids=new Set(),skus=new Set(),names=new Set();
    return manifest.products.map(row=>{
      const src=row.imageSource;
      if(!/^tf-atelier-[a-z0-9-]+$/.test(row.id||'')||ids.has(row.id)||row.sku!=='TF-ATELIER-'+row.id.slice(prefix.length).toUpperCase()||skus.has(normalize(row.sku))||
        !text(row.name,150)||names.has(normalize(row.name))||!['Senator','Agbada','Outfits','Clothing'].includes(row.category)||
        row.status!=='Draft'||row.price!==null||row.salePrice!==null||row.stockOnHand!==null||row.sizes!==''||
        row.storeSection!=='outfits'||row.productType!=='Custom Sewing'||!Array.isArray(row.variants)||row.variants.length!==0||
        !text(row.description,1000)||!text(row.fabricType,300)||!text(row.color,100)||
        row.image1!=='assets/img/outfit-concepts/atelier/'+row.id.slice(prefix.length)+'.webp'||!Array.isArray(row.images)||row.images.length!==1||row.images[0]!==row.image1||
        src?.type!=='AI-generated original design concept'||!/^[a-f0-9]{64}$/.test(src.outputSha256||'')||!Number.isSafeInteger(src.outputBytes)||src.outputBytes<1000||
        !Number.isSafeInteger(src.width)||src.width<500||!Number.isSafeInteger(src.height)||src.height<700)throw Error('Invalid or duplicate atelier design.');
      ids.add(row.id);skus.add(normalize(row.sku));names.add(normalize(row.name));
      return row;
    });
  }
  function duplicate(row,doc){
    const old=doc.data();
    return doc.id===row.id||normalize(old.sku)===normalize(row.sku)||normalize(old.name||old.productName)===normalize(row.name);
  }
  function documentFor(row,timestamp){
    return {
      name:row.name,sku:row.sku,category:row.category,storeSection:'outfits',productType:'Custom Sewing',
      status:'Draft',price:null,salePrice:null,stockOnHand:null,sizes:'',variants:[],
      color:row.color,fabricType:row.fabricType,materialProductId:'',measurementRequired:true,featured:false,badge:'',
      description:row.description+'\n\n'+row.fabricType+'\n\n'+photoSource+' Fabric choice, construction, measurements, fit, availability and quotation must be confirmed with the tailor.',
      imageSource:photoSource,images:[row.image1],image1:row.image1,tags:'Design concept; made to measure; owner review required',
      createdAt:timestamp,updatedAt:timestamp
    };
  }
  async function createOnly({db,collection,manifest,timestamp,check}){
    const rows=validate(manifest);
    check();const current=await collection.get();check();
    const candidates=rows.filter(row=>!current.docs.some(doc=>duplicate(row,doc)));
    if(!candidates.length)return {created:0,skipped:rows.length};
    return db.runTransaction(async transaction=>{
      check();
      const refs=candidates.map(row=>collection.doc(row.id));
      const existing=await Promise.all(refs.map(ref=>transaction.get(ref)));
      check();let created=0;
      existing.forEach((snapshot,i)=>{
        if(!snapshot.exists){transaction.set(refs[i],documentFor(candidates[i],timestamp()));created++;}
      });
      return {created,skipped:rows.length-created};
    });
  }
  const api={validate,duplicate,documentFor,createOnly};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.TimzyOutfitAtelier=api;
})(typeof globalThis!=='undefined'?globalThis:this);
