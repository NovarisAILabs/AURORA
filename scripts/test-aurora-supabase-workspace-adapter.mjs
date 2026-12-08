import assert from "node:assert/strict";
import { createAuroraSupabaseWorkspaceAdapter } from "../src/core/aurora-supabase-workspace-adapter.js";
const calls=[];
let token="valid-user-token";
let rows=[];
const fetchImpl=async (url,init={})=>{
 calls.push({url,init});
 if(init.method==="GET") return new Response(JSON.stringify(rows),{status:200});
 if(init.method==="POST"){const body=JSON.parse(init.body);rows=[{workspace_key:body.workspace_key,snapshot:body.snapshot,revision:body.revision,updated_at:body.updated_at}];return new Response(null,{status:204});}
 if(init.method==="DELETE"){rows=[];return new Response(null,{status:204});}
 return new Response("no",{status:405});
};
const adapter=createAuroraSupabaseWorkspaceAdapter({url:"https://example.supabase.co",anonKey:"public-anon",getAccessToken:async()=>token,fetchImpl});
assert.equal(adapter.isConfigured(),true);
await assert.rejects(adapter.get("other","main"),/kind must be user or admin/);
await assert.rejects(adapter.get("user","../private"),/key is invalid/);
const saved=await adapter.save("user","main",{projects:[{id:"p1"}]});
assert.deepEqual(saved,{saved:true,workspaceKey:"main",revision:1});
assert.match(calls.at(-1).url,/aurora_user_workspaces/);
assert.equal(JSON.parse(calls.at(-1).init.body).user_id,undefined,"client cannot choose the workspace owner");
const loaded=await adapter.get("user","main");
assert.equal(loaded.snapshot.projects[0].id,"p1");
await assert.rejects(adapter.save("user","main",{projects:[]},4),e=>e.code==="WORKSPACE_REVISION_CONFLICT");
await adapter.save("admin","ops",{settings:{mode:"restricted"}});
assert.match(calls.at(-1).url,/aurora_admin_workspaces/);
assert.equal(calls.at(-1).init.headers.Authorization,"Bearer valid-user-token");
await adapter.remove("user","main");
assert.equal(rows.length,0);
token="";
await assert.rejects(adapter.list("user"),/Sign in/);
const missing=createAuroraSupabaseWorkspaceAdapter();
await assert.rejects(missing.list(),/not configured/);
console.log("AURORA user/admin cloud workspace adapter contracts passed.");
