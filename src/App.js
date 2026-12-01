import { useCallback } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import './App.css';
import { AuthProvider, useAuth } from './auth/AuthContext';
import LoginPage from './auth/LoginPage';
import Dashboard from './Dashboard';

function AuthenticatedGame() {
  const { status, user, expireSession, logout, message, refreshSession } = useAuth();
  const location = useLocation();
  const handleExpired = useCallback(() => expireSession(true), [expireSession]);
  if (status === 'checking') return <p role="status">Verifying your session…</p>;
  if (status === 'unavailable') return <section><p role="alert">{message}</p><button onClick={() => refreshSession(true)}>Retry session check</button></section>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return (
    <>
      {message && <p role="alert">{message}</p>}
      <Dashboard key={String(user.id)} user={user} onExpired={handleExpired} onLogout={logout} />
    </>
  );
}

function LoginRoute() {
  const { user, status } = useAuth();
  if (user && status === 'authenticated') return <Navigate to="/game" replace />;
  return <LoginPage />;
}

function RootRoute() {
  const { user, status } = useAuth();
  if (status === 'checking') return <p role="status">Verifying your session…</p>;
  if (status === 'unavailable') return <LoginPage />;
  return <Navigate to={user ? '/game' : '/login'} replace />;
}

function AppRoutes() {
  return (
    <main className="App">
      <Routes>
        <Route path="/" element={<RootRoute />} />
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/game" element={<AuthenticatedGame />} />
        <Route path="/dashboard" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </main>
  );
}

export default function App() {
  return <BrowserRouter><AuthProvider><AppRoutes /></AuthProvider></BrowserRouter>;
}
