import type { ManifoldToplevel } from 'manifold-3d'

let kernel: Promise<ManifoldToplevel> | undefined
export function loadKernel() {
  return (kernel ??= start())
}

async function start() {
  const { default: Module } = await import('manifold-3d')
  const { default: binary } = await import('manifold-3d/manifold.wasm?url')
  const api = await Module({ locateFile: () => binary })
  api.setup()
  return api
}
