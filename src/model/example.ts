import { Vector3 } from 'three'
import { transform, type Part, type Point, type Primitive, type Project } from './mesh'
import { lathe, primitive, prism } from './primitives'

function sample(name: string, build: () => Part[]) {
  return { name, create: (): Project => ({ version: 1, name, parts: build() }) }
}

export const pocketRocket = sample('Pocket rocket', rocket)
export const samples = [
  pocketRocket,
  sample('Lighthouse', lighthouse),
  sample('Sailboat', sailboat),
  sample('Desk robot', robot),
  sample('Film camera', camera),
]

function rocket() {
  const ivory = '#ffefd3',
    navy = '#33455e',
    gold = '#f5aa33'
  const parts: Part[] = []
  function add(name: string, p: Part) {
    parts.push({ ...p, name })
  }
  add(
    'Nose cone',
    lathe(
      [
        [14, 53],
        [14, 54],
        [12, 60],
        [9, 66],
        [5, 72],
        [1.3, 76],
        [0, 76.5],
      ],
      24,
      red,
      'Cone',
    ),
  )
  add(
    'Hull',
    lathe(
      [
        [10, 14],
        [13.5, 22],
        [15, 32],
        [15, 44],
        [14, 53],
      ],
      24,
      ivory,
    ),
  )
  add(
    'Top trim',
    lathe(
      [
        [14.15, 51.5],
        [14.35, 53.3],
      ],
      24,
      gold,
    ),
  )
  const front = (p: Part, offset: number) => transform(p, (v) => v.set(v.x, -offset - v.z, v.y + 38))
  add(
    'Window rim',
    front(
      lathe(
        [
          [8.6, 0],
          [8.6, 2],
          [7.9, 2.8],
          [6.4, 2.8],
          [6.1, 2],
          [6.1, 0],
        ],
        32,
        gold,
        'Torus',
        true,
      ),
      12.9,
    ),
  )
  add(
    'Window',
    front(
      lathe(
        [
          [6.35, -0.6],
          [6.35, 1.4],
          [5.5, 2.3],
          [3.8, 3],
          [0, 3.3],
        ],
        32,
        navy,
        'Sphere',
      ),
      13.6,
    ),
  )
  add(
    'Window glint',
    transform(
      front(
        lathe(
          [
            [1.25, 0],
            [1.25, 0.5],
          ],
          16,
          '#dcecf5',
        ),
        16.15,
      ),
      (v) => v.add(new Vector3(-2, 0, 2.15)),
    ),
  )
  add(
    'Lower band',
    lathe(
      [
        [12.8, 19],
        [13.8, 21.6],
        [13.9, 23.3],
      ],
      24,
      red,
    ),
  )
  add(
    'Engine collar',
    lathe(
      [
        [9, 10],
        [11, 12],
        [11, 16],
      ],
      24,
      navy,
    ),
  )
  add(
    'Nozzle',
    lathe(
      [
        [10, 4],
        [10, 5.5],
        [7.6, 11],
      ],
      24,
      '#77869b',
    ),
  )
  for (const [i, angle] of [0, Math.PI, -Math.PI / 2, Math.PI / 2].entries()) {
    const fin = prism(
      [
        [9, 12],
        [22, 0],
        [24, 0],
        [23, 15],
        [13, 29],
      ],
      4,
      red,
      'Wedge',
    )
    add(
      ['Right fin', 'Left fin', 'Front fin', 'Back fin'][i],
      transform(fin, (v) => v.set(v.x, 2 - v.z, v.y).applyAxisAngle(new Vector3(0, 0, 1), angle)),
    )
  }
  return parts
}

const ivory = '#fff0d4',
  navy = '#283b55',
  red = '#e84639',
  gold = '#ffb73e',
  teal = '#31a7a2'

function shape(name: string, kind: Primitive, center: Point, size: Point, color: string) {
  return { ...primitive(kind, center, size, color), name }
}

// Turn a profile on the XY plane upright, with its front facing the viewer.
function upright(name: string, part: Part, x = 0, y = 0, z = 0) {
  return { ...transform(part, (v) => v.set(x + v.x, y - v.z, z + v.y)), name }
}

function lighthouse() {
  const parts = [
    {
      ...lathe(
        [
          [21, 0],
          [21, 3],
          [17, 6],
        ],
        12,
        navy,
      ),
      name: 'Foundation',
    },
    shape('Door', 'Box', [0, -13, 12], [7, 3, 12], navy),
    shape('Door knob', 'Sphere', [2, -14.5, 12], [1.5, 1.5, 1.5], gold),
    shape('Gallery', 'Cylinder', [0, 0, 57], [29, 29, 3], navy),
    shape('Lantern', 'Cylinder', [0, 0, 65], [15, 15, 13], gold),
    shape('Roof', 'Cone', [0, 0, 76], [24, 24, 9], red),
    shape('Finial', 'Sphere', [0, 0, 81], [4, 4, 4], navy),
  ]
  for (let i = 0; i < 5; i++) {
    const r = 14 - i,
      z = 6 + i * 10
    parts.push({
      ...lathe(
        [
          [r, z],
          [r - 1, z + 10],
        ],
        32,
        i % 2 ? red : ivory,
      ),
      name: `Tier ${i + 1}`,
    })
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    parts.push(
      shape(
        `Post ${i + 1}`,
        'Cylinder',
        [7.5 * Math.cos(a), 7.5 * Math.sin(a), 65],
        [1.6, 1.6, 13],
        navy,
      ),
    )
  }
  return parts
}

function sailboat() {
  const hull = prism(
    [
      [-33, -10],
      [18, -10],
      [36, 0],
      [18, 10],
      [-33, 10],
    ],
    14,
    navy,
  )
  const parts = [
    {
      ...transform(hull, (v) => v.set(v.x * (v.z ? 1 : 0.74), v.y * (v.z ? 1 : 0.65), v.z)),
      name: 'Hull',
    },
    {
      ...transform(
        prism(
          [
            [-34, -11],
            [18, -11],
            [38, 0],
            [18, 11],
            [-34, 11],
          ],
          2,
          red,
        ),
        (v) => v.setZ(v.z + 14),
      ),
      name: 'Deck',
    },
    shape('Mast', 'Cylinder', [0, 0, 44], [2.4, 2.4, 56], navy),
    shape('Boom', 'Box', [-15, 0, 21], [30, 2, 2], gold),
    upright(
      'Mainsail',
      prism(
        [
          [-29, 22],
          [-1, 22],
          [-1, 64],
        ],
        1.6,
        ivory,
      ),
      0,
      0.8,
    ),
    upright(
      'Jib',
      prism(
        [
          [1, 19],
          [31, 19],
          [1, 56],
        ],
        1.6,
        teal,
      ),
      0,
      0.8,
    ),
    upright(
      'Pennant',
      prism(
        [
          [-15, 69],
          [-1, 66],
          [-1, 72],
        ],
        1,
        red,
      ),
      0,
      0.5,
    ),
  ]
  for (const [i, x] of [-20, -10, 0, 10].entries()) {
    parts.push(
      upright(
        `Porthole ${i + 1}`,
        lathe(
          [
            [2.3, 0],
            [2.3, 2],
          ],
          20,
          gold,
        ),
        x,
        -8,
        9,
      ),
    )
  }
  return parts
}

function robot() {
  const parts = [
    shape('Head', 'Box', [0, 0, 49], [38, 23, 24], teal),
    shape('Display', 'Box', [0, -11.5, 49], [31, 3, 16], navy),
    shape('Smile', 'Box', [0, -13, 45], [7, 1, 1.5], ivory),
    shape('Antenna', 'Cylinder', [0, 0, 65], [2, 2, 8], navy),
    shape('Beacon', 'Sphere', [0, 0, 70], [7, 7, 7], red),
    shape('Neck', 'Cylinder', [0, 0, 35], [13, 13, 4], navy),
    shape('Body', 'Box', [0, 0, 22], [29, 19, 22], ivory),
    upright(
      'Power button',
      lathe(
        [
          [5, 0],
          [5, 2],
          [4, 3],
        ],
        24,
        red,
      ),
      0,
      -9,
      22,
    ),
  ]
  for (const side of [-1, 1]) {
    const label = side < 0 ? 'Left' : 'Right'
    parts.push(
      shape(`${label} eye`, 'Sphere', [side * 8, -13, 51], [5, 2, 5], gold),
      shape(`${label} ear`, 'Box', [side * 21, 0, 49], [4, 11, 12], gold),
      shape(`${label} shoulder`, 'Sphere', [side * 18, 0, 28], [11, 11, 11], navy),
      shape(`${label} arm`, 'Cylinder', [side * 19, 0, 20], [8, 8, 13], teal),
      shape(`${label} hand`, 'Sphere', [side * 19, 0, 12], [10, 10, 10], gold),
      shape(`${label} leg`, 'Cylinder', [side * 8, 0, 9], [9, 9, 8], navy),
      shape(`${label} foot`, 'Box', [side * 8, -2, 3], [13, 19, 6], teal),
    )
  }
  return parts
}

function camera() {
  const silver = '#c4d1db',
    black = '#202738'
  return [
    shape('Body', 'Box', [0, 0, 19], [66, 22, 32], '#b35c3e'),
    shape('Base plate', 'Box', [0, 0, 1.5], [67, 23, 3], silver),
    shape('Top plate', 'Box', [0, 0, 40], [67, 23, 10], silver),
    shape('Shutter', 'Cylinder', [24, 0, 47], [10, 10, 4], red),
    shape('Film dial', 'Cylinder', [-23, 0, 47], [15, 15, 4], black),
    shape('Viewfinder', 'Box', [20, -11.5, 40], [13, 2, 7], black),
    shape('Flash', 'Box', [-20, -11.5, 40], [16, 2, 6], ivory),
    upright(
      'Lens mount',
      lathe(
        [
          [17, 0],
          [17, 3],
          [15, 5],
        ],
        40,
        silver,
      ),
      0,
      -11,
      20,
    ),
    upright(
      'Focus ring',
      lathe(
        [
          [15, 0],
          [15, 9],
          [14, 10],
        ],
        40,
        black,
      ),
      0,
      -16,
      20,
    ),
    upright(
      'Lens rim',
      lathe(
        [
          [12, 0],
          [12, 2],
          [10, 2],
          [10, 0],
        ],
        40,
        silver,
        'Torus',
        true,
      ),
      0,
      -26,
      20,
    ),
    upright(
      'Lens',
      lathe(
        [
          [10, 0],
          [10, 1],
          [8, 2],
          [0, 3],
        ],
        40,
        navy,
      ),
      0,
      -26,
      20,
    ),
    shape('Reflection', 'Sphere', [-4, -28.5, 24], [4, 1.5, 4], '#bce8fa'),
  ]
}
