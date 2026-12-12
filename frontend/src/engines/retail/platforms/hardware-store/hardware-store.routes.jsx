import { tradeRoutes } from '../../modules/trade/index.js';

/**
 * Hardware store platform (retail engine). Its till is the shared retail POS (barcode scanning, held bills, returns,
 * stock), which App mounts on /pos for every platform with posMode 'retail'; on it, cut-to-length and loose items
 * (cable by the metre, nails by the kg) open a length / weight dialog, and a contractor on the bill gets trade prices
 * and can be charged on account within their credit limit. This adds the trade-counter screens: quotes that turn
 * into invoices, and contractor accounts with terms and statements. Service jobs, purchasing, promotions and
 * reports are the shared retail and core modules.
 */
export const hardwareStoreRoutes = [...tradeRoutes];
