export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const letter = (name || '?').charAt(0).toUpperCase()
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full bg-brand font-display text-sm font-semibold text-white"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {letter}
    </div>
  )
}
