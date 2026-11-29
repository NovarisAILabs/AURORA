/**
 * Account-scoped cloud persistence for Universal Environment Engine records.
 * Supabase RLS derives the owner from auth.uid(); the client cannot choose a user_id.
 * Never use the service-role key in the app.
 */
function createAuroraSupabaseEnvironmentAdapter(options={}) {
 const base=String(options.url||"").trim().replace(/\/$/,"").replace(/\/(?:rest\/v1|auth\/v1)$/i,"");
 const anon=String(options.anonKey||"").trim(), getToken=options.getAccessToken, fetcher=options.fetchImpl||globalThis.fetch;
 const configured=Boolean(base&&anon&&typeof getToken==="function"&&typeof fetcher==="function");
 async function request(path,init={}) {
  if(!configured)throw new Error("Environment cloud storage is not configured.");
  const token=await getToken();if(typeof token!=="string"||!token.trim())throw new Error("Sign in to sync environments across devices.");
  const response=await fetcher(base+path,{...init,headers:{apikey:anon,Authorization:"Bearer "+token,"Content-Type":"application/json",...(init.headers||{})}});
  if(!response.ok){const detail=await response.text().catch(()=>"");throw new Error("Environment cloud sync failed ("+response.status+"). "+detail.slice(0,220));}
  if(response.status===204)return null;const body=await response.text();return body?JSON.parse(body):null;
 }
 return Object.freeze({
  isConfigured:()=>configured,
  async hasSession(){try{return Boolean(await getToken());}catch{return false;}},
  async list(){const rows=await request("/rest/v1/aurora_environment_records?select=id,record_type,payload,updated_at&order=updated_at.asc",{method:"GET"});if(!Array.isArray(rows))throw new Error("Environment cloud data has an invalid response.");return rows;},
  async upsert(record){if(!record||typeof record.id!=="string"||!record.id||typeof record.recordType!=="string"||!record.payload||typeof record.payload!=="object")throw new Error("A valid environment record is required.");await request("/rest/v1/aurora_environment_records?on_conflict=user_id,id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({id:record.id,record_type:record.recordType,payload:record.payload,updated_at:new Date().toISOString()})});return {saved:true,id:record.id};},
  async remove(id){await request("/rest/v1/aurora_environment_records?id=eq."+encodeURIComponent(String(id)),{method:"DELETE",headers:{Prefer:"return=minimal"}});return {removed:true,id:String(id)};}
 });
}
export {createAuroraSupabaseEnvironmentAdapter};
