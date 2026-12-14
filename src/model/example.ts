import { Vector3 } from 'three'
import { transform, type Part, type Project } from './mesh'
import { lathe, prism } from './primitives'

export function rocket(): Project {
  const red = '#e84639',
    ivory = '#ffefd3',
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
  return { version: 1, name: 'Pocket rocket', parts }
}
