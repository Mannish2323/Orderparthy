const button = document.getElementById('check-connection');
const state = document.getElementById('connection-state');
const heading = document.getElementById('status-heading');
const detail = document.getElementById('status-detail');
const lastChecked = document.getElementById('last-checked');

button.addEventListener('click', async () => {
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  state.dataset.state = 'checking';
  heading.textContent = 'Checking connection…';
  detail.textContent = 'Waiting for the API and database to respond.';
  try {
    const response = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: 'application/json' },
    });
    const result = await response.json();
    if (!response.ok || result.status !== 'ok' || result.service !== 'orderparthy' || result.database !== 'connected') {
      throw new Error('connection_unavailable');
    }
    state.dataset.state = 'connected';
    heading.textContent = 'Connected successfully';
    detail.textContent = 'The live API reached Supabase and completed the database check.';
  } catch {
    state.dataset.state = 'unavailable';
    heading.textContent = 'Connection unavailable';
    detail.textContent = 'The check could not complete. Review the deployment configuration or try again.';
  } finally {
    lastChecked.textContent = `Last checked ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date())}`;
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
});
