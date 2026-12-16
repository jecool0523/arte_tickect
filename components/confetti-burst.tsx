const COLORS = ["#7c3aed", "#a78bfa", "#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#fb7185"]

const PIECES = Array.from({ length: 48 }, (_, index) => {
  const seedA = ((index * 73 + 19) % 101) / 100
  const seedB = ((index * 37 + 7) % 97) / 100
  return {
    left: Math.round(seedA * 100),
    delay: Math.round(seedB * 260),
    duration: 1700 + Math.round(((index * 53) % 700)),
    drift: Math.round((seedA - 0.5) * 260),
    spin: (index % 2 === 0 ? 1 : -1) * (260 + ((index * 47) % 520)),
    size: 7 + (index % 4) * 3,
    round: index % 3 === 0,
    color: COLORS[index % COLORS.length],
  }
})

// Decorative falling confetti for celebration dialogs; pointer events stay off.
export default function ConfettiBurst({ active }: { active: boolean }) {
  if (!active) return null
  return (
    <div aria-hidden="true" data-testid="fan-confetti" className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {PIECES.map((piece, index) => (
        <span
          key={index}
          className="arte-confetti-piece"
          style={{
            left: `${piece.left}%`,
            width: piece.size,
            height: piece.round ? piece.size : piece.size * 1.7,
            backgroundColor: piece.color,
            borderRadius: piece.round ? "9999px" : "2px",
            animationDelay: `${piece.delay}ms`,
            animationDuration: `${piece.duration}ms`,
            "--arte-confetti-drift": `${piece.drift}px`,
            "--arte-confetti-spin": `${piece.spin}deg`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  )
}
