/**
 * Big visual for a platform row on /services: its 3D image when assets/platforms/<id>.webp exists, otherwise the
 * fallback (a product mockup for Restaurant and Supermarket), otherwise its emoji. The model floats over a soft
 * ground shadow: navy in light mode, a warm gold-white light pool in dark mode so it stays visible on the dark page.
 */
export function PlatformVisual({ platform, tint, fallback }) {
  if (!platform.image && fallback) return fallback;
  return (
    <div className="relative mx-auto aspect-[4/3] w-full">
      {/* Halo behind the model: soft in light mode, brighter in dark mode. */}
      <div className="absolute inset-[-4%] rounded-[2rem] opacity-60 dark:opacity-100" style={{ background: `radial-gradient(50% 50% at 50% 52%, ${tint.from}55, transparent 72%)` }} aria-hidden />
      {/* Ground shadow under the model. */}
      <div className="absolute right-[14%] bottom-[6%] left-[14%] h-[14%] rounded-[50%] bg-[#13307A]/25 blur-2xl dark:bg-[#FFD58A]/30" aria-hidden />
      <div className="absolute right-[24%] bottom-[9%] left-[24%] h-[6%] rounded-[50%] bg-[#0A1A3F]/20 blur-md dark:bg-white/35" aria-hidden />
      {platform.image ? (
        <img src={platform.image} alt={`${platform.name} 3D illustration`} loading="lazy" decoding="async"
          className="mk-float relative h-full w-full scale-[1.12] object-contain drop-shadow-[0_26px_28px_rgba(19,48,122,.30)] dark:drop-shadow-[0_20px_36px_rgba(255,213,138,.38)]" />
      ) : (
        <span role="img" aria-label={`${platform.name} (3D image coming)`} data-placeholder={platform.id}
          className="mk-float relative grid h-full w-full place-items-center text-[140px] leading-none drop-shadow-[0_24px_24px_rgba(19,48,122,.30)] select-none sm:text-[180px] dark:drop-shadow-[0_18px_30px_rgba(255,213,138,.42)]">
          {platform.emoji}
        </span>
      )}
    </div>
  );
}
