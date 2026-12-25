/* Owner-triggered narrow catalogue repair: no commerce mutations. */
(function(root) {
  "use strict";
  const allowed = {"nigerian-wax":"Nigerian Wax",adire:"Adire","luxury-wool":"LUXURY WOOL",jonkoso:"JONKOSO",alabamu:"Alabamu Viscose Rayon Suiting","tr-superfine":"TR Superfine Eco Friendly by Linkloom"};
  const publish = new Set(["nigerian-wax","adire","luxury-wool","jonkoso"]);
  const blank = v => v == null || v === "" || (Array.isArray(v) && !v.length);
  const canonical = v => String(v || "").replace(/^\.\.\//,"");
  const gallery = p => [...new Set([...(Array.isArray(p.images)?p.images:[]),p.image,...Array.from({length:8},(_,i)=>p["image"+(i+1)])].filter(Boolean).map(canonical))].sort();
  function validate(m) {
    if (m?.schemaVersion!==1 || !Array.isArray(m.entries) || m.entries.length!==6 || new Set(m.entries.map(r=>r.id)).size!==6) throw Error("Invalid repair manifest");
    for (const r of m.entries) {
      if (!Object.hasOwn(allowed,r.id)||allowed[r.id]!==r.name||typeof r.expectedDescription!=="string"||typeof r.description!=="string"||!r.description.trim()) throw Error("Invalid repair record");
      if (publish.has(r.id) && !Array.isArray(r.expectedImages)) throw Error("Missing image guard");
      if (r.image && (!["nigerian-wax","adire"].includes(r.id)||r.expectedImages.length!==0||!/^assets\/img\/materials\/research\/(ankara|adire)\.webp$/.test(r.image)||!r.imageSource?.credit||!r.imageSource?.changes)) throw Error("Invalid image repair");
    }
    return m.entries;
  }
  function patchFor(r,p,timestamp) {
    if (!p||p.name!==r.name||p.category!=="Fabrics"||p.storeSection!=="materials"||p.productType!=="Fabric / Material") return null;
    const goingLive=publish.has(r.id);
    if (p.status !== (goingLive?"Draft":"Published") || String(p.description||"")!==r.expectedDescription) return null;
    if (goingLive && (!["price","salePrice","stockOnHand","sizes","sku","variants","color","fabricType"].every(k=>blank(p[k]))||JSON.stringify(gallery(p))!==JSON.stringify(r.expectedImages.map(canonical).sort()))) return null;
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
      const updated=[],skipped=[];
      rows.forEach((r,i)=>{
        const patch=snapshots[i].exists&&patchFor(r,snapshots[i].data(),timestamp());
        if (!patch) {skipped.push(r.id);return;}
        tx.update(refs[i],patch);updated.push(r.id);
      });
      return {updated,skipped};
    });
  }
  const api={validate,patchFor,repair};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.TimzyMaterialRepair=api;
})(typeof globalThis!=="undefined"?globalThis:this);
