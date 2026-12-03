(function(){'use strict';
const $=id=>document.getElementById(id),backdrop=$('spotlightBackdrop'),input=$('spotlightInput'),results=$('spotlightResults'),filters=$('spotlightFilters');
// Retira o visualizador do container do Spotlight para que position:fixed use a viewport inteira.
const termViewer=document.getElementById('spotlightTermModal');if(termViewer&&termViewer.parentElement!==document.body)document.body.appendChild(termViewer);
let status='',selected=0,visible=[];
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function getLinkedTerm(item){const docs=Array.isArray(termosData)?termosData:[],keys=[item.sn,item.imei1,item.imei2].filter(Boolean).map(norm);return docs.find(doc=>{const ds=[doc.sn,doc.imei1,doc.imei2].filter(Boolean).map(norm);return keys.some(k=>ds.includes(k));})||null;}
function renderTermModal(doc){
 const modal=$('spotlightTermModal'),body=$('spotlightTermModalBody');
 const params=new URLSearchParams({previewOnly:'1',fTicket:doc.ticket||'',fNome:doc.nome||'',fMatricula:doc.matricula||'',fCC:doc.cc||'',fLocalidade:doc.local||'',fModelo:doc.marcaModelo||'',fImei:doc.imei1||'',fImei2:doc.imei2||'',fSerie:doc.sn||'',fChip:doc.chip||'',fTecnico:doc.nomeTecnico||'',fModeloTermo:doc.modeloTermo||'A56'});
 body.innerHTML='';
 const frame=document.createElement('iframe');
 frame.className='spotlight-term-document-frame';
 frame.title='Visualização do termo de entrega';
 frame.src='geradordetermoprojetov1.html?'+params.toString();
 body.append(frame);
 modal.hidden=false;
}
function renderDevices(){
 const q=input.value.trim(),items=Array.isArray(stockData)?stockData:[];
 const counts={'':items.length,'Disponível':items.filter(x=>x.status==='Disponível').length,'Enviado':items.filter(x=>x.status==='Enviado').length,'Entregue':items.filter(x=>x.status==='Entregue').length,'Devolvido':items.filter(x=>x.status==='Devolvido').length};
 filters.querySelectorAll('button[data-status]').forEach(b=>{const key=b.dataset.status,label=key||'Tudo';b.textContent=label+' ('+(counts[key]??0)+')';});
 const matched=items.filter(item=>(['modelo','imei1','imei2','sn','localidade'].some(k=>norm(item[k]).includes(norm(q))))&&(!status||item.status===status));
 visible=matched.slice(0,30);
 $('spotlightResultCount').textContent=matched.length>30?'Exibindo 30 de '+matched.length+' aparelhos':matched.length+' aparelhos';
 $('spotlightTitle').textContent=q?'Resultados da busca':'Sugestões do inventário';
 results.innerHTML='';
 if(!matched.length){results.innerHTML='<div class="spotlight-empty">Nenhum aparelho encontrado.</div>';return;}
 visible.forEach((item,i)=>{
  const s=String(item.status||'').trim()||'Sem status',term=getLinkedTerm(item),row=document.createElement('div');
  row.className='spotlight-result-row'+(i===selected?' selected':'');
  const b=document.createElement('button');b.type='button';b.className='spotlight-result';
  const employee=term||item.entrega||{},employeeName=employee.nome||employee.nome_colaborador||'',employeeMatricula=employee.matricula||'',employeeCC=employee.cc||employee.centro_custo||'';
  b.title=employeeName?('Colaborador vinculado: '+employeeName+' · Matrícula: '+(employeeMatricula||'—')+' · Centro de custo: '+(employeeCC||'—')):'Nenhum colaborador vinculado identificado';
  const ico=document.createElement('span');ico.className='spotlight-result-icon spotlight-device-thumb';ico.setAttribute('aria-hidden','true');
  ico.innerHTML='<svg viewBox="0 0 40 52" role="presentation"><rect x="7" y="1.5" width="26" height="49" rx="5.5" fill="currentColor" opacity=".16"/><rect x="9.5" y="4" width="21" height="44" rx="3.5" fill="#ffffff" stroke="currentColor" stroke-width="1.5"/><rect x="12" y="8" width="16" height="33" rx="1.5" fill="currentColor" opacity=".12"/><circle cx="20" cy="44.5" r="1.2" fill="currentColor"/></svg>';
  const main=document.createElement('span');main.className='spotlight-result-main';
  const title=document.createElement('strong');title.textContent=item.modelo||'Aparelho sem modelo';
  const sub=document.createElement('small');sub.textContent=(item.localidade||'Sem localidade')+' · IMEI: '+(item.imei1||item.imei2||'—')+' · SN: '+(item.sn||'—');
  main.append(title,sub);
  const badge=document.createElement('span');
  const statusClass=({'Disponível':'is-available','Enviado':'is-sent','Entregue':'is-delivered','Devolvido':'is-returned'})[s]||'is-unknown';
  badge.className='spotlight-result-status '+statusClass;badge.textContent=s;
  b.append(ico,main,badge);b.addEventListener('click',()=>openResult(item));row.append(b);
  if(term){const d=document.createElement('button');d.type='button';d.className='spotlight-term-icon-button';d.title='Visualizar documento do histórico';d.setAttribute('aria-label','Visualizar termo de entrega');d.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><path d="M14 2v6h6M8 13h8M8 17h8"></path></svg>';d.addEventListener('click',e=>{e.stopPropagation();renderTermModal(term);});row.append(d);}
  results.append(row);
 });
}
function openResult(item){backdrop.hidden=true;switchView('estoque');const search=$('inputSearchStock');if(search){search.value=String(item.imei1||item.imei2||item.sn||item.modelo||'');search.dispatchEvent(new Event('input',{bubbles:true}));}}
function render(){renderDevices();}
window.openSpotlight=function(){backdrop.hidden=false;status='';selected=0;input.value='';filters.querySelectorAll('button').forEach(b=>b.classList.toggle('active',!b.dataset.status));$('spotlightTermModal').hidden=true;render();setTimeout(()=>input.focus(),30);};
$('spotlightClose').addEventListener('click',()=>backdrop.hidden=true);backdrop.addEventListener('click',e=>{if(e.target===backdrop)backdrop.hidden=true;});$('spotlightTermModalClose').addEventListener('click',()=>$('spotlightTermModal').hidden=true);$('spotlightTermModalBack').addEventListener('click',()=>$('spotlightTermModal').hidden=true);$('spotlightTermModal').addEventListener('click',e=>{if(e.target===$('spotlightTermModal'))$('spotlightTermModal').hidden=true;});input.addEventListener('input',()=>{selected=0;render();});filters.addEventListener('click',e=>{const b=e.target.closest('button[data-status]');if(!b)return;status=b.dataset.status;filters.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));render();});input.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();selected=Math.min(selected+1,visible.length-1);render();}if(e.key==='ArrowUp'){e.preventDefault();selected=Math.max(0,selected-1);render();}if(e.key==='Enter'&&visible[selected])openResult(visible[selected]);});$('spotlightGoStock').addEventListener('click',()=>{backdrop.hidden=true;switchView('estoque');setTimeout(()=>$('inputSearchStock').focus(),100);});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('spotlightTermModal').hidden){$('spotlightTermModal').hidden=true;return;}if(e.key==='Escape'&&!backdrop.hidden)backdrop.hidden=true;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();window.openSpotlight();}});
const loggedUser=sessionStorage.getItem('inventario_user')||'admin';const pop=$('profilePopover');
function updateProfile(){const label=loggedUser;const initial=label.trim().charAt(0).toUpperCase()||'U';['sidebarProfileName','popoverProfileName','profileLoginUser'].forEach(id=>{if($(id))$(id).textContent=label;});['sidebarProfileAvatar','mobileProfileAvatar','popoverProfileAvatar'].forEach(id=>{if($(id))$(id).textContent=initial;});}
function toggle(anchor){const opening=pop.hidden;pop.hidden=!opening;if(opening){const r=anchor.getBoundingClientRect();pop.style.top=Math.max(12,Math.min(r.bottom+8,innerHeight-310))+'px';pop.style.left=innerWidth<=900?'auto':Math.max(12,Math.min(r.left,innerWidth-305))+'px';pop.style.right=innerWidth<=900?'12px':'auto';}}
$('sidebarProfileTrigger').addEventListener('click',e=>toggle(e.currentTarget));$('mobileProfileTrigger').addEventListener('click',e=>toggle(e.currentTarget));
const logoutButton=$('profileLogoutButton');
if(logoutButton)logoutButton.addEventListener('click',()=>{pop.hidden=true;if(typeof window.inventorySignOut==='function')window.inventorySignOut();else location.replace('/?login');});
document.addEventListener('click',e=>{if(!pop.hidden&&!e.target.closest('#profilePopover,#sidebarProfileTrigger,#mobileProfileTrigger'))pop.hidden=true;});updateProfile();

})();