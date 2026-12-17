import { dealerFetch } from "./pages-access.js?v=refresh-log";
import { groups, order, money, balance, collected, item, doStatus, caseStatus, portfolio, normalizePhone, cleanPermit, permitPattern, applyPortalResults, lastSuccessfulRefresh } from "./model.js?v=refresh-log";
const paths = {
  tractor:'<circle cx="6" cy="16" r="4"/><circle cx="19" cy="17" r="3"/><path d="M10 17h6l2-7h4M4 12V5h8l4 9M8 5v7m11-2V6M2 12h5"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  list:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  landmark:'<path d="M3 10h18L12 4 3 10Zm1 9h16m-13-7v5m5-5v5m5-5v5M3 21h18"/>',
  external:'<path d="M13 5h6v6m0-6-8 8m6 0v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h5"/>',
  settings:'<path d="M4 6h9m4 0h3M4 12h3m4 0h9M4 18h11m4 0h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.7 8A6 6 0 0 1 17 7l3 5M4 12l3 5a6 6 0 0 0 10.3-1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',chart:'<path d="M4 19h16M7 16v-4m5 4V8m5 8V5"/>',
  flag:'<path d="M5 21V4m0 1h12l-2 4 2 4H5"/>',search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',chevron:'<path d="m9 5 7 7-7 7"/>',
  wallet:'<rect x="3" y="6" width="17" height="13" rx="2"/><path d="M3 8 15 3l2 3m4 5h-5a2 2 0 0 0 0 4h5zm-5 2h.01"/>',
  file:'<path d="M7 3h7l4 4v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M13 3v5h5M9 13h5m-5 4h5"/>',
  check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
  phone:'<path d="M6 3h3l2 5-2 2a13 13 0 0 0 5 5l2-2 5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2Z"/>',
  user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>',
  edit:'<path d="M4 20v-4L15 5l4 4L8 20H4Zm9-13 4 4m0-7 2-2 4 4-2 2"/>',
};
const icon=key=>`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[key]||paths.flag}</svg>`;
const $=selector=>document.querySelector(selector);
const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const formatter=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});
const time=iso=>iso?formatter.format(new Date(iso))+" IST":"Awaiting verification";
const badge=(label,theme="")=>`<span class="badge ${theme}">${esc(label)}</span>`;
const initials=row=>row.customer.split(/\s+/).map(word=>word[0]?.toUpperCase()).join("").slice(0,2);
const drawer=$("#case-dialog");
const formDialog=$("#form-dialog");
const views={
  overview:["Subsidy receivables","Track subsidy approvals, bank release and customer collections."],
  receivables:["Receivables","Reconcile customer balances and review each permit’s payment history."],
  activity:["Activity","Review portal checks, case updates and dealer collections."],
};
document.querySelectorAll("[data-icon]").forEach(node=>{node.innerHTML=icon(node.dataset.icon);});
let state={rows:[],activity:[],auto:false};
let view="overview",filter="all",selected=null,busy=false,saving=false,sync=null,toastTimer;
async function getLedger(){
  const response=await dealerFetch("/api/ledger");
  if(!response.ok)throw new Error("The dealer ledger is unavailable.");
  return response.json();
}
async function persist(draft){
  const response=await dealerFetch("/api/ledger",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)});
  const result=await response.json();
  if(response.status===409){ state=await getLedger();render(); }
  if(!response.ok)throw new Error(result.error);
  state=result;
}
function record(draft,title,detail){
  draft.activity.unshift({title,detail,at:new Date().toISOString()});
  draft.activity=draft.activity.slice(0,100);
}
const current=(permit=selected,draft=state)=>draft.rows.find(row=>row.permit===permit);
function notify(message){
  $("#toast").textContent=message;$("#toast").hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{$("#toast").hidden=true;},5000);
}
function route(){
  const hash=location.hash.slice(1);
  view=Object.hasOwn(views,hash)?hash:"overview";
  [$("#page-title").textContent,$("#page-subtitle").textContent]=views[view];
  $("#dashboard").hidden=view!=="overview";$("#ledger").hidden=view==="activity";$("#activity").hidden=view!=="activity";
  document.querySelectorAll("[data-view]").forEach(node=>{
    if(node.dataset.view===view)node.setAttribute("aria-current","page");
    else node.removeAttribute("aria-current");
  });
  window.scrollTo(0,0);
  render();
}
function openFilter(key){
  filter=key;$("#search").value="";
  if(view==="receivables")renderLedger();
  else location.hash="receivables";
}
function metric(key,label,amount,caption){
  const group=groups[key];
  return `<button class="metric" type="button" data-filter="${key}"><span class="metric-top"><span class="metric-label">${label}</span><span class="metric-icon ${group.theme}">${icon(group.icon)}</span></span><strong class="metric-value">${money(amount)}</strong><span class="metric-meta">${caption}</span></button>`;
}
function callLink(row){
  const phone=row&&normalizePhone(row.phone||"");
  if(!phone||!balance(row))return "";
  return `<a class="button secondary call-link" href="tel:${esc(phone)}" aria-label="Call ${esc(row.customer)}">${icon("phone")} Call</a>`;
}
function dashboard(){
  const {totals,outstanding,received,open}=portfolio(state.rows);
  $("#metrics").innerHTML=`<div class="hero"><span class="metric-top"><span class="metric-label">Outstanding receivables</span><span class="metric-icon">${icon("wallet")}</span></span><strong class="metric-value">${money(outstanding)}</strong><span class="metric-meta"><strong>${open} open permits</strong> · ${money(received)} collected</span></div>
    ${metric("approval","DO approval pending",totals.approval.amount,`${totals.approval.count} permits`)}
    ${metric("bank","Bank release / exceptions",totals.bank.amount+totals.hold.amount,`${totals.bank.count+totals.hold.count} to reconcile`)}
    ${metric("lookup","Permit lookup unresolved",totals.lookup.amount,`${totals.lookup.count} permits`)}`;
  const active=order.filter(key=>totals[key].count);
  $("#breakdown").innerHTML=outstanding?`<div class="stacked" aria-hidden="true">${active.map(key=>`<span class="stack-piece" style="flex:${totals[key].amount};--group-color:${groups[key].color}"></span>`).join("")}</div>`+
    active.map(key=>`<button type="button" class="breakdown-item" data-filter="${key==="bank"?"release-only":key}" style="--group-color:${groups[key].color}"><span class="breakdown-label"><i class="dot"></i>${groups[key].label}</span><span class="breakdown-count">${totals[key].count} ${totals[key].count===1?"permit":"permits"}</span><strong class="breakdown-value">${money(totals[key].amount)}</strong></button>`).join(""):'<p class="empty">All dealer balances are cleared.</p>';
  const holds=state.rows.filter(row=>caseStatus(row).group==="hold");
  const release=state.rows.find(row=>caseStatus(row).group==="bank"&&doStatus(row)===true)||state.rows.find(row=>caseStatus(row).group==="collect");
  const identity=state.rows.find(row=>balance(row)&&row.nameReview&&row.identityNote?.includes("SIECHA"))||state.rows.find(row=>balance(row)&&row.nameReview);
  const tasks=[
    ...holds.slice(0,2).map(row=>({title:caseStatus(row).reason,context:row.customer,permit:row.permit,icon:"flag",tone:"violet"})),
    release&&{title:caseStatus(release).group==="collect"?"Contact customer for collection":"Trace bank credit after DO",context:release.customer,permit:release.permit,icon:"landmark",tone:"violet"},
    identity&&{title:"Confirm customer identity",context:`${identity.customer} · ${identity.portal?.name||"Name differs"}`,permit:identity.permit,icon:"user",tone:"green"},
    totals.lookup.count&&{title:"Check issued permits",context:`${totals.lookup.count} records need a permit match`,filter:"lookup",icon:"search",tone:""},
  ].filter(Boolean).slice(0,4);
  $("#followups").innerHTML=tasks.length?tasks.map(task=>`<div class="followup-row"><button type="button" class="followup" ${task.permit?`data-case="${esc(task.permit)}"`:`data-filter="${task.filter}"`}><span class="followup-icon ${task.tone}">${icon(task.icon)}</span><span class="followup-text"><span class="followup-title">${esc(task.title)}</span><span class="followup-context">${esc(task.context)}</span></span><span class="chevron">${icon("chevron")}</span></button>${task.permit?callLink(current(task.permit)):""}</div>`).join(""):'<p class="empty">No priority follow-ups.</p>';
}
function matches(row,key){
  const stage=caseStatus(row).group;
  return key==="all" || (key==="bank"&&(stage==="bank"||stage==="hold")) || (key==="release-only"&&stage==="bank") || stage===key;
}
function renderLedger(){
  const buttons=[["all","All"],["approval","DO pending"],["bank","Bank / exceptions"],["lookup","Permit lookup"],["collect","To collect"],["closed","Collected"]];
  if(filter==="hold"||filter==="release-only")buttons.splice(3,0,[filter,filter==="hold"?"Payment exceptions":"Bank release"]);
  $("#filters").innerHTML=buttons.map(([key,label])=>`<button class="filter" type="button" data-ledger-filter="${key}" aria-pressed="${key===filter}">${label}<span class="filter-count">${state.rows.filter(row=>matches(row,key)).length}</span></button>`).join("");
  const query=$("#search").value.toLowerCase().trim();
  const rows=state.rows.filter(row=>matches(row,filter)&&[row.customer,row.permit,row.block,row.portal?.name,row.portal?.block,row.phone].some(text=>text?.toLowerCase().includes(query))).sort((a,b)=>Number(Boolean(balance(b)))-Number(Boolean(balance(a))));
  $("#ledger-summary").textContent=`${rows.length} of ${state.rows.length} permits · ${money(rows.reduce((sum,row)=>sum+balance(row),0))} outstanding`;
  if(!rows.length){$("#receivables-table").innerHTML='<div class="empty">No receivables match this view.</div>';return;}
  const data=rows.map(row=>{
    const group=groups[caseStatus(row).group], approval=doStatus(row);
    const portalDO=item(row,/^DO Approval status/i);
    const portalLabel=portalDO?`${approval===true?"✓ ":approval===false?"✕ ":""}${portalDO.raw?.replace(/^[✓✕]\s*/,"")||portalDO.label}`:"—";
    const avatar=`<span class="avatar" aria-hidden="true">${esc(initials(row))}</span>`;
    const block=`<span class="customer-meta">${esc(row.block||row.portal?.block||"Block unverified")}</span>`;
    const status=badge(group.detail,group.theme);
    const call=callLink(row);
    return {
      desktop:`<tr class="data-row" data-case="${esc(row.permit)}"><td><div class="customer-cell">${avatar}<div><button class="name-link" type="button">${esc(row.customer)}</button>${block}</div></div></td><td class="permit-column"><span class="permit-no">${esc(row.permit)}</span></td><td class="amount">${money(balance(row))}</td><td><span class="portal-quote">${esc(portalLabel)}</span></td><td>${status}</td><td class="table-chevron">${call||icon("chevron")}</td></tr>`,
      mobile:`<div class="mobile-case-row"><button class="mobile-case" type="button" data-case="${esc(row.permit)}"><span class="mobile-case-top">${avatar}<span><span class="mobile-case-title">${esc(row.customer)}</span>${block}</span><span class="mobile-amount">${money(balance(row))}</span></span><span class="mobile-case-bottom"><span class="permit-no">${esc(row.permit)}</span>${status}</span>${portalDO?`<span class="customer-meta">Farm DBT <span class="portal-quote">${esc(portalLabel)}</span></span>`:""}</button>${call}</div>`,
    };
  });
  $("#receivables-table").innerHTML=`<table class="desktop-table"><thead><tr><th scope="col">Customer</th><th scope="col" class="permit-column">Permit number</th><th scope="col">Outstanding</th><th scope="col">Farm DBT wording</th><th scope="col">Dealer follow-up</th><th scope="col">Call</th></tr></thead><tbody>${data.map(row=>row.desktop).join("")}</tbody></table><div class="mobile-cases">${data.map(row=>row.mobile).join("")}</div>`;
}
function render(){
  $("#import-button").hidden=document.body.dataset.hosted!=="true" || state.revision!==0 || state.rows.length>0;
  if(view==="overview")dashboard();
  if(view==="activity")$("#activity-list").innerHTML=state.activity.map(entry=>`<div class="activity-item"><span class="panel-icon">${icon("clock")}</span><div><strong>${esc(entry.title)}</strong><small>${esc(entry.detail)}</small></div><time class="activity-time" datetime="${esc(entry.at)}">${esc(time(entry.at))}</time></div>`).join("");
  else renderLedger();
  $("#source-state").classList.toggle("error",Boolean(sync?.error));
  const date=lastSuccessfulRefresh(state);
  $("#source-state span").textContent=busy?"Checking portal":sync?.error?"Check needs attention":date?"Portal checked":"Portal snapshot";
  const successfulTime=$("#last-success-time");
  successfulTime.hidden=!date;
  successfulTime.dateTime=date||"";
  successfulTime.textContent=date?time(date):"";
  $("#last-success-empty").hidden=Boolean(date);
  $("#sync-message").hidden=!sync;
  if(sync){$("#sync-message").textContent=sync.message;$("#sync-message").classList.toggle("error",Boolean(sync.error));}
  const refresh=$("#refresh-button");
  refresh.disabled=busy;
  refresh.classList.toggle("spinning",busy);
  refresh.lastElementChild.textContent=busy?"Checking portal…":"Refresh status";
}
function timeline(row,result){
  const approval=doStatus(row);
  const valid=item(row,/^Valid\b/i)?.mark;
  const delivery=item(row,/Implement Supplied/i)?.mark;
  const photo=item(row,/Photo Uploaded/i)?.mark;
  const file=item(row,/Payment file Generated/i)?.mark;
  const bank=item(row,/Response File Pending at Bank/i)?.mark;
  const lastPaymentUpdate=row.updates?.find(entry=>["hold","release","clear"].includes(entry.kind));
  const release=lastPaymentUpdate?.kind==="release"||item(row,/^(?:subsidy|payment) (?:released|credited|disbursed|successful)\.?$/i)?.mark===true;
  const steps=[
    ["Permit",valid===true?"Valid":valid===false?"Portal shows a cross beside Valid":"Matching permit unavailable",valid===true?"green":valid===false?"amber":""],
    ["Tractor delivery",delivery===true?"Implement Supplied":"Supply status unavailable",delivery===true?"green":""],
    ["Documents and physical verification",photo===true?"Photo Uploaded. Dealer submission and physical verification are not shown separately.":"No verified submission or physical verification shown.",photo===true?"green":""],
    ["DO approval",approval===true?"Green check":approval===false?"Red cross. Approval is pending.":"Approval indicator unavailable",approval===true?"green":approval===false?"amber":""],
    ["Subsidy payment",release?"Release recorded. See case evidence.":[file?"Payment file Generated":"",bank?"Response File Pending at Bank":"","Bank credit unconfirmed"].filter(Boolean).join(" · "),release?"green":["bank","hold"].includes(result.group)?"amber":""],
    ["Dealer collection",`${money(collected(row))} received · ${money(balance(row))} outstanding`,balance(row)?"":"green"],
  ];
  return `<ol class="timeline">${steps.map(([title,info,tone])=>`<li><span class="step-dot ${tone}">${icon(tone==="green"?"check":tone==="amber"?"clock":"list")}</span><div><strong class="step-title">${esc(title)}</strong><span class="step-caption">${esc(info)}</span></div></li>`).join("")}</ol>`;
}
function caseHistory(row){
  const history=[
    ...(row.updates||[]).map(entry=>({at:entry.at,line:[entry.reason,entry.evidence].filter(Boolean).join(" · ")})),
    ...(row.collections||[]).map(entry=>({at:entry.at,line:`Collection ${money(entry.amount)} · ${entry.reference}`})),
  ].sort((a,b)=>b.at.localeCompare(a.at));
  return history.length?history.map(entry=>`<p class="note">${esc(entry.line)}<small>${esc(time(entry.at))}</small></p>`).join(""):'<p class="customer-meta">No dealer updates recorded.</p>';
}
function renderCase(){
  const row=current();if(!row)return;
  const result=caseStatus(row), group=groups[result.group], phone=normalizePhone(row.phone||"");
  const outstanding=balance(row);
  const identity=row.identityNote||(row.portal?.name&&row.portal.name.toUpperCase()!==row.customer.toUpperCase()?"Compare the customer name with the system-issued permit.":"");
  const source=row.portal?.source==="legacy"?"https://odishafarmmachinery.nic.in/FMN/ChkStatus.aspx":"https://fmdbt.agriodisha.nic.in/public/chkstatus";
  const evidence=row.portal?.wording;
  const portalComments=row.portal?.comments||[];
  $("#case-content").innerHTML=`<header class="drawer-head"><div class="drawer-heading"><div>${badge(group.detail,group.theme)}<h2 id="case-name">${esc(row.customer)}</h2><span class="permit-no">${esc(row.permit)}</span></div><button class="icon-button" type="button" data-close="case" aria-label="Close case">${icon("close")}</button></div>
    <div class="drawer-actions">${phone?`<a class="button primary" href="tel:${esc(phone)}">${icon("phone")} Call customer</a>`:`<button class="button primary" type="button" data-form="contact">${icon("phone")} Add phone number</button>`}
      <button class="button secondary" type="button" data-form="contact">${icon("edit")} Edit details</button><button class="button secondary" type="button" data-refresh-one ${busy?"disabled":""}>${icon("refresh")} Track subsidy</button></div></header>
    <div class="drawer-body">
    <section class="portal-evidence"><details open><summary>Farm DBT portal result</summary>${evidence?`<ul class="portal-quote">${evidence.split("\n").map(line=>`<li>${esc(line)}</li>`).join("")}</ul>`:"<p>No portal result recorded.</p>"}
      ${portalComments.length?`<h3>Portal comments and actions</h3><ul class="portal-quote">${portalComments.map(text=>`<li>${esc(text)}</li>`).join("")}</ul>`:""}
      <p>Last check ${esc(time(row.portal?.at))}</p>
      <div class="evidence-links"><a class="text-link" target="_blank" rel="noopener" href="${source}">Official enquiry ${icon("external")}</a>${row.evidence?`<a class="text-link" target="_blank" rel="noopener" href="${esc(row.evidence)}">Initial verification screenshot ${icon("external")}</a>`:""}</div></details></section>
    <section class="drawer-section drawer-callout ${["approval","hold"].includes(result.group)?"amber":["collect","closed"].includes(result.group)?"green":""}">
    <p><strong>Dealer assessment</strong></p>
    <h3>${esc(result.reason)}</h3><p>${esc(result.detail)}</p><p><strong>Next action</strong> ${esc(result.action)}</p><p><strong>Contact</strong> ${esc(result.owner)}</p>${result.proof?`<p><strong>Evidence</strong> ${esc(result.proof)}</p>`:""}</section>
    ${row.lastError?`<p class="drawer-identity">${esc(row.lastError)}</p>`:""}
    <section class="drawer-section dealer-payment"><div class="dealer-payment-heading"><h3>Dealer payment</h3>${badge(outstanding?"Open receivable":"Paid and closed",outstanding?"amber":"green")}</div>
      <div class="case-balances"><div><span>Ledger amount</span><strong>${money(row.amount)}</strong></div><div><span>Collected</span><strong>${money(collected(row))}</strong></div><div><span>Outstanding</span><strong>${money(outstanding)}</strong></div></div>
      ${outstanding?`<div class="drawer-actions"><button class="button primary" type="button" data-form="paid">${icon("check")} Close as paid</button><button class="button secondary" type="button" data-form="unpaid">${icon("clock")} Keep open</button><button class="button secondary" type="button" data-form="collection">${icon("wallet")} Record collection</button></div>`:""}
    </section>
    <div class="drawer-actions"><button class="button secondary" type="button" data-form="update">${icon("file")} Add update</button></div>
    <section class="drawer-section"><h3>Customer details</h3><p class="customer-meta">Phone ${phone?`<a class="text-link" href="tel:${esc(phone)}">${esc(row.phone)}</a>`:"Missing"}</p>
      <p class="customer-meta">Block ${esc(row.block||row.portal?.block||"Unverified")} · Portal name ${esc(row.portal?.name||"Unverified")}</p>
      ${row.followOwner||row.followDate?`<p class="customer-meta">Dealer follow-up ${esc(row.followOwner||"Owner unassigned")}${row.followDate?` · ${esc(row.followDate)}`:""}</p>`:""}
      ${identity?`<p class="drawer-identity"><strong>${row.nameReview?"Identity to confirm":row.identityConfirmed?"Dealer confirmed identity":"Name comparison"}</strong> ${esc(identity)}</p>`:""}</section>
    <section class="drawer-section"><h3>Permit to collection</h3>${timeline(row,result)}</section>
    <section class="drawer-section"><h3>Dealer activity</h3>${caseHistory(row)}</section></div>`;
}
function openCase(permit){
  selected=permit;renderCase();
  if(!drawer.open)drawer.showModal();
  drawer.scrollTop=0;
}
const titles={add:"Add receivable",contact:"Edit customer details",update:"Add case update",collection:"Record customer collection",paid:"Close as paid",unpaid:"Keep receivable open",settings:"Refresh settings",import:"Import dealer ledger"};
const field=(label,input)=>`<label class="form-field"><span>${label}</span>${input}</label>`;
function contactFields(row={}){
  return field("Customer name",`<input name="customer" required maxlength="100" autocomplete="off" value="${esc(row.customer)}">`)+
    field("Phone number",`<input name="phone" type="tel" autocomplete="off" maxlength="30" placeholder="+91 or local number" value="${esc(row.phone)}">`)+
    field("Block",`<input name="block" maxlength="70" placeholder="${esc(row.portal?.block||"Optional")}" value="${esc(row.block)}">`);
}
function formFields(kind,row){
  switch(kind){
    case "add": return contactFields()+field("Permit number",'<input name="permit" required maxlength="25" spellcheck="false" placeholder="BLCK-TRA-0001/FID/2026-27">')+
      field("Receivable amount (₹)",'<input name="amount" type="number" required min="1" max="100000000" step="1" inputmode="numeric">');
    case "contact": return contactFields(row)+field("Dealer follow-up owner",`<input name="owner" maxlength="70" value="${esc(row.followOwner)}">`)+field("Follow-up date",`<input name="date" type="date" value="${esc(row.followDate)}">`)+
      (row.nameReview||row.identityConfirmed?`<label class="check-row"><input type="checkbox" name="identityConfirmed" ${row.identityConfirmed?"checked":""}> Identity checked against the issued permit and RC</label>`:"");
    case "update": return field("Update type",'<select id="update-kind" name="kind"><option value="note">Follow-up note</option><option value="hold">Confirmed payment exception</option><option value="clear">Clear dealer-reported exception</option><option value="release">Confirm subsidy received by customer</option></select>')+
      `<div id="hold-fields" hidden>${field("Exception reason",'<select name="reason"><option>Permit and RC name mismatch</option><option>Dealer documents incomplete</option><option>Physical verification pending</option><option>Department approval or sanction pending</option><option>Bank payment failed or returned</option><option>Account or payment verification</option><option>Other confirmed exception</option></select>')}${field("Follow-up contact",'<input name="holdOwner" maxlength="80" placeholder="Office or bank">')}</div>`+
      field("Evidence or note",'<textarea name="evidence" required maxlength="400" rows="3" placeholder="Enter a payment reference, written objection or follow-up detail."></textarea>');
    case "collection": return `<p>Outstanding balance ${money(balance(row))}</p>`+field("Amount collected (₹)",`<input name="amount" type="number" required min="1" max="${balance(row)}" step="1" inputmode="numeric">`)+field("Receipt or transaction reference",'<input name="reference" required maxlength="100">');
    case "paid": return `<p>Confirm Sabita Traders received the remaining ${money(balance(row))} from ${esc(row.customer)}.</p><input type="hidden" name="amount" value="${balance(row)}">`+
      field("Receipt or transaction reference",'<input name="reference" required maxlength="100">');
    case "unpaid": return `<p>The outstanding ${money(balance(row))} stays on the dealer’s ledger.</p>`+
      field("Next follow-up date",`<input name="date" type="date" value="${esc(row.followDate)}">`)+
      field("Follow-up note (optional)",'<textarea name="evidence" maxlength="400" rows="3" placeholder="Enter what the customer said or the next action."></textarea>');
    case "import": return '<p>Load the approved ledger export into this empty private workspace.</p>'+
      field("Ledger export",'<input type="file" name="snapshot" accept=".json,application/json" required>');
    case "settings": return document.body.dataset.hosted==="true"?"<p>Automatic checks run at 8 AM, noon, 4 PM and 8 PM India time when the Windows portal checker is online. Use Refresh status for an immediate check.</p>":`<label class="check-row"><input type="checkbox" name="auto" ${state.auto?"checked":""}> Check while the app is open</label><p>Checks run every 15 minutes when this tab is visible. You can also refresh manually or check one permit.</p><p>Customer contacts and dealer updates are stored in the local ledger. Official enquiries use only permit numbers.</p>`;
  }
}
function openForm(kind){
  const row=current();if(!row&&!["add","settings","import"].includes(kind))return;
  $("#form-content").innerHTML=`<header class="form-head"><h2 id="form-title">${titles[kind]}</h2><button class="icon-button" type="button" aria-label="Close form" data-close="form">${icon("close")}</button></header><form class="form-body" data-kind="${kind}">${formFields(kind,row)}<p id="form-error" class="form-error" role="alert" hidden></p><div class="form-footer"><button type="button" class="button secondary" data-close="form">Cancel</button><button type="submit" class="button primary">${kind==="paid"?"Confirm payment":"Save"}</button></div></form>`;
  formDialog.showModal();
  if(kind==="contact")formDialog.querySelector("[name=phone]").focus();
}
const value=(form,name)=>String(form.get(name)||"").trim();
async function applyChange(draft,kind,form){
  const row=current(selected,draft), at=new Date().toISOString();
  if(kind==="import"){
    if(document.body.dataset.hosted!=="true"||draft.revision!==0||draft.rows.length)throw new Error("This workspace already has a ledger.");
    const file=form.get("snapshot");
    if(!file?.size||file.size>400000)throw new Error("Choose a valid ledger export file under 400 KB.");
    let imported;
    try{imported=JSON.parse(await file.text());}catch{throw new Error("The selected file is not a valid JSON ledger export.");}
    if(!Array.isArray(imported.rows)||!imported.rows.length||imported.rows.length>50)throw new Error("The export must contain between 1 and 50 receivables.");
    draft.rows=imported.rows;
    draft.lastRefresh=imported.lastRefresh||null;
    record(draft,"Dealer ledger imported",`${draft.rows.length} existing receivables copied into the private workspace.`);
    return {notice:"Dealer ledger imported."};
  }
  if(kind==="contact"||kind==="add"){
    const customer=value(form,"customer"),phone=normalizePhone(value(form,"phone"));
    if(!customer)throw new Error("Enter the customer’s name.");
    if(phone===null)throw new Error("Enter a valid phone number, including the country code if needed.");
    const contact={customer,phone,block:value(form,"block")};
    if(kind==="add"){
      const permit=cleanPermit(value(form,"permit")),amount=Number(form.get("amount"));
      if(!permitPattern.test(permit)||Number(permit.slice(-5,-3))+1!==Number(permit.slice(-2)))throw new Error("Enter the full permit number with consecutive years in the FY.");
      if(current(permit,draft))throw new Error("This permit is already on the receivables ledger.");
      if(!Number.isSafeInteger(amount)||amount<1||amount>100000000)throw new Error("Enter a valid whole-rupee amount.");
      if(draft.rows.length>=50)throw new Error("This local ledger supports up to 50 permits.");
      draft.rows.unshift({...contact,permit,amount});
      record(draft,"Receivable added",customer);
      return {permit,notice:"Receivable added."};
    }
    Object.assign(row,contact,{followOwner:value(form,"owner"),followDate:value(form,"date")});
    if(row.nameReview||row.identityConfirmed){
      row.identityConfirmed=form.has("identityConfirmed");
      row.nameReview=!row.identityConfirmed;
    }
    record(draft,"Customer details updated",customer);
    return {notice:"Customer details saved."};
  }
  if(kind==="collection"||kind==="paid"){
    const amount=Number(form.get("amount")),reference=value(form,"reference");
    const outstanding=balance(row);
    if(kind==="paid"&&amount!==outstanding)throw new Error("The balance changed. Reopen this form and confirm the updated amount.");
    if(!Number.isSafeInteger(amount)||amount<1||amount>outstanding||!reference)throw new Error("Enter a receipt reference and an amount within the outstanding balance.");
    if(row.collections?.some(entry=>entry.reference.toLowerCase()===reference.toLowerCase()))throw new Error("That receipt reference already exists for this permit.");
    (row.collections ||= []).unshift({amount,reference,at});
    const closed=kind==="paid";
    record(draft,closed?"Receivable closed as paid":"Collection recorded",`${row.customer} · ${money(amount)}`);
    return {notice:closed?"Payment recorded. Receivable closed.":"Collection recorded."};
  }
  if(kind==="unpaid"){
    if(!balance(row))throw new Error("This receivable is already paid and closed.");
    const date=value(form,"date"), note=value(form,"evidence");
    row.followDate=date;
    const evidence=[note,date?`Follow up on ${date}`:""].filter(Boolean).join(" · ");
    (row.updates ||= []).unshift({kind:"unpaid",reason:"Dealer payment not received",evidence,at});
    record(draft,"Receivable kept open",`${row.customer} · ${money(balance(row))} outstanding`);
    return {notice:"Follow-up recorded. Receivable remains open."};
  }
  if(kind==="update"){
    const updateKind=value(form,"kind"),evidence=value(form,"evidence"),reason=value(form,"reason"),owner=value(form,"holdOwner");
    if(!evidence)throw new Error("Enter supporting evidence or a follow-up note.");
    if(updateKind==="hold"&&(!reason||!owner))throw new Error("Enter the exception and its follow-up contact.");
    (row.updates ||= []).unshift({kind:updateKind,evidence,at,...(updateKind==="hold"?{reason,owner}:{})});
    record(draft,"Case update recorded",row.customer);
    return {notice:"Case update saved."};
  }
  draft.auto=form.has("auto");
  return {notice:"Refresh settings saved."};
}
function mergeResults(draft,results,permits,full){
  const outcome=applyPortalResults(draft,results,{permits,full});
  record(draft,full?"Official portal checked":"Individual permit check",outcome.message);
  return outcome;
}
async function refresh(ids,full=false){
  if(busy||saving||!ids.length)return;
  busy=true;
  sync={message:`Checking ${ids.length} ${ids.length===1?"permit":"permits"} on Odisha Farm DBT.`};
  render();if(drawer.open)renderCase();
  try{
    const response=await dealerFetch("/api/refresh",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({permits:ids})});
    let outcome=await response.json();
    if(!response.ok)throw new Error(outcome.error);
    if(response.status===202){
      const job=outcome.job;
      const deadline=Date.now()+125000;
      while(!outcome.results&&Date.now()<deadline){
        await new Promise(resolve=>setTimeout(resolve,2000));
        const status=await dealerFetch("/api/refresh/"+encodeURIComponent(job));
        outcome=await status.json();
        if(!status.ok)throw new Error(outcome.error);
      }
      if(!outcome.results)throw new Error("The Windows portal check did not finish in time. The previous results are still shown.");
    }
    if(!Array.isArray(outcome.results))throw new Error("The portal did not return a complete response.");
    let draft=await getLedger();
    sync=mergeResults(draft,outcome.results,ids,full);
    try{await persist(draft);}catch(error){
      if(!error.message.includes("another tab"))throw error;
      draft=structuredClone(state);
      sync=mergeResults(draft,outcome.results,ids,full);
      await persist(draft);
    }
  }catch(error){
    sync={message:error.message||"The portal check failed. Try again shortly.",error:true};
  }finally{
    busy=false;render();if(drawer.open)renderCase();
  }
}
document.addEventListener("click",event=>{
  if(event.target.closest('a[href^="tel:"]'))return;
  const target=event.target.closest("[data-filter],[data-ledger-filter],[data-case],[data-close],[data-form],[data-refresh-one]");
  if(!target)return;
  if(target.dataset.filter)openFilter(target.dataset.filter);
  if(target.dataset.ledgerFilter){
    filter=target.dataset.ledgerFilter;renderLedger();
    $("[data-ledger-filter='"+filter+"']")?.focus();
  }
  if(target.dataset.case)openCase(target.dataset.case);
  if(target.dataset.close==="case")drawer.close();
  if(target.dataset.close==="form")formDialog.close();
  if(target.dataset.form)openForm(target.dataset.form);
  if(target.hasAttribute("data-refresh-one"))refresh([selected]);
});
formDialog.addEventListener("change",event=>{
  if(event.target.id==="update-kind"){
    $("#hold-fields").hidden=event.target.value!=="hold";
    $("#hold-fields input").required=!$("#hold-fields").hidden;
  }
});
formDialog.addEventListener("submit",async event=>{
  event.preventDefault();if(saving)return;
  saving=true;
  const submit=event.target.querySelector('button[type="submit"]');
  submit.disabled=true;
  try{
    const draft=structuredClone(state);
    const result=await applyChange(draft,event.target.dataset.kind,new FormData(event.target));
    await persist(draft);
    formDialog.close();render();
    if(result.permit)openCase(result.permit);
    else if(drawer.open){
      renderCase();
      drawer.querySelector("a[href^='tel:'], button[data-form='contact']")?.focus();
    }
    notify(result.notice);
  }catch(error){
    $("#form-error").textContent=error.message;
    $("#form-error").hidden=false;
  }finally{saving=false;submit.disabled=false;}
});
drawer.addEventListener("close",()=>{selected=null;});
[drawer,formDialog].forEach(dialog=>dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();}));
$("#settings-button").addEventListener("click",()=>openForm("settings"));
$("#import-button").addEventListener("click",()=>openForm("import"));
$("#add-button").addEventListener("click",()=>openForm("add"));
$("#refresh-button").addEventListener("click",()=>refresh(state.rows.map(row=>row.permit),true));
$("#search").addEventListener("input",renderLedger);
window.addEventListener("hashchange",route);
async function reloadLedger(){
  if(busy||saving||formDialog.open)return;
  try{
    const next=await getLedger();
    if(!busy&&!saving&&!formDialog.open&&next.revision>(state.revision??-1)){
      state=next;render();if(drawer.open)renderCase();
    }
  }catch{}
}
window.addEventListener("focus",reloadLedger);
let lastAutoAttempt=Date.now();
setInterval(()=>{
  if(document.hidden||busy||saving)return;
  if(document.body.dataset.hosted==="true"){reloadLedger();return;}
  if(!state.auto)return;
  if(Date.now()-Math.max(Date.parse(state.lastRefresh||"1970-01-01"),lastAutoAttempt)<900000)return;
  lastAutoAttempt=Date.now();
  refresh(state.rows.map(row=>row.permit),true);
},60000);
try{state=await getLedger();}catch(error){sync={error:true,message:error.message};}
route();




