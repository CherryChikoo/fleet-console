// A smooth, round tire: black rubber, one faint sidewall line midway through it, a white rim,
// and a hub with five lug nuts set exactly midway between the hub and the rim edge.
// The white sticker outline is an even width all round.

/** App icon: a tire, in a sticker outline. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0 drop-shadow-[0_2px_5px_rgb(0_0_0/0.2)]">
      <circle cx="16" cy="16" r="13.6" fill="#0b0b0d" stroke="#ffffff" strokeWidth="2.4" />
      <circle cx="16" cy="16" r="10.5" fill="none" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="0.7" />
      <circle cx="16" cy="16" r="7.4" fill="#ffffff" />
      <circle cx="16" cy="16" r="2.5" fill="#0b0b0d" />
      <circle cx="16" cy="11.05" r="0.95" fill="#0b0b0d" />
      <circle cx="20.71" cy="14.47" r="0.95" fill="#0b0b0d" />
      <circle cx="18.91" cy="20" r="0.95" fill="#0b0b0d" />
      <circle cx="13.09" cy="20" r="0.95" fill="#0b0b0d" />
      <circle cx="11.29" cy="14.47" r="0.95" fill="#0b0b0d" />
    </svg>
  )
}
