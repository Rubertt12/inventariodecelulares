/* Módulo 4/7 — extraído de app.js. Ordem de carregamento obrigatória. */
// --- TERMOS ---
let isSavingTermo = false;

// Exclusões persistentes do histórico impedem que lotes antigos sejam reaplicados.
const deletedTermHistory = new Map();
const DELETED_TERM_HISTORY_KEY = 'inventario_deleted_term_history_v1';

function getTermHistoryKey(term) {
    const ticket = String(term?.ticket || '').trim().toUpperCase();
    const serial = String(term?.sn || term?.serie || '').trim().toUpperCase();
    const imei = String(term?.imei1 || term?.imei2 || '').trim().toUpperCase();
    return [ticket, serial, imei].join('|');
}

async function saveDeletedTermHistory() {
    const records = Array.from(deletedTermHistory, ([key, deletedAt]) => ({ key, deletedAt }));
    try { localStorage.setItem(DELETED_TERM_HISTORY_KEY, JSON.stringify(records)); } catch (error) {
        console.warn('Não foi possível salvar as exclusões locais do histórico:', error);
    }
    if (!dirHandle) return;
    try {
        const fileHandle = await dirHandle.getFileHandle('termos_excluidos.json', { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(JSON.stringify(records, null, 2));
        await writable.close();
    } catch (error) {
        console.error('Não foi possível salvar termos_excluidos.json:', error);
        throw error;
    }
}

window.loadDeletedTermHistory = async function() {
    deletedTermHistory.clear();
    try {
        const local = JSON.parse(localStorage.getItem(DELETED_TERM_HISTORY_KEY) || '[]');
        if (Array.isArray(local)) local.forEach(entry => {
            if (entry?.key) deletedTermHistory.set(entry.key, entry.deletedAt || '');
        });
    } catch (error) {
        console.warn('Não foi possível ler as exclusões locais do histórico:', error);
    }
    if (dirHandle) {
        try {
            const fileHandle = await dirHandle.getFileHandle('termos_excluidos.json', { create: true });
            const file = await fileHandle.getFile();
            const stored = JSON.parse(await file.text() || '[]');
            if (Array.isArray(stored)) stored.forEach(entry => {
                if (entry?.key) deletedTermHistory.set(entry.key, entry.deletedAt || '');
            });
            await saveDeletedTermHistory();
        } catch (error) {
            console.error('Não foi possível carregar termos_excluidos.json:', error);
        }
    }
};

function getGeneratedTermId(ticket, serial) {
    return `${String(ticket ?? '').trim().toUpperCase()}:${String(serial ?? '').trim().toUpperCase()}`;
}
function renderSelectStockOptions() {
    devicesDataList.innerHTML = ''; // Limpa a datalist
    stockData.forEach(item => {
        // Exibe itens "Disponível" ou "Devolvido" para vinculação
        if (item.status === 'Disponível' || item.status === 'Devolvido' || !item.status) {
            const option = document.createElement('option');
            // O texto visível para o usuário (inclui o status se for devolvido)
            option.value = `[${item.modelo.includes('Galaxy') ? `Galaxy ${item.modelo}` : item.modelo}] SN: ${item.sn || 'Sem S/N'} - Loc: ${item.localidade || appSettings.primaryLocation}`;
            // Armazena o ID do item em um atributo de dados para referência
            option.dataset.id = item.id;
            devicesDataList.appendChild(option);
        }
    });
}

function updateTermoFormForDevice(item) {
    if (item) {
        displayTermoMarcaModelo.value = item.modelo.includes('Galaxy') && !item.modelo.includes('Samsung') ? `Samsung ${item.modelo}` : item.modelo;
        displayTermoImei1.value = item.imei1 || "-";
        displayTermoImei2.value = item.imei2 || "-";
        displayTermoSN.value = item.sn || "-";
        inputTermoLocal.value = item.localidade || appSettings.primaryLocation;

        const modelInfo = phoneModels.find(m => m.name === item.modelo);
        const baseModel = modelInfo ? modelInfo.base : 'A07'; // Padrão para Modelo 1 se não encontrar

        window.setModeloTermo(baseModel);

        // --- NOVO: Lógica para exibir o histórico ---
        if (item.history && item.history.length > 0) {
            termoHistoryList.innerHTML = '<ul>' + item.history.map(h => 
                `<li><strong>${h.nome || 'N/A'}</strong> (Mat: ${h.matricula || 'N/A'}) - Ticket: ${h.ticket || 'N/A'}</li>`
            ).join('') + '</ul>';
            displayTermoHistory.style.display = 'block';
        } else {
            displayTermoHistory.style.display = 'none';
        }

    } else {
        displayTermoMarcaModelo.value = ""; displayTermoImei1.value = ""; displayTermoImei2.value = ""; displayTermoSN.value = ""; inputTermoLocal.value = "";
        // Esconde o histórico se nenhum item for selecionado
        displayTermoHistory.style.display = 'none';
    }
}

selectDeviceStock.addEventListener('change', () => {
    const selectedValue = selectDeviceStock.value;
    let selectedId = null;

    // Encontra a opção na datalist que corresponde ao valor digitado/selecionado
    const option = Array.from(devicesDataList.options).find(opt => opt.value === selectedValue);

    if (option) {
        selectedId = parseFloat(option.dataset.id);
    } else {
        updateTermoFormForDevice(null); // Limpa o formulário se não encontrar correspondência
        return;
    }
    const item = stockData.find(i => i.id === selectedId);    
    updateTermoFormForDevice(item);
});

btnSaveTermo.addEventListener('click', async (event) => {
    event.preventDefault(); // Garante que o botão não recarregue a página.
    if (isSavingTermo) return; // Impede duplo clique enquanto o vínculo está sendo salvo.
    const wasButtonDisabled = btnSaveTermo.disabled;
    isSavingTermo = true;
    btnSaveTermo.disabled = true;
    try {
        const selectedValue = selectDeviceStock.value;
        let selectedId = null;

        const option = Array.from(devicesDataList.options).find(opt => opt.value === selectedValue);
        if (option) {
            selectedId = parseFloat(option.dataset.id);
        }

        if (!selectedId) { showCustomAlert('Selecione um telefone na lista de disponíveis.', 'warning'); return; }
        if (!inputTermoNome.value.trim() || !inputTermoTicket.value.trim()) { showCustomAlert('Preencha o Ticket/Chamado e o Nome do colaborador.', 'warning'); return; }
        
        const nomeTecnico = inputTermoTecnico.value.trim();
        if (!nomeTecnico) {
            showCustomAlert('Por favor, informe o nome do técnico responsável pela entrega.', 'warning');
            return;
        }

        const itemSelected = stockData.find(i => i.id === selectedId);
        if (!itemSelected) {
            showCustomAlert('Erro: O item selecionado não foi encontrado. A operação foi cancelada.', 'error');
            return;
        }
        if (itemSelected.status === 'Entregue' || (itemSelected.entrega && itemSelected.entrega.ticket)) {
            showCustomAlert('Este aparelho já possui um vínculo ativo. Não é possível registrar o mesmo termo novamente.', 'warning');
            return;
        }

        const modeloTermoFinal = inputTermoModelo.value.trim();

        termosData.unshift({
            modeloTermo: modeloTermoFinal || 'A07',
            ticket: inputTermoTicket.value.trim(),
            nome: inputTermoNome.value.trim(),
            matricula: inputTermoMatricula.value.trim(),
            local: inputTermoLocal.value.trim(),
            marcaModelo: displayTermoMarcaModelo.value,
            imei1: displayTermoImei1.value,
            imei2: displayTermoImei2.value,
            sn: displayTermoSN.value,
            chip: inputTermoChip.value.trim(),
            cc: inputTermoCC.value.trim(),
            nomeTecnico: nomeTecnico
        });

        itemSelected.status = 'Entregue';
        // Uma nova entrega manual substitui qualquer decisão anterior de reversão.
        delete itemSelected.geracaoTermoRevertida;
        itemSelected.entrega = {
            nome: inputTermoNome.value.trim(),
            matricula: inputTermoMatricula.value.trim(),
            cc: inputTermoCC.value.trim(),
            localidade: inputTermoLocal.value.trim(),
            ticket: inputTermoTicket.value.trim(),
            nomeTecnico: nomeTecnico,
            dataEntrega: new Date().toISOString()
        };

        if (itemSelected.dataDevolucao) {
            itemSelected.dataDevolucao = null;
        }

        selectedItemIds.delete(selectedId); 

        await saveToTermosTXTFile();
        await saveToTermosCSVFile();
        await saveStockData();
        if (typeof renderUsersView === 'function') renderUsersView();

        clearTermoForm();
        window.dispatchEvent(new CustomEvent('termo:salvo', { detail: { itemId: selectedId } }));
        renderAllUI();
        showCustomAlert('Dispositivo vinculado e marcado como "Entregue" com sucesso!', 'success');
    } catch (error) {
        console.error("Ocorreu um erro ao vincular o termo:", error);
        showCustomAlert(`Falha ao salvar o vínculo. Detalhes do erro: ${error.message}`, 'error');
    } finally {
        isSavingTermo = false;
        btnSaveTermo.disabled = wasButtonDisabled;
    }
});

function exportTermosToCSV(dataToExport, isNewExport = false) {
    if (termosData.length === 0) {
        showCustomAlert('Não há histórico de termos para exportar.', 'warning');
        return;
    }

    const header = "MODELO_TERMO;TICKET;NOME;MATRICULA;LOCAL;MARCA_MODELO;IMEI1;IMEI2;SN;CHIP;CC;TECNICO";
    const rows = dataToExport.map(item => {
        return `${item.modeloTermo || ''};${item.ticket || ''};${item.nome || ''};${item.matricula || ''};${item.local || ''};${item.marcaModelo || ''};="""${item.imei1 || ''}""";="""${item.imei2 || ''}""";="""${item.sn || ''}""";${item.chip || ''};${item.cc || ''};${item.nomeTecnico || ''}`;
    });

    const csvContent = "\ufeff" + header + "\n" + rows.join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `historico_termos_${new Date().toISOString().slice(0,10)}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (isNewExport) {
        // Salva o total atual como a nova contagem de exportados
        localStorage.setItem('lastTermosExportCount', termosData.length.toString());
        showCustomAlert(`${dataToExport.length} novo(s) registro(s) exportado(s) com sucesso!`, 'success');
    } else {
        showCustomAlert(`Histórico completo (${dataToExport.length} registros) exportado com sucesso!`, 'success');
    }
}

function formatReportDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString('pt-BR');
}

function addReportSheet(workbook, name, rows, columnWidths) {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = columnWidths.map(width => ({ wch: width }));
    if (rows.length > 1) {
        sheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: rows[0].length - 1 } }) };
    }
    sheet['!freeze'] = { xSplit: 0, ySplit: 1 };
    XLSX.utils.book_append_sheet(workbook, sheet, name);
}

function exportStockToExcel() {
    if (typeof XLSX === 'undefined') {
        showCustomAlert('Não foi possível carregar o gerador de Excel. Verifique a conexão e tente novamente.', 'error');
        return;
    }
    if (stockData.length === 0) {
        showCustomAlert('Não há dados de estoque para exportar.', 'warning');
        return;
    }

    const workbook = XLSX.utils.book_new();
    const generatedAt = new Date().toLocaleString('pt-BR');
    const statusOrder = ['Disponível', 'Entregue', 'Enviado', 'Devolvido'];
    const summaryRows = [
        ['RELATÓRIO DE ESTOQUE'],
        ['Gerado em', generatedAt],
        ['Total de aparelhos', stockData.length],
        [],
        ['Status', 'Quantidade'],
        ...statusOrder.map(status => [status, stockData.filter(item => item.status === status).length]),
        [],
        ['Localidade atual', 'Quantidade'],
        ...Object.entries(stockData.reduce((totals, item) => {
            const location = item.localidade || appSettings.primaryLocation || 'Não informada';
            totals[location] = (totals[location] || 0) + 1;
            return totals;
        }, {})).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
    ];
    const deviceHeader = ['Modelo', 'IMEI 1', 'IMEI 2', 'Número de Série', 'Status', 'Localidade Atual', 'Data de Entrada', 'Data de Envio', 'Data de Devolução'];
    const deviceRow = item => [item.modelo || '', item.imei1 || '', item.imei2 || '', item.sn || '', item.status || '', item.localidade || appSettings.primaryLocation || '', formatReportDate(item.dataEntrada), formatReportDate(item.dataEnvio), formatReportDate(item.dataDevolucao)];
    const deliveredHeader = [...deviceHeader, 'Colaborador', 'Matrícula', 'Centro de Custo', 'Destino da Entrega', 'Ticket', 'Entregue por', 'Data da Entrega'];
    const deliveredRow = item => {
        const delivery = item.entrega || {};
        return [...deviceRow(item), delivery.nome || '', delivery.matricula || '', delivery.cc || '', delivery.localidade || '', delivery.ticket || '', delivery.nomeTecnico || '', formatReportDate(delivery.dataEntrega)];
    };

    const available = stockData.filter(item => item.status === 'Disponível');
    const delivered = stockData.filter(item => item.status === 'Entregue');
    const historyRows = [['Modelo', 'IMEI 1', 'IMEI 2', 'Número de Série', 'Situação do Vínculo', 'Colaborador', 'Matrícula', 'Centro de Custo', 'Destino da Entrega', 'Ticket', 'Entregue por', 'Data da Entrega']];
    stockData.forEach(item => {
        if (item.status === 'Entregue' && item.entrega) {
            const delivery = item.entrega;
            historyRows.push([item.modelo || '', item.imei1 || '', item.imei2 || '', item.sn || '', 'Atual', delivery.nome || '', delivery.matricula || '', delivery.cc || '', delivery.localidade || '', delivery.ticket || '', delivery.nomeTecnico || '', formatReportDate(delivery.dataEntrega)]);
        }
        (Array.isArray(item.history) ? item.history : []).forEach(delivery => {
            historyRows.push([item.modelo || '', item.imei1 || '', item.imei2 || '', item.sn || '', 'Histórico', delivery.nome || delivery.nome_colaborador || '', delivery.matricula || '', delivery.cc || delivery.centro_custo || '', delivery.localidade || delivery.localidade_entrega || '', delivery.ticket || '', delivery.nomeTecnico || '', formatReportDate(delivery.dataEntrega || delivery.data_entrega)]);
        });
    });

    addReportSheet(workbook, 'Resumo', summaryRows, [28, 20]);
    addReportSheet(workbook, 'Disponíveis', [deviceHeader, ...available.map(deviceRow)], [24, 18, 18, 22, 14, 22, 20, 20, 20]);
    addReportSheet(workbook, 'Entregues', [deliveredHeader, ...delivered.map(deliveredRow)], [24, 18, 18, 22, 14, 22, 20, 20, 20, 28, 16, 18, 24, 18, 24, 20]);
    addReportSheet(workbook, 'Todos', [deliveredHeader, ...stockData.map(deliveredRow)], [24, 18, 18, 22, 14, 22, 20, 20, 20, 28, 16, 18, 24, 18, 24, 20]);
    addReportSheet(workbook, 'Histórico Entregas', historyRows, [24, 18, 18, 22, 18, 28, 16, 18, 24, 18, 24, 20]);

    XLSX.writeFile(workbook, `relatorio_estoque_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showCustomAlert(`Relatório gerado com ${stockData.length} aparelho(s).`, 'success');
}

if (btnExportStockExcel) {
    btnExportStockExcel.addEventListener('click', exportStockToExcel);
}

btnExportTermosHistory.addEventListener('click', () => {
    exportTermosToCSV(termosData, false);
});

btnExportNewTermos.addEventListener('click', () => {
    const lastExportCount = parseInt(localStorage.getItem('lastTermosExportCount') || '0', 10);
    const newCount = termosData.length - lastExportCount;

    if (newCount <= 0) {
        showCustomAlert('Não há novos termos para exportar desde a última vez.', 'warning');
        return;
    }

    // Como novos itens são adicionados no início (unshift), pegamos os 'newCount' primeiros.
    const newTermos = termosData.slice(0, newCount);

    const finalNewTermos = newTermos.filter(item => {
        const identifier = getGeneratedTermId(item.ticket, item.sn);
        return !generatedPdfIds.includes(identifier);
    });

    // CORREÇÃO: Verifica se a lista final não está vazia antes de exportar.
    if (finalNewTermos.length === 0) {
        showCustomAlert('Não há novos termos pendentes de geração de PDF para exportar.', 'warning');
        return;
    }

    // Chama a função de exportação com os novos dados
    exportTermosToCSV(finalNewTermos, true);
});

function renderTermosTable() {
    termosTableBody.innerHTML = '';

    // NOVO: Lógica de filtragem para a tabela de termos
    const searchTerm = normalizeText(inputSearchTermos ? inputSearchTermos.value : '');
    const filteredTermos = termosData.filter(item => {
        if (!searchTerm) return true;
        // Busca em vários campos do termo
        return normalizeText(item.ticket).includes(searchTerm) ||
               normalizeText(item.nome).includes(searchTerm) ||
               normalizeText(item.matricula).includes(searchTerm) ||
               normalizeText(item.marcaModelo).includes(searchTerm) ||
               normalizeText(item.sn).includes(searchTerm) ||
               normalizeText(item.imei1).includes(searchTerm) ||
               normalizeText(item.imei2).includes(searchTerm) ||
               normalizeText(item.local).includes(searchTerm) ||
               normalizeText(item.cc).includes(searchTerm);
    });

    const totalItems = filteredTermos.length;

    if (totalItems === 0) {
        const noResultsMessage = searchTerm ? 'Nenhum termo encontrado para sua busca.' : 'Nenhum termo emitido.';
        termosTableBody.innerHTML = `<tr><td colspan="8" class="extracted-app-style-21">${noResultsMessage}</td></tr>`;
        document.getElementById('termosPagInfo').textContent = 'Mostrando 0-0 de 0';
        document.getElementById('btnTermosPrev').disabled = true;
        document.getElementById('btnTermosNext').disabled = true;
        return;
    }

    const start = (currentTermosPage - 1) * TERMOS_PER_PAGE;
    const end = Math.min(start + TERMOS_PER_PAGE, totalItems);
    const paginatedItems = filteredTermos.slice(start, end);

    document.getElementById('termosPagInfo').textContent = `Mostrando ${start + 1}-${end} de ${totalItems}`;
    document.getElementById('btnTermosPrev').disabled = currentTermosPage === 1;
    document.getElementById('btnTermosNext').disabled = end >= totalItems;

    paginatedItems.forEach(item => {
        const tr = document.createElement('tr');
        const originalIndex = termosData.indexOf(item);

        // NOVO: Verifica se o termo já teve PDF gerado e adiciona um ícone de check
        const identifier = getGeneratedTermId(item.ticket, item.sn);
        const isGenerated = generatedPdfIds.includes(identifier);
        const checkIcon = isGenerated ? `<svg class="check-icon" viewBox="0 0 24 24" role="img" aria-label="PDF gerado" title="PDF gerado"><path d="M20 6L9 17l-5-5"></path></svg>` : '';
 
        const actionButtonsHTML = isGenerated
            ? `<button class="btn btn-secondary btn-sm" title="Reemitir PDF" onclick='openTermoGenerator(${JSON.stringify(item)}, ${isGenerated})'><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg></button>
               <button class="btn btn-sm" title="Baixar PDF" onclick='downloadTermoPdf(${JSON.stringify(item)})'><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg></button>`
            : `<button class="btn btn-secondary btn-sm" title="Gerar PDF" onclick='openTermoGenerator(${JSON.stringify(item)}, ${isGenerated})'><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="12" y1="18" x2="12" y2="12"></line><line x1="9" y1="15" x2="15" y2="15"></line></svg></button>`;

        // A ordem agora está correta: Ticket é item.ticket, CC é item.cc
        tr.innerHTML = `
            <td><strong>${item.ticket}</strong>${checkIcon}</td>
            <td>${item.nome}<br><small class="extracted-app-style-22">Mat.: ${item.matricula || '-'}</small></td>
            <td>${item.local || '-'}</td>
            <td><strong>${item.marcaModelo}</strong></td>
            <td>${item.nomeTecnico || '-'}</td>
            <td class="extracted-app-style-23">SN: ${item.sn || '-'}<br>IMEI 1: ${item.imei1 || '-'}<br>IMEI 2: ${item.imei2 || '-'}</td>
            <td>${item.chip || '-'}</td> 
            <td>CC: ${item.cc || '-'}<br><span class="user-badge stock extracted-app-style-24">${item.modeloTermo}</span></td>
            <td class="action-cell">
                <div class="action-btn-group">
                    ${actionButtonsHTML}
                    <button class="btn btn-danger btn-sm" title="Excluir do histórico" aria-label="Excluir termo do histórico" onclick="deleteTermoHistory(${originalIndex})">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14H6L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M9 6V4h6v2"></path></svg>
                    </button>
                </div>
            </td>
        `;
        termosTableBody.appendChild(tr);
    });
}


window.deleteTermoHistory = async function(index) {
    const item = termosData[index];
    if (!item) {
        showCustomAlert('Este registro não foi encontrado no histórico.', 'warning');
        return;
    }

    const label = item.ticket ? `Ticket ${item.ticket}` : (item.nome || 'este termo');
    if (!confirm(`Excluir ${label} permanentemente do histórico de termos? Esta ação não altera o status do aparelho no estoque.`)) return;

    const removed = termosData.splice(index, 1)[0];
    const deletedKey = getTermHistoryKey(removed);
    const deletedAt = new Date().toISOString();
    if (deletedKey !== '||') deletedTermHistory.set(deletedKey, deletedAt);
    try {
        await saveDeletedTermHistory();
        await saveToTermosTXTFile();
        await saveToTermosCSVFile();
        const totalPages = Math.max(1, Math.ceil(termosData.filter(term => {
            const q = normalizeText(inputSearchTermos ? inputSearchTermos.value : '');
            return !q || normalizeText([term.ticket, term.nome, term.matricula, term.marcaModelo, term.sn, term.imei1, term.local, term.cc].join(' ')).includes(q);
        }).length / TERMOS_PER_PAGE));
        currentTermosPage = Math.min(currentTermosPage, totalPages);
        renderTermosTable();
        if (typeof renderUsersView === 'function') renderUsersView();
        showCustomAlert('Termo removido do histórico com sucesso.', 'success');
    } catch (error) {
        termosData.splice(index, 0, removed);
        if (deletedKey !== '||') deletedTermHistory.delete(deletedKey);
        try { await saveDeletedTermHistory(); } catch (persistError) { console.error('Falha ao desfazer a exclusão persistida:', persistError); }
        try {
            await saveToTermosTXTFile();
            await saveToTermosCSVFile();
        } catch (rollbackError) {
            console.error('Falha ao restaurar os arquivos do histórico:', rollbackError);
        }
        renderTermosTable();
        console.error('Erro ao excluir termo do histórico:', error);
        showCustomAlert(`Não foi possível excluir o termo: ${error.message}`, 'error');
    }
};

document.getElementById('btnTermosPrev').onclick = function() {
    if(currentTermosPage > 1) { currentTermosPage--; renderTermosTable(); }
};

document.getElementById('btnTermosNext').onclick = function() {
    if((currentTermosPage * TERMOS_PER_PAGE) < termosData.length) { currentTermosPage++; renderTermosTable(); }
};

/**
 * NOVO: Abre o gerador de termo individual, preenchendo os dados a partir do histórico.
 * @param {object} item O objeto do termo da linha clicada.
 */
window.openTermoGenerator = function(item, isGenerated) {
    const navigateToGenerator = () => {
        const baseUrl = 'geradordetermoprojetov1.html';
        const params = new URLSearchParams();

        // Mapeia os dados do item para os parâmetros da URL
        params.append('fTicket', item.ticket || '');
        params.append('fNome', item.nome || '');
        params.append('fMatricula', item.matricula || '');
        params.append('fCC', item.cc || '');
        params.append('fLocalidade', item.local || '');
        params.append('fModelo', item.marcaModelo || '');
        params.append('fImei', item.imei1 || '');
        params.append('fImei2', item.imei2 || '');
        params.append('fSerie', item.sn || '');
        params.append('fChip', item.chip || '');
        params.append('fTecnico', item.nomeTecnico || '');
        params.append('fModeloTermo', item.modeloTermo || 'A56');

        // Compartilha os IDs com a aba do gerador sem descarregar o inventário.
        localStorage.setItem('currentGeneratedPdfIds', JSON.stringify(generatedPdfIds));
        params.set('fromApp', '1');

        const generatorUrl = `${baseUrl}?${params.toString()}`;
        const generatorTab = window.open(generatorUrl, '_blank');
        if (!generatorTab) {
            showCustomAlert('O navegador bloqueou a nova aba. Permita pop-ups para este site e tente novamente.', 'warning');
        }
    };

    if (isGenerated) {
        const title = "Reemitir Termo";
        const message = "Este termo já foi gerado anteriormente. Deseja reemitir o termo novamente?";
        openConfirmModal(title, message, navigateToGenerator);
    } else {
        navigateToGenerator();
    }
};

/**
 * NOVO: Abre o gerador de termo em uma nova aba com um parâmetro para download automático.
 * @param {object} item O objeto do termo da linha clicada.
 */
window.downloadTermoPdf = function(item) {
    const baseUrl = 'geradordetermoprojetov1.html';
    const params = new URLSearchParams();

    // Mapeia os dados do item para os parâmetros da URL
    params.append('fTicket', item.ticket || '');
    params.append('fNome', item.nome || '');
    params.append('fMatricula', item.matricula || '');
    params.append('fCC', item.cc || '');
    params.append('fLocalidade', item.local || '');
    params.append('fModelo', item.marcaModelo || '');
    params.append('fImei', item.imei1 || '');
    params.append('fImei2', item.imei2 || '');
    params.append('fSerie', item.sn || '');
    params.append('fChip', item.chip || '');
    params.append('fTecnico', item.nomeTecnico || '');
    params.append('fModeloTermo', item.modeloTermo || 'A56');
    
    // Adiciona o parâmetro para o download automático
    params.append('autodownload', 'true');

    const url = `${baseUrl}?${params.toString()}`;
    window.open(url, '_blank');
};

function clearTermoForm() {
    inputTermoTicket.value = ''; inputTermoNome.value = ''; inputTermoMatricula.value = '';
    inputTermoLocal.value = ''; inputTermoTecnico.value = ''; inputTermoCC.value = ''; inputTermoChip.value = '';
    selectDeviceStock.value = ''; displayTermoMarcaModelo.value = '';
    displayTermoImei1.value = ''; displayTermoImei2.value = ''; displayTermoSN.value = '';
}

// --- LIGHTBOX MODAL ---
async function openPhotoModal(index) {
    const filteredList = getFilteredStock();
    if (index < 0 || index >= filteredList.length) return;
    
    currentModalIndex = index;
    const item = filteredList[index];
    // Lógica para exibir o nome correto do modelo no modal
    modalDisplayModelo.textContent = item.modelo;
    modalDisplaySN.textContent = item.sn || '-';
    modalDisplayImei1.textContent = item.imei1 || '-';
    modalDisplayImei2.textContent = item.imei2 || '-';

    // Exibe a data e hora formatadas
    if (item.dataEntrada) {
        modalDisplayDataEntrada.textContent = new Date(item.dataEntrada).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } else {
        modalDisplayDataEntrada.textContent = '-';
    }

    const statusContainer = document.getElementById('modalStatusContainer');
    // --- CORREÇÃO: Lógica de status unificada ---
    // Agora o modal exibe o status correto (Disponível, Enviado, Devolvido) em vez de apenas "Em Estoque".
    if (item.status === 'Entregue') {
        statusContainer.innerHTML = `<span class="user-badge entregue extracted-app-style-25" onclick="openEntregaModal(${item.id})">Entregue (Ver)</span>`;
    } else if (item.status === 'Enviado') {
        statusContainer.innerHTML = `<span class="user-badge enviado extracted-app-style-26" onclick="revertSentStatus(${item.id})">Enviado (Reverter)</span>`;
    } else if (item.status === 'Devolvido') {
        statusContainer.innerHTML = `<span class="user-badge devolvido extracted-app-style-27" onclick="selectDeviceAndSwitchToTermo(${item.id})">Devolvido (Reatribuir)</span>`;
    } else {
        // O padrão é "Disponível", com a ação de abrir o modal de vínculo/envio.
        statusContainer.innerHTML = `<span class="user-badge stock extracted-app-style-28" onclick="openStockActionModal(${item.id})">Disponível</span>`;
    }

    // --- NOVO: Lógica para exibir o histórico no modal ---
    if (item.history && item.history.length > 0) {
        modalHistoryList.innerHTML = ''; // Limpa a lista
        item.history.forEach(h => {
            const li = document.createElement('li');
            li.innerHTML = `<strong>${h.nome || 'N/A'}</strong> (Mat: ${h.matricula || 'N/A'})<br><small>Ticket: ${h.ticket || 'N/A'} | CC: ${h.cc || 'N/A'}</small>`;
            modalHistoryList.appendChild(li);
        });
        modalHistoryContainer.style.display = 'block';
    } else {
        modalHistoryContainer.style.display = 'none';
    }

    const imgUrl = await getImageUrl(item.photoName);
    modalImg.src = imgUrl ? imgUrl : '';
    photoModal.classList.add('active');
}

function closeModal() {
    if (document.fullscreenElement) document.exitFullscreen();
    photoModal.classList.remove('active'); currentModalIndex = -1;
}

function navigateModal(direction) {
    if (currentModalIndex === -1) return;
    const filteredList = getFilteredStock();
    let newIndex = currentModalIndex + direction;
    if (newIndex >= 0 && newIndex < filteredList.length) openPhotoModal(newIndex);
}

modalClose.addEventListener('click', closeModal);
modalPrev.addEventListener('click', () => navigateModal(-1));
modalNext.addEventListener('click', () => navigateModal(1));
photoModal.addEventListener('click', (e) => { if (e.target === photoModal) closeModal(); });
modalImg.addEventListener('click', () => {
    if (!modalImg.src) return; // Não faz nada se não houver imagem
    if (document.fullscreenElement) {
        document.exitFullscreen();
    } else {
        modalImg.requestFullscreen().catch(err => console.error(err));
    }
});

// --- MODO EDIÇÃO INDIVIDUAL COM DROPDOWN FIXED ---
window.startEdit = function(id, currentModelo, currentLocalidade) {
    const item = stockData.find(i => i.id === id);
    if (!item) return;
    const isGrid = currentViewMode === 'grid';
    const get = name => document.getElementById(isGrid ? `grid-${name}-txt-${id}` : `${name}-txt-${id}`);
    const modeloContainer = get('modelo');
    const localContainer = get('local');
    const imei1Container = get('imei1');
    const imei2Container = get('imei2');
    const snContainer = get('sn');
    const actionsContainer = document.getElementById(isGrid ? `grid-actions-${id}` : `actions-${id}`);
    const dataContainer = document.getElementById(isGrid ? `grid-data-txt-${id}` : `data-txt-${id}`);
    if (!modeloContainer || !localContainer || !imei1Container || !imei2Container || !snContainer || !actionsContainer) {
        showCustomAlert('Não foi possível abrir a edição deste aparelho. Atualize a página e tente novamente.', 'error');
        return;
    }
    const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const input = (field, value, numeric = false) => `<input id="edit-${field}-input-${id}" class="edit-input" type="text" value="${esc(value)}" ${numeric ? 'inputmode="numeric" maxlength="15"' : ''} style="width:100%;min-width:0;box-sizing:border-box">`;
    modeloContainer.innerHTML = `<select id="edit-select-${id}" class="edit-select">${generateModelOptions(item.modelo)}</select>`;
    localContainer.innerHTML = `<select id="edit-local-select-${id}" class="edit-select">${generateLocalityOptions(item.localidade || appSettings.primaryLocation)}</select>`;
    imei1Container.innerHTML = input('imei1', item.imei1, true);
    imei2Container.innerHTML = input('imei2', item.imei2, true);
    snContainer.innerHTML = input('sn', item.sn);
    const currentData = item.dataEntrada ? new Date(new Date(item.dataEntrada).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,16) : '';
    if (dataContainer) dataContainer.innerHTML = `<input type="datetime-local" id="edit-data-input-${id}" class="edit-input" value="${currentData}">`;
    actionsContainer.innerHTML = `<div class="action-btn-group"><button class="btn btn-success btn-sm" onclick="saveEdit(${id})">Salvar</button><button class="btn btn-secondary btn-sm" onclick="renderStockTable()">Cancelar</button></div>`;
    document.getElementById(`edit-select-${id}`).focus();
};

window.saveEdit = async function(id) {
    const value = field => document.getElementById(`edit-${field}-input-${id}`)?.value ?? null;
    const selectEl = document.getElementById(`edit-select-${id}`);
    const localEl = document.getElementById(`edit-local-select-${id}`);
    const dataEl = document.getElementById(`edit-data-input-${id}`);
    const imei1Raw = value('imei1'), imei2Raw = value('imei2'), snRaw = value('sn');
    if (!selectEl || !localEl || !dataEl || imei1Raw === null || imei2Raw === null || snRaw === null) {
        showCustomAlert('Não foi possível ler todos os campos da edição. Cancele e tente novamente.', 'error');
        return;
    }
    const newImei1 = imei1Raw.trim().replace(/\s+/g, '');
    const newImei2 = imei2Raw.trim().replace(/\s+/g, '');
    const newSn = snRaw.trim();
    const itemIndex = stockData.findIndex(item => item.id === id);
    if (itemIndex === -1) return;
    if ((newImei1 && !/^\d{15}$/.test(newImei1)) || (newImei2 && !/^\d{15}$/.test(newImei2)) || (newImei1 && newImei2 && newImei1 === newImei2)) {
        showCustomAlert('Cada IMEI deve ter 15 dígitos e IMEI 1 e IMEI 2 não podem ser iguais.', 'warning');
        return;
    }
    const normalize = v => String(v || '').trim().toUpperCase().replace(/\s+/g, '');
    const duplicate = stockData.find((other, index) => index !== itemIndex &&
        ((newImei1 && [other.imei1, other.imei2].some(v => normalize(v) === normalize(newImei1))) ||
         (newImei2 && [other.imei1, other.imei2].some(v => normalize(v) === normalize(newImei2))) ||
         (newSn && normalize(other.sn) === normalize(newSn))));
    if (duplicate) {
        showCustomAlert('Este IMEI ou número de série já está cadastrado em outro aparelho.', 'error');
        return;
    }
    Object.assign(stockData[itemIndex], {
        modelo: selectEl.value,
        localidade: localEl.value,
        dataEntrada: dataEl.value,
        imei1: newImei1,
        imei2: newImei2,
        sn: newSn
    });
    await saveStockData();
    renderSelectStockOptions();
    renderAllLocalitySelectors();
    renderAllModelSelectors();
    renderStockTable();
    showCustomAlert('Dados do aparelho atualizados com sucesso!', 'success');
};

// --- NOVO MODAL DE DETALHES DE ENTREGA ---
window.openEntregaModal = function(itemId) {
    const item = stockData.find(i => i.id === itemId);
    if (!item || !item.entrega) return;
    currentEntregaModalItemId = itemId; // Armazena o ID do item atual

    document.getElementById('entregaNome').textContent = item.entrega.nome || '-';
    document.getElementById('entregaMatricula').textContent = item.entrega.matricula || '-';
    document.getElementById('entregaCC').textContent = item.entrega.cc || '-';
    document.getElementById('entregaLocal').textContent = item.entrega.localidade || '-';
    document.getElementById('entregaTicket').textContent = item.entrega.ticket || '-';
    document.getElementById('entregaTecnico').textContent = item.entrega.nomeTecnico || '-';

    document.getElementById('entregaModal').classList.add('active');
};

window.closeEntregaModal = function() {
    document.getElementById('entregaModal').classList.remove('active');
    currentEntregaModalItemId = null; // Limpa o ID ao fechar
};

btnRegistrarDevolucao.addEventListener('click', async () => {
    const itemId = currentEntregaModalItemId;
    if (!itemId) return;

    const item = stockData.find(i => i.id === itemId);
    if (!item) { 
        showCustomAlert('Item não encontrado.', 'error'); 
        return; 
    }

    const userName = item.entrega ? item.entrega.nome : 'usuário anterior';
    if (confirm(`Registrar a devolução do aparelho ${item.modelo} (SN: ${item.sn}) por ${userName}?`)) {
        try {
            if (!item.history) {
                item.history = [];
            }
            item.history.push({ ...item.entrega });

            item.entrega = { nome: '', cc: '', matricula: '', localidade: '', ticket: '' };
            item.status = 'Devolvido';
            item.dataDevolucao = new Date().toISOString();

            await saveStockData();
            renderAllUI();
            closeEntregaModal();
            showCustomAlert('Aparelho devolvido e movido para o estoque de usados.', 'success');
        } catch (error) {
            console.error("Erro ao registrar devolução:", error);
            showCustomAlert(`Falha ao registrar a devolução. Detalhes: ${error.message}`, 'error');
        }
    }
});

btnRevertToAvailable.addEventListener('click', async () => {
    const itemId = currentEntregaModalItemId;
    if (!itemId) return;
    const item = stockData.find(i => i.id === itemId);
    if (!item || item.status !== 'Entregue') {
        showCustomAlert('Item não encontrado ou não está com status "Entregue".', 'error');
        return;
    }
    // ALTERADO: Mensagem de confirmação para refletir que o histórico é mantido.
    if (confirm(`Tem certeza que deseja reverter a entrega para "${item.entrega.nome}"? O aparelho voltará para o status "Disponível", mas o registro desta entrega será mantido no histórico de termos.`)) {
        try {
            // Registra a decisão no próprio banco.json para que a sincronização
            // de PDFs antigos não desfaça a reversão após recarregar/reconectar.
            item.geracaoTermoRevertida = {
                ticket: String(item.entrega?.ticket || '').trim(),
                imei1: String(item.imei1 || '').trim(),
                imei2: String(item.imei2 || '').trim(),
                sn: String(item.sn || '').trim(),
                dataEntrega: String(item.entrega?.dataEntrega || '').trim(),
                revertidaEm: new Date().toISOString()
            };
            item.status = 'Disponível';
            item.entrega = { nome: '', cc: '', matricula: '', localidade: '', ticket: '' };
            delete item.dataDevolucao;

            // REMOVIDO: A lógica que removia o termo do histórico.
            // O histórico de termos agora é preservado.

            await saveStockData();
            closeEntregaModal();
            renderAllUI();
            showCustomAlert('Entrega revertida com sucesso. O aparelho está disponível no estoque.', 'success');
        } catch (error) {
            console.error("Erro ao reverter entrega:", error);
            showCustomAlert(`Falha ao reverter a entrega. Detalhes: ${error.message}`, 'error');
        }
    }
});

window.copyInfoToClipboard = async function(elementId) {
    const element = document.getElementById(elementId);
    if (!element) return;

    const textToCopy = element.textContent;
    if (!textToCopy || textToCopy === '-') return;

    try {
        await navigator.clipboard.writeText(textToCopy);
        showCustomAlert(`"${textToCopy}" copiado para a área de transferência!`, 'success');
    } catch (err) {
        showCustomAlert('Falha ao copiar o texto.', 'error');
    }
};

window.printZebraLabel = function(itemId) {
    const item = stockData.find(i => i.id === itemId);
    if (!item) {
        showCustomAlert("Item não encontrado no estoque.", 'error');
        return;
    }

    const imei1 = encodeURIComponent(item.imei1 || '');
    const imei2 = encodeURIComponent(item.imei2 || '');
    const sn = encodeURIComponent(item.sn || '');

    const url = `zebra/zebra.html?modelo=celular&imei1=${imei1}&imei2=${imei2}&sn=${sn}`;
    window.location.href = url;
};


window.setModeloTermo = function(modelo) {
    // Atualiza o campo oculto
    document.getElementById('inputTermoModelo').value = modelo;
    
    // Alterna classes CSS
    document.getElementById('btnModelo1').classList.toggle('active', modelo === 'A07');
    document.getElementById('btnModelo2').classList.toggle('active', modelo === 'A56');
};


// Sincroniza os PDFs gerados no gerador (individual ou em lote) com o histórico.
async function applyGeneratedTermsPayload(payload) {
    const updatedIds = Array.isArray(payload) ? payload : payload?.ids;
    if (Array.isArray(updatedIds)) {
        generatedPdfIds = [...new Set([...generatedPdfIds, ...updatedIds.filter(Boolean)])];
    }

    const incomingTerms = Array.isArray(payload?.terms) ? payload.terms : [];
    let termsChanged = false;
    let stockChanged = false;
    const processedStockIds = new Set();

    // A geração do PDF individual ou em lote efetiva o vínculo de saída no estoque,
    // seguindo o mesmo estado usado pelo fluxo manual "Vincular Termo / Saída".
    const normalizeIdentifier = value => String(value || '').trim().toUpperCase().replace(/\s+/g, '');
    const batchTerms = Array.isArray(payload?.terms) ? payload.terms : [];
    batchTerms.forEach(term => {
        if (!term || !['lote', 'individual'].includes(term.origemGeracao)) return;
        const imei1 = normalizeIdentifier(term.imei1);
        const imei2 = normalizeIdentifier(term.imei2);
        const serial = normalizeIdentifier(term.sn || term.serie);
        if (!imei1 && !imei2 && !serial) return;

        const candidates = stockData.filter(item => {
            const itemImei1 = normalizeIdentifier(item.imei1);
            const itemImei2 = normalizeIdentifier(item.imei2);
            const itemSerial = normalizeIdentifier(item.sn);
            return (imei1 && (imei1 === itemImei1 || imei1 === itemImei2)) ||
                (imei2 && (imei2 === itemImei1 || imei2 === itemImei2)) ||
                (serial && serial === itemSerial);
        });
        if (candidates.length !== 1) {
            console.warn('Saída automática ignorada: identificadores não localizaram um único aparelho.', { term, matches: candidates.length });
            return;
        }

        const item = candidates[0];
        const itemImei1 = normalizeIdentifier(item.imei1);
        const itemImei2 = normalizeIdentifier(item.imei2);
        const itemSerial = normalizeIdentifier(item.sn);
        const identifiersMatch =
            (!imei1 || imei1 === itemImei1 || imei1 === itemImei2) &&
            (!imei2 || imei2 === itemImei1 || imei2 === itemImei2) &&
            (!serial || serial === itemSerial);
        if (!identifiersMatch || processedStockIds.has(item.id)) {
            console.warn('Saída automática ignorada: identificadores divergentes ou aparelho repetido.', term);
            return;
        }

        const ticket = String(term.ticket || '').trim();
        const generatedAt = String(term.pdfGeradoEm || '').trim();
        const reverted = item.geracaoTermoRevertida;
        const sameRevertedGeneration = reverted &&
            normalizeIdentifier(reverted.ticket) === normalizeIdentifier(ticket) &&
            normalizeIdentifier(reverted.imei1) === normalizeIdentifier(term.imei1) &&
            normalizeIdentifier(reverted.imei2) === normalizeIdentifier(term.imei2) &&
            normalizeIdentifier(reverted.sn) === normalizeIdentifier(term.sn || term.serie) &&
            (!reverted.dataEntrega || !generatedAt || reverted.dataEntrega === generatedAt);
        if (sameRevertedGeneration) {
            console.info('Sincronização ignorada: a última decisão para este termo foi reverter a entrega.', { itemId: item.id, ticket });
            return;
        }
        if (item.status === 'Entregue' && item.entrega?.ticket && item.entrega.ticket !== ticket) {
            console.warn('Saída automática ignorada: aparelho já possui outro vínculo ativo.', { item, term });
            return;
        }

        const local = String(term.local ?? term.localidade ?? '');
        // Uma nova geração (com data diferente) passa a ser a decisão mais recente.
        delete item.geracaoTermoRevertida;
        item.status = 'Entregue';
        item.localidade = local;
        item.entrega = {
            ...(item.entrega || {}),
            nome: String(term.nome || '').trim(),
            matricula: String(term.matricula || '').trim(),
            cc: String(term.cc || '').trim(),
            localidade: local,
            ticket,
            nomeTecnico: String(term.nomeTecnico || '').trim(),
            dataEntrega: term.pdfGeradoEm || new Date().toISOString()
        };
        if (item.dataDevolucao) item.dataDevolucao = null;
        processedStockIds.add(item.id);
        stockChanged = true;
    });

    incomingTerms.forEach(term => {
        if (!term || typeof term !== 'object') return;
        const incomingKey = getTermHistoryKey(term);
        const deletedAt = deletedTermHistory.get(incomingKey);
        const generatedAt = String(term.pdfGeradoEm || '').trim();
        if (deletedAt) {
            // Só uma geração posterior à exclusão pode recriar o registro.
            if (!generatedAt || new Date(generatedAt).getTime() <= new Date(deletedAt).getTime()) return;
            deletedTermHistory.delete(incomingKey);
            void saveDeletedTermHistory();
        }
        const record = {
            modeloTermo: term.modeloTermo || 'A56',
            ticket: String(term.ticket || '').trim(),
            nome: String(term.nome || '').trim(),
            matricula: String(term.matricula || '').trim(),
            local: String(term.local || term.localidade || '').trim(),
            marcaModelo: String(term.marcaModelo || term.modelo || '').trim(),
            imei1: String(term.imei1 || '').trim(),
            imei2: String(term.imei2 || '').trim(),
            sn: String(term.sn || term.serie || '').trim(),
            chip: String(term.chip || '').trim(),
            cc: String(term.cc || '').trim(),
            nomeTecnico: String(term.nomeTecnico || '').trim()
        };

        if (!record.nome && !record.ticket && !record.sn && !record.imei1) return;

        const identifier = getGeneratedTermId(record.ticket, record.sn);
        const existingIndex = termosData.findIndex(existing =>
            getGeneratedTermId(existing.ticket, existing.sn) === identifier
        );

        if (existingIndex >= 0) {
            termosData[existingIndex] = { ...termosData[existingIndex], ...record };
        } else {
            termosData.unshift(record);
        }
        termsChanged = true;
    });

    if (termsChanged) {
        await saveToTermosTXTFile();
        await saveToTermosCSVFile();
        if (typeof renderUsersView === 'function') renderUsersView();
    }

    if (stockChanged) {
        await saveStockData();
        renderAllUI();
    }
    if (Array.isArray(updatedIds)) await saveGeneratedPdfsToJSONFile();
    renderTermosTable();
}

window.syncGeneratedTermsFromStorage = async function() {
    try {
        const raw = localStorage.getItem('updateGeneratedPdfs');
        if (!raw) return;
        await applyGeneratedTermsPayload(JSON.parse(raw));
    } catch (error) {
        console.error('Não foi possível sincronizar os termos gerados:', error);
    }
};

window.addEventListener('storage', async event => {
    if (event.key !== 'updateGeneratedPdfs' || !event.newValue) return;
    try {
        await applyGeneratedTermsPayload(JSON.parse(event.newValue));
    } catch (error) {
        console.error('Não foi possível sincronizar os termos gerados:', error);
    }
});
