import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/store/auth';
import { FtvLogo } from './FtvLogo';
import { LoginModal } from './LoginModal';
import { tierColor } from '@/lib/format';

const navLinks = [
  { to: '/events', label: 'Events' },
  { to: '/reserve', label: 'Reserve' },
  { to: '/menu', label: 'Menu' },
  { to: '/loyalty', label: 'FTV Coins' },
];

export function Layout() {
  const { user, openLogin, logout } = useAuth();
  const location = useLocation();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 border-b border-white/5 bg-black/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/">
            <FtvLogo />
          </Link>
          <nav className="hidden items-center gap-7 md:flex">
            {navLinks.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  `text-sm font-medium tracking-wide transition ${
                    isActive ? 'text-[#c8a96e]' : 'text-white/60 hover:text-white'
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-3">
                <Link
                  to="/loyalty"
                  className="hidden items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs sm:flex"
                >
                  <span style={{ color: tierColor[user.tier] }}>●</span>
                  <span className="font-semibold text-[#e3c98f]">{user.coins}</span>
                  <span className="text-white/40">coins</span>
                </Link>
                {['ADMIN', 'MANAGER'].includes(user.role) && (
                  <Link to="/admin" className="text-xs text-white/50 hover:text-[#c8a96e]">
                    Admin
                  </Link>
                )}
                {['WAITER', 'BARTENDER', 'BOUNCER'].includes(user.role) && (
                  <Link to="/staff" className="text-xs text-white/50 hover:text-[#c8a96e]">
                    Staff
                  </Link>
                )}
                <button
                  onClick={logout}
                  className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-white/60 hover:text-white"
                >
                  {user.name?.split(' ')[0] ?? 'Logout'}
                </button>
              </div>
            ) : (
              <button onClick={openLogin} className="btn-ghost px-4 py-1.5 text-sm">
                Login
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile bottom nav */}
      <nav className="sticky bottom-0 z-40 border-t border-white/5 bg-black/80 backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-4">
          {navLinks.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `flex flex-col items-center py-2.5 text-[11px] font-medium ${
                  isActive ? 'text-[#c8a96e]' : 'text-white/50'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </div>
      </nav>

      <footer className="border-t border-white/5 bg-black px-4 py-10 text-center text-sm text-white/40">
        <FtvLogo className="justify-center" />
        <p className="mt-3">Koregaon Park, Pune · 21+ only</p>
        <p className="mt-1 text-xs text-white/25">© {new Date().getFullYear()} F Bar by FTV. All rights reserved.</p>
      </footer>

      <LoginModal />
    </div>
  );
}
