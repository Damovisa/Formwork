import {
  BackSide,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  WebGLRenderer,
} from 'three'
import { geometry } from '../model/geometry'
import { bounds, type Part, type Point } from '../model/mesh'
import { cutParts, type Surface } from '../model/union'
import { loadKernel } from '../editor/wasm'
import type { Editor } from '../editor/store'
import { Camera } from './camera'
import { compass, grid, handles, negativeOutline, surface, theme } from './guides'

export type Canvases = {
  base: HTMLCanvasElement
  webgl: HTMLCanvasElement
  overlay: HTMLCanvasElement
  compass: HTMLCanvasElement
}
function build(
  { source, mesh: part, sourceFaces }: Surface,
  material: MeshStandardMaterial,
  outline: MeshBasicMaterial,
) {
  const { g, faces } = geometry(part)
  const mesh = new Mesh(g, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  const shell = new Mesh(g, outline)
  const { center, size } = bounds([part])
  return { mesh, shell, faces: sourceFaces ?? faces, source, part, center, size }
}
export class Renderer {
  readonly cam = new Camera()
  private renderer: WebGLRenderer
  private scene = new Scene()
  private meshes = new Map<string, ReturnType<typeof build>>()
  private negatives = new Map<Part, Path2D>()
  private inputs?: Part[]
  private surfaces: Surface[] = []
  private kernel?: Awaited<ReturnType<typeof loadKernel>>
  private material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.76 })
  private outline = new MeshBasicMaterial({ side: BackSide })
  private sun = new DirectionalLight(0xffffff, 2.15)
  private ground = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.14 }))
  private editor: Editor
  private layers: Canvases
  private dpr = 1
  axes: ReturnType<typeof handles> = []
  marks: ReturnType<typeof compass> = []
  constructor(editor: Editor, layers: Canvases) {
    this.editor = editor
    this.layers = layers
    this.renderer = new WebGLRenderer({ canvas: layers.webgl, antialias: true, alpha: true })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.radius = 5
    this.sun.shadow.normalBias = 0.08
    this.ground.position.z = -0.02
    this.ground.receiveShadow = true
    const fill = new DirectionalLight(0xffffff, 0.58)
    fill.position.set(1, -1, 0.4)
    this.scene.add(
      this.sun,
      this.sun.target,
      fill,
      new HemisphereLight(0xffffff, 0xe1dbe2, 1.62),
      this.ground,
    )
    this.resize()
    this.cam.fit(this.visible)
    this.draw()
  }
  get visible() {
    return this.editor.state.project.parts.filter((p) => !p.hidden)
  }
  resize() {
    const { webgl } = this.layers
    this.dpr = Math.min(window.devicePixelRatio, 2)
    this.cam.width = webgl.clientWidth
    this.cam.height = webgl.clientHeight
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(this.cam.width, this.cam.height, false)
  }
  pick(point: Vector2) {
    const hit = this.pickSurface(point)
    if (this.editor.state.tool === 'Face' || !this.negatives.size) return hit
    const c = this.layers.overlay.getContext('2d')!
    const x = point.x * this.dpr,
      y = point.y * this.dpr
    c.save()
    c.lineWidth = 10
    try {
      for (const [part, path] of this.negatives) {
        if (c.isPointInStroke(path, x, y) || (!hit && c.isPointInPath(path, x, y)))
          return { part, face: undefined }
      }
    } finally {
      c.restore()
    }
    return hit
  }
  pickSurface(point: Vector2) {
    const ray = new Raycaster()
    ray.setFromCamera(
      new Vector2((point.x * 2) / this.cam.width - 1, 1 - (point.y * 2) / this.cam.height),
      this.cam.camera,
    )
    const hit = ray.intersectObjects(
      [...this.meshes.values()].map((o) => o.mesh),
      false,
    )[0]
    if (!hit) return
    const item = this.meshes.get(hit.object.name)!
    const index = item.faces[hit.faceIndex!]
    const face = index < item.source.faces.length ? index : undefined
    return {
      part: item.source,
      face,
      point: hit.point,
      mesh: item.part,
      meshFace: item.part === item.source ? index : hit.faceIndex!,
    }
  }
  private evaluate(parts: Part[]) {
    const inputs = this.editor.state.project.parts
    if (inputs === this.inputs) return
    this.inputs = inputs
    const cutting = parts.some((p) => p.negative)
    this.surfaces = parts.filter((p) => !p.negative).map((source) => ({ source, mesh: source }))
    if (cutting && !this.kernel) {
      loadKernel().then(
        (kernel) => {
          if (this.inputs !== inputs) return
          this.kernel = kernel
          this.inputs = undefined
          this.draw()
        },
        (error) => {
          if (this.inputs === inputs) this.editor.update({ cutError: `Cannot load cuts: ${error}` })
        },
      )
      return
    }
    let cutError: string | undefined
    if (cutting && this.kernel) {
      try {
        this.surfaces = cutParts(this.kernel, parts)
      } catch (error) {
        cutError = `Cuts not shown. Use closed solids. ${error instanceof Error ? error.message : error}`
      }
    }
    if (cutError !== this.editor.state.cutError) this.editor.update({ cutError })
  }
  draw(anchor?: Point) {
    const { editor, cam, layers, dpr } = this
    this.outline.color.set(theme('accent'))
    cam.update()
    const parts = this.visible
    this.evaluate(parts)
    const current = new Set(this.surfaces.map((s) => s.mesh))
    for (const [id, item] of this.meshes) {
      if (!current.has(item.part)) {
        this.scene.remove(item.mesh, item.shell)
        item.mesh.geometry.dispose()
        this.meshes.delete(id)
      }
    }
    for (const surface of this.surfaces) {
      const p = surface.mesh
      let obj = this.meshes.get(p.id)
      if (!obj) {
        obj = build(surface, this.material, this.outline)
        obj.mesh.name = p.id
        this.meshes.set(p.id, obj)
        this.scene.add(obj.mesh, obj.shell)
      }
      obj.shell.visible = editor.state.selection.ids.includes(p.id) && editor.state.tool !== 'Face'
      if (obj.shell.visible) {
        const amount = 3.6 / cam.scale
        const scale = (size: number) => 1 + amount / Math.max(0.1, size)
        obj.shell.scale.set(scale(obj.size.x), scale(obj.size.y), scale(obj.size.z))
        obj.shell.position.copy(obj.center).multiply(obj.shell.scale).negate().add(obj.center)
      }
    }
    const { center, size } = bounds(this.surfaces.map((s) => s.mesh))
    const radius = Math.max(50, size.length())
    this.sun.target.position.copy(center)
    this.sun.position.set(-1, -1.3, 2.2).multiplyScalar(radius).add(center)
    Object.assign(this.sun.shadow.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      far: radius * 6,
    })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.ground.scale.setScalar(radius * 6)
    this.ground.position.set(center.x, center.y, -0.02)
    grid(surface(layers.base, cam.width, cam.height, dpr), cam, editor.state)
    this.renderer.render(this.scene, cam.camera)
    const overlay = surface(layers.overlay, cam.width, cam.height, dpr)
    this.negatives.clear()
    if (editor.state.negativeOutlines) {
      for (const p of parts) {
        if (p.negative)
          this.negatives.set(p, negativeOutline(overlay, cam, p, editor.state.selection.ids.includes(p.id)))
      }
    }
    this.axes = handles(overlay, cam, editor, anchor)
    this.marks = compass(surface(layers.compass, 108, 108, dpr), cam)
  }
  destroy() {
    this.inputs = undefined
    this.meshes.forEach((obj) => obj.mesh.geometry.dispose())
    this.ground.geometry.dispose()
    this.ground.material.dispose()
    this.material.dispose()
    this.outline.dispose()
    this.sun.shadow.dispose()
    this.renderer.dispose()
  }
}
