import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const QuotesPage = page(() => import('./pages/QuotesPage.jsx'), 'QuotesPage');
const QuoteEditorPage = page(() => import('./pages/QuoteEditorPage.jsx'), 'QuoteEditorPage');
const TradeAccountsPage = page(() => import('./pages/TradeAccountsPage.jsx'), 'TradeAccountsPage');

/** Trade counter screens (Hardware store). Navigation shows them when the quotes / tradeAccounts modules are on. */
export const tradeRoutes = [
  { path: '/retail/quotes', layout: 'shell', element: <QuotesPage /> },
  { path: '/retail/quotes/:id', layout: 'shell', element: <QuoteEditorPage />, nav: '/retail/quotes' },
  { path: '/retail/trade-accounts', layout: 'shell', element: <TradeAccountsPage /> },
];
