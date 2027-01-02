const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {sourceFor,placeholder}=require("../assets/js/material-source-links.js");

test("exact published named records get external links; unconfirmed names and drafts do not",()=>{
 const fixture={id:"high-target",name:"High Target",status:"Published",category:"Fabrics",images:[placeholder]};
 assert.equal(sourceFor(fixture).url,"https://phoenixhitarget.net/product/10046/");
 const hollandis={...fixture,id:"hollandis",name:"Hollandis"};
 assert.equal(sourceFor(hollandis).url,"https://wellbornfabrics.com.ng/c/hollandais/");
 for(const patch of [{status:"Draft"},{name:"Different material"},{id:"draft-material"},{category:"Senator"},{images:["actual-photo.jpg"]},{images:[placeholder,"actual-photo.jpg"]}])
   assert.equal(sourceFor({...fixture,...patch}),null);
 const adire={id:"adire",name:"Adire",status:"Published",category:"Fabrics",images:["adire.webp"]};
 assert.equal(sourceFor(adire).credit,"ABORISADEADETONA · CC BY-SA 4.0");
 assert.equal(sourceFor({...adire,status:"Draft"}),null);
 assert.equal(sourceFor({...adire,raw:{sampleListing:true}}),null);
 const manifest=require("../data/material-research.draft.json");
 for(const row of manifest.products.filter(r=>r.id!=="tf-research-ankara")){
   assert.equal(sourceFor(row),null);
   assert.ok(sourceFor({...row,status:"Published"}).url.startsWith("https://"));
 }
 const svg=fs.readFileSync(placeholder,"utf8");
 assert.match(svg,/Sample photograph/);
 assert.match(svg,/pending/);
 assert.doesNotMatch(svg,/<image|https?:\/\/[^"]+\.(?:jpeg|jpg|webp|png)/i);
 const html=fs.readFileSync("product.html","utf8");
 assert.match(html,/material-source-links\.js\?v=4/);
 const script=fs.readFileSync("assets/js/material-source-links.js","utf8");
 assert.doesNotMatch(script,/fetch\(|<iframe|<video|\.innerHTML\s*=/);
});

test("only identified historical or wax category photos with explicit reference badge get pending-sample panel",()=>{
 const fixture={id:"high-target",name:"High Target",status:"Published",category:"Fabrics",badge:"Reference image · enquiry only",images:["assets/img/material-references/wax-print-category.jpg"]};
 assert.match(sourceFor(fixture).referenceCaption,/not|no pattern/);
 assert.equal(sourceFor({...fixture,badge:""}),null);
 const hollandis={...fixture,id:"hollandis",name:"Hollandis",images:["assets/img/material-references/dutch-wax-historical.jpg"]};
 assert.match(sourceFor(hollandis).referenceCaption,/1922 Dutch wax/);
 assert.equal(sourceFor({...hollandis,images:["owner-current.jpg"]}),null);
});
