"use strict";
// Shared offline synthetic inventory model. No real system connection.
const InventoryModel=(()=>{
const storageKey="inventory-simulator-v04",legacyKey="inventory-simulator-v02", fields=["name","category","packaging","unitWeight","cost","prices","sys","inv","sw","iw","count","weight","ok"];
const clone=x=>JSON.parse(JSON.stringify(x));
const baseSections=new Set(["schema","products","history","transactionDrafts","archivedEdits","seq"]);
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
function create(records,storage,clock=()=>new Date().toISOString()){
 const defaults=records.map(r=>({...clone(r),count:null,weight:null,ok:false}));
 const items=clone(defaults), lookup=new Map(items.map(x=>[x.code,x]));
 let history=[],transactionDrafts=[],archivedEdits=[],extensions={}, warning=false,seq=0;const subscribers=new Set();let revisions=0;
 function read(k){try{return JSON.parse(storage.getItem(k)||"null");}catch{warning=true;return null;}}
 function apply(row){if(!row||typeof row.code!=="string")return;const x=lookup.get(row.code);if(!x){archivedEdits.push(clone(row));return;}for(const k of fields)if(valid(k,row[k]))x[k]=clone(row[k]);if(x.count===null&&x.weight===null)x.ok=false;}
 const saved=read(storageKey);const legacy=saved?.schema===1?null:read(legacyKey);const hasLocalData=Boolean(saved?.schema===1||Array.isArray(legacy));
 if(saved?.schema===1&&Array.isArray(saved.products)){
   extensions=extensionSections(saved);saved.products.forEach(apply);if(Array.isArray(saved.archivedEdits))saved.archivedEdits.forEach(apply);
   if(Array.isArray(saved.history))history=saved.history.filter(x=>x&&typeof x.code==="string"&&Array.isArray(x.changes)&&typeof x.at==="string").slice(-2000);
   if(Array.isArray(saved.transactionDrafts))transactionDrafts=clone(saved.transactionDrafts);
   seq=Number.isSafeInteger(saved.seq)&&saved.seq>=0?saved.seq:history.length;
 }else{if(Array.isArray(legacy))legacy.forEach(apply);}
 let baseline=new Map(items.map(x=>[x.code,snapshot(x)]));
 function exportSnapshot(){return clone({...extensions,schema:1,products:items,history,transactionDrafts,archivedEdits,seq});}
 function persist(){revisions++;const state=exportSnapshot();let ok=false;try{storage.setItem(storageKey,JSON.stringify(state));warning=false;ok=true;}catch{warning=true;}for(const cb of subscribers){try{cb(clone(state));}catch{}}return ok;}
 function validateSnapshot(state){
  if(!state||state.schema!==1||!Array.isArray(state.products)||state.products.length!==items.length||!Array.isArray(state.history)||state.history.length>2000||!Array.isArray(state.transactionDrafts)||!Array.isArray(state.archivedEdits)||!Number.isSafeInteger(state.seq)||state.seq<0)throw Error("Unsupported database format");
  if(Object.keys(state).some(k=>!safeSection(k)))throw Error("Invalid database section");
  const seen=new Set(), ids=new Set();
  for(const p of state.products){if(!p||!lookup.has(p.code)||seen.has(p.code)||!fields.every(k=>valid(k,p[k]))||(p.ok&&p.count===null&&p.weight===null))throw Error("Invalid product record");seen.add(p.code);}
  function idOK(id){if(!Number.isSafeInteger(id)||id<1||id>state.seq||ids.has(id))return false;ids.add(id);return true;}
  for(const h of state.history){if(!h||!idOK(h.id)||!lookup.has(h.code)||!["inventory-edit","product-edit","receipt","invoice","shipment","adjustment"].includes(h.kind)||typeof h.at!=="string"||!Number.isFinite(Date.parse(h.at))||!Array.isArray(h.changes)||!h.changes.length||h.changes.some(c=>!c||!fields.includes(c.field)||!valid(c.field,c.before)||!valid(c.field,c.after)))throw Error("Invalid history record");}
  for(const d of state.transactionDrafts){if(!d||!idOK(d.id)||!["receipt","invoice","purchase"].includes(d.type)||!["draft","cancelled","posted",...(d.type==="purchase"?["received"]:d.type==="invoice"?["shipped"]:[])].includes(d.status)||typeof d.createdAt!=="string"||!Number.isFinite(Date.parse(d.createdAt))||(d.date!==undefined&&!validDate(d.date))||(d.updatedAt!==undefined&&!Number.isFinite(Date.parse(d.updatedAt)))||!Array.isArray(d.lines)||!d.lines.length||d.lines.some(l=>!l||!lookup.has(l.code)||!number(l.quantity)||!number(l.weight)||(l.quantity===0&&l.weight===0)))throw Error("Invalid draft record");}
  for(const a of state.archivedEdits){if(!a||typeof a.code!=="string"||lookup.has(a.code)||a.code.length>60||Object.keys(a).some(k=>k!=="code"&&(!fields.includes(k)||!valid(k,a[k]))))throw Error("Invalid archived record");}
  return true;
 }
 function replaceSnapshot(state){
  validateSnapshot(state);const copy=clone(state);for(const p of copy.products){const x=lookup.get(p.code);for(const k of fields)x[k]=p[k];}
  extensions=extensionSections(copy);history=copy.history;transactionDrafts=copy.transactionDrafts;archivedEdits=copy.archivedEdits;seq=copy.seq;baseline=new Map(items.map(x=>[x.code,snapshot(x)]));return persist();
 }
 function subscribe(fn){subscribers.add(fn);return ()=>subscribers.delete(fn);}
 function commit(kind="inventory-edit",documentId){
  // Compare state only after a user edit; unchanged fields never generate history.
  const at=clock();for(const x of items){const before=baseline.get(x.code),after=snapshot(x);const changes=fields.filter(k=>!same(before[k],after[k])).map(k=>({field:k,before:before[k],after:after[k]}));if(changes.length){history.push({id:++seq,at,kind,code:x.code,changes,...(documentId===undefined?{}:{documentId})});baseline.set(x.code,after);}}
  history=history.slice(-2000);return persist();
 }
 function updateProduct(code,patch){const x=lookup.get(code);if(!x)throw Error("Unknown product");const allowed=["name","category","packaging","unitWeight","cost","prices"];for(const [k,v] of Object.entries(patch))if(!allowed.includes(k)||!valid(k,v))throw Error("Invalid product field: "+k);for(const [k,v] of Object.entries(patch))x[k]=clone(v);return commit("product-edit");}
 function addDraft(type,lines,date=clock().slice(0,10)){
  if(!["receipt","invoice","purchase"].includes(type)||!validDate(date)||!Array.isArray(lines)||!lines.length||lines.length>500)throw Error("invalidDraft");
  const normalized=lines.map(line=>{if(!line||!lookup.has(line.code)||!number(line.quantity)||!number(line.weight)||(line.quantity===0&&line.weight===0))throw Error("invalidDraft");return {code:line.code,quantity:line.quantity,weight:line.weight};});
  const draft={id:++seq,type,createdAt:clock(),date,status:"draft",lines:normalized};transactionDrafts.push(draft);return {draft:clone(draft),persisted:persist()};
 }
 function cancelDraft(id){const draft=transactionDrafts.find(d=>d.id===id&&d.status==="draft");if(!draft)throw Error("invalidState");draft.status="cancelled";draft.updatedAt=clock();return persist();}
 function transition(id,action){
  const d=transactionDrafts.find(d=>d.id===id);if(!d)throw Error("invalidState");
  const posting=action==="post"&&d.status==="draft",receiving=action==="receive"&&d.type==="purchase"&&d.status==="posted",shipping=action==="ship"&&d.type==="invoice"&&d.status==="posted";
  if(!posting&&!receiving&&!shipping)throw Error("invalidState");
  const kind=receiving||posting&&d.type==="receipt"?"receipt":shipping?"shipment":posting&&d.type==="invoice"?"invoice":null;
  const sums=new Map();
  for(const l of d.lines){const a=sums.get(l.code)||{quantity:0,weight:0};a.quantity=rnd(a.quantity+l.quantity);a.weight=rnd(a.weight+l.weight);sums.set(l.code,a);}
  const patches=[];
  if(kind)for(const [code,a] of sums){
   const x=lookup.get(code);if(!x)throw Error("invalidDraft");
   let patch={ok:false};
   if(kind==="receipt"){patch.sys=rnd(x.sys+a.quantity);patch.sw=rnd(x.sw+a.weight);}
   if(kind==="invoice"){if(a.quantity>0&&a.quantity>rnd(x.sys-x.inv)||a.weight>0&&a.weight>rnd(x.sw-x.iw))throw Error("insufficient");patch.inv=rnd(x.inv+a.quantity);patch.iw=rnd(x.iw+a.weight);}
   if(kind==="shipment"){if(a.quantity>0&&(a.quantity>x.sys||a.quantity>x.inv)||a.weight>0&&(a.weight>x.sw||a.weight>x.iw))throw Error("insufficient");patch.sys=rnd(x.sys-a.quantity);patch.sw=rnd(x.sw-a.weight);patch.inv=rnd(x.inv-a.quantity);patch.iw=rnd(x.iw-a.weight);}
   if(Object.entries(patch).some(([k,v])=>!valid(k,v)))throw Error("invalidDraft");
   patches.push([x,patch]);
  }
  const at=clock();for(const [x,p] of patches)Object.assign(x,p);
  d.status=receiving?"received":shipping?"shipped":"posted";d.updatedAt=at;
  return kind?commit(kind,d.id):persist();
 }
 function postCounts(){
  const targets=items.filter(x=>x.ok&&(x.count!==null||x.weight!==null));
  if(!targets.length)throw Error("noCounts");
  const patches=targets.map(x=>{const p={sys:x.count===null?x.sys:rnd(x.inv+x.count),sw:x.weight===null?x.sw:rnd(x.iw+x.weight),count:null,weight:null,ok:false};if(Object.entries(p).some(([k,v])=>!valid(k,v)))throw Error("invalidDraft");return [x,p];});
  const id=++seq;for(const [x,p] of patches)Object.assign(x,p);
  return {count:patches.length,persisted:commit("adjustment",id)};
 }
 function reset(){for(let i=0;i<items.length;i++)Object.assign(items[i],clone(defaults[i]));history=[];transactionDrafts=[];seq=0;baseline=new Map(items.map(x=>[x.code,snapshot(x)]));return persist();}
 return {items,lookup,commit,updateProduct,addDraft,cancelDraft,transition,postCounts,reset,persist,exportSnapshot,validateSnapshot,replaceSnapshot,subscribe,hasLocalData,get revisions(){return revisions;},get history(){return clone(history);},get transactionDrafts(){return clone(transactionDrafts);},get warning(){return warning;}};
}
return {create,valid,storageKey};
})();