import { test } from 'node:test'
import assert from 'node:assert/strict'
import Module from 'manifold-3d'
import { Vector2, Vector3 } from 'three'
import { strFromU8, unzipSync } from 'fflate'
import { primitive } from '../src/model/primitives'
import { bounds, dimensions, primitives, triangles, vec, type Part } from '../src/model/mesh'
import { align, alignments, move, selected } from '../src/model/commands'
import { union } from '../src/model/union'
import { Editor } from '../src/editor/store'
import { objArchive, parseProject } from '../src/io/files'
import { Camera } from '../src/viewport/camera'
import { drawShape } from '../src/viewport/gestures'

const a = primitive('Box', [0, 0, 5], [10, 10, 10], '#ff0000')
const b = primitive('Box', [5, 0, 5], [10, 10, 10], '#00ff00')
const project = { version: 1 as const, name: 'Blocks', parts: [a, b] }

test('all nine alignments use the last selection, not scene order, without snapping or resizing', () => {
  const anchor = primitive('Box', [4.25, -8.5, 30.75], [6, 8, 14], '#334455')
  const scene = { ...project, parts: [anchor, b, a] }
  const edit = selected(scene, [a, anchor])
  const targets = { Min: [6.25, -7.5, 28.75], Center: [4.25, -8.5, 30.75], Max: [2.25, -9.5, 32.75] }
  for (const axis of dimensions) {
    for (const mode of alignments) {
      const next = align(edit, axis, mode)
      const [fixed, untouched, moved] = next.project.parts
      assert.equal(fixed, anchor)
      assert.equal(untouched, b)
      const expected = [0, 0, 5]
      expected[axis] = targets[mode][axis]
      assert.deepEqual(bounds([moved]).center.toArray(), expected)
      assert.deepEqual(bounds([moved]).size.toArray(), [10, 10, 10])
      assert.equal(align(next, axis, mode), next)
    }
  }
})

test('align translates a group as one unit and undoes all moving objects together', () => {
  const group = [a, b].map((p) => ({ ...p, group: 'pair' }))
  const anchor = primitive('Box', [40, 10, 10], [6, 8, 8], '#222222')
  const other = primitive('Box', [-50, 0, 0], [2, 4, 4], '#888888')
  const scene = { ...project, parts: [...group, other, anchor] }
  const editor = new Editor(scene)
  editor.select(group[0])
  const single = editor.edit
  assert.equal(align(single, 0, 'Max'), single)
  editor.select(other, true)
  editor.select(anchor, true)
  editor.commit(align(editor.edit, 0, 'Max'))
  const parts = editor.state.project.parts
  assert.deepEqual(
    parts.map((p) => bounds([p]).center.x),
    [33, 38, 42, 40],
  )
  editor.history()
  assert.equal(editor.state.project, scene)
  editor.history(true)
  assert.equal(editor.state.project.parts, parts)
})

function volume(p: Part) {
  return triangles(p).reduce((sum, t) => {
    const [x, y, z] = t.indices.map((i) => vec(p.vertices[i]))
    return sum + x.dot(y.cross(z)) / 6
  }, 0)
}
test('solid union removes the overlap and preserves both colors', async () => {
  const api = await Module()
  api.setup()
  const merged = union(api, [a, b])
  assert.ok(Math.abs(volume(merged) - 1500) < 0.001)
  assert.ok(Object.values(merged.paint).includes(b.color))
  assert.equal(merged.color, a.color)
})
test('primitives are closed, outward facing and honor all three dimensions', () => {
  for (const kind of primitives) {
    const p = primitive(kind, [0, 0, 0], [10, 20, 30], '#445566')
    const edges = new Set<string>()
    for (const { indices } of triangles(p))
      indices.forEach((i, n) => {
        const j = indices[(n + 1) % 3]
        if (!edges.delete(`${j},${i}`)) edges.add(`${i},${j}`)
      })
    assert.equal(edges.size, 0, kind)
    assert.ok(volume(p) > 0, kind)
    assert.deepEqual(bounds([p]).size.toArray().map(Math.round), [10, 20, 30], kind)
  }
})
test('movement, grouping, vertex edits, face color and undo are independent', () => {
  const e = new Editor(project)
  e.commit(move(e.edit, new Vector3(2, 0, 0)))
  assert.equal(e.state.project.parts[1], b)
  e.select(b, true)
  e.action('Group')
  e.select(e.state.project.parts[1])
  assert.equal(e.state.selection.ids.length, 2)
  e.action('Ungroup')
  e.use('Vertex')
  e.select(e.state.project.parts[0], false, undefined, 0)
  const before = e.state.project.parts[0]
  e.commit(move(e.edit, new Vector3(0, 0, 2)))
  const after = e.state.project.parts[0]
  assert.deepEqual(after.vertices.slice(1), before.vertices.slice(1))
  assert.notDeepEqual(after.vertices[0], before.vertices[0])
  e.use('Face')
  e.select(after, false, 3)
  e.paint('#335577')
  assert.deepEqual(e.state.project.parts[0].paint, { 3: '#335577' })
  assert.deepEqual(
    parseProject(JSON.stringify(e.state.project)),
    JSON.parse(JSON.stringify(e.state.project)),
  )
  e.history()
  assert.equal(e.state.project.parts[0], after)
  e.history(true)
  assert.equal(e.state.project.parts[0].paint[3], '#335577')
})
test('draw snaps by default and supports fractional dimensions in free mode', () => {
  const cam = new Camera()
  cam.width = 800
  cam.height = 600
  cam.view('Top', [])
  cam.update()
  const draw = (step: number) =>
    bounds([drawShape(cam, 'Box', new Vector2(400, 300), new Vector2(458, 364), step)]).size
  assert.equal(draw(1).x, 14)
  assert.ok(Math.abs(draw(0).x - 58 / cam.scale) < 1e-6)
})
test('OBJ bundle includes paired materials and correctly offset indices', () => {
  const files = unzipSync(objArchive([a, b]))
  const obj = strFromU8(files['model.obj'])
  assert.match(obj, /mtllib model.mtl/)
  assert.match(obj, /usemtl c00ff00/)
  assert.match(obj, /f 12 11 10/)
  assert.match(strFromU8(files['model.mtl']), /newmtl c00ff00\nKd 0 1 0/)
})
