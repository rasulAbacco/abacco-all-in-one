import { useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { KioskPage } from './pages/KioskPage.jsx';
import { TableOrderPage } from './pages/TableOrderPage.jsx';
import { PayDonePage } from './pages/PayDonePage.jsx';
import './kiosk.css';

/**
 * Guest-facing self-order app (/kiosk on a paired kiosk, /order/<code> from a table QR). A separate lazy chunk with
 * its own query cache and no staff auth provider: no staff session is loaded, refreshed or sent from these screens.
 */
export function SelfOrderApp() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true, staleTime: 15_000 } } }));
  return (
    <QueryClientProvider client={client}>
      <Routes>
        <Route path="/kiosk" element={<KioskPage />} />
        <Route path="/order/:code" element={<TableOrderPage />} />
        <Route path="/pay-done" element={<PayDonePage />} />
      </Routes>
    </QueryClientProvider>
  );
}

/** Paths served by the self-order app instead of the staff app. */
export const isSelfOrderPath = (pathname) => pathname === '/kiosk' || pathname === '/pay-done' || pathname.startsWith('/order/');
