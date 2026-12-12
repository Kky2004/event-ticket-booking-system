import type { ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PublicOnly } from './auth/PublicOnly';
import { RedirectAdmins } from './auth/RedirectAdmins';
import { RequireAdmin } from './auth/RequireAdmin';
import { RequireAuth } from './auth/RequireAuth';
import { AppLayout } from './components/layout/AppLayout';
import { AdminEventsPage } from './pages/AdminEventsPage';
import { EventsPage } from './pages/EventsPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterPage } from './pages/RegisterPage';

/**
 * The route table. It needs a router, ApiProvider and AuthProvider around it (main.tsx in the
 * browser, renderWithProviders in tests).
 *
 * - /login, /register: public; a logged-in user is redirected away
 * - /: redirects to /events (an ADMIN then goes on to /admin/events)
 * - /events, /bookings: logged-in USERs, inside AppLayout; an ADMIN is sent to /admin/events
 * - /admin/events: admins (others see the Forbidden page), inside AppLayout
 * - anything else: Not found
 *
 * @returns The routes.
 */
export function App(): ReactElement {
  return (
    <Routes>
      <Route element={<PublicOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route path="/" element={<Navigate to="/events" replace />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route element={<RedirectAdmins />}>
            <Route path="/events" element={<EventsPage />} />
            <Route path="/bookings" element={<MyBookingsPage />} />
          </Route>
          <Route element={<RequireAdmin />}>
            <Route path="/admin/events" element={<AdminEventsPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
