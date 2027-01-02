"use strict";
// Shared offline synthetic inventory model. No real system connection.
const InventoryModel=(()=>{
const storageKey="inventory-simulator-v04",legacyKey="inventory-simulator-v02", fields=["name","category","packaging","unitWeight","cost","prices","sys","inv","sw","iw","count","weight","ok"];
const clone=x=>JSON.parse(JSON.stringify(x));
const baseSections=new Set(["schema","products","history","transactionDrafts","archivedEdits","seq","adjustmentBatches"]);
const safeSection=k=>/^[A-Za-z][A-Za-z0-9_]*$/.test(k)&&!["constructor","prototype","__proto__"].includes(k);
function extensionSections(state){return Object.fromEntries(Object.entries(state).filter(([k])=>!baseSections.has(k)&&safeSection(k)).map(([k,v])=>[k,clone(v)]));}
const number=(n,min=0,max=2e9)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
const text=(s,max)=>typeof s==="string"&&s.trim().length>0&&s.length<=max;
function valid(field,v){
 if(field==="name")return text(v,150);
 if(field==="category")return ["MF","MW"].includes(v);
 if(field==="packaging")return text(v,60);
 if(field==="prices")return Array.isArray(v)&&v.length===9&&v.every(n=>number(n,0,1e7));
 if(field==="cost"||field==="unitWeight")return number(v,0,1e7);
 if(["sys","inv","sw","iw"].includes(field))return number(v,-2e9,2e9);
 if(field==="count"||field==="weight")return v===null||number(v,-2e9,2e9);
 if(field==="ok")return typeof v==="boolean";
 return false;
}
const snapshot=x=>Object.fromEntries(fields.map(k=>[k,clone(x[k])]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const rnd=n=>Number(n.toFixed(6));
const money=n=>Number(n.toFixed(2));
const completed=(d,l)=>({quantity:l.doneQuantity??(["received","shipped"].includes(d.status)||d.type==="receipt"&&d.status==="posted"?l.quantity:0),weight:l.doneWeight??(["received","shipped"].includes(d.status)||d.type==="receipt"&&d.status==="posted"?l.weight:0)});
const pending=(d,l)=>{const c=completed(d,l);return {quantity:rnd(l.quantity-c.quantity),weight:rnd(l.weight-c.weight)};};
const returned=(d,l)=>{const i=d.lines.indexOf(l);return (d.events||[]).filter(e=>e.action==="return").reduce((a,e)=>({quantity:rnd(a.quantity+(e.lines?.[i]?.quantity||0)),weight:rnd(a.weight+(e.lines?.[i]?.weight||0))}),{quantity:0,weight:0});};
const returnable=(d,l)=>{const c=completed(d,l),r=returned(d,l);return {quantity:rnd(c.quantity-r.quantity),weight:rnd(c.weight-r.weight)};};
const isOpen=d=>["posted","partial"].includes(d.status)&&["purchase","invoice"].includes(d.type);
const amount=l=>money((l.basis==="weight"?l.weight:l.quantity)*(l.unitPrice??0));
const validMeta=d=>(d.party===undefined||text(d.party,100))&&(d.reference===undefined||typeof d.reference==="string"&&d.reference.length<=80)&&(d.dueDate===undefined||d.dueDate===""||validDate(d.dueDate))&&(d.priceLevel===undefined||Number.isInteger(d.priceLevel)&&d.priceLevel>=0&&d.priceLevel<9);
const validLine=(l,lookup)=>l&&lookup.has(l.code)&&number(l.quantity)&&number(l.weight)&&(l.quantity>0||l.weight>0)&&(l.unitPrice===undefined||number(l.unitPrice,0,1e7))&&(l.basis===undefined||["quantity","weight"].includes(l.basis))&&(l.doneQuantity===undefined||number(l.doneQuantity,0,l.quantity))&&(l.doneWeight===undefined||number(l.doneWeight,0,l.weight));
function create(records,storage,clock=()=>new Date().toISOString()){
 const defaults=records.map(r=>({...clone(r),count:null,weight:null,ok:false}));
 const items=clone(defaults), lookup=new Map(items.map(x=>[x.code,x]));
 let history=[],transactionDrafts=[],archivedEdits=[],adjustmentBatches=[],extensions={}, warning=false,seq=0,recoveryRaw=null,recoveryPending=false;const recoveryKey=storageKey+"-recovery";const subscribers=new Set();let revisions=0;
 function readRaw(k){try{return storage.getItem(k)||null;}catch{warning=true;return null;}}
 function apply(row){if(!row||typeof row.code!=="string")return;const x=lookup.get(row.code);if(!x){if(row.code.length<=60&&!archivedEdits.some(a=>a.code===row.code))archivedEdits.push({code:row.code,...Object.fromEntries(fields.filter(k=>valid(k,row[k])).map(k=>[k,clone(row[k])]))});return;}for(const k of fields)if(valid(k,row[k]))x[k]=clone(row[k]);if(x.count===null&&x.weight===null)x.ok=false;}
 const raw=readRaw(storageKey),legacyRaw=raw===null?readRaw(legacyKey):null;const hasLocalData=raw!==null||legacyRaw!==null||warning;
 recoveryRaw=readRaw(recoveryKey);
 if(raw!==null){try{const saved=JSON.parse(raw);validateSnapshot(saved);extensions=extensionSections(saved);saved.products.forEach(apply);history=clone(saved.history);transactionDrafts=clone(saved.transactionDrafts);archivedEdits=clone(saved.archivedEdits);adjustmentBatches=clone(saved.adjustmentBatches||[]);seq=saved.seq;}
 catch{warning=true;recoveryRaw=raw;recoveryPending=true;}}
 else if(legacyRaw!==null){try{const legacy=JSON.parse(legacyRaw);if(!Array.isArray(legacy))throw Error("Invalid legacy data");legacy.forEach(apply);}catch{warning=true;recoveryRaw=legacyRaw;recoveryPending=true;}}
 let baseline=new Map(items.map(x=>[x.code,snapshot(x)]));
 function exportSnapshot(){return clone({...extensions,schema:1,products:items,history,transactionDrafts,archivedEdits,seq,adjustmentBatches});}
 function persist(){revisions++;const state=exportSnapshot();let ok=false;try{if(recoveryPending){storage.setItem(recoveryKey,recoveryRaw);recoveryPending=false;}storage.setItem(storageKey,JSON.stringify(state));warning=false;ok=true;}catch{warning=true;}for(const cb of subscribers){try{cb(clone(state));}catch{}}return ok;}
 function validateSnapshot(state){
  if(!state||state.schema!==1||!Array.isArray(state.products)||state.products.length!==items.length||!Array.isArray(state.history)||state.history.length>2000||!Array.isArray(state.transactionDrafts)||!Array.isArray(state.archivedEdits)||!Number.isSafeInteger(state.seq)||state.seq<0)throw Error("Unsupported database format");
  if(Object.keys(state).some(k=>!safeSection(k)))throw Error("Invalid database section");
  const seen=new Set(), ids=new Set();
  for(const p of state.products){if(!p||!lookup.has(p.code)||seen.has(p.code)||!fields.every(k=>valid(k,p[k]))||(p.ok&&p.count===null&&p.weight===null))throw Error("Invalid product record");seen.add(p.code);}
  function idOK(id){if(!Number.isSafeInteger(id)||id<1||id>state.seq||ids.has(id))return false;ids.add(id);return true;}
  for(const h of state.history){if(!h||!idOK(h.id)||!lookup.has(h.code)||!["inventory-edit","product-edit","receipt","invoice","shipment","adjustment","invoice-cancel","supplier-return","customer-return","adjustment-reversal"].includes(h.kind)||typeof h.at!=="string"||!Number.isFinite(Date.parse(h.at))||!Array.isArray(h.changes)||!h.changes.length||h.changes.some(c=>!c||!fields.includes(c.field)||!valid(c.field,c.before)||!valid(c.field,c.after)))throw Error("Invalid history record");}
  for(const d of state.transactionDrafts){
   if(!d||!idOK(d.id)||!["receipt","invoice","purchase"].includes(d.type)||!["draft","cancelled","posted",...(d.type==="purchase"?["received","partial","closed"]:d.type==="invoice"?["shipped","partial","closed"]:[])].includes(d.status)||typeof d.createdAt!=="string"||!Number.isFinite(Date.parse(d.createdAt))||(d.date!==undefined&&!validDate(d.date))||(d.updatedAt!==undefined&&!Number.isFinite(Date.parse(d.updatedAt)))||!validMeta(d)||!Array.isArray(d.lines)||!d.lines.length||d.lines.length>500||d.lines.some(l=>!validLine(l,lookup)))throw Error("Invalid draft record");
   const done=d.lines.some(l=>{const a=completed(d,l);return a.quantity>0||a.weight>0;});const left=d.lines.some(l=>{const a=pending(d,l);return a.quantity>0||a.weight>0;});
   if((["draft","cancelled"].includes(d.status)||d.status==="posted"&&d.type!=="receipt")&&done||d.status==="partial"&&(!done||!left)||["received","shipped"].includes(d.status)&&left||d.type==="receipt"&&d.status==="posted"&&left)throw Error("Invalid transaction progress");
   if(d.events!==undefined&&(!Array.isArray(d.events)||d.events.length>10000||d.events.some(e=>!e||!["created","edited","post","receive","ship","cancel","close","return"].includes(e.action)||typeof e.at!=="string"||!Number.isFinite(Date.parse(e.at))||(e.lines!==undefined&&(!Array.isArray(e.lines)||e.lines.length!==d.lines.length||e.lines.some(l=>!l||!number(l.quantity)||!number(l.weight)))))))throw Error("Invalid document events");
   for(const e of d.events||[])if(e.action==="return"&&(!e.lines||!e.lines.some(l=>l.quantity>0||l.weight>0)))throw Error("Invalid return event");
   for(const l of d.lines){const a=returnable(d,l);if(a.quantity<0||a.weight<0)throw Error("Invalid return totals");}
  }
  if(state.adjustmentBatches!==undefined){if(!Array.isArray(state.adjustmentBatches)||state.adjustmentBatches.length>2000)throw Error("Invalid adjustment batches");for(const b of state.adjustmentBatches){if(!b||!idOK(b.id)||!Array.isArray(b.codes)||!b.codes.length||b.codes.length!==new Set(b.codes).size||b.codes.some(c=>!lookup.has(c))||(b.reversedBy!==undefined&&!idOK(b.reversedBy)))throw Error("Invalid adjustment batch");}}
  for(const a of state.archivedEdits){if(!a||typeof a.code!=="string"||lookup.has(a.code)||a.code.length>60||Object.keys(a).some(k=>k!=="code"&&(!fields.includes(k)||!valid(k,a[k]))))throw Error("Invalid archived record");}
  return true;
 }
 function replaceSnapshot(state){
  validateSnapshot(state);const copy=clone(state);for(const p of copy.products){const x=lookup.get(p.code);for(const k of fields)x[k]=p[k];}
  extensions=extensionSections(copy);history=copy.history;transactionDrafts=copy.transactionDrafts;archivedEdits=copy.archivedEdits;adjustmentBatches=copy.adjustmentBatches||[];seq=copy.seq;baseline=new Map(items.map(x=>[x.code,snapshot(x)]));return persist();
 }
 function subscribe(fn){subscribers.add(fn);return ()=>subscribers.delete(fn);}
 function commit(kind="inventory-edit",documentId){
  // Compare state only after a user edit; unchanged fields never generate history.
  const at=clock();for(const x of items){const before=baseline.get(x.code),after=snapshot(x);const changes=fields.filter(k=>!same(before[k],after[k])).map(k=>({field:k,before:before[k],after:after[k]}));if(changes.length){history.push({id:++seq,at,kind,code:x.code,changes,...(documentId===undefined?{}:{documentId})});baseline.set(x.code,after);}}
  history=history.slice(-2000);return persist();
 }
 function updateProduct(code,patch){const x=lookup.get(code);if(!x)throw Error("Unknown product");const allowed=["name","category","packaging","unitWeight","cost","prices"];for(const [k,v] of Object.entries(patch))if(!allowed.includes(k)||!valid(k,v))throw Error("Invalid product field: "+k);for(const [k,v] of Object.entries(patch))x[k]=clone(v);return commit("product-edit");}
 function normalizeDraft(type,lines,date,metadata={}){
  if(!["receipt","invoice","purchase"].includes(type)||!validDate(date)||!Array.isArray(lines)||!lines.length||lines.length>500||!validMeta(metadata))throw Error("invalidDraft");
  const normalized=lines.map(line=>{if(!validLine(line,lookup))throw Error("invalidDraft");const p=lookup.get(line.code),basis=line.basis??"quantity",unitPrice=line.unitPrice??(type==="invoice"?p.prices[metadata.priceLevel??0]:p.cost);return {code:line.code,quantity:rnd(line.quantity),weight:rnd(line.weight),unitPrice,basis,doneQuantity:0,doneWeight:0};});
  if(normalized.some(l=>!validLine(l,lookup)))throw Error("invalidDraft");
  return {date,party:metadata.party??(type==="invoice"?"Demo customer":"Demo supplier"),reference:metadata.reference??"",dueDate:metadata.dueDate??"",priceLevel:metadata.priceLevel??0,lines:normalized};
 }
 function event(d,action,lines){d.events??=[];d.events.push({at:clock(),action,...(lines?{lines:clone(lines)}:{})});d.updatedAt=clock();}
 function addDraft(type,lines,date=clock().slice(0,10),metadata={}){
  const normalized=normalizeDraft(type,lines,date,metadata),draft={id:++seq,type,createdAt:clock(),status:"draft",...normalized};event(draft,"created");transactionDrafts.push(draft);return {draft:clone(draft),persisted:persist()};
 }
 function editDraft(id,lines,date,metadata={}){
  const d=transactionDrafts.find(d=>d.id===id&&d.status==="draft");if(!d)throw Error("invalidState");
  Object.assign(d,normalizeDraft(d.type,lines,date,metadata));event(d,"edited");return persist();
 }
 function cancelDraft(id){const draft=transactionDrafts.find(d=>d.id===id&&d.status==="draft");if(!draft)throw Error("invalidState");draft.status="cancelled";event(draft,"cancel");return persist();}
 function outstanding(code){return transactionDrafts.filter(d=>d.type==="invoice"&&isOpen(d)).flatMap(d=>d.lines.filter(l=>l.code===code).map(l=>pending(d,l))).reduce((a,b)=>({quantity:rnd(a.quantity+b.quantity),weight:rnd(a.weight+b.weight)}),{quantity:0,weight:0});}
 function transition(id,action,amounts){
  const d=transactionDrafts.find(d=>d.id===id);if(!d)throw Error("invalidState");
  const posting=action==="post"&&d.status==="draft",receiving=action==="receive"&&d.type==="purchase"&&isOpen(d),shipping=action==="ship"&&d.type==="invoice"&&isOpen(d),closing=action==="close"&&isOpen(d);
  if(!posting&&!receiving&&!shipping&&!closing)throw Error("invalidState");
  const kind=receiving||posting&&d.type==="receipt"?"receipt":shipping?"shipment":posting&&d.type==="invoice"?"invoice":closing&&d.type==="invoice"?"invoice-cancel":null;
  const requested=posting?d.lines.map(l=>({quantity:l.quantity,weight:l.weight})):d.lines.map(l=>pending(d,l));
  if(amounts!==undefined){if(!receiving&&!shipping||!Array.isArray(amounts)||amounts.length!==d.lines.length)throw Error("invalidDraft");for(let i=0;i<amounts.length;i++){const a=amounts[i],b=requested[i];if(!a||!number(a.quantity,0,b.quantity)||!number(a.weight,0,b.weight))throw Error("exceedsOutstanding");requested[i]={quantity:rnd(a.quantity),weight:rnd(a.weight)};}}
  if(!requested.some(a=>a.quantity>0||a.weight>0))throw Error("invalidDraft");
  const sums=new Map();for(let i=0;i<d.lines.length;i++){const l=d.lines[i],q=requested[i],a=sums.get(l.code)||{quantity:0,weight:0};a.quantity=rnd(a.quantity+q.quantity);a.weight=rnd(a.weight+q.weight);sums.set(l.code,a);}
  const patches=[];
  if(kind)for(const [code,a] of sums){if(!a.quantity&&!a.weight)continue;
   const x=lookup.get(code);if(!x)throw Error("invalidDraft");let patch={ok:false};
   if(kind==="receipt"){patch.sys=rnd(x.sys+a.quantity);patch.sw=rnd(x.sw+a.weight);}
   if(kind==="invoice"){if(a.quantity>0&&a.quantity>rnd(x.sys-x.inv)||a.weight>0&&a.weight>rnd(x.sw-x.iw))throw Error("insufficient");patch.inv=rnd(x.inv+a.quantity);patch.iw=rnd(x.iw+a.weight);}
   if(kind==="shipment"){if(a.quantity>0&&(a.quantity>x.sys||a.quantity>x.inv)||a.weight>0&&(a.weight>x.sw||a.weight>x.iw))throw Error("insufficient");patch.sys=rnd(x.sys-a.quantity);patch.sw=rnd(x.sw-a.weight);patch.inv=rnd(x.inv-a.quantity);patch.iw=rnd(x.iw-a.weight);}
   if(kind==="invoice-cancel"){if(a.quantity>0&&a.quantity>x.inv||a.weight>0&&a.weight>x.iw)throw Error("insufficient");patch.inv=rnd(x.inv-a.quantity);patch.iw=rnd(x.iw-a.weight);}
   if(Object.entries(patch).some(([k,v])=>!valid(k,v)))throw Error("invalidDraft");patches.push([x,patch]);
  }
  // No mutation until all lines and resulting balances have been validated.
  if(receiving||shipping||posting&&d.type==="receipt"){for(let i=0;i<d.lines.length;i++){const l=d.lines[i],c=completed(d,l);l.doneQuantity=rnd(c.quantity+requested[i].quantity);l.doneWeight=rnd(c.weight+requested[i].weight);}}
  for(const [x,p] of patches)Object.assign(x,p);
  d.status=closing?"closed":posting?"posted":d.lines.some(l=>{const a=pending(d,l);return a.quantity>0||a.weight>0;})?"partial":receiving?"received":"shipped";
  event(d,action,requested);return kind?commit(kind,d.id):persist();
 }
 // Return only completed, not-yet-returned quantities. Returns never reopen orders.
 function returnStock(id,amounts){
  const d=transactionDrafts.find(d=>d.id===id);if(!d||!Array.isArray(amounts)||amounts.length!==d.lines.length)throw Error("invalidState");
  const requested=amounts.map((a,i)=>{const max=returnable(d,d.lines[i]);if(!a||!number(a.quantity,0,max.quantity)||!number(a.weight,0,max.weight))throw Error("exceedsReturnable");return {quantity:rnd(a.quantity),weight:rnd(a.weight)};});
  if(!requested.some(a=>a.quantity||a.weight))throw Error("invalidDraft");
  const sums=new Map();d.lines.forEach((l,i)=>{const a=sums.get(l.code)||{quantity:0,weight:0};a.quantity=rnd(a.quantity+requested[i].quantity);a.weight=rnd(a.weight+requested[i].weight);sums.set(l.code,a);});
  const supplier=d.type!=="invoice",patches=[];for(const [code,a] of sums){if(!a.quantity&&!a.weight)continue;const x=lookup.get(code);
   if(supplier&&(a.quantity>0&&a.quantity>rnd(x.sys-x.inv)||a.weight>0&&a.weight>rnd(x.sw-x.iw)))throw Error("insufficient");
   const p={sys:rnd(x.sys+(supplier?-a.quantity:a.quantity)),sw:rnd(x.sw+(supplier?-a.weight:a.weight)),ok:false};if(Object.entries(p).some(([k,v])=>!valid(k,v)))throw Error("invalidDraft");patches.push([x,p]);}
  for(const [x,p] of patches)Object.assign(x,p);event(d,"return",requested);return commit(supplier?"supplier-return":"customer-return",d.id);
 }
 const stockFields=["sys","inv","sw","iw","count","weight","ok"];
 function reversalPatches(id){
  const b=adjustmentBatches.find(b=>b.id===id);if(!b||b.reversedBy!==undefined)throw Error("reversalUnavailable");
  const original=history.filter(h=>h.documentId===id&&h.kind==="adjustment");if(original.length!==b.codes.length||b.codes.some(c=>!original.some(h=>h.code===c)))throw Error("reversalUnavailable");
  const patches=[];for(const h of original){const x=lookup.get(h.code);
   if(!x||history.some(n=>n.id>h.id&&n.code===h.code&&n.changes.some(c=>stockFields.includes(c.field)))||h.changes.some(c=>stockFields.includes(c.field)&&!same(x[c.field],c.after)))throw Error("reversalConflict");
   const p=Object.fromEntries(h.changes.filter(c=>["sys","sw"].includes(c.field)).map(c=>[c.field,c.before]));if(Object.keys(p).length)patches.push([x,{...p,ok:false}]);}
  if(!patches.length)throw Error("reversalUnavailable");return patches;
 }
 function canReverseAdjustment(id){try{reversalPatches(id);return true;}catch{return false;}}
 function reverseAdjustment(id){const patches=reversalPatches(id),b=adjustmentBatches.find(b=>b.id===id),newId=++seq;b.reversedBy=newId;for(const [x,p] of patches)Object.assign(x,p);return commit("adjustment-reversal",newId);}
 function postCounts(){
  const targets=items.filter(x=>x.ok&&(x.count!==null||x.weight!==null));
  if(!targets.length)throw Error("noCounts");
  const patches=targets.map(x=>{const p={sys:x.count===null?x.sys:rnd(x.inv+x.count),sw:x.weight===null?x.sw:rnd(x.iw+x.weight),count:null,weight:null,ok:false};if(Object.entries(p).some(([k,v])=>!valid(k,v)))throw Error("invalidDraft");return [x,p];});
  const id=++seq;adjustmentBatches.push({id,codes:targets.map(x=>x.code)});adjustmentBatches=adjustmentBatches.slice(-2000);for(const [x,p] of patches)Object.assign(x,p);
  return {count:patches.length,persisted:commit("adjustment",id)};
 }
 function reset(){for(let i=0;i<items.length;i++)Object.assign(items[i],clone(defaults[i]));history=[];transactionDrafts=[];archivedEdits=[];adjustmentBatches=[];extensions={};seq=0;baseline=new Map(items.map(x=>[x.code,snapshot(x)]));return persist();}
 return {items,lookup,commit,updateProduct,addDraft,editDraft,cancelDraft,transition,returnStock,outstanding,postCounts,canReverseAdjustment,reverseAdjustment,reset,persist,exportSnapshot,validateSnapshot,replaceSnapshot,subscribe,hasLocalData,get revisions(){return revisions;},get history(){return clone(history);},get transactionDrafts(){return clone(transactionDrafts);},get warning(){return warning;},get recoveryRaw(){return recoveryRaw;},get recoveryPending(){return recoveryPending;},get adjustmentBatches(){return clone(adjustmentBatches);}};
}
return {create,valid,storageKey,completed,pending,returned,returnable,isOpen,amount};
})();