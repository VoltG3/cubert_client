import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

export default function LoginPage() {
  const { status, message, loginPending, login, refreshSession } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (await login(username, password)) {
      setPassword('');
      const requestedPath = location.state && location.state.from && location.state.from.pathname;
      navigate(requestedPath === '/game' ? requestedPath : '/game', { replace: true });
    }
  }

  if (status === 'checking') return <p role="status">Checking your session…</p>;
  return (
    <section aria-labelledby="login-heading">
      <h1 id="login-heading">Cubert</h1>
      {message && <p role="alert">{message}</p>}
      {status === 'unavailable' && <button type="button" onClick={() => refreshSession(true)}>Retry session check</button>}
      <form onSubmit={submit}>
        <label>Username<input value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" required /></label>
        <label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required /></label>
        <button type="submit" disabled={loginPending}>{loginPending ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </section>
  );
}