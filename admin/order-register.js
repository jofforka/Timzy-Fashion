/* Owner-only manual order register. Separate from checkout/payment/sales and investor ledgers. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const form=$("orderForm"), root=$("orderList"), msg=$("orderStatusMessage");
  const {state,escapeHTML:esc,money,toast}=window.TimzyAdmin;
  const db=window.TIMZY_FIREBASE?.db;
  const statuses=["Enquiry","Confirmed","In progress","Ready","Completed","Cancelled"];
  const payments=["Unconfirmed","Part paid","Paid","Refund pending","Refunded"];
  const deliveries=["To confirm","Pickup","Delivery"];
  const fields=["customer","phone","reference","delivery","items","status","total","payment","paymentRef"];
  const owner=()=>state.role==="admin"&&!!state.uid&&!!db;
  let rows=[],revision=null,editId=null,ready=false,loading=0,inFlight=false;
  let newRef=null;
  const setMessage=(text)=>{msg.textContent=text;msg.hidden=!text;};
  const resetForm=()=>{
    editId=null;revision=null;newRef=null;form.reset();form.hidden=true;
    $("orderFormHeading").textContent="Record an enquiry";
  };
  const clear=()=>{
    loading++;rows=[];ready=false;resetForm();root.replaceChildren();$("orderRegister").hidden=true;
    $("newOrderBtn").disabled=true;$("orderSearch").value="";$("orderFilter").value="";
    $("orderCount").textContent="";setMessage("Loading order register…");
  };
  function render(){
    if(!owner()||!ready)return;
    const q=$("orderSearch").value.trim().toLowerCase(), status=$("orderFilter").value;
    const visible=rows.filter(r=>(!status||r.status===status)&&(!q||[r.id,r.customer,r.phone,r.items,r.reference].some(v=>String(v||"").toLowerCase().includes(q))));
    $("orderCount").textContent=visible.length+" of "+rows.length+" loaded records (latest 100)";
    root.innerHTML=visible.map(r=>`<article class="order-card">
      <div class="order-meta"><span class="status-pill">${esc(r.status)}</span><span>${esc(r.payment)}</span></div>
      <h3>${esc(r.customer)}</h3><p class="order-meta">${esc(r.reference||"Order "+r.id.slice(-8).toUpperCase())} · ${esc(r.delivery)}</p>
      <p>${esc(r.items)}</p><p class="order-total">${r.total===null?"Quote pending":money(r.total)}</p>
      <div class="order-actions"><button class="secondary-btn" type="button" data-edit-order="${esc(r.id)}">View / edit</button></div>
    </article>`).join("")||'<div class="empty-state"><h3>No matching orders</h3><p>Record a customer enquiry after receiving it in WhatsApp.</p></div>';
  }
  async function load() {
    if(!owner())return;
    const token=++loading, session=state.session;
    $("newOrderBtn").disabled=true;setMessage("Loading order register…");
    try {
      const snap=await db.collection("shopOrders").orderBy("updatedAt","desc").limit(100).get({source:"server"});
      if(token!==loading||session!==state.session||!owner())return;
      rows=snap.docs.map(d=>({...d.data(),id:d.id}));ready=true;
      $("orderRegister").hidden=false;$("newOrderBtn").disabled=false;setMessage("");render();
    } catch(error) {
      if(token!==loading||session!==state.session||!owner())return;
      ready=false;rows=[];root.replaceChildren();$("orderRegister").hidden=true;resetForm();
      setMessage(error.code==="permission-denied"?"Order register is not enabled in the current Firebase rules. Continue confirming orders in WhatsApp until the owner-only rules are deployed.":"Unable to load orders. Check the connection and reopen Orders.");
    }
  }
  function open(record=null){
    if(!owner()||!ready||inFlight)return;
    resetForm();
    if(record){
      editId=record.id;revision=record.updatedAt;
      for(const key of fields)form.elements[key].value=record[key]??"";
      $("orderFormHeading").textContent="Update order";
    }
    form.hidden=false;form.scrollIntoView({block:"start",behavior:"auto"});form.elements.customer.focus();
  }
  $("newOrderBtn").addEventListener("click",()=>open());
  $("cancelOrderBtn").addEventListener("click",()=>{if(!inFlight)resetForm();});
  $("refreshOrdersBtn").addEventListener("click",()=>{if(!inFlight)load();});
  $("orderFilter").addEventListener("change",render);
  $("orderSearch").addEventListener("input",render);
  root.addEventListener("click",event=>{const b=event.target.closest("[data-edit-order]");if(b)open(rows.find(r=>r.id===b.dataset.editOrder));});
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!owner()||!ready||inFlight)return;
    const d=Object.fromEntries(new FormData(form)), values={};
    for(const key of fields)if(key!=="total")values[key]=String(d[key]||"").trim();
    values.total=d.total===""?null:Number(d.total);
    if(!values.customer||!values.items||values.customer.length>120||values.phone.length>30||values.reference.length>120||values.items.length>1200||values.paymentRef.length>200||!statuses.includes(values.status)||!payments.includes(values.payment)||!deliveries.includes(values.delivery)||
      (values.total!==null&&(!Number.isFinite(values.total)||values.total<=0||values.total>1e9)))return toast("Check the customer, items, amount and order fields.");
    if(values.payment!=="Unconfirmed"&&(!values.paymentRef||values.total===null))return toast("Enter the agreed quote and manually checked payment or refund reference.");
    if(!confirm("Save this private order record? No payment, sale or inventory movement will occur."))return;
    inFlight=true;const submit=form.querySelector('[type="submit"]');submit.disabled=true;$("cancelOrderBtn").disabled=true;$("newOrderBtn").disabled=true;
    const session=state.session, uid=state.uid, currentId=editId, currentRevision=revision;
    const check=()=>{if(!owner()||state.session!==session||state.uid!==uid)throw Error("Account changed. Reopen the register.");};
    try{
      const collection=db.collection("shopOrders");
      const ref=currentId?collection.doc(currentId):(newRef ||= collection.doc());
      await db.runTransaction(async tx=>{
        check();const old=await tx.get(ref);check();
        if(currentId){
          if(!old.exists||!currentRevision?.isEqual?.(old.data().updatedAt))throw Error("This order changed. Refresh and reopen it before saving.");
          tx.update(ref,{...values,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
        }else{
          if(old.exists)throw Error("This order may already have been saved. Refresh and check before recording it again.");
          const stamp=firebase.firestore.FieldValue.serverTimestamp();
          tx.set(ref,{...values,createdBy:uid,createdAt:stamp,updatedAt:stamp});
        }
      });
      check();resetForm();toast("Order record saved. No payment or stock change.");await load();
    }catch(error){if(session===state.session&&owner())toast(error.message||"Order could not be saved.");}
    finally{inFlight=false;submit.disabled=false;$("cancelOrderBtn").disabled=false;$("newOrderBtn").disabled=!ready;}
  });
  window.TimzyOrders={load,clear,snapshot:()=>owner()&&ready?{ready:true,rows:rows.map(r=>({...r}))}:{ready:false,rows:[]}};
})();

