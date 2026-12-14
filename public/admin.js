document.addEventListener('DOMContentLoaded', () => {
    const loginCard = document.getElementById('login-card');
    const passwordCard = document.getElementById('password-change-card');
    const loginAlert = document.getElementById('login-alert');
    const passwordAlert = document.getElementById('password-change-alert');

    async function responseJson(response) {
        const text = await response.text();
        try { return JSON.parse(text); }
        catch { throw new Error(`Server returned a non-JSON response (HTTP ${response.status}).`); }
    }
    function showLogin() {
        loginCard.classList.remove('hidden');
        passwordCard.classList.add('hidden');
    }
    function showPasswordChange() {
        loginCard.classList.add('hidden');
        passwordCard.classList.remove('hidden');
    }
    function loginError(message) {
        loginAlert.textContent = message;
        loginAlert.classList.remove('hidden');
    }

    async function redirectIfAuthenticated() {
        try {
            const response = await fetch('/api/admin/summary');
            if (!response.ok) return showLogin();
            const data = await responseJson(response);
            if (data.mustChangePassword) showPasswordChange();
            else location.replace('/admin/dashboard');
        } catch { showLogin(); }
    }

    document.getElementById('toggle-password').addEventListener('click', () => {
        const input = document.getElementById('admin-password');
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        document.getElementById('toggle-password').textContent = showing ? 'Show' : 'Hide';
    });

    document.getElementById('login-form').addEventListener('submit', async event => {
        event.preventDefault();
        loginAlert.classList.add('hidden');
        const button = document.getElementById('admin-submit');
        const label = document.getElementById('admin-btn-label');
        const spinner = document.getElementById('admin-spinner');
        button.disabled = true; label.classList.add('hidden'); spinner.classList.remove('hidden');
        try {
            const response = await fetch('/api/login', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: document.getElementById('admin-email').value.trim(),
                    password: document.getElementById('admin-password').value
                })
            });
            const data = await responseJson(response);
            if (!response.ok) throw new Error(data.error || 'Login failed');
            if (data.mustChangePassword) showPasswordChange();
            else location.replace('/admin/dashboard');
        } catch (error) { loginError(`Error: ${error.message}`); }
        finally { button.disabled = false; label.classList.remove('hidden'); spinner.classList.add('hidden'); }
    });

    document.getElementById('password-change-form').addEventListener('submit', async event => {
        event.preventDefault();
        passwordAlert.classList.add('hidden');
        const password = document.getElementById('new-admin-password').value;
        const confirmation = document.getElementById('confirm-admin-password').value;
        if (password.length < 12 || password !== confirmation) {
            passwordAlert.textContent = password.length < 12 ? 'Choose a password with at least 12 characters.' : 'The passwords do not match.';
            passwordAlert.classList.remove('hidden');
            return;
        }
        const button = document.getElementById('password-change-submit');
        button.disabled = true;
        try {
            const response = await fetch('/api/admin/change-password', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newPassword: password })
            });
            const data = await responseJson(response);
            if (!response.ok) throw new Error(data.error || 'Could not save the new password');
            location.replace('/admin/dashboard');
        } catch (error) {
            passwordAlert.textContent = error.message;
            passwordAlert.classList.remove('hidden');
        } finally { button.disabled = false; }
    });

    async function signOut() {
        await fetch('/api/login', { method: 'DELETE' });
        document.cookie = 'hts_sid=; Path=/; Max-Age=0';
        location.replace('/admin');
    }
    document.getElementById('password-change-signout').addEventListener('click', signOut);
    redirectIfAuthenticated();
});
