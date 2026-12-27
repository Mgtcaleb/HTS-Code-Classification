(() => {
    const CONSENT_COOKIE = 'hts_analytics_consent';
    const DEVICE_COOKIE = 'hts_analytics_device';
    const SESSION_COOKIE = 'hts_analytics_session';
    const MAX_AGE_180_DAYS = 60 * 60 * 24 * 180;

    const readCookie = name => document.cookie.split(';').map(part => part.trim())
        .find(part => part.startsWith(`${name}=`))?.slice(name.length + 1) || '';
    const writeCookie = (name, value, maxAge) => {
        const secure = location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`;
    };
    const clearCookie = name => writeCookie(name, '', 0);
    const randomId = () => typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const cookieId = (name, maxAge) => {
        let value = readCookie(name);
        if (!value) {
            value = randomId();
            writeCookie(name, value, maxAge);
        }
        return value;
    };
    const CONSENT_ACCEPTED_VALUE = 'accepted-v2';
    const consent = () => readCookie(CONSENT_COOKIE) === CONSENT_ACCEPTED_VALUE;
    const context = () => {
        if (!consent()) return {};
        const userAgent = navigator.userAgent || '';
        const browserMatch = userAgent.match(/(?:edg|edge|opr|opera|firefox|crios|chrome|version|safari)\/([\d.]+)/i);
        const device = /tablet|ipad/i.test(userAgent) ? 'tablet'
            : /mobile|iphone|android/i.test(userAgent) ? 'mobile' : 'desktop';
        return {
            visitorId: cookieId(DEVICE_COOKIE, MAX_AGE_180_DAYS),
            deviceId: cookieId(DEVICE_COOKIE, MAX_AGE_180_DAYS),
            sessionId: cookieId(SESSION_COOKIE, 1800),
            automationDetected: navigator.webdriver === true,
            device,
            browser: /edg\//i.test(userAgent) ? 'Edge'
                : /firefox\//i.test(userAgent) ? 'Firefox'
                    : /chrome|crios/i.test(userAgent) ? 'Chrome'
                        : /safari\//i.test(userAgent) ? 'Safari' : 'Other',
            browserVersion: browserMatch?.[1] || '',
            os: navigator.userAgentData?.platform || navigator.platform || '',
            language: Array.isArray(navigator.languages) ? navigator.languages.join(',') : navigator.language || '',
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
            screen: `${screen.width}x${screen.height}`
        };
    };
    const send = (url, body) => {
        if (!consent()) return Promise.resolve();
        return fetch(url, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...context(), ...body }), keepalive: true
        }).catch(() => {});
    };

    let clickTrackingStarted = false;
    const startAnalytics = () => {
        if (!consent()) return;
        cookieId(DEVICE_COOKIE, MAX_AGE_180_DAYS);
        cookieId(SESSION_COOKIE, 1800);
        send('/api/analytics/visit', {
            path: location.pathname, pageTitle: document.title, referer: document.referrer
        });
        if (!clickTrackingStarted) {
            clickTrackingStarted = true;
            document.addEventListener('click', event => {
                if (!consent()) return;
                const target = event.target.closest('button, a, [role="button"]');
                if (!target || target.disabled) return;
                let label = target.id || target.getAttribute('aria-label') || target.name;
                if (!label && target.tagName === 'A') {
                    try { label = `link:${new URL(target.href).hostname}`; } catch { label = 'link'; }
                }
                if (label) window.htsAnalytics.track('click', 'interaction', String(label).slice(0, 120));
            }, { capture: true });
        }
    };

    window.htsAnalytics = {
        context,
        track: (event, category, label, value) => send('/api/analytics/event', {
            event, category, label, value, path: location.pathname, pageTitle: document.title
        })
    };

    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/cookie-consent.css?v=1.0';
    document.head.appendChild(style);

    const banner = document.createElement('section');
    banner.className = 'cookie-consent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Analytics cookie choices');
    banner.setAttribute('aria-describedby', 'cookie-consent-copy');
    banner.innerHTML = `
        <div class="cookie-consent-copy" id="cookie-consent-copy">
            <strong>Your privacy matters</strong>
            <p>We use optional analytics only if you accept. We record your public IP and browser/device details. If IP geolocation is enabled, we send that public IPv4 to IPWho to estimate its location; this is approximate and does not identify your exact address. Websites cannot read your private LAN IP. Bot and essential security logs may still be kept if you decline. <a href="/privacy.html">Privacy details</a></p>
        </div>
        <div class="cookie-consent-actions">
            <button type="button" data-cookie-choice="accepted">Accept analytics</button>
            <button type="button" data-cookie-choice="declined">Decline analytics</button>
        </div>`;
    document.body.appendChild(banner);

    const settingsButton = document.createElement('button');
    settingsButton.className = 'cookie-settings';
    settingsButton.type = 'button';
    settingsButton.textContent = 'Privacy settings';
    settingsButton.setAttribute('aria-label', 'Change analytics cookie choice');
    document.body.appendChild(settingsButton);

    const showBanner = () => {
        banner.classList.add('is-visible');
        settingsButton.hidden = true;
    };
    const hideBanner = () => {
        banner.classList.remove('is-visible');
        settingsButton.hidden = false;
    };
    const saveChoice = choice => {
        writeCookie(CONSENT_COOKIE, choice === 'accepted' ? CONSENT_ACCEPTED_VALUE : choice, MAX_AGE_180_DAYS);
        if (choice === 'accepted') startAnalytics();
        else {
            clearCookie(DEVICE_COOKIE);
            clearCookie(SESSION_COOKIE);
        }
        hideBanner();
    };

    banner.addEventListener('click', event => {
        const button = event.target.closest('[data-cookie-choice]');
        if (button) saveChoice(button.dataset.cookieChoice);
    });
    settingsButton.addEventListener('click', showBanner);

    if (consent()) {
        hideBanner();
        startAnalytics();
    } else if (readCookie(CONSENT_COOKIE) === 'declined') {
        hideBanner();
    } else {
        showBanner();
    }
})();
