import { test } from 'node:test'
import assert from 'node:assert/strict'
import Module from 'manifold-3d'
import { Vector2, Vector3 } from 'three'
import { strFromU8, unzipSync } from 'fflate'
import { primitive } from '../src/model/primitives'
import { samples } from '../src/model/example'
import { bounds, dimensions, faceColor, primitives, triangles, vec, type Part } from '../src/model/mesh'
import { align, alignments, matchSize, move, selected } from '../src/model/commands'
import { cutParts, union } from '../src/model/union'
import { Editor } from '../src/editor/store'
import { objArchive, parseProject } from '../src/io/files'
import { importModel } from '../src/io/import'
import { Camera } from '../src/viewport/camera'
import { drawShape, vertexAt } from '../src/viewport/gestures'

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

test('match size copies only the chosen world dimension from the last selection', () => {
  const reference = primitive('Box', [25, -8, 12], [6.25, 13.5, 3.75], '#334455')
  const scene = { ...project, parts: [reference, b, a] }
  const edit = selected(scene, [a, reference])
  for (const axis of dimensions) {
    const next = matchSize(edit, axis)
    assert.ok(next)
    const [fixed, untouched, resized] = next.project.parts
    assert.equal(fixed, reference)
    assert.equal(untouched, b)
    assert.equal(next.selection, edit.selection)
    const expected = [10, 10, 10]
    expected[axis] = [6.25, 13.5, 3.75][axis]
    assert.deepEqual(bounds([resized]).size.toArray(), expected)
    assert.deepEqual(bounds([resized]).center, bounds([a]).center)
    assert.equal(matchSize(next, axis), next)
  }
  const swapped = matchSize(selected(scene, [reference, a]))
  assert.ok(swapped)
  assert.equal(swapped.project.parts[2], a)
  assert.deepEqual(bounds([swapped.project.parts[0]]).size, bounds([a]).size)
})

test('match all scales a group around its shared center in one undo step', () => {
  const group = [a, b].map((p) => ({ ...p, group: 'pair' }))
  const reference = primitive('Box', [40, 10, 10], [30, 8, 16], '#222222')
  const scene = { ...project, parts: [...group, reference] }
  const editor = new Editor(scene)
  editor.select(group[0])
  editor.select(reference, true)
  const next = matchSize(editor.edit)
  assert.ok(next)
  editor.commit(next)
  const resized = editor.state.project.parts.slice(0, 2)
  assert.deepEqual(bounds(resized).size, bounds([reference]).size)
  assert.deepEqual(bounds(resized).center, bounds(group).center)
  assert.deepEqual(resized.map((p) => bounds([p]).center.x), [-2.5, 7.5])
  editor.history()
  assert.equal(editor.state.project, scene)
  editor.history(true)
  assert.equal(editor.state.project, next.project)
})

test('matching a flat axis rejects the whole resize without blocking other axes', () => {
  const flat = { ...b, kind: 'Mesh' as const, vertices: b.vertices.slice(0, 4), faces: [[0, 1, 2, 3]] }
  const solid = primitive('Box', [0, 0, 5], [6, 8, 10], '#334455')
  const scene = { ...project, parts: [flat, solid] }
  for (const pair of [[flat, solid], [solid, flat]]) {
    const edit = selected(scene, pair)
    assert.equal(matchSize(edit), undefined)
    assert.equal(matchSize(edit, 2), undefined)
    const next = matchSize(edit, 0)
    assert.ok(next)
    assert.equal(bounds([next.project.parts[0]]).size.x, bounds([next.project.parts[1]]).size.x)
  }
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
test('negatives cut each overlapping solid and preserve source faces, colors and groups', async () => {
  const api = await Module()
  api.setup()
  const solid = { ...a, group: 'blocks', paint: { 1: '#112233' } }
  const cutter = { ...primitive('Box', [2, 0, 5], [2, 4, 12], '#abcdef'), negative: true }
  const other = { ...primitive('Box', [3, 0, 5], [2, 4, 12], '#123456'), negative: true }
  const surfaces = cutParts(api, [cutter, solid, b, other])
  assert.deepEqual(surfaces.map((s) => s.source), [solid, b])
  for (const { source, mesh, sourceFaces } of surfaces) {
    assert.ok(Math.abs(volume(mesh) - 880) < 1e-6)
    assert.equal(mesh.id, source.id)
    assert.equal(mesh.group, source.group)
    assert.ok(sourceFaces)
    assert.ok(sourceFaces.some((i) => i >= source.faces.length))
    sourceFaces.forEach((i, face) => {
      assert.equal(faceColor(mesh, face), i < source.faces.length ? faceColor(source, i) : source.color)
    })
  }
  assert.ok(Object.values(surfaces[0].mesh.paint).includes(solid.paint[1]))
  assert.equal(solid.faces, a.faces)
  assert.throws(() => union(api, [solid, cutter]), /only solids/)
})
test('hidden negatives restore the original mesh; fully cut and hidden solids disappear', async () => {
  const api = await Module()
  api.setup()
  const cutter = { ...primitive('Box', [0, 0, 5], [12, 12, 12], '#abcdef'), negative: true }
  assert.deepEqual(cutParts(api, [a, cutter, { ...b, hidden: true }]), [])
  assert.deepEqual(cutParts(api, [cutter]), [])
  assert.equal(cutParts(api, [a, { ...cutter, hidden: true }])[0].mesh, a)
  const far = primitive('Box', [30, 0, 5], [10, 10, 10], '#123456')
  assert.equal(cutParts(api, [far, cutter])[0].mesh, far)
})
test('changing a solid to a negative is reversible and survives save, import and duplication', async () => {
  const editor = new Editor(parseProject(JSON.stringify(project)))
  editor.setNegative(true)
  const saved = JSON.stringify(editor.state.project)
  assert.equal(parseProject(saved).parts[0].negative, true)
  const imported = await importModel(new File([saved], 'parts.formwork.json'))
  assert.equal(imported[0].negative, true)
  editor.history()
  assert.deepEqual(editor.state.project, project)
  editor.history(true)
  editor.action('Duplicate')
  assert.equal(editor.state.project.parts[2].negative, true)
  editor.setNegative(false)
  assert.equal(editor.state.project.parts[2].negative, false)
  assert.equal(editor.state.project.parts[0].negative, true)
})
function assertSolid(p: Part) {
  const edges = new Set<string>()
  for (const { indices } of triangles(p))
    indices.forEach((i, n) => {
      const j = indices[(n + 1) % 3]
      if (!edges.delete(`${j},${i}`)) edges.add(`${i},${j}`)
    })
  assert.equal(edges.size, 0, p.name)
  assert.ok(volume(p) > 0, p.name)
}
test('samples reopen as editable solids and each load creates fresh parts', () => {
  for (const sample of samples) {
    const model = parseProject(JSON.stringify(sample.create()))
    const reloaded = sample.create()
    assert.ok(model.parts.length > 1, model.name)
    assert.equal(bounds(model.parts).box.min.z, 0, model.name)
    for (const part of model.parts) {
      assertSolid(part)
      assert.ok(!reloaded.parts.some((other) => other.id === part.id))
    }
  }
})
test('unsaved changes follow snapshots across save, undo and redo', () => {
  const editor = new Editor(project)
  assert.equal(editor.hasUnsavedChanges, false)
  editor.action('Duplicate')
  assert.equal(editor.hasUnsavedChanges, true)
  editor.markSaved()
  editor.action('Delete')
  assert.equal(editor.hasUnsavedChanges, true)
  editor.history()
  assert.equal(editor.hasUnsavedChanges, false)
  editor.history(true)
  assert.equal(editor.hasUnsavedChanges, true)
})
test('primitives are closed, outward facing and honor all three dimensions', () => {
  for (const kind of primitives) {
    const p = primitive(kind, [0, 0, 0], [10, 20, 30], '#445566')
    assertSolid(p)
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
test('Shift draws every primitive with all dimensions matching the longer snapped side', () => {
  const cam = new Camera()
  cam.width = 800
  cam.height = 600
  cam.view('Top', [])
  cam.update()
  const from = cam.screen(new Vector3(3, 5, 0))
  const to = cam.screen(new Vector3(-1.2, 12.8, 0))
  for (const kind of primitives) {
    const part = drawShape(cam, kind, from, to, 1, undefined, true)
    const { box, size } = bounds([part])
    assert.ok(size.distanceTo(new Vector3(8, 8, 8)) < 1e-9, kind)
    assert.ok(box.min.distanceTo(new Vector3(-5, 5, 0)) < 1e-9, kind)
  }
  const torus = drawShape(cam, 'Torus', from, to, 1)
  assert.deepEqual(bounds([torus]).size.toArray(), [4, 8, 1])
})
test('vertex picking uses pixel distance, ignores hidden parts and prefers the front vertex', () => {
  const cam = new Camera()
  cam.width = 800
  cam.height = 600
  cam.view('Top', [a, b])
  cam.update()
  const hidden = { ...primitive('Box', [5, 0, 20], [10, 10, 10], '#ffffff'), hidden: true }
  const point = cam.screen(new Vector3(10, 5, 10))
  const hit = vertexAt(cam, [a, b, hidden], point.clone().add(new Vector2(4, 3)))
  assert.equal(hit?.part, b)
  assert.deepEqual(hit?.part.vertices[hit.index], [10, 5, 10])
  assert.equal(vertexAt(cam, [a, b], point.add(new Vector2(11, 0))), undefined)
})
test('pyramid base grows in each drag direction from the exact raised, off-grid box corner', () => {
  const cam = new Camera()
  cam.width = 800
  cam.height = 600
  const box = primitive('Box', [1.25, -3.5, 7.75], [10, 10, 10], '#ffffff')
  cam.view('Home', [box])
  cam.update()
  const anchor = box.vertices[5]
  const from = cam.screen(vec(anchor)).add(new Vector2(3, -2))
  for (const dx of [-8, 8]) {
    for (const dy of [-6, 6]) {
      const to = cam.screen(vec(anchor).add(new Vector3(dx, dy, 0)))
      const pyramid = drawShape(cam, 'Pyramid', from, to, 1, anchor)
      assert.ok(pyramid.vertices.some((p) => vec(p).equals(vec(anchor))))
      const apex = vec(anchor).add(new Vector3(dx / 2, dy / 2, 6))
      assert.ok(pyramid.vertices.some((p) => vec(p).distanceTo(apex) < 1e-9))
    }
  }
})
test('snapped clicks pin a real base vertex of each shape; free clicks stay centered on the grid', () => {
  const cam = new Camera()
  cam.width = 800
  cam.height = 600
  cam.view('Top', [a])
  cam.update()
  const anchor = a.vertices[6]
  const point = cam.screen(vec(anchor))
  for (const kind of primitives) {
    const part = drawShape(cam, kind, point, point, 1, anchor)
    assert.ok(part.vertices.some((p) => vec(p).equals(vec(anchor))), kind)
    assert.equal(bounds([part]).box.min.z, anchor[2], kind)
  }
  const box = drawShape(cam, 'Box', point, point, 1)
  assert.deepEqual(bounds([box]).center.toArray(), [5, 5, 10])
})
test('side-view draws keep the snapped depth and allow free sizing after starting', () => {
  const cam = new Camera()
  cam.width = 800
  cam.height = 600
  cam.view('Front', [a])
  cam.update()
  const anchor = a.vertices[4]
  const from = cam.screen(vec(anchor))
  const to = cam.screen(vec(anchor).add(new Vector3(-4.5, 0, 3.25)))
  const box = drawShape(cam, 'Box', from, to, 0, anchor)
  assert.ok(box.vertices.some((p) => vec(p).equals(vec(anchor))))
  assert.ok(bounds([box]).box.min.distanceTo(new Vector3(-9.5, -5, 10)) < 1e-9)
  assert.ok(bounds([box]).box.max.distanceTo(new Vector3(-5, -1.75, 13.25)) < 1e-9)
  const cube = drawShape(cam, 'Box', from, to, 0, anchor, true)
  assert.ok(cube.vertices.some((p) => vec(p).equals(vec(anchor))))
  assert.ok(bounds([cube]).size.distanceTo(new Vector3(4.5, 4.5, 4.5)) < 1e-9)
})
test('OBJ bundle includes paired materials and correctly offset indices', () => {
  const files = unzipSync(objArchive([a, b]))
  const obj = strFromU8(files['model.obj'])
  assert.match(obj, /mtllib model.mtl/)
  assert.match(obj, /usemtl c00ff00/)
  assert.match(obj, /f 12 11 10/)
  assert.match(strFromU8(files['model.mtl']), /newmtl c00ff00\nKd 0 1 0/)
})
test('OBJ ZIP import preserves separate objects, welds corners and restores painted faces', async () => {
  const data = objArchive([{ ...a, paint: { 2: '#1e74c9' } }, b])
  const parts = await importModel(new File([data], 'blocks.zip'))
  assert.equal(parts.length, 2)
  assert.equal(parts[0].vertices.length, 8)
  assert.ok(Math.abs(volume(parts[0]) - 1000) < 1e-6)
  assert.equal(parts[0].color, a.color)
  assert.deepEqual(parts[0].paint, { 4: '#1e74c9', 5: '#1e74c9' })
  assert.equal(parts[1].color, b.color)
  assert.deepEqual(bounds([parts[1]]).center.toArray(), [5, 0, 5])
})
test('single-face STL and OBJ meshes can be saved and reopened', async () => {
  const stl = `solid triangle
    facet normal 0 0 1
      outer loop
        vertex 0 0 2
        vertex 4 0 2
        vertex 0 4 2
      endloop
    endfacet
  endsolid triangle`
  const obj = 'v 0 0 2\nv 4 0 2\nv 0 4 2\nf -3 -2 -1\n'
  for (const file of [new File([stl], 'triangle.STL'), new File([obj], 'triangle.obj')]) {
    const parts = await importModel(file)
    const saved = parseProject(JSON.stringify({ ...project, parts }))
    assert.deepEqual(saved.parts[0].vertices, [[0, 0, 2], [4, 0, 2], [0, 4, 2]])
    assert.deepEqual(saved.parts[0].faces, [[0, 1, 2]])
  }
})
test('importing the same project twice keeps groups and object identities independent', async () => {
  const grouped = project.parts.map((p) => ({ ...p, group: 'blocks' }))
  const file = new File([JSON.stringify({ ...project, parts: grouped })], 'blocks.formwork.json')
  const first = await importModel(file)
  const second = await importModel(file)
  const parts = [...grouped, ...first, ...second]
  assert.equal(parseProject(JSON.stringify({ ...project, parts })).parts.length, 6)
  assert.equal(first[0].group, first[1].group)
  assert.equal(new Set(parts.map((p) => p.group)).size, 3)
})
test('imports reject incomplete files and models without faces', async () => {
  await assert.rejects(importModel(new File(['broken'], 'bad.stl')), /STL/)
  await assert.rejects(importModel(new File(['v 1 2 3'], 'points.obj')), /No mesh faces/)
  await assert.rejects(importModel(new File(['v 1 2 3\nf 1 2 3'], 'bad.obj')), /Invalid vertex/)
})
