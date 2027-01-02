/* Responsive real DOM checks with isolated, clearly synthetic fixtures.
 * No Firestore, credentials, live data writes, orders, or external sends. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const root=process.cwd();
const art=process.env.TIMZY_ARTIFACT_DIR;
const refA='assets/img/material-references/jaybecks/cream-velvet-silk-fabric.webp';
const refB='assets/img/material-references/jaybecks/royal-blue-velvet-silk-fabric.webp';
const prepared='assets/img/materials/alabamu--teal-green.webp';
const reference={id:'editorial-reference-fixture',name:'Velvet reference collection',status:'Published',category:'Fabrics',badge:'Reference image · enquiry only',description:'Synthetic product fixture using an approved supplier reference photograph, not Timzy stock.',price:null,sizes:'Yard',images:[refA,refB],variants:[{id:'cream',color:'Cream (reference only)',image:refA,price:null,stockOnHand:null,sizes:['Yard']},{id:'blue',color:'Royal blue (reference only)',image:refB,price:null,stockOnHand:null,sizes:['Yard']}]};
const swatchExact={id:'editorial-supplied-fixture',name:'Supplied cloth test fixture',status:'Published',category:'Fabrics',description:'Synthetic fixture only, for exact-photo presentation behavior.',price:8000,stockOnHand:5,sizes:'Yard',images:[refA],color:'Cream'};
const preparedFixture={...swatchExact,id:'editorial-prepared-fixture',name:'Prepared shade test fixture',images:[prepared],variants:[{id:'teal',color:'Teal',image:prepared,price:8000,stockOnHand:3,sizes:['Yard']}]};
const stockUnknown={...swatchExact,id:'editorial-unknown-fixture',name:'Unknown stock fixture',stockOnHand:null};
const outfitSource=JSON.parse(fs.readFileSync('data/products.json')).find(p=>p.category==='Senator'&&p.images?.length)||JSON.parse(fs.readFileSync('data/products.json'))[0];
const outfit={...outfitSource,id:'editorial-outfit-fixture',name:'Outfit fixture',category:'Senator',status:'Published',price:90000,sizes:'Custom',measurementRequired:true};
const groupedSource=JSON.parse(fs.readFileSync('data/mens-fabric-drafts.json')).products.find(r=>r.id==='tf-men-isi-agu');
const grouped={...groupedSource,id:'editorial-grouped-isi-agu-fixture',status:'Published'};
const fixtures=[reference,swatchExact,preparedFixture,stockUnknown,outfit,grouped];
const fixtureProfile={composition:'Fixture textile composition',weight:'Fixture weight',width:'Fixture width',feel:'Fixture drape and texture',care:'Fixture care',uses:'Fixture uses',occasions:['work'],videoUrl:'https://example.test/drape.mp4'};
const stub=`window.TIMZY_FIREBASE={db:{collection(name){return {where(){return this;},async get(){return {docs:${JSON.stringify(fixtures)}.map(x=>({id:x.id,data:()=>x}))};},doc(){return {async get(){return {exists:true,data:()=>(${JSON.stringify(fixtureProfile)})};},onSnapshot(cb){cb({exists:false});}};}};}}};`;
(async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+decodeURIComponent(pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
  try{const data=fs.readFileSync(file);res.setHeader('Content-Type',({'html':'text/html','js':'text/javascript','json':'application/json','css':'text/css','webp':'image/webp','jpg':'image/jpeg','svg':'image/svg+xml','png':'image/png'})[file.split('.').pop()]||'application/octet-stream');res.end(data);}catch{res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 let browser;
 try{browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});}catch(e){await new Promise(resolve=>server.close(resolve));throw e;}
 const errors=[];
 try{
  for(const width of [320,390,768,1280]){
   const context=await browser.newContext({viewport:{width,height:width<800?844:900}});
   await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===base){
      if(url.pathname==='/assets/js/firebase.js')return route.fulfill({body:stub,contentType:'text/javascript'});
      return route.continue();
    }
    if(url.hostname==='www.gstatic.com')return route.fulfill({body:'',contentType:'text/javascript'});
    return route.abort();
   });
   await context.addInitScript(()=>{window.__preparedRequests=[];window.open=(url)=>{window.__preparedRequests.push(String(url));return null;};});
   const page=await context.newPage();page.on('pageerror',e=>{errors.push(e.message);console.error('Page error:',e.message);});
   await page.goto(base+'/product.html?id='+reference.id);
   await page.locator('.fabric-editorial-page .editorial-price-value').waitFor();
   await page.waitForFunction(()=>document.querySelector('#mainImage')?.complete&&document.querySelector('#mainImage').naturalWidth>0);
   assert.equal(await page.locator('.editorial-price-value').textContent(),'Enquire for price');
   assert.equal(await page.locator('.editorial-stock').textContent(),'Confirm sample and availability');
   assert.match(await page.locator('.reference-photo-caption').textContent(),/Exact Timzy sample photograph pending/);
   assert.equal(await page.locator('.fabric-zoom-trigger').count(),0);
   assert.equal(await page.locator('button[data-purchase-action]').count(),0);
   assert.equal(await page.locator('.editorial-swatch').count(),2);
   await page.getByRole('button',{name:'Royal blue (reference only)',exact:true}).click();
   assert.equal(await page.locator('#fabricColor').inputValue(),'1');
   assert.match(await page.locator('#mainImage').getAttribute('src'),/royal-blue-velvet/);
   assert.equal(await page.locator('.editorial-swatch[aria-pressed="true"]').textContent(),'Royal blue (reference only)');
   await page.locator('#enquiryQuantity').fill('3');
   await page.locator('#materialEnquiryBtn').click();
   await page.locator('#requestFabricSwatch').click();
   const requests=await page.evaluate(()=>window.__preparedRequests.map(u=>new URL(u).searchParams.get('text')));
   assert.equal(requests.length,2);
   assert.match(requests[0],/Royal blue \(reference only\)/);
   assert.match(requests[0],/Desired fabric quantity: 3 Yard/);
   assert.match(requests[0],/not an order or reservation/);
   assert.match(requests[1],/whether a sample swatch is available, any cost/);
   assert.match(await page.locator('#fabricEnquiryStatus').textContent(),/No order has been placed/);
   assert.equal(await page.evaluate(()=>Timzy.cart.list().length),0);
   assert.equal(await page.locator('.studio-video source').getAttribute('src'),'https://example.test/drape.mp4');
   assert.match(await page.locator('.studio-specs').textContent(),/Fixture textile composition/);
   if(await page.evaluate(()=>Object.hasOwn(window.TimzyFabric.fields,'width')))assert.match(await page.locator('.studio-specs').textContent(),/Fixture width/);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Unexpected horizontal overflow at '+width);
   assert(await page.locator('#requestFabricSwatch').evaluate(e=>e.getBoundingClientRect().height>=44),'Swatch control target at '+width);
   assert.equal(await page.locator('#materialEnquiryBtn').evaluate(e=>getComputedStyle(e).color),'rgb(255, 247, 231)','Primary button uses ivory text against dark surface');
   assert.equal(await page.locator('#enquiryQuantity').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 253, 248)','Length input has an editorial light surface');
   if(art){fs.mkdirSync(art,{recursive:true});await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.screenshot({path:path.join(art,'fabric-reference-'+width+'.png'),fullPage:true});}
   await page.goto(base+'/product.html?id='+grouped.id);
   await page.locator('#fabricVariety').waitFor();
   assert.equal(await page.locator('.editorial-variety-card').count(),3);
   assert.equal(await page.locator('#fabricVariety').inputValue(),'Lion head');
   await page.getByRole('button',{name:'Elephant',exact:true}).click();
   assert.equal(await page.locator('#fabricVariety').inputValue(),'Elephant');
   assert.equal(await page.locator('#fabricColor').inputValue(),'3');
   assert.match(await page.locator('#mainImage').getAttribute('src'),/elephant-ivory/);
   await page.getByRole('button',{name:'Deep green & gold',exact:true}).click();
   assert.equal(await page.locator('#fabricColor').inputValue(),'4');
   assert.match(await page.locator('#mainImage').getAttribute('src'),/elephant-green/);
   assert.equal(await page.locator('.editorial-price-value').textContent(),'Enquire for price');
   await page.locator('#materialEnquiryBtn').click();
   const last=await page.evaluate(()=>new URL(window.__preparedRequests.at(-1)).searchParams.get('text'));
   assert.match(last,/Variety: Elephant\nColour: Deep green & gold/);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Grouped variety overflow at '+width);
   await page.goto(base+'/product.html?id='+preparedFixture.id);
   await page.locator('.editorial-shade-caption').waitFor();
   assert.equal(await page.locator('.fabric-zoom-trigger').count(),0);
   assert.match(await page.locator('.editorial-price-value').textContent(),/₦8,000 \/ yard/);
   assert.match(await page.locator('.editorial-stock').textContent(),/In stock/);
   await page.locator('#selectedSize').selectOption('Yard');
   await page.locator('#selectedQuantity').fill('2');
   await page.locator('[data-purchase-action="bag"]').click();
   const basket=await page.evaluate(()=>Timzy.cart.list());
   assert.equal(basket[0].variantColor,'Teal');
   assert.equal(basket[0].size,'Yard');
   assert.equal(basket[0].qty,2);
   await page.evaluate(()=>Timzy.cart.save([]));
   if(art){await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.screenshot({path:path.join(art,'fabric-priced-'+width+'.png'),fullPage:true});}
   await page.goto(base+'/product.html?id='+swatchExact.id);
   await page.locator('.fabric-zoom-trigger').waitFor();
   assert.equal(await page.locator('.editorial-price-value').textContent(),'₦8,000 / yard');
   await page.locator('.fabric-zoom-trigger').click();
   await page.locator('.fabric-zoom-dialog').waitFor({state:'visible'});
   await page.locator('[data-zoom-in]').click();
   assert.equal(await page.locator('[data-zoom-level]').textContent(),'130%');
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('.fabric-zoom-dialog').evaluate(d=>d.open),false);
   assert(await page.locator('.fabric-zoom-trigger').evaluate(b=>document.activeElement===b),'Modal restores keyboard focus');
   await page.goto(base+'/product.html?id='+stockUnknown.id);
   await page.locator('.editorial-stock').waitFor();
   assert.equal(await page.locator('.editorial-stock').textContent(),'Availability to be confirmed');
   assert(await page.locator('[data-purchase-action="bag"]').isDisabled());
   assert(await page.locator('#requestFabricSwatch').isVisible());
   await page.goto(base+'/product.html?id='+outfit.id);
   await page.locator('#productPurchaseForm').waitFor();
   assert.equal(await page.locator('body.fabric-editorial-page').count(),0);
   assert.equal(await page.locator('#requestFabricSwatch').count(),0);
   assert.match(await page.locator('.product-choice-hint').textContent(),/measurements/);
   await context.close();
   console.log('PASS:',width,'px — reference/price/colour/sample request, no checkout, prepared photo safeguard, recorded variant purchase, exact supplied photo zoom, unknown stock, outfit flow.');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});

