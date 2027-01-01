"use strict";
// Shared offline demo model. No network, database connection, or actual posting.
const InventoryModel=(()=>{
const storageKey="inventory-simulator-v04",legacyKey="inventory-simulator-v02", fields=["name","category","packaging","unitWeight","cost","prices","sys","inv","sw","iw","count","weight","ok"];
const clone=x=>JSON.parse(JSON.stringify(x));
const number=(n,min=0,max=2e9)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
const text=(s,max)=>typeof s==="string"&&s.trim().length>0&&s.length<=max;
function valid(field,v){
 if(field==="name")return text(v,150);
 if(field==="category")return ["MF","MW"].includes(v);
 if(field==="packaging")return text(v,60);
 if(field==="prices")return Array.isArray(v)&&v.length===9&&v.every(n=>number(n,0,1e7));
 if(field==="cost"||field==="unitWeight")return number(v,0,1e7);
 if(["sys","inv","sw","iw"].includes(field))return number(v,-2e9,2e9);
 if(field==="count"||field==="weight")return v===null||number(v,0,2e9);
 if(field==="ok")return typeof v==="boolean";
 return false;
}
const snapshot=x=>Object.fromEntries(fields.map(k=>[k,clone(x[k])]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function create(records,storage,clock=()=>new Date().toISOString()){
 const defaults=records.map(r=>({...clone(r),count:null,weight:null,ok:false}));
 const items=clone(defaults), lookup=new Map(items.map(x=>[x.code,x]));
 let history=[],transactionDrafts=[],archivedEdits=[], warning=false,seq=0;
 function read(k){try{return JSON.parse(storage.getItem(k)||"null");}catch{warning=true;return null;}}
 function apply(row){if(!row||typeof row.code!=="string")return;const x=lookup.get(row.code);if(!x){archivedEdits.push(clone(row));return;}for(const k of fields)if(valid(k,row[k]))x[k]=clone(row[k]);if(x.count===null&&x.weight===null)x.ok=false;}
 const saved=read(storageKey);
 if(saved?.schema===1&&Array.isArray(saved.products)){
   saved.products.forEach(apply);if(Array.isArray(saved.archivedEdits))saved.archivedEdits.forEach(apply);
   if(Array.isArray(saved.history))history=saved.history.filter(x=>x&&typeof x.code==="string"&&Array.isArray(x.changes)&&typeof x.at==="string").slice(-2000);
   if(Array.isArray(saved.transactionDrafts))transactionDrafts=clone(saved.transactionDrafts);
   seq=Number.isSafeInteger(saved.seq)&&saved.seq>=0?saved.seq:history.length;
 }else{const old=read(legacyKey);if(Array.isArray(old))old.forEach(apply);}
 let baseline=new Map(items.map(x=>[x.code,snapshot(x)]));
 function persist(){try{storage.setItem(storageKey,JSON.stringify({schema:1,products:items,history,transactionDrafts,archivedEdits,seq}));warning=false;return true;}catch{warning=true;return false;}}
 function commit(kind="inventory-edit"){
  // Compare state only after a user edit; unchanged fields never generate history.
  const at=clock();for(const x of items){const before=baseline.get(x.code),after=snapshot(x);const changes=fields.filter(k=>!same(before[k],after[k])).map(k=>({field:k,before:before[k],after:after[k]}));if(changes.length){history.push({id:++seq,at,kind,code:x.code,changes});baseline.set(x.code,after);}}
  history=history.slice(-2000);return persist();
 }
 function updateProduct(code,patch){const x=lookup.get(code);if(!x)throw Error("Unknown product");const allowed=["name","category","packaging","unitWeight","cost","prices"];for(const [k,v] of Object.entries(patch))if(!allowed.includes(k)||!valid(k,v))throw Error("Invalid product field: "+k);for(const [k,v] of Object.entries(patch))x[k]=clone(v);return commit("product-edit");}
 function addDraft(type,lines){if(!["receipt","invoice"].includes(type)||!Array.isArray(lines)||!lines.length)throw Error("Invalid draft");const normalized=lines.map(line=>{if(!line||!lookup.has(line.code)||!number(line.quantity,0,2e9)||!number(line.weight,0,2e9)||(line.quantity===0&&line.weight===0))throw Error("Invalid draft line");return {code:line.code,quantity:line.quantity,weight:line.weight};});const draft={id:++seq,type,createdAt:clock(),status:"draft",lines:normalized};transactionDrafts.push(draft);return {draft:clone(draft),persisted:persist()};}
 function cancelDraft(id){const draft=transactionDrafts.find(d=>d.id===id&&d.status==="draft");if(!draft)return false;draft.status="cancelled";return persist();}
 function reset(){for(let i=0;i<items.length;i++)Object.assign(items[i],clone(defaults[i]));history=[];transactionDrafts=[];seq=0;baseline=new Map(items.map(x=>[x.code,snapshot(x)]));return persist();}
 return {items,lookup,commit,updateProduct,addDraft,cancelDraft,reset,persist,get history(){return clone(history);},get transactionDrafts(){return clone(transactionDrafts);},get warning(){return warning;}};
}
return {create,valid,storageKey};
})();