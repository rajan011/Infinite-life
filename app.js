(() => {
  const cfg = window.INFINITE_LIFE_CONFIG || {};
  const configured = cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes('YOUR-PROJECT') && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes('YOUR-SUPABASE');
  const $ = id => document.getElementById(id);
  const authView = $('authView'), appView = $('appView'), toastEl = $('toast');
  let db = null, products = [], selectedProduct = null, activeCategory = 'All', ownedIds = new Set();
  const fmt = n => new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(Number(n || 0));
  const showToast = msg => { toastEl.textContent=msg;toastEl.classList.add('show');setTimeout(()=>toastEl.classList.remove('show'),2800); };
  const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function setConnection(online){$('connection').textContent=online?'● CONNECTED':'● OFFLINE';$('connection').classList.toggle('online',online);}
  function showAuth(message){authView.classList.remove('hidden');appView.classList.add('hidden');$('logoutBtn').classList.add('hidden');if(message)$('authMessage').textContent=message;}
  function showApp(){authView.classList.add('hidden');appView.classList.remove('hidden');$('logoutBtn').classList.remove('hidden');}
  function money(n){return `${fmt(n)} ILC`;}
  async function loadDashboard(){
    const [walletRes, spendRes, ownedRes, txRes, productRes] = await Promise.all([
      db.from('wallets').select('balance').single(),
      db.from('transactions').select('amount').eq('type','purchase'),
      db.from('owned_items').select('product_id,products(id,name,category,description,price,emoji,rarity)'),
      db.from('transactions').select('id,type,amount,description,created_at').order('created_at',{ascending:false}).limit(50),
      db.from('products').select('id,name,category,description,price,emoji,rarity').eq('active',true).order('sort_order')
    ]);
    for(const r of [walletRes,spendRes,ownedRes,txRes,productRes]) if(r.error) throw r.error;
    const balance=Number(walletRes.data.balance);const spent=spendRes.data.reduce((a,x)=>a+Number(x.amount),0);
    $('balance').innerHTML=`${fmt(balance)} <small>ILC</small>`;$('totalSpent').textContent=money(spent);$('ownedCount').textContent=ownedRes.data.length;
    products=productRes.data;ownedIds=new Set(ownedRes.data.map(x=>x.product_id));
    renderFilters();renderProducts();renderCollection(ownedRes.data);renderActivity(txRes.data);
  }
  function renderFilters(){const cats=['All',...new Set(products.map(p=>p.category))];$('categoryFilters').innerHTML=cats.map(c=>`<button class="filter ${activeCategory===c?'active':''}" data-category="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('');document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{activeCategory=b.dataset.category;renderFilters();renderProducts();}));}
  function card(p,owned=false){return `<article class="product-card"><div class="product-art"><small>${escapeHtml(p.rarity||'EXCLUSIVE')}</small>${escapeHtml(p.emoji||'✦')}</div><div class="product-info"><div class="category">${escapeHtml(p.category)}</div><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description)}</p><div class="product-buy"><span class="price">${money(p.price)}</span>${owned?'<button class="buy-button" disabled>OWNED</button>':`<button class="buy-button" data-buy="${p.id}" ${ownedIds.has(p.id)?'disabled':''}>${ownedIds.has(p.id)?'OWNED':'ACQUIRE'}</button>`}</div></div></article>`;}
  function renderProducts(){const list=products.filter(p=>activeCategory==='All'||p.category===activeCategory);$('productGrid').innerHTML=list.length?list.map(p=>card(p)).join(''):'<div class="empty">Nothing in this collection yet.</div>';document.querySelectorAll('[data-buy]').forEach(b=>b.addEventListener('click',()=>openPurchase(products.find(p=>p.id===b.dataset.buy))));}
  function renderCollection(rows){$('collectionGrid').innerHTML=rows.length?rows.map(x=>x.products?card(x.products,true):'').join(''):'<div class="empty">Your collection is waiting for its first acquisition.</div>';}
  function renderActivity(rows){$('activityList').innerHTML=rows.length?rows.map(x=>`<div class="activity-row"><div>${escapeHtml(x.description)}<small>${new Date(x.created_at).toLocaleString()}</small></div><div class="activity-amount">− ${money(x.amount)}</div></div>`).join(''):'<div class="empty">No purchases yet. Your story starts here.</div>';}
  function openPurchase(p){if(!p||ownedIds.has(p.id))return;selectedProduct=p;$('modalTitle').textContent=p.name;$('modalDescription').textContent=p.description;$('modalPrice').textContent=money(p.price);$('confirmModal').classList.remove('hidden');}
  $('closeModal').addEventListener('click',()=>$('confirmModal').classList.add('hidden'));
  $('confirmModal').addEventListener('click',e=>{if(e.target===$('confirmModal'))$('confirmModal').classList.add('hidden');});
  $('confirmPurchase').addEventListener('click',async()=>{if(!selectedProduct)return;const btn=$('confirmPurchase');btn.disabled=true;btn.textContent='PROCESSING…';try{const {data,error}=await db.rpc('purchase_product',{p_product_id:selectedProduct.id});if(error)throw error;$('confirmModal').classList.add('hidden');await loadDashboard();showToast('Added to your collection. Enjoy!');}catch(e){showToast(e.message||'Purchase could not be completed.');}finally{btn.disabled=false;btn.textContent='CONFIRM PURCHASE';selectedProduct=null;}});
  document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));['discover','collection','activity'].forEach(t=>$(`${t}Panel`).classList.toggle('hidden',t!==b.dataset.tab));}));
  $('loginForm').addEventListener('submit',async e=>{e.preventDefault();if(!db){$('authMessage').textContent='Add your Supabase URL and anon key to config.js, then deploy the database setup.';return;}const btn=e.submitter;btn.disabled=true;btn.textContent='SIGNING IN…';try{const {error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;await enterApp();}catch(err){$('authMessage').textContent=err.message||'Unable to sign in.';}finally{btn.disabled=false;btn.innerHTML='ENTER INFINITE LIFE <span>→</span>';}});
  async function enterApp(){showApp();try{await loadDashboard();}catch(e){showAuth(`Account setup incomplete: ${e.message}. Check the database setup instructions.`);}}
  $('logoutBtn').addEventListener('click',async()=>{if(db)await db.auth.signOut();showAuth('You have signed out securely.');});
  if(configured&&window.supabase){db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});setConnection(true);db.auth.getSession().then(({data})=>{if(data.session)enterApp();});db.auth.onAuthStateChange((_event,session)=>{if(session)enterApp();else showAuth();});}else{setConnection(false);$('authMessage').textContent='Setup required: connect your private Supabase project to activate sign-in.';}
  if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
})();
