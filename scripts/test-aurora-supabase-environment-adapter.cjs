const assert=require("node:assert/strict");
(async()=>{
 const {createAuroraSupabaseEnvironmentAdapter}=await import("../src/core/aurora-supabase-environment-adapter.js");
 const calls=[];let token="signed-user-jwt";
 const adapter=createAuroraSupabaseEnvironmentAdapter({url:"https://example.supabase.co",anonKey:"public-anon",getAccessToken:async()=>token,fetchImpl:async(url,init)=>{calls.push({url,init});return init.method==="GET"?new Response("[]",{status:200}):new Response(null,{status:204});}});
 assert.equal(adapter.isConfigured(),true);assert.equal(await adapter.hasSession(),true);
 await adapter.upsert({id:"environment-test",recordType:"environment",payload:{id:"environment-test",name:"Test"}});
 assert.equal(calls[0].init.headers.Authorization,"Bearer signed-user-jwt");
 assert.equal(JSON.parse(calls[0].init.body).user_id,undefined,"Client must never choose an account owner.");
 assert.match(calls[0].url,/aurora_environment_records\?on_conflict=user_id,id/);
 assert.deepEqual(await adapter.list(),[]);
 await adapter.remove("environment-test");
 token=null;await assert.rejects(()=>adapter.list(),/Sign in/);
 const fs=require("node:fs"),sql=fs.readFileSync("supabase/migrations/202611270001_aurora_environment_records.sql","utf8");
 assert.match(sql,/enable row level security/i);assert.match(sql,/auth\.uid\(\) = user_id/i);assert.match(sql,/grant select, insert, update, delete on public\.aurora_environment_records to authenticated/i);
 console.log("AURORA Supabase environment adapter and RLS contract tests passed.");
})().catch(e=>{console.error(e);process.exitCode=1});
