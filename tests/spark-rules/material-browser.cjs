/* Real DOM + Firestore Emulator. No production credentials or writes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {chromium} = require('playwright');
const {initializeTestEnvironment} = require('@firebase/rules-unit-testing');
const root = process.cwd();
const ownerId='sCkXSrVIlHNGBoufFtirvLBvaTi1';
const manifest=JSON.parse(fs.readFileSync('data/material-variants.draft.json'));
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
   try {const body=fs.readFileSync(file);res.setHeader('Content-Type',({'html':'text/html','js':'text/javascript','json':'application/json','css':'text/css','webp':'image/webp','jpg':'image/jpeg','svg':'image/svg+xml'})[file.split('.').pop()]||'application/octet-stream');res.end(body);}catch{res.writeHead(404);res.end();}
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
   await admin.goto(base+'/admin/index.html');
   await admin.waitForFunction(()=>window.TimzyAdmin?.state.role==='admin');
   await admin.locator('[data-view="products"]').first().click();
   assert(await admin.locator('#seedFabricDrafts').isHidden(),'Legacy actions absent from product workspace');
   await admin.locator('.side-nav [data-view="catalogue"]').click();
   await admin.locator('#legacyCatalogueTools summary').click();
   await admin.locator('#seedFabricDrafts').click();
   await admin.waitForFunction(()=>window.TimzyAdmin.state.products.length===3);
   const drafts=await admin.evaluate(()=>window.TimzyAdmin.state.products);
   assert.equal(drafts.reduce((n,p)=>n+p.variants.length,0),14);
   assert(drafts.every(p=>p.status==='Draft'&&p.price===null&&p.variants.every(v=>v.price===null&&v.stockOnHand===null&&v.sizes.length===0)));
   // Idempotency: existing merchant data stays untouched.
   await admin.evaluate(async()=>{await TIMZY_FIREBASE.db.collection('products').doc('alabamu').update({description:'Merchant-owned description'});});
   await admin.locator('#seedFabricDrafts').click();
   await admin.waitForFunction(()=>window.TimzyAdmin.state.products.find(p=>p.id==='alabamu')?.description==='Merchant-owned description');
   await admin.locator('.side-nav [data-view="products"]').click();
   for(const width of [320,390,768,1280]){
     await admin.setViewportSize({width,height:844});
     assert(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Owner product workspace must not overflow at '+width);
     assert(await admin.locator('#seedMensFabricDrafts').isHidden());
     assert(await admin.locator('#addProductBtn').isVisible());
     assert((await admin.locator('#addProductBtn').boundingBox()).y<340);
     await admin.locator('[data-status-quick="Draft"]').click();
     assert.equal(await admin.locator('#productTable .product-row').count(),3);
     await admin.locator('[data-status-quick="Published"]').click();
     assert.equal(await admin.locator('#productTable .product-row').count(),0);
     await admin.locator('[data-status-quick="All"]').click();
     if(width<=980){
       await admin.locator('.side-nav [data-view="products"]').waitFor({state:'hidden'});
       await admin.locator('#mobileMoreBtn').click();
       await admin.locator('.side-nav [data-view="catalogue"]').waitFor({state:'visible'});
       await admin.keyboard.press('Escape');
       await admin.locator('.side-nav [data-view="catalogue"]').waitFor({state:'hidden'});
       assert(await admin.locator('.side-nav [data-view="catalogue"]').isHidden());
     }
   }
   await admin.setViewportSize({width:1280,height:900});
   await admin.locator('[data-edit-product="sanrose"]').click();
   await admin.waitForFunction(()=>[...document.querySelectorAll('#imagePreviewGrid img')].every(i=>i.complete&&i.naturalWidth===1000));
   assert.equal(await admin.locator('#imagePreviewGrid img').count(),8);
   assert.equal(await admin.locator('[name="price"]').inputValue(),'');
   // Save the unpriced draft through the actual admin form + rules.
   await admin.locator('#productForm').evaluate(f=>f.requestSubmit());
   await admin.waitForFunction(()=>document.querySelector('#productModal').hidden);
   // Owner-only order register through the actual UI; no sale or inventory mutation.
   await admin.locator('.side-nav [data-view="orders"]').click();
   await admin.locator('#newOrderBtn').waitFor();
   await admin.waitForFunction(()=>!document.querySelector('#newOrderBtn').disabled);
   await admin.locator('#newOrderBtn').click();
   await admin.locator('#orderForm [name="customer"]').fill('Emulator Customer');
   await admin.locator('#orderForm [name="items"]').fill('Two yards of selected fabric');
   admin.once('dialog',d=>d.accept());
   await admin.locator('#orderForm [type="submit"]').click();
   await admin.locator('#orderList article').waitFor();
   assert.match(await admin.locator('#orderList').innerText(),/Emulator Customer/);
   await admin.locator('[data-edit-order]').click();
   await admin.locator('#orderForm [name="status"]').selectOption('Confirmed');
   await admin.locator('#orderForm [name="total"]').fill('1000');
   await admin.locator('#orderForm [name="payment"]').selectOption('Paid');
   await admin.locator('#orderForm [name="paymentRef"]').fill('Emulator receipt');
   admin.once('dialog',d=>d.accept());
   await admin.locator('#orderForm [type="submit"]').click();
   await admin.waitForFunction(()=>document.querySelector('#orderList').textContent.includes('Confirmed'));
   const checkOrder=await admin.evaluate(async()=>({
     orders:(await TIMZY_FIREBASE.db.collection('shopOrders').get()).size,
     sales:(await TIMZY_FIREBASE.db.collection('sales').get()).size,
     product:(await TIMZY_FIREBASE.db.collection('products').doc('sanrose').get()).data()
   }));
   assert.equal(checkOrder.orders,1);assert.equal(checkOrder.sales,0);assert.equal(checkOrder.product.status,'Draft');
   assert(checkOrder.product.variants.every(v=>v.stockOnHand===null&&v.price===null));
   await admin.locator('.side-nav [data-view="customers"]').click();
   await admin.locator('#customerRows').getByText('Emulator Customer').waitFor();
   await admin.locator('.side-nav [data-view="reports"]').click();
   await admin.waitForFunction(()=>document.querySelector('#reportOrders').textContent==='1');
   assert(await admin.locator('#reportCatalogue').isVisible());
   await admin.locator('.side-nav [data-view="products"]').click();
   console.log('PASS: Mobile owner workspace across 4 widths, separate tools, draft filters, private order create/update, no sale/stock mutation.');
   // Publication and purchase fixtures exist only inside the emulator.
   await admin.evaluate(async()=>{
     for(const p of window.TimzyAdmin.state.products) await TIMZY_FIREBASE.db.collection('products').doc(p.id).update({status:'Published'});
   });
   console.log('PASS: Admin import, idempotency, eight-image preview and save through Firestore.');
   const shop=await page(false,{width:390,height:844});
   await shop.goto(base+'/shop.html?section=materials');
   await shop.waitForFunction(()=>document.querySelectorAll('#productGrid [data-product-id]').length===3);
   assert.equal(await shop.locator('#productGrid [data-product-id]').count(),3);
   assert(!await shop.locator('#productGrid').textContent().then(s=>s.includes('₦0')));
   for(const product of manifest.products){
     await shop.goto(base+'/product.html?id='+product.id);
     await shop.locator('#fabricColor').waitFor();
     for(let i=0;i<product.variants.length;i++){
       await shop.locator('#fabricColor').selectOption(String(i));
       await shop.waitForFunction(()=>document.querySelector('#mainImage')?.complete&&document.querySelector('#mainImage').naturalWidth===1000);
       assert((await shop.locator('#mainImage').getAttribute('src')).endsWith(product.variants[i].image));
       assert(await shop.locator('[data-purchase-action="bag"]').isDisabled());
       await shop.locator('[data-thumb="'+i+'"]').click();
       assert.equal(await shop.locator('#fabricColor').inputValue(),String(i));
     }
   }
   console.log('PASS: Exactly three mobile material cards and all 14 color/image choices, with unknown purchases blocked.');
   // Browser regression: variant selection, gallery navigation, touch swipe and photographic zoom.
   await shop.goto(base+'/product.html?id=alabamu');
   await shop.locator('.angle-explorer [data-angle-next]').waitFor();
   await shop.locator('#fabricColor').selectOption('1');
   assert.equal(await shop.locator('.angle-explorer [data-angle-status]').textContent(),'Photo 2 of 3 · supplied images');
   assert.equal(await shop.locator('[data-thumb="1"]').getAttribute('aria-pressed'),'true');
   await shop.locator('.angle-explorer [data-angle-next]').click();
   assert.equal(await shop.locator('#fabricColor').inputValue(),'2');
   assert.equal(await shop.locator('.angle-explorer [data-angle-status]').textContent(),'Photo 3 of 3 · supplied images');
   await shop.locator('#mainImage').evaluate(image => {
     const touch = (x, y) => new Touch({identifier:1,target:image,clientX:x,clientY:y});
     image.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[touch(260,200)],targetTouches:[touch(260,200)],changedTouches:[touch(260,200)]}));
     image.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],targetTouches:[],changedTouches:[touch(100,205)]}));
   });
   assert.equal(await shop.locator('#fabricColor').inputValue(),'0','Horizontal swipe wraps to first photo');
   // These particular assets are prepared, recoloured shade examples, not exact sample photos.
   await shop.locator('.editorial-shade-caption').waitFor({state:'visible'});
   assert.equal(await shop.locator('.fabric-zoom-trigger').count(),0);
   console.log('PASS: Mobile fabric gallery colour sync, navigation, swipe and prepared-shade zoom safeguard.');

   // Verified test fixture: color + unit + quantity survive basket and WhatsApp.
   await admin.evaluate(async()=>{
     const ref=TIMZY_FIREBASE.db.collection('products').doc('alabamu');
     const p=(await ref.get()).data();p.variants[0]={...p.variants[0],price:100,stockOnHand:3,sizes:['yard','metre']};await ref.update({variants:p.variants});
   });
   await shop.goto(base+'/product.html?id=alabamu');
   await shop.locator('#selectedSize').selectOption('yard');
   await shop.locator('#selectedQuantity').fill('2');
   await shop.locator('[data-purchase-action="bag"]').click();
   const item=await shop.evaluate(()=>Timzy.cart.list()[0]);
   assert.equal(item.variantColor,'Teal Green');assert.equal(item.size,'yard');assert.equal(item.qty,2);
   await shop.locator('#selectedSize').selectOption('metre');
   await shop.locator('[data-purchase-action="bag"]').click();
   assert.equal(await shop.evaluate(()=>Timzy.cart.list().length),1,'Stock is shared across unit/size basket rows');
   const message=await shop.evaluate(()=>Timzy.checkout.message({name:'Test',phone:'Test'}));
   assert(message.includes('Teal Green — yard x2'));
   assert.equal(await shop.evaluate(()=>Timzy.cart.validationError()),'');
   await admin.evaluate(async()=>{const ref=TIMZY_FIREBASE.db.collection('products').doc('alabamu');const p=(await ref.get()).data();p.variants[0].price=200;await ref.update({variants:p.variants});});
   await shop.goto(base+'/checkout.html');
   await shop.waitForFunction(()=>Timzy.products.some(p=>p.id==='alabamu'));
   assert.match(await shop.evaluate(()=>Timzy.cart.validationError()),/changed price/);
   await shop.locator('#measurements').waitFor({state:'hidden'});
   assert(await shop.locator('#measurementStep').isHidden(),'Fabric-only checkout omits body measurements');
   assert.equal(await shop.evaluate(()=>new FormData(document.querySelector('#checkoutForm')).has('measurement')),false);
   assert(await shop.locator('#cartDrawer').isHidden());
   assert(await shop.locator('#cartDrawer').evaluate(el=>el.inert));
   await shop.locator('[data-open-bag]').click();
   await shop.locator('#cartDrawer').waitFor({state:'visible'});
   assert.equal(await shop.locator('#cartDrawer').getAttribute('aria-hidden'),'false');
   assert(await shop.locator('#cartDrawer').evaluate(el=>el.open&&el.matches(':modal')),'Native modal keeps page context inaccessible');
   try { await shop.waitForFunction(()=>document.activeElement===document.querySelector('[data-cart-close]'),null,{timeout:5000}); }
   catch(error){ console.error('Bag focus state',await shop.evaluate(()=>{const active=document.activeElement,drawer=document.querySelector('#cartDrawer'),close=drawer.querySelector('[data-cart-close]');return {active:active?.tagName,activeId:active?.id,activeClass:active?.className,drawerHTML:drawer.outerHTML.slice(0,240),closeVisibility:getComputedStyle(close).visibility,closeDisplay:getComputedStyle(close).display,closeInertAncestor:!!close.closest('[inert]'),hiddenAncestor:!!close.closest('[hidden]')};}));throw error; }
   assert(await shop.locator('[data-cart-close]').evaluate(el=>document.activeElement===el));
   await shop.keyboard.press('Shift+Tab');
   assert(await shop.locator('#cartWhatsApp').evaluate(el=>document.activeElement===el),'Drawer focus wraps');
   await shop.keyboard.press('Escape');
   await shop.locator('#cartDrawer').waitFor({state:'hidden'});
   assert(await shop.locator('[data-open-bag]').evaluate(el=>document.activeElement===el),'Escape returns focus to shopping bag');
   // Discovery details are isolated test fixtures, never invented live claims.
   await admin.evaluate(async()=>{
     for(const id of ['alabamu','sanrose']) await TIMZY_FIREBASE.db.collection('fabricProfiles').doc(id).set({composition:'Test composition',weight:'Test weight',feel:'Test feel',breathability:'Test airflow',care:'Test care',uses:'Test use',videoUrl:'https://example.com/fabric.mp4',occasions:['work']});
   });
   await shop.goto(base+'/shop.html?section=materials');
   await shop.locator('.showcase-card').first().waitFor();
   assert(await shop.locator('#studioOccasion').isHidden(),'Fabric tools start collapsed');
   assert(await shop.locator('#search').isHidden(),'Search starts collapsed');
   assert(await shop.locator('#fabricDiscovery').isVisible());
   assert(await shop.locator('body').evaluate(e=>e.classList.contains('collection-materials')));
   await shop.locator('#fabricColourFilter').selectOption('Black');
   assert.equal(await shop.locator('#productGrid [data-product-id]').count(),1,'Only catalogue-labelled black variety');
   await shop.locator('#fabricClear').click();
   assert.equal(await shop.locator('#productGrid [data-product-id]').count(),3,'Clear resets fabric results');
   await shop.locator('#fabricOccasionFilter').selectOption('work');
   assert.equal(await shop.locator('#productGrid [data-product-id]').count(),2,'Visible quick occasion matches recorded merchant tags');
   await shop.locator('#fabricClear').click();
   await shop.locator('.material-studio--disclosure summary').click();
   await shop.locator('#compareFirst').selectOption('alabamu');
   await shop.locator('#compareSecond').selectOption('sanrose');
   await shop.locator('#compareFabrics').click();
   assert((await shop.locator('#studioComparison').textContent()).includes('Test composition'));
   await shop.locator('#studioOccasion').selectOption('work');
   assert.equal(await shop.locator('#productGrid [data-product-id]').count(),2);
   await shop.locator('#studioOccasion').selectOption('graduation');
   assert.equal(await shop.locator('#productGrid [data-product-id]').count(),0);
   assert.match(await shop.locator('#studioStatus').textContent(),/No materials are tagged/);
   await shop.locator('#chips [data-category="Outfits"]').click();
   assert(await shop.locator('.material-studio--disclosure').isHidden());
   await shop.locator('#chips [data-category="Materials"]').click();
   assert(await shop.locator('#studioOccasion').isHidden());
   assert.equal(await shop.locator('#productGrid [data-product-id]').count(),3,'Previous occasion filter cleared on switch');
   await shop.goto(base+'/product.html?id=alabamu');
   await shop.locator('#createFabricLook').waitFor();
   assert.equal(await shop.locator('video.studio-video').count(),1);
   await shop.locator('#fabricColor').selectOption('1');
   await shop.locator('#createFabricLook').click();
   await shop.locator('#styleBriefForm').waitFor();
   assert.equal(await shop.locator('#styleBriefForm [name="material"]').inputValue(),'alabamu');
   assert.equal(await shop.locator('#styleBriefForm [name="color"]').inputValue(),'Black');
   assert.equal(await shop.locator('.floating-whatsapp').getAttribute('href'),'https://wa.me/2347062607455');
   await shop.locator('#styleBriefForm [name="idea"]').fill('A test style idea');
   await shop.locator('#saveStyleBrief').click();
   await shop.reload();
   await shop.locator('#styleBriefForm').waitFor();
   assert.equal(await shop.locator('#styleBriefForm [name="idea"]').inputValue(),'A test style idea');
   await shop.locator('#clearStyleBrief').click();
   assert.equal(await shop.evaluate(()=>localStorage.getItem('timzy.styleBrief.v1')),null);
   console.log('PASS: Merchant fabric specs/video, comparison, honest occasion filtering, color-aware brief links, local save/reload/clear.');
   // Legacy product size IDs remain accepted by shared checkout validation.
   await admin.evaluate(async()=>TIMZY_FIREBASE.db.collection('products').doc('legacy').set({name:'Existing outfit',category:'Senator',status:'Published',price:500,sizes:'M, L'}));
   await shop.goto(base+'/product.html?id=legacy');
   await shop.locator('#selectedSize').selectOption('M');
   await shop.evaluate(()=>Timzy.cart.save([]));
   await shop.locator('[data-purchase-action="bag"]').click();
   assert.equal(await shop.evaluate(()=>Timzy.cart.validationError()),'');
   await shop.goto(base+'/checkout.html');
   await shop.waitForFunction(()=>Timzy.products.some(p=>p.id==='legacy'));
   assert(await shop.locator('#measurements').isVisible(),'Garment checkout retains measurements');
   assert(await shop.locator('#measurementStep').isVisible());
   // The actual home and shop entrypoints, tested at small phone, regular phone, tablet and desktop widths.
   for (const width of [320,390,768,1280]) {
     await shop.setViewportSize({width,height:844});
     for (const route of ['/index.html','/shop.html']) {
       await shop.goto(base+route);
       await shop.locator('.showcase-card').first().waitFor();
       assert(await shop.locator('#search').isHidden());
       assert(await shop.getByText('Choose a collection',{exact:true}).isVisible());
       const tabs=shop.locator('#chips button');
       assert.equal(await tabs.count(),2);
       assert.equal(await tabs.nth(0).getAttribute('aria-pressed'),'true');
       assert.equal(await tabs.nth(1).getAttribute('aria-pressed'),'false');
       for(const tab of await tabs.all()){
         const box=await tab.boundingBox(),style=await tab.evaluate(el=>({border:getComputedStyle(el).borderTopWidth,color:getComputedStyle(el).borderTopColor,controls:el.getAttribute('aria-controls')}));
         assert(box.width>=120&&box.height>=44,`Two full-size tap targets: ${route} ${width}`);
         assert(style.border!=='0px'&&style.color!=='rgba(0, 0, 0, 0)'&&style.controls==='productGrid','Both collection choices visually and semantically actionable');
       }
       assert((await shop.locator('.showcase-card').first().boundingBox()).y < 320, `${route} ${width}: first outfit should appear near the top`);
       assert(await shop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
       await shop.locator('#shopDiscovery summary').click();
       await shop.locator('#search').fill('no-such-product');
       assert.equal(await shop.locator('.showcase-card').count(),0);
       await shop.locator('#chips [data-category="Materials"]').click();
       assert(await shop.locator('#search').isHidden());
       assert.equal(await shop.locator('#search').inputValue(),'');
       assert(await shop.locator('#studioOccasion').isHidden());
       assert(await shop.locator('#fabricDiscovery').isVisible());
       for(const filter of await shop.locator('.fabric-discovery__filters select').all()) assert((await filter.boundingBox()).height>=44);
       assert.equal(await tabs.nth(0).getAttribute('aria-pressed'),'false');
       assert.equal(await tabs.nth(1).getAttribute('aria-pressed'),'true');
       assert.equal(await shop.locator('.showcase-card').count(),3);
       assert((await shop.locator('.showcase-card').first().boundingBox()).y < (width<=480?410:360), `${route} ${width}: materials should appear near the top`);
       assert(await shop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
       await shop.locator('.saved-look-btn').first().click();
       await shop.locator('#shopDiscovery summary').click();
       await shop.locator('#savedLooksFilter').click();
       assert.equal(await shop.locator('.showcase-card').count(),1);
       await shop.locator('.saved-look-btn').first().click();
       await shop.locator('#chips [data-category="Outfits"]').click();
       assert(await shop.locator('.showcase-card').count()>0);
       assert(await shop.locator('.material-studio--disclosure').isHidden());
       assert(await shop.locator('#fabricDiscovery').isHidden());
       assert(!(await shop.locator('body').evaluate(e=>e.classList.contains('collection-materials'))));
     }
   }
   await shop.setViewportSize({width:390,height:844});
   console.log('PASS: Product-first home and shop, four screen widths, collapsed search and fabric tools, category switching, saved looks and no horizontal overflow.');
   // Public entrypoint smoke: homepage remains the store and essential routes render on mobile.
   await shop.goto(base+'/index.html');
   await shop.locator('#productGrid').waitFor();
   assert(await shop.locator('body.page-shop').count()===1,'Homepage should render the storefront');
   for (const route of ['/shop.html','/checkout.html','/contact.html','/training.html','/build-your-style.html']) {
     const response = await shop.goto(base+route);
     assert.equal(response.status(),200,route+' should load');
     assert(await shop.locator('body').isVisible(),route+' should render');
   }
   // Public settings fixture proves training registration routes to current CMS WhatsApp number.
   await admin.evaluate(()=>TIMZY_FIREBASE.db.collection('publicSettings').doc('contact').set({phone:'07012345678',whatsapp:'07012345678',email:'',address:'',hours:'',mapsUrl:'',instagramUrl:'',facebookUrl:'',tiktokUrl:'',updatedAt:firebase.firestore.FieldValue.serverTimestamp()}));
   await shop.goto(base+'/training.html');
   await shop.waitForFunction(()=>document.querySelector('#register a[href]')?.href.startsWith('https://wa.me/2347012345678?'));
   assert(await shop.locator('.floating-whatsapp').getAttribute('href').then(x=>x==='https://wa.me/2347012345678'));
   // Photo-first design studio: genuine catalogue photo fixtures, not invented angle labels.
   await shop.goto(base+'/build-your-look.html');
   await shop.locator('#designWorkbench .design-empty').waitFor();
   assert(!(await shop.locator('#designChoice').count()),'No photo-bearing products: no sample substitution');
   await admin.evaluate(async()=>{
     const products=TIMZY_FIREBASE.db.collection('products');
     const photo={category:'Agbada',status:'Published',price:500,name:'Royal Ivory Agbada',description:'Front embroidery and flowing outer robe',images:['assets/img/hero-agbada-white.jpg','assets/img/hero-senator-grey.jpg']};
     await products.doc('executive-gold-wristwatch').set(photo);
     for(const [id,name] of [['french-lace-premium-bundle','Obsidian Agbada'],['executive-sunglasses','The Majestic Pearl Agbada'],['brocade-senator-fabric','Imperial Teal Agbada']]) await products.doc(id).set({...photo,name});
     await products.doc('studio-out').set({...photo,name:'Black Agbada',status:'Out of Stock'});
     await products.doc('studio-draft').set({...photo,name:'Hidden draft garment',status:'Draft'});
   });
   for(const width of [320,390,768,1280]){
     await shop.setViewportSize({width,height:844});
     await shop.goto(base+'/build-your-look.html?design=executive-gold-wristwatch');
     await shop.locator('#designChoice').waitFor();
     assert.equal(await shop.locator('#designChoice option').count(),5);
     assert.equal(await shop.locator('#designChoice').inputValue(),'executive-gold-wristwatch');
     await shop.waitForFunction(()=>document.querySelector('.design-visual img')?.naturalWidth>0);
     assert((await shop.locator('.design-visual').boundingBox()).y<420,'Reference photo should be near the top');
     assert(await shop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow');
     assert.equal(await shop.locator('#senator3dPreview').getAttribute('open'),null);
     assert.equal(await shop.locator('script[src*="virtual-tailoring-studio"]').count(),0);
     await shop.locator('.design-thumb').nth(1).click();
     assert.match(await shop.locator('.design-caption').textContent(),/photo 2 of 2/i);
     assert.match(await shop.locator('.design-zoom').getAttribute('href'),/hero-senator-grey.jpg$/);
     await shop.locator('.design-concept summary').click();
     await shop.locator('.design-concept img').waitFor();
     assert.match(await shop.locator('.design-concept .design-note').textContent(),/not a photograph/);
     assert.match(await shop.locator('.design-concept img').getAttribute('src'),/royal-ivory-wearing-concept.webp$/);
     for(const [id,file] of [['french-lace-premium-bundle','obsidian'],['executive-sunglasses','majestic'],['brocade-senator-fabric','teal']]){
       await shop.locator('#designChoice').selectOption(id);
       assert.equal(await shop.locator('.design-concept img').count(),0,'Concept never loads until opened');
       await shop.locator('.design-concept summary').click();
       await shop.locator('.design-concept img').waitFor();
       assert((await shop.locator('.design-concept img').getAttribute('src')).endsWith(file+'-wearing-concept.webp'));
     }
     await shop.locator('#designChoice').selectOption('studio-out');
     assert.match(await shop.locator('.design-stock').textContent(),/Out of stock/);
     assert(await shop.locator('.design-concept').isHidden());
     await shop.locator('#designFabric').selectOption('alabamu');
     await shop.locator('#designColor').selectOption('Black');
     assert.match(await shop.locator('.design-swatch').textContent(),/Black/);
     await shop.locator('#designAlter0').selectOption('Stand collar');
     await shop.evaluate(()=>{window._message='';window._printed=0;Timzy.whatsapp.send=m=>window._message=m;window.print=()=>window._printed++;window._bag=JSON.stringify(Timzy.cart.list());});
     await shop.getByRole('button',{name:'Prepare WhatsApp enquiry'}).click();
     assert.match(await shop.evaluate(()=>window._message),/Black Agbada[\s\S]*Stand collar[\s\S]*Black[\s\S]*enquiry, not an order/);
     await shop.getByRole('button',{name:'Print design brief'}).click();
     assert.equal(await shop.evaluate(()=>window._printed),1);
     assert(await shop.evaluate(()=>window._bag===JSON.stringify(Timzy.cart.list())),'Enquiry creates no cart changes');
   }
   await shop.setViewportSize({width:390,height:844});
   console.log('PASS: Photo-first garment references, numbered real photos, labelled AI illustration, published/out-of-stock/draft controls, material colour, requested tailoring details, explicit print and enquiry, no cart mutation, four widths.');
   // A real WebGL browser must render the distinct tailored and textured meshes.
   await shop.goto(base+'/build-your-look.html?studio=1#virtualStudio');
   await shop.waitForFunction(()=>document.querySelector('#studioRenderLabel')?.textContent==='Interactive 3D',{},{timeout:60000});
   const liveCanvas=shop.locator('#timzy3d canvas:not(#studioStill)');
   assert(await liveCanvas.isVisible());
   await shop.locator('#studioOutfit').selectOption('agbada');await shop.locator('[data-studio-view="0"]').click();await shop.waitForTimeout(200);
   const robeImage=await liveCanvas.screenshot();
   await shop.locator('#studioOutfit').selectOption('long');await shop.waitForTimeout(200);
   const tunicImage=await liveCanvas.screenshot();assert.notDeepEqual(robeImage,tunicImage,'Actual 3D garment switch changes the render');
   for(const style of ['short','polo','agbada','long']){await shop.locator('#studioOutfit').selectOption(style);await shop.locator('#studioColor').selectOption('navy');await shop.locator('[data-studio-view="1.5708"]').click();await shop.locator('[data-studio-view="3.14159"]').click();assert(await liveCanvas.isVisible());}
   await shop.locator('#studioBuild').selectOption('broad');await shop.locator('#studioTrouserStyle').selectOption('relaxed');await shop.locator('#studioShoeStyle').selectOption('tall');await shop.locator('[data-studio-zoom="0.2"]').click();await shop.locator('[data-studio-zoom="reset"]').click();
   assert(await shop.locator('#studioSave').isEnabled());
   // Block external 3D libraries: the honest rendered views must remain interactive.
   const fallback=await page(false,{width:390,height:844});
   await fallback.route('https://cdn.jsdelivr.net/npm/three@0.160.1/**',r=>r.abort());
   await fallback.goto(base+'/build-your-look.html?studio=1#virtualStudio');
   await fallback.waitForFunction(()=>document.querySelector('#studioRenderLabel')?.textContent.includes('three views'));
   await fallback.locator('#studioStill.is-ready').waitFor();
   assert(await fallback.locator('#studioBuild').isDisabled());
   const state=()=>fallback.locator('#studioStill').evaluate(c=>c.toDataURL());
   const defaultView=await state();
   await fallback.locator('#studioColor').selectOption('forest');await fallback.waitForFunction(old=>document.querySelector('#studioStill').classList.contains('is-ready')&&document.querySelector('#studioStill').toDataURL()!==old,defaultView);
   const tinted=await state();
   await fallback.locator('#studioOutfit').selectOption('short');await fallback.waitForFunction(old=>document.querySelector('#studioStill').classList.contains('is-ready')&&document.querySelector('#studioStill').toDataURL()!==old,tinted);
   const front=await state();await fallback.locator('[data-studio-view="1.5708"]').click();await fallback.waitForFunction(old=>document.querySelector('#studioStill').classList.contains('is-ready')&&document.querySelector('#studioStill').toDataURL()!==old,front);
   await fallback.locator('#studioSave').click();assert(await fallback.locator('#studioStatus').textContent().then(x=>x.includes('saved')));
   console.log('PASS: actual WebGL garment switching, rotations, build, trousers and footwear; colourized rendered fallback with library unavailable.');
   // Actual admin UI: hosted image checks, private create-only import and repeat safety.
   await admin.locator('.side-nav [data-view="catalogue"]').click();
   await admin.locator('#legacyCatalogueTools summary').click();
   await admin.locator('#prepareAtelierDrafts').waitFor();
   admin.once('dialog',d=>d.accept());
   await admin.locator('#prepareAtelierDrafts').click();
   await admin.waitForFunction(()=>document.querySelector('#atelierDraftStatus')?.textContent.includes('10 new outfit concept drafts created'));
   await admin.waitForFunction(()=>window.TimzyAdmin.state.products.filter(p=>p.id.startsWith('tf-atelier-')).length===10);
   const newDrafts=await admin.evaluate(()=>window.TimzyAdmin.state.products.filter(p=>p.id.startsWith('tf-atelier-')));
   assert.equal(newDrafts.length,10);
   assert(newDrafts.every(p=>p.status==='Draft'&&p.price===null&&p.stockOnHand===null&&p.sizes===''));
   admin.once('dialog',d=>d.accept());
   await admin.locator('#prepareAtelierDrafts').click();
   await admin.waitForFunction(()=>document.querySelector('#atelierDraftStatus')?.textContent.includes('10 matching records preserved'));
   await shop.goto(base+'/build-your-look.html');
   await shop.locator('#designChoice').waitFor();
   assert(!(await shop.locator('#designChoice option').evaluateAll(opts=>opts.some(o=>o.value.startsWith('tf-atelier-')))),'Private concepts excluded from public design selector');
   console.log('PASS: Actual admin button, hosted images, ten unpriced private drafts, repeat import and public selector exclusion.');
   // Verify the real owner repair action plus honest pending-sample product presentation.
   const namedRepair=require('../../data/material-catalogue-repair.json').entries.filter(r=>['high-target','hollandis'].includes(r.id));
   await admin.goto(base+'/admin/index.html');
   await admin.waitForFunction(()=>window.TimzyAdmin?.state.role==='admin');
   await admin.evaluate(async entries=>{
     const products=TIMZY_FIREBASE.db.collection('products');
     for(const r of entries) await products.doc(r.id).set({
       name:r.name,category:'Fabrics',status:'Draft',price:0,salePrice:0,stockOnHand:0,quantity:0,
       description:r.expectedDescription,images:r.expectedImages,imageSource:r.expectedImageSource
     });
     await products.doc('draft-material').set({name:'Draft Material',category:'Fabrics',status:'Draft',price:0});
   },namedRepair);
   await admin.locator('[data-view="products"]').first().click();
   admin.once('dialog',d=>d.accept());
   await admin.locator('.side-nav [data-view="catalogue"]').click();
   await admin.locator('#legacyCatalogueTools summary').click();
   await admin.locator('#repairMaterialCatalogue').click();
   await admin.waitForFunction(()=>document.querySelector('#materialRepairStatus').textContent.includes('Updated:') && document.querySelector('#materialRepairStatus').textContent.split('Guarded/skipped:')[0].includes('high-target') && document.querySelector('#materialRepairStatus').textContent.split('Guarded/skipped:')[0].includes('hollandis'));
   for(const r of namedRepair){
     const val=await admin.evaluate(async id=>(await TIMZY_FIREBASE.db.collection('products').doc(id).get()).data(),r.id);
     assert.equal(val.status,'Published');assert.equal(val.price,0);assert.equal(val.stockOnHand,0);assert.deepEqual(val.images,[r.image]);
     await shop.goto(base+'/product.html?id='+r.id);
     await shop.locator('section[aria-label="External material reference"]').waitFor();
     assert(await shop.locator('#materialEnquiryBtn').isVisible());
     assert.equal(await shop.locator('section[aria-label="External material reference"] a').getAttribute('href'),r.imageSource.sourcePage);
     assert.equal(await shop.locator('section[aria-label="External material reference"] a').getAttribute('rel'),'noopener noreferrer');
     assert((await shop.locator('#mainImage').getAttribute('src')).endsWith(r.image));
     await shop.waitForFunction(()=>document.querySelector('#mainImage')?.complete&&document.querySelector('#mainImage').naturalWidth===720);
     assert.equal(await shop.locator('.fabric-zoom-trigger').count(),0);
     assert.equal(await shop.locator('.angle-explorer').count(),0);
   }
   const unknown=await admin.evaluate(async()=>(await TIMZY_FIREBASE.db.collection('products').doc('draft-material').get()).data());
   assert.equal(unknown.status,'Draft');
   await shop.goto(base+'/product.html?id=draft-material');
   await shop.waitForFunction(()=>document.querySelector('#productDetails').textContent.includes('not found'));
   console.log('PASS: owner-only named sample repair through actual admin UI, zero commerce changes, neutral product visuals, safe external links, no zoom, unnamed draft remains hidden.');
   assert.deepEqual(errors,[]);

   await shop.goto(base+'/checkout.html');
   await shop.waitForFunction(()=>window.Timzy);
   await shop.evaluate(()=>Timzy.cart.save([]));
   await shop.locator('#checkoutEmpty').waitFor();
   assert(await shop.locator('#checkoutForm').isHidden());
   assert(await shop.locator('#checkoutEmpty a').first().isVisible());
   console.log('PASS: Empty checkout safely returns shoppers to collections.');
   console.log('PASS: Chromium mobile storefront, all 14 images/colors, 3 cards, admin draft import/edit/save, idempotency, Firebase writes, blocked unknown commerce, variant basket/WhatsApp, stale price and legacy outfit.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));await env.cleanup();}
})().catch(e=>{console.error(e);process.exitCode=1;});


