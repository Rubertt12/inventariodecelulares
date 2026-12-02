/* Auditoria local do inventário — histórico append-only em movimentacoes.json. */
(function () {
  'use strict';
  const LOG_FILE = 'movimentacoes.json';
  let auditLogs = [];
  let previousStockSnapshot = [];
  let initialized = false;

  const clone = value => JSON.parse(JSON.stringify(value ?? null));
  const norm = value => String(value ?? '').trim();
  const getActor = () => {
    const el = document.getElementById('profileLoginUser');
    return norm(el?.textContent) || norm(localStorage.getItem('inventario_user')) || 'Usuário não identificado';
  };
  const getItemLabel = item => [item?.modelo || 'Aparelho', item?.sn ? 'SN ' + item.sn : '', item?.imei1 ? 'IMEI ' + item.imei1 : ''].filter(Boolean).join(' · ');
  const safeText = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  async function writeLogs() {
    if (typeof dirHandle === 'undefined' || !dirHandle) {
      throw new Error('A pasta de dados não está conectada nesta sessão.');
    }
    const permission = await dirHandle.queryPermission?.({ mode: 'readwrite' });
    if (permission && permission !== 'granted') {
      throw new Error('Permissão de gravação não concedida (' + permission + '). Desconecte e vincule a pasta novamente.');
    }
    const handle = await dirHandle.getFileHandle(LOG_FILE, { create: true });
    const writable = await handle.createWritable();
    try {
      await writable.write(JSON.stringify(auditLogs, null, 2));
    } catch (error) {
      try { await writable.abort?.(); } catch (_) {}
      throw error;
    }
    await writable.close();
  }

  function migrateExistingStockToAudit() {
    const stock = Array.isArray(stockData) ? stockData : [];
    const known = new Set(auditLogs.map(log => [
      String(log.itemId ?? ''),
      String(log.tipo || ''),
      String(log.data || ''),
      String(log.colaborador || log.aparelho || '')
    ].join('|')));
    const migrated = [];
    const add = (item, tipo, descricao, date, details = {}) => {
      const timestamp = date ? new Date(date).toISOString() : '';
      const collaborator = details.colaborador || '';
      const key = [String(item.id ?? ''), tipo, timestamp, collaborator || getItemLabel(item)].join('|');
      if (known.has(key)) return;
      known.add(key);
      migrated.push({
        id: 'legacy-' + (item.id ?? 'sem-id') + '-' + tipo.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + migrated.length,
        data: timestamp,
        usuario: details.usuario || 'Histórico anterior à auditoria',
        tipo,
        descricao,
        statusAnterior: details.statusAnterior || '',
        statusAtual: details.statusAtual || item.status || '',
        aparelho: getItemLabel(item),
        itemId: item.id ?? null,
        modelo: item.modelo || '',
        sn: item.sn || '',
        imei1: item.imei1 || '',
        imei2: item.imei2 || '',
        colaborador: collaborator,
        matricula: details.matricula || '',
        centroCusto: details.centroCusto || '',
        ticket: details.ticket || ''
      });
    };

    stock.forEach(item => {
      add(item, 'Cadastro', 'Aparelho já existente no inventário (registro recuperado)', item.dataEntrada || null, { statusAtual: item.status || 'Disponível' });

      (Array.isArray(item.history) ? item.history : []).forEach(delivery => {
        const who = delivery.nome || delivery.nome_colaborador || '';
        add(item, 'Entrega', 'Entrega anterior recuperada do histórico do aparelho' + (who ? ' para ' + who : ''), delivery.dataEntrega || delivery.data || null, {
          colaborador: who,
          matricula: delivery.matricula || '',
          centroCusto: delivery.cc || delivery.centro_custo || '',
          ticket: delivery.ticket || '',
          statusAnterior: 'Disponível',
          statusAtual: 'Entregue'
        });
        if (delivery.dataDevolucao || delivery.data_devolucao) {
          add(item, 'Devolução', 'Devolução anterior recuperada do histórico do aparelho', delivery.dataDevolucao || delivery.data_devolucao, {
            colaborador: who,
            matricula: delivery.matricula || '',
            centroCusto: delivery.cc || delivery.centro_custo || '',
            ticket: delivery.ticket || '',
            statusAnterior: 'Entregue',
            statusAtual: 'Devolvido'
          });
        }
      });

      if (item.dataEnvio) add(item, 'Envio', 'Envio recuperado dos dados atuais do aparelho', item.dataEnvio, { statusAnterior: 'Disponível', statusAtual: 'Enviado' });
      if (item.dataDevolucao) add(item, 'Devolução', 'Devolução recuperada dos dados atuais do aparelho', item.dataDevolucao, { statusAnterior: 'Entregue', statusAtual: 'Devolvido' });
      if (item.status === 'Entregue' && item.entrega) {
        const delivery = item.entrega;
        add(item, 'Entrega', 'Entrega atual recuperada dos dados do aparelho' + (delivery.nome ? ' para ' + delivery.nome : ''), delivery.dataEntrega || null, {
          colaborador: delivery.nome || '',
          matricula: delivery.matricula || '',
          centroCusto: delivery.cc || '',
          ticket: delivery.ticket || '',
          usuario: delivery.nomeTecnico || '',
          statusAnterior: 'Disponível',
          statusAtual: 'Entregue'
        });
      }
    });

    if (migrated.length) {
      auditLogs = migrated.concat(auditLogs);
      return writeLogs().then(() => migrated.length).catch(error => {
        auditLogs = auditLogs.slice(migrated.length);
        console.error('Falha ao migrar histórico existente para movimentacoes.json:', error);
        throw error;
      });
    }
    return Promise.resolve(0);
  }

  window.loadAuditLogs = async function () {
    auditLogs = [];
    if (typeof dirHandle !== 'undefined' && dirHandle) {
      try {
        const handle = await dirHandle.getFileHandle(LOG_FILE, { create: true });
        const file = await handle.getFile();
        const raw = await file.text();
        if (raw.trim()) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) auditLogs = parsed.filter(entry => entry && typeof entry === 'object');
        }
      } catch (error) {
        console.error('Falha ao carregar movimentacoes.json:', error);
        if (typeof showCustomAlert === 'function') showCustomAlert('Não foi possível ler o arquivo de auditoria. O estoque foi preservado.', 'warning');
      }
    }
    try {
      const migratedCount = await migrateExistingStockToAudit();
      if (migratedCount && typeof showCustomAlert === 'function') {
        showCustomAlert(migratedCount + ' registros anteriores recuperados para o relatório de movimentações.', 'success');
      }
    } catch (error) {
      console.error('Falha ao salvar a migração do histórico:', error);
      const reason = [error?.name, error?.message].filter(Boolean).join(': ') || 'erro desconhecido';
      if (typeof showCustomAlert === 'function') showCustomAlert('O histórico foi identificado, mas não pôde ser salvo em movimentacoes.json. Detalhe técnico: ' + reason, 'error');
    }
    previousStockSnapshot = clone(Array.isArray(stockData) ? stockData : []);
    initialized = true;
    renderAuditLogs();
  };

  window.auditStockSave = async function (currentStock) {
    const current = clone(Array.isArray(currentStock) ? currentStock : []);
    if (!initialized) {
      previousStockSnapshot = current;
      initialized = true;
      return;
    }
    const before = new Map(previousStockSnapshot.map(item => [String(item.id), item]));
    const after = new Map(current.map(item => [String(item.id), item]));
    const changes = [];
    const now = new Date().toISOString();
    const actor = getActor();

    for (const [id, item] of after) {
      const old = before.get(id);
      if (!old) {
        changes.push({ tipo: 'Cadastro', descricao: 'Aparelho incluído no inventário', anterior: null, atual: item.status || 'Disponível', item });
        continue;
      }
      if ((old.status || '') !== (item.status || '')) {
        const type = old.status === 'Entregue' && item.status === 'Disponível' ? 'Reversão de entrega' : item.status === 'Enviado' ? 'Envio' : item.status === 'Entregue' ? 'Entrega' : item.status === 'Devolvido' ? 'Devolução' : 'Alteração de status';
        changes.push({ tipo: type, descricao: 'Status alterado de ' + (old.status || '—') + ' para ' + (item.status || '—'), anterior: old.status || '', atual: item.status || '', item });
      }
      const ignored = new Set(['status', 'dataEnvio', 'dataDevolucao', 'entrega', 'history']);
      const fields = [...new Set([...Object.keys(old), ...Object.keys(item)])].filter(key => !ignored.has(key) && JSON.stringify(old[key]) !== JSON.stringify(item[key]));
      if (fields.length) changes.push({ tipo: 'Edição', descricao: 'Campos alterados: ' + fields.join(', '), anterior: old.status || '', atual: item.status || '', item });
      if (JSON.stringify(old.entrega || {}) !== JSON.stringify(item.entrega || {}) && item.status === 'Entregue') {
        changes.push({ tipo: 'Entrega', descricao: 'Dados de entrega/colaborador atualizados', anterior: old.status || '', atual: item.status || '', item });
      }
    }
    for (const [id, item] of before) {
      if (!after.has(id)) changes.push({ tipo: 'Exclusão', descricao: 'Aparelho removido do estoque', anterior: item.status || '', atual: 'Removido', item });
    }

    let auditPersisted = true;
    if (changes.length) {
      const entries = changes.map(change => ({
        id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
        data: now,
        usuario: actor,
        tipo: change.tipo,
        descricao: change.descricao,
        statusAnterior: change.anterior,
        statusAtual: change.atual,
        aparelho: getItemLabel(change.item),
        itemId: change.item?.id ?? null,
        modelo: change.item?.modelo || '',
        sn: change.item?.sn || '',
        imei1: change.item?.imei1 || '',
        imei2: change.item?.imei2 || '',
        colaborador: change.item?.entrega?.nome || '',
        matricula: change.item?.entrega?.matricula || '',
        centroCusto: change.item?.entrega?.cc || '',
        ticket: change.item?.entrega?.ticket || ''
      }));
      auditLogs = entries.concat(auditLogs);
      try {
        await writeLogs();
      } catch (error) {
        auditLogs = auditLogs.slice(entries.length);
        auditPersisted = false;
        console.error('Não foi possível persistir a auditoria; a próxima gravação tentará novamente:', error);
      }
    }
    // Só avança a referência depois de persistir o histórico. Se falhar,
    // a próxima gravação tentará registrar novamente as alterações pendentes.
    if (auditPersisted) previousStockSnapshot = current;
    renderAuditLogs();
  };

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportAudit() {
    const rows = auditLogs.map(log => ({
      Data: log.data ? new Date(log.data).toLocaleString('pt-BR') : '',
      Usuário: log.usuario || '',
      Operação: log.tipo || '',
      Descrição: log.descricao || '',
      Aparelho: log.aparelho || '',
      Modelo: log.modelo || '',
      SN: log.sn || '',
      IMEI1: log.imei1 || '',
      IMEI2: log.imei2 || '',
      Status_anterior: log.statusAnterior || '',
      Status_atual: log.statusAtual || ''
    }));
    if (window.XLSX) {
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Movimentações');
      XLSX.writeFile(book, 'relatorio_movimentacoes.xlsx');
    } else {
      const headers = Object.keys(rows[0] || {Data:'',Usuário:'',Operação:'',Descrição:'',Aparelho:'',Modelo:'',SN:'',IMEI1:'',IMEI2:'',Status_anterior:'',Status_atual:''});
      const csv = '\ufeff' + [headers, ...rows.map(row => headers.map(key => row[key] ?? ''))].map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(';')).join('\r\n');
      downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'relatorio_movimentacoes.csv');
    }
  }

  function renderRecentActivity() {
    const list = document.getElementById('recentActivityList');
    if (!list) return;
    const recent = auditLogs.slice(0, 6);
    list.innerHTML = recent.length ? recent.map(log => {
      const date = log.data ? new Date(log.data).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
      return '<li class="recent-activity-item"><div class="activity-icon">' + safeText(log.tipo || 'Atividade') + '</div><div class="activity-details"><p>' + safeText(log.descricao || log.tipo || 'Movimentação registrada') + '</p><small>' + safeText(log.aparelho || 'Aparelho') + (log.ticket ? ' · Ticket ' + safeText(log.ticket) : '') + '</small></div><span class="activity-time">' + safeText(date) + '</span></li>';
    }).join('') : '<li class="activity-placeholder"><p>Nenhuma atividade recente para exibir.</p></li>';
  }

  function renderAuditLogs() {
    renderRecentActivity();
    const body = document.getElementById('auditTableBody');
    const count = document.getElementById('auditCount');
    if (!body) return;
    const search = norm(document.getElementById('auditSearch')?.value).toLocaleLowerCase('pt-BR');
    const type = document.getElementById('auditType')?.value || '';
    const filtered = auditLogs.filter(log => (!type || log.tipo === type) &&
      (!search || [log.usuario, log.tipo, log.descricao, log.aparelho, log.modelo, log.sn, log.imei1, log.imei2].join(' ').toLocaleLowerCase('pt-BR').includes(search)));
    if (count) count.textContent = filtered.length + ' movimentação(ões)';
    body.innerHTML = filtered.length ? filtered.map(log => '<tr><td>' + safeText(log.data ? new Date(log.data).toLocaleString('pt-BR') : '—') + '</td><td>' + safeText(log.usuario || '—') + '</td><td><span class="user-badge">' + safeText(log.tipo || '—') + '</span></td><td>' + safeText(log.descricao || '—') + '</td><td>' + safeText(log.aparelho || '—') + '</td></tr>').join('') : '<tr><td colspan="5" style="text-align:center;padding:24px">Nenhuma movimentação encontrada.</td></tr>';
  }

  function setupAuditView() {
    const menu = document.querySelector('.sidebar-menu');
    const main = document.querySelector('.main-content');
    if (!menu || !main || document.getElementById('menu-auditoria')) return;
    const menuItem = document.createElement('li');
    menuItem.className = 'menu-item';
    menuItem.id = 'menu-auditoria';
    menuItem.innerHTML = '<span aria-hidden="true">↻</span><span class="menu-item-text">Movimentações</span>';
    menuItem.addEventListener('click', () => {
      document.querySelectorAll('.view-section').forEach(view => view.classList.remove('active'));
      document.querySelectorAll('.menu-item').forEach(item => item.classList.remove('active'));
      document.getElementById('view-auditoria').classList.add('active');
      menuItem.classList.add('active');
      renderAuditLogs();
      document.body.classList.remove('mobile-menu-open');
    });
    const divider = menu.querySelector('.menu-divider');
    menu.insertBefore(menuItem, divider || null);
    const view = document.createElement('section');
    view.id = 'view-auditoria';
    view.className = 'view-section';
    view.innerHTML = '<div class="dashboard-header"><h1 class="dashboard-title">Histórico de movimentações</h1><p class="dashboard-subtitle">Registro de inclusões, edições, envios, entregas, devoluções e exclusões.</p></div><div class="card card-flex"><div style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap"><strong id="auditCount">0 movimentações</strong><button class="btn btn-secondary btn-sm" id="btnExportAudit">Baixar relatório Excel</button></div><div style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0"><input class="input-field" id="auditSearch" placeholder="Buscar usuário, aparelho, SN ou IMEI..." style="flex:1;min-width:220px"><select class="input-field" id="auditType" style="max-width:220px"><option value="">Todas as operações</option><option>Cadastro</option><option>Edição</option><option>Envio</option><option>Entrega</option><option>Devolução</option><option>Alteração de status</option><option>Reversão de entrega</option><option>Exclusão</option></select></div><div style="overflow:auto"><table class="data-table" style="width:100%;min-width:720px"><thead><tr><th>Data/hora</th><th>Usuário</th><th>Operação</th><th>Descrição</th><th>Aparelho</th></tr></thead><tbody id="auditTableBody"><tr><td colspan="5">Conecte a pasta do inventário para carregar o histórico.</td></tr></tbody></table></div></div>';
    main.appendChild(view);
    document.getElementById('btnExportAudit').addEventListener('click', exportAudit);
    document.getElementById('auditSearch').addEventListener('input', renderAuditLogs);
    document.getElementById('auditType').addEventListener('change', renderAuditLogs);
  }

  function exportStockReport() {
    const rows = (typeof stockData !== 'undefined' ? stockData : []).map(item => ({
      Modelo: item.modelo || '', Localidade: item.localidade || '', IMEI1: item.imei1 || '',
      IMEI2: item.imei2 || '', SN: item.sn || '', Status: item.status || '',
      Data_entrada: item.dataEntrada || '', Data_envio: item.dataEnvio || '',
      Data_devolucao: item.dataDevolucao || '', Colaborador: item.entrega?.nome || '',
      Matricula: item.entrega?.matricula || '', Centro_de_custo: item.entrega?.cc || '',
      Ticket: item.entrega?.ticket || ''
    }));
    if (window.XLSX) {
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Estoque completo');
      XLSX.writeFile(book, 'relatorio_estoque_completo.xlsx');
    } else {
      const headers = Object.keys(rows[0] || {Modelo:'',Localidade:'',IMEI1:'',IMEI2:'',SN:'',Status:'',Data_entrada:'',Data_envio:'',Data_devolucao:'',Colaborador:'',Matricula:'',Centro_de_custo:'',Ticket:''});
      const csv = '\ufeff' + [headers, ...rows.map(row => headers.map(key => row[key] ?? ''))].map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(';')).join('\r\n');
      downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'relatorio_estoque_completo.csv');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupAuditView();
    document.getElementById('btnExportStockExcel')?.addEventListener('click', exportStockReport);
  });
  // Scripts atuais são carregados no fim do body; DOMContentLoaded pode não ter ocorrido ainda.
  if (document.readyState !== 'loading') setupAuditView();
})();
