import { useSearchParams } from 'react-router-dom';

/** Where Stripe sends the guest's phone after paying a kiosk order by QR. Nothing to do here: the kiosk updates itself. */
export function PayDonePage() {
  const [params] = useSearchParams();
  const number = (params.get('n') || '').replace(/[^0-9A-Za-z-]/g, '').slice(0, 12);
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-[#0d0b0a] p-8 text-center text-white">
      <span className="ko-blob left-[-20%] top-[-10%] h-[50vh] w-[50vh] bg-emerald-500" />
      <span className="ko-blob bottom-[-20%] right-[-20%] h-[45vh] w-[45vh] bg-orange-500" style={{ animationDelay: '-8s' }} />
      <div className="relative">
        <span className="ko-pop mx-auto grid h-24 w-24 place-items-center rounded-full bg-emerald-500 shadow-[0_0_60px_-5px_rgb(16,185,129)]">
          <svg viewBox="0 0 48 48" className="ko-check h-14 w-14" fill="none" stroke="white" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 25 L21 34 L37 15" /></svg>
        </span>
        <h1 className="ko-fade-up mt-6 text-4xl font-black">Payment received</h1>
        {number && <p className="ko-fade-up mt-3 text-xl text-white/80">Your order number is <b className="text-white">{number}</b></p>}
        <p className="ko-fade-up mt-4 text-lg text-white/60">You can close this page. The kiosk screen shows your order.</p>
      </div>
    </div>
  );
}
