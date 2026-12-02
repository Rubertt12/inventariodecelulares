/* Gerenciamento administrativo de contas de acesso. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notify=(m,t='success')=>typeof showCustomAlert==='function'?showCustomAlert(m,t):alert(m);
let accounts=[];
function mount(){
 const view=$('view-usuarios');if(!view||$('accountManagementPanel'))return;
 const panel=document.createElement('section');panel.id='accountManagementPanel';panel.className='account-management';panel.hidden=true;panel.innerHTML=`
 <header class="account-management-header"><div><span class="users-eyebrow">ACESSO À PLATAFORMA</span><h2>Contas de acesso</h2><p>Crie e gerencie os logins individuais. Somente administradores podem acessar esta área.</p></div><span class="account-admin-badge">Administrador</span></header>
 <form id="accountCreateForm" class="account-create-form"><label>Nome completo<input id="accountNewName" required maxlength="120" placeholder="Nome do usuário"></label><label>E-mail<input id="accountNewEmail" type="email" required placeholder="usuario@empresa.com"></label><button class="btn" type="submit">＋ Cadastrar usuário</button></form>
 <p class="account-management-note">A senha temporária será enviada ao e-mail informado. No primeiro login, o usuário deverá criar uma senha pessoal antes de acessar o sistema.</p>
 <div class="account-list-heading"><strong>Usuários cadastrados</strong><button type="button" id="accountRefresh" class="account-refresh">Atualizar lista</button></div>
 <div class="account-table-wrap"><table class="account-table"><thead><tr><th>Conta</th><th>Perfil</th><th>Último acesso</th><th>Status</th><th>Ações</th></tr></thead><tbody id="accountTableBody"></tbody></table></div>
 <div id="accountEmpty" class="account-empty" hidden>Nenhuma conta adicional cadastrada.</div>`;
 const users=view.querySelector('.users-page');view.insertBefore(panel,users||view.firstChild);
}
async function load(){
 const body=$('accountTableBody');if(!body)return;
 body.innerHTML='<tr><td colspan="5">Carregando contas...</td></tr>';
 try{
  const result=await window.inventoryAccountApi('list');accounts=result.users||[];
  body.innerHTML=accounts.map(u=>{
   const me=window.inventoryCurrentUser?.id===u.id;
   return `<tr data-account-id="${esc(u.id)}"><td><strong>${esc(u.user_metadata?.name||u.email)}</strong><small>${esc(u.email)}</small></td><td><span class="account-role ${u.role==='admin'?'is-admin':''}">${u.role==='admin'?'Administrador':'Usuário'}</span></td><td>${u.last_sign_in_at?new Date(u.last_sign_in_at).toLocaleString('pt-BR'):'Nunca acessou'}</td><td><span class="account-status ${u.disabled?'is-disabled':'is-active'}">${u.disabled?'Bloqueado':'Ativo'}</span></td><td class="account-actions">${me?'<span>Conta atual</span>':`<button type="button" data-account-action="role" title="Alternar perfil">${u.role==='admin'?'Rebaixar':'Tornar admin'}</button><button type="button" data-account-action="toggle">${u.disabled?'Desbloquear':'Bloquear'}</button><button type="button" data-account-action="delete" class="danger">Excluir</button>`}</td></tr>`;
  }).join('');
  $('accountEmpty').hidden=accounts.length>0;
 }catch(e){body.innerHTML='<tr><td colspan="5">'+esc(e.message)+'</td></tr>';}
}
document.addEventListener('DOMContentLoaded',async()=>{
 await window.inventoryAuthReady;
 mount();
 const user=window.inventoryCurrentUser;
 if(!user||user.app_metadata?.role!=='admin')return;
 const panel=$('accountManagementPanel');if(!panel)return;
 panel.hidden=false;
 $('accountCreateForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;
  try{await window.inventoryAccountApi('create',{name:$('accountNewName').value.trim(),email:$('accountNewEmail').value.trim()});$('accountCreateForm').reset();notify('Usuário cadastrado. A senha temporária foi enviada por e-mail.');await load();}
  catch(err){notify(err.message,'error');}finally{button.disabled=false;}
 });
 $('accountRefresh').addEventListener('click',load);
 $('accountTableBody').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-account-action]');if(!b)return;
  const row=b.closest('tr'),id=row.dataset.accountId,u=accounts.find(x=>x.id===id);if(!u)return;
  const action=b.dataset.accountAction;
  try{
   if(action==='delete'){if(!confirm('Excluir definitivamente a conta '+u.email+'?'))return;await window.inventoryAccountApi('delete',{id});}
   if(action==='toggle')await window.inventoryAccountApi(u.disabled?'enable':'disable',{id});
   if(action==='role')await window.inventoryAccountApi('update',{id,role:u.role==='admin'?'user':'admin',name:u.user_metadata?.name||u.email});
   notify('Conta atualizada.');await load();
  }catch(err){notify(err.message,'error');}
 });
 await load();
});
})();
