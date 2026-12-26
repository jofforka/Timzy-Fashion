/* Owner catalogue editor policy; shared with deterministic regression checks. */
(function(root){
 "use strict";
 const concept="Design concept · enquiry only", reference="Reference image · enquiry only";
 const enquiryBadge=badge=>[concept,reference].includes(badge);
 const amount=value=>value==null||String(value).trim()===""||!Number.isFinite(Number(value))||Number(value)<=0?null:Number(value);
 function effective(price,salePrice){return amount(salePrice)??amount(price);}
 function priceRequired(section,status,type,badge){
   return status==="Published"&&section!=="materials"&&!(section==="outfits"&&type==="Custom Sewing"&&enquiryBadge(badge));
 }
 function sizesRequired(section,status,type){
   return section==="outfits"&&type==="Ready-Made"&&status!=="Draft";
 }
 function variantPrice(variant,currentEffective,previousEffective,isEditing){
   if(isEditing&&currentEffective===previousEffective&&Object.hasOwn(variant,"price")) {
      const known=variant.price==null||variant.price===""?null:Number(variant.price);
      if(known===null||(Number.isFinite(known)&&known>=0))return known;
   }
   return currentEffective;
 }
 const api={concept,reference,enquiryBadge,effective,priceRequired,sizesRequired,variantPrice};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 else root.TimzyCatalogueEditPolicy=api;
})(typeof globalThis!=="undefined"?globalThis:this);
