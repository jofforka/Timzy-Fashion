/* Owner catalogue editor policy; shared with deterministic regression checks. */
(function(root){
 "use strict";
 const concept="Design concept · enquiry only", reference="Reference image · enquiry only";
 const enquiryBadge=badge=>[concept,reference].includes(badge);
 const amount=value=>value==null||String(value).trim()===""||!Number.isFinite(Number(value))||Number(value)<=0?null:Number(value);
 function effective(price,salePrice){return amount(salePrice)??amount(price);}
 function priceConflict(price,salePrice){
   const regular=amount(price),sale=amount(salePrice);
   return sale!==null&&(regular===null||sale>regular);
 }
 function canSavePriceChange(next,previous){
   if(!priceConflict(next.price,next.salePrice))return true;
   // Do not silently rewrite existing prices or block unrelated edits to an existing listing.
   // Changing a conflicting price or publishing a draft requires the owner to resolve it.
   return Boolean(previous&&amount(next.price)===amount(previous.price)&&
     amount(next.salePrice)===amount(previous.salePrice)&&
     !(next.status==="Published"&&previous.status!=="Published"));
 }
 function needsReview(product,filter){
   if(filter==="conflict")return priceConflict(product.price,product.salePrice);
   if(filter==="unpriced")return product.variants?.length?product.variants.some(v=>amount(v.price)===null):effective(product.price,product.salePrice)===null;
   if(filter==="reference")return enquiryBadge(product.badge);
   if(filter==="stock")return product.variants?.length?product.variants.some(v=>!Number.isSafeInteger(v.stockOnHand)):!Number.isSafeInteger(product.stockOnHand);
   return true;
 }
 function priceRequired(section,status,type,badge){
   return status==="Published"&&section!=="materials"&&!(section==="outfits"&&type==="Custom Sewing"&&enquiryBadge(badge));
 }
 function sizesRequired(section,status,type){
   return section==="outfits"&&type==="Ready-Made"&&status!=="Draft";
 }
 function variantPrice(variant,currentEffective,previousEffective,isEditing,independent=false){
   if(variant._priceEdited===true){
      const value=variant.price;
      if(value===null||value==="")return null;
      const n=Number(value);
      if(!Number.isFinite(n)||n<=0)throw Error("Enter a positive variety price or leave it blank.");
      return n;
   }
   if((independent||isEditing&&currentEffective===previousEffective)&&Object.hasOwn(variant,"price")) {
      const known=variant.price==null||variant.price===""?null:Number(variant.price);
      if(known===null||(Number.isFinite(known)&&known>=0))return known;
   }
   return independent?null:currentEffective;
 }
 function canPublishMensFabric(p){
   if(p.status!=="Published"||!/^TF-MEN-|^TF-FINAL-ISI-AGU-PRINT$/i.test(String(p.sku||"")))return true;
   const valid=(price,stock)=>amount(price)!==null&&Number.isSafeInteger(stock)&&stock>=0;
   const illustrated=[...(p.images||[]),...(p.variants||[]).map(v=>v.image)].some(path=>/assets\/img\/materials\/mens-drafts\//i.test(String(path||"")));
   if(illustrated&&p.badge!==reference)return false;
   if(p.badge===reference&&String(p.tags||"").split(",").some(t=>t.trim()==="Warehouse sourcing"))return p.variants?.length?p.variants.every(v=>Number.isSafeInteger(v.stockOnHand)&&v.stockOnHand>=0):Number.isSafeInteger(p.stockOnHand)&&p.stockOnHand>=0;
   return p.variants?.length?p.variants.every(v=>valid(v.price,v.stockOnHand)):valid(effective(p.price,p.salePrice),p.stockOnHand);
 }
 const api={canPublishMensFabric,concept,reference,enquiryBadge,effective,priceConflict,canSavePriceChange,needsReview,priceRequired,sizesRequired,variantPrice};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 else root.TimzyCatalogueEditPolicy=api;
})(typeof globalThis!=="undefined"?globalThis:this);


