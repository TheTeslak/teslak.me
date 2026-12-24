/**
 * `<LightningGlow />`: the WebGL particle bolt. Both states are rendered
 * here and src/scripts/lightning-glow.ts toggles them with `hidden`: the
 * canvas while the engine may run, the static SVG bolt under reduced motion
 * or once WebGL fails. Feeds drop it: a reader has no animation to fall back
 * from.
 */
import type { MarkdownComponent } from '../component.ts'
import { h } from '../hast.ts'

function renderLightningGlow() {
  const bolt = h(
    'svg',
    {
      viewBox: '0 0 460 700',
      className: [
        'h-full',
        'max-h-[260px]',
        'w-auto',
        'drop-shadow-[0_0_24px_rgba(0,199,255,0.45)]',
      ],
      role: 'img',
      ariaLabel: 'Lightning bolt',
    },
    [
      h('defs', {}, [
        h(
          'linearGradient',
          { id: 'lightning-glow-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
          [
            h('stop', { offset: '0%', stopColor: '#00c7ff' }),
            h('stop', { offset: '100%', stopColor: '#1e59ff' }),
          ],
        ),
      ]),
      h('polygon', {
        points: '143.093,700 201.004,374.419 0,374.419 316.907,0 258.996,325.581 460,325.581',
        fill: 'url(#lightning-glow-grad)',
      }),
    ],
  )
  return h(
    'lightning-glow',
    {
      className: [
        'lightning-glow',
        'block',
        'my-8',
        'sm:my-10',
        'w-full',
        'max-w-[520px]',
        'mx-auto',
        'select-none',
      ],
    },
    [
      h(
        'div',
        {
          className: [
            'relative',
            'w-full',
            'aspect-[4/3]',
            'sm:aspect-[16/10]',
            'overflow-hidden',
            'flex',
            'items-center',
            'justify-center',
          ],
        },
        [
          h(
            'div',
            {
              className: ['w-full', 'h-full', 'flex', 'items-center', 'justify-center', 'p-4'],
              dataLightningFallback: '',
              hidden: true,
            },
            [bolt],
          ),
          h('canvas', {
            className: ['w-full', 'h-full', 'block', 'touch-pan-y'],
            ariaLabel: 'Interactive particle lightning bolt',
            role: 'img',
            dataLightningCanvas: '',
          }),
        ],
      ),
    ],
  )
}

export const lightningGlow: MarkdownComponent = {
  tag: 'lightningglow',
  render(_node, { mode }) {
    return mode === 'feed' ? undefined : renderLightningGlow()
  },
}
