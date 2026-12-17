export const groups = {
  approval:{label:"DO approval pending",detail:"DO approval pending",theme:"amber",color:"#d99942",icon:"file"},
  bank:{label:"Bank release to verify",detail:"Bank release unconfirmed",theme:"violet",color:"#8b7eb1",icon:"landmark"},
  lookup:{label:"Permit lookup unresolved",detail:"Permit unresolved",theme:"slate",color:"#9baa9b",icon:"search"},
  hold:{label:"Payment exception",detail:"Payment exception",theme:"danger",color:"#cb7465",icon:"flag"},
  collect:{label:"Ready for collection",detail:"Ready for collection",theme:"green",color:"#4b8d5d",icon:"wallet"},
  closed:{label:"Collected",detail:"Collected",theme:"green",color:"#4b8d5d",icon:"check"},
};
export const order = ["approval","bank","lookup","hold","collect"];
export const money = value => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(value);
export const collected = row => (row.collections || []).reduce((total,payment)=>total+payment.amount,0);
export const balance = row => Math.max(0,row.amount-collected(row));
export const item = (row,pattern) => row.portal?.items?.find(entry=>pattern.test(entry.label));
export const doStatus = row => item(row,/^DO Approval status/i)?.mark;

export function caseStatus(row) {
  const bankPending = item(row,/response file pending at bank/i)?.mark === true;
  const mismatch = item(row,/mismatch.*name|name.*mismatch/i)?.mark === true;
  const failed = item(row,/(?:payment|bank|transaction).*(?:rejected|failed|returned)/i);
  const paid = item(row,/^(?:subsidy|payment) (?:released|credited|disbursed|successful)\.?$/i);
  const manual = row.updates?.find(entry=>["hold","release","clear"].includes(entry.kind));
  if (!balance(row)) return {
    group:"closed",reason:"Dealer balance cleared",
    detail:"Dealer collections cover the receivable.",owner:"Dealer accounts",action:"Keep the receipt references with the case.",
  };
  if (manual?.kind === "hold" || mismatch || failed?.mark === true) {
    const manualHold = manual?.kind === "hold";
    return {
      group:"hold",
      reason:manualHold?manual.reason:mismatch?"Permit and RC name mismatch":"Bank payment failed or returned",
      detail:manualHold?manual.evidence:mismatch?"The portal marks the permit and tractor RC name mismatch as an active hold.":failed.label,
      owner:manualHold?manual.owner:mismatch?"Dealer and Agriculture office":"OAIC / DBT and bank",
      action:manualHold?"Use the recorded reference to verify correction and follow up with the listed contact.":mismatch?"Compare the issued permit with the tractor RC. Ask the Agriculture office how to correct the discrepant entry.":"Ask for the bank return code, then confirm who can correct it.",
      proof:manualHold?"Dealer evidence":"Portal indicator",
    };
  }
  if (manual?.kind === "release" || paid?.mark === true) return {
    group:"collect",reason:"Subsidy release recorded",
    detail:manual?.kind==="release"?manual.evidence:paid.label,
    owner:"Dealer accounts",action:"Contact the customer and record incoming payments against the outstanding balance.",
    proof:manual?.kind==="release"?"Dealer evidence":"Portal indicator",
  };
  if (row.portal?.kind !== "match") return {
    group:"lookup",reason:row.portal?.kind==="missing"?"No permit record returned":"Awaiting portal verification",
    detail:row.portal?.kind==="missing"?"The enquiry did not return a permit record for this number. The approval and release stages are unknown.":"Run a portal check to establish the permit and workflow status.",
    owner:"Dealer and block Agriculture office",action:"Check the system-issued permit, including the block prefix, serial and financial year.",
    proof:row.portal?.kind==="missing"?"Portal enquiry":"Status unknown",
  };
  if (doStatus(row) === false) return {
    group:"approval",reason:"DO approval pending",
    detail:bankPending?"The portal shows a red DO approval mark and “Response File Pending at Bank” at the same time.":"The portal shows a red DO approval mark. The reason for the missing approval is unavailable.",
    owner:"Ganjam Agriculture office / OAIC",action:"Trace the DO approval. Ask OAIC or DBT for the bank response if the bank indicator remains pending.",
    proof:"Portal indicator",
  };
  return {
    group:"bank",reason:bankPending?"Bank response pending":doStatus(row)===true?"DO cleared, release unconfirmed":"Release stage unverified",
    detail:bankPending?"The portal reports “Response File Pending at Bank.”":doStatus(row)===true?"DO is green. The public result gives no release date or payment reference. The exact reason is still unknown.":"The public result gives no conclusive approval or bank credit information.",
    owner:"OAIC / DBT and customer’s bank",action:"Request the payment reference or bank response and confirm that the customer’s account received the subsidy.",
    proof:bankPending?"Portal indicator":"Needs confirmation",
  };
}

export function portfolio(rows) {
  const totals = Object.fromEntries(Object.keys(groups).map(key=>[key,{amount:0,count:0}]));
  let outstanding=0, received=0, open=0;
  for (const row of rows) {
    const remaining=balance(row);
    const group=totals[caseStatus(row).group];
    group.amount+=remaining;
    group.count++;
    outstanding+=remaining;
    received+=collected(row);
    if (remaining>0) open++;
  }
  return {totals,outstanding,received,open};
}
export function normalizePhone(value) {
  const trimmed=value.trim();
  if (!trimmed) return "";
  if (!/^[+\d().\s-]+$/.test(trimmed)) return null;
  const digits=trimmed.replace(/[^\d]/g,"");
  const plus=trimmed.startsWith("+");
  if (!/^\+?[\d().\s-]+$/.test(trimmed) || digits.length<7 || digits.length>15) return null;
  return plus?`+${digits}`:digits;
}
export const cleanPermit = value => value.trim().toUpperCase().replace(/\s/g,"");
export const permitPattern = /^[A-Z]{3,6}-TRA-\d{4}\/FID\/20\d{2}-\d{2}$/;
export function lastSuccessfulRefresh(draft) {
  if(Number.isFinite(Date.parse(draft.lastSuccessfulRefresh)))return draft.lastSuccessfulRefresh;
  // Older ledgers only recorded the totals and time in Activity.
  if(!draft.rows.length)return null;
  return (draft.activity||[]).find(({title,detail,at})=>{
    if(!["Official portal checked","Scheduled portal check"].includes(title)||!Number.isFinite(Date.parse(at)))return false;
    const counts=/^(?:\d{4}-\d{2}-\d{2} \d{2}:\d{2} IST · )?(\d+) matched · (\d+) without a portal record$/.exec(detail);
    return counts&&Number(counts[1])+Number(counts[2])===draft.rows.length;
  })?.at||null;
}

export function applyPortalResults(draft,results,{permits=results.map(result=>result.permit),full=true}={}) {
  const previousSuccess=lastSuccessfulRefresh(draft);
  if(previousSuccess)draft.lastSuccessfulRefresh=previousSuccess;
  let matched=0,missing=0,errors=0,retained=0;
  const expected=new Set(permits);
  const completed=new Map();
  for(const result of results){
    const row=draft.rows.find(entry=>entry.permit===result.permit);
    if(!row||!expected.has(result.permit))continue;
    if(result.kind==="missing" && row.portal?.kind==="match"){
      row.lastError="The latest enquiry returned no record. The last matching portal result is still shown.";
      missing++;
      retained++;
      continue;
    }
    if(result.kind==="match"||result.kind==="missing"){
      if(row.portal?.at&&result.at&&Date.parse(result.at)<Date.parse(row.portal.at))continue;
      if(result.kind==="match" && row.portal?.name && row.portal.name!==result.name){
        row.nameReview=true;
        row.identityConfirmed=false;
        row.identityNote=`Portal name changed from ${row.portal.name} to ${result.name}. Verify against the system-issued permit and tractor RC.`;
      }
      row.portal=result;
      delete row.lastError;
      if(Number.isFinite(Date.parse(result.at)))completed.set(result.permit,Date.parse(result.at));
      if(result.kind==="match")matched++;
      else missing++;
    }else{row.lastError=result.message;errors++;}
  }
  if(matched+missing)draft.lastRefresh=new Date().toISOString();
  const complete=expected.size>0&&results.length===expected.size&&completed.size===expected.size&&!errors&&!retained;
  const allPermits=full&&expected.size===draft.rows.length&&draft.rows.every(row=>expected.has(row.permit));
  if(complete&&allPermits){
    const checkedAt=Math.max(...completed.values());
    if(!previousSuccess||checkedAt>Date.parse(previousSuccess))draft.lastSuccessfulRefresh=new Date(checkedAt).toISOString();
  }
  const message=`${matched} matched · ${missing} without a portal record${errors?` · ${errors} unavailable.`:""}${errors||retained?" Prior matching records retained where available.":""}`;
  return {message:!complete&&!errors&&!retained?message+" · Refresh incomplete":message,error:!complete};
}


