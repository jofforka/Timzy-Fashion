const {test}=require('node:test'),assert=require('node:assert/strict');
const {designs,materials,gallery,options,safePhoto,wearingConcept,illustrative}=require('../assets/js/design-studio');
const row=(extra={})=>({id:'photo',name:'Royal Ivory Agbada',category:'Agbada',status:'Published',images:['assets/img/hero-agbada-white.jpg'],...extra});
test('only actual published records with usable images appear as design references',()=>{
 const all=[row(),row({id:'out',status:'Out of Stock'}),row({id:'draft',status:'Draft'}),row({id:'demo',raw:{sampleListing:true}}),row({id:'blank',images:[]}),row({id:'bad',images:['javascript:alert(1)']}),row({id:'material',category:'Materials'}),row({id:'shoe',category:'Shoes'})];
 assert.deepEqual(designs(all).map(p=>p.id),['photo','out']);
 assert.deepEqual(designs([row({images:[]})]),[]);
 assert.deepEqual(materials(all).map(p=>p.id),['material']);
});
test('gallery references only actual unique catalogue images and rejects unsafe schemes',()=>{
 assert.equal(safePhoto('javascript:alert(1)'),'');
 assert.equal(safePhoto('https://user:secret@example.com/x.jpg'),'');
 assert.equal(safePhoto('http://untrusted.test/x.jpg'),'');
 assert.deepEqual(gallery(row({images:['assets/img/a.jpg','assets/img/a.jpg','https://example.com/b.webp','data:image/png;base64,abc']})),['https://timzyfashion.store/assets/img/a.jpg','https://example.com/b.webp']);
 assert.deepEqual(options(row()).map(x=>x[0]),['Inner tunic neckline','Inner tunic cuffs','Embroidery / detailing','Outer robe length']);
 assert.equal(options(row({name:'Senator',category:'Senator'}))[0][0],'Neckline / collar');
});

test('illustrative wearing concepts match only exact published design records',()=>{
 const cases=[['executive-gold-wristwatch','Royal Ivory Agbada','royal-ivory'],['french-lace-premium-bundle','Obsidian Agbada','obsidian'],['executive-sunglasses','The Majestic Pearl Agbada','majestic'],['brocade-senator-fabric','Imperial Teal Agbada','teal']];
 for(const [id,name,file] of cases){
  assert.equal(wearingConcept(row({id,name})),'assets/img/design-studio/'+file+'-wearing-concept.webp');
  assert.equal(wearingConcept(row({id,name,status:'Draft'})),'');
  assert.equal(wearingConcept(row({id,name,status:'Out of Stock'})),'');
  assert.equal(wearingConcept(row({id,name,category:'Materials'})),'');
  assert.equal(wearingConcept(row({id,name:'Wrong product'})),'');
  assert.equal(wearingConcept(row({id,name,raw:{sampleListing:true}})),'');
 }
});

test('AI concept provenance is not presented as an actual garment photo',()=>{
 assert.equal(illustrative(row()),false);
 assert.equal(illustrative(row({badge:'Design concept · enquiry only'})),true);
 assert.equal(illustrative(row({raw:{imageSource:{type:'AI-generated original design concept'}}})),true);
});
