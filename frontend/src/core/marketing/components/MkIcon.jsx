import {
  LuArrowRight, LuAward, LuBeer, LuBell, LuBookOpen, LuBuilding2, LuChartColumn, LuCheck, LuChefHat, LuCitrus, LuClock, LuCloud, LuCode,
  LuCoffee, LuCreditCard, LuDatabase, LuDumbbell, LuGitBranch, LuGlobe, LuHammer, LuHeadphones, LuHeartHandshake, LuHeartPulse, LuHospital,
  LuHotel, LuLayers, LuLayoutDashboard, LuLifeBuoy, LuLock, LuMail, LuMapPin, LuMenu, LuMessageCircle, LuMonitor, LuMoon, LuPackage, LuPhone,
  LuPrinter, LuReceipt, LuRefreshCw, LuRocket, LuScanBarcode, LuShieldCheck, LuShoppingCart, LuSmartphone, LuSmile, LuSparkles, LuStar,
  LuSearch, LuStethoscope, LuStore, LuSun, LuTarget, LuEye, LuEyeOff, LuTimer, LuTrendingUp, LuUserCog, LuUsers, LuUtensils, LuWallet, LuWifiOff, LuWine, LuX, LuZap, LuCarrot,
  LuTruck, LuBus, LuRoute, LuBox, LuFactory, LuWarehouse, LuPackageCheck, LuBike, LuTreePalm, LuBedDouble, LuHardHat, LuForklift,
  LuWrench, LuDrumstick, LuBriefcase, LuGraduationCap, LuCar, LuSprout, LuScissors, LuPartyPopper, LuShoppingBag,
} from 'react-icons/lu';

/** Marketing-site icon set (Lucide via react-icons, already a dependency). Names are used by the data files. */
const ICONS = {
  restaurant: LuUtensils, supermarket: LuShoppingCart, pub: LuBeer, coffee: LuCoffee, juice: LuCitrus, fastfood: LuDrumstick, hardware: LuHammer, sports: LuDumbbell,
  produce: LuCarrot, hotel: LuHotel, liquor: LuWine, dental: LuSmile, skin: LuSparkles, clinic: LuStethoscope, hospital: LuHospital,
  pos: LuMonitor, kitchen: LuChefHat, inventory: LuPackage, customers: LuUsers, money: LuWallet, reports: LuChartColumn, staff: LuUserCog,
  offline: LuWifiOff, layers: LuLayers, shield: LuShieldCheck, realtime: LuZap, branches: LuGitBranch, support: LuHeadphones, sun: LuSun,
  moon: LuMoon, menu: LuMenu, close: LuX, arrow: LuArrowRight, check: LuCheck, mail: LuMail, phone: LuPhone, pin: LuMapPin,
  dashboard: LuLayoutDashboard, clock: LuClock, printer: LuPrinter, cloud: LuCloud, database: LuDatabase, code: LuCode, globe: LuGlobe,
  bell: LuBell, trend: LuTrendingUp, receipt: LuReceipt, card: LuCreditCard, lock: LuLock, book: LuBookOpen, chat: LuMessageCircle,
  help: LuLifeBuoy, rocket: LuRocket, award: LuAward, target: LuTarget, handshake: LuHeartHandshake, building: LuBuilding2, store: LuStore,
  search: LuSearch, barcode: LuScanBarcode, eye: LuEye, eyeOff: LuEyeOff, timer: LuTimer, sync: LuRefreshCw, star: LuStar, phoneDevice: LuSmartphone, health: LuHeartPulse,
  truck: LuTruck, bus: LuBus, route: LuRoute, box: LuBox, factory: LuFactory, warehouse: LuWarehouse, parcel: LuPackageCheck, bike: LuBike,
  resort: LuTreePalm, bed: LuBedDouble, hardhat: LuHardHat, forklift: LuForklift,
  wrench: LuWrench, briefcase: LuBriefcase, education: LuGraduationCap, car: LuCar, sprout: LuSprout, scissors: LuScissors, party: LuPartyPopper, bag: LuShoppingBag,
};

export function MkIcon({ name, className = 'h-5 w-5', ...props }) {
  const C = ICONS[name] || LuSparkles;
  return <C className={className} aria-hidden {...props} />;
}
