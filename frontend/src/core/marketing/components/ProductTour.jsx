import { useState } from 'react';
import { MkIcon } from './MkIcon.jsx';
import { Stage3D } from './Stage3D.jsx';
import { InventoryMockup, KitchenMockup, ReportsMockup, RestaurantMockup } from './mockups/ProductMockups.jsx';

const TABS = [
  { key: 'pos', icon: 'pos', title: 'Point of sale', text: 'Tables, orders, add-ons and split bills from one fast screen.', el: <RestaurantMockup /> },
  { key: 'kitchen', icon: 'kitchen', title: 'Kitchen display', text: 'Tickets flow from New to Ready, by station, without paper.', el: <KitchenMockup /> },
  { key: 'inventory', icon: 'inventory', title: 'Inventory', text: 'Live stock levels, low-stock alerts and purchase orders.', el: <InventoryMockup /> },
  { key: 'reports', icon: 'reports', title: 'Reports', text: 'Sales, margins and channels at a glance.', el: <ReportsMockup /> },
];

/** Interactive product tour: pick a module on the left, the matching screen appears on the right. */
export function ProductTour() {
  const [active, setActive] = useState(0);
  const tab = TABS[active];
  return (
    <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
      <div role="tablist" aria-label="Product tour" aria-orientation="vertical" className="space-y-2">
        {TABS.map((t, i) => (
          <button key={t.key} type="button" role="tab" aria-selected={i === active} onClick={() => setActive(i)}
            className={`group flex w-full items-start gap-4 rounded-xl border p-4 text-left transition ${i === active ? 'border-[#C5CCD8] bg-white shadow-[0_20px_40px_-28px_rgba(10,26,63,.5)] dark:border-white/15 dark:bg-[#0E1628]' : 'border-transparent hover:bg-white/60 dark:hover:bg-white/[.03]'}`}>
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg transition ${i === active ? 'bg-[#13307A] text-white dark:bg-white dark:text-[#0A1A3F]' : 'bg-[#EEF1F6] text-slate-500 dark:bg-white/5 dark:text-slate-400'}`}><MkIcon name={t.icon} /></span>
            <span><span className="block font-semibold text-[#0A1A3F] dark:text-white">{t.title}</span><span className="mt-0.5 block text-sm text-slate-500 dark:text-[#98A2B6]">{t.text}</span></span>
          </button>
        ))}
      </div>
      <div role="tabpanel" className="px-4 py-8 sm:px-10">
        <div key={tab.key} className="mk-page"><Stage3D variant="mk-tilt-soft" label={`${tab.title} screen (illustration with sample data)`}>{tab.el}</Stage3D></div>
      </div>
    </div>
  );
}
