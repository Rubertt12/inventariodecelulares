(() => {
    'use strict';
    const STORAGE_KEY = 'inventario_term_queue_v1';
    const readQueue = () => {
        try {
            const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
            return Array.isArray(value) ? value.map(Number).filter(Number.isFinite) : [];
        } catch { return []; }
    };
    let queue = readQueue();
    const saveQueue = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
    const list = document.getElementById('termQueueList');
    const count = document.getElementById('termQueueCount');
    const addButton = document.getElementById('btnBatchQueueTerm');

    function renderQueue() {
        if (!list || !count) return;
        count.textContent = queue.length;
        list.innerHTML = '';
        if (!queue.length) {
            list.innerHTML = '<span class="term-queue-empty">Nenhum aparelho na fila. Selecione itens no estoque e clique em “Adicionar à fila de termo”.</span>';
            return;
        }
        queue.forEach(id => {
            const item = stockData.find(entry => Number(entry.id) === id);
            const row = document.createElement('div');
            row.className = 'term-queue-item';
            const info = document.createElement('div');
            info.className = 'term-queue-item-info';
            const title = document.createElement('strong');
            title.textContent = item ? (item.modelo || 'Aparelho sem modelo') : 'Aparelho aguardando carregamento';
            const sub = document.createElement('small');
            sub.textContent = item ? ('SN: ' + (item.sn || '—') + ' · IMEI: ' + (item.imei1 || '—')) : 'Os dados do estoque ainda não foram carregados';
            info.append(title, sub);
            const actions = document.createElement('div');
            actions.className = 'term-queue-item-actions';
            const prepare = document.createElement('button');
            prepare.type = 'button'; prepare.className = 'btn btn-primary'; prepare.textContent = 'Vincular'; prepare.disabled = !item || !['Disponível','Devolvido',undefined].includes(item.status);
            prepare.addEventListener('click', () => window.selectDeviceAndSwitchToTermo(id));
            const remove = document.createElement('button');
            remove.type = 'button'; remove.className = 'btn btn-secondary'; remove.textContent = '×'; remove.title = 'Remover da fila';
            remove.addEventListener('click', () => { queue = queue.filter(value => value !== id); saveQueue(); renderQueue(); });
            actions.append(prepare, remove);
            row.append(info, actions);
            list.appendChild(row);
        });
    }

    addButton?.addEventListener('click', () => {
        const selected = [...selectedItemIds].map(Number);
        if (!selected.length) return;
        let added = 0, skipped = 0;
        selected.forEach(id => {
            const item = stockData.find(entry => Number(entry.id) === id);
            if (!item || !['Disponível','Devolvido',undefined].includes(item.status)) { skipped++; return; }
            if (!queue.includes(id)) { queue.push(id); added++; }
        });
        saveQueue();
        clearBatchSelection();
        renderStockTable();
        renderQueue();
        showCustomAlert(added + ' aparelho(s) adicionado(s) à fila.' + (skipped ? ' ' + skipped + ' ignorado(s) por não estarem disponíveis.' : ''), 'success');
        switchView('termos');
    });

    btnBatchMarkAsEnviado?.addEventListener('click', async () => {
        const ids = [...selectedItemIds].map(Number);
        if (!ids.length) return;
        const eligible = stockData.filter(item => ids.includes(Number(item.id)) && ['Disponível','Devolvido',undefined].includes(item.status));
        if (!eligible.length) { showCustomAlert('Nenhum dos itens selecionados pode ser marcado como enviado.', 'warning'); return; }
        if (!confirm('Marcar ' + eligible.length + ' aparelho(s) como Enviado?')) return;
        const now = new Date().toISOString();
        eligible.forEach(item => { item.status = 'Enviado'; item.dataEnvio = now; });
        await saveStockData();
        eligible.forEach(item => { queue = queue.filter(id => id !== Number(item.id)); });
        saveQueue();
        clearBatchSelection();
        renderAllUI();
        renderQueue();
        showCustomAlert(eligible.length + ' aparelho(s) marcado(s) como Enviado.', 'success');
    });

    window.addEventListener('termo:salvo', event => {
        const id = Number(event.detail?.itemId);
        queue = queue.filter(value => value !== id);
        saveQueue();
        renderQueue();
    });

    window.addEventListener('storage', event => {
        if (event.key === STORAGE_KEY) { queue = readQueue(); renderQueue(); }
    });

    renderQueue();
    window.renderTermQueue = renderQueue;
    if (typeof window.renderAllUI === 'function') {
        const originalRenderAllUI = window.renderAllUI;
        window.renderAllUI = function(...args) {
            const result = originalRenderAllUI.apply(this, args);
            window.renderTermQueue?.();
            return result;
        };
    }
    window.addEventListener('load', () => window.renderTermQueue?.());
})();