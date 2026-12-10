/** Public surface of the bar-service module (Pub & bar): routes, API client, hooks, helpers and till widgets. */
export { barRoutes } from './bar.routes.jsx';
export { barApi } from './api/bar.api.js';
export { useTabs, useHappyNow, useHappyHours, useBarStock, useBarMutation } from './hooks/useBar.js';
export { previewLinePrice, limitUse, railTabs, roundLines, since } from './utils/barTill.js';
export { TabRail } from './components/TabRail.jsx';
export { OpenTabModal } from './components/OpenTabModal.jsx';
export { HappyHourBanner } from './components/HappyHourBanner.jsx';
