import Module from 'manifold-3d'
import binary from 'manifold-3d/manifold.wasm?url'

export const kernel = Module({ locateFile: () => binary }).then((api) => {
  api.setup()
  return api
})
