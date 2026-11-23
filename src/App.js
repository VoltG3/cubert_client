import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import './App.css';

const Dashboard = lazy(() => import('./Dashboard'));

function App() {
  const [user, setUser] = useState(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const clearSession = useCallback(() => {
    setUser(null);
    setError('Your session has expired. Please sign in again.');
  }, []);

  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' }).then(async response => {
      if (response.ok) setUser((await response.json()).user);
      else if (response.status !== 401) setError('Failed to verify the session.');
    }).catch(() => setError('Could not connect to the server.'))
      .finally(() => setLoading(false));
  }, []);

  async function login(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to sign in.');
      setUser(data.user);
      setPassword('');
    } catch (err) {
      setError(err.message || 'Could not connect to the server.');
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error();
      setUser(null);
      setError('');
    } catch {
      setError('Failed to sign out.');
    }
  }

  return (
    <main className="App">
      {error && <p role="alert">{error}</p>}
      {user ? (
        <Suspense fallback={<p role="status">Loading game…</p>}>
          <Dashboard user={user} onExpired={clearSession} onLogout={logout} />
        </Suspense>
      ) : (
        <>
          <h1>Cubert</h1>
          <form onSubmit={login}>
            <label>Username<input value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" required /></label>
            <label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required /></label>
            <button type="submit" disabled={loading}>Sign in</button>
          </form>
        </>
      )}
    </main>
  );
}

export default App;
