import BubbleRunner from './BubbleRunner';

export default function Dashboard({ user, onExpired, onLogout }) {
  return <BubbleRunner user={user} onExpired={onExpired} onLogout={onLogout} />;
}