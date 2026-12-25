/* Owner-triggered narrow catalogue repair: no commerce mutations. */
(function(root) {
  "use strict";
  const pendingPhoto = {"high-target":"https://phoenixhitarget.net/product/10046/","hollandis":"https://wellbornfabrics.com.ng/c/hollandais/"};
  const blankPhoto="assets/img/materials/sample-photo-pending.svg";
  const allowed = {"high-target":"High Target","hollandis":"Hollandis","nigerian-wax":"Nigerian Wax",adire:"Adire","luxury-wool":"LUXURY WOOL",jonkoso:"JONKOSO",alabamu:"Alabamu Viscose Rayon Suiting","tr-superfine":"TR Superfine Eco Friendly by Linkloom"};
  const publish = new Set(["nigerian-wax","adire","luxury-wool","jonkoso","high-target","hollandis"]);
  const blank = v => v == null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length);
  const noCommerce = v => blank(v) || v === 0;
  const absentText = v => v == null || (typeof v === "string" && !v.trim());
  const canonical = v => String(v || "").replace(/^\.\.\//,"");
  const gallery = p => [...new Set([...(Array.isArray(p.images)?p.images:[]),p.image,...Array.from({length:8},(_,i)=>p["image"+(i+1)])].filter(Boolean).map(canonical))].sort();
  function validate(m) {
    if (m?.schemaVersion!==1 || !Array.isArray(m.entries) || m.entries.length!==8 || new Set(m.entries.map(r=>r.id)).size!==8) throw Error("Invalid repair manifest");
    for (const r of m.entries) {
      if (!Object.hasOwn(allowed,r.id)||allowed[r.id]!==r.name||typeof r.expectedDescription!=="string"||typeof r.description!=="string"||!r.description.trim()) throw Error("Invalid repair record");
      if (publish.has(r.id) && !Array.isArray(r.expectedImages)) throw Error("Missing image guard");
      if (Object.hasOwn(pendingPhoto,r.id)) {
        if(r.image!==blankPhoto || r.expectedImages.length!==0 || r.imageSource?.sourcePage!==pendingPhoto[r.id] ||
          typeof r.imageSource?.credit!=="string" || !r.imageSource.credit.includes("not a fabric photograph") ||
          typeof r.imageSource?.changes!=="string" || !r.description.includes("Exact sample photograph pending") ||
          typeof r.expectedImageSource!=="string") throw Error("Invalid pending sample repair");
      } else if (r.image && (!["nigerian-wax","adire"].includes(r.id)||r.expectedImages.length!==0||!/^assets\/img\/materials\/research\/(ankara|adire)\.webp$/.test(r.image)||!r.imageSource?.credit||!r.imageSource?.changes)) throw Error("Invalid image repair");
    }
    return m.entries;
  }
  // Diagnostics are owner-only and restricted to the exact catalogue guard fields.
  const safeText = v => typeof v === "string" ? v.trim().slice(0,100) : v == null ? "(missing)" : "(non-text)";
  const safeGallery = list => list.map(v=>/^assets\/img\/[a-z0-9/_.-]+$/i.test(v)?v:"(non-local image path)").slice(0,10);
  function guardIssues(r,p) {
    if (!p) return ["record not found"];
    const goingLive=publish.has(r.id);
    const issues=[];
    if (p.name!==r.name) issues.push("name (expected "+r.name+"; observed "+safeText(p.name)+")");
    if (p.category!=="Fabrics") issues.push("category (expected Fabrics; observed "+safeText(p.category)+")");
    if (p.storeSection!=="materials" && !(goingLive && absentText(p.storeSection))) issues.push("section (observed "+safeText(p.storeSection)+")");
    if (p.productType!=="Fabric / Material" && !(goingLive && absentText(p.productType))) issues.push("type (observed "+safeText(p.productType)+")");
    if (p.status!==(goingLive?"Draft":"Published")) issues.push("status (observed "+safeText(p.status)+")");
    if (String(p.description||"")!==r.expectedDescription) issues.push("description mismatch");
    if(goingLive){
      if(Object.hasOwn(pendingPhoto,r.id) && String(p.imageSource||"")!==r.expectedImageSource) issues.push("image source mismatch");
      const nonempty=[
        ...["price","salePrice","stockOnHand","quantity"].filter(k=>!noCommerce(p[k])),
        ...["sizes","size","sku","variants","color","colour","fabricType"].filter(k=>!blank(p[k]))
      ];
      if(nonempty.length) issues.push("nonempty fields: "+nonempty.join(", "));
      const observed=gallery(p),expected=r.expectedImages.map(canonical).sort();
      if(JSON.stringify(observed)!==JSON.stringify(expected)) issues.push("gallery (expected "+JSON.stringify(safeGallery(expected))+"; observed "+JSON.stringify(safeGallery(observed))+")");
      if (p.images != null && !Array.isArray(p.images)) issues.push("invalid image gallery type");
    }
    return issues;
  }
  function alreadyApplied(r,p) {
    return !!p && p.name===r.name && p.category==="Fabrics" && p.status==="Published" && p.description===r.description &&
      (!publish.has(r.id)||JSON.stringify(gallery(p))===JSON.stringify((r.image?[r.image]:r.expectedImages).map(canonical).sort()));
  }
  function patchFor(r,p,timestamp) {
    if (guardIssues(r,p).length) return null;
    const goingLive=publish.has(r.id);
    const patch={description:r.description,updatedAt:timestamp};
    if (goingLive) patch.status="Published";
    if (r.image) Object.assign(patch,{images:[r.image],image1:r.image,imageSource:r.imageSource.credit+". "+r.imageSource.changes});
    return patch;
  }
  async function repair({db,collection,manifest,check,timestamp}) {
    const rows=validate(manifest);
    check();
    return db.runTransaction(async tx=>{
      check();
      const refs=rows.map(r=>collection.doc(r.id));
      const snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));
      check();
      const updated=[],skipped=[],diagnostics={};
      rows.forEach((r,i)=>{
        const p=snapshots[i].exists?snapshots[i].data():null;
        const patch=patchFor(r,p,timestamp());
        if (!patch) {skipped.push(r.id);diagnostics[r.id]=alreadyApplied(r,p)?["already applied"]:guardIssues(r,p);return;}
        tx.update(refs[i],patch);updated.push(r.id);
      });
      return {updated,skipped,diagnostics};
    });
  }
  const api={validate,patchFor,guardIssues,repair};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.TimzyMaterialRepair=api;
})(typeof globalThis!=="undefined"?globalThis:this);
