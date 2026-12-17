(() => {
    function makeId(storage, key) {
        try {
            let id = storage.getItem(key);
            if (!id) {
                id = typeof crypto.randomUUID === 'function'
                    ? crypto.randomUUID()
                    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
                storage.setItem(key, id);
            }
            return id;
        } catch { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`; }
    }
    const visitorId = makeId(localStorage, 'hts_analytics_visitor');
    const sessionId = makeId(sessionStorage, 'hts_analytics_session');
    const context = () => ({
        visitorId, deviceId: visitorId, sessionId,
        automationDetected: navigator.webdriver === true,
        os: navigator.userAgentData?.platform || navigator.platform || '',
        language: Array.isArray(navigator.languages) ? navigator.languages.join(',') : navigator.language || '',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
        screen: `${screen.width}x${screen.height}`
    });
    const device = /tablet|ipad/i.test(navigator.userAgent) ? 'tablet'
        : /mobile|iphone|android/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
    const browser = /edg\//i.test(navigator.userAgent) ? 'Edge'
        : /firefox\//i.test(navigator.userAgent) ? 'Firefox'
            : /chrome\//i.test(navigator.userAgent) ? 'Chrome'
                : /safari\//i.test(navigator.userAgent) ? 'Safari' : 'Other';
    const browserVersion = navigator.userAgent.match(/(?:edg|edge|opr|opera|firefox|crios|chrome|version|safari)\/([\d.]+)/i)?.[1] || '';
    const send = (url, body) => fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...context(), ...body })
    }).catch(() => {});

    window.htsAnalytics = {
        context,
        track: (event, category, label, value) => send('/api/analytics/event', {
            event, category, label, value, path: location.pathname, pageTitle: document.title
        })
    };
    send('/api/analytics/visit', {
        path: location.pathname, pageTitle: document.title, referer: document.referrer,
        device, browser, browserVersion
    });

    document.addEventListener('click', event => {
        const target = event.target.closest('button, a, [role="button"]');
        if (!target || target.disabled) return;
        let label = target.id || target.getAttribute('aria-label') || target.name;
        if (!label && target.tagName === 'A') {
            try { label = `link:${new URL(target.href).hostname}`; } catch { label = 'link'; }
        }
        if (label) window.htsAnalytics.track('click', 'interaction', String(label).slice(0, 120));
    }, { capture: true });
})();
