# Formwork

A desktop mesh editor for a mouse and keyboard. Open the standalone `Formwork.html` in a WebGL 2 browser, or follow [Development](#development) to run from source. It runs offline, including solid unions and exports. Nothing is uploaded. Save before closing the tab: changes are held in memory.

## Modeling

Start with the pocket rocket, choose **File > New project** for a blank grid, or open **File > Load sample** to try the rocket, lighthouse, sailboat, desk robot or film camera. Each sample has individually editable parts. Click the project name to rename it.

Use **Theme** beside Help to choose **Light**, **Dark** or **System**. System follows your device's appearance. In the same menu, choose a **Style**: **Glass** (the default) floats panels over the viewport, **Classic** uses the original docked layout, and **Studio** docks the tools on the left and fits more objects in the inspector. Your browser remembers both choices, not the project.

- Pick a shape and drag its footprint on the grid. Hold **Shift** to make X, Y and Z all match the longer side of the footprint. Otherwise, the third dimension starts at the smaller footprint dimension (thinner for a torus). A click places a default shape. Set exact dimensions in **Size**.
- Choose **Text**, click a flat surface, type your text and press **Enter**. All letters form one editable object, centered on the face. In **Properties**, the **Font** menu shows each name in its own typeface. Toggle **Bold** and **Italic**, or change the text, font size and extrusion thickness. **Negative** text cuts into the surface.
- Set **Text rotation** in degrees, use the quarter-turn buttons, or drag the text with **Rotate**. Alignment and offsets turn with the lettering. For example, at 90° counterclockwise, **Top** aligns to the left edge of the face. Positive **X offset** and **Y offset** move inward from the selected edges, or right and up from center in the text's own direction. Distances are in millimetres.
- Text follows its supporting part through moves, rotations and scaling. Transform text separately to move it off the surface. Moving an individual text vertex converts the text to a mesh. Save a Formwork project to keep lettering editable.
- Turn on **Negative** beside the shapes to draw cuts. Turn it off to draw solids again. To change an existing part, select it and choose **Solid** or **Negative** in **Properties**.
- A negative cuts every visible solid it overlaps, regardless of group or creation order. Drag its light blue dashed outline or select it in **Objects** to move or resize it. Turn off **Grid settings > Negative outlines** to hide the outlines but keep the cuts. Hide the negative in **Objects** to turn off the cut. Cut walls use the solid's object color.
- With snapping on, hover over a vertex until a dot appears. Click or drag from it to start the new shape at that exact point, even above the grid. A pyramid starts at a base corner, a cylinder at its rim and a sphere at its bottom pole. Hold Alt/Option before starting to bypass the vertex.
- Drag empty space to orbit, hold Space and drag to pan, and scroll to zoom. Click the axis indicator or use **View** for a standard direction. **Home** frames the scene. **F** frames the selection.
- Click a part to select it. Shift-click more parts in the scene or object list. Move along the grid by dragging a part. Use **Move**, **Rotate**, or **Scale** and drag a colored handle to work along one axis. Position and size use the world-aligned bounding box. Rotate by an exact angle in the inspector.
- To line up parts, Shift-click the stationary part last. In **Properties** or the right-click menu, use **Align to**. Each axis has **Min**, **Center** and **Max** for the low edge, midpoint and high edge of the bounding box. For example, **Z Min** puts the bases at the same height. With two objects, use the swap arrows to change which stays fixed. Groups move as units. Each click is exact, ignores grid rounding and can be undone separately.
- To match sizes, select the object to resize, then Shift-click the reference object. Under **Match size** in **Properties** or the right-click menu, choose **X**, **Y**, **Z** or **All**. The first object resizes around its center. A group counts as one object.
- The grid starts at 1 mm. Hold Alt/Option while dragging to bypass snapping. The grid menu changes spacing and toggles the origin guides. In side views the drawing plane switches to the visible coordinate plane.
- Use **Vertex** to pick a point, then drag it or type its position. **Face** paints the polygon you click. Object color replaces any individual face colors.
- Right-click a selection to **Group** parts temporarily, **Ungroup**, or **Union** the meshes. Union removes internal faces where closed solids overlap. Disjoint solids remain separate shells in one mesh. Undo reverses a union; ungroup does not. Use **?** for shortcuts.

## Files and units

**Save** writes a versioned `.formwork.json` file with editable solids and negatives, groups, visibility and colors. **File > Open project** reads this format. Older projects open with all parts as solids. The camera and undo history are not stored.

New, Open and Load sample ask before replacing your model. In Formwork, choose **Replace** to continue, or choose **Cancel** or press **Esc** to keep working. Your browser may also warn you before you leave or reload the page with unsaved edits.

**File > Import model** adds objects to the current project at their original coordinates. If the project already has objects, Formwork asks before adding more. The visible imports are selected and framed. Undo removes the whole import. Import a `.formwork.json` file to keep its editable parts, groups and colors, or choose a mesh:

- **STL** (binary or ASCII) and **OBJ** use millimetres and Z up. To include OBJ material colors, choose a ZIP with one OBJ and its MTL file (up to 64 MB uncompressed).
- **GLB** uses metres and Y up. Formwork converts the model to millimetres and Z up. Use a self-contained file.

Meshes import as editable triangles. Vertex colors are averaged per face. Textures and animations aren't imported. Open surfaces can be edited, but cuts and unions require closed solids.

**Export** applies visible negatives to each visible solid. It leaves out the negatives, their outlines and any parts cut away completely. Save a project to keep the cuts editable.

| Format | Coordinates | Contents |
| --- | --- | --- |
| Binary STL | Z up; interpret units as mm | Triangles without color. For one printable solid, select overlapping parts and use Union before export. |
| GLB (glTF 2.0) | Y up, metres | Named meshes, group nodes, vertex colors and centered pivots. |
| OBJ + MTL | Z up, mm | Unzip both files into one folder before importing. |

Moving vertices can produce intersecting or degenerate triangles. Check the result in a slicer before printing. This is a mesh editor, not a printability or mesh repair tool.

## Development

Use Node 24 and pnpm 12. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Run `pnpm test` for focused model and file tests, `pnpm lint` for code checks and `pnpm build` for the type-checked offline `dist/index.html`. Vite embeds the renderer and Manifold WebAssembly; the final build step includes third-party notices in the HTML.

Every push to `main`, including a merged pull request, runs the [Pages workflow](.github/workflows/pages.yml). It builds Formwork and publishes `dist/` to [GitHub Pages](https://damovisa.github.io/Formwork/).

## Structure

- `src/model/mesh.ts` defines the serializable project schema. Parts store shared vertices in world-space millimetres, indexed polygon faces and sparse face colors. The viewport and exporters use the same triangulation.
- `src/model/text.ts` extrudes ten offline typefaces: Helvetiker, Optimer and Gentilis from [Three.js](https://github.com/mrdoob/three.js/tree/r180/examples/fonts), plus Bitter, Bodoni Moda, Caveat, Chakra Petch, Nunito, Oswald and Space Mono from [Fontsource](https://fontsource.org/). Regular and bold use separate outlines; italic slants either weight by 12°. Each file in `src/model/fonts/` includes its copyright and license.
- `src/model/primitives.ts`, `example.ts`, `commands.ts` and `union.ts` build and edit meshes without a browser UI. Commands return new snapshots and reuse unchanged parts.
- `src/editor/` manages selection, tools, undo/redo, keyboard bindings and loading the solid kernel. Drag previews use a single starting snapshot and commit once on release.
- `src/viewport/` separates camera math, WebGL rendering, canvas guides and mouse gestures. Rendering is invalidation-driven. Only changed meshes are rebuilt.
- `src/components/` contains the tool palette, property editor, object list and menus. `App.tsx` connects these to the editor and viewport.
- `src/io/files.ts` validates projects and converts visible meshes into interchange formats without exporting viewport decorations.
