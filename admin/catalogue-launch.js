/* Owner-requested public catalogue launch. No new records, quantities only for materials.
 * The stock default is a warehouse sourcing allowance, not verified shelf stock. */
(function(root){
  'use strict';
  const warehouseTag='Warehouse sourcing';
  const reference='Reference image · enquiry only', concept='Design concept · enquiry only';
  const base='assets/img/materials/adire/';
  const adireImages=['collection','eleko','oniko','alabere','batik'].map(x=>base+x+'.webp');
  const adireTypes=[
    ['adire-eleko','Eleko (starch resist)','Indigo & ivory','eleko'],
    ['adire-oniko','Oniko (tie resist)','Indigo & ivory','oniko'],
    ['adire-alabere','Alabere (stitch resist)','Navy & ivory','alabere'],
    ['adire-batik','Batik (wax resist)','Rust, charcoal & cream','batik']
  ];
  const covers={
    'tf-men-cashmere':'assets/img/materials/collection-covers/cashmere.webp',
    'tf-men-lining':'assets/img/materials/collection-covers/lining.webp',
    'tf-final-isi-agu-print':'assets/img/materials/collection-covers/isi-agu.webp',
    'nigerian-wax':'assets/img/materials/collection-covers/nigerian-wax.webp'
  };
  const isMaterial=p=>/^(fabrics?|materials?)$/i.test(p.category||'')||/^fabric\s*\/\s*material$/i.test(p.productType||'');
  const sourced=p=>String(p.tags||'').split(',').some(t=>t.trim()===warehouseTag);
  const excluded=p=>!p?.id||!String(p.name||p.productName||'').trim()||p.id==='draft-material'||/^draft material$|guinea brocade|gambadin|gabardine/i.test(String(p.name||''));
  const validStock=v=>Number.isSafeInteger(v)&&v>=0;
  const validPrice=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
  function plan(p){
    if(excluded(p))return null;
    if(!['Draft','Published','Out of Stock'].includes(p.status))return null;
    const material=isMaterial(p), patch={};
    if(p.status!=='Published')patch.status='Published';
    if(p.price==null&&p.price!==null)patch.price=null;
    if(material&&!sourced(p)){
      const tags=String(p.tags||'').split(',').map(t=>t.trim()).filter(Boolean);
      patch.tags=[...new Set([...tags,warehouseTag])].join(', ');
      const variants=Array.isArray(p.variants)?p.variants:[];
      patch.sizes='Yard';
      if(variants.length){
        patch.variants=variants.map(v=>({...v,stockOnHand:100,price:validPrice(v.price),sizes:['Yard']}));
        patch.stockOnHand=patch.variants.length*100; // aggregate of independent default variant allowances
      }else patch.stockOnHand=100;
      // Illustrations/research references remain enquiry-only, despite a sourcing allowance.
      if(p.status==='Draft'||p.badge===reference||/reference|illustrat|AI.generated|AI concept|not (a |an )?(actual|verified)/i.test(String(p.imageSource||'')+' '+String(p.description||''))||Number(p.price)<=0&&!variants.some(v=>Number(v.price)>0))
        patch.badge=reference;
    }
    if(covers[p.id]&&!sourced(p)){
      const images=[...new Set([covers[p.id],...(Array.isArray(p.images)?p.images:[]),p.image,p.image1,p.image2,p.image3,p.image4,p.image5,p.image6,p.image7,p.image8] .filter(Boolean).map(x=>String(x).replace(/^\.\.\/(assets\/)/,'$1')).filter(x=>/^(https:\/\/|assets\/img\/)/i.test(x)))];
      patch.images=images;
      patch.image='';patch.image1=images[0];for(let i=2;i<=8;i++)patch['image'+i]=images[i-1]||'';
      patch.imageSource=[String(p.imageSource||'').trim(),'Collection cover: AI-generated reference illustration, not an actual stock photograph.'].filter(Boolean).join(' ');
      patch.badge=reference;
    }
    if(p.id==='adire'&&!sourced(p)){
      if(Array.isArray(p.variants)&&p.variants.length)throw Error('Adire has existing varieties; review them manually instead of overwriting.');
      patch.variants=adireTypes.map(([id,kind,shade,path])=>({id,color:kind+' | '+shade,image:base+path+'.webp',price:null,stockOnHand:100,sizes:['Yard']}));
      patch.stockOnHand=400;
      patch.sizes='Yard';patch.color='Assorted patterns and shades';
      patch.badge=reference;
      patch.images=adireImages;patch.image='';patch.image1=adireImages[0];patch.image2=adireImages[1];patch.image3=adireImages[2];patch.image4=adireImages[3];patch.image5=adireImages[4];patch.image6='';patch.image7='';patch.image8='';
      patch.description='Yoruba resist-dyed fabric for men’s shirts, senator outfits, kaftans and creative tailoring. Explore Eleko (cassava-starch resist), Oniko (tied resist), Alabere (stitched resist) and contemporary Batik (wax resist). Each technique has its own price per yard; patterns, colours and actual fabric quality are confirmed when ordering. The displayed pictures are AI-generated illustrations, not photographs of current stock. Available through warehouse sourcing on request.';
      patch.imageSource='AI-generated catalogue illustrations prepared for Timzy Fashion; not actual stock photos. Technique reference: Victoria and Albert Museum, Àdìrẹ – tied and dyed indigo textiles (https://www.vam.ac.uk/articles/adire-tied-and-dyed-indigo-textiles).';
    }
    if(!material&&p.status==='Draft'&&/custom sewing/i.test(p.productType||'')&&(!(Number(p.price)>0)||/^tf-atelier-|^tf-concept-/i.test(p.id))){
      patch.badge=concept;
    }
    return Object.keys(patch).length?patch:null;
  }
  const sameRevision=(a,b)=>a==null&&b==null||!!a&&!!b&&(typeof a.isEqual==='function'?a.isEqual(b):String(a)===String(b));
  async function apply({db,collection,products,check,timestamp,onProgress}){
    const candidates=products.filter(p=>plan(p));
    let updated=0,skipped=[];
    for(let i=0;i<candidates.length;i+=8){
      check();
      const batch=candidates.slice(i,i+8);
      const result=await db.runTransaction(async tx=>{
        check();
        const refs=batch.map(p=>collection.doc(p.id));
        const snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));
        check();let count=0;const changed=[];
        snapshots.forEach((snap,j)=>{
          const prior=batch[j];
          if(!snap.exists||!sameRevision(prior.updatedAt,snap.data().updatedAt)){changed.push(prior.name);return;}
          const patch=plan({...snap.data(),id:prior.id});if(!patch)return;
          tx.update(refs[j],{...patch,updatedAt:timestamp()});count++;
        });
        return {count,changed};
      });
      updated+=result.count;skipped.push(...result.changed);onProgress?.(updated,candidates.length);
    }
    return {updated,skipped};
  }
  const api={plan,apply,isMaterial,sourced,excluded,adireTypes,adireImages,covers};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.TimzyCatalogueLaunch=api;
})(typeof globalThis!=='undefined'?globalThis:this);
