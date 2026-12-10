import { CalendarDays, LogOut, ShieldCheck, Ticket } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!user) {
    return null;
  }

  const navLinkClass = (path: string) =>
    `inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
      location.pathname === path
        ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40'
        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
    }`;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/25">
            <Ticket className="h-5 w-5 text-white" aria-hidden="true" />
          </span>
          <span className="text-lg font-bold tracking-tight">StagePass</span>
        </Link>

        <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-2">
          <Link to="/" className={navLinkClass('/')}>
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            Upcoming Events
          </Link>
          <Link to="/bookings" className={navLinkClass('/bookings')}>
            <Ticket className="h-4 w-4" aria-hidden="true" />
            My Bookings
          </Link>
          {user.role === 'admin' && (
            <Link to="/admin" className={navLinkClass('/admin')}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Admin Console
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium text-slate-100">{user.name}</p>
            <p className="text-xs text-slate-400">
              {user.role === 'admin' ? 'Administrator' : 'Member'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
