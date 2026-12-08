/** Public surface of the counter-service module (Coffee shop): routes, API client, hooks, helpers and POS widgets. */
export { counterRoutes } from './counter.routes.jsx';
export { counterApi } from './api/counter.api.js';
export { usePickupBoard, useCollected, useUsual, useStamps } from './hooks/useCounter.js';
export { applyTip, tipChoices } from './utils/tip.js';
export { cupLabels, labelsDocument } from './utils/cupLabels.js';
export { linesWithReward, stampProgress, usualToDraft } from './utils/stamps.js';
export { TipPrompt } from './components/TipPrompt.jsx';
export { StampCard } from './components/StampCard.jsx';
export { UsualPanel } from './components/UsualPanel.jsx';
export { PickupStrip } from './components/PickupStrip.jsx';
