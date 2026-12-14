import { OrthographicCamera, Vector2, Vector3 } from 'three'
import { bounds, dimensions, type Part, type Axis } from '../model/mesh'

export const views = {
  Home: [0.56, 0.36],
  Front: [0, 0],
  Back: [Math.PI, 0],
  Right: [Math.PI / 2, 0],
  Left: [-Math.PI / 2, 0],
  Top: [0, Math.PI / 2],
  Bottom: [0, -Math.PI / 2],
}
export type View = keyof typeof views
export const unit = (axis: Axis) => new Vector3().setComponent(axis, 1)
export class Camera {
  camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 200000)
  target = new Vector3()
  azimuth = views.Home[0]
  elevation = views.Home[1]
  width = 1
  height = 1
  zoom = 100
  span = 120
  get scale() {
    return ((Math.max(1, Math.min(this.width - 124, this.height - 132)) / this.span) * this.zoom) / 100
  }
  update() {
    const { camera: c, width: w, height: h, scale: s, azimuth: a, elevation: e } = this
    const r = Math.cos(e)
    c.position
      .set(Math.sin(a) * r, -Math.cos(a) * r, Math.sin(e))
      .multiplyScalar(100000)
      .add(this.target)
    c.up.set(-Math.sin(a) * Math.sin(e), Math.cos(a) * Math.sin(e), r)
    c.lookAt(this.target)
    c.left = -w / (2 * s)
    c.right = -c.left
    c.top = h / (2 * s)
    c.bottom = -c.top
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  }
  view(view: View, parts: Part[]) {
    ;[this.azimuth, this.elevation] = views[view]
    this.fit(parts)
  }
  fit(parts: Part[]) {
    this.target.copy(parts.length ? bounds(parts).center : new Vector3(0, 0, 10))
    this.zoom = 100
    this.update()
    if (!parts.length) {
      this.span = 112
      return
    }
    let span = 0
    const inv = this.camera.quaternion.clone().invert()
    for (const p of parts)
      for (const vertex of p.vertices) {
        const v = new Vector3(...vertex).sub(this.target).applyQuaternion(inv)
        span = Math.max(span, Math.abs(v.x) * 2, Math.abs(v.y) * 2)
      }
    this.span = Math.max(1, span) * 1.35
  }
  screen(v: Vector3) {
    const p = v.clone().project(this.camera)
    return new Vector2(((1 + p.x) * this.width) / 2, ((1 - p.y) * this.height) / 2)
  }
  direction(axis: Axis) {
    return this.screen(unit(axis)).sub(this.screen(new Vector3())).divideScalar(this.scale)
  }
  delta(dx: number, dy: number) {
    return new Vector3(dx, -dy, 0).applyQuaternion(this.camera.quaternion).divideScalar(this.scale)
  }
  // Face-on views draw on the visible zero plane instead of an edge-on floor.
  get normal(): Axis {
    if (Math.abs(Math.sin(this.elevation)) > 0.12) return 2
    return Math.abs(Math.sin(this.azimuth)) > 0.7071 ? 0 : 1
  }
  plane(p: Vector2, offset = 0) {
    const v = this.delta(p.x - this.width / 2, p.y - this.height / 2).add(this.target)
    const ray = this.camera.getWorldDirection(new Vector3())
    return v.addScaledVector(ray, (offset - v.getComponent(this.normal)) / ray.getComponent(this.normal))
  }
  get planarAxes() {
    return dimensions.filter((i) => i !== this.normal)
  }
}
