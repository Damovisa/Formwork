# Formwork prompts

## Original prompt

Can you create a web application that allows me to create a simple 3D model by drawing on a canvas.


- We only need mouse and keyboard support, no need for tablet/phone at the moment
- The primary way of editing should be in a 3D canvas, combining simple shapes, and allowing users to move both objects and vertices. Coloring options should be by object, or by face. Keep the individual shapes independent (so they can be moved freely, HOWEVER shapes can be explicitly combined with a right-click drop-down menu.
- Allow users to select single or multiple shapes so modify as appropriate.
- When creating shapes, snap to standard sizes by default, but allow the user to hold ALT or option to move smoothly.
- There should be an X/Y/Z indicator in the top right. There should be feint planes at 0 for X, Y, and Z so users can see where the origins of the planes are.
- The canvas should be moveable in three dimensions (by dragging on the canvas where there are no shapes), and there should be resets for common points of view at the indicator.
- We should allow the user to save files in multiple standard (open) formats that can be used for 3D printing software as well as game dev and 3D modelling software


Before starting, let me know if there are major questions I haven't answered and I'll provide the information.

## 2026-12-14 - Align shapes

Can you add an "align X/Y/Z" feature which will align the center or X/Y/Z edge of two shapes? I want to be able to line things up easily.

## 2026-12-14 - Run the app

Can you run the app?

## 2026-12-14 - Deploy to GitHub Pages

Can we deploy this using GitHub pages?

## 2026-12-14 - Make the app and repository public

Publish publicly, but also change the repo to public.

## 2026-12-14 - Commit workspace changes

Commit all uncommitted changes in this workspace. Choose an appropriate commit message. Do not push.

## 2026-12-14 - Snap new shapes to vertices

When shapes are created, allow snapping to the vertices of existing object. That is, if I start shape creation while the mouse is over a vertex of an existing shape, it should start from that point and draw appropriately - not necessarily from the centre.


For example, if I'm creating a pyramid and start at the corner of a cube, the pyramid should grow from the corner where the corner vertex was. Use your best judgement for combinations.

## 2026-12-14 - Import models

Add an import feature

## 2026-12-14 - Open a pull request

The user likes the state of the code.
The user requested a PR.

## 2026-12-14 - Negative shapes

Add the ability to change (or start with) a shape that acts as a negative. In other words, it cuts through other shapes. It should appear invisible but with a light blue dashed outline.

Let me know if I need to make decisions RE saving or exporting.

## 2026-12-14 - Deploy to GitHub Pages

For this session, don't update the prompts.md file. Just do the work.


Can you update the project so we deploy to pages on every push/merge to main?

## 2026-12-14 - Open a pull request

The user likes the state of the code.
The user requested a PR.

## 2026-12-14 - Open a pull request for negative shapes

The user likes the state of the code.
The user requested a PR.

## 2026-12-14 - Fix the GitHub Actions build

Fix the failing GitHub Actions job "build"
Analyze the Actions logs, identify the root cause of the failure, and implement a fix.
Check run ID: 151346172981
Job URL: https://github.com/Damovisa/Formwork/actions/runs/49197280050/job/151346172981

## 2026-12-14 - Toggle negative shape outlines

Can you add an option to toggle the blue dashed outline for negative shapes? I still want to see the cutout, just not the outline.

## 2026-12-14 - Open a pull request for negative shape outlines

The user likes the state of the code.
The user requested a PR.

## 2026-12-14 - Shift shape constraint

Add holding shift while creating the shape to make it equal on all sides. i.e. max X, Y, and Z should all be the same.

## 2026-12-14 - Commit equal shapes

commit with "hold shift for equal shapes"

## 2026-12-14 - Theme switcher

Add a toggle for dark mode / light mode / system

## 2026-12-14 - Commit the theme switcher

when done, commit with an appropriate message

## 2026-12-14 - Match object dimensions

After the commit, add a feature to match X, Y, and Z between two objects. Very similar to the align feature that already exists.

## 2026-12-14 - Open a pull request for shape sizing and themes

The user likes the state of the code.
The user requested a PR.

## 2026-12-14 - Explore alternative UI styles

Can you investigate a few other visual styles for the application? The actual 3D models being created are fine, but I would like screenshots (or mockups) of 3 alternative UI styles. Don't change any of the actual code though.

## 2026-12-14 - Refine the glass style

I like glass, but can you make the corners a little less round?

Also, can you show me what that would look like in dark mode?

## 2026-12-14 - Tighten glass corners further

Can you update for even smaller radius (like 5px for panels?)

## 2026-12-14 - Add the glass theme

When done, can you pull changes from main, then add the new glass theme as a selectable option that's on by default?

Put it in the same place as the light/dark mode selection menu at the top.

## 2026-12-14 - Open a pull request for the glass style

The user likes the state of the code.
The user requested a PR.

## 2026-12-14 - Add Studio style

Can you create a new branch off main and then implement the Studio style from the start (dark and light modes). Add it to the menu the same way.

## 2026-12-14 - Open a pull request for the Studio style

The user likes the state of the code.
The user requested a PR.

## 2026-12-14 - Add sample models and warn before replacing projects

Can you create 4 more sample models? Change the "Load sample rocket" to an extending "Load sample" menu item.

Also check that any time a model is going to be overwritten - either by loading or importing or starting a new one (or anything else I've missed) - that the user is warned and given an opportunity to cancel.

When done and verified, commit and create a PR.

## 2026-12-14 - Check blocked project confirmations

Can you check the confirmations don't prevent loading or new or any of those things? Doesn't seem to work for me.

## 2026-12-14 - Apply the confirmation fix on a new branch

Can you apply that fix to a new branch off main?

## 2026-12-14 - Open a pull request for in-app confirmations

The user likes the state of the code.
The user requested a PR.

## 2026-12-16 - Extruded text shapes

Can you add the ability to render extruded text as a "shape"? I should be able to place it against a surface and provide the text. It should be treated as a single shape rather than multiple, even if the letters are separated. I should also be able to modify the font size, and the thickness of the extrusion, and modify the text. The placement of the text should default to the center (vertically and horizontally) of the surface it's attached to, however I should be able to change it to left or right aligned, and top or bottom vertically, with an offset for each.

## 2026-12-16 - Run Formwork locally

can you run it locally so I can try it?

## 2026-12-16 - Rotate text on its surface

I need to be able to rotate it as well. When rotated, the centre, top, etc. should be relative to the direction of the text.

## 2026-12-16 - Text fonts and styles

I also want to be able to change the font face, bold, and italic

## 2026-12-16 - Expand the font picker

Great, can you add a few more fonts? Like 10 total.

## 2026-12-16 - Preview typefaces in the font dropdown

Can you change the font dropdown so the font for the text for each is visible? e.g. in the dropdown, Oswald is actually in the Oswald font.

## 2026-12-16 - Font source

Are the fonts ones that are installed on the person's computer or are they embedded somehow?

## 2026-12-16 - Open an extruded text pull request

The user likes the state of the code.
The user requested a PR.
