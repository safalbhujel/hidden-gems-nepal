const ORBIT_RADIUS = 4
const SLIDER_RADIUS = 2
const TURN = 2 * Math.PI

export function wrapIndex(index: number, count: number) {
  return ((index % count) + count) % count
}

function windowRadius(slider: boolean) {
  return slider ? SLIDER_RADIUS : ORBIT_RADIUS
}

export function getOrbitWindow(center: number, count: number, slider: boolean) {
  const radius = windowRadius(slider)
  const size = 2 * radius + 1
  if (count <= size) return Array.from({ length: count }, (_, index) => index)
  // Unbounded indices preserve direction and let cards recycle behind the visible arc.
  return Array.from({ length: size }, (_, offset) => center + offset - radius)
}

export function getOrbitOffset(index: number, phase: number, count: number, slider: boolean, bounded: boolean) {
  const distance = index - phase
  if (count > 2 * windowRadius(slider) + 1) return distance
  if (bounded) {
    const center = Math.round(phase)
    return distance + center - wrapIndex(center, count)
  }
  return wrapIndex(distance + count / 2, count) - count / 2
}

export function getOrbitPose(distance: number, count: number, slider: boolean) {
  const steps = Math.abs(distance)
  if (slider || count === 1) {
    const edge = Math.min(steps, 2)
    return {
      transform: `translate(-50%, -50%) translate3d(calc(var(--step) * ${distance}), ${-(edge ** 2) * 9}px, 0) scale(${1 - edge * 0.12})`,
      opacity: Math.min(1, Math.max(0, (1.5 - steps) * 1.8)),
      zIndex: Math.round(30 - edge * 10),
    }
  }

  const slotCount = 2 * ORBIT_RADIUS + 1
  const fixedCollection = count <= slotCount
  const angle = distance * TURN / (fixedCollection ? count : slotCount)
  const depth = (Math.cos(angle) + 1) / 2
  const horizontal = Math.sin(angle)
  // Recycled cards cross the seam at the back of the ellipse while transparent.
  const edgeFade = fixedCollection ? 1 : Math.min(1, Math.max(0, slotCount / 2 - steps))

  return {
    transform: `translate(-50%, -50%) translate3d(calc(var(--orbit-x) * ${horizontal}), calc(var(--orbit-y) * ${Math.cos(angle)}), 0) rotateY(${horizontal * -20}deg) rotateZ(${horizontal * 5}deg) scale(${0.65 + depth * 0.4})`,
    opacity: (0.53 + depth * 0.47) * edgeFade,
    zIndex: Math.round(depth * 24),
  }
}
