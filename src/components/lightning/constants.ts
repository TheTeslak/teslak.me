/**
 * The bolt outline in its own SVG units (460 x 700), the side of the GPGPU
 * textures (one particle per texel) and the pointer's push.
 */
export const LIGHTNING_POLYGON = [
  { x: 143.093, y: 700.000 },
  { x: 201.004, y: 374.419 },
  { x: 0.000, y: 374.419 },
  { x: 316.907, y: 0.000 },
  { x: 258.996, y: 325.581 },
  { x: 460.000, y: 325.581 },
] as const

export const SIM_SIZE = 100
export const PARTICLE_COUNT = SIM_SIZE * SIM_SIZE
export const MOUSE_RADIUS = 0.70
export const MOUSE_FORCE = 0.045
