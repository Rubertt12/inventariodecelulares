/* Autenticação e gerenciamento de contas — Supabase Auth */
(function(){
'use strict';
const SUPABASE_URL="https://ozyvhtbtipuhrfcficgk.supabase.co";
const SUPABASE_KEY="sb_publishable_sNMUeGM83wSVIGhelMzPqw_JFv6zBAD";
const FUNCTION_URL=SUPABASE_URL+'/functions/v1/account-manager';
const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
window.inventorySupabase=client;
window.inventoryAccountApi=async function(action,payload={}){
 const {data:{session}}=await client.auth.getSession();
 const headers={'Content-Type':'application/json','apikey':SUPABASE_KEY};
 if(session?.access_token)headers.Authorization='Bearer '+session.access_token;
 const response=await fetch(FUNCTION_URL,{method:'POST',headers,body:JSON.stringify({action,...payload})});
 const result=await response.json();
 if(!response.ok)throw new Error(result.error||'Não foi possível concluir a operação.');
 return result;
};
window.inventoryAuthReady=(async()=>{
 const {data:{session}}=await client.auth.getSession();
 if(!session)return null;
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user)return null;
 if(user.app_metadata?.must_change_password){location.replace('/?forcePassword=1');return null;}
 sessionStorage.setItem('inventario_auth',user.app_metadata?.role==='admin'?'admin':'user');
 sessionStorage.setItem('inventario_user',user.user_metadata?.name||user.email||'Usuário');
 window.inventoryCurrentUser=user;
 return user;
})();
window.inventorySignOut=async()=>{await client.auth.signOut();sessionStorage.removeItem('inventario_auth');sessionStorage.removeItem('inventario_user');location.replace('/?login');};
})();