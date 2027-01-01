"use strict";
// Central registry for repository data. Only same-origin, repository-relative JSON files.
const DatabaseLoader=(()=>{
 const manifestPath="database-manifest.json",maxBytes=10*1024*1024;
 const safePath=p=>typeof p==="string"&&/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.json$/.test(p)&&!p.split("/").some(s=>s==="."||s===".."||s.startsWith("."));
 const safeKey=k=>typeof k==="string"&&/^[A-Za-z][A-Za-z0-9_]*$/.test(k)&&!["constructor","prototype","__proto__"].includes(k);
 const required=["schema","products","history","transactionDrafts","archivedEdits","seq"];
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 async function loadManifest(fetcher=fetch){
  const cache=new Map();
  function read(path){
   if(!safePath(path))throw Error("Invalid repository data path");
   if(!cache.has(path))cache.set(path,(async()=>{const r=await fetcher("./"+path,{cache:"no-store",credentials:"same-origin",redirect:"error"});if(!r.ok)throw Error("Unable to load "+path);const raw=await r.text();if(raw.length>maxBytes)throw Error("Data file too large");const value=JSON.parse(raw);if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid data file "+path);return value;})());
   return cache.get(path);
  }
  const manifest=await read(manifestPath);
  if(manifest.manifestVersion!==1||!safePath(manifest.snapshot)||!Array.isArray(manifest.sources)||!manifest.sources.length||manifest.sources.length>50)throw Error("Invalid database manifest");
  const keys=new Set();
  for(const entry of manifest.sources){
   if(!entry||!safePath(entry.path)||!Array.isArray(entry.sections)||!entry.sections.length)throw Error("Invalid data source");
   for(const key of entry.sections){if(!safeKey(key)||keys.has(key))throw Error("Duplicate or invalid database section");keys.add(key);}
  }
  for(const key of required)if(!keys.has(key))throw Error("Missing required database section: "+key);
  // Load every registered source exactly once, even if it supplies several sections.
  const loaded=await Promise.all(manifest.sources.map(async entry=>({entry,data:await read(entry.path)})));
  const state=Object.create(null);
  for(const {entry,data} of loaded)for(const key of entry.sections){if(!own(data,key))throw Error("Missing section "+key+" in "+entry.path);state[key]=data[key];}
  // The linked/exported database remains the authoritative complete simulation snapshot.
  // This makes separately registered module files usable as defaults, while a saved
  // snapshot overrides any section it already contains. Newly registered sections survive.
  const snapshot=await read(manifest.snapshot);
  for(const key of Object.keys(snapshot)){if(!safeKey(key))throw Error("Invalid snapshot section");state[key]=snapshot[key];}
  return state;
 }
 return {loadManifest};
})();