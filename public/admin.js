document.addEventListener('DOMContentLoaded', () => {
    const loginCard = document.getElementById('login-card');
    const passwordChangeCard = document.getElementById('password-change-card');
    const dashboard = document.getElementById('dashboard');
    const alertBox = document.getElementById('login-alert');
    const range = document.getElementById('analytics-range');
    let activeTable = 'visits';

    const escapeHtml = value => {
        const node = document.createElement('span');
        node.textContent = String(value ?? '');
        return node.innerHTML;
    };
    const formatNumber = value => Number(value || 0).toLocaleString();
    const formatDate = value => value ? new Date(value).toLocaleString() : '—';

    async function responseJson(response) {
        const text = await response.text();
        try { return JSON.parse(text); }
        catch { throw new Error(`Server returned a non-JSON response (HTTP ${response.status}).`); }
    }
    function showLogin() {
        loginCard.classList.remove('hidden');
        passwordChangeCard.classList.add('hidden');
        dashboard.classList.add('hidden');
    }
    function showPasswordChange() {
        loginCard.classList.add('hidden');
        dashboard.classList.add('hidden');
        passwordChangeCard.classList.remove('hidden');
    }
    function showDashboard() {
        loginCard.classList.add('hidden');
        passwordChangeCard.classList.add('hidden');
        dashboard.classList.remove('hidden');
    }
    function showDashboardError(message) {
        const box = document.getElementById('analytics-error');
        box.textContent = message;
        box.classList.remove('hidden');
    }

    async function checkSession() {
        try {
            const response = await fetch('/api/admin/summary');
            if (!response.ok) return showLogin();
            const data = await responseJson(response);
            if (data.mustChangePassword) return showPasswordChange();
            showDashboard();
            await Promise.all([loadDashboard(), loadTable(activeTable)]);
        } catch { showLogin(); }
    }

    function renderRankList(elementId, rows) {
        const list = document.getElementById(elementId);
        const items = Array.isArray(rows) ? rows : [];
        if (!items.length) {
            list.innerHTML = '<li class="empty">No data for this period.</li>';
            return;
        }
        const max = Math.max(...items.map(item => Number(item.value) || 0), 1);
        list.innerHTML = items.map(item => {
            const value = Number(item.value) || 0;
            const width = Math.max(2, Math.round(value / max * 100));
            return `<li><div><div class="rank-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div><div class="rank-track"><div class="rank-fill" style="width:${width}%"></div></div></div><span class="rank-value">${formatNumber(value)}</span></li>`;
        }).join('');
    }

    function drawTrafficChart(series) {
        const svg = document.getElementById('traffic-chart');
        if (!Array.isArray(series) || !series.length || series.every(item => !Number(item.pageViews) && !Number(item.classifications))) {
            svg.innerHTML = '<text x="50%" y="50%" text-anchor="middle" fill="#71717a">No telemetry yet. Page views and classifications will appear here.</text>';
            return;
        }
        const width = 900, height = 280, left = 48, right = 18, top = 18, bottom = 42;
        const plotWidth = width - left - right, plotHeight = height - top - bottom;
        const max = Math.max(1, ...series.flatMap(item => [Number(item.pageViews) || 0, Number(item.visitors) || 0, Number(item.classifications) || 0]));
        const x = index => left + (series.length < 2 ? plotWidth / 2 : index * plotWidth / (series.length - 1));
        const y = value => top + plotHeight - (value / max) * plotHeight;
        const colors = ['#10b981', '#6366f1', '#f59e0b'];
        const keys = ['pageViews', 'visitors', 'classifications'];
        const grid = Array.from({ length: 5 }, (_, i) => {
            const yy = top + i * plotHeight / 4;
            const val = Math.round(max * (4 - i) / 4);
            return `<line x1="${left}" y1="${yy}" x2="${width - right}" y2="${yy}" stroke="#e4e4e7"/><text x="${left - 9}" y="${yy + 4}" text-anchor="end" font-size="11" fill="#71717a">${val}</text>`;
        }).join('');
        const lines = keys.map((key, k) => {
            const points = series.map((item, i) => `${x(i)},${y(Number(item[key]) || 0)}`).join(' ');
            const dots = series.map((item, i) => `<circle cx="${x(i)}" cy="${y(Number(item[key]) || 0)}" r="2.5" fill="${colors[k]}"><title>${escapeHtml(item.date)}: ${formatNumber(item[key])}</title></circle>`).join('');
            return `<polyline fill="none" stroke="${colors[k]}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" points="${points}"/>${dots}`;
        }).join('');
        const step = Math.max(1, Math.ceil(series.length / 7));
        const labels = series.map((item, i) => i % step === 0 || i === series.length - 1
            ? `<text x="${x(i)}" y="${height - 12}" text-anchor="middle" font-size="10" fill="#71717a">${escapeHtml(item.date.slice(5))}</text>` : '').join('');
        svg.innerHTML = `${grid}${lines}${labels}`;
    }

    async function loadDashboard() {
        const errorBox = document.getElementById('analytics-error');
        errorBox.classList.add('hidden');
        try {
            const response = await fetch(`/api/admin/dashboard?days=${encodeURIComponent(range.value)}`);
            const data = await responseJson(response);
            if (!response.ok || !data.success) throw new Error(data.error || 'Could not load analytics');
            const summary = data.summary || {};
            document.getElementById('metric-views').textContent = formatNumber(summary.pageViews);
            document.getElementById('metric-visitors').textContent = formatNumber(summary.uniqueVisitors);
            document.getElementById('metric-sessions').textContent = formatNumber(summary.sessions);
            document.getElementById('metric-bounce').textContent = `${Number(summary.bounceRate || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
            const seconds = Number(summary.avgSessionSeconds) || 0;
            document.getElementById('metric-duration').textContent = seconds >= 60 ? `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s` : `${Math.round(seconds)}s`;
            document.getElementById('metric-classifications').textContent = formatNumber(summary.classifications);
            const successRate = summary.classifications ? Math.round(summary.successfulClassifications / summary.classifications * 100) : 0;
            document.getElementById('metric-classification-success').textContent = `${formatNumber(summary.successfulClassifications)} successful · ${formatNumber(summary.classificationNeedsDetail)} need detail · ${formatNumber(summary.classificationErrors)} errors · ${successRate}% success`;
            document.getElementById('metric-events').textContent = formatNumber(summary.events);
            document.getElementById('metric-feedback').textContent = formatNumber(summary.feedback);
            document.getElementById('metric-rating').textContent = `Average rating ${Number(summary.avgRating || 0).toFixed(2)} / 5`;
            document.getElementById('metric-logins').textContent = formatNumber(summary.adminLogins);
            document.getElementById('metric-failed-logins').textContent = `${formatNumber(summary.failedAdminLogins)} failed attempts`;
            drawTrafficChart(data.series);
            renderRankList('rank-pages', data.topPages);
            renderRankList('rank-countries', data.topCountries);
            renderRankList('rank-sources', data.topSources);
            renderRankList('rank-events', data.topEvents);
            renderRankList('rank-devices', data.devices);
            renderRankList('rank-browsers', data.browsers);
        } catch (error) {
            showDashboardError(`${error.message}. Run supabase-analytics-dashboard.sql in the Supabase SQL Editor, then refresh.`);
        }
    }

    window.loadTable = async table => {
        const body = document.querySelector(`#tbl-${table} tbody`);
        if (!body) return;
        try {
            const response = await fetch(`/api/admin/analytics?table=${encodeURIComponent(table)}&limit=200`);
            const data = await responseJson(response);
            if (!response.ok || !data.success) throw new Error(data.error || 'Unable to load rows');
            if (!data.data?.length) {
                body.innerHTML = '<tr><td colspan="20" class="empty">No records for this period yet.</td></tr>';
                return;
            }
            body.innerHTML = data.data.map(row => {
                let cells;
                if (table === 'visits') cells = [formatDate(row.created_at), row.ip, row.country, row.path, row.device, row.browser, row.referer];
                else if (table === 'events') cells = [formatDate(row.created_at), row.ip, row.country, row.event, row.category, row.label, row.value, row.path];
                else if (table === 'feedback') cells = [formatDate(row.created_at), `${row.rating ?? ''}/5`, row.country, row.message, row.email, row.page];
                else cells = [formatDate(row.created_at), row.email, row.ip, row.country, row.success ? 'Yes' : 'No'];
                return `<tr>${cells.map(value => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`;
            }).join('');
        } catch (error) {
            body.innerHTML = `<tr><td colspan="20" class="empty">${escapeHtml(error.message)}</td></tr>`;
        }
    };

    const form = document.getElementById('login-form');
    form.addEventListener('submit', async event => {
        event.preventDefault();
        alertBox.classList.add('hidden');
        const button = document.getElementById('admin-submit');
        const label = document.getElementById('admin-btn-label');
        const spinner = document.getElementById('admin-spinner');
        button.disabled = true; label.classList.add('hidden'); spinner.classList.remove('hidden');
        try {
            const response = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: document.getElementById('admin-email').value.trim(), password: document.getElementById('admin-password').value }) });
            const data = await responseJson(response);
            if (!response.ok) throw new Error(data.error || 'Login failed');
            await checkSession();
        } catch (error) {
            alertBox.textContent = `Error: ${error.message}`; alertBox.classList.remove('hidden');
        } finally { button.disabled = false; label.classList.remove('hidden'); spinner.classList.add('hidden'); }
    });

    const changeForm = document.getElementById('password-change-form');
    const changeAlert = document.getElementById('password-change-alert');
    changeForm.addEventListener('submit', async event => {
        event.preventDefault();
        const newPassword = document.getElementById('new-admin-password').value;
        const confirmPassword = document.getElementById('confirm-admin-password').value;
        if (newPassword.length < 12 || newPassword !== confirmPassword) {
            changeAlert.textContent = newPassword.length < 12 ? 'Choose a password with at least 12 characters.' : 'The passwords do not match.';
            changeAlert.classList.remove('hidden'); return;
        }
        const button = document.getElementById('password-change-submit');
        button.disabled = true; changeAlert.classList.add('hidden');
        try {
            const response = await fetch('/api/admin/change-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ newPassword }) });
            const data = await responseJson(response);
            if (!response.ok) throw new Error(data.error || 'Could not save the new password');
            changeForm.reset(); await checkSession();
        } catch (error) {
            changeAlert.textContent = error.message; changeAlert.classList.remove('hidden');
        } finally { button.disabled = false; }
    });

    async function signOut() {
        await fetch('/api/login', { method: 'DELETE' });
        document.cookie = 'hts_sid=; Path=/; Max-Age=0';
        location.reload();
    }
    document.getElementById('signout-btn').addEventListener('click', signOut);
    document.getElementById('password-change-signout').addEventListener('click', signOut);
    document.getElementById('toggle-password').addEventListener('click', () => {
        const input = document.getElementById('admin-password');
        const showing = input.type === 'text'; input.type = showing ? 'password' : 'text';
        document.getElementById('toggle-password').textContent = showing ? 'Show' : 'Hide';
    });
    document.getElementById('analytics-refresh').addEventListener('click', () => { loadDashboard(); loadTable(activeTable); });
    range.addEventListener('change', loadDashboard);
    document.querySelectorAll('.admin-tab').forEach(button => button.addEventListener('click', () => {
        document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.toggle('active', tab === button));
        document.querySelectorAll('.data-panel').forEach(panel => panel.classList.toggle('active', panel.id === `panel-${button.dataset.table}`));
        activeTable = button.dataset.table; loadTable(activeTable);
    }));
    checkSession();
    setInterval(() => {
        if (!dashboard.classList.contains('hidden')) { loadDashboard(); loadTable(activeTable); }
    }, 60000);
});
