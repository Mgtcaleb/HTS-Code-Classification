document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('login-form');
    const emailInput = document.getElementById('login-email');
    const passwordInput = document.getElementById('login-password');
    const rememberMe = document.getElementById('remember-me');
    const togglePassword = document.getElementById('toggle-password');
    const submitBtn = document.getElementById('login-submit');
    const btnLabel = document.getElementById('login-btn-label');
    const spinner = document.getElementById('login-spinner');
    const alertBox = document.getElementById('login-alert');
    const noticeBox = document.getElementById('login-notice');
    const emailError = document.getElementById('email-error');
    const passwordError = document.getElementById('password-error');

    // Only allow same-site relative redirect targets (e.g. / or /#classify).
    const nextParam = new URLSearchParams(window.location.search).get('next');
    const safeNext = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/';

    // Prefill a remembered email from a previous demo login.
    try {
        const remembered = localStorage.getItem('hts_remembered_email');
        if (remembered) {
            emailInput.value = remembered;
            rememberMe.checked = true;
        }
    } catch { /* storage unavailable — ignore */ }

    function showNotice(message) {
        noticeBox.textContent = message;
        noticeBox.classList.remove('hidden');
        alertBox.classList.add('hidden');
    }

    function setInvalid(input, errorEl) {
        input.setAttribute('aria-invalid', 'true');
        errorEl.classList.remove('hidden');
    }

    function clearInvalid(input, errorEl) {
        input.removeAttribute('aria-invalid');
        errorEl.classList.add('hidden');
    }

    [emailInput, passwordInput].forEach((input) => {
        input.addEventListener('input', () => {
            clearInvalid(input, input === emailInput ? emailError : passwordError);
            alertBox.classList.add('hidden');
        });
    });

    togglePassword.addEventListener('click', () => {
        const showing = passwordInput.type === 'text';
        passwordInput.type = showing ? 'password' : 'text';
        togglePassword.textContent = showing ? 'Show' : 'Hide';
        togglePassword.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
        togglePassword.setAttribute('aria-pressed', String(!showing));
        passwordInput.focus();
    });

    // Placeholder links/buttons (forgot password, sign-up, SSO) — demo only.
    document.querySelectorAll('[data-placeholder-link]').forEach((link) => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            showNotice(`${link.dataset.placeholderLink} isn't wired up yet — this is a design demo.`);
        });
    });
    document.querySelectorAll('.login-sso-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            showNotice(`${btn.dataset.provider} sign-in isn't wired up yet — this is a design demo.`);
        });
    });

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        clearInvalid(emailInput, emailError);
        clearInvalid(passwordInput, passwordError);
        alertBox.classList.add('hidden');

        let firstInvalid = null;
        const email = emailInput.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setInvalid(emailInput, emailError);
            firstInvalid = emailInput;
        }
        if (!passwordInput.value) {
            setInvalid(passwordInput, passwordError);
            firstInvalid = firstInvalid || passwordInput;
        }
        if (firstInvalid) {
            alertBox.textContent = 'Please fix the highlighted field' + (email && passwordInput.value ? '' : 's') + ' and try again.';
            alertBox.classList.remove('hidden');
            firstInvalid.focus();
            return;
        }

        // DEMO ONLY: no account is verified. Swap this block for a real
        // auth call (e.g. Supabase signInWithPassword) when backend auth lands.
        submitBtn.disabled = true;
        btnLabel.classList.add('hidden');
        spinner.classList.remove('hidden');
        try {
            if (rememberMe.checked) localStorage.setItem('hts_remembered_email', email);
            else localStorage.removeItem('hts_remembered_email');
            sessionStorage.setItem('hts_demo_email', email);
        } catch { /* storage unavailable — ignore */ }

        setTimeout(() => {
            window.location.href = safeNext;
        }, 700);
    });
});
