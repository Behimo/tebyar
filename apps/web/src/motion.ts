export const IOS_EASE = [0.32, 0.72, 0, 1] as const

export const IOS_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.85,
}

export const IOS_SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 36,
  mass: 0.9,
}

export const IOS_GENTLE_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
  mass: 0.9,
}
