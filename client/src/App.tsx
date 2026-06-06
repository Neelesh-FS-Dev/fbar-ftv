import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { useAuth } from '@/store/auth';
import { PageLoader } from '@/components/ui';
import Home from '@/pages/Home';
import Events from '@/pages/Events';
import EventDetail from '@/pages/EventDetail';
import BookingFlow from '@/pages/BookingFlow';
import Reserve from '@/pages/Reserve';
import Menu from '@/pages/Menu';
import Loyalty from '@/pages/Loyalty';
import TableEntry from '@/pages/TableEntry';
import Staff from '@/pages/Staff';
import Admin from '@/pages/Admin';

function Protected({ roles, children }: { roles: string[]; children: React.ReactNode }) {
  const { user, loading, openLogin } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) {
    openLogin();
    return <Navigate to="/" replace />;
  }
  if (!roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const init = useAuth((s) => s.init);
  useEffect(() => {
    init();
  }, [init]);

  return (
    <BrowserRouter>
      <Routes>
        {/* Standalone QR entry (no chrome) */}
        <Route path="/t/:number" element={<TableEntry />} />

        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/events" element={<Events />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/events/:id/book" element={<BookingFlow />} />
          <Route path="/reserve" element={<Reserve />} />
          <Route path="/menu" element={<Menu />} />
          <Route path="/loyalty" element={<Loyalty />} />
          <Route
            path="/staff"
            element={
              <Protected roles={['WAITER', 'BARTENDER', 'BOUNCER', 'MANAGER', 'ADMIN']}>
                <Staff />
              </Protected>
            }
          />
          <Route
            path="/admin"
            element={
              <Protected roles={['MANAGER', 'ADMIN']}>
                <Admin />
              </Protected>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
