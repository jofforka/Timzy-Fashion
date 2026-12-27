/* Public, merchant-supplied fabric details. No inferred specifications. */
(function(root){
 'use strict';
 const occasions={wedding:'Wedding & celebration',work:'Work & formal',festive:'Festive & cultural',graduation:'Graduation',everyday:'Everyday style'};
 const fields={composition:'Composition',width:'Fabric width',weight:'Weight',feel:'Texture, feel & drape',breathability:'Breathability',care:'Care instructions',uses:'Recommended uses'};
 function safeVideo(value){try{const u=new URL(String(value||''));return u.protocol==='https:'&&!u.username&&!u.password&&/\.(mp4|webm)$/i.test(u.pathname)?u.href:'';}catch{return '';}}
 // Existing Firestore profiles already validate a 400-character measurement string.
 // Preserve legacy weight values; the two-line format permits editable width without a rules migration.
 function unpackMeasurements(value){const text=typeof value==='string'?value.trim():'';const match=text.match(/^Weight: ([^\r\n]*)\nWidth: ([^\r\n]+)$/);return match?{weight:match[1].trim(),width:match[2].trim()}:{weight:text,width:''};}
 function packMeasurements(weight,width){const oneLine=value=>String(value??'').replace(/[\r\n]+/g,' ').trim();const w=oneLine(weight),d=oneLine(width);const packed=d?`Weight: ${w}\nWidth: ${d}`:w;if(packed.length>400)throw new Error('Fabric width and weight together must be 400 characters or less.');return packed;}
 function profile(p){const raw=p?.raw?.fabricProfile||p?.fabricProfile||{};const out={};for(const key of Object.keys(fields))out[key]=typeof raw[key]==='string'?raw[key].trim().slice(0,400):'';const measurements=unpackMeasurements(raw.weight);out.weight=measurements.weight.slice(0,400);out.width=(out.width||measurements.width).slice(0,400);out.videoUrl=safeVideo(raw.videoUrl);out.occasions=Array.isArray(raw.occasions)?[...new Set(raw.occasions.filter(x=>Object.hasOwn(occasions,x)))]:[];return out;}
 function isMaterial(p){return /^(fabrics?|materials?)$/i.test(p?.category||'');}
 function liveMaterials(products){return products.filter(p=>isMaterial(p)&&!p.raw?.sampleListing&&!p.sampleListing&&['published','out of stock'].includes(String(p.status||'').toLowerCase()));}
 const api={occasions,fields,profile,packMeasurements,unpackMeasurements,safeVideo,isMaterial,liveMaterials};
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.TimzyFabric=api;
})(typeof window==='undefined'?null:window);
