"use strict";
// Explicit local database file access; never connects to GitHub or transmits records.
const DatabaseFiles=(()=>{
const fileName="database.json",maxBytes=10*1024*1024;
let handle=null,expected=null,generation=0,queue=Promise.resolve(),mode="local",message="",dialog=null;
const labels={en:{database:"Database files",local:"Database: browser only",linked:"Database: linked file",writing:"Database: saving file…",error:"Database: file not saved",seed:"Repository database loaded",download:"Download database.json",import:"Import JSON",link:"Link local database.json",unlink:"Disconnect file",repo:"Load repository database",close:"Close",details:"The master database manifest loads registered repository data files. All product records, counts, pricing, history and drafts are saved together. Browser storage remains a backup. Link a database.json in your local repository to save edits to it automatically during this session. Commit and push separately. Synthetic data only.",unsupported:"Direct file saving is not supported here. Download the JSON and replace database.json in your local repository manually.",replace:"Replace the current simulation with the selected database? Export a backup first if needed.",overwrite:"Link this local database.json and overwrite it with your CURRENT simulation? Future edits will save to this file during this session. Only synthetic data should be committed to the public repository.",bad:"Invalid database file. No existing data was changed.",saved:"Database file saved",disconnected:"File disconnected; browser backup remains.",external:"The linked file changed outside the simulator. Automatic saving stopped to avoid overwriting it.",fail:"Unable to write database file. Browser backup remains; reconnect or download manually.",loaded:"Database imported",fetchFailed:"Repository database unavailable; existing data unchanged.",loading:"Loading database…"},
"zh-Hant":{database:"資料庫檔案",local:"資料庫：僅瀏覽器",linked:"資料庫：已連結檔案",writing:"資料庫：儲存中…",error:"資料庫：檔案未儲存",seed:"已載入儲存庫資料庫",download:"下載 database.json",import:"匯入 JSON",link:"連結本機 database.json",unlink:"中斷檔案連結",repo:"載入儲存庫資料庫",close:"關閉",details:"主資料庫清單會載入所有已註冊的儲存庫資料檔案。貨品資料、盤點、價格、紀錄及草稿一起儲存。瀏覽器儲存作為備份。選擇本機儲存庫中的 database.json，即可在本次工作階段自動儲存變更。請另外提交及推送。僅限模擬資料。",unsupported:"此瀏覽器不支援直接儲存檔案。請下載 JSON，再手動替換本機儲存庫中的 database.json。",replace:"以所選資料庫取代目前模擬資料？如有需要請先匯出備份。",overwrite:"連結本機 database.json，並以目前模擬資料覆寫？本次工作階段後續變更將自動儲存至此檔案。公開儲存庫僅可提交模擬資料。",bad:"資料庫檔案無效，現有資料未變更。",saved:"資料庫檔案已儲存",disconnected:"已中斷連結，瀏覽器備份仍保留。",external:"連結檔案已被外部修改。為避免覆寫，自動儲存已停止。",fail:"無法寫入資料庫檔案，瀏覽器備份仍保留；請重新連結或下載。",loaded:"已匯入資料庫",fetchFailed:"無法載入儲存庫資料庫，現有資料不變。",loading:"載入資料庫中…"}};
Object.assign(labels.en,{recovery:"Download recovery backup",recoveryWarning:"Invalid saved data was isolated. Demo defaults are open. Download the original backup before replacing or resetting.",recoveryAvailable:"Recovery backup available",memory:"Database: browser save failed"});Object.assign(labels["zh-Hant"],{recovery:"下載復原備份",recoveryWarning:"無效的已儲存資料已隔離。已開啟模擬預設值。取代或重設前請下載原始備份。",recoveryAvailable:"有可用的復原備份",memory:"資料庫：瀏覽器儲存失敗"});
const tr=k=>labels[document.documentElement.lang==="en"?"en":"zh-Hant"][k]||k;
const model=inventoryModel;
const payload=state=>JSON.stringify(state,null,2)+"\n";
function paint(){const target=document.getElementById("database-status");if(target){target.textContent=tr(mode)+(model.recoveryPending?" · "+tr("recoveryAvailable"):model.warning?" · "+tr("memory"):"");target.title=model.recoveryPending?tr("recoveryWarning"):message?tr(message):tr(mode);}if(dialog){dialog.querySelector(".db-message").textContent=(model.recoveryPending?tr("recoveryWarning")+" · ":"")+(message?tr(message):tr(mode));dialog.querySelector("[data-db-recovery]").disabled=model.recoveryRaw===null;dialog.querySelector("[data-db-unlink]").disabled=!handle;}}
function setMode(m,msg=""){mode=m;message=msg;paint();}
function invalidate(m="local",msg="disconnected"){generation++;handle=null;expected=null;setMode(m,msg);}
async function parseFile(file){if(file.size>maxBytes)throw Error("Too large");const raw=await file.text(),state=JSON.parse(raw);model.validateSnapshot(state);return {raw,state};}
function changed(){refresh();document.dispatchEvent(new Event("inventorychange"));}
function exportFile(){const a=document.createElement("a");const url=URL.createObjectURL(new Blob([payload(model.exportSnapshot())],{type:"application/json"}));a.href=url;a.download=fileName;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportRecovery(){if(model.recoveryRaw===null)return;const a=document.createElement("a"),url=URL.createObjectURL(new Blob([model.recoveryRaw],{type:"text/plain"}));a.href=url;a.download="database-recovery.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function importFile(){const input=document.createElement("input");input.type="file";input.accept=".json,application/json";input.addEventListener("change",async()=>{try{const file=input.files[0];if(!file)return;const {state}=await parseFile(file);if(!confirm(tr("replace")))return;model.replaceSnapshot(state);changed();if(!handle)setMode("local","loaded");}catch{setMode(handle?"linked":"local","bad");}});input.click();}
function enqueue(state){
 if(!handle)return;const captured=handle,epoch=generation,body=payload(state);
 queue=queue.catch(()=>{}).then(async()=>{
  if(epoch!==generation||captured!==handle)return;setMode("writing");
  try{const actual=await (await captured.getFile()).text();if(epoch!==generation)return;if(actual!==expected){invalidate("error","external");return;}const writer=await captured.createWritable();try{if(epoch!==generation){await writer.abort();return;}await writer.write(body);await writer.close();}catch(e){try{await writer.abort();}catch{}throw e;}if(epoch===generation){expected=body;setMode("linked","saved");}}
  catch{if(epoch===generation)invalidate("error","fail");}
 });
}
async function linkFile(){
 if(typeof window.showOpenFilePicker!=="function"){setMode("local","unsupported");return;}
 if(handle)return;
 try{const [chosen]=await window.showOpenFilePicker({multiple:false,types:[{description:"Simulator database",accept:{"application/json":[".json"]}}]});if(!chosen||chosen.name!==fileName){setMode("local","bad");return;}const {raw}=await parseFile(await chosen.getFile());if(!confirm(tr("overwrite")))return;
 const permission=await chosen.requestPermission({mode:"readwrite"});if(permission!=="granted"){setMode("local","fail");return;}await queue;generation++;handle=chosen;expected=raw;setMode("linked");enqueue(model.exportSnapshot());
 }catch(e){if(e?.name!=="AbortError")setMode("local","fail");}
}
async function repoLoad(automatic=false){
 const revision=model.revisions;
 try{const state=await DatabaseLoader.loadManifest();model.validateSnapshot(state);
 if(automatic&&(model.hasLocalData||model.revisions!==revision||handle))return;
 if(!automatic&&!confirm(tr("replace")))return;
 model.replaceSnapshot(state);changed();if(!handle)setMode("local","seed");
 }catch{if(!automatic)setMode(handle?"linked":"local","fetchFailed");}
}
function open(){if(dialog){dialog.showModal();return;}dialog=document.createElement("dialog");dialog.id="database-dialog";const title=document.createElement("div");title.className="dialogtitle";title.textContent=tr("database");const info=document.createElement("p");info.textContent=tr("details");const status=document.createElement("p");status.className="db-message";status.setAttribute("role","status");const toolbar=document.createElement("div");toolbar.className="toolbar";
 for(const [k,fn] of [["download",exportFile],["recovery",exportRecovery],["import",importFile],["link",linkFile],["unlink",()=>invalidate()],["repo",()=>repoLoad()],["close",()=>dialog.close()]]){const b=document.createElement("button");b.type="button";b.textContent=tr(k);if(k==="unlink")b.dataset.dbUnlink="";if(k==="recovery")b.dataset.dbRecovery="";b.addEventListener("click",fn);toolbar.append(b);}
 dialog.append(title,info,status,toolbar);document.body.append(dialog);dialog.addEventListener("close",()=>{dialog.remove();dialog=null;});paint();dialog.showModal();}
model.subscribe(state=>{enqueue(state);paint();});
document.getElementById("language").addEventListener("change",paint);
paint();if(!model.hasLocalData&&/^https?:$/.test(location.protocol))repoLoad(true);
return {open};
})();