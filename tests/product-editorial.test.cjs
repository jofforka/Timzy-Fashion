const assert=require('node:assert/strict');
const test=require('node:test');
const editorial=require('../assets/js/product-editorial.js');
const reference={name:'Velvet reference',status:'Published',badge:'Reference image · enquiry only',variants:[{color:'Royal blue (reference only)',sizes:['Yard'],price:null,stockOnHand:null,img:'assets/image.webp'},{color:'Red (reference only)',sizes:['Metre','Yard'],price:12000,stockOnHand:3}]};
test('reference prices and availability are never fabricated',()=>{
 let s=editorial.selection(reference,0);
 assert.equal(editorial.priceLabel(reference,s,'Yard'),'Enquire for price');
 assert.equal(editorial.stockLabel(reference,s),'Confirm sample and availability');
 s=editorial.selection(reference,1);
 assert.equal(editorial.priceLabel(reference,s,'Yard'),'Listed quote: ₦12,000 / yard');
 assert.equal(editorial.priceLabel(reference,s,''),'Listed quote: ₦12,000 / selected unit');
 assert.equal(editorial.stockLabel(reference,s),'Confirm sample and availability');
});
test('explicit recorded units and availability only',()=>{
 const p={name:'Fabric',status:'Published',price:8000,stockOnHand:70,sizes:'Price per yard'};
 const s=editorial.selection(p,0);
 assert.equal(editorial.priceLabel(p,s,''),'₦8,000 / yard');
 assert.equal(editorial.stockLabel(p,s),'In stock · 70 units recorded');
 assert.equal(editorial.stockLabel({...p,status:'Out of Stock'},s),'Out of stock · ask about restock');
 assert.equal(editorial.priceLabel({...p,sizes:'Custom'},editorial.selection({...p,sizes:'Custom'},0),''),'₦8,000 · confirm selling unit');
 assert.equal(editorial.stockLabel(p,{stock:null}),'Availability to be confirmed');
 assert.equal(editorial.priceLabel(reference,editorial.selection(reference,99),''),'Enquire for price');
});
test('quote and swatch requests include colour, selected unit and optional quantity',()=>{
 const select=editorial.selection(reference,1);
 const message=editorial.enquiryMessage(reference,select,'Yard','3','quote');
 assert.match(message,/Reference \/ colour: Red \(reference only\)/);
 assert.match(message,/Desired fabric quantity: 3 Yard/);
 assert.match(message,/Selling unit: Yard/);
 assert.match(message,/reference photographs, not a confirmed stocked sample/);
 assert.match(message,/not an order or reservation/);
 const swatch=editorial.enquiryMessage(reference,select,'Metre','','swatch');
 assert.match(swatch,/whether a sample swatch is available, any cost/);
 assert.match(swatch,/Desired fabric quantity: Please advise/);
 assert(!swatch.includes('₦'));
 assert(!editorial.safeQuantity('2.3'));
 assert(!editorial.safeQuantity(''));
});

test('prepared shade assets and explicit references cannot be enlarged as exact photographs',()=>{
 const {photoKind}=require('../assets/js/fabric-zoom.js');
 const prepared='assets/img/materials/alabamu--black.webp',supplied='https://example.test/exact.jpg';
 assert.equal(photoKind({images:[prepared]},prepared),'prepared-shade');
 assert.equal(photoKind({images:[supplied],variants:[{image:supplied,imageStatus:'prepared-shade-unverified'}]},supplied),'prepared-shade');
 assert.equal(photoKind({images:[supplied],badge:'Reference image · enquiry only'},supplied),'reference');
 assert.equal(photoKind({images:[supplied],raw:{sampleListing:true}},supplied),'sample');
 assert.equal(photoKind({images:[supplied]},'assets/img/product-photo-unavailable.svg'),'missing');
 assert.equal(photoKind({images:[supplied]},supplied),'supplied');
});
