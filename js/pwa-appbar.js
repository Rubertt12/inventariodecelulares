(() => {
    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const isInstalledApp = () =>
        standaloneQuery.matches ||
        window.matchMedia('(display-mode: minimal-ui)').matches ||
        window.navigator.standalone === true;

    const syncAppMode = () => {
        document.body.classList.toggle('pwa-app-mode', isInstalledApp());
    };

    syncAppMode();
    standaloneQuery.addEventListener?.('change', syncAppMode);

    const timeNode = document.getElementById('pwaClockTime');
    const dateNode = document.getElementById('pwaClockDate');

    const updateClock = () => {
        const now = new Date();
        if (timeNode) {
            timeNode.textContent = new Intl.DateTimeFormat('pt-BR', {
                hour: '2-digit', minute: '2-digit'
            }).format(now);
        }
        if (dateNode) {
            dateNode.textContent = new Intl.DateTimeFormat('pt-BR', {
                weekday: 'short', day: '2-digit', month: 'short'
            }).format(now).replace('.', '');
        }
    };

    updateClock();
    window.setInterval(updateClock, 15000);

    document.getElementById('pwaSpotlightTrigger')?.addEventListener('click', () => {
        if (typeof window.openSpotlight === 'function') {
            window.openSpotlight();
        }
    });

    document.getElementById('pwaBrandHome')?.addEventListener('click', event => {
        event.preventDefault();
        if (typeof window.switchView === 'function') window.switchView('dashboard');
    });
})();
