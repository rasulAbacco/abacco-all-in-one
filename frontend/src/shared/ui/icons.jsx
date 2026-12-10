import { LuCoffee, LuBeer, LuWine, LuMartini, LuClock, LuVolume2, LuVolumeX, LuMaximize, LuMinimize, LuMegaphone, LuUndo2, LuMonitor, LuDrumstick, LuHandPlatter, LuPackageCheck,
  LuArrowDown, LuArrowLeft, LuArrowRight, LuArrowRightLeft, LuArrowUp, LuBanknote, LuBedDouble, LuBike, LuBookOpen,
  LuBuilding2, LuCalculator, LuCalendar, LuCalendarDays, LuCarrot, LuChartColumn, LuCheck, LuChefHat, LuChevronDown,
  LuChevronLeft, LuChevronsUpDown, LuClipboardList, LuCoins, LuConciergeBell, LuCreditCard, LuEye, LuFactory, LuFileText,
  LuFlame, LuFolderTree, LuHash, LuKeyRound, LuLayoutDashboard, LuLogOut, LuMapPin, LuMenu, LuMoon, LuNotebookPen,
  LuPackage, LuPanelLeftClose, LuPanelLeftOpen, LuPlus, LuPrinter, LuReceipt, LuRefreshCw, LuRepeat, LuScrollText, LuSearch,
  LuSettings, LuShieldCheck, LuShoppingBag, LuSparkles, LuStethoscope, LuStore, LuSun, LuTag, LuThermometer, LuTimer,
  LuTrash2, LuPercent, LuGift, LuPlug, LuChartPie, LuNetwork, LuShoppingBasket, LuScanLine, LuGauge, LuPackageOpen, LuTrendingUp, LuTruck, LuUser, LuUsers, LuUtensils, LuUtensilsCrossed, LuWallet, LuWrench, LuX,
} from 'react-icons/lu';

/**
 * One icon set for the whole app (react-icons, Lucide line style). Config files name icons by key
 * (e.g. navigation `icon: 'receipt'`) so they stay plain data; this map turns a key into a component.
 * Size and colour follow the text: className="h-4 w-4".
 */
export const ICONS = {
  // generic UI
  menu: LuMenu, plus: LuPlus, search: LuSearch, hash: LuHash, print: LuPrinter, eye: LuEye, refresh: LuRefreshCw,
  back: LuChevronLeft, sun: LuSun, moon: LuMoon, pin: LuMapPin, move: LuArrowRightLeft, calendar: LuCalendar, bag: LuShoppingBag,
  bike: LuBike, user: LuUser, chevron: LuChevronDown, chevronsUpDown: LuChevronsUpDown, x: LuX, check: LuCheck, trash: LuTrash2,
  logout: LuLogOut, panelClose: LuPanelLeftClose, panelOpen: LuPanelLeftOpen, store: LuStore, building: LuBuilding2,
  arrowLeft: LuArrowLeft, arrowRight: LuArrowRight, arrowUp: LuArrowUp, arrowDown: LuArrowDown,
  // navigation
  dashboard: LuLayoutDashboard, receipt: LuReceipt, tables: LuUtensilsCrossed, chef: LuChefHat, card: LuCreditCard,
  calendarDays: LuCalendarDays, bell: LuConciergeBell, bed: LuBedDouble, sparkles: LuSparkles, stethoscope: LuStethoscope,
  file: LuFileText, cash: LuBanknote, truck: LuTruck, wrench: LuWrench, repeat: LuRepeat, package: LuPackage,
  folders: LuFolderTree, chart: LuChartColumn, factory: LuFactory, clipboard: LuClipboardList, users: LuUsers,
  scroll: LuScrollText, calculator: LuCalculator, produce: LuCarrot, tag: LuTag, book: LuBookOpen, thermometer: LuThermometer,
  coins: LuCoins, notebook: LuNotebookPen, timer: LuTimer, trending: LuTrendingUp, shield: LuShieldCheck, key: LuKeyRound,
  settings: LuSettings, utensils: LuUtensils, flame: LuFlame, wallet: LuWallet,
  percent: LuPercent, gift: LuGift, plug: LuPlug, chartPie: LuChartPie, network: LuNetwork, basket: LuShoppingBasket, scan: LuScanLine, gauge: LuGauge, coffee: LuCoffee, packageOpen: LuPackageOpen, beer: LuBeer, wine: LuWine, glass: LuMartini, clock: LuClock,
  // pickup screen
  volume: LuVolume2, volumeOff: LuVolumeX, maximize: LuMaximize, minimize: LuMinimize, megaphone: LuMegaphone, undo: LuUndo2,
  monitor: LuMonitor, drumstick: LuDrumstick, handover: LuHandPlatter, packageCheck: LuPackageCheck,
};

export function Icon({ name, className = 'h-4 w-4', title }) {
  const C = ICONS[name] || LuSparkles;
  return <C className={className} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} title={title} focusable="false" />;
}
