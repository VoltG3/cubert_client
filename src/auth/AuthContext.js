import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch, resetApiSession, setUnauthorizedHandler } from '../api/client';

const AuthContext = createContext(null);
const SESSION_CHANGE_KEY = 'cubert-auth-session-change';
const LOCAL_SESSION_CHANGE_EVENT = 'cubert:auth-session-change';
const TAB_ID = `${Date.now()}-${Math.random()}`;

function broadcastSessionChange() {
  try { window.localStorage.setItem(SESSION_CHANGE_KEY, `${Date.now()}-${Math.random()}`); } catch { /* Focus revalidation remains available. */ }
  window.dispatchEvent(new CustomEvent(LOCAL_SESSION_CHANGE_EVENT, { detail: { source: TAB_ID } }));
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('checking');
  const [message, setMessage] = useState('');
  const [loginPending, setLoginPending] = useState(false);
  const requestId = useRef(0);
  const userRef = useRef(user);
  userRef.current = user;

  const expireSession = useCallback((expired = true) => {
    requestId.current += 1;
    resetApiSession();
    setUser(null);
    setStatus('unauthenticated');
    setMessage(expired ? 'Your session has expired. Please sign in again.' : '');
  }, []);

  const refreshSession = useCallback(async (initial = false) => {
    const currentRequest = ++requestId.current;
    try {
      const response = await apiFetch('/api/auth/me', { cache: 'no-store' });
      if (currentRequest !== requestId.current) return false;
      if (response.ok) {
        const data = await response.json();
        if (!data || !data.user || data.user.id === undefined || !data.user.username) throw new Error('Invalid session response.');
        setUser(data.user);
        setStatus('authenticated');
        setMessage('');
        return true;
      }
      if (response.status === 401) {
        const hadUser = Boolean(userRef.current);
        expireSession(hadUser && !initial);
        return false;
      }
      if (!userRef.current) setStatus('unavailable');
      setMessage('Could not verify the session. Please try again.');
      return false;
    } catch (error) {
      if (currentRequest !== requestId.current || error.name === 'AbortError') return false;
      if (!userRef.current) setStatus('unavailable');
      setMessage('Could not connect to the authentication server.');
      return false;
    }
  }, [expireSession]);

  useEffect(() => {
    setUnauthorizedHandler(() => expireSession(true));
    refreshSession(true);
    const onFocus = () => {
      refreshSession(false);
    };
    const onStorage = event => {
      if (event.key === SESSION_CHANGE_KEY) refreshSession(false);
    };
    const onLocalSessionChange = event => {
      if (event.detail && event.detail.source !== TAB_ID) refreshSession(false);
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);
    window.addEventListener(LOCAL_SESSION_CHANGE_EVENT, onLocalSessionChange);
    return () => {
      requestId.current += 1;
      setUnauthorizedHandler(null);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(LOCAL_SESSION_CHANGE_EVENT, onLocalSessionChange);
    };
  }, [expireSession, refreshSession]);

  const login = useCallback(async (username, password) => {
    setLoginPending(true);
    setMessage('');
    try {
      const response = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await response.json();
      if (!response.ok || !data.user) throw new Error(data.error || 'Failed to sign in.');
      setUser(data.user);
      setStatus('authenticated');
      setMessage('');
      broadcastSessionChange();
      return true;
    } catch (error) {
      if (error.name !== 'AbortError') setMessage(error.message || 'Could not connect to the server.');
      return false;
    } finally {
      setLoginPending(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      const response = await apiFetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error();
      expireSession(false);
      broadcastSessionChange();
      return true;
    } catch (_error) {
      setMessage('Failed to sign out. Your session is still active.');
      return false;
    }
  }, [expireSession]);

  const value = { user, status, message, setMessage, loginPending, login, logout, expireSession, refreshSession };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within AuthProvider.');
  return value;
}