const DB_NAME="aurora-image-library", STORE="images", DB_VERSION=1;
function openDb(){
 if(typeof indexedDB==="undefined")return Promise.reject(new Error("Local image storage is unavailable in this browser."));
 return new Promise((resolve,reject)=>{const request=indexedDB.open(DB_NAME,DB_VERSION);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE)){const store=db.createObjectStore(STORE,{keyPath:"id"});store.createIndex("createdAt","createdAt");}};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("Could not open image library."));});
}
function transact(mode,work){return openDb().then(db=>new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let result;try{result=work(store);}catch(error){db.close();reject(error);return;}tx.oncomplete=()=>{db.close();resolve(result?.result??result);};tx.onerror=()=>{db.close();reject(tx.error||new Error("Image library operation failed."));};tx.onabort=()=>{db.close();reject(tx.error||new Error("Image library operation was cancelled."));};}));}
export async function saveAuroraImage(image){
 if(!image?.data||!["image/png","image/jpeg","image/webp"].includes(image.mimeType))throw new Error("Only PNG, JPEG and WebP images can be saved.");
 const record={id:"img-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8),data:image.data,mimeType:image.mimeType,prompt:String(image.prompt||"").slice(0,1800),provider:String(image.provider||"").slice(0,40),model:String(image.model||"").slice(0,100),operation:image.operation==="edit"?"edit":"generate",createdAt:new Date().toISOString(),bytes:Math.floor(image.data.length*0.75)};
 await transact("readwrite",store=>store.add(record));return {...record,data:undefined};
}
export async function listAuroraImages(limit=100){
 const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readonly"),request=tx.objectStore(STORE).getAll();request.onsuccess=()=>{db.close();resolve((request.result||[]).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,Math.max(1,Math.min(250,limit))).map(({data,...item})=>item));};request.onerror=()=>{db.close();reject(request.error||new Error("Could not load image history."));};});
}
export async function getAuroraImage(id){
 const db=await openDb();return new Promise((resolve,reject)=>{const request=db.transaction(STORE,"readonly").objectStore(STORE).get(id);request.onsuccess=()=>{db.close();resolve(request.result||null);};request.onerror=()=>{db.close();reject(request.error||new Error("Could not open saved image."));};});
}
export async function deleteAuroraImage(id){return transact("readwrite",store=>store.delete(id));}
export async function getAuroraImageStorageSummary(){
 const items=await listAuroraImages(250);return {count:items.length,bytes:items.reduce((sum,item)=>sum+(item.bytes||0),0)};
}

const USAGE_KEY="aurora-image-generation-usage-v1";
export function recordAuroraGeneration(provider){
 try{const today=new Date().toISOString().slice(0,10),current=JSON.parse(localStorage.getItem(USAGE_KEY)||"{}"),entry=current.date===today?current:{date:today,total:0,cloudflare:0,gemini:0};entry.total=(entry.total||0)+1;if(provider==="cloudflare"||provider==="gemini")entry[provider]=(entry[provider]||0)+1;localStorage.setItem(USAGE_KEY,JSON.stringify(entry));return entry;}catch{return {date:new Date().toISOString().slice(0,10),total:null,cloudflare:null,gemini:null};}
}
export function getAuroraGenerationUsage(){
 try{const today=new Date().toISOString().slice(0,10),entry=JSON.parse(localStorage.getItem(USAGE_KEY)||"{}");return entry.date===today?entry:{date:today,total:0,cloudflare:0,gemini:0};}catch{return {date:new Date().toISOString().slice(0,10),total:null,cloudflare:null,gemini:null};}
}
