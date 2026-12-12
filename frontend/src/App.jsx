import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './shared/auth/AuthContext.jsx';
import { NAV, navFor } from './shared/config/navigation.js';
import { Spinner } from './shared/ui/index.jsx';
import { AppShell } from './layout/AppShell.jsx';
import { Register } from './pages/auth/Register.jsx';
import { SelectBusiness } from './pages/auth/SelectBusiness.jsx';
import { Dashboard } from './pages/back-office/Dashboard.jsx';
import { ResourcePage } from './pages/back-office/ResourcePage.jsx';
import { RESOURCES } from './pages/back-office/resources.js';
import { QueryProvider, TenantCacheGuard } from './app/providers/QueryProvider.jsx';
import { restaurantRoutes } from './engines/food/platforms/restaurant/index.js';
import { coffeeShopRoutes } from './engines/food/platforms/coffee-shop/index.js';
import { pubBarRoutes } from './engines/food/platforms/pub-bar/index.js';
import { juiceCenterRoutes } from './engines/food/platforms/juice-center/index.js';
import { fastFoodRoutes } from './engines/food/platforms/fast-food/index.js';
import { pickupRoutes } from './engines/food/modules/pickup/index.js';
import { hardwareStoreRoutes } from './engines/retail/platforms/hardware-store/index.js';
import { businessesRoutes } from './core/businesses/index.js';
import { subscriptionsRoutes } from './core/subscriptions/index.js';
import { catalogRoutes } from './core/catalog/index.js';
import { inventoryRoutes } from './core/inventory/index.js';
import { vendorsRoutes } from './core/vendors/index.js';
import { purchasingRoutes } from './core/purchasing/index.js';
import { billingRoutes } from './core/billing/index.js';
import { shiftsRoutes } from './core/shifts/index.js';
import { crmRoutes } from './core/crm/index.js';
import { reportsRoutes } from './core/reports/index.js';
import { integrationsRoutes } from './core/integrations/index.js';
import { usersRoutes } from './core/users/index.js';
import { marketingRoutes, PublicLayout, SignInPage } from './core/marketing/index.js';

// Engine screens are split into their own chunks: a supermarket till never downloads the clinic code.
const named = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] })));
const RetailPos = named(() => import('./engines/retail/RetailPos.jsx'), 'RetailPos');
const PriceChanges = named(() => import('./engines/retail/PriceChanges.jsx'), 'PriceChanges');
const Picking = named(() => import('./engines/retail/Picking.jsx'), 'Picking');
const Lanes = named(() => import('./engines/retail/Lanes.jsx'), 'Lanes');
const FrontDesk = named(() => import('./engines/special/FrontDesk.jsx'), 'FrontDesk');
const Patients = named(() => import('./engines/health/Patients.jsx'), 'Patients');
const PatientChart = named(() => import('./engines/health/PatientChart.jsx'), 'PatientChart');
const Schedule = named(() => import('./engines/health/Schedule.jsx'), 'Schedule');
const Beds = named(() => import('./engines/health/Beds.jsx'), 'Beds');
const HealthBilling = named(() => import('./engines/health/HealthBilling.jsx'), 'HealthBilling');
const Compliance = named(() => import('./engines/health/Compliance.jsx'), 'Compliance');
const Orders = named(() => import('./pages/back-office/Orders.jsx'), 'Orders');
const Cash = named(() => import('./pages/back-office/Cash.jsx'), 'Cash');
const Staff = named(() => import('./pages/back-office/Staff.jsx'), 'Staff');
const Reports = named(() => import('./pages/back-office/Reports.jsx'), 'Reports');
const Settings = named(() => import('./pages/back-office/Settings.jsx'), 'Settings');
const PlatformApp = named(() => import('./platform/PlatformApp.jsx'), 'PlatformApp');
// Guest self-order screens (kiosk, table QR): own chunk, no staff auth provider.
const SelfOrderApp = named(() => import('./engines/food/modules/kiosk/SelfOrderApp.jsx'), 'SelfOrderApp');
const isSelfOrderPath = (p) => p === '/kiosk' || p === '/pay-done' || p.startsWith('/order/');

export const PLATFORM_PATH = (import.meta.env.VITE_PLATFORM_PATH || '/abacco-hq').replace(/\/$/, '');

/** Config-driven CRUD screens: menu path → resource config. */
const RESOURCE_ROUTES = {
  '/products': 'products',
  '/customers': 'customers', '/expenses': 'expenses', '/hotel/rooms': 'hotelRooms',
  '/hotel/housekeeping': 'housekeeping', '/liquor/licences': 'liquorLicences', '/liquor/deliveries': 'liquorDeliveries', '/liquor/excise': 'liquorExcise',
  '/retail/service-jobs': 'serviceJobs', '/retail/trade-ins': 'tradeIns', '/retail/produce': 'produce',
};

/** Food-engine screens (lazy chunks): full-screen tills / kitchen boards, and back-office pages inside the shell. */
const FOOD_POS = restaurantRoutes.find((r) => r.path === '/pos').element;
/** Counter-service till (Coffee shop, Juice center, Fast food: pay first, order numbers, stamp card), for platforms whose config has counterService. */
const COUNTER_POS = coffeeShopRoutes.find((r) => r.path === '/pos').element;
/** Bar till (Pub & bar: tab rail, happy hour; tables open the restaurant POS), for platforms whose config has barService. */
const BAR_POS = pubBarRoutes.find((r) => r.path === '/pos').element;
// Pickup screen (customer order-status TV + staff pickup counter): every food platform whose config has pickupScreen.
const FOOD_ROUTES = [...restaurantRoutes, ...coffeeShopRoutes.filter((r) => r.path !== '/pos'), ...pubBarRoutes.filter((r) => r.path !== '/pos'), ...juiceCenterRoutes,
  ...fastFoodRoutes.filter((r) => !pickupRoutes.includes(r)), ...pickupRoutes];
const FOOD_FULL = FOOD_ROUTES.filter((r) => r.layout === 'full' && r.path !== '/pos');
const FOOD_SHELL = FOOD_ROUTES.filter((r) => r.layout === 'shell');
/** Core screens a food business sees as an engine screen instead (Products → menu cards grouped by category). */
const FOOD_REPLACES = Object.fromEntries(FOOD_SHELL.filter((r) => r.replaces).map((r) => [r.replaces, r.element]));
/** Core screens inside the shell: add business (owner), plan & billing, Stripe return page, categories, inventory, suppliers, purchase orders. */
/** Retail-engine screens inside the shell (Hardware store: quotes, contractor accounts). */
const RETAIL_SHELL = [...hardwareStoreRoutes];
const CORE_SHELL = [...businessesRoutes, ...subscriptionsRoutes, ...catalogRoutes, ...inventoryRoutes, ...vendorsRoutes, ...purchasingRoutes, ...billingRoutes, ...shiftsRoutes, ...crmRoutes, ...reportsRoutes, ...integrationsRoutes, ...usersRoutes];

const Loading = () => <div className="grid h-screen place-items-center"><Spinner /></div>;

function RequireSession({ children }) {
  const { status, ent } = useAuth();
  const loc = useLocation();
  if (status === 'loading') return <Loading />;
  if (status !== 'ready') return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (!ent) return <Navigate to="/select-business" replace />;
  return children;
}

/** The server enforces permissions and modules on every call; this only hides screens the user cannot use. */
function Allowed({ path, children }) {
  const { ent, can } = useAuth();
  const item = NAV.find((n) => n.to === path);
  if (item && !navFor(ent, can).some((n) => n.to === path)) {
    return <div className="rounded-2xl border bg-white p-6 text-sm text-slate-600 dark:bg-[#151918] dark:text-slate-300">This screen is not available for your role, plan or business type.</div>;
  }
  return children;
}

function Pos() {
  const { ent } = useAuth();
  const mode = ent.typeConfig?.posMode;
  if (mode === 'retail') return <RetailPos />;
  if (mode === 'counter' && ent.typeConfig?.counterService) return COUNTER_POS;
  if (mode === 'restaurant' && ent.typeConfig?.barService) return BAR_POS;
  if (mode === 'restaurant' || mode === 'counter') return FOOD_POS;
  return <Navigate to="/dashboard" replace />;
}

/** Config-driven resource screen, unless the business's engine has its own screen for that path. */
function ResourceScreen({ path, resource }) {
  const { ent } = useAuth();
  if (ent?.engine === 'food' && FOOD_REPLACES[path]) return FOOD_REPLACES[path];
  return <ResourcePage key={resource} config={RESOURCES[resource]} />;
}

const g = (path, el) => <Route key={path} path={path.slice(1)} element={<Allowed path={path}>{el}</Allowed>} />;

export function TenantRoutes() {
  return (
    <Routes>
      {/* Public website (no session): Home, About, Platforms, Industries, Features, Help, Pricing, Why choose us. */}
      <Route element={<PublicLayout />}>
        {marketingRoutes.map((r) => <Route key={r.path} path={r.path} element={r.element} />)}
      </Route>
      {/* Sign In: same AuthContext login/MFA/session as before, new design. */}
      <Route path="/login" element={<SignInPage />} />
      <Route path="/register" element={<Register />} />
      <Route path="/select-business" element={<SelectBusiness />} />
      <Route path="/pos" element={<RequireSession><Allowed path="/pos"><Pos /></Allowed></RequireSession>} />
      {FOOD_FULL.map((r) => <Route key={r.path} path={r.path} element={<RequireSession><Allowed path={r.path}>{r.element}</Allowed></RequireSession>} />)}
      {/* Signed-in app: pathless layout, so "/" stays the public home page and every app path keeps its URL. */}
      <Route element={<RequireSession><AppShell /></RequireSession>}>
        <Route path="dashboard" element={<Dashboard />} />
        {CORE_SHELL.map((r) => g(r.path, r.element))}
        {FOOD_SHELL.map((r) => g(r.path, r.element))}
        {RETAIL_SHELL.map((r) => g(r.path, r.element))}
        {g('/hotel/front-desk', <FrontDesk />)}
        {g('/health/schedule', <Schedule />)}
        {g('/health/patients', <Patients />)}
        <Route path="health/patients/:id" element={<Allowed path="/health/patients"><PatientChart /></Allowed>} />
        {g('/health/beds', <Beds />)}
        {g('/health/billing', <HealthBilling />)}
        {g('/health/compliance', <Compliance />)}
        {g('/retail/price-changes', <PriceChanges />)}
        {g('/retail/picking', <Picking />)}
        {g('/retail/lanes', <Lanes />)}
        {g('/orders', <Orders />)}
        {g('/cash', <Cash />)}
        {g('/staff', <Staff />)}
        {g('/reports', <Reports />)}
        {g('/settings', <Settings />)}
        {Object.entries(RESOURCE_ROUTES).map(([path, key]) => g(path, <ResourceScreen path={path} resource={key} />))}
        <Route path="*" element={<div className="p-6 text-sm text-slate-600 dark:text-slate-300">Page not found.</div>} />
      </Route>
    </Routes>
  );
}

export function App() {
  const isPlatform = window.location.pathname === PLATFORM_PATH || window.location.pathname.startsWith(`${PLATFORM_PATH}/`);
  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
        {/* Platform Admin is a separate app with its own login and token; tenant auth is never loaded there. */}
        {/* Self-order (kiosk / table QR) runs without the staff session: guests never touch staff auth. */}
        {isPlatform ? <PlatformApp basePath={PLATFORM_PATH} /> : isSelfOrderPath(window.location.pathname) ? <SelfOrderApp /> : <QueryProvider><AuthProvider><TenantCacheGuard><TenantRoutes /></TenantCacheGuard></AuthProvider></QueryProvider>}
      </Suspense>
    </BrowserRouter>
  );
}
