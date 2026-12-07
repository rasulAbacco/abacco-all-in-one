import { lazy } from 'react';

// Public website pages: their own chunks, so tills and back-office screens never download them.
const named = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] })));
const HomePage = named(() => import('./pages/HomePage.jsx'), 'HomePage');
const AboutPage = named(() => import('./pages/AboutPage.jsx'), 'AboutPage');
const ServicesPage = named(() => import('./pages/ServicesPage.jsx'), 'ServicesPage');
const IndustriesPage = named(() => import('./pages/IndustriesPage.jsx'), 'IndustriesPage');
const FeaturesPage = named(() => import('./pages/FeaturesPage.jsx'), 'FeaturesPage');
const HelpPage = named(() => import('./pages/HelpPage.jsx'), 'HelpPage');
const PricingPage = named(() => import('./pages/PricingPage.jsx'), 'PricingPage');
const WhyChooseUsPage = named(() => import('./pages/WhyChooseUsPage.jsx'), 'WhyChooseUsPage');

export const PublicLayout = named(() => import('../../layouts/PublicLayout.jsx'), 'PublicLayout');
export const SignInPage = named(() => import('./pages/SignInPage.jsx'), 'SignInPage');

/** Public website routes (inside PublicLayout). No session needed; /login is the Sign In page (own full-screen layout). */
export const marketingRoutes = [
  { path: '/', element: <HomePage /> },
  { path: '/about', element: <AboutPage /> },
  { path: '/services', element: <ServicesPage /> },
  { path: '/industries', element: <IndustriesPage /> },
  { path: '/features', element: <FeaturesPage /> },
  { path: '/help', element: <HelpPage /> },
  { path: '/pricing', element: <PricingPage /> },
  { path: '/why-choose-us', element: <WhyChooseUsPage /> },
];

export const MARKETING_PATHS = marketingRoutes.map((r) => r.path);
