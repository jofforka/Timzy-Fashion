/* Real DOM + Firestore Emulator. No production credentials or writes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {chromium} = require('playwright');
const {initializeTestEnvironment} = require('@firebase/rules-unit-testing');
const root = process.cwd();
const ownerId='sCkXSrVIlHNGBoufFtirvLBvaTi1';
const manifest=require('../../data/final-catalogue-references.json');
const api=require('../../admin/catalogue-finalization.js');
const bootstrap = admin => `
 firebase.initializeApp({projectId:'demo-timzy-spark',apiKey:'demo',authDomain:'localhost'});
 const db=firebase.firestore();
 db.useEmulator('127.0.0.1',8080, ${admin ? `{mockUserToken:{sub:'${ownerId}'}}` : '{}'});
 window.TIMZY_FIREBASE={db,auth:{onAuthStateChanged(fn){setTimeout(()=>fn(${admin ? `{uid:'${ownerId}',email:'test@example.test'}` : 'null'}),0);}}};
`;
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-timzy-spark',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 await env.clearFirestore();
 const server=http.createServer((req,res)=>{
   const url=new URL(req.url,'http://localhost');
   const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
   if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
   try {const body=fs.readFileSync(file);res.setHeader('Content-Type',({'html':'text/html','js':'text/javascript','json':'application/json','css':'text/css','webp':'image/webp','jpg':'image/jpeg','png':'image/png','svg':'image/svg+xml'})[file.split('.').pop()]||'application/octet-stream');res.end(body);}catch{res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[];
 async function page(admin=false,viewport={width:1280,height:900}){
   const context=await browser.newContext({viewport});
   await context.route('https://www.gstatic.com/firebasejs/**',async route=>{
     const name=new URL(route.request().url()).pathname.split('/').pop();
     if(name==='firebase-auth-compat.js')return route.fulfill({body:'',contentType:'text/javascript'});
     return route.fulfill({body:fs.readFileSync(path.join(__dirname,'node_modules/firebase',name)),contentType:'text/javascript'});
   });
   await context.route('**/assets/js/firebase.js',route=>route.fulfill({body:bootstrap(admin),contentType:'text/javascript'}));
   await context.route('https://fonts.googleapis.com/**',route=>route.abort());
   await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/**',route=>{
     const rel=new URL(route.request().url()).pathname.split('three@0.160.1/')[1];
     const file=path.resolve(__dirname,'node_modules/three',rel);
     if(!file.startsWith(path.join(__dirname,'node_modules/three')+path.sep))return route.abort();
     return route.fulfill({body:fs.readFileSync(file),contentType:'text/javascript'});
   });
   const p=await context.newPage();p.on('pageerror',e=>{errors.push(e.message);console.error('Browser page error:',e.message);});return p;
 }
 try{
  const admin=await page(true);
  admin.on('dialog',dialog=>dialog.accept());
  await admin.goto(base+'/admin/index.html');
  await admin.waitForFunction(()=>window.TimzyAdmin?.state.role==='admin');
  await admin.locator('[data-view="products"]').first().click();
  await admin.locator('.side-nav [data-view="catalogue"]').click();
  await admin.locator('#legacyCatalogueTools summary').click();
  await admin.locator('#prepareFinalCatalogueDrafts').click();
  await admin.waitForFunction(()=>document.querySelector('#finalCatalogueDraftStatus')?.textContent.includes('Private drafts created: 9'));
  await admin.locator('.side-nav [data-view="products"]').click();
  await admin.waitForFunction(()=>window.TimzyAdmin.state.products.length===9&&document.querySelector('#productResultCount')?.textContent==='9 of 9 products · 9 drafts');
  assert.equal(await admin.locator('#productResultCount').textContent(),'9 of 9 products · 9 drafts');
  await admin.locator('#catalogueFilters summary').click();
  await admin.locator('#productStatusFilter').selectOption('Published');
  assert.equal(await admin.locator('#productTable .product-row').count(),0);
  await admin.locator('#productStatusFilter').selectOption('Draft');
  assert.equal(await admin.locator('#productTable .product-row').count(),9);
  let drafts=await admin.evaluate(()=>window.TimzyAdmin.state.products);
  assert(drafts.every(p=>p.status==='Draft'&&p.price===null&&p.stockOnHand===null));
  assert.equal(drafts.find(p=>p.id==='tf-final-isi-agu-print').variants.length,3);
  await admin.waitForFunction(()=>[...document.querySelectorAll('#productTable img')].every(i=>i.complete&&i.naturalWidth>0));
  await admin.locator('.side-nav [data-view="catalogue"]').click();
  await admin.locator('#legacyCatalogueTools summary').click();
  await admin.locator('#prepareFinalCatalogueDrafts').click();
  await admin.waitForFunction(()=>document.querySelector('#finalCatalogueDraftStatus')?.textContent.includes('Private drafts created: 0'));
  await admin.locator('.side-nav [data-view="products"]').click();

  await admin.locator('[data-edit-product="tf-final-isi-agu-ceremonial"]').click();
  assert.equal(await admin.locator('#productForm [name="price"]').inputValue(),'');
  assert.equal(await admin.locator('#productForm [name="price"]').evaluate(el=>el.required),false);
  assert.equal(await admin.locator('#productForm [name="badge"]').inputValue(),'Reference image · enquiry only');
  const originalCredit=await admin.locator('#productForm [name="imageSource"]').inputValue();
  const desc=await admin.locator('#productForm [name="description"]').inputValue();
  await admin.locator('#productForm [name="description"]').fill(desc+' Reviewed by synthetic owner.');
  await admin.locator('#productForm').evaluate(f=>f.requestSubmit());
  await admin.waitForFunction(()=>document.querySelector('#productModal').hidden);
  let doc=await admin.evaluate(async()=>(await TIMZY_FIREBASE.db.collection('products').doc('tf-final-isi-agu-ceremonial').get()).data());
  assert.equal(doc.status,'Draft');assert.equal(doc.price,null);assert.equal(doc.imageSource,originalCredit);
  assert.match(doc.description,/Reviewed by synthetic owner/);
  await admin.locator('[data-edit-product="tf-final-isi-agu-ceremonial"]').click();
  await admin.locator('#productForm [name="price"]').fill('12345');
  await admin.locator('#productForm [name="salePrice"]').fill('13000');
  assert.match(await admin.locator('#catalogueDiscountHint').textContent(),/Price needs review/);
  await admin.locator('#productForm').evaluate(f=>f.requestSubmit());
  await admin.waitForFunction(()=>document.querySelector('#adminToast').textContent.includes('Discounted price cannot exceed'));
  assert.equal(await admin.locator('#productModal').isVisible(),true);
  const unchangedDraft=await admin.evaluate(async()=>(await TIMZY_FIREBASE.db.collection('products').doc('tf-final-isi-agu-ceremonial').get()).data());
  assert.equal(unchangedDraft.price,null);assert.equal(unchangedDraft.salePrice,null);
  await admin.locator('#productForm [name="salePrice"]').fill('');

  await admin.locator('#productForm').evaluate(f=>f.requestSubmit());
  await admin.waitForFunction(()=>document.querySelector('#productModal').hidden);
  doc=await admin.evaluate(async()=>(await TIMZY_FIREBASE.db.collection('products').doc('tf-final-isi-agu-ceremonial').get()).data());
  assert.equal(doc.price,12345);assert.equal(doc.status,'Draft');assert.equal(doc.badge,'Reference image · enquiry only');
  console.log('PASS: nine owner-only reference drafts, actual backend records and media, draft status filter, null-price edit/save and price entry without publication.');

  const outfits=api.outfitRows.map(({id,newTags,...row})=>[id,{...row,category:'Agbada',storeSection:'outfits',productType:'Custom Sewing',sizes:'Custom',status:'Published',variants:[],stockOnHand:null,images:['assets/img/hero-agbada-white.jpg'],image1:'assets/img/hero-agbada-white.jpg',measurementRequired:true}]);
  const materials=api.pendingRows.map(r=>[r.id,{name:r.name,description:r.description,imageSource:r.imageSource,category:'Fabrics',storeSection:'materials',productType:'Fabric / Material',status:'Published',price:null,salePrice:null,stockOnHand:null,images:[api.placeholder],image1:api.placeholder,image:"../"+api.placeholder,image2:api.placeholder,variants:[]}]);
  await admin.evaluate(async(input)=>{const products=TIMZY_FIREBASE.db.collection('products');
   for(const [id,p] of input) await products.doc(id).set(p);
   await products.doc('existing-concept').set({name:'Existing custom concept',sku:'DEMO-CONCEPT',status:'Published',category:'Outfits',storeSection:'outfits',productType:'Custom Sewing',sizes:'Custom',price:null,salePrice:null,stockOnHand:null,variants:[],badge:'Design concept · enquiry only',measurementRequired:true,images:['assets/img/hero-agbada-white.jpg'],description:'Existing concept'});
  },[...outfits,...materials]);
  await admin.reload();
  await admin.waitForFunction(()=>window.TimzyAdmin?.state.products.length===16);
  await admin.locator('[data-view="products"]').first().click();
  await admin.locator('[data-edit-product="existing-concept"]').click();
  assert.equal(await admin.locator('#productForm [name="price"]').evaluate(el=>el.required),false);
  assert.equal(await admin.locator('#productForm [name="badge"]').inputValue(),'Design concept · enquiry only');
  await admin.locator('#productForm [name="description"]').fill('Existing concept reviewed');
  await admin.locator('#productForm').evaluate(f=>f.requestSubmit());
  await admin.waitForFunction(()=>document.querySelector('#productModal').hidden);
  doc=await admin.evaluate(async()=>(await TIMZY_FIREBASE.db.collection('products').doc('existing-concept').get()).data());
  assert.equal(doc.price,null);assert.equal(doc.badge,'Design concept · enquiry only');assert.equal(doc.description,'Existing concept reviewed');
  await admin.locator('.side-nav [data-view="catalogue"]').click();
  await admin.locator('#legacyCatalogueTools summary').click();
  await admin.locator('#repairFinalCatalogue').click();
  await admin.waitForFunction(()=>document.querySelector('#finalCatalogueRepairStatus')?.textContent.includes('Guarded records updated: 6'));
  for(const row of api.outfitRows){
   const p=await admin.evaluate(async id=>(await TIMZY_FIREBASE.db.collection('products').doc(id).get()).data(),row.id);
   assert.equal(p.price,row.price);assert.equal(p.salePrice,row.salePrice);assert.equal(p.fabricType,'Fabric type to be confirmed by studio');
   assert.equal(p.materialProductId,'');assert.equal(p.status,'Published');assert.equal(p.stockOnHand,null);
   assert.deepEqual(p.images,['assets/img/hero-agbada-white.jpg']);
  }
  for(const row of manifest.references){
   const p=await admin.evaluate(async id=>(await TIMZY_FIREBASE.db.collection('products').doc(id).get()).data(),row.id);
   assert.equal(p.price,null);assert.equal(p.stockOnHand,null);assert.equal(p.status,'Published');assert.equal(p.badge,'Reference image · enquiry only');
   assert.deepEqual(p.images,[row.asset.path]);assert.equal(p.image,'');assert.equal(p.image2,'');assert.match(p.description,/Exact Timzy sample photograph pending/);
  }
  await admin.locator('#repairFinalCatalogue').click();
  await admin.waitForFunction(()=>document.querySelector('#finalCatalogueRepairStatus')?.textContent.includes('Guarded records updated: 0'));
  console.log('PASS: published enquiry-only blank-price save; guarded six-record transaction; idempotent repeat; all commerce and merchant images preserved.');

  await admin.evaluate(async()=>TIMZY_FIREBASE.db.collection('products').doc('legacy-price-review').set({name:'Synthetic legacy price',sku:'QA-PRICE-REVIEW',status:'Published',category:'Fabrics',storeSection:'materials',productType:'Fabric / Material',sizes:'Yard',price:7000,salePrice:10000,stockOnHand:70,variants:[],badge:'Reference image · enquiry only',images:['assets/img/hero-agbada-white.jpg'],description:'Synthetic fixture, no live writes'}));
  await admin.reload();
  await admin.waitForFunction(()=>window.TimzyAdmin?.state.products.some(p=>p.id==='legacy-price-review'));
  await admin.locator('[data-view="products"]').first().click();
  await admin.locator('#catalogueFilters summary').click();
  await admin.locator('#catalogueReviewFilter').selectOption('conflict');
  const legacyRow=admin.locator('.product-row').filter({hasText:'Synthetic legacy price'});
  assert.equal(await legacyRow.count(),1);
  assert.match(await legacyRow.textContent(),/Price needs review/);
  await legacyRow.getByRole('button',{name:'Edit',exact:true}).click();
  await admin.locator('#productForm [name="description"]').fill('Synthetic unrelated edit');
  await admin.locator('#productForm').evaluate(f=>f.requestSubmit());
  await admin.waitForFunction(()=>document.querySelector('#productModal').hidden);
  const preserved=await admin.evaluate(async()=>(await TIMZY_FIREBASE.db.collection('products').doc('legacy-price-review').get()).data());
  assert.equal(preserved.price,7000);assert.equal(preserved.salePrice,10000);assert.equal(preserved.description,'Synthetic unrelated edit');
  await legacyRow.getByRole('button',{name:'Edit',exact:true}).click();
  await admin.locator('#productForm [name="price"]').fill('10000');
  await admin.locator('#productForm [name="salePrice"]').fill('');
  await admin.locator('#productForm').evaluate(f=>f.requestSubmit());
  await admin.waitForFunction(()=>document.querySelector('#productModal').hidden);
  const corrected=await admin.evaluate(async()=>(await TIMZY_FIREBASE.db.collection('products').doc('legacy-price-review').get()).data());
  assert.equal(corrected.price,10000);assert.equal(corrected.salePrice,null);assert.equal(corrected.stockOnHand,70);
  assert.equal(await legacyRow.count(),0);
  console.log('PASS: price review filter, validation before writes, preservation of existing conflicting prices on unrelated edits, and deliberate owner correction.');
  await admin.locator('#catalogueReviewFilter').selectOption('All');
  await admin.locator('[data-edit-product="legacy-price-review"]').click();
  await admin.locator('#fabricProfileFields summary').click();
  await admin.locator('#productForm [name="fabric_width"]').fill('150 cm (synthetic fixture)');
  await admin.locator('#productForm [name="fabric_weight"]').fill('180 GSM (synthetic fixture)');
  await admin.locator('#productForm').evaluate(f=>f.requestSubmit());
  await admin.waitForFunction(()=>document.querySelector('#productModal').hidden);
  const persistedDimensions=await admin.evaluate(async()=>(await TIMZY_FIREBASE.db.collection('fabricProfiles').doc('legacy-price-review').get()).data());
  assert.equal(persistedDimensions.weight,'Weight: 180 GSM (synthetic fixture)\nWidth: 150 cm (synthetic fixture)');
  assert(!('width' in persistedDimensions)); // works with the current strict deployed allowlist
  await admin.reload();
  await admin.waitForFunction(()=>window.TimzyAdmin?.state.products.find(p=>p.id==='legacy-price-review')?.fabricProfile?.weight?.includes('150 cm'));
  await admin.locator('[data-view="products"]').first().click();
  await admin.locator('[data-edit-product="legacy-price-review"]').click();
  assert.equal(await admin.locator('#productForm [name="fabric_width"]').inputValue(),'150 cm (synthetic fixture)');
  assert.equal(await admin.locator('#productForm [name="fabric_weight"]').inputValue(),'180 GSM (synthetic fixture)');
  await admin.locator('#productForm [name="description"]').fill('Unrelated editing still preserves fabric measurements');
  await admin.locator('#productForm').evaluate(f=>f.requestSubmit());
  await admin.waitForFunction(()=>document.querySelector('#productModal').hidden);
  const afterUnrelated=await admin.evaluate(async()=>(await TIMZY_FIREBASE.db.collection('fabricProfiles').doc('legacy-price-review').get()).data());
  assert.equal(afterUnrelated.weight,persistedDimensions.weight);
  console.log('PASS: width and weight edit, exact Firestore roundtrip and unrelated edit without changing existing rules.');

    const shop=await page(false,{width:390,height:844});
  for(const row of manifest.references){
   await shop.goto(base+'/product.html?id='+row.id);
   await shop.waitForFunction(()=>document.querySelector('#mainImage')?.complete&&document.querySelector('#mainImage').naturalWidth>0);
   await shop.locator('[aria-label="External material reference"]').waitFor();
   assert.equal(await shop.locator('#materialEnquiryBtn').count(),1);
   assert.equal(await shop.locator('.fabric-zoom-trigger').count(),0);
   assert.match(await shop.locator('#mainImage').getAttribute('alt'),/Exact Timzy sample photograph pending/);
   const caption=shop.locator('.product-gallery > .reference-photo-caption');
   assert(await caption.isVisible());assert.match(await caption.textContent(),/Exact Timzy sample photograph pending/);
   assert(await caption.evaluate(el=>el.getBoundingClientRect().top>=el.previousElementSibling.getBoundingClientRect().bottom-1));
  }
  await shop.goto(base+'/product.html?id=legacy-price-review');
  await shop.getByText('150 cm (synthetic fixture)',{exact:true}).waitFor();
  await shop.getByText('180 GSM (synthetic fixture)',{exact:true}).waitFor();
  await shop.locator('#productDetails .reference-photo-caption').waitFor();
  assert.match(await shop.locator('#productDetails .reference-photo-caption').textContent(),/Exact Timzy sample photograph pending/);
  assert.match(await shop.locator('#mainImage').getAttribute('alt'),/Reference photograph only/);
  assert.equal(await shop.locator('#productDetails .fabric-zoom-trigger').count(),0);
  assert.equal(await shop.locator('#materialEnquiryBtn').count(),1);
  await shop.goto(base+'/product.html?id=existing-concept');
  await shop.locator('#productDetails .reference-photo-caption').waitFor();
  assert.match(await shop.locator('#productDetails .reference-photo-caption').textContent(),/not a photograph of a finished Timzy garment/);
  assert.equal(await shop.locator('#productDetails .fabric-zoom-trigger').count(),0);
  await shop.goto(base+'/product.html?id=tf-final-isi-agu-print');
  await shop.waitForFunction(()=>document.querySelector('#productDetails').textContent.includes('not found'));
  assert.deepEqual(errors,[]);
  console.log('PASS: live-like anonymous storefront hides drafts and presents only explicitly labelled reference-category photos with WhatsApp enquiry and no zoom.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));await env.cleanup();}
})().catch(e=>{console.error(e);process.exitCode=1;});

