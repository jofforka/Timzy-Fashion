(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const cfg = window.TIMZY_CONFIG || {};
  const fb = window.TIMZY_FIREBASE;
  const placement = window.TimzyProductPlacement;
  const catalogueEdit = window.TimzyCatalogueEditPolicy;
  let editorTrigger = null;
  const collections = cfg.collections || {
    products: "products",
    orders: "orders",
    sales: "sales",
    expenses: "expenses",
    settings: "settings"
  };

  const state = {
    role: null,
    uid: null,
    session: 0,
    products: [],
    sales: [],
    expenses: [],
    expenseRequests: [],
    restockRequests: [],
    settings: {},
    editingId: null,
    images: [],
    pendingFiles: [],
    replaceAll: false,
    view: "dashboard"
  };

  const money = value => `${cfg.currency || "₦"}${Number(value || 0).toLocaleString()}`;
  const slugify = value => String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  const escapeHTML = value => String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

  function toast(message) {
    const el = $("#adminToast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function withDeadline(promise, milliseconds, message) {
    let timer;
    return Promise.race([
      Promise.resolve(promise),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), milliseconds); })
    ]).finally(() => clearTimeout(timer));
  }

  function requireFirebase() {
    if (!fb?.auth || !fb?.db) {
      $("#loginMessage").textContent = "Firebase Authentication or Firestore is unavailable. Check the SDK and configuration.";
      return false;
    }
    return true;
  }

  function timestampValue(value) {
    if (!value) return 0;
    if (typeof value.toMillis === "function") return value.toMillis();
    if (value.seconds) return value.seconds * 1000;
    return Date.parse(value) || 0;
  }

  function imageOf(product) {
    const image = product.images?.[0] || product.image1 || "assets/img/materials/sample-photo-pending.svg";
    return image.startsWith("assets/") ? "../" + image : image;
  }

  function instagramEmbed(url) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./, "");
      if (host !== "instagram.com") return "";
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (!["p", "reel", "tv"].includes(parts[0]) || !parts[1]) return "";
      return `https://www.instagram.com/${parts[0]}/${parts[1]}/embed/captioned/`;
    } catch {
      return "";
    }
  }

  const OWNER_UID = "sCkXSrVIlHNGBoufFtirvLBvaTi1";

  function showApp(user) {
    $("#adminLogin").hidden = true;
    $("#adminApp").hidden = false;
    document.body.dataset.role = state.role;
    document.querySelectorAll('[data-admin-only]').forEach(el => el.hidden = state.role !== 'admin');
    document.querySelectorAll('[data-operations-only]').forEach(el => el.hidden = state.role === 'investor');
    document.querySelectorAll('[data-investor-only]').forEach(el => el.hidden = state.role !== 'investor');
    $("#currentRole").textContent = state.role === 'admin' ? 'Super Admin' : state.role === 'staff' ? 'Shop Staff' : 'Investor';
    $("#workspaceRole").textContent = "· " + $("#currentRole").textContent;
    $$("[data-staff-form]").forEach(el=>el.hidden=state.role!=="staff");
    switchView(state.role === 'investor' ? 'portfolio' : 'dashboard');
    if (state.role !== 'investor') {
      const session = state.session, status = $("#workspaceLoadStatus");
      status.hidden = false; status.textContent = "Loading your workspace…";
      loadAll().then(()=>{if(session===state.session)status.hidden=true;}).catch(()=>{
        if(session!==state.session)return;
        status.textContent="Some records could not load. Refresh the page before editing or relying on totals.";
        toast("Could not load records. Check your connection and account access.");
      });
    }
  }

  function showLogin() {
    $("#adminApp").hidden = true;
    $("#adminLogin").hidden = false;
    state.role = null;
    state.uid = null;
    state.products = []; state.sales = []; state.expenses = []; state.settings = {}; state.expenseRequests = []; state.restockRequests = []; state.publicContact = {};
    window.TimzyOrders?.clear(); window.TimzyBusinessDesk?.clear(); clearProductFilters(false); closeSidebar(false); $("#workspaceLoadStatus").hidden=true; $("#legacyCatalogueTools").open=false;
    $("#productModal").hidden = true;
    document.body.classList.remove('editor-open');
    $("#productForm").reset(); $("#settingsForm").reset();
    for (const id of ['statProducts','statPublished','statDrafts','statSales','statExpenses','catalogueAll','cataloguePublished','catalogueDrafts','reviewDrafts','reviewUnpriced','reviewStock','reviewConflicts']) document.getElementById(id).textContent = '—';
    for (const id of ['productTable','latestProducts','recentActivity','salesList','expensesList','portfolioItems','accountList','allocationList']) {
      const el = document.getElementById(id); if (el) el.replaceChildren();
    }
  }

  async function loadAll() {
    const session = state.session;
    await Promise.all([
      loadProducts(),
      loadRecords("sales"),
      ...(state.role === 'admin' ? [loadRecords("expenses"), loadSettings()] : []),
      loadOperationsRequests()
    ]);
    if (session === state.session) renderAll();
  }

  async function loadProducts() {
    const session = state.session;
    const source = fb.db.collection(collections.products);
    const snapshot = await (state.role === 'admin' ? source : source.where('status','in',['Published','Out of Stock'])).get();
    if (session !== state.session) return;

    // An empty live catalogue stays empty; bundled examples are never imported.

    state.products = snapshot.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => timestampValue(b.updatedAt) - timestampValue(a.updatedAt));
    await Promise.all(state.products.filter(p => window.TimzyFabric.isMaterial(p)).map(async product => {
      try { const profile = await fb.db.collection('fabricProfiles').doc(product.id).get();
        if (session === state.session) {product.fabricProfile = profile.exists ? profile.data() : {}; product.profileUnavailable = false;}
      } catch { if (session === state.session) {product.fabricProfile = {}; product.profileUnavailable = true;} }
    }));
  }

  async function loadRecords(type) {
    const session = state.session;
    const collection = collections[type];
    const source = fb.db.collection(collection);
    const records = state.role === 'staff' ? source.where('createdBy','==',state.uid) : source;
    try {
      const snapshot = await records.orderBy("date", "desc").limit(100).get();
      if (session !== state.session) return;
      state[type] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch {
      if (session !== state.session) return;
      const snapshot = await records.limit(100).get();
      if (session !== state.session) return;
      state[type] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
  }

  async function loadSettings() {
    const session = state.session;
    const doc = await fb.db.collection(collections.settings).doc("store").get();
    if (session !== state.session) return;
    state.settings = doc.exists ? doc.data() : {};
    const publicDoc = await fb.db.collection("publicSettings").doc("contact").get();
    if (session !== state.session) return;
    state.publicContact = publicDoc.exists ? publicDoc.data() : {};
  }


  async function loadOperationsRequests() {
    const session = state.session;
    const scoped = source => state.role === 'staff' ? source.where('createdBy','==',state.uid) : source;
    const [expenses,restocks] = await Promise.allSettled([
      scoped(fb.db.collection('expenseRequests')).limit(100).get(),
      scoped(fb.db.collection('restockRequests')).limit(100).get()
    ]);
    if (session !== state.session) return;
    state.expenseRequests = expenses.status === 'fulfilled' ? expenses.value.docs.map(d=>({id:d.id,...d.data()})) : [];
    state.restockRequests = restocks.status === 'fulfilled' ? restocks.value.docs.map(d=>({id:d.id,...d.data()})) : [];
    for (const [name,result] of [['expenseRequests',expenses],['restockRequests',restocks]]) {
      if (result.status === 'rejected') {
        console.error('Timzy Firestore read failed:',name,result.reason);
        toast('Could not load '+name+' ('+(result.reason?.code || 'unknown')+'). Check deployed Firebase rules.');
      }
    }
  }
  function renderOperations() {
    const approved = state.expenseRequests.filter(x=>x.status==='approved').reduce((a,x)=>a+Number(x.amount||0),0);
    const legacy = state.role==='admin' ? state.expenses.reduce((a,x)=>a+Number(x.amount||0),0) : 0;
    const today = new Date().toLocaleDateString('en-CA');
    const todaySales = state.sales.filter(x=>x.date===today).reduce((a,x)=>a+Number(x.amount||0),0);
    const todayExpenses = state.expenseRequests.filter(x=>x.date===today && x.status==='approved').reduce((a,x)=>a+Number(x.amount||0),0) +
      (state.role==='admin' ? state.expenses.filter(x=>x.date===today).reduce((a,x)=>a+Number(x.amount||0),0) : 0);
    $('#dailyShopSummary').textContent = 'Today ('+today+'): recorded sales '+money(todaySales)+' · approved expenses '+money(todayExpenses)+
      ' · difference '+money(todaySales-todayExpenses)+'. This is not net profit; records are limited to the latest 100 per source'+
      (state.role==='staff' ? ' and your own submissions.' : '.') ;
    $('#expenseSummary').textContent = 'Approved expenses in loaded records: '+money(approved+legacy)+
      ' · Awaiting approval: '+state.expenseRequests.filter(x=>x.status==='pending').length;
    $('#expensesList').innerHTML = state.expenseRequests.slice().sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0))
      .map(x=>'<div class="record-item"><div><b>'+escapeHTML(x.date)+'</b><small>'+escapeHTML(x.description)+
        '</small></div><strong>'+money(x.amount)+' · '+escapeHTML(x.status)+'</strong>'+
        (state.role==='admin' && x.status==='pending' ? '<button type="button" data-expense-review="'+escapeHTML(x.id)+'" data-decision="approved">Approve</button>'+
        '<button type="button" data-expense-review="'+escapeHTML(x.id)+'" data-decision="rejected">Reject</button>' : '')+'</div>').join('')+
      (state.role==='admin' ? state.expenses.map(x=>'<div class="record-item"><b>Legacy expense · '+escapeHTML(x.date)+'</b> '+escapeHTML(x.description)+' · '+money(x.amount)+'</div>').join('') : '');
    $('#restockProduct').innerHTML = state.products.filter(p=>p.status!=='Draft').map(p=>'<option value="'+escapeHTML(p.id)+'">'+escapeHTML(p.name)+'</option>').join('');
    $('#restockList').innerHTML = state.restockRequests.map(x=>'<div class="record-item"><div><b>'+escapeHTML(x.productName)+
      '</b><small>'+escapeHTML(x.note)+'</small></div><strong>'+escapeHTML(x.status)+'</strong>'+
      (state.role==='admin' && x.status==='pending' ? '<button type="button" data-restock-review="'+escapeHTML(x.id)+'" data-decision="resolved">Mark resolved</button>'+
      '<button type="button" data-restock-review="'+escapeHTML(x.id)+'" data-decision="dismissed">Dismiss</button>' : '')+'</div>').join('') || '<p>No restock requests.</p>';
  }
  const pendingForms = new WeakSet();
  async function guardedSubmission(event, handler) {
    event.preventDefault();
    const form = event.currentTarget;
    if (pendingForms.has(form)) return;
    pendingForms.add(form);
    const buttons = [...form.querySelectorAll('button[type="submit"],button:not([type]),input[type="submit"]')].filter(b=>!b.disabled);
    buttons.forEach(b=>b.disabled=true);
    try { await handler(form); } finally { pendingForms.delete(form); buttons.forEach(b=>b.disabled=false); }
  }
  async function submitRestock(event) {
    return guardedSubmission(event, persistRestock);
  }
  async function persistRestock(form) {
    if (state.role!=='staff') return;
    const d=Object.fromEntries(new FormData(form));
    const product=state.products.find(p=>p.id===d.productId);
    if (!product || !d.note.trim()) return toast('Choose a product and enter a reason.');
    await fb.db.collection('restockRequests').add({productId:product.id,productName:product.name,note:d.note.trim(),
      status:'pending',createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:state.uid});
    form.reset();
    $('#restockMessage').textContent='Restock request submitted for administrator review.';
    await loadOperationsRequests();renderOperations();
  }
  async function reviewRequest(collection,id,decision) {
    if (state.role!=='admin') return;
    const record=collection==='expenseRequests' ? state.expenseRequests.find(x=>x.id===id) : state.restockRequests.find(x=>x.id===id);
    if (!record || record.status!=='pending') return;
    if (!confirm('Confirm '+decision+' for this request?')) return;
    await fb.db.collection(collection).doc(id).update({status:decision,reviewedAt:firebase.firestore.FieldValue.serverTimestamp(),reviewedBy:state.uid});
    await loadOperationsRequests();renderStats();renderOperations();
  }

  function renderAll() {
    renderStockSaleProducts();
    renderStats();
    renderCategoryFilter();
    renderProducts();
    renderLatestProducts();
    renderActivity();
    renderRecords("sales");
    renderRecords("expenses");
    renderSettings();
    renderOperations();
    if(state.role==="admin"){if(state.view==="pricing")window.TimzyBusinessDesk?.render();if(state.view==="reports")window.TimzyBusinessDesk?.reports();}
  }

  function renderStats() {
    $("#statProducts").textContent = state.products.length;
    const published=state.products.filter(p=>p.status==="Published").length, drafts=state.products.filter(p=>p.status==="Draft").length;
    $("#statPublished").textContent=published;
    $("#statDrafts").textContent=drafts;
    $("#catalogueAll").textContent=state.products.length;
    $("#cataloguePublished").textContent=published;
    $("#catalogueDrafts").textContent=drafts;
    $("#reviewDrafts").textContent=drafts;
    for(const [id,key] of [["reviewUnpriced","unpriced"],["reviewStock","stock"],["reviewConflicts","conflict"]]) {
      $("#"+id).textContent=state.products.filter(p=>(key==="unpriced"?p.status==="Published":key==="stock"?p.status==="Published"&&p.productType!=="Custom Sewing":true)&&catalogueEdit.needsReview(p,key)).length;
    }
    $("#salesStatLabel").textContent = state.role === 'staff' ? 'Your recorded sales (up to 100 records)' : 'Recorded sales (up to 100 records)';
    $("#statSales").textContent = money(state.sales.reduce((sum, item) => sum + Number(item.amount || 0), 0));
    $("#statExpenses").textContent = money(state.expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0) + state.expenseRequests.filter(x=>x.status==="approved").reduce((sum,x)=>sum+Number(x.amount||0),0));
  }

  function renderCategoryFilter() {
    const select = $("#productFilter");
    const current = select.value;
    const section = $("#productSectionFilter")?.value || "All";
    const categories = [...new Set(state.products.filter(p => section === 'All' || placement.sectionOf(p) === section).map(p => p.category).filter(Boolean))].sort();
    select.innerHTML = `<option value="All">All categories</option>${categories.map(c => `<option>${escapeHTML(c)}</option>`).join("")}`;
    if ([...select.options].some(o => o.value === current)) select.value = current;
  }

  function filteredProducts() {
    const search = $("#productSearch")?.value.trim().toLowerCase() || "";
    const category = $("#productFilter")?.value || "All";
    const section = $("#productSectionFilter")?.value || "All";
    const status = $("#productStatusFilter")?.value || "All";
    const review = $("#catalogueReviewFilter")?.value || "All";
    return state.products.filter(product => {
      const matchesSearch = !search || JSON.stringify(product).toLowerCase().includes(search);
      const matchesCategory = category === "All" || product.category === category;
      return matchesSearch && matchesCategory && !(review==="stock"&&product.productType==="Custom Sewing") && catalogueEdit.needsReview(product,review) && (status === "All" || (product.status || "Published") === status) && (section === "All" || placement.sectionOf(product) === section);
    });
  }

  function variantSummary(product) {
    const variants=Array.isArray(product.variants)?product.variants:[];
    if(!variants.length) return "";
    const motifs=new Set(variants.map(v=>String(v.color||"").split(" | ")).filter(parts=>parts.length===2&&parts[0]).map(parts=>parts[0]));
    return motifs.size ? motifs.size+" varieties · "+variants.length+" colour combinations" : variants.length+" colours / options";
  }

  function clearProductFilters(render = true) {
    $("#productSearch").value="";
    for(const id of ["productSectionFilter","productFilter","productStatusFilter","catalogueReviewFilter"]) $("#"+id).value="All";
    if(render){renderCategoryFilter();renderProducts();}
  }
  function jumpToReview(review) {
    if(state.role!=="admin")return;
    clearProductFilters(false);
    if(review==="draft")$("#productStatusFilter").value="Draft";
    else {$("#catalogueReviewFilter").value=review;if(review==="unpriced"||review==="stock")$("#productStatusFilter").value="Published";}
    switchView("products"); renderCategoryFilter(); renderProducts();
  }

  function renderProducts() {
    const root = $("#productTable");
    if (!root) return;
    const rows = filteredProducts();
    $("#productResultCount").textContent = rows.length+" of "+state.products.length+" products · "+rows.filter(p=>p.status==="Draft").length+" drafts";
    $$("[data-status-quick]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.statusQuick===$("#productStatusFilter").value)));
    const activeFilters=["productSectionFilter","productFilter","productStatusFilter","catalogueReviewFilter"].filter(id=>$("#"+id).value!=="All").length;
    $("#activeAdminFilters").textContent=activeFilters?" · "+activeFilters+" active":"";
    root.innerHTML = rows.length ? rows.map(product => {
      const status=product.status||"Published", price=catalogueEdit.effective(product.price,product.salePrice);
      const variants=variantSummary(product), variantRows=Array.isArray(product.variants)?product.variants:[], variantPriced=variantRows.filter(v=>Number(v.price)>0).length, conflict=catalogueEdit.priceConflict(product.price,product.salePrice);
      const recorded=Number.isSafeInteger(product.stockOnHand);
      let stockLabel=window.TimzyCatalogueLaunch?.sourced(product) ? (recorded ? product.stockOnHand+" yd sourcing allowance" : "Sourcing allowance unconfirmed") : recorded ? product.stockOnHand+" units recorded":"Stock unconfirmed";
      if(product.productType==="Custom Sewing"&&!recorded)stockLabel="Made to measure";
      const statusClass=status==="Draft"?"is-draft":status==="Out of Stock"?"is-out":"is-published";
      return `
        <article class="product-row">
          <img src="${escapeHTML(imageOf(product))}" alt="${escapeHTML(product.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='../assets/img/materials/sample-photo-pending.svg'">
          <div class="product-row-info">
            <h3>${escapeHTML(product.name || "Untitled Product")}</h3>
            <p class="product-sku">${escapeHTML(product.sku || product.id)}</p>
            <div class="product-kinds"><span class="status-pill ${statusClass}">${escapeHTML(status)}</span><span>${escapeHTML(product.category||"Collection")}</span></div>
            ${variants?`<small class="variant-summary">${escapeHTML(variants)}</small>`:""}
            <small class="row-commerce">${variantRows.length?variantPriced+" of "+variantRows.length+" variety prices set":price==null?"Price unconfirmed":money(price)} <span aria-hidden="true">·</span> ${escapeHTML(stockLabel)}</small>
            ${conflict?`<small class="price-review-warning">Price needs review</small>`:""}
          </div>
          <div class="row-actions" ${state.role !== "admin" ? "hidden" : ""}>
            <button type="button" class="edit-action" data-edit-product="${escapeHTML(product.id)}" aria-label="Edit ${escapeHTML(product.name)}">Edit</button>
            <button type="button" data-duplicate-product="${escapeHTML(product.id)}" aria-label="Duplicate ${escapeHTML(product.name)}">Duplicate</button>
          </div>
        </article>`;
    }).join("") : `<div class="admin-card empty-state"><h2>No matching products</h2><p>Try changing your search or filters.</p><button type="button" class="secondary-btn" data-clear-product-filters>Clear filters</button></div>`;
  }

  function renderLatestProducts() {
    const root = $("#latestProducts");
    root.innerHTML = state.products.slice(0, 5).map(product => `
      <div class="compact-item">
        <img src="${escapeHTML(imageOf(product))}" alt="${escapeHTML(product.name)}" onerror="this.onerror=null;this.src='../assets/img/materials/sample-photo-pending.svg'">
        <div><b>${escapeHTML(product.name)}</b><small>${escapeHTML(product.category || "Collection")}</small></div>
        <strong>${catalogueEdit.effective(product.price, product.salePrice) == null ? "Unconfirmed" : money(catalogueEdit.effective(product.price, product.salePrice))}</strong>
      </div>
    `).join("") || `<p>No products yet.</p>`;
  }

  function renderActivity() {
    const rows = [
      ...state.sales.map(x => ({ ...x, type: "Sale" })),
      ...state.expenses.map(x => ({ ...x, type: "Expense" }))
    ].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 6);

    $("#recentActivity").innerHTML = rows.map(row => `
      <div class="record-item">
        <div><b>${escapeHTML(row.type)}</b><small>${escapeHTML(row.date || "")}</small></div>
        <div>${escapeHTML(row.description || "")}</div>
        <strong>${money(row.amount)}</strong>
      </div>
    `).join("") || `<p>No activity yet.</p>`;
  }

  function renderRecords(type) {
    const root = $(`#${type}List`);
    if (!root) return;
    root.innerHTML = state[type].map(row => `
      <div class="record-item">
        <div><b>${escapeHTML(row.date || "")}</b></div>
        <div>${escapeHTML(row.description || "")}</div>
        <strong>${money(row.amount)}</strong>
      </div>
    `).join("") || `<p>No ${type} recorded yet.</p>`;
  }

  function renderSettings() {
    const form = $("#settingsForm");
    if (!form) return;
    const publicForm = $("#publicContactForm");
    if (publicForm) for (const [key, value] of Object.entries(state.publicContact || {})) {
      if (publicForm.elements[key]) publicForm.elements[key].value = value ?? "";
    }
    for (const [key, value] of Object.entries(state.settings)) {
      if (form.elements[key]) form.elements[key].value = value ?? "";
    }
  }

  let sidebarTrigger=null;
  function closeSidebar(restoreFocus=false) {
    $(".sidebar").classList.remove("open"); $("#sidebarScrim").hidden=true;
    for(const id of ["mobileSidebarBtn","mobileMoreBtn"]) $("#"+id).setAttribute("aria-expanded","false");
    if(restoreFocus&&sidebarTrigger?.isConnected)sidebarTrigger.focus();
    sidebarTrigger=null;
  }
  function toggleSidebar(event) {
    if($(".sidebar").classList.contains("open"))return closeSidebar(true);
    sidebarTrigger=event.currentTarget;
    $(".sidebar").classList.add("open"); $("#sidebarScrim").hidden=false;
    for(const id of ["mobileSidebarBtn","mobileMoreBtn"]) $("#"+id).setAttribute("aria-expanded","true");
    $(".sidebar [data-view]:not([hidden])")?.focus();
  }
  function switchView(view) {
    const allowed = state.role === 'admin' ? ['dashboard','products','pricing','orders','customers','sales','expenses','restock','reports','settings','contact','accounts','allocations','catalogue'] : state.role === 'staff' ? ['dashboard','products','orders','sales','expenses','restock'] : ['portfolio'];
    if (!allowed.includes(view)) return;
    state.view = view;
    if (view === 'accounts' || view === 'allocations') window.TimzyRoles?.loadAccounts().catch(error => toast(error.message));
    $$(".admin-view").forEach(section => section.hidden = section.id !== `${view}View`);
    $$(".side-nav [data-view],.mobile-workspace-nav [data-view]").forEach(button => {
      const active=button.dataset.view===view;button.classList.toggle("active",active);
      if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");
    });
    const labels={dashboard:"Dashboard",products:"Products",pricing:"Pricing & stock",customers:"Customers",reports:"Reports & exports",orders:"Orders",sales:"Sales",expenses:"Expenses",restock:"Restock requests",settings:"Settings",contact:"Contact information",accounts:"Account permissions",allocations:"Investor products",portfolio:"My products",catalogue:"Catalogue tools"};
    $("#viewTitle").textContent=labels[view];
    $("#quickAddProduct").hidden=state.role!=="admin"||["products","catalogue","pricing","customers","reports"].includes(view);
    if(view!=="catalogue")$("#legacyCatalogueTools").open=false;
    closeSidebar(false);
    window.scrollTo?.({top:0,behavior:"instant"});
    if(state.role==="admin"){
      if(view==="pricing")window.TimzyBusinessDesk?.render();
      if(view==="orders"||view==="customers"||view==="reports")window.TimzyOrders?.load().then(()=>{if(state.view==="customers")window.TimzyBusinessDesk?.customers();if(state.view==="reports")window.TimzyBusinessDesk?.reports();});
      if(view==="customers")window.TimzyBusinessDesk?.customers();
      if(view==="reports")window.TimzyBusinessDesk?.reports();
    }
  }

  function populateMaterialOptions(selected = "") {
    const select = $("#productForm")?.elements?.materialProductId;
    if (!select) return;
    const fabrics = state.products.filter(p =>
      /^(fabrics?|materials?)$/i.test(String(p.category || "")) &&
      !["draft", "hidden", "deleted"].includes(String(p.status || "").toLowerCase())
    );
    select.innerHTML = '<option value="">Not linked yet</option>' +
      fabrics.map(p => `<option value="${escapeHTML(p.id)}">${escapeHTML(p.name)} · ${escapeHTML(p.color || "Colour unspecified")}</option>`).join("");
    select.value = selected;
  }

  function syncPlacement(section, category = '', type = '') {
    const form = $("#productForm");
    const data = placement.normalize(section, category, type);
    form.elements.storeSection.value = section;
    const categories = [...placement.groups[section]];
    if (!categories.includes(data.category)) categories.push(data.category);
    form.elements.category.innerHTML = categories.map(value => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
    form.elements.category.value = data.category;
    const types = section === 'outfits' ? [['Ready-Made','Ready-made'],['Custom Sewing','Made to measure / custom sewing']] : [[data.productType,section === 'materials' ? 'Fabric / Material' : 'Accessory']];
    form.elements.productType.innerHTML = types.map(([value,label]) => `<option value="${value}">${label}</option>`).join('');
    form.elements.productType.value = data.productType;
    $("#fabricProfileFields").hidden = section !== "materials";
    syncCatalogueRequiredFields();
    $("#productTypeCaption").textContent = section === 'outfits' ? 'Outfit type' : 'Product type';
    form.elements.measurementRequired.checked = data.productType === 'Custom Sewing';
    $("#productPlacementHint").textContent = section === 'accessories' ? 'Appears in accessory suggestions, outside the two main shop tabs.' : `Appears in the ${placement.labels[section]} tab.`;
    $("#materialLinkField").hidden = section !== 'outfits';
    if (section !== 'outfits') form.elements.materialProductId.value = '';
    if (data.productType === 'Custom Sewing' && !form.elements.sizes.value.trim()) form.elements.sizes.value = 'Custom';
    if (data.productType !== 'Custom Sewing' && form.elements.sizes.value === 'Custom') form.elements.sizes.value = '';
  }

  function syncCatalogueRequiredFields() {
    const form = $("#productForm"), section = form.elements.storeSection.value, status = form.elements.status.value,
      type = form.elements.productType.value, badge = form.elements.badge.value;
    form.elements.price.required = catalogueEdit.priceRequired(section,status,type,badge);
    form.elements.sizes.required = catalogueEdit.sizesRequired(section,status,type);
    $("#cataloguePriceHint").textContent = form.elements.price.required ?
      "Enter a positive price before publishing this product." :
      catalogueEdit.enquiryBadge(badge) ? "Explicit enquiry-only listing; you may save without setting a price." :
      "Leave unknown prices blank. Drafts may be edited without a price.";
  }

  function syncDiscountHint() {
    const form=$("#productForm"), hint=$("#catalogueDiscountHint");
    const conflicted=catalogueEdit.priceConflict(form.elements.price.value,form.elements.salePrice.value);
    hint.textContent=conflicted
      ? "Price needs review: enter the regular retail price and leave the discount blank, or use a genuine lower discount. Existing listed amounts are unchanged until you save corrected pricing."
      : "Not the purchase cost. Use only when discounted below the regular selling price.";
    hint.classList.toggle("price-review-warning",conflicted);
  }

  function revealEditor() {
    syncDiscountHint();
    $$("#productForm details").forEach(d=>d.open=false);
    editorTrigger = document.activeElement;
    $("#productModal").hidden = false;
    document.body.classList.add('editor-open');
    $(".editor-grid").scrollTop = 0;
    $("#productStoreSection").focus();
  }


  function renderVariantStock() {
    const form = $("#productForm"), root = $("#variantStockEditor");
    const list = JSON.parse(form.elements.variantsJson.value || "[]");
    root.replaceChildren();
    list.forEach((variant, index) => {
      const row = document.createElement("fieldset");
      const legend = document.createElement("legend"); legend.textContent = variant.color || "New variety / colour"; row.append(legend);
      const preview=document.createElement("img");
      preview.alt=(variant.color||"Fabric variety")+" — preview";
      preview.width=96;preview.height=96;preview.loading="lazy";
      preview.style.objectFit="cover";preview.style.borderRadius="8px";
      const syncPreview=value=>{
        const safe=/^(https:\/\/|assets\/img\/)/i.test(String(value||""));
        preview.hidden=!safe;
        if(safe)preview.src=String(value).startsWith("assets/")?"../"+value:value;
        else preview.removeAttribute("src");
      };
      syncPreview(variant.image);row.append(preview);
      const rawLabel=String(variant.color||"").split(" | ");
      let kind=rawLabel.length===2?rawLabel[0]:"",shade=rawLabel.length===2?rawLabel[1]:rawLabel[0];
      for (const [key, caption] of [["kind","Variety / motif (optional)"],["color","Colour"],["stockOnHand","Stock quantity"],["price","Variety price (₦ per selling unit)"],["image","Image URL / path"],["sizes","Sizes / selling units (comma separated)"]]) {
        const label = document.createElement("label"); label.textContent = caption;
        const input = document.createElement("input");
        input.value = key === "kind" ? kind : key === "color" ? shade : key === "sizes" ? (variant.sizes || []).join(", ") : variant[key] ?? "";
        if (key === "stockOnHand") { input.type = "number"; input.min = "0"; input.step = "1"; input.placeholder = "Not recorded"; }
        if (key === "price") { input.type="number"; input.min="0"; input.step="0.01"; input.placeholder="Not confirmed"; }
        if (key === "color") input.required = true;
        input.addEventListener("input", () => {
          const current = JSON.parse(form.elements.variantsJson.value || "[]");
          if(key==="kind"||key==="color"){
            if(key==="kind")kind=input.value.trim().replaceAll(" | "," ");else shade=input.value.trim().replaceAll(" | "," ");
            current[index].color=kind?kind+" | "+shade:shade;
          }else current[index][key] = key === "sizes" ? input.value.split(",").map(x=>x.trim()).filter(Boolean) : key === "stockOnHand" ? (input.value === "" ? null : Number(input.value)) : key === "price" ? (input.value === "" ? null : Number(input.value)) : input.value;
          if (key === "price") current[index]._priceEdited = true;
          if (key === "image") syncPreview(input.value);
          if (key === "color"||key === "kind") {preview.alt=current[index].color+" — preview";legend.textContent=current[index].color||"New variety / colour";}
          form.elements.variantsJson.value = JSON.stringify(current);
        });
        label.append(input); row.append(label);
      }
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Remove variety";
      remove.addEventListener("click", () => { const current = JSON.parse(form.elements.variantsJson.value || "[]"); current.splice(index,1); form.elements.variantsJson.value = JSON.stringify(current); renderVariantStock(); });
      row.append(remove); root.append(row);
    });
    form.elements.stockOnHand.disabled = list.length > 0;
  }

  function resetEditor() {
    state.editingId = null;
    state.editingRevision = null;
    state.images = [];
    if ($("#productForm")?.elements?.variantsJson) $("#productForm").elements.variantsJson.value = "[]";
    state.pendingFiles = [];
    state.replaceAll = false;
    $("#productForm").reset();
    $("#productForm").elements.variantsJson.value = "[]";
    $("#productForm").elements.status.value = "Draft";
    $("#productForm").elements.sizes.value = "";
    populateMaterialOptions();
    syncPlacement('outfits', 'Senator', 'Ready-Made');
    renderVariantStock();
    $("#productModalTitle").textContent = "Add Product";
    $("#deleteProductBtn").hidden = true;
    $("#uploadProgress").hidden = true;
    renderImagePreviews();
  }

  function openNewProduct() {
    if (state.role !== "admin") return;
    resetEditor();
    revealEditor();
  }

  function openEditProduct(id) {
    if (state.role !== "admin") return;
    const product = state.products.find(p => p.id === id);
    if (!product) return;

    resetEditor();
    state.editingId = id;
    state.editingRevision = product.updatedAt ?? null;
    if ($("#productForm")?.elements?.variantsJson) $("#productForm").elements.variantsJson.value = JSON.stringify(product.variants || [], null, 2);
    state.images = Array.isArray(product.images) && product.images.length
      ? [...product.images]
      : [product.image1, product.image2, product.image3, product.image4].filter(Boolean);

    const form = $("#productForm");
    const profile = window.TimzyFabric.profile(product);
    for (const key of [...Object.keys(window.TimzyFabric.fields), 'videoUrl']) form.elements['fabric_'+key].value = profile[key];
    Array.from(form.elements.fabric_occasions.options).forEach(option => {option.selected = profile.occasions.includes(option.value);});
    const badgeField = form.elements.badge;
    if (product.badge && ![...badgeField.options].some(option=>option.value===product.badge)) badgeField.add(new Option(product.badge,product.badge));
    const fields = [
      "id", "name", "sku", "category", "productType", "price", "salePrice", "stockOnHand",
      "fabricType", "materialProductId", "color", "sizes", "deliveryEstimate", "status", "badge",
      "description", "tags", "instagramVideoUrl", "imageSource"
    ];
    fields.forEach(field => {
      if (form.elements[field]) form.elements[field].value = field==="imageSource" && typeof product[field]!=="string" ? "" : Array.isArray(product[field]) ? product[field].join(", ") : product[field] ?? "";
    });
    syncPlacement(placement.sectionOf(product), product.category, product.productType);
    form.elements.id.value = id;
    form.elements.featured.checked = Boolean(product.featured);
    form.elements.measurementRequired.checked = Boolean(product.measurementRequired);

    renderVariantStock();
    $("#productModalTitle").textContent = "Edit Product";
    $("#deleteProductBtn").hidden = false;
    renderImagePreviews();
    revealEditor();
  }

  function closeEditor() {
    $("#productModal").hidden = true;
    document.body.classList.remove('editor-open');
    resetEditor();
    editorTrigger?.focus?.();
  }

  function renderImagePreviews() {
    const root = $("#imagePreviewGrid");
    const current = state.images.map((url, index) => ({ type: "saved", url, index }));
    const pending = state.pendingFiles.map((file, index) => ({ type: "pending", url: URL.createObjectURL(file), index }));

    const all = state.replaceAll ? pending : [...current, ...pending];

    root.innerHTML = all.length ? all.map((item, visualIndex) => `
      <div class="image-tile">
        <img src="${escapeHTML(item.url.startsWith("assets/") ? "../" + item.url : item.url)}" alt="Product image">
        ${visualIndex === 0 ? `<span class="cover-badge">Cover</span>` : ""}
        <button type="button" data-remove-image="${item.type}:${item.index}">×</button>
      </div>
    `).join("") : `<div class="empty-state"><p>No product images selected.</p></div>`;
  }

  function handleImageFiles(files) {
    const valid = [...files].filter(file => file.type.startsWith("image/"));
    if (!valid.length) return toast("Please choose image files.");
    state.pendingFiles.push(...valid);
    renderImagePreviews();
  }

  async function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const value = String(reader.result || "");
        resolve(value.includes(",") ? value.split(",")[1] : value);
      };
      reader.onerror = () => reject(reader.error || new Error("The image could not be read."));
      reader.readAsDataURL(file);
    });
  }

  async function uploadPendingImages(productId) {
    if (!state.pendingFiles.length) return [];

    const endpoint = String(state.settings.googleDriveUploadUrl || cfg.googleDriveUploadUrl || "").trim();
    const uploadToken = String(state.settings.googleDriveUploadToken || cfg.googleDriveUploadToken || "").trim();

    if (!endpoint) {
      throw new Error("Google Drive upload is not configured. Add the deployed Apps Script URL to googleDriveUploadUrl in assets/js/config.js.");
    }

    const progress = $("#uploadProgress");
    const bar = $("span", progress);
    progress.hidden = false;
    bar.style.width = "0%";

    const urls = [];

    for (let index = 0; index < state.pendingFiles.length; index += 1) {
      const file = state.pendingFiles[index];
      const base64 = await fileToBase64(file);

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "uploadProductImage",
          token: uploadToken,
          productId,
          category: $("#productForm").elements.category.value || "Products",
          fileName: file.name,
          mimeType: file.type,
          base64
        })
      });

      if (!response.ok) {
        throw new Error(`Google Drive upload failed with status ${response.status}.`);
      }

      const result = await response.json();

      if (!result.ok || !result.url) {
        throw new Error(result.error || "Google Drive did not return an image URL.");
      }

      urls.push(result.url);
      bar.style.width = `${Math.round(((index + 1) / state.pendingFiles.length) * 100)}%`;
    }

    return urls;
  }

  function formProductData() {
    const form = $("#productForm");
    const data = Object.fromEntries(new FormData(form).entries());

    return {
      name: data.name.trim(),
      sku: data.sku.trim(),
      ...placement.normalize(data.storeSection, data.category, data.productType),
      price: data.price.trim() === "" ? null : Number(data.price),
      salePrice: data.salePrice.trim() === "" ? null : Number(data.salePrice),
      fabricType: data.fabricType.trim(),
      materialProductId: String(data.materialProductId || "").trim(),
      color: data.color.trim(),
      sizes: data.sizes.trim() || (data.productType === "Custom Sewing" ? "Custom" : ""),
      deliveryEstimate: data.deliveryEstimate.trim() || "7–14 business days after confirmation",
      status: data.status,
      badge: data.badge,
      description: data.description.trim(),
      tags: data.tags.trim(),
      instagramVideoUrl: data.instagramVideoUrl.trim(),
      ...((data.imageSource?.trim() || typeof state.products.find(p=>p.id===state.editingId)?.imageSource === "string") ? {imageSource:String(data.imageSource||"").trim()} : {}),
      featured: form.elements.featured.checked,
      measurementRequired: form.elements.measurementRequired.checked,
      fabricProfile: (() => {
        const profile = {};
        for (const key of Object.keys(window.TimzyFabric.fields)) { if (key !== 'width' && key !== 'weight') profile[key] = String(data['fabric_'+key] || '').trim().slice(0,400); }
        const priorProfile = window.TimzyFabric.profile(state.products.find(p=>p.id===state.editingId));
        const rawWeight = state.products.find(p=>p.id===state.editingId)?.fabricProfile?.weight;
        // Retain any existing raw string exactly on unrelated edits.
        profile.weight = typeof rawWeight === 'string' && String(data.fabric_weight||'').trim() === priorProfile.weight && String(data.fabric_width||'').trim() === priorProfile.width ? rawWeight : window.TimzyFabric.packMeasurements(data.fabric_weight,data.fabric_width);
        const video = String(data.fabric_videoUrl || '').trim();
        if(video && !window.TimzyFabric.safeVideo(video)) throw Error('Use a direct HTTPS MP4 or WebM video URL.');
        profile.videoUrl = window.TimzyFabric.safeVideo(video);
        profile.occasions = Array.from(form.elements.fabric_occasions.selectedOptions).map(option=>option.value);
        return profile;
      })(),
      variants: (() => { const raw = form.elements.variantsJson?.value?.trim(); if (!raw) return []; const list = JSON.parse(raw); if (!Array.isArray(list) || list.length > 8) throw Error("Enter up to 8 color variants."); if(new Set(list.map(v=>String(v?.color||"").trim().toLowerCase())).size!==list.length) throw Error("Color names must be unique."); return list.map(v => { if (!v || !String(v.color || "").trim()) throw Error("Each variant needs a color."); const stock = v.stockOnHand == null || v.stockOnHand === "" ? null : Number(v.stockOnHand); if (stock !== null && (!Number.isSafeInteger(stock) || stock < 0)) throw Error("Stock must be a nonnegative integer."); if(v.sizes != null && (!Array.isArray(v.sizes) || v.sizes.length>40 || v.sizes.some(s=>typeof s!=="string" || s.includes("~")))) throw Error("Enter up to 40 size / selling unit labels per color."); const previous = state.products.find(p=>p.id===state.editingId); const price = catalogueEdit.variantPrice(v,catalogueEdit.effective(data.price,data.salePrice),catalogueEdit.effective(previous?.price,previous?.salePrice),Boolean(previous),String(v.color||"").includes(" | ")); if (price !== null && (!Number.isFinite(price) || price < 0)) throw Error("Price must be nonnegative."); const image=String(v.image || "").trim(); if(image && !/^(https:\/\/|assets\/img\/)/i.test(image)) throw Error("Use an HTTPS image URL or an assets/img path."); return {...(v.id ? {id:String(v.id)} : {}),color:String(v.color).trim(),image,stockOnHand:stock,price,sizes:Array.isArray(v.sizes)?v.sizes.map(String).map(x=>x.trim()).filter(Boolean):[]}; }); })(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
  }

  let productSaveInFlight = false;
  async function saveProduct(event) {
    event.preventDefault();
    if (productSaveInFlight) return;
    productSaveInFlight = true;
    try { await persistProduct(event); } finally { productSaveInFlight = false; }
  }

  async function persistProduct(event) {
    if (state.role !== "admin") { event?.preventDefault?.(); return; }
    event.preventDefault();
    let product;
    try { product = formProductData(); } catch (error) { return toast(error.message || "Invalid variants."); }
    if (state.editingId && placement.sectionOf(product) === 'materials' && state.products.find(p=>p.id===state.editingId)?.profileUnavailable) return toast('Fabric details could not load. Reload before saving to preserve existing details.');
    if (catalogueEdit.sizesRequired(placement.sectionOf(product),product.status,product.productType) && (!$("#productForm").elements.sizes.value.trim() || product.sizes.toLowerCase() === 'custom')) {
      return toast('Enter the ready-made sizes you actually stock, or choose made to measure.');
    }
    if (!product.name || !product.category || product.price !== null && (!Number.isFinite(product.price) || product.price < 0)) {
      return toast("Complete the required product fields.");
    }

    if (catalogueEdit.priceRequired(placement.sectionOf(product),product.status,product.productType,product.badge) && !(product.price > 0)) return toast("Enter a positive selling price before publishing this product.");
    const stockInput = $("#productForm").elements.stockOnHand.value;
    product.stockOnHand = product.variants.length ? (product.variants.every(v=>Number.isSafeInteger(v.stockOnHand)) ? product.variants.reduce((sum,v)=>sum+v.stockOnHand,0) : null) : stockInput === "" ? null : Number(stockInput);
    if (product.stockOnHand !== null && (!Number.isSafeInteger(product.stockOnHand) || product.stockOnHand < 0)) return toast("Enter a valid stock quantity.");
    if (!catalogueEdit.canPublishMensFabric({...product,badge:catalogueEdit.reference})) return toast("Confirm price and stock for each variety, or retain the warehouse sourcing reference-only listing.");
    if (product.salePrice !== null && (!Number.isFinite(product.salePrice) || product.salePrice < 0)) return toast("Enter a valid discounted price.");
    const previousPriceRecord = state.products.find(p=>p.id===state.editingId);
    if (!catalogueEdit.canSavePriceChange(product,previousPriceRecord)) return toast("Discounted price cannot exceed the regular selling price. Leave it blank for a single retail price.");
    if (product.materialProductId) {
      const match = state.products.find(p => p.id === product.materialProductId);
      if (!match || !/^(fabrics?|materials?)$/i.test(String(match.category || "")) ||
          ["draft", "hidden", "deleted"].includes(String(match.status || "").toLowerCase())) {
        return toast("Choose a published material product before linking this outfit.");
      }
    }

    if (product.status==="Published"&&previousPriceRecord?.status!=="Published") {
      if (!confirm("Publish this product to the public shop? For warehouse reference listings, customers can enquire before prices and samples are confirmed; otherwise verify selling details.")) return;
    }
    const editingId = state.editingId;
    const revision = state.editingRevision;
    const saveSession=state.session,saveUID=state.uid;
    const checkSave=()=>{if(state.session!==saveSession||state.uid!==saveUID||state.role!=="admin"||state.editingId!==editingId)throw Error("Product editor or account changed. Reopen the product before saving.");};
    const productId = editingId || slugify(product.name) || `product-${Date.now()}`;
    const uploadedFileNames = state.pendingFiles.map(file => file.name);
    const newUrls = await uploadPendingImages(productId);
    checkSave();
    if (product.variants.length && newUrls.length) {
      const normalizeName = value => slugify(String(value || "").replace(/\.[^.]+$/, ""));
      product.variants = product.variants.map(variant => {
        const color = slugify(variant.color);
        const index = uploadedFileNames.findIndex(name => { const stem = normalizeName(name); return stem === color || stem === `${productId}--${color}` || stem.endsWith(`--${color}`); });
        return index >= 0 ? { ...variant, image: newUrls[index] } : variant;
      });
    }
    const images = state.replaceAll ? newUrls : [...state.images, ...newUrls];

    product.images = images;
    if (!catalogueEdit.canPublishMensFabric(product)) return toast("Retain the reference-only badge while illustration images remain, or replace them with verified stock photographs.");
    product.image1 = images[0] || "";
    product.image2 = images[1] || "";
    product.image3 = images[2] || "";
    product.image4 = images[3] || "";
    product.createdAt = state.editingId
      ? state.products.find(p => p.id === state.editingId)?.createdAt || firebase.firestore.FieldValue.serverTimestamp()
      : firebase.firestore.FieldValue.serverTimestamp();

    const {fabricProfile, ...productDocument} = product;
    const ref = fb.db.collection(collections.products).doc(productId);
    await fb.db.runTransaction(async tx => {
      checkSave();
      const snapshot = await tx.get(ref);
      checkSave();
      if (editingId) {
        const current = snapshot.exists ? snapshot.data().updatedAt ?? null : null;
        const same = revision === null ? current === null : typeof revision.isEqual === 'function' && current != null && revision.isEqual(current);
        if (!snapshot.exists || !same) throw Error('Product changed since opening. Reload the product before saving.');
      } else if (snapshot.exists) throw Error('A product with this identifier already exists. Choose a different name.');
      tx.set(ref, productDocument, { merge: true });
      if (placement.sectionOf(product) === 'materials') tx.set(fb.db.collection('fabricProfiles').doc(productId), fabricProfile);
    });
    toast(state.editingId ? "Product updated." : "Product created.");
    closeEditor();
    await loadProducts();
    renderAll();
  }

  async function normalizeOutfitImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise((resolve,reject) => { img.onload = resolve; img.onerror = () => reject(Error("Cannot decode " + file.name)); img.src = url; });
      const scale = Math.min(1,1600 / Math.max(img.naturalWidth,img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("Image conversion unavailable.");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",0.9));
      if (!blob || blob.type !== "image/jpeg") throw Error("JPEG conversion failed.");
      return new File([blob],file.name.replace(/\.[^.]+$/,"")+".jpg",{type:"image/jpeg"});
    } finally { URL.revokeObjectURL(url); }
  }

  async function prepareHostedOutfits() {
    if (state.role !== "admin") return;
    const button = $("#prepareHostedOutfits"), status = $("#outfitImportStatus");
    if (button.disabled) return;
    button.disabled = true;
    const session = state.session;
    const check = () => { if (state.role !== "admin" || state.session !== session) throw Error("Admin session changed."); };
    const rows = [
      ["Heritage Isi Agu","Outfits","Black and gold","Isi Agu velvet; plain black trousers"],
      ["Charcoal Executive Suit","Outfits","Charcoal","Luxury Wool (proposed)"],
      ["Midnight Navy Senator","Senator","Navy","TR Superfine Navy Blue"],
      ["Burgundy Signature Senator","Senator","Burgundy","TR Superfine Dark Burgundy"],
      ["Slate Blue Senator","Senator","Slate blue","Supplier slate blue sample"],
      ["Chocolate Signature Senator","Senator","Chocolate brown","TR Superfine Coffee Brown"]
    ];
    try {
      const entries = rows.map(([name,category,color,fabricType],i) => {
        const sku = "TF-CONCEPT-"+String(i+1).padStart(3,"0");
        return {name,category,color,fabricType,sku,id:sku.toLowerCase(),url:new URL("../assets/img/outfit-concepts/"+sku+".webp",location.href).href};
      });
      for (const row of entries) {
        const response = await fetch(row.url,{method:"HEAD",cache:"no-cache"});
        if (!response.ok || !String(response.headers.get("content-type")).startsWith("image/")) throw Error("Hosted image not available: "+row.sku);
      }
      check();
      if (!confirm("Prepare six outfit drafts with no prices? Existing IDs will be skipped.")) return;
      let created=0, skipped=0;
      for (const row of entries) {
        check();
        const ref=fb.db.collection(collections.products).doc(row.id);
        const stamp=firebase.firestore.FieldValue.serverTimestamp();
        const product={name:row.name,sku:row.sku,category:row.category,storeSection:"outfits",productType:"Custom Sewing",status:"Draft",price:null,salePrice:null,stockOnHand:null,sizes:"Custom",color:row.color,fabricType:row.fabricType,materialProductId:"",measurementRequired:true,description:"Made-to-measure "+row.name+". AI design preview; fabric match and availability subject to confirmation.",images:[row.url],image1:row.url,variants:[],featured:false,badge:"",tags:"Made to measure",createdAt:stamp,updatedAt:stamp};
        const added=await fb.db.runTransaction(async tx=>{check();const existing=await tx.get(ref);if(existing.exists)return false;check();tx.set(ref,product);return true;});
        if(added)created++;else skipped++;
      }
      status.textContent=created+" drafts created; "+skipped+" existing skipped. Enter prices before publishing.";
    } catch(error) { status.textContent="Preparation stopped: "+error.message; }
    finally {button.disabled=false;if(state.role==="admin"&&state.session===session){try{await loadProducts();renderAll();}catch{toast("Reload products to see saved drafts.");}}}
  }

  async function prepareAtelierDrafts() {
    if (state.role !== "admin") return;
    const button = $("#prepareAtelierDrafts"), status = $("#atelierDraftStatus");
    if (button.disabled || !confirm("Prepare ten NEW outfit design drafts for private review? Existing records are preserved. No stock, price or size values are entered and nothing will be published.")) return;
    const session = state.session, uid = state.uid;
    const check = () => { if (state.role !== "admin" || state.session !== session || state.uid !== uid) throw Error("Admin session changed."); };
    button.disabled = true;
    status.textContent = "Checking ten design concept images…";
    try {
      const response = await fetch("../data/outfit-atelier.draft.json", {cache:"no-store"});
      if (!response.ok) throw Error("Could not load atelier draft catalogue.");
      const manifest = await response.json(), rows = window.TimzyOutfitAtelier.validate(manifest);
      await Promise.all(rows.map(async row => {
        check();
        const image = await fetch(new URL("../" + row.image1, location.href), {method:"HEAD",cache:"no-cache"});
        if (!image.ok || !String(image.headers.get("content-type")).startsWith("image/")) throw Error("Design concept image unavailable: " + row.name);
      }));
      check();
      const result = await window.TimzyOutfitAtelier.createOnly({
        db:fb.db, collection:fb.db.collection(collections.products), manifest, check,
        timestamp:() => firebase.firestore.FieldValue.serverTimestamp()
      });
      check();
      status.textContent = result.created + " new outfit concept drafts created; " + result.skipped + " matching records preserved. Nothing published.";
      await loadProducts(); renderAll();
    } catch (error) { status.textContent = error.message || "Could not prepare atelier catalogue."; }
    finally { button.disabled = false; }
  }

  async function importOutfitDrafts(files) {
    if (state.role !== "admin") return;
    const button = $("#importOutfitsBtn"), status = $("#outfitImportStatus");
    if (button.disabled) return;
    button.disabled = true;
    const session = state.session;
    const checkSession = () => { if (state.role !== "admin" || session !== state.session) throw Error("Admin session changed."); };
    try {
      const manifest = files.find(f => f.name === "products.json");
      if (!manifest || manifest.size > 200000) throw Error("Select the extracted products.json and its outfit images together.");
      const rows = JSON.parse(await manifest.text());
      if (!Array.isArray(rows) || !rows.length || rows.length > 50) throw Error("Import 1–50 outfits at a time.");
      const ids = new Set();
      const entries = rows.map(row => {
        if (!row || !/^tf-concept-[a-z0-9-]{1,60}$/.test(row.id) || ids.has(row.id) || typeof row.name !== "string" || !row.name.trim() || row.name.length > 150 || !["Senator","Agbada","Outfits","Clothing"].includes(row.category)) throw Error("Invalid or duplicate outfit record.");
        ids.add(row.id);
        const file = files.find(f => f.name === row.imageFile);
        if (!file || !["image/webp","image/jpeg","image/png"].includes(file.type) || file.size > 5000000) throw Error("Missing or invalid image for " + row.name);
        return {row,file};
      });
      if (!confirm("Import " + entries.length + " outfit drafts? Existing product IDs will be skipped.")) return;
      const endpoint = String(state.settings.googleDriveUploadUrl || cfg.googleDriveUploadUrl || "").trim();
      const token = String(state.settings.googleDriveUploadToken || cfg.googleDriveUploadToken || "").trim();
      if (!endpoint) throw Error("Google Drive upload is not configured.");
      let created = 0, skipped = 0;
      for (const {row,file} of entries) {
        checkSession();
        status.textContent = "Importing " + row.name + "… (" + created + " created, " + skipped + " skipped)";
        const ref = fb.db.collection(collections.products).doc(row.id);
        if ((await ref.get({source:"server"})).exists) { skipped++; continue; }
        const uploadFile = await normalizeOutfitImage(file);
        const base64 = await fileToBase64(uploadFile);
        checkSession();
        const response = await fetch(endpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action:"uploadProductImage",token,productId:row.id,category:row.category,fileName:uploadFile.name,mimeType:uploadFile.type,base64})});
        if (!response.ok) throw Error("Image upload failed for " + row.name);
        const result = await response.json();
        if (!result.ok) {
          const detail = String(result.error || result.message || "").toLowerCase();
          const reason = /token|unauthor|permission|forbidden/.test(detail) ? "Upload authorization rejected; check admin upload settings" : /mime|format|type|extension/.test(detail) ? "Storage rejected the image format" : /quota|limit|size/.test(detail) ? "Storage quota or size limit" : "Storage service rejected the upload";
          throw Error(reason + " for " + row.name);
        }
        if (typeof result.url !== "string" || !/^https:\/\//i.test(result.url)) throw Error("Storage returned no valid HTTPS image URL for " + row.name);
        checkSession();
        const stamp = firebase.firestore.FieldValue.serverTimestamp();
        const product = {name:row.name.trim(),sku:String(row.sku || row.id).slice(0,100),category:row.category,productType:"Custom Sewing",status:"Draft",price:null,salePrice:null,stockOnHand:null,sizes:"Custom",color:String(row.color || "").slice(0,100),fabricType:String(row.fabricType || "").slice(0,300),materialProductId:"",measurementRequired:true,description:String(row.description || "").slice(0,2000),imageSource:"AI design preview; fabric match subject to confirmation",images:[result.url],image1:result.url,variants:[],featured:false,badge:"",tags:"Made to measure",createdAt:stamp,updatedAt:stamp};
        const added = await fb.db.runTransaction(async tx => { checkSession(); const existing = await tx.get(ref); if(existing.exists) return false; tx.set(ref,product); return true; });
        if (added) created++; else skipped++;
      }
      status.textContent = "Import complete: " + created + " drafts created, " + skipped + " existing skipped. Add prices before publishing.";
    } catch (error) {
      status.textContent = "Import stopped: " + error.message + ". Previously saved drafts are retained; retry skips existing IDs.";
    } finally {
      button.disabled = false;
      if (state.role === "admin" && session === state.session) { try { await loadProducts(); renderAll(); } catch { toast("Reload products to see saved drafts."); } }
    }
  }

  async function deleteProduct() {
    if (state.role !== "admin") return;
    if (!state.editingId) return;
    const product = state.products.find(p => p.id === state.editingId);
    if (!confirm(`Archive "${product?.name || "this product"}" as a draft?`)) return;

    await fb.db.collection(collections.products).doc(state.editingId).update({status: "Draft", updatedAt: firebase.firestore.FieldValue.serverTimestamp()});
    toast("Product archived as a draft.");
    closeEditor();
    await loadProducts();
    renderAll();
  }

  async function duplicateProduct(id) {
    if (state.role !== "admin") return;
    const product = state.products.find(p => p.id === id);
    if (!product) return;
    const copyId = `${id}-copy-${Date.now().toString().slice(-5)}`;
    const copy = {
      ...product,
      name: `${product.name} Copy`,
      sku: `${product.sku || id}-COPY`,
      status: "Draft",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    delete copy.id;
    delete copy.stockOnHand;
    if (Array.isArray(copy.variants)) copy.variants = copy.variants.map(v => ({...v, stockOnHand:null}));
    copy.quantity = "Verify availability before publishing";
    delete copy.fabricProfile;
    delete copy.profileUnavailable;
    await fb.db.collection(collections.products).doc(copyId).set(copy);
    toast("Product duplicated.");
    await loadProducts();
    renderAll();
  }


  function renderStockSaleProducts() {
    const form = $("#stockSaleForm");
    const current = form.elements.productId.value;
    form.elements.productId.replaceChildren(new Option("Choose product",""));
    if (state.role === "admin") state.products.filter(p=>["Published","Out of Stock"].includes(p.status)).forEach(p=>form.elements.productId.add(new Option(p.name,p.id)));
    form.elements.productId.value = current;
    renderStockSaleColours();
  }
  function renderStockSaleColours() {
    const form = $("#stockSaleForm"), product = state.products.find(p=>p.id===form.elements.productId.value);
    const variants = product?.variants || [];
    form.elements.colour.replaceChildren(new Option(variants.length ? "Choose colour" : "No colour options",""));
    variants.forEach(v=>form.elements.colour.add(new Option(v.color,v.color)));
    form.elements.colour.required = variants.length > 0;
  }
  async function submitStockSale(event) {
    event.preventDefault();
    if (state.role !== "admin") return;
    const form = event.currentTarget, button = form.querySelector('button[type="submit"]');
    if (button.disabled || !form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form).entries());
    const quantity = Number(data.quantity), amount = Number(data.amount), reference = data.reference.trim();
    if (!reference || !Number.isSafeInteger(quantity) || quantity < 1 || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000) throw Error("Enter valid sale details.");
    button.disabled = true;
    try {
      const productRef = fb.db.collection(collections.products).doc(data.productId);
      const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(reference.toLowerCase()));
      const saleId = "stock-" + Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,"0")).join("");
      const saleRef = fb.db.collection(collections.sales).doc(saleId);
      await fb.db.runTransaction(async tx => {
        const existing = await tx.get(saleRef), snapshot = await tx.get(productRef);
        if (existing.exists) throw Error("This receipt reference has already been recorded.");
        if (!snapshot.exists) throw Error("Product no longer exists.");
        const p = snapshot.data();
        if (!["Published","Out of Stock"].includes(p.status)) throw Error("Product is not active.");
        const variants = p.variants || [];
        let stock = p.stockOnHand, updated = variants;
        if (variants.length) {
          const index = variants.findIndex(v=>v.color===data.colour);
          if (index < 0) throw Error("Choose a valid colour.");
          const v = variants[index];
          if (!Number.isSafeInteger(v.stockOnHand) || v.stockOnHand < quantity) throw Error("Insufficient or unrecorded colour stock.");
          updated = variants.map((v,i)=>i===index?{...v,stockOnHand:v.stockOnHand-quantity}:v);
          stock = updated.every(v=>Number.isSafeInteger(v.stockOnHand)) ? updated.reduce((sum,v)=>sum+v.stockOnHand,0) : null;
        } else {
          if (!Number.isSafeInteger(stock) || stock < quantity) throw Error("Insufficient or unrecorded product stock.");
          stock -= quantity;
        }
        const description = (p.name + (data.colour ? " / "+data.colour : "") + " × "+quantity+" | Receipt: "+reference).slice(0,1000);
        tx.update(productRef,{stockOnHand:stock,...(variants.length?{variants:updated}:{}),updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
        tx.set(saleRef,{description,amount,date:data.date,createdBy:state.uid,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
      });
      form.reset(); initDates(); toast("Sale recorded and stock deducted.");
      await loadProducts(); await loadRecords("sales"); renderAll();
    } finally { button.disabled = false; }
  }

  async function submitRecord(type, event) {
    return guardedSubmission(event, form=>persistRecord(type, form));
  }
  async function persistRecord(type, form) {
    if (!['admin','staff'].includes(state.role)) return;
    const data = Object.fromEntries(new FormData(form).entries());
    if (!data.description.trim() || !Number.isFinite(Number(data.amount)) || Number(data.amount) <= 0 || Number(data.amount) > 1000000000) {
      return toast("Enter a description and a positive amount up to ₦1,000,000,000.");
    }
    const targetCollection = type === "expenses" ? "expenseRequests" : collections[type];
    try {
      await fb.db.collection(targetCollection).add({
        description: data.description.trim(),
        amount: Number(data.amount || 0),
        date: data.date,
        createdBy: state.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        ...(type === "expenses" ? {status:"pending"} : {})
      });
    } catch (error) {
      console.error('Timzy Firestore create failed:',targetCollection,error);
      toast(error.code === 'permission-denied'
        ? 'Permission denied writing '+targetCollection+'. Check published Firebase rules and account access.'
        : 'Could not save '+type+': '+(error.code || 'unknown error'));
      return;
    }
    form.reset();
    initDates();
    toast(type === "sales" ? "Sale recorded." : "Expense submitted for approval.");
    if (type === "expenses") await loadOperationsRequests(); else await loadRecords(type);
    renderStats();
    renderRecords(type);
    renderActivity();
    renderOperations();
  }

  async function saveSettings(event) {
    if (state.role !== "admin") { event?.preventDefault?.(); return; }
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    await fb.db.collection(collections.settings).doc("store").set({
      ...data,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    state.settings = data;
    toast("Settings saved.");
  }

  async function savePublicContact(event) {
    event.preventDefault();
    if (state.role !== "admin") return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form).entries());
    for (const [key,value] of Object.entries(data)) data[key] = value.trim();
    for (const key of ["mapsUrl","instagramUrl","facebookUrl","tiktokUrl"]) {
      if (data[key] && (!/^https:\/\//i.test(data[key]) || !/^https:$/.test(new URL(data[key]).protocol))) throw new Error(key+" must use HTTPS.");
    }
    await fb.db.collection("publicSettings").doc("contact").set({...data,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
    state.publicContact = data;
    toast("Public contact information saved.");
  }

  function previewInstagram() {
    const url = $("#productForm").elements.instagramVideoUrl.value.trim();
    const embed = instagramEmbed(url);
    if (!embed) return toast("Enter a valid Instagram post or Reel URL.");
    $("#adminInstagramFrame").src = embed;
    $("#videoPreviewModal").hidden = false;
  }

  function bindEvents() {
    $("#resetPasswordBtn").addEventListener("click", async () => {
      if (!requireFirebase()) return;
      const email = $("#adminLoginForm").elements.email;
      if (!email.value.trim() || !email.reportValidity()) return;
      try {
        await fb.auth.sendPasswordResetEmail(email.value.trim());
        $("#loginMessage").textContent = "If this email has an account, a password setup link has been requested. Check your inbox and spam folder.";
      } catch {
        $("#loginMessage").textContent = "Could not request a password link. Check your connection and try again later.";
      }
    });
    $("#adminLoginForm").addEventListener("submit", async event => {
      event.preventDefault();
      if (!requireFirebase()) return;
      const data = Object.fromEntries(new FormData(event.currentTarget).entries());
      $("#loginMessage").textContent = "Signing in...";
      try {
        await withDeadline(fb.auth.signInWithEmailAndPassword(data.email, data.password), 15000, "Sign-in timed out. Check your connection and Firebase Authentication settings, then try again.");
        // Do not clear the authorization error set by onAuthStateChanged.
        // Firebase sign-in success does not imply a valid active access/{uid} role.
      } catch (error) {
        $("#loginMessage").textContent = error.message;
      }
    });

    $("#logoutBtn").addEventListener("click", () => fb.auth.signOut());
    $("#mobileSidebarBtn").addEventListener("click",toggleSidebar);
    $("#mobileMoreBtn").addEventListener("click",toggleSidebar);
    $("#sidebarScrim").addEventListener("click",()=>closeSidebar(true));
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$(".sidebar").classList.contains("open"))closeSidebar(true);});
    window.matchMedia?.("(min-width:981px)")?.addEventListener?.("change",e=>{if(e.matches)closeSidebar(false);});
    $("#clearProductFilters").addEventListener("click",()=>clearProductFilters());
    $("#productForm").addEventListener("invalid",e=>{const details=e.target.closest("details");if(details)details.open=true;},true);

    document.addEventListener("click", event => {
      const viewButton = event.target.closest("[data-view]");
      if (viewButton) switchView(viewButton.dataset.view);

      const review=event.target.closest("[data-review-jump]");if(review)jumpToReview(review.dataset.reviewJump);
      const quick=event.target.closest("[data-status-quick]");if(quick&&state.role==="admin") {$("#productStatusFilter").value=quick.dataset.statusQuick;renderProducts();}
      if(event.target.closest("[data-clear-product-filters]"))clearProductFilters();
      const edit = event.target.closest("[data-edit-product]");
      if (edit) openEditProduct(edit.dataset.editProduct);

      const duplicate = event.target.closest("[data-duplicate-product]");
      if (duplicate) duplicateProduct(duplicate.dataset.duplicateProduct);

      const remove = event.target.closest("[data-remove-image]");
      if (remove) {
        const [type, indexValue] = remove.dataset.removeImage.split(":");
        const index = Number(indexValue);
        if (type === "saved") state.images.splice(index, 1);
        if (type === "pending") state.pendingFiles.splice(index, 1);
        renderImagePreviews();
      }

      if (event.target.closest("[data-close-video]")) {
        $("#videoPreviewModal").hidden = true;
        $("#adminInstagramFrame").src = "";
      }
    });

    $("#quickAddProduct").addEventListener("click", openNewProduct);
    $("#addProductBtn").addEventListener("click", openNewProduct);
    $("#prepareHostedOutfits").addEventListener("click", prepareHostedOutfits);
    $("#prepareAtelierDrafts")?.addEventListener("click", prepareAtelierDrafts);
    $("#importOutfitsBtn").addEventListener("click", () => { if (state.role === "admin") $("#outfitImportFiles").click(); });
    $("#outfitImportFiles").addEventListener("change", event => { const files = Array.from(event.target.files); event.target.value = ""; if (files.length) importOutfitDrafts(files); });
    $("#closeProductModal").addEventListener("click", closeEditor);
    $("#cancelProductBtn").addEventListener("click", closeEditor);
    $("#seedFabricDrafts")?.addEventListener("click", async () => {
      if (state.role !== "admin") return;
      const button = $("#seedFabricDrafts");
      button.disabled = true;
      try {
        const response = await fetch("../data/material-variants.draft.json", {cache:"no-store"});
        if (!response.ok) throw Error("Could not load material catalogue.");
        const {products} = await response.json();
        const collection = fb.db.collection(collections.products);
        const current = await collection.get();
        const conflicts = current.docs.filter(doc => products.some(p => p.id !== doc.id &&
          (String(doc.data().name || "").toLowerCase() === p.name.toLowerCase() || doc.data().sku === p.sku)));
        if (conflicts.length) throw Error("A matching fabric already exists under another ID. Edit that product to avoid duplicates.");
        await fb.db.runTransaction(async transaction => {
          const refs = products.map(p => collection.doc(p.id));
          const snapshots = await Promise.all(refs.map(ref => transaction.get(ref)));
          snapshots.forEach((snapshot, i) => {
            if (snapshot.exists) return; // Never overwrite merchant data or existing images.
            const {id, ...product} = products[i];
            product.variants = product.variants.map(({imageStatus, ...variant}) => variant);
            transaction.set(refs[i], {...product,
              createdAt:firebase.firestore.FieldValue.serverTimestamp(),
              updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
          });
        });
        await loadProducts(); renderAll();
        toast("Missing fabric drafts prepared with all 14 images. Existing products preserved.");
      } catch (error) { toast(error.message || "Could not prepare fabrics."); }
      finally { button.disabled = false; }
    });
    $("#publishExistingOutfitConcepts")?.addEventListener("click",async()=>{
      if(state.role!=="admin")return;
      const button=$("#publishExistingOutfitConcepts"),status=$("#outfitPublicationStatus");
      if(button.disabled||!confirm("Publish exactly six existing bespoke design concepts as enquiry-only? These are illustrative previews, not finished-garment photographs or ready-made inventory. Prices, stock, sizes and variants remain unchanged."))return;
      const session=state.session,uid=state.uid;
      const check=()=>{if(state.role!=="admin"||state.session!==session||state.uid!==uid)throw Error("Admin session changed.");};
      button.disabled=true;status.textContent="Verifying design images…";
      try {
        for(const row of window.TimzyOutfitPublication.rows){
          check();
          const response=await fetch(new URL("../"+row.path,location.href),{method:"HEAD",cache:"no-cache"});
          if(!response.ok||!String(response.headers.get("content-type")).startsWith("image/"))throw Error("Design image unavailable: "+row.name);
        }
        const result=await window.TimzyOutfitPublication.publishExisting({db:fb.db,collection:fb.db.collection(collections.products),check,timestamp:()=>firebase.firestore.FieldValue.serverTimestamp()});
        check();
        status.textContent="Published: "+(result.updated.join(", ")||"none")+". "+Object.entries(result.diagnostics).map(([id,reasons])=>id+": "+reasons.join("; ")).join(" | ");
        await loadProducts();renderAll();
      }catch(error){status.textContent=error.message||"Publication failed.";}finally{button.disabled=false;}
    });
    $("#repairMaterialCatalogue")?.addEventListener("click", async () => {
      if (state.role !== "admin") return;
      const button=$("#repairMaterialCatalogue"), status=$("#materialRepairStatus");
      if(button.disabled||!confirm("Publish the six named materials as enquiry-only and update two existing descriptions? High Target and Hollandis use a sample-pending notice, not an actual photo. No prices, stock, variants or unidentified material will be changed.")) return;
      const session=state.session,uid=state.uid;
      const check=()=>{if(state.role!=="admin"||state.session!==session||state.uid!==uid)throw Error("Admin session changed.");};
      button.disabled=true;status.textContent="Checking material images…";
      try {
        const response=await fetch("../data/material-catalogue-repair.json",{cache:"no-store"});
        if(!response.ok)throw Error("Could not load repair manifest.");
        const manifest=await response.json();
        const rows=window.TimzyMaterialRepair.validate(manifest);
        for(const row of rows) for(const path of row.image?[row.image]:(row.expectedImages||[])){
          check();
          const image=await fetch(new URL("../"+path,location.href),{method:"HEAD",cache:"no-cache"});
          if(!image.ok||!String(image.headers.get("content-type")).startsWith("image/"))throw Error("Image unavailable: "+row.name);
        }
        const result=await window.TimzyMaterialRepair.repair({db:fb.db,collection:fb.db.collection(collections.products),manifest,check,timestamp:()=>firebase.firestore.FieldValue.serverTimestamp()});
        check();
        status.textContent="Updated: "+(result.updated.join(", ")||"none")+". Guarded/skipped: "+(result.skipped.join(", ")||"none")+". "+Object.entries(result.diagnostics||{}).map(([id,reasons])=>id+": "+reasons.join("; ")).join(" | ");
        await loadProducts();renderAll();
      } catch(error){status.textContent=error.message||"Catalogue repair failed.";}
      finally{button.disabled=false;}
    });
    $("#seedMensFabricDrafts")?.addEventListener("click", async () => {
      if(state.role!=="admin")return;
      const button=$("#seedMensFabricDrafts"),status=$("#mensFabricDraftStatus");
      if(button.disabled||!confirm("Prepare men’s fabric drafts with illustrated variety photos? Existing commercial records will be preserved. No product will be published, and all new prices and stock remain blank."))return;
      const session=state.session,uid=state.uid;
      const check=()=>{if(state.role!=="admin"||state.session!==session||state.uid!==uid)throw Error("Admin session changed.");};
      button.disabled=true;status.textContent="Verifying all 32 fabric illustrations…";
      try {
        const response=await fetch("../data/mens-fabric-drafts.json",{cache:"no-store"});
        if(!response.ok)throw Error("Could not load men’s fabric catalogue.");
        const manifest=await response.json(),rows=window.TimzyMensFabricDrafts.validate(manifest);
        const paths=rows.flatMap(r=>r.images);
        for(let i=0;i<paths.length;i+=6){
          check();
          await Promise.all(paths.slice(i,i+6).map(async path=>{
            const image=await fetch(new URL("../"+path,location.href),{cache:"no-cache"});
            if(!image.ok||!String(image.headers.get("content-type")).startsWith("image/"))throw Error("Fabric image unavailable: "+path);
            const bytes=await image.arrayBuffer();
            const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
            if(bytes.byteLength!==manifest.media[path].bytes||hash!==manifest.media[path].sha256)throw Error("Fabric illustration integrity check failed: "+path);
          }));
        }
        check();
        const result=await window.TimzyMensFabricDrafts.createOnly({db:fb.db,collection:fb.db.collection(collections.products),manifest,check,timestamp:()=>firebase.firestore.FieldValue.serverTimestamp()});
        check();
        status.textContent=result.created.length+" drafts created; "+result.enriched.length+" existing private drafts received varieties; "+result.skipped.length+" preserved. Nothing published. "+result.skipped.join(" | ");
        await loadProducts();renderAll();
      }catch(error){status.textContent=error.message||"Could not prepare men’s fabric drafts.";}
      finally{button.disabled=false;}
    });
    $("#seedResearchDrafts")?.addEventListener("click", async () => {
      if (state.role !== "admin") return;
      const button = $("#seedResearchDrafts"), status = $("#researchImportStatus");
      if (button.disabled) return;
      if (!confirm("Prepare unique sourcing-only material drafts? Existing records will be skipped. No prices or stock will be entered, and nothing will be published.")) return;
      const session = state.session, uid = state.uid;
      const check = () => { if (state.role !== "admin" || state.session !== session || state.uid !== uid) throw Error("Admin session changed."); };
      button.disabled = true;
      status.textContent = "Checking reference images…";
      try {
        const response = await fetch("../data/material-research.draft.json", {cache:"no-store"});
        if (!response.ok) throw Error("Could not load research catalogue.");
        const manifest = await response.json();
        const rows = window.TimzyMaterialResearch.validate(manifest);
        for (const row of rows) {
          check();
          const image = await fetch(new URL("../" + row.image1, location.href), {method:"HEAD", cache:"no-cache"});
          if (!image.ok || !String(image.headers.get("content-type")).startsWith("image/")) throw Error("Reference image unavailable: " + row.name);
        }
        check();
        const result = await window.TimzyMaterialResearch.createOnly({
          db:fb.db, collection:fb.db.collection(collections.products), manifest, check,
          timestamp:() => firebase.firestore.FieldValue.serverTimestamp()
        });
        check();
        status.textContent = result.created + " research drafts created; " + result.skipped + " matching existing records preserved. No products published.";
        await loadProducts(); renderAll();
      } catch (error) { status.textContent = error.message || "Could not prepare research catalogue."; }
      finally { button.disabled = false; }
    });
    async function runFinalCatalogueAction(action, button, status) {
      if (state.role !== "admin" || button.disabled) return;
      const importing=action==="drafts";
      const confirmation=importing
        ? "Prepare nine new sourcing or tailoring reference drafts? Existing products are preserved; no prices, stock, or publication."
        : "Correct the exact four inspected Agbada metadata records and add clearly labelled category photographs for High Target and Hollandis? Existing data that changed will be skipped. Prices, stock, and product status are preserved.";
      if (!confirm(confirmation)) return;
      const session=state.session,uid=state.uid;
      const check=()=>{if(state.role!=="admin"||state.session!==session||state.uid!==uid)throw Error("Admin session changed.");};
      button.disabled=true;status.textContent="Checking reviewed catalogue references…";
      try {
        const response=await fetch("../data/final-catalogue-references.json",{cache:"no-store"});
        if(!response.ok)throw Error("Could not load final catalogue manifest.");
        const manifest=window.TimzyFinalCatalogue.validate(await response.json());
        for(const row of importing?manifest.drafts:manifest.references){
          check();
          const image=await fetch(new URL("../"+row.asset.path,location.href),{method:"HEAD",cache:"no-cache"});
          if(!image.ok||!String(image.headers.get("content-type")).startsWith("image/"))throw Error("Reference image unavailable: "+row.asset.path);
        }
        const args={db:fb.db,collection:fb.db.collection(collections.products),manifest,check,timestamp:()=>firebase.firestore.FieldValue.serverTimestamp()};
        const result=await (importing?window.TimzyFinalCatalogue.createOnly(args):window.TimzyFinalCatalogue.repair(args));
        check();
        const updated=(importing?result.created:result.updated);
        await loadProducts();check();renderAll();
        status.textContent=(importing?"Private drafts created: ":"Guarded records updated: ")+updated.length+" ("+(updated.join(", ")||"none")+"). Skipped/preserved: "+(result.skipped.join(", ")||"none")+".";
      }catch(error){status.textContent=error.message||"Catalogue action failed.";}
      finally{button.disabled=false;}
    }
    let launchReview=null;
    $("#reviewCatalogueLaunch")?.addEventListener("click",async()=>{
      if(state.role!=="admin")return;
      const reviewBtn=$("#reviewCatalogueLaunch"), panel=$("#catalogueLaunchPreview"), status=$("#catalogueLaunchStatus");
      launchReview=null;panel.hidden=true;reviewBtn.disabled=true;status.textContent="Reviewing current products and reference images…";
      const session=state.session,uid=state.uid,check=()=>{if(state.role!=="admin"||state.session!==session||state.uid!==uid)throw Error("Admin session changed.");};
      try{
        await loadProducts();check();renderAll();
        const api=window.TimzyCatalogueLaunch, all=state.products.slice(), candidates=all.filter(p=>api.plan(p));
        const material=candidates.filter(p=>api.isMaterial(p)&&!api.sourced(p));
        const missing=[];
        const imageChecks=all.filter(p=>!api.excluded(p)).map(p=>({name:p.name,image:p.id==="adire"?"../"+api.adireImages[0]:api.covers[p.id]?"../"+api.covers[p.id]:imageOf(p)}));
        imageChecks.push(...api.adireImages.slice(1).map((image,i)=>({name:"Adire variety "+(i+1),image:"../"+image})));
        // Check actual image decoding, including external merchant-hosted images.
        for(let i=0;i<imageChecks.length;i+=10){
          check();
          await Promise.all(imageChecks.slice(i,i+10).map(row=>new Promise(resolve=>{
            const im=new Image();let settled=false;
            const finish=ok=>{if(settled)return;settled=true;clearTimeout(timer);if(!ok)missing.push(row.name);resolve();};
            const timer=setTimeout(()=>finish(false),7000);im.onload=()=>finish(im.naturalWidth>0);im.onerror=()=>finish(false);im.src=row.image;
          })));
        }
        check();
        launchReview={session,uid,products:all};
        $("#catalogueLaunchSummary").textContent=candidates.length+" records to update · "+candidates.filter(p=>p.status!=="Published").length+" newly public · "+material.length+" materials to initialize · "+all.filter(api.excluded).length+" excluded.";
        $("#catalogueImageAudit").textContent=imageChecks.length-missing.length+" of "+imageChecks.length+" reference / cover images decoded. "+(missing.length?"Images needing review: "+missing.join(", "):"All covers and new Adire variety images load.");
        $("#applyCatalogueLaunch").disabled=candidates.length===0||missing.some(name=>name.startsWith("Adire")||["Cashmere Fabric","Tailoring Lining","Isi Agu (Ishagu) Fabric","Nigerian Wax"].includes(name));panel.hidden=false;status.textContent="Review complete. No records changed yet.";
      }catch(error){status.textContent=error.message||"Could not review catalogue.";}finally{reviewBtn.disabled=false;}
    });
    $("#applyCatalogueLaunch")?.addEventListener("click",async()=>{
      const review=launchReview,btn=$("#applyCatalogueLaunch"),status=$("#catalogueLaunchStatus");
      if(!review||btn.disabled||state.role!=="admin"||state.session!==review.session||state.uid!==review.uid)return;
      if(!confirm("Publish the reviewed named catalogue and initialize warehouse allowances at 100 yards per material or variant? Existing prices will be preserved. Reference images remain enquiry-only; unidentified or excluded fabrics stay private."))return;
      const check=()=>{if(state.role!=="admin"||state.session!==review.session||state.uid!==review.uid)throw Error("Admin session changed.");};
      btn.disabled=true;$("#reviewCatalogueLaunch").disabled=true;launchReview=null;
      try{
        const result=await window.TimzyCatalogueLaunch.apply({db:fb.db,collection:fb.db.collection(collections.products),products:review.products,check,timestamp:()=>firebase.firestore.FieldValue.serverTimestamp(),onProgress:(done,total)=>{status.textContent="Updated "+done+" of "+total+" reviewed records…";}});
        check();await loadProducts();check();renderAll();
        status.textContent="Launch complete: "+result.updated+" records updated. "+(result.skipped.length?"Concurrent edits skipped: "+result.skipped.join(", "):"No concurrent edits skipped.")+" Prices preserved; no orders or payments created.";
      }catch(error){status.textContent="Launch stopped: "+(error.message||"Unknown error")+". Review again to safely resume; previously initialized records will not reset stock.";}finally{$("#reviewCatalogueLaunch").disabled=false;$("#catalogueLaunchPreview").hidden=true;}
    });
    $("#prepareFinalCatalogueDrafts")?.addEventListener("click",()=>runFinalCatalogueAction("drafts",$("#prepareFinalCatalogueDrafts"),$("#finalCatalogueDraftStatus")));
    $("#repairFinalCatalogue")?.addEventListener("click",()=>runFinalCatalogueAction("repair",$("#repairFinalCatalogue"),$("#finalCatalogueRepairStatus")));
    $("#addVariantStock").addEventListener("click", () => { const field = $("#productForm").elements.variantsJson; const list = JSON.parse(field.value || "[]"); if (list.length >= 8) return toast("Maximum 8 colours."); list.push({color:"",image:"",stockOnHand:null,sizes:[]}); field.value = JSON.stringify(list); renderVariantStock(); });
    $("#productForm").addEventListener("submit", event => saveProduct(event).catch(error => toast(error.message)));
    $("#loadFabricPreset")?.addEventListener("click", () => {
      const id = $("#fabricPreset")?.value;
      if (!id) return toast("Choose a material preset.");
      if (state.editingId && !confirm("Replace this product's color list with the prepared draft?")) return;
      fetch("../data/material-variants.draft.json", {cache:"no-store"}).then(response => {
        if (!response.ok) throw Error("Could not load material catalogue.");
        return response.json();
      }).then(({products}) => {
        const preset = products.find(p => p.id === id);
        if (!preset) throw Error("Material preset not found.");
        const form = $("#productForm");
        syncPlacement("materials");
        form.elements.name.value = preset.name;
        form.elements.sku.value = id;
        form.elements.status.value = "Draft";
        form.elements.price.value = ""; form.elements.salePrice.value = "";
        form.elements.sizes.value = "";
        form.elements.variantsJson.value = JSON.stringify(preset.variants.map(({imageStatus,...v}) => v),null,2);
        renderVariantStock();
        state.images = [...preset.images]; renderImagePreviews();
        toast("Prepared images loaded. Confirm commercial values before publishing.");
      }).catch(error => toast(error.message));
    });
    $("#deleteProductBtn").addEventListener("click", () => deleteProduct().catch(error => toast(error.message)));
    $("#imageUploadInput").addEventListener("change", event => handleImageFiles(event.target.files));
    $("#addHostedMaterialImage").addEventListener("click", () => {
      if (state.role !== "admin") return;
      const input = $("#hostedMaterialImage");
      const path = input.value.trim();
      if (!/^assets\/img\/(?:materials|material-references)\/(?:[a-z0-9][a-z0-9-]*\/)*[a-z0-9][a-z0-9-]*\.(?:jpg|jpeg|png|webp)$/i.test(path)) {
        return toast("Enter an image path under assets/img/materials/ or material-references/.");
      }
      if (state.replaceAll) return toast("Reopen the editor before adding a hosted image.");
      if (!state.images.includes(path)) state.images.push(path);
      input.value = "";
      renderImagePreviews();
    });
    $("#replaceAllImages").addEventListener("click", () => {
      state.replaceAll = true;
      state.images = [];
      renderImagePreviews();
      toast("New uploads will replace all current images.");
    });
    $("#clearImages").addEventListener("click", () => {
      state.images = [];
      state.pendingFiles = [];
      state.replaceAll = true;
      renderImagePreviews();
    });
    $("#previewInstagramBtn").addEventListener("click", previewInstagram);
    $("#productSectionFilter").addEventListener("change", () => { renderCategoryFilter(); renderProducts(); });
    $("#productStoreSection").addEventListener("change", event => { $("#productForm").elements.sizes.value = ''; syncPlacement(event.target.value); });
    $("#productForm").elements.productType.addEventListener("change", event => syncPlacement($("#productForm").elements.storeSection.value, $("#productForm").elements.category.value, event.target.value));
    document.addEventListener('keydown', event => {
      if ($("#productModal").hidden) return;
      if (event.key === 'Escape') { event.preventDefault(); closeEditor(); }
      if (event.key === 'Tab') {
        const controls = $$('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])', $("#productModal")).filter(el => el.offsetParent !== null);
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    });
    $("#productSearch").addEventListener("input", renderProducts);
    $("#productFilter").addEventListener("change", renderProducts);
    $("#productStatusFilter").addEventListener("change", renderProducts);
    $("#catalogueReviewFilter").addEventListener("change",renderProducts);
    $("#productForm").elements.price.addEventListener("input",syncDiscountHint);
    $("#productForm").elements.salePrice.addEventListener("input",syncDiscountHint);
    $("#productForm").elements.status.addEventListener("change", syncCatalogueRequiredFields);
    $("#productForm").elements.badge.addEventListener("change", syncCatalogueRequiredFields);
    $("#stockSaleForm").elements.productId.addEventListener("change", renderStockSaleColours);
    $("#stockSaleForm").addEventListener("submit", event => submitStockSale(event).catch(error=>toast(error.message)));
    $("#saleForm").addEventListener("submit", event => submitRecord("sales", event).catch(error => toast(error.message)));
    $("#expenseForm").addEventListener("submit", event => submitRecord("expenses", event).catch(error => toast(error.message)));
    $("#restockForm").addEventListener("submit", event => submitRestock(event).catch(error => toast(error.message)));
    document.addEventListener("click",event=>{const e=event.target.closest("[data-expense-review]");const r=event.target.closest("[data-restock-review]");if(e)reviewRequest("expenseRequests",e.dataset.expenseReview,e.dataset.decision).catch(x=>toast(x.message));if(r)reviewRequest("restockRequests",r.dataset.restockReview,r.dataset.decision).catch(x=>toast(x.message));});
    $("#settingsForm").addEventListener("submit", event => saveSettings(event).catch(error => toast(error.message)));
    $("#publicContactForm").addEventListener("submit", event => savePublicContact(event).catch(error => toast(error.message)));
  }

  function initDates() {
    const today = new Date().toISOString().slice(0, 10);
    $("#saleForm").elements.date.value = today;
    $("#stockSaleForm").elements.date.value = today;
    $("#expenseForm").elements.date.value = today;
  }

  function init() {
    bindEvents();
    initDates();

    if (!requireFirebase()) return;

    // All portals use the same authenticated identity; UI visibility is not authorization.
    fb.auth.onAuthStateChanged(async user => {
      const session = ++state.session;
      showLogin();
      if (!user) return;
      state.uid = user.uid;
      try {
        if (user.uid === OWNER_UID) state.role = 'admin';
        else {
          const profile = await withDeadline(fb.db.collection('access').doc(user.uid).get({source: 'server'}), 12000, 'Signed in, but investor permissions could not be verified. Check Firestore connectivity and rules, then try again.');
          if (session !== state.session) return;
          const data = profile.exists ? profile.data() : {};
          if (data.active !== true || !['staff','investor'].includes(data.role)) throw Error('Your account has not been granted active shop access. Contact the administrator.');
          state.role = data.role;
        }
        if (session !== state.session) return;
        $('#loginMessage').textContent = '';
        showApp(user);
        if (state.role === 'investor') await window.TimzyRoles.loadPortfolio(user.uid);
      } catch (error) {
        if (session !== state.session) return;
        showLogin();
        $('#loginMessage').textContent = error.message;
        console.warn("Timzy account authorization failed:", error.code || error.name || "access-check");
      }
    });
  }

  window.TimzyAdmin = {state, escapeHTML, money, toast, imageOf, async reloadCatalogue(){ await loadProducts();renderAll(); }};
  document.addEventListener("DOMContentLoaded", init);
})();



