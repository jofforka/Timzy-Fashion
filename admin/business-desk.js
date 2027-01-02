/* Owner-only catalogue workbench. No price/stock/publication changes without explicit staged edits. */
(function(root){
  "use strict";
  const positive=v=>v===""||v==null?null:Number(v);
  const material=p=>/^(fabrics?|materials?)$/i.test(String(p.category||""))||p.storeSection==="materials";
  const madeToMeasure=p=>p.productType==="Custom Sewing";
  const sourcing=p=>String(p.tags||"").split(",").some(t=>t.trim()==="Warehouse sourcing");
  const enquiry=p=>/^(Design concept|Reference image) · enquiry only$/.test(String(p.badge||""));
  const signature=p=>JSON.stringify([p.status,p.badge,p.productType,p.tags,p.price??null,p.salePrice??null,p.stockOnHand??null,(p.variants||[]).map(v=>[v.id||"",v.color,v.price??null,v.stockOnHand??null,v.image,v.sizes])]);
  function moneyValue(value){const n=positive(value);if(n!==null&&(!Number.isFinite(n)||n<=0||n>1e9||Math.abs(n*100-Math.round(n*100))>1e-4))throw Error("Enter a positive price with at most two decimal places, or leave it blank.");return n;}
  function stockValue(value){const n=positive(value);if(n!==null&&(!Number.isSafeInteger(n)||n<0||n>1e7))throw Error("Stock must be a whole non-negative number, or blank.");return n;}
  function priceConflict(p){return Number(p.salePrice)>0&&(!(Number(p.price)>0)||Number(p.salePrice)>=Number(p.price));}
  function priceMissing(p){return p.variants?.length?p.variants.some(v=>!(Number(v.price)>0)):!(Number(p.salePrice)>0||Number(p.price)>0);}
  function stockMissing(p){return !madeToMeasure(p)&&(p.variants?.length?p.variants.some(v=>!Number.isSafeInteger(v.stockOnHand)):!Number.isSafeInteger(p.stockOnHand));}
  function patchProduct(p, edits){
    const patch={}, variants=(p.variants||[]).map(v=>({...v})); let variantsChanged=false,stockChanged=false;
    for(const [field,value] of Object.entries(edits)){
      if(field==="price"||field==="salePrice")patch[field]=moneyValue(value);
      else if(field==="stockOnHand"){if(variants.length||madeToMeasure(p))throw Error("Use individual variety stock, or the made-to-measure workflow.");patch.stockOnHand=stockValue(value);}
      else{
        const m=/^v:(\d+):(price|stockOnHand)$/.exec(field);
        if(!m||!variants[Number(m[1])])throw Error("The variety changed. Reload this product.");
        const v=variants[Number(m[1])],k=m[2];v[k]=k==="price"?moneyValue(value):stockValue(value);variantsChanged=true;stockChanged ||= k==="stockOnHand";
      }
    }
    if(Object.hasOwn(patch,"price")||Object.hasOwn(patch,"salePrice")){
      const next={...p,...patch};
      if(priceConflict(next))throw Error("Discount must be lower than a positive regular price.");
      if(next.status==="Published"&&!material(next)&&!enquiry(next)&&!(Number(next.price)>0))throw Error("A published purchasable outfit needs a positive regular price.");
    }
    if(variantsChanged){patch.variants=variants;if(stockChanged)patch.stockOnHand=variants.every(v=>Number.isSafeInteger(v.stockOnHand))?variants.reduce((n,v)=>n+v.stockOnHand,0):null;}
    return patch;
  }
  function csvCell(value){let s=String(value??"");if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
  function csv(rows){return rows.map(r=>r.map(csvCell).join(",")).join("\r\n");}
  function customerSummary(orders){
    const result=new Map();
    for(const o of orders){
      const phone=String(o.phone||"").replace(/[^0-9]/g,"").replace(/^234(?=\d{10}$)/,"0");
      // A name alone is not proof that two people are the same.
      const key=phone?"tel:"+phone:"order:"+o.id;
      let row=result.get(key);if(!row){row={name:o.customer||"Customer",phone:o.phone||"",orders:0,stage:o.status||"Enquiry",reference:o.reference||"",ids:[]};result.set(key,row);}
      row.orders++;row.ids.push(o.id);
    }
    return [...result.values()];
  }
  const api={patchProduct,signature,priceConflict,priceMissing,stockMissing,material,madeToMeasure,sourcing,csv,customerSummary};
  if(typeof module!=="undefined"&&module.exports){module.exports=api;return;}
  root.TimzyBusinessPolicy=api;
  const $=id=>document.getElementById(id), desk=$("pricingView");
  if(!desk||!root.TimzyAdmin)return;
  const {state,escapeHTML:esc,money,toast}=root.TimzyAdmin;
  const db=root.TIMZY_FIREBASE?.db;
  const owner=()=>state.role==="admin"&&!!state.uid&&!!db;
  let edits=new Map(),page=0,saving=false,session=null,mode="price";
  const input=(p,key,value,label)=>'<label><span>'+esc(label)+'</span><input inputmode="'+(key.endsWith("price")||key.endsWith("Price")?"decimal":"numeric")+'" type="number" step="'+(key.endsWith("price")||key.endsWith("Price")?"0.01":"1")+'" min="0" data-desk-id="'+esc(p.id)+'" data-desk-field="'+esc(key)+'" value="'+esc(edits.get(p.id)?.fields[key]??value??"")+'" placeholder="Not set" aria-label="'+esc(p.name+" "+label)+'"></label>';
  function editCount(){const count=[...edits.values()].reduce((n,e)=>n+Object.keys(e.fields).length,0);$("deskPending").textContent=count?count+" changed fields in "+edits.size+" products":"No unsaved changes";$("deskSave").disabled=!count||saving;$("deskDiscard").disabled=!count||saving;for(const el of $("deskRows").querySelectorAll("input"))el.disabled=saving;}
  function render(){
    if(!owner())return;
    if(session!==state.session){edits.clear();page=0;session=state.session;}
    const q=$("deskSearch").value.trim().toLowerCase(),filter=$("deskFilter").value;
    const rows=state.products.filter(p=>p.status!=="Draft"&&(!q||[p.name,p.sku,p.category,...(p.variants||[]).map(v=>v.color)].some(x=>String(x||"").toLowerCase().includes(q)))&&
      (filter==="all"||filter==="unpriced"&&priceMissing(p)||filter==="conflict"&&priceConflict(p)||filter==="sourced"&&sourcing(p)||filter==="unknown"&&stockMissing(p)||filter==="confirmed"&&!sourcing(p)&&!madeToMeasure(p)&&!stockMissing(p)||filter==="made"&&madeToMeasure(p)));
    page=Math.max(0,Math.min(page,Math.max(0,Math.ceil(rows.length/8)-1)));
    $("deskCount").textContent=rows.length+" products · page "+(page+1)+" of "+Math.max(1,Math.ceil(rows.length/8));
    $("deskPrev").disabled=page===0;$("deskNext").disabled=(page+1)*8>=rows.length;
    $("deskRows").innerHTML=rows.slice(page*8,page*8+8).map(p=>{
      const vs=p.variants||[], isSourced=sourcing(p), isCustom=madeToMeasure(p);
      const note=isCustom?"Made to measure":isSourced?"Warehouse sourcing · not verified shelf stock":material(p)?"Recorded stock / yards":"Recorded stock / units";
      let body="";
      if(mode==="price"){
        body='<div class="desk-fields">'+input(p,"price",p.price,"Regular price (₦)") +input(p,"salePrice",p.salePrice,"Discount price (₦, optional)")+'</div>';
        if(vs.length)body+='<p class="desk-hint">Each variety has an independent price.</p><div class="desk-variants">'+vs.map((v,i)=>input(p,"v:"+i+":price",v.price,(v.color||"Variety "+(i+1))+" · ₦/"+(material(p)?"yard":"unit"))).join("")+'</div>';
      }else if(isCustom){body='<p class="desk-hint">Bespoke quantities are not shelf inventory.</p>';}
      else if(vs.length)body='<div class="desk-variants">'+vs.map((v,i)=>input(p,"v:"+i+":stockOnHand",v.stockOnHand,(v.color||"Variety "+(i+1))+" · "+(material(p)?"yards":"units"))).join("")+'</div>';
      else body='<div class="desk-fields">'+input(p,"stockOnHand",p.stockOnHand,isSourced?"Sourcing allowance (yards)":material(p)?"Recorded yards":"Recorded units")+'</div>';
      return '<article class="desk-product"><header><img alt="" loading="lazy" src="'+esc(root.TimzyAdmin.imageOf(p))+'"><div><h3>'+esc(p.name)+'</h3><small>'+esc(p.category||"Product")+' · '+esc(note)+'</small>'+(priceConflict(p)?'<span class="price-review-warning">Price conflict</span>':"")+'</div></header>'+body+'</article>';
    }).join("")||'<div class="empty-state"><h3>No matching products</h3><p>Change the filter or search.</p></div>';
    $("deskModePrice").setAttribute("aria-pressed",String(mode==="price"));$("deskModeStock").setAttribute("aria-pressed",String(mode==="stock"));editCount();
  }
  function switchMode(value){mode=value;$("deskFilter").value=value==="price"?"unpriced":"sourced";page=0;render();}
  $("deskRows").addEventListener("input",e=>{
    const t=e.target;if(!t.hasAttribute("data-desk-field")||!owner()||saving)return;
    const p=state.products.find(x=>x.id===t.dataset.deskId);if(!p)return;
    const key=t.dataset.deskField, m=/^v:(\d+):(price|stockOnHand)$/.exec(key), old=m?p.variants[Number(m[1])][m[2]]:p[key];
    let change=edits.get(p.id)||{signature:signature(p),fields:{}};
    if(String(old??"")===t.value)delete change.fields[key];else change.fields[key]=t.value;
    if(Object.keys(change.fields).length)edits.set(p.id,change);else edits.delete(p.id);
    editCount();
  });
  for(const id of ["deskSearch","deskFilter"])$(id).addEventListener(id==="deskSearch"?"input":"change",()=>{page=0;render();});
  $("deskPrev").onclick=()=>{page--;render();$("deskRows").scrollIntoView({block:"start"});};$("deskNext").onclick=()=>{page++;render();$("deskRows").scrollIntoView({block:"start"});};
  $("deskModePrice").onclick=()=>switchMode("price");$("deskModeStock").onclick=()=>switchMode("stock");
  $("deskDiscard").onclick=()=>{if(!saving&&confirm("Discard unsaved price and stock edits?")){edits.clear();render();}};
  $("deskSave").onclick=async()=>{
    if(!owner()||saving||!edits.size)return;
    const staged=[...edits.entries()];
    try{for(const [id,e] of staged){const p=state.products.find(x=>x.id===id);if(!p||signature(p)!==e.signature)throw Error("A product changed. Reload before saving.");patchProduct(p,e.fields);}}catch(error){return toast(error.message);}
    if(!confirm("Save "+staged.length+" reviewed product updates? Publication, image badges and warehouse sourcing status will not change."))return;
    saving=true;editCount();const current=state.session, uid=state.uid;
    const check=()=>{if(!owner()||current!==state.session||uid!==state.uid)throw Error("Account changed; reopen pricing.");};
    let committed=0,failed=[];
    try{
      for(let i=0;i<staged.length;i+=8){
        check();const batch=staged.slice(i,i+8);
        try{
          await db.runTransaction(async tx=>{
            check();const refs=batch.map(([id])=>db.collection("products").doc(id));
            const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));check();
            snaps.forEach((snap,j)=>{if(!snap.exists||signature(snap.data())!==batch[j][1].signature)throw Error("A product changed since review. Unchanged batches are safe to retry.");});
            snaps.forEach((snap,j)=>tx.update(refs[j],{...patchProduct(snap.data(),batch[j][1].fields),updatedAt:firebase.firestore.FieldValue.serverTimestamp()}));
          });
          check();for(const [id] of batch)edits.delete(id);committed+=batch.length;
        }catch(error){failed.push(error.message||"Update rejected");}
      }
      check();await root.TimzyAdmin.reloadCatalogue();check();render();
      toast(committed+" products saved. "+(failed.length?failed.length+" batch(es) not saved; review/reload conflicting products.":"No publication or stock-mode changes."));
    }catch(error){if(owner()&&current===state.session)toast(error.message);}
    finally{saving=false;editCount();}
  };
  const download=(filename,data,type)=>{const a=document.createElement("a"),url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  function reports(){
    if(!owner())return;
    $("reportSales").textContent=money(state.sales.reduce((a,r)=>a+Number(r.amount||0),0));
    $("reportExpenses").textContent=money(state.expenses.reduce((a,r)=>a+Number(r.amount||0),0)+state.expenseRequests.filter(r=>r.status==="approved").reduce((a,r)=>a+Number(r.amount||0),0));
    $("reportProductCount").textContent=state.products.length;
    const o=root.TimzyOrders?.snapshot?.();$("reportOrders").textContent=o?.ready?String(o.rows.length):"Unavailable";
  }
  function customers(){
    if(!owner())return;
    const o=root.TimzyOrders?.snapshot?.(),q=$("customerSearch").value.trim().toLowerCase();
    $("customerStatus").textContent=o?.ready?"Customers derived from the latest "+o.rows.length+" private order records.":"Order register is unavailable. No customer history is assumed.";
    $("customerRows").innerHTML=o?.ready?customerSummary(o.rows).filter(x=>!q||[x.name,x.phone,x.reference].some(v=>String(v).toLowerCase().includes(q))).map(x=>'<article class="desk-product"><h3>'+esc(x.name)+'</h3><p>'+esc(x.phone||"Phone not recorded")+' · '+x.orders+' order'+(x.orders===1?"":"s")+'</p><small>Latest stage: '+esc(x.stage)+'</small></article>').join("")||"<p>No customers found in loaded orders.</p>":"";
  }
  $("customerSearch").addEventListener("input",customers);
  $("reportCatalogue").onclick=()=>{if(!owner())return;const rows=[["Product","SKU","Status","Category","Variety","Regular price","Discount price","Variety price","Quantity","Stock type"]];for(const p of state.products){const variants=p.variants?.length?p.variants:[{}];for(const v of variants)rows.push([p.name,p.sku,p.status,p.category,v.color||"",p.price,p.salePrice,v.price,v.stockOnHand??(!p.variants?.length?p.stockOnHand:""),madeToMeasure(p)?"Made to measure":sourcing(p)?"Warehouse sourcing":"Recorded"]);}download("Timzy-catalogue.csv","\ufeff"+csv(rows),"text/csv;charset=utf-8");};
  $("reportFinance").onclick=()=>{if(!owner())return;const rows=[["Type","Date","Description","Amount"]];for(const [kind,list] of [["Sale",state.sales],["Expense",state.expenses],["Approved expense",state.expenseRequests.filter(r=>r.status==="approved")]])for(const r of list)rows.push([kind,r.date,r.description??r.reason,r.amount]);download("Timzy-loaded-finance.csv","\ufeff"+csv(rows),"text/csv;charset=utf-8");};
  $("reportOrdersExport").onclick=()=>{if(!owner())return;const o=root.TimzyOrders?.snapshot?.();if(!o?.ready)return toast("Order records unavailable.");if(!confirm("Download private order records to this device? Store them securely."))return;download("Timzy-private-orders.json",JSON.stringify({exportedAt:new Date().toISOString(),scope:"latest 100 records",orders:o.rows},null,2),"application/json");};
  root.TimzyBusinessDesk={render,reports,customers,clear(){edits.clear();session=null;page=0;$("deskRows").replaceChildren();$("customerRows").replaceChildren();$("customerSearch").value="";$("deskSearch").value="";$("customerStatus").textContent="";for(const id of ["reportProductCount","reportSales","reportExpenses","reportOrders"])$(id).textContent="—";$("deskCount").textContent="";editCount();}};
})(typeof globalThis!=="undefined"?globalThis:this);
