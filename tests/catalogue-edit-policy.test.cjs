const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const p=require('../admin/catalogue-edit-policy.js');

test('unpriced drafts save; explicitly enquiry-only custom outfits stay editable without a price',()=>{
 for(const type of ['Ready-Made','Custom Sewing'])assert.equal(p.priceRequired('outfits','Draft',type,''),false);
 assert.equal(p.priceRequired('outfits','Published','Custom Sewing',p.concept),false);
 assert.equal(p.priceRequired('outfits','Published','Custom Sewing',p.reference),false);
 assert.equal(p.priceRequired('outfits','Published','Ready-Made',p.concept),true);
 assert.equal(p.priceRequired('outfits','Published','Custom Sewing',''),true);
 assert.equal(p.priceRequired('materials','Published','Fabric / Material',''),false);
 assert.equal(p.priceRequired('accessories','Published','Accessory',''),true);
 assert.equal(p.sizesRequired('outfits','Draft','Ready-Made'),false);
 assert.equal(p.sizesRequired('outfits','Published','Ready-Made'),true);
});

test('no zero price claim and existing variant prices survive unchanged parent prices',()=>{
 assert.equal(p.effective(0,0),null);assert.equal(p.effective(null,''),null);
 assert.equal(p.effective(8000,0),8000);assert.equal(p.effective(9000,8000),8000);
 assert.equal(p.variantPrice({price:6500},8000,8000,true),6500);
 assert.equal(p.variantPrice({price:null},8000,8000,true),null);
 assert.equal(p.variantPrice({price:6500},9000,8000,true),9000);
 assert.equal(p.variantPrice({price:null},null,null,false),null);
 assert.equal(p.variantPrice({},8000,8000,true),8000);
});

test('owner editor exposes explicit badge, statuses and source credit',()=>{
 const html=fs.readFileSync('admin/index.html','utf8'),js=fs.readFileSync('admin/admin.js','utf8');
 assert.match(html,/productStatusFilter/);assert.match(html,/Drafts for review/);
 assert.match(html,/Design concept · enquiry only/);assert.match(html,/Reference image · enquiry only/);
 assert.match(html,/name="imageSource"/);assert.match(html,/Add variety \/ colour/);
 assert.match(js,/elements.status.value = "Draft"/);assert.match(js,/catalogueEdit.priceRequired/);
 assert.match(js,/catalogueEdit.variantPrice/);assert.match(js,/productResultCount/);
});
