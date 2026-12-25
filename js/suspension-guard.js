// Enforce suspension in the client UX as well as database RLS/triggers.
(() => {
  const client = window.supabaseClient;
  if (!client) return;
  let checking = false;
  let stopped = false;

  async function verifyActiveAccount(session) {
    if (!session?.user?.id || checking || stopped) return;
    checking = true;
    try {
      const { data, error } = await client.rpc('account_access_allowed');
      // A transient network/API failure must not sign out a valid user; database writes
      // remain protected independently by the restrictive RLS policy and write trigger.
      if (error) {
        console.warn('Could not verify account status:', error.message);
        return;
      }
      if (data !== true) {
        stopped = true;
        await client.auth.signOut({ scope: 'local' }).catch(() => {});
        if (window.DB) {
          window.DB.currentUser = null;
          window.DB.currentHouseholdId = null;
          window.DB.members = [];
        }
        document.getElementById('app-screen')?.classList.add('hidden');
        document.getElementById('auth-screen')?.classList.remove('hidden');
        const error = document.getElementById('auth-error');
        if (error) {
          error.textContent = 'Your account has been suspended. Contact the app owner.';
          error.classList.remove('hidden');
        }
      }
    } finally {
      checking = false;
    }
  }

  client.auth.onAuthStateChange((event, session) => {
    // A suspended account is signed out locally. Reset the one-session guard when
    // the user signs out so another household account can sign in without reloading.
    if (event === 'SIGNED_OUT') {
      stopped = false;
      return;
    }
    if (['INITIAL_SESSION', 'SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event)) {
      if (event === 'SIGNED_IN') stopped = false;
      queueMicrotask(() => verifyActiveAccount(session));
    }
  });
})();
