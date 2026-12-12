/** Public surface of the trade-counter module (Hardware store): routes, API client, hooks and shared rules. */
export { tradeRoutes } from './trade.routes.jsx';
export { tradeApi } from './api/trade.api.js';
export { useTradeAccounts, useQuotes, useQuote, useStatement, useTradeMutation } from './hooks/useTrade.js';
export { MEASURE_PRESETS, measureKind, tradeUnitPrice, fitsCredit, accountStanding, STANDING_LABEL } from './utils/trade.rules.js';
