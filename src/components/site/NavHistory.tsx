'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect } from 'react';
import { notePageView } from '@/lib/site/nav-history';

/** Records each page visited inside the site, for the Back buttons. Renders nothing. */
export default function NavHistory() {
  const pathname = usePathname();
  // A layout effect runs after the router has updated the browser history and before the page's own effects.
  useLayoutEffect(() => {
    if (pathname) notePageView(pathname);
  }, [pathname]);
  return null;
}
