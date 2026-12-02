(() => {
    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const minimalUiQuery = window.matchMedia('(display-mode: minimal-ui)');
    const fullscreenQuery = window.matchMedia('(display-mode: fullscreen)');

    // F11 no navegador normalmente não altera document.fullscreenElement.
    // Por isso, também identificamos a viewport ocupando praticamente toda a tela.
    const isBrowserFullscreen = () =>
        window.innerHeight >= window.screen.height - 48 &&
        window.innerWidth >= window.screen.width - 48;

    const isAppPresentation = () =>
        standaloneQuery.matches ||
        minimalUiQuery.matches ||
        fullscreenQuery.matches ||
        window.navigator.standalone === true ||
        isBrowserFullscreen();

    const syncAppMode = () => {
        document.body.classList.toggle('pwa-app-mode', isAppPresentation());
    };

    syncAppMode();
    [standaloneQuery, minimalUiQuery, fullscreenQuery].forEach(query => {
        query.addEventListener?.('change', syncAppMode);
    });
    window.addEventListener('resize', syncAppMode, { passive: true });
    document.addEventListener('fullscreenchange', syncAppMode);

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
