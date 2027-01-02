const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const launch=require('../admin/catalogue-launch.js');
const policy=require('../admin/catalogue-edit-policy.js');
const editorial=require('../assets/js/product-editorial.js');
const fabric={id:'adire',name:'Adire',status:'Published',category:'Fabrics',price:null,stockOnHand:null,description:'Adire',images:['assets/img/old.webp'],variants:[]};
test('Adire four real techniques, separate null price fields, 100-yard allowance and photo assets',()=>{
 const patch=launch.plan(fabric);
 assert.equal(patch.variants.length,4);assert.equal(patch.stockOnHand,400);
 assert.equal(patch.sizes,'Yard');assert.equal(patch.badge,policy.reference);
 assert(patch.variants.every(v=>v.price===null&&v.stockOnHand===100&&v.sizes[0]==='Yard'));
 assert.equal(new Set(patch.variants.map(v=>v.id)).size,4);
 assert.equal(new Set(patch.variants.map(v=>v.image)).size,4);
 for(const file of [...launch.adireImages,...Object.values(launch.covers)])assert(fs.statSync(file).size>1000);
 assert.equal(editorial.variantGroups(patch.variants).length,4);
 assert.equal(launch.plan({...fabric,...patch}),null);
 assert.match(editorial.stockLabel({...fabric,...patch},editorial.selection({...fabric,...patch},0)),/Available on request/);
 assert.equal(editorial.priceLabel({...fabric,...patch},editorial.selection({...fabric,...patch},0),'Yard'),'Enquire for price');
});
test('preserve all existing prices; initialize variant quantities and retain all previous photos',()=>{
 const p={id:'tf-final-isi-agu-print',sku:'TF-FINAL-ISI-AGU-PRINT',name:'Isi Agu',category:'Fabrics',status:'Draft',price:5000,images:['assets/img/materials/mens-drafts/lion.webp'],variants:[{color:'Lion | Blue',price:5000,stockOnHand:null,sizes:[],image:'assets/img/materials/mens-drafts/lion.webp'},{color:'Elephant | Gold',price:null,stockOnHand:null,sizes:[],image:'assets/img/materials/mens-drafts/elephant.webp'}]};
 const patch=launch.plan(p);assert(!Object.hasOwn(patch,'price'));assert.equal(patch.status,'Published');assert.equal(patch.stockOnHand,200);assert.equal(patch.variants[0].price,5000);assert.equal(patch.variants[1].price,null);assert(patch.images.includes(p.images[0]));
 assert(policy.canPublishMensFabric({...p,...patch}));assert.equal(policy.variantPrice(patch.variants[1],9000,5000,true,true),null);
 assert.equal(policy.variantPrice({...patch.variants[1],price:6000,_priceEdited:true},9000,5000,true,true),6000);
 assert(policy.needsReview({...p,...patch},'unpriced'));
 assert(!policy.needsReview({...p,...patch,variants:patch.variants.map(v=>({...v,price:6000}))},'unpriced'));
});
test('excluded placeholder and excluded materials stay private; bespoke concepts get no fabricated stock',()=>{
 assert.equal(launch.plan({...fabric,id:'draft-material',name:'Draft Material',status:'Draft'}),null);
 assert.equal(launch.plan({...fabric,id:'guinea',name:'Guinea brocade',status:'Draft'}),null);
 assert.equal(launch.plan({...fabric,id:'gambadin',name:'Gambadin',status:'Draft'}),null);
 const outfit=launch.plan({id:'tf-atelier-test',name:'Atelier concept',category:'Outfits',status:'Draft',productType:'Custom Sewing',price:null,stockOnHand:null});assert.equal(outfit.status,'Published');assert.equal(outfit.badge,policy.concept);assert(!Object.hasOwn(outfit,'stockOnHand'));
 const p={...fabric,id:'linen',price:8000,stockOnHand:17};const patch=launch.plan(p);assert.equal(patch.stockOnHand,100);assert(!Object.hasOwn(patch,'price'));
 assert.equal(launch.plan({...p,...patch,stockOnHand:13}),null);
});
test('concurrent edit is skipped by transaction and no price or order write is made',async()=>{
 const p={...fabric,id:'linen',updatedAt:'a'},q={...fabric,id:'cotton',updatedAt:'a'};
 const records={linen:{...p,updatedAt:'b'},cotton:q},writes=[];
 const result=await launch.apply({db:{runTransaction:fn=>fn({get:asyncref=>Promise.resolve({exists:true,data:()=>records[asyncref]}),update:(ref,patch)=>writes.push([ref,patch])})},collection:{doc:id=>id},products:[p,q],check(){},timestamp:()=>'stamp'});
 assert.equal(result.updated,1);assert.deepEqual(result.skipped,['Adire']);assert.equal(writes[0][0],'cotton');assert(!Object.hasOwn(writes[0][1],'price'));assert.equal(writes[0][1].stockOnHand,100);
});
