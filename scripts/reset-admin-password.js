require('dotenv').config();
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

async function main() {
    const email = String(process.argv[2] || '').trim().toLowerCase();
    const supabaseUrl = String(process.env.SUPABASE_URL || '').trim();
    const adminKey = String(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

    if (!email) throw new Error('Usage: node scripts/reset-admin-password.js <admin-email>');
    if (!supabaseUrl || !adminKey) {
        throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in your local environment first.');
    }

    const db = createClient(supabaseUrl, adminKey, {
        auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: user, error: lookupError } = await db
        .from('admin_users')
        .select('id,email,is_active')
        .eq('email', email)
        .maybeSingle();

    if (lookupError) throw new Error(`Could not look up admin account: ${lookupError.message}`);
    if (!user) throw new Error(`No admin account exists for ${email}.`);
    if (user.is_active === false) throw new Error('This admin account is disabled; enable it before resetting the password.');

    const temporaryPassword = crypto.randomBytes(18).toString('base64url');
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);
    const { error: updateError } = await db
        .from('admin_users')
        .update({ password_hash: passwordHash, must_change_password: true })
        .eq('id', user.id);

    if (updateError) throw new Error(`Could not reset admin password: ${updateError.message}`);
    console.log(`Temporary password for ${user.email}: ${temporaryPassword}`);
    console.log('It can be used once; the admin page will require a replacement password at first sign-in.');
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
