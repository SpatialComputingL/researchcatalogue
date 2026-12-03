# Spatial Computing Lab

The site is the Obsidian Canvas HTML export, styled minimally with `site.css`.
The Canvas remains the source of truth for its content, layout, and connections.
Keep the `site.css` link and `site.js` script in the exported `index.html`, and
the `../../site.css` links and back-to-network arrow in exported note pages,
after refreshing the export.
The header's last-edited date uses the browser's `document.lastModified` value.

`site.js` adds smooth, pointer-centered zoom when using trackpad pinch or
scrolling with Cmd/Ctrl held, constrains zoom and panning to the Canvas content,
and hides the header when idle. Drag the board background to pan; Alt-drag
selects a zoom area. Shift-scroll moves horizontally. Links in nodes and the
Content list focus their corresponding node in the network instead of opening a
separate page. The export's zoom buttons, navigation, and connection lines
remain in place.

Node focus is capped to keep previews readable; reset returns to the full map.
Desktop nodes can be repositioned with the move cursor; connected lines and
minimap markers follow. Positions persist across page reloads. Reframe fits the
current layout without changing node positions; Reset restores exported
positions and fits the full map. Drag Navigation by its toolbar button or either
side edge. The vertical reading scale at the bottom left shows the current zoom;
drag it or use the arrow, Home and End keys to change zoom. Press Space to
reframe the canvas without changing node positions.
Group frames have transparent fills, colored borders, and do not
intercept pointer input; connection lines are layered above the frames. Day/night
mode follows local time unless a visitor saves a preference.
The toolbar adapts to mobile with Content, Search and Navigation controls;
Content and Navigation arrows indicate when their panels are open.
On touch screens, two-finger pinching zooms the Canvas directly, nodes are not
draggable, and the minimap can be moved by its larger header. Mobile zoom has a
higher minimum scale to avoid rendering failures in iPhone Safari. At overview
scale, node previews switch to labelled, hatched boxes to stay legible. The lab
model node contains an orbitable 3D preview with white projection screens, a
grey floor, dimension arrows for X/Y/Z, and a schematic subwoofer beside a floor
speaker at the back of the room. Overview node labels and group names scale
gently with zoom. Resizing the page updates the fitted map continuously without
resetting a manually chosen zoom level.

The reading scale also opens a three-panel view: the original map, a spherical
overview of node cards and connections, and a focused node with its neighbours.
Use the panel headers to open or close levels; on phones, use the map/text/node
tabs or swipe horizontally between them. The phone reading scale fades while
idle and reappears when touched.

Guided tours are defined in `tours.json`. Each tour lists a title, estimated
minutes, and stops that match Canvas node titles; each stop supplies its
caption. Tour state and panel focus are reflected in the URL. `panels=2,3`,
`p2=<node-id>`, and `p3=<node-id>` restore open panels and their focused nodes;
`tour=<tour-id>&stop=<zero-based-index>` restores a tour stop. The existing
exported `canvasViews` state remains supported.

## Panel behaviour

- Any panel (map, text, node) can be open on its own. Each header has a `×`, and the last open panel has `+ map`, `+ text` or `+ node` buttons for the closed ones. The URL `panels` parameter lists the open panels, with `0` meaning the map is closed.
- Panels slide in from the left when they open.
- While other panels are open, map zoom stops before card text becomes readable.
- Map panning keeps at least half of the viewport covered by the map.
- The toolbar stays visible and the panels sit below it.
- In the node panel, inputs sit above the focused node and outputs below it, joined by coloured connection lines.
- Clicking a card in the text panel turns the sphere to that node.
- Scrolling or dragging in the text panel wraps around: leaving one side of the map brings you back in on the opposite side.
- Neighbours that are out of view are shown as labels pinned to the panel borders, joined to the focused note by dashed lines.
- Clicking a note on the map shows it in both the text and node panels. The node panel animates between notes.
- Scrollbars are hidden.
- Tours sits left of Search; its menu opens as a centered, frosted light-gray overlay above all columns.
- "Stay in map" lifts the map zoom cap, so you can zoom to note level without panels 2 and 3 opening.
