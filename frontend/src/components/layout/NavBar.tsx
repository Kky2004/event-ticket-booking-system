import { useEffect, useId, useState } from 'react';
import type { ReactElement } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import type { Role, User } from '../../api/types';
import { useAuth } from '../../auth/authContext';
import { ADMIN_HOME, homeFor } from '../../auth/redirect';
import { cx } from '../../lib/cx';
import { BrandMark } from '../ui/BrandMark';
import { Button } from '../ui/Button';

interface NavItem {
  to: string;
  label: string;
}

const USER_LINKS: readonly NavItem[] = [
  { to: '/events', label: 'Events' },
  { to: '/bookings', label: 'My Bookings' },
];

const ADMIN_LINKS: readonly NavItem[] = [{ to: ADMIN_HOME, label: 'Admin' }];

const ROLE_LABELS: Record<Role, string> = { USER: 'User', ADMIN: 'Admin' };

/**
 * The page links for a role: a USER gets Events and My Bookings; an ADMIN, who uses only the
 * admin area, gets just Admin. The backend still checks the role on every admin request.
 *
 * @param role - The signed-in user's role.
 * @returns The links in display order.
 */
function linksFor(role: Role): readonly NavItem[] {
  return role === 'ADMIN' ? ADMIN_LINKS : USER_LINKS;
}

/**
 * The top bar: brand (to the role's start page), page links (Events and My Bookings for a
 * USER, only Admin for an ADMIN), the user's name and role, Logout,
 * and a menu button that opens the same links on small screens.
 *
 * @returns The navigation bar.
 */
export function NavBar(): ReactElement {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  const handleLogout = () => {
    setMenuOpen(false);
    void navigate('/login', { replace: true });
    logout();
  };

  const links = user === null ? [] : linksFor(user.role);

  return (
    <header className="bg-night-gradient sticky top-0 z-30 border-b border-white/10 text-white shadow-soft">
      <div className="page flex h-16 items-center justify-between gap-4">
        <nav aria-label="Main" className="flex flex-1 items-center justify-between gap-6">
          <Link to={homeFor(user?.role ?? 'USER')} className="focus-ring-dark rounded-lg">
            <BrandMark />
          </Link>
          <ul className="hidden flex-1 items-center gap-1 md:flex">
            {links.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    cx(
                      'focus-ring-dark rounded-full px-4 py-2 text-sm font-semibold motion-safe:transition-colors',
                      isActive
                        ? 'bg-white/15 text-white ring-1 ring-white/20'
                        : 'text-night-200 hover:bg-white/10 hover:text-white',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
          {user !== null && (
            <div className="hidden items-center gap-3 md:flex">
              <UserBadge user={user} />
              <Button variant="on-dark" size="sm" onClick={handleLogout}>
                Log out
              </Button>
            </div>
          )}
        </nav>
        <button
          type="button"
          className="focus-ring-dark inline-flex size-10 items-center justify-center rounded-xl text-white hover:bg-white/10 md:hidden"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls={menuId}
          onClick={() => {
            setMenuOpen((open) => !open);
          }}
        >
          <MenuIcon open={menuOpen} />
        </button>
      </div>
      {menuOpen && (
        <nav
          id={menuId}
          aria-label="Mobile"
          className="border-t border-white/10 bg-night-950/60 motion-safe:animate-rise md:hidden"
        >
          <ul className="page space-y-1 py-3">
            {links.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={() => {
                    setMenuOpen(false);
                  }}
                  className={({ isActive }) =>
                    cx(
                      'focus-ring-dark block rounded-xl px-3 py-2.5 text-base font-semibold',
                      isActive
                        ? 'bg-white/15 text-white'
                        : 'text-night-200 hover:bg-white/10 hover:text-white',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
          {user !== null && (
            <div className="page flex items-center justify-between gap-3 border-t border-white/10 py-3">
              <UserBadge user={user} />
              <Button variant="on-dark" size="sm" onClick={handleLogout}>
                Log out
              </Button>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}

/** The signed-in user's name with a role badge. */
function UserBadge({ user }: { user: User }): ReactElement {
  return (
    <div role="group" aria-label="Signed in user" className="flex min-w-0 items-center gap-2">
      <span className="truncate text-sm font-medium text-white">{user.name}</span>
      <span
        className={cx(
          'rounded-full px-2 py-0.5 text-xs font-semibold',
          user.role === 'ADMIN'
            ? 'bg-highlight/15 text-highlight ring-1 ring-highlight/30'
            : 'bg-white/10 text-night-200',
        )}
      >
        {ROLE_LABELS[user.role]}
      </span>
    </div>
  );
}

/** Hamburger icon, or a cross while the menu is open. */
function MenuIcon({ open }: { open: boolean }): ReactElement {
  return (
    <svg
      className="size-6"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
    </svg>
  );
}
