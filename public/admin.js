document.addEventListener('DOMContentLoaded', () => {
    const loginCard = document.getElementById('login-card');
    const passwordChangeCard = document.getElementById('password-change-card');
    const dashboard = document.getElementById('dashboard');
    const signoutBtn = document.getElementById('signout-btn');
    const passwordChangeSignout = document.getElementById('password-change-signout');
    const passwordChangeForm = document.getElementById('password-change-form');
    const passwordChangeAlert = document.getElementById('password-change-alert');

    // ── Login form ──
    const form = document.getElementById('login-form');
    const emailInput = document.getElementById('admin-email');
    const passwordInput = document.getElementById('admin-password');
    const submitBtn = document.getElementById('admin-submit');
    const btnLabel = document.getElementById('admin-btn-label');
    const spinner = document.getElementById('admin-spinner');
    const alertBox = document.getElementById('login-alert');

    const togglePassword = document.getElementById('toggle-password');
    togglePassword.addEventListener('click', () => {
        const showing = passwordInput.type === 'text';
        passwordInput.type = showing ? 'password' : 'text';
        togglePassword.textContent = showing ? 'Show' : 'Hide';
        togglePassword.setAttribute('aria-pressed', String(!showing));
        passwordInput.focus();
    });

    function showAlert(message) {
        alertBox.textContent = message;
        alertBox.classList.remove('hidden');
    }

    async function responseJson(response) {
        const text = await response.text();
        try {
            return JSON.parse(text);
        } catch {
            throw new Error(`Server returned a non-JSON response (HTTP ${response.status}). The admin API may still be deploying.`);
        }
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ── Check session on load ──
    async function checkSession() {
        try {
            const res = await fetch('/api/admin/summary');
            if (res.ok) {
                const data = await responseJson(res);
                if (data.mustChangePassword) showPasswordChange();
                else {
                    showDashboard();
                    loadSummary();
                }
            } else {
                showLogin();
            }
        } catch {
            showLogin();
        }
    }

    function showLogin() {
        loginCard.classList.remove('hidden');
        passwordChangeCard.classList.add('hidden');
        dashboard.classList.add('hidden');
    }
    function showDashboard() {
        loginCard.classList.add('hidden');
        passwordChangeCard.classList.add('hidden');
        dashboard.classList.remove('hidden');
    }
    function showPasswordChange() {
        loginCard.classList.add('hidden');
        dashboard.classList.add('hidden');
        passwordChangeCard.classList.remove('hidden');
    }

    // ── Summary stats ──
    async function loadSummary() {
        try {
            const res = await fetch('/api/admin/summary');
            const data = await responseJson(res);
            if (!data.success) return;
            document.getElementById('stat-visits').textContent = data.totalVisits;
            document.getElementById('stat-events').textContent = data.totalEvents;
            document.getElementById('stat-feedback').textContent = data.totalFeedback;
            document.getElementById('stat-logins').textContent = data.totalLogins;
        } catch (e) { console.error('summary error', e); }
    }

    // ── Login submit ──
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        alertBox.classList.add('hidden');
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        if (!email || !password) { showAlert('Please enter email and password.'); return; }

        submitBtn.disabled = true;
        btnLabel.classList.add('hidden');
        spinner.classList.remove('hidden');

        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await responseJson(res);
            if (!res.ok) throw new Error(data.error || 'Login failed');
            await checkSession();
        } catch (err) {
            showAlert('Error: ' + err.message);
        } finally {
            submitBtn.disabled = false;
            btnLabel.classList.remove('hidden');
            spinner.classList.add('hidden');
        }
    });

    passwordChangeForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        passwordChangeAlert.classList.add('hidden');
        const newPassword = document.getElementById('new-admin-password').value;
        const confirmPassword = document.getElementById('confirm-admin-password').value;
        if (newPassword.length < 12) {
            passwordChangeAlert.textContent = 'Choose a password with at least 12 characters.';
            passwordChangeAlert.classList.remove('hidden');
            return;
        }
        if (newPassword !== confirmPassword) {
            passwordChangeAlert.textContent = 'The passwords do not match.';
            passwordChangeAlert.classList.remove('hidden');
            return;
        }

        const submit = document.getElementById('password-change-submit');
        submit.disabled = true;
        try {
            const res = await fetch('/api/admin/change-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newPassword })
            });
            const data = await responseJson(res);
            if (!res.ok) throw new Error(data.error || 'Could not save the new password');
            passwordChangeForm.reset();
            await checkSession();
        } catch (error) {
            passwordChangeAlert.textContent = error.message;
            passwordChangeAlert.classList.remove('hidden');
        } finally {
            submit.disabled = false;
        }
    });

    checkSession();
    // ── Load a table ──
    window.loadTable = async (table) => {
        try {
            const res = await fetch(`/api/admin/analytics?table=${table}&limit=200`);
            const data = await responseJson(res);
            const tbody = document.querySelector(`#tbl-${table} tbody`);
            tbody.innerHTML = '';
            if (!data.success || !data.data || data.data.length === 0) {
                tbody.innerHTML = `<tr><td colspan="100%" class="empty">No records yet.</td></tr>`;
                return;
            }
            for (const row of data.data) {
                const tr = document.createElement('tr');
                if (table === 'visits') {
                    tr.innerHTML = `
                        <td>${escapeHtml(row.created_at || '')}</td>
                        <td>${escapeHtml(row.ip || '')}</td>
                        <td><span class="country-badge">${escapeHtml(row.country || '')}</span></td>
                        <td>${escapeHtml(row.path || '')}</td>
                        <td>${escapeHtml(row.method || '')}</td>
                        <td>${escapeHtml(row.statusCode || '')}</td>
                        <td>${escapeHtml((row.userAgent || '').slice(0, 60))}</td>
                    `;
                } else if (table === 'events') {
                    tr.innerHTML = `
                        <td>${escapeHtml(row.created_at || '')}</td>
                        <td><span class="country-badge">${escapeHtml(row.country || '')}</span></td>
                        <td>${escapeHtml(row.event || '')}</td>
                        <td>${escapeHtml(row.category || '')}</td>
                        <td>${escapeHtml(row.label || '')}</td>
                        <td>${escapeHtml(row.value || '')}</td>
                        <td>${escapeHtml(row.path || '')}</td>
                    `;
                } else if (table === 'feedback') {
                    tr.innerHTML = `
                        <td>${escapeHtml(row.created_at || '')}</td>
                        <td>${escapeHtml(row.rating || '')}/5</td>
                        <td><span class="country-badge">${escapeHtml(row.country || '')}</span></td>
                        <td>${escapeHtml(row.message || '')}</td>
                        <td>${escapeHtml(row.email || '')}</td>
                        <td>${escapeHtml(row.page || '')}</td>
                    `;
                } else if (table === 'logins') {
                    tr.innerHTML = `
                        <td>${escapeHtml(row.created_at || '')}</td>
                        <td>${escapeHtml(row.email || '')}</td>
                        <td><span class="country-badge">${escapeHtml(row.country || '')}</span></td>
                        <td>${escapeHtml(row.success ? 'Yes' : 'No')}</td>
                    `;
                }
                tbody.appendChild(tr);
            }
        } catch (e) { console.error('loadTable error', e); }
    };

    // ── Tab switching ──
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
            loadTable(btn.dataset.tab);
        });
    });

    // ── Sign out ──
    signoutBtn.addEventListener('click', () => {
        fetch('/api/login', { method: 'DELETE' }).then(() => {
            document.cookie = 'hts_sid=; Path=/; Max-Age=0';
            location.reload();
        });
    });
    passwordChangeSignout.addEventListener('click', () => {
        fetch('/api/login', { method: 'DELETE' }).then(() => location.reload());
    });
});
