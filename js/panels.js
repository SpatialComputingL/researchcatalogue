import { createGraph } from "./graph.js?v=c8cf181c";
import { groupPoints, panelConfig, projectPoint } from "./sphere.js?v=8d187b92";
import { initializeTours } from "./tours.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const TEXT_PROGRESS = 0.45;
const NODE_PROGRESS = 0.8;
const TEXT_CARD_WIDTH = 0.95;

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function cloneCardContent(node, keepIframe) {
  const source = node.element.querySelector(".node-content");
  const content = source?.cloneNode(true) || document.createElement("div");
  content.removeAttribute("id");
  content.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
  // The lab model card: a live, orbitable 3D frame only when the card is in focus; otherwise
  // the grid placeholder. The map's own copy may hold a start button or no frame at all.
  const modelLink = content.querySelector(".model-preview-link");
  if (modelLink) {
    content.querySelectorAll(".model-preview-start, iframe, .model-preview-placeholder").forEach((element) => element.remove());
    if (keepIframe) {
      const url = new URL(modelLink.getAttribute("href"), document.baseURI);
      url.searchParams.set("preview", "1");
      const frame = document.createElement("iframe");
      frame.className = "model-preview-frame";
      frame.title = "Orbitable Spatial Computing Lab 3D model";
      frame.src = url.href;
      content.append(frame);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "model-preview-frame model-preview-placeholder";
      placeholder.textContent = "Interactive 3D model";
      content.append(placeholder);
    }
    return content;
  }
  content.querySelectorAll("iframe").forEach((frame) => {
    if (keepIframe) return;
    const placeholder = document.createElement("div");
    placeholder.className = "model-preview-frame model-preview-placeholder";
    placeholder.textContent = "Interactive 3D model";
    frame.replaceWith(placeholder);
  });
  content.querySelectorAll("button, input, select, textarea").forEach((control) => {
    control.removeAttribute("autofocus");
  });
  return content;
}

function cardCenter(node) {
  return { x: node.left + node.width / 2, y: node.top + node.height / 2 };
}

function smallestDistance(nodes, point) {
  return nodes.reduce((closest, node) => {
    const center = cardCenter(node);
    const distance = Math.hypot(center.x - point.x, center.y - point.y);
    return !closest || distance < closest.distance ? { node, distance } : closest;
  }, null)?.node || null;
}

function groupCenter(group) {
  return { x: group.left + group.width / 2, y: group.top + group.height / 2 };
}

export function mountPanels(canvasApi = window.__catalogueCanvas) {
  if (!canvasApi?.canvas || !canvasApi?.viewport || !canvasApi?.readingScale) {
    throw new Error("The Canvas zoom controls are not ready for sphere panels.");
  }

  const graph = createGraph(canvasApi.canvas, (link) => canvasApi.nodeForLink(link)?.dataset.nodeId || null);
  const viewport = canvasApi.viewport;
  const originalViewportParent = viewport.parentElement;
  const shell = document.querySelector("#canvas-shell");
  const toolbar = document.querySelector(".toolbar");
  const readingScale = canvasApi.readingScale;
  if (!shell || !toolbar || !originalViewportParent) throw new Error("The Canvas shell is incomplete.");

  const layout = document.createElement("div");
  layout.className = "sp-panel-layout";
  layout.dataset.count = "1";
  originalViewportParent.insertBefore(layout, viewport);

  const slots = new Map();
  const panels = new Map();

  function makeSlot(level) {
    const slot = document.createElement("section");
    slot.className = "sp-panel-slot";
    slot.dataset.level = String(level);
    const header = document.createElement("header");
    header.className = "sp-panel-header";
    header.setAttribute("aria-label", `Panel ${level}`);
    const number = document.createElement("span");
    number.className = "sp-panel-number";
    number.textContent = String(level);
    const label = document.createElement("span");
    label.className = "sp-panel-label";
    const actions = document.createElement("span");
    actions.className = "sp-panel-actions";
    header.append(number, label, actions);
    slot.append(header);
    layout.append(slot);
    slots.set(level, { slot, header, label, actions });
    return slot;
  }

  const mapSlot = makeSlot(1);
  mapSlot.append(viewport);
  viewport.classList.add("sp-map-viewport");

  function makeSpherePanel(level) {
    const slot = makeSlot(level);
    const body = document.createElement("div");
    body.className = "sp-panel-body";
    body.dataset.level = String(level);
    const groups = document.createElementNS(SVG_NS, "svg");
    groups.classList.add("sp-group-layer");
    const edges = document.createElementNS(SVG_NS, "svg");
    edges.classList.add("sp-edge-layer");
    const cards = document.createElement("div");
    cards.className = "sp-card-layer";
    const labelLayer = document.createElementNS(SVG_NS, "svg");
    labelLayer.classList.add("sp-label-layer");
    const tabLayer = document.createElement("div");
    tabLayer.className = "sp-tab-layer";
    body.append(groups, edges, cards, labelLayer, tabLayer);
    slot.append(body);
    const cardElements = new Map();

    for (const node of graph.nodes) {
      const card = document.createElement("article");
      card.className = "sp-card";
      card.dataset.nodeId = node.id;
      // Text panel: notes are 95% of their canvas width at the same type size, for more room
      // to drag between them.
      card.style.width = `${level === 2 ? node.width * TEXT_CARD_WIDTH : node.width}px`;
      card.style.height = `${node.height}px`;
      card.style.setProperty("--sp-group-color", node.color);
      card.tabIndex = 0;
      card.setAttribute("aria-label", node.title);
      card.setAttribute("role", "group");
      card.append(cloneCardContent(node, false));
      cards.append(card);
      cardElements.set(node.id, card);
    }

    const edgePaths = new Map(graph.edges.map((edge) => {
      const path = svgElement("path", { "data-edge-id": edge.id });
      edges.append(path);
      return [edge.id, path];
    }));
    const groupPaths = new Map(graph.groups.map((group) => {
      const path = svgElement("path", {
        "data-group-id": group.id,
        fill: "none",
        stroke: group.color,
      });
      groups.append(path);
      return [group.id, path];
    }));

    panels.set(level, {
      level,
      slot,
      body,
      cards,
      groups,
      edges,
      cardElements,
      edgePaths,
      groupPaths,
      labelLayer,
      tabLayer,
      tabs: new Map(),
      labels: new Map(),
      size: { width: 0, height: 0 },
      focus: { x: 0, y: 0 },
      focusId: null,
      focusGroupId: null,
      animation: null,
      transition: null,
      lastPlaces: new Map(),
      naturalH: new Map(),
      raisedId: null,
      stubs: new Map(),
      inertia: null,
      visibleIds: new Set(),
      config: panelConfig(level, 0, 0),
    });
    return body;
  }

  const textBody = makeSpherePanel(2);
  const nodeBody = makeSpherePanel(3);
  const panel2 = panels.get(2);
  const panel3 = panels.get(3);

  for (const level of [2, 3]) {
    const panel = panels.get(level);
    const resizeObserver = new ResizeObserver(() => {
      const rect = panel.body.getBoundingClientRect();
      const gutter = 0;
      panel.size = { width: Math.max(0, rect.width - gutter), height: rect.height };
      panel.config = panelConfig(level, rect.width, rect.height);
      if (level === 2) panel.config.wrap = worldWrap();
      panel.groups.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
      panel.edges.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
      panel.groups.setAttribute("width", String(rect.width));
      panel.groups.setAttribute("height", String(rect.height));
      panel.edges.setAttribute("width", String(rect.width));
      panel.labelLayer.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
      panel.labelLayer.setAttribute("width", String(rect.width));
      panel.labelLayer.setAttribute("height", String(rect.height));
      panel.edges.setAttribute("height", String(rect.height));
      scheduleRender();
    });
    resizeObserver.observe(panel.body);
  }

  const tabRow = document.createElement("nav");
  tabRow.className = "sp-panel-tabs";
  tabRow.setAttribute("aria-label", "Reading panels");
  const tabs = new Map();
  for (const [level, label] of [[1, "map"], [2, "text"], [3, "node"]]) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.dataset.level = String(level);
    const tabNumber = document.createElement("span");
    tabNumber.className = "sp-tab-number";
    tabNumber.textContent = String(level);
    const tabLabel = document.createElement("span");
    tabLabel.className = "sp-tab-label";
    tabLabel.textContent = label;
    tab.append(tabNumber, tabLabel);
    tab.setAttribute("aria-label", `Show ${label} panel`);
    tab.addEventListener("click", () => selectLevel(level));
    tabRow.append(tab);
    tabs.set(level, tab);
  }
  toolbar.after(tabRow);

  const frameOverlay = svgElement("svg", { "aria-hidden": "true" });
  frameOverlay.classList.add("sp-map-overlay");
  const routeGroup = svgElement("g", { class: "sp-tour-route" });
  const focusFrames = svgElement("g", { class: "sp-focus-frames" });
  frameOverlay.append(routeGroup, focusFrames);
  document.body.append(frameOverlay);

  for (const [label, progress] of [["text", TEXT_PROGRESS], ["node", NODE_PROGRESS]]) {
    const tick = document.createElement("span");
    tick.className = "reading-threshold-tick";
    tick.style.bottom = `${progress * 100}%`;
    tick.dataset.level = label;
    tick.setAttribute("aria-hidden", "true");
    readingScale.querySelector(".reading-scale-ticks")?.append(tick);
  }

  let mapOpen = true;
  let mapReturnPoint = null;
  let panel2Open = false;
  let panel3Open = false;
  let textDismissed = false;
  let nodeDismissed = false;
  let activeLevel = 1;
  let activeProgress = canvasApi.getProgress();
  let lastMapProgress = activeProgress;
  let ignoreScaleUntil = 0;
  let pointerPosition = null;
  let renderFrame = 0;
  let saveTimer = 0;
  let routeState = null;
  let cachedViewportRect = null;
  let cachedCanvasRect = null;

  const query = new URLSearchParams(window.location.search);
  if (query.has("tour")) {
    routeState = {
      id: query.get("tour"),
      stop: Math.max(0, Number(query.get("stop")) || 0),
      progress: 0,
      animation: false,
    };
  }
  const initialPanels = (query.get("panels") || "").split(",").map(Number);
  const initialP2 = query.get("p2");
  const initialP3 = query.get("p3");
  panel2Open = initialPanels.includes(2) && (!initialP2 || Boolean(graph.nodeOf(initialP2)));
  panel3Open = initialPanels.includes(3) && Boolean(graph.nodeOf(initialP3));
  mapOpen = !initialPanels.includes(0) || !(panel2Open || panel3Open);
  if (panel2Open) {
    const node = graph.nodeOf(initialP2) || graph.nodes[0];
    if (node) {
      panel2.focus = cardCenter(node);
      panel2.focusId = node.id;
      panel2.focusGroupId = node.groupId;
    }
  }
  if (panel3Open) {
    const node = graph.nodeOf(initialP3);
    panel3.focus = cardCenter(node);
    panel3.focusId = node.id;
    const group = graph.groupOf(node.id);
    if (group && panel2Open) {
      panel2.focus = groupCenter(group);
      panel2.focusGroupId = group.id;
    }
    activeLevel = 3;
    activeProgress = NODE_PROGRESS;
  } else if (panel2Open) {
    activeLevel = 2;
    activeProgress = TEXT_PROGRESS;
  }

  function updateHeader(level) {
    const info = slots.get(level);
    if (!info) return;
    let text;
    if (level === 1) {
      text = `map · ${Math.round(canvasApi.getScale() * 100)}%`;
    } else {
      const panel = panels.get(level);
      const node = graph.nodeOf(panel.focusId);
      const group = panel.focusGroupId ? graph.groups.find((item) => item.id === panel.focusGroupId) : null;
      const title = level === 2 && group ? group.title : node?.title || group?.title || "";
      text = `${level === 2 ? "text" : "node"} · ${title}`;
    }
    info.label.textContent = text;
    // The phone's map / text / node row shows the same title as the panel header
    const tabLabel = tabs.get(level)?.querySelector(".sp-tab-label");
    if (tabLabel) tabLabel.textContent = isOpen(level) ? text : PANEL_NAMES[level];
  }

  function addActionButton(parent, text, label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sp-panel-action";
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", onClick);
    parent.append(button);
    return button;
  }

  const isOpen = (level) => level === 1 ? mapOpen : level === 2 ? panel2Open : panel3Open;
  const visibleLevels = () => [1, 2, 3].filter(isOpen);
  const PANEL_NAMES = { 1: "map", 2: "text", 3: "node" };

  let autoOpen = localStorage.getItem("rc-auto-open") !== "off";
  // On a phone the map/text/node tabs switch panels, so panels never open by themselves while
  // zooming, and the map always shows its neighbour labels. Desktop keeps the auto-panels choice.
  const onPhone = () => document.body.classList.contains("sp-mobile-panels");
  const autoPanels = () => autoOpen && !onPhone();
  const peek = document.createElement("div");
  peek.className = "sp-map-peek";
  peek.setAttribute("aria-hidden", "true");
  mapSlot.append(peek);
  let peekId = null;

  function applyMapCap() {
    canvasApi.setMaxProgress?.(autoPanels() && mapOpen && (panel2Open || panel3Open) ? 0.4 : null);
  }

  function updateMapPeek(progress = canvasApi.progress(canvasApi.getScale())) {
    const strength = 0;
    peek.style.opacity = String(strength * 0.92);
    if (!strength) {
      peekId = null;
      return;
    }
    const centre = canvasApi.getWorldPoint();
    const node = Number.isFinite(centre.x) ? smallestDistance(graph.nodes, centre) : null;
    if (!node || node.id === peekId) return;
    peekId = node.id;
    const content = cloneCardContent(node, false);
    content.classList.add("sp-map-peek-card");
    peek.replaceChildren(content);
  }

  // Stay-in-map mode: neighbour labels on the map's own edges. The note nearest the centre of the
  // map is the focus; its neighbours that lie outside the view get a label on the edge they lie
  // towards, and a click pans the map there (animated), so you can walk the network in the map.
  const mapTabLayer = document.createElement("div");
  mapTabLayer.className = "sp-tab-layer sp-map-tab-layer";
  mapSlot.append(mapTabLayer);
  const mapTabs = new Map();
  let mapTabFrame = 0;
  function scheduleMapTabs() {
    if (mapTabFrame) return;
    mapTabFrame = requestAnimationFrame(() => {
      mapTabFrame = 0;
      updateMapTabs();
    });
  }
  function updateMapTabs() {
    const active = onPhone() ? mapOpen && activeLevel === 1 : !autoOpen && mapOpen && !panel2Open && !panel3Open;
    mapTabLayer.hidden = !active;
    if (!active) return;
    const header = slots.get(1).header;
    const view = viewport.getBoundingClientRect();
    const slotRect = mapSlot.getBoundingClientRect();
    mapTabLayer.style.top = `${view.top - slotRect.top}px`;
    mapTabLayer.style.left = `${view.left - slotRect.left}px`;
    mapTabLayer.style.width = `${view.width}px`;
    mapTabLayer.style.height = `${view.height}px`;
    mapTabLayer.style.right = "auto";
    mapTabLayer.style.bottom = "auto";
    const centre = canvasApi.getWorldPoint();
    const focus = Number.isFinite(centre?.x) ? smallestDistance(graph.nodes, centre) : null;
    const used = new Set();
    if (focus && header) {
      const scale = canvasApi.getScale();
      const canvasRect = canvasApi.canvas.getBoundingClientRect();
      const width = view.width;
      const height = view.height;
      const thickness = 26;
      const links = graph.neighbours(focus.id);
      const sides = { left: [], right: [], top: [], bottom: [] };
      for (const id of new Set([...links.in, ...links.out])) {
        if (id === focus.id) continue;
        const node = graph.nodeOf(id);
        if (!node) continue;
        const left = canvasRect.left + node.left * scale - view.left;
        const top = canvasRect.top + node.top * scale - view.top;
        const inside = left >= 0 && top >= 0 && left + node.width * scale <= width && top + node.height * scale <= height;
        if (inside) continue;
        const c = cardCenter(node);
        const cx = canvasRect.left + c.x * scale - view.left;
        const cy = canvasRect.top + c.y * scale - view.top;
        const dx = cx - width / 2;
        const dy = cy - height / 2;
        const horizontal = Math.abs(dx) * height > Math.abs(dy) * width;
        const side = horizontal ? (dx < 0 ? "left" : "right") : (dy < 0 ? "top" : "bottom");
        sides[side].push({ id, node, wanted: horizontal ? cy : cx });
      }
      for (const [side, items] of Object.entries(sides)) {
        const vertical = side === "left" || side === "right";
        const extent = vertical ? height : width;
        items.sort((a, b) => a.wanted - b.wanted);
        let cursor = 8;
        for (const item of items) {
          const text = item.node.title.length > 28 ? `${item.node.title.slice(0, 27)}…` : item.node.title;
          const length = Math.round(text.length * 7.4 + 22);
          const start = Math.max(cursor, Math.min(extent - length - 8, item.wanted - length / 2));
          cursor = start + length + 6;
          let tab = mapTabs.get(item.id);
          if (!tab) {
            tab = document.createElement("button");
            tab.type = "button";
            tab.className = "sp-tab";
            tab.addEventListener("click", () => {
              const target = graph.nodeOf(tab.dataset.nodeId);
              if (!target) return;
              const point = cardCenter(target);
              canvasApi.panToWorld?.(point.x, point.y);
            });
            mapTabLayer.append(tab);
            mapTabs.set(item.id, tab);
          }
          used.add(item.id);
          const tabColor = !item.node.color || /^currentcolor$/i.test(item.node.color) ? "#d6d6da" : item.node.color;
          tab.dataset.nodeId = item.id;
          tab.dataset.side = side;
          tab.hidden = false;
          tab.textContent = text;
          tab.title = `Go to: ${item.node.title}`;
          tab.style.setProperty("--tab-color", tabColor);
          tab.style.color = tabTextColor(tabColor);
          tab.style.left = side === "left" ? "0" : side === "right" ? "" : `${start}px`;
          tab.style.right = side === "right" ? "0" : "";
          tab.style.top = side === "top" ? "0" : vertical ? `${start}px` : "";
          tab.style.bottom = side === "bottom" ? "0" : "";
          tab.style.width = vertical ? `${thickness}px` : `${length}px`;
          tab.style.height = vertical ? `${length}px` : `${thickness}px`;
        }
      }
    }
    for (const [id, tab] of mapTabs) if (!used.has(id)) tab.hidden = true;
  }

  function updateHeaders() {
    const open = visibleLevels();
    for (const [level, info] of slots) {
      info.actions.replaceChildren();
      updateHeader(level);
      if (level === 1 && isOpen(1) && !onPhone()) {
        const toggle = addActionButton(info.actions, autoOpen ? "auto panels" : "stay in map", "Toggle automatic panel opening while zooming", () => {
          autoOpen = !autoOpen;
          localStorage.setItem("rc-auto-open", autoOpen ? "on" : "off");
          // Stay in map: the text and node panels close; the map gets its own neighbour labels
          if (!autoOpen && (panel2Open || panel3Open)) {
            panel2Open = false;
            panel3Open = false;
            mapOpen = true;
            activeLevel = 1;
            syncLayout();
          }
          applyMapCap();
          updateHeaders();
          updateMapPeek();
          scheduleMapTabs();
        });
        toggle.setAttribute("aria-pressed", String(autoOpen));
        toggle.classList.toggle("is-stay", !autoOpen);
      }
      if (!isOpen(level)) continue;
      if (level === open[open.length - 1]) {
        for (const target of [1, 2, 3].filter((l) => !isOpen(l))) {
          addActionButton(info.actions, `+ ${PANEL_NAMES[target]}`, `Open ${PANEL_NAMES[target]} panel`, () => openPanel(target));
        }
      }
      if (open.length > 1) {
        addActionButton(info.actions, "×", `Close ${PANEL_NAMES[level]} panel`, () => closePanel(level, true));
      }
    }
  }

  const MIN_FRACTION = 0.03;
  const defaults = { 2: [0.36], 3: [0.26, 0.33] };
  const savedWidths = (() => {
    try { return JSON.parse(localStorage.getItem("rc-panel-widths") || "null"); } catch { return null; }
  })();
  const widths = { 2: [...defaults[2]], 3: [...defaults[3]] };
  if (savedWidths && Array.isArray(savedWidths[2]) && Array.isArray(savedWidths[3])) {
    for (const key of [2, 3]) {
      if (savedWidths[key].length === key - 1 && savedWidths[key].every((v) => Number.isFinite(v) && v >= MIN_FRACTION)) widths[key] = savedWidths[key];
    }
  }
  const dividers = [1, 2].map((index) => {
    const divider = document.createElement("button");
    divider.type = "button";
    divider.className = "sp-divider";
    divider.setAttribute("role", "separator");
    divider.setAttribute("aria-orientation", "vertical");
    divider.setAttribute("aria-label", `Resize panels ${index} and ${index + 1}`);
    divider.title = "Drag to resize, double-click to reset";
    layout.append(divider);
    return divider;
  });

  function applyWidths() {
    const open = visibleLevels();
    const list = widths[open.length] || [];
    let edge = 0;
    open.forEach((level, position) => {
      const slot = slots.get(level).slot;
      const isLast = position === open.length - 1;
      const fraction = isLast ? 1 - list.reduce((sum, value) => sum + value, 0) : list[position];
      slot.style.flex = `0 0 ${fraction * 100}%`;
    });
    for (let i = 0; i < 2; i += 1) {
      const divider = dividers[i];
      divider.hidden = !list || i >= list.length;
      if (divider.hidden) continue;
      edge += list[i];
      divider.style.left = `${edge * 100}%`;
      divider.setAttribute("aria-valuenow", String(Math.round(list[i] * 100)));
    }
  }

  function setDivider(index, fraction) {
    const list = widths[visibleLevels().length];
    if (!list) return;
    const before = list.slice(0, index).reduce((a, b) => a + b, 0);
    const after = list.slice(index + 1).reduce((x, y) => x + y, 0);
    const max = 1 - MIN_FRACTION - before - after;
    list[index] = Math.max(MIN_FRACTION, Math.min(max, fraction));
    applyWidths();
    updateMapOverlay();
    scheduleRender();
  }

  let emphasis = 2;
  function emphasize(level) {
    const open = visibleLevels();
    if (level === 1 || !open.includes(level) || open.length < 2) return;
    emphasis = level;
    // The clicked panel gets at least half the width; one that is already wider keeps its width.
    // The map keeps its width (its edge only moves when it has to give way); the other side panel
    // takes what is left.
    const count = open.length;
    const list = widths[count] || [];
    const fractions = open.map((_, i) => i < count - 1 ? list[i] : 1 - list.reduce((a, b) => a + b, 0));
    const index = open.indexOf(level);
    if (fractions[index] < 0.5) {
      const mapIndex = open.indexOf(1);
      const next = [...fractions];
      next[index] = 0.5;
      const rest = open.map((_, i) => i).filter((i) => i !== index);
      const sideRest = rest.filter((i) => i !== mapIndex);
      if (mapIndex !== -1 && sideRest.length) {
        // Map stays; the other side panel absorbs the change (the map only gives way if needed)
        const room = 1 - 0.5 - next[mapIndex];
        if (room >= MIN_FRACTION) next[sideRest[0]] = room;
        else {
          next[sideRest[0]] = MIN_FRACTION;
          next[mapIndex] = 1 - 0.5 - MIN_FRACTION;
        }
      } else {
        const others = rest.reduce((sum, i) => sum + fractions[i], 0) || 1;
        for (const i of rest) next[i] = Math.max(MIN_FRACTION, fractions[i] / others * 0.5);
      }
      const total = next.reduce((a, b) => a + b, 0);
      widths[count] = next.slice(0, -1).map((value) => value / total);
    }
    applyWidths();
    updateMapOverlay();
    scheduleRender();
  }
  for (const level of [2, 3]) {
    slots.get(level).slot.addEventListener("pointerdown", () => {
      if (emphasis !== level) emphasize(level);
    }, true);
  }

  function persistWidths() {
    try { localStorage.setItem("rc-panel-widths", JSON.stringify(widths)); } catch { /* storage unavailable */ }
  }

  dividers.forEach((divider, index) => {
    divider.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      divider.setPointerCapture(event.pointerId);
      divider.classList.add("is-dragging");
      document.body.classList.add("sp-resizing");
    });
    divider.addEventListener("pointermove", (event) => {
      if (!divider.hasPointerCapture(event.pointerId)) return;
      const rect = layout.getBoundingClientRect();
      const before = widths[visibleLevels().length].slice(0, index).reduce((a, b) => a + b, 0);
      setDivider(index, (event.clientX - rect.left) / rect.width - before);
    });
    const end = (event) => {
      if (!divider.classList.contains("is-dragging")) return;
      divider.classList.remove("is-dragging");
      document.body.classList.remove("sp-resizing");
      if (divider.hasPointerCapture(event.pointerId)) divider.releasePointerCapture(event.pointerId);
      persistWidths();
    };
    divider.addEventListener("pointerup", end);
    divider.addEventListener("pointercancel", end);
    divider.addEventListener("lostpointercapture", end);
    divider.addEventListener("dblclick", () => {
      const count = visibleLevels().length;
      widths[count] = [...defaults[count]];
      applyWidths();
      updateMapOverlay();
      scheduleRender();
      persistWidths();
    });
    divider.addEventListener("keydown", (event) => {
      const step = event.shiftKey ? 0.05 : 0.02;
      const delta = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
      if (!delta) return;
      event.preventDefault();
      setDivider(index, widths[visibleLevels().length][index] + delta);
      persistWidths();
    });
  });

  let layoutReady = false;
  let lastDrive = 0;

  // NAVIGATION lives inside the map panel. When the map panel is closed or too narrow, float it
  // on the page so a NAVIGATION opened from the menu stays visible over the text and node panels.
  let minimapHome = null;
  function placeMinimap() {
    const minimap = document.querySelector("#minimap-panel");
    if (!minimap) return;
    if (!minimapHome && minimap.parentElement !== document.body) {
      minimapHome = { parent: minimap.parentElement, next: minimap.nextSibling };
    }
    const float = !mapOpen || document.body.classList.contains("rc-map-narrow");
    if (float && minimap.parentElement !== document.body) {
      document.body.append(minimap);
      minimap.classList.add("rc-minimap-floating");
    } else if (!float && minimapHome && minimap.parentElement === document.body) {
      minimapHome.parent.insertBefore(minimap, minimapHome.next && minimapHome.next.parentNode === minimapHome.parent ? minimapHome.next : null);
      minimap.classList.remove("rc-minimap-floating");
    }
  }

  function syncLayout() {
    emphasis = 0;
    const count = visibleLevels().length;
    document.body.classList.toggle("sp-panels-open", count > 1);
    document.body.classList.toggle("sp-map-closed", !mapOpen);
    placeMinimap();
    if (typeof scheduleMapTabs === "function") scheduleMapTabs();
    layout.dataset.count = String(count);
    for (const [level, info] of slots) {
      const opening = layoutReady && info.slot.hidden && isOpen(level);
      if (opening) {
        info.slot.style.transition = "none";
        info.slot.style.flex = "0 0 0%";
      }
      window.clearTimeout(info.closeTimer);
      if (isOpen(level)) info.slot.hidden = false;
      else if (!info.slot.hidden && layoutReady) {
        info.slot.style.flex = "0 0 0%";
        info.closeTimer = window.setTimeout(() => {
          if (!isOpen(level)) info.slot.hidden = true;
        }, 400);
      } else info.slot.hidden = true;
      if (opening) {
        void info.slot.offsetWidth;
        info.slot.style.transition = "";
      }
    }
    layoutReady = true;
    applyWidths();
    for (const [level, tab] of tabs) {
      const available = isOpen(level);
      tab.classList.toggle("is-active", level === activeLevel);
      tab.setAttribute("aria-pressed", String(level === activeLevel));
      tab.setAttribute("aria-disabled", String(!available));
    }
    layout.dataset.activeLevel = String(activeLevel);
    updateHeaders();
    updateReadingMarker();
    applyMapCap();
    updateMapOverlay();
    scheduleRender();
    scheduleUrlSave();
  }

  function updateReadingMarker() {
    const progress = panel3Open && activeLevel !== 1 ? NODE_PROGRESS
      : panel2Open && activeLevel === 2 ? Math.max(TEXT_PROGRESS, Math.min(NODE_PROGRESS, activeProgress))
        : canvasApi.getProgress();
    readingScale.style.setProperty("--reading-progress", String(progress));
    readingScale.dataset.activeLevel = String(activeLevel);
  }

  function scheduleUrlSave() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      const levels = [];
      if (!mapOpen) levels.push("0");
      else if (panel2Open || panel3Open) levels.push("1");
      if (panel2Open) levels.push("2");
      if (panel3Open) levels.push("3");
      if (levels.length) url.searchParams.set("panels", levels.join(","));
      else url.searchParams.delete("panels");
      if (panel2Open && panel2.focusId) url.searchParams.set("p2", panel2.focusId);
      else url.searchParams.delete("p2");
      if (panel3Open && panel3.focusId) url.searchParams.set("p3", panel3.focusId);
      else url.searchParams.delete("p3");
      if (routeState?.id) {
        url.searchParams.set("tour", routeState.id);
        url.searchParams.set("stop", String(routeState.stop));
      } else {
        url.searchParams.delete("tour");
        url.searchParams.delete("stop");
      }
      history.replaceState(null, "", url.href);
    }, 180);
  }

  function setFocus(panel, point, id = null, groupId = null) {
    panel.focus = point;
    panel.focusId = id;
    panel.focusGroupId = groupId;
    panel.animation = null;
    panel.inertia = null;
    updateHeaders();
    syncVisibleCards(panel);
    updateMapOverlay();
    scheduleRender();
    scheduleUrlSave();
  }

  function syncVisibleCards(panel) {
    let visible;
    if (panel.level === 2) {
      visible = new Set(graph.nodes.map((node) => node.id));
    } else {
      const neighbours = nodeNeighbours(panel.focusId || "");
      visible = new Set([panel.focusId, ...neighbours.in, ...neighbours.out].filter(Boolean));
    }
    panel.visibleIds = visible;
    for (const node of graph.nodes) {
      const card = panel.cardElements.get(node.id);
      const isVisible = visible.has(node.id);
      card.hidden = !isVisible;
      card.classList.toggle("is-sphere-focus", isVisible && node.id === panel.focusId);
      card.classList.toggle("is-sphere-neighbour", isVisible && panel.level === 3 && node.id !== panel.focusId);
      if (panel.level === 3) card.style.setProperty("--group-border", node.color || "currentColor");
      const isModel = Boolean(node.element.querySelector(".model-preview-link, iframe"));
      if (isModel) {
        // Live 3D only in the node panel while this card is its focus; in the text panel it is
        // always the still placeholder, so it does not stay live after you move on.
        const live = panel.level === 3 && isVisible && node.id === panel.focusId;
        if (live !== (card.dataset.live === "1")) {
          card.dataset.live = live ? "1" : "";
          card.replaceChildren(cloneCardContent(node, live));
        }
      } else if (isVisible && panel.level === 3 && node.id === panel.focusId) {
        const content = cloneCardContent(node, true);
        card.replaceChildren(content);
      }
    }
  }

  function animateFocus(panel, point, id, groupId, onHalf) {
    const from = panel.focus;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setFocus(panel, point, id, groupId);
      onHalf?.();
      return;
    }
    const span = Math.hypot(point.x - from.x, point.y - from.y);
    panel.animation = {
      from,
      to: point,
      start: performance.now(),
      duration: Math.round(Math.min(700, 320 + span / 12)),
      id,
      groupId,
      swapped: false,
      onHalf,
    };
    panel.inertia = null;
    scheduleRender();
  }

  function nearestAtPointer() {
    const fallback = canvasApi.getWorldPoint();
    if (!pointerPosition) return fallback;
    return canvasApi.getWorldPoint(pointerPosition.x, pointerPosition.y) || fallback;
  }

  function openText(point = nearestAtPointer()) {
    if (!graph.nodes.length) return;
    const nearest = smallestDistance(graph.nodes, point);
    panel2Open = true;
    activeLevel = 2;
    setFocus(panel2, point, nearest?.id || null, nearest?.groupId || null);
    ignoreScaleUntil = performance.now() + 700;
    syncLayout();
  }

  function openNode(node = smallestDistance(graph.nodes, panel2.focus)) {
    if (!node) return;
    panel3Open = true;
    activeLevel = 3;
    const group = graph.groupOf(node.id);
    setFocus(panel3, cardCenter(node), node.id, node.groupId);
    if (group && panel2Open) setFocus(panel2, groupCenter(group), node.id, group.id);
    else if (group) {
      panel2.focus = groupCenter(group);
      panel2.focusId = node.id;
      panel2.focusGroupId = group.id;
    }
    syncLayout();
    ignoreScaleUntil = performance.now() + 400;
  }

  function openPanel(level) {
    if (level === 1) {
      const wasClosed = !mapOpen;
      mapOpen = true;
      activeLevel = 1;
      syncLayout();
      // A closed map panel has no size, so its scroll position is lost; once it has its width
      // back, return to where the map was (or to the text panel's focus).
      if (wasClosed) {
        const target = panel2Open ? panel2.focus : mapReturnPoint;
        window.setTimeout(() => { if (mapOpen && target) canvasApi.panToWorld?.(target.x, target.y, true); }, 420);
      }
    } else if (level === 2) openText(panel2.focusId ? panel2.focus : nearestAtPointer());
    else openNode(graph.nodeOf(panel2.focusId) || smallestDistance(graph.nodes, panel2.focus));
  }

  function closePanel(level, manual = false) {
    if (level === 1) {
      if (!panel2Open && !panel3Open) return;
      mapReturnPoint = canvasApi.getWorldPoint?.() || null;
      mapOpen = false;
    } else if (level === 2) {
      panel2Open = false;
      if (manual) textDismissed = true;
    } else {
      panel3Open = false;
      if (manual) nodeDismissed = true;
    }
    if (!visibleLevels().length) mapOpen = true;
    ignoreScaleUntil = performance.now() + 500;
    if (!isOpen(activeLevel)) activeLevel = visibleLevels()[0];
    syncLayout();
  }

  // The note each panel is on now: the map's centre, the text panel's centre, the node itself.
  function noteOfLevel(level) {
    if (level === 1) {
      const point = canvasApi.getWorldPoint?.();
      return point ? smallestDistance(graph.nodes, point) : null;
    }
    if (level === 2) return panel2Open ? smallestDistance(graph.nodes, panel2.focus) : null;
    return panel3Open ? graph.nodeOf(panel3.focusId) : null;
  }

  function selectLevel(level) {
    // Phone: one panel at a time, and switching takes the note you are on along.
    const phone = matchMedia("(max-width: 760px)").matches;
    const note = phone && level !== activeLevel ? noteOfLevel(activeLevel) : null;
    if (note && level === 2) {
      if (!panel2Open) {
        openText(cardCenter(note));
        return;
      }
      activeLevel = 2;
      activeProgress = TEXT_PROGRESS;
      setFocus(panel2, cardCenter(note), note.id, note.groupId);
      syncLayout();
      return;
    }
    if (note && level === 3) {
      if (!panel3Open) {
        openNode(note);
        return;
      }
      activeLevel = 3;
      activeProgress = NODE_PROGRESS;
      if (note.id !== panel3.focusId) setFocus(panel3, cardCenter(note), note.id, note.groupId);
      syncLayout();
      return;
    }
    if (!isOpen(level)) {
      openPanel(level);
      return;
    }
    // On a phone only one panel shows at a time; a hidden map has no size and loses its place.
    const revealMap = level === 1 && activeLevel !== 1 && phone;
    activeLevel = level;
    activeProgress = level === 3 ? NODE_PROGRESS : level === 2 ? TEXT_PROGRESS : canvasApi.getProgress();
    syncLayout();
    if (revealMap) {
      const target = note ? cardCenter(note) : panel3Open && panel3.focusId ? panel3.focus : panel2Open ? panel2.focus : null;
      if (target) window.setTimeout(() => { if (activeLevel === 1) canvasApi.panToWorld?.(target.x, target.y, true); }, 60);
    }
  }

  function transitionNode(target) {
    if (target.id === panel3.focusId) return;
    {
      panel3.transition = {
        from: new Map(panel3.lastPlaces),
        leaving: new Set(panel3.visibleIds),
        start: performance.now(),
        duration: 360,
      };
    }
    setFocus(panel3, cardCenter(target), target.id, target.groupId);
    if (panel3.transition) {
      for (const id of panel3.transition.leaving) {
        if (!panel3.visibleIds.has(id)) panel3.cardElements.get(id).hidden = false;
      }
    }
  }

  function showNodeEverywhere(node) {
    nodeDismissed = false;
    textDismissed = false;
    const had2 = panel2Open;
    const had3 = panel3Open;
    panel2Open = true;
    panel3Open = true;
    activeLevel = 3;
    panel2.raisedId = node.id;
    if (had2) animateFocus(panel2, cardCenter(node), node.id, node.groupId);
    else setFocus(panel2, cardCenter(node), node.id, node.groupId);
    if (had3) transitionNode(node);
    else setFocus(panel3, cardCenter(node), node.id, node.groupId);
    ignoreScaleUntil = performance.now() + 700;
    syncLayout();
    emphasis = 0;
    emphasize(2);
  }

  function goToNode(node) {
    if (panel3Open) turnToNode(node.id);
    else {
      animateFocus(panel2, cardCenter(node), node.id, node.groupId);
      activeLevel = 2;
      syncLayout();
    }
  }

  function turnToNode(id) {
    const target = graph.nodeOf(id);
    if (!target) return;
    if (!panel3Open) {
      openNode(target);
      return;
    }
    const group = graph.groupOf(target.id);
    transitionNode(target);
    if (group && panel2Open) animateFocus(panel2, groupCenter(group), target.id, group.id);
    activeLevel = 3;
    syncLayout();
  }

  const ARROWS = ["→", "↘\uFE0E", "↓", "↙\uFE0E", "←", "↖\uFE0E", "↑", "↗\uFE0E"];

  function labelFor(panel, key, color) {
    let label = panel.labels.get(key);
    if (!label) {
      label = svgElement("text", { class: "sp-label" });
      panel.labelLayer.append(label);
      panel.labels.set(key, label);
    }
    label.style.fill = document.body.classList.contains("theme-night") ? color : `color-mix(in srgb, ${color} 65%, #000)`;
    return label;
  }

  panel2.labelLayer.addEventListener("click", (event) => {
    const groupId = event.target instanceof Element ? event.target.dataset.groupId : null;
    const group = groupId ? graph.groups.find((item) => item.id === groupId) : null;
    if (!group) return;
    const target = smallestDistance(graph.nodes.filter((node) => node.groupId === group.id), groupCenter(group));
    animateFocus(panel2, groupCenter(group), target?.id ?? null, group.id);
  });

  function placeLabel(label, text, x, y, anchor = "start") {
    label.textContent = text.length > 26 ? `${text.slice(0, 25)}…` : text;
    label.setAttribute("x", String(Math.round(x)));
    label.setAttribute("y", String(Math.round(y)));
    label.setAttribute("text-anchor", anchor);
    label.style.display = "";
  }

  function tabTextColor(color) {
    const probe = document.createElement("span");
    probe.style.color = color;
    document.body.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    const channels = (resolved.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (channels.length < 3) return "#000";
    const luminance = (0.299 * channels[0] + 0.587 * channels[1] + 0.114 * channels[2]) / 255;
    return luminance > 0.45 ? "#000" : "#fff";
  }

  function updateEdgeTabs(panel, projected) {
    const { width, height } = panel.size;
    const thickness = 26;
    const used = new Set();
    const focusNode = graph.nodeOf(panel.focusId);
    const focusPlace = focusNode && projected.get(focusNode.id);
    if (focusNode && focusPlace) {
      const origin = {
        x: focusPlace.left + focusNode.width * focusPlace.scale / 2,
        y: focusPlace.top + focusNode.height * focusPlace.scale / 2,
      };
      const links = graph.neighbours(focusNode.id);
      const sides = { left: [], right: [], top: [], bottom: [] };
      const ids = [...new Set([...links.in, ...links.out])].filter((id) => id !== focusNode.id);
      for (const id of ids) {
        const node = graph.nodeOf(id);
        if (!node) continue;
        const place = projected.get(id);
        const centre = projectPoint(cardCenter(node), panel.focus, panel.config, panel.size);
        const inside = place
          && place.left >= 0 && place.top >= 0
          && place.left + node.width * place.scale <= width
          && place.top + node.height * place.scale <= height;
        if (inside) continue;
        const dx = centre.x - width / 2;
        const dy = centre.y - height / 2;
        const horizontal = Math.abs(dx) * height > Math.abs(dy) * width;
        const side = horizontal ? (dx < 0 ? "left" : "right") : (dy < 0 ? "top" : "bottom");
        const wanted = horizontal ? centre.y : centre.x;
        sides[side].push({ id, node, wanted, incoming: links.in.includes(id) });
      }
      for (const [side, items] of Object.entries(sides)) {
        const vertical = side === "left" || side === "right";
        const extent = vertical ? height : width;
        items.sort((a, b) => a.wanted - b.wanted);
        let cursor = 8;
        for (const item of items) {
          const text = item.node.title.length > 28 ? `${item.node.title.slice(0, 27)}…` : item.node.title;
          const length = Math.round(text.length * 7.4 + 22);
          const start = Math.max(cursor, Math.min(extent - length - 8, item.wanted - length / 2));
          cursor = start + length + 6;
          let tab = panel.tabs.get(item.id);
          if (!tab) {
            tab = document.createElement("button");
            tab.type = "button";
            tab.className = "sp-tab";
            tab.addEventListener("click", () => {
              const target = graph.nodeOf(tab.dataset.nodeId);
              if (!target) return;
              // A neighbour tab in the text panel moves the text panel only; it does not jump to node.
              if (panel.level === 2) {
                animateFocus(panel2, cardCenter(target), target.id, target.groupId);
                activeLevel = 2;
                syncLayout();
              } else goToNode(target);
            });
            panel.tabLayer.append(tab);
            panel.tabs.set(item.id, tab);
          }
          tab.dataset.nodeId = item.id;
          tab.dataset.side = side;
          tab.hidden = false;
          tab.textContent = text;
          tab.title = `${item.incoming ? "From" : "To"}: ${item.node.title}`;
          const tabColor = !item.node.color || /^currentcolor$/i.test(item.node.color) ? "#d6d6da" : item.node.color;
          tab.style.setProperty("--tab-color", tabColor);
          tab.style.color = tabTextColor(tabColor);
          tab.style.left = side === "left" ? "0" : side === "right" ? "" : `${start}px`;
          tab.style.right = side === "right" ? "0" : "";
          tab.style.top = side === "top" ? "0" : vertical ? `${start}px` : "";
          tab.style.bottom = side === "bottom" ? "0" : "";
          tab.style.width = vertical ? `${thickness}px` : `${length}px`;
          tab.style.height = vertical ? `${length}px` : `${thickness}px`;
          const mid = start + length / 2;
          const end = side === "left" ? { x: thickness, y: mid }
            : side === "right" ? { x: width - thickness, y: mid }
              : side === "top" ? { x: mid, y: thickness } : { x: mid, y: height - thickness };
          let stub = panel.stubs.get(item.id);
          if (!stub) {
            stub = svgElement("path", { class: "sp-stub" });
            panel.edges.append(stub);
            panel.stubs.set(item.id, stub);
          }
          stub.style.display = "";
          stub.style.stroke = item.node.color;
          stub.setAttribute("d", `M ${origin.x} ${origin.y} L ${end.x} ${end.y}`);
          used.add(item.id);
        }
      }
    }
    for (const [id, stub] of panel.stubs) if (!used.has(id)) stub.style.display = "none";
    for (const [id, tab] of panel.tabs) if (!used.has(id)) tab.hidden = true;
  }

  function updateLabels(panel, projected) {
    const { width, height } = panel.size;
    const used = new Set();
    const show = (key, color, text, x, y, anchor) => {
      const label = labelFor(panel, key, color);
      placeLabel(label, text, x, y, anchor);
      used.add(key);
    };
    if (panel.level === 2) {
      const cull = panel.config.cull;
      const focusNode = graph.nodeOf(panel.focusId);
      const focusPlace = focusNode && projected.get(focusNode.id);
      const focusBox = focusPlace ? {
        left: focusPlace.left,
        top: focusPlace.top,
        right: focusPlace.left + focusNode.width * TEXT_CARD_WIDTH * focusPlace.scale,
        bottom: focusPlace.top + focusNode.height * focusPlace.scale,
      } : null;
      for (const group of graph.groups) {
        const center = projectPoint(groupCenter(group), panel.focus, panel.config, panel.size);
        const points = groupPoints(group).map((point) => projectPoint(point, panel.focus, panel.config, panel.size));
        const left = Math.min(...points.map((point) => point.x));
        const right = Math.max(...points.map((point) => point.x));
        const top = Math.min(...points.map((point) => point.y));
        const bottom = Math.max(...points.map((point) => point.y));
        const inView = center.distance <= cull + 9 && right > 0 && left < width && bottom > 0 && top < height;
        const labelX = Math.max(8, Math.min(width - 60, left + 6));
        const labelY = Math.max(16, Math.min(height - 8, top - 6));
        // A group name never lies over the text of the note in focus.
        const overFocus = focusBox && labelX > focusBox.left - 4 && labelX < focusBox.right
          && labelY > focusBox.top - 2 && labelY < focusBox.bottom + 14;
        if (inView && !overFocus) {
          show(`g:${group.id}`, group.color, group.title, labelX, labelY);
          const groupLabel = panel.labels.get(`g:${group.id}`);
          groupLabel.classList.add("is-clickable");
          groupLabel.dataset.groupId = group.id;
          continue;
        }
      }
      updateEdgeTabs(panel, projected);
    } else if (panel.focusId) {
      const focusNode = graph.nodeOf(panel.focusId);
      for (const [id, place] of projected) {
        const node = graph.nodeOf(id);
        let text;
        if (id === panel.focusId) text = node.group?.title || "";
        else {
          const edge = graph.edges.find((item) => (item.fromId === id && item.toId === focusNode.id) || (item.fromId === focusNode.id && item.toId === id));
          text = edge?.label || "";
        }
        if (!text) continue;
        show(`n:${id}`, node.color, text, Math.max(8, place.left), Math.max(14, place.top - 6));
      }
    }
    for (const [key, label] of panel.labels) if (!used.has(key)) label.style.display = "none";
  }

  const READ_W = 440;
  const NEIGHBOUR_W = 360;

  // A note without connections (the 3D model) still gets neighbours: the other notes of its group,
  // so the node panel is never a dead end.
  function nodeNeighbours(id) {
    const links = graph.neighbours(id || "");
    if (links.in.length || links.out.length) return links;
    const node = graph.nodeOf(id);
    const siblings = node?.groupId ? graph.nodes.filter((item) => item.groupId === node.groupId && item.id !== id && item.height > 120).map((item) => item.id) : [];
    if (siblings.length || !node) return { in: [], out: siblings };
    // No group either (a loose comment note): its three nearest notes.
    const center = cardCenter(node);
    const nearest = graph.nodes
      .filter((item) => item.id !== id && item.height > 120)
      .map((item) => ({ id: item.id, distance: Math.hypot(cardCenter(item).x - center.x, cardCenter(item).y - center.y) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3)
      .map((item) => item.id);
    return { in: [], out: nearest };
  }

  function layoutNodePanel(panel) {
    const { width, height } = panel.size;
    const result = new Map();
    const focus = graph.nodeOf(panel.focusId);
    if (!focus) return result;
    const phone = onPhone();
    const links = nodeNeighbours(focus.id);
    const ins = [...new Set(links.in)].filter((id) => id !== focus.id);
    const outs = [...new Set(links.out)].filter((id) => id !== focus.id && !ins.includes(id));
    const CAP = 3;
    const rows = [
      { ids: ins.slice(0, CAP), top: true },
      { ids: outs.slice(0, CAP), top: false },
    ];
    const extras = [...ins.slice(CAP), ...outs.slice(CAP)];
    const sides = { left: [], right: [] };
    extras.forEach((id, index) => sides[index % 2 ? "right" : "left"].push(id));
    const peek = extras.length ? Math.round(width * (phone ? 0.1 : 0.12)) : 0;
    const band = Math.round(height * (phone ? 0.2 : 0.22));
    const labelRoom = 22;
    // Phone: the notes sit close together as one stack in the middle of the panel; the browser's
    // own bottom bar can cover the lowest part, so the stack keeps clear of the bottom edge.
    const gap = phone ? 28 : labelRoom;
    const bottomClear = phone ? 56 : 0;
    const embedAspect = (id) => {
      const card = panel.cardElements.get(id);
      const node = graph.nodeOf(id);
      if (!card || !node || !node.width || !node.height) return 0;
      return node.element.querySelector(".model-preview-link, iframe") ? node.height / node.width : 0;
    };
    const natural = (id, w) => {
      const aspect = embedAspect(id);
      if (aspect) return w * aspect;
      const card = panel.cardElements.get(id);
      const key = `${id}|${Math.round(w)}`;
      if (panel.naturalH.has(key)) return panel.naturalH.get(key);
      if (!card || card.style.display === "none") return graph.nodeOf(id).height;
      const prev = [card.style.width, card.style.height];
      card.style.width = `${w}px`;
      card.style.height = "auto";
      const h = card.offsetHeight;
      [card.style.width, card.style.height] = prev;
      if (h > 0) panel.naturalH.set(key, h);
      return h || graph.nodeOf(id).height;
    };
    const rowPlaces = rows.map((row) => {
      if (!row.ids.length) return { height: 0, items: [] };
      const slot = (width - 16) / row.ids.length;
      const scale = Math.min(phone ? 0.5 : 0.62, (slot - 12) / NEIGHBOUR_W);
      const items = row.ids.filter((id) => graph.nodeOf(id)).map((id, index) => {
        const clip = Math.min(natural(id, NEIGHBOUR_W), (band - labelRoom - 8) / scale);
        return { id, index, scale, clip, shown: clip * scale, slot };
      });
      return { height: Math.max(0, ...items.map((item) => item.shown)), items, top: row.top, count: row.ids.length };
    });
    const [topRow, bottomRow] = rowPlaces;
    const topSpace = topRow.height ? labelRoom + topRow.height + gap : labelRoom;
    const bottomSpace = bottomRow.height ? gap + bottomRow.height + 8 : 8;
    const availableHeight = Math.max(80, height - topSpace - bottomSpace - bottomClear);
    const avail = width - 8 - peek * 2;
    const focusAspect = embedAspect(focus.id);
    let focusScale;
    let focusW;
    if (phone) {
      const target = Math.min(avail, width * 0.86);
      focusScale = Math.max(0.6, Math.min(1, target / READ_W));
      focusW = Math.min(READ_W, target / focusScale);
    } else {
      focusScale = Math.max(0.5, Math.min(1.3, Math.max(0.8, avail / READ_W)));
      focusW = Math.min(READ_W, avail / focusScale);
    }
    if (focusAspect && focusW * focusAspect * focusScale > availableHeight) focusW = availableHeight / focusScale / focusAspect;
    const focusH = Math.min(availableHeight / focusScale, natural(focus.id, focusW));
    const focusHeight = focusH * focusScale;
    let focusTop;
    let topRowTop;
    let bottomRowTop;
    if (phone) {
      const stack = topSpace + focusHeight + bottomSpace;
      const offset = Math.max(0, (height - bottomClear - stack) / 2);
      topRowTop = offset + labelRoom;
      focusTop = offset + topSpace;
      bottomRowTop = focusTop + focusHeight + gap;
    } else {
      focusTop = topSpace + Math.max(0, (availableHeight - focusHeight) / 2);
      topRowTop = labelRoom;
      bottomRowTop = null;
    }
    result.set(focus.id, {
      scale: focusScale,
      left: (width - focusW * focusScale) / 2,
      top: focusTop,
      clip: focusH,
      clipW: focusW,
      w: focusW * focusScale,
      h: focusHeight,
    });
    for (const row of rowPlaces) {
      for (const item of row.items) {
        const cardWidth = NEIGHBOUR_W * item.scale;
        const overhang = row.count > 1 ? (item.index === 0 ? -0.1 : item.index === row.count - 1 ? 0.1 : 0) * cardWidth : 0;
        const top = row.top
          ? topRowTop + (phone ? row.height - item.shown : 0)
          : bottomRowTop ?? height - 8 - item.shown;
        result.set(item.id, {
          scale: item.scale,
          left: 8 + item.slot * item.index + (item.slot - cardWidth) / 2 + overhang,
          top,
          clip: item.clip,
          clipW: NEIGHBOUR_W,
          w: cardWidth,
          h: item.shown,
          above: row.top,
        });
      }
    }
    for (const [side, ids] of Object.entries(sides)) {
      if (!ids.length) continue;
      const zoneTop = Math.max(labelRoom, focusTop - 8);
      const zoneHeight = Math.max(80, focusHeight + 16);
      const each = zoneHeight / ids.length;
      ids.forEach((id, index) => {
        const node = graph.nodeOf(id);
        if (!node) return;
        const scale = 0.5;
        const visibleWidth = peek - 10;
        const clip = Math.min(node.height, (each - 22) / scale);
        const shownHeight = clip * scale;
        result.set(id, {
          scale,
          left: side === "left" ? 4 : width - peek + 6,
          top: zoneTop + index * each + 18 + (each - 22 - shownHeight) / 2,
          clip,
          clipW: visibleWidth / scale,
          w: visibleWidth,
          h: shownHeight,
          side,
        });
      });
    }
    return result;
  }

  function worldWrap() {
    const pad = 400;
    const left = Math.min(...graph.nodes.map((node) => node.left)) - pad;
    const top = Math.min(...graph.nodes.map((node) => node.top)) - pad;
    const right = Math.max(...graph.nodes.map((node) => node.left + node.width)) + pad;
    const bottom = Math.max(...graph.nodes.map((node) => node.top + node.height)) + pad;
    return { left, top, width: right - left, height: bottom - top };
  }

  function wrapFocus(panel) {
    const wrap = panel.config.wrap;
    if (!wrap) return;
    panel.focus = {
      x: wrap.left + ((panel.focus.x - wrap.left) % wrap.width + wrap.width) % wrap.width,
      y: wrap.top + ((panel.focus.y - wrap.top) % wrap.height + wrap.height) % wrap.height,
    };
  }

  function lerpPlace(a, b, t, fallbackHeight) {
    const mix = (x, y) => x + (y - x) * t;
    return {
      scale: mix(a.scale, b.scale),
      left: mix(a.left, b.left),
      top: mix(a.top, b.top),
      w: mix(a.w, b.w),
      h: mix(a.h, b.h),
      clip: mix(a.clip ?? fallbackHeight, b.clip ?? fallbackHeight),
      clipW: b.clipW === undefined && a.clipW === undefined ? undefined : mix(a.clipW ?? b.clipW, b.clipW ?? a.clipW),
      above: b.above ?? a.above,
      side: b.side ?? a.side,
    };
  }

  function renderPanel(panel, now) {
    if (!panel.size.width || !panel.size.height) return false;
    let keepAnimating = false;
    if (panel.animation) {
      const animation = panel.animation;
      const progress = Math.min(1, (now - animation.start) / animation.duration);
      const eased = 0.5 - Math.cos(Math.PI * progress) / 2;
      panel.focus = {
        x: animation.from.x + (animation.to.x - animation.from.x) * eased,
        y: animation.from.y + (animation.to.y - animation.from.y) * eased,
      };
      if (progress >= 0.5 && !animation.swapped) {
        animation.swapped = true;
        panel.focusId = animation.id;
        panel.focusGroupId = animation.groupId;
        syncVisibleCards(panel);
        animation.onHalf?.();
        updateHeaders();
        scheduleUrlSave();
      }
      if (progress >= 1) {
        panel.focus = animation.to;
        panel.animation = null;
        updateMapOverlay();
      } else keepAnimating = true;
    }
    if (panel.inertia) {
      panel.focus.x -= panel.inertia.x * (panel.inertia.gain || 1) / panel.config.zoom;
      panel.focus.y -= panel.inertia.y * (panel.inertia.gain || 1) / panel.config.zoom;
      panel.inertia.x *= panel.inertia.decay || 0.92;
      panel.inertia.y *= panel.inertia.decay || 0.92;
      if (Math.hypot(panel.inertia.x, panel.inertia.y) < 0.15) {
        panel.inertia = null;
        if (panel.level === 3) {
          const nearest = smallestDistance(
            graph.nodes.filter((node) => panel.visibleIds.has(node.id)),
            panel.focus,
          );
          if (nearest && nearest.id !== panel.focusId) turnToNode(nearest.id);
        }
      } else keepAnimating = true;
    }

    let transitionEase = 1;
    const transition = panel.transition;
    if (transition) {
      // Advance by frame time, capped per frame: opening a note measures many cards, and a long
      // first frame must not swallow the animation (it used to jump straight to the end).
      const step = transition.last === undefined ? 0 : Math.min(40, Math.max(0, now - transition.last));
      transition.last = now;
      transition.elapsed = (transition.elapsed || 0) + step;
      const t = Math.min(1, transition.elapsed / transition.duration);
      transitionEase = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      if (t >= 1) {
        for (const id of transition.leaving) {
          if (!panel.visibleIds.has(id)) panel.cardElements.get(id).hidden = true;
        }
        panel.transition = null;
        transitionEase = 1;
      } else keepAnimating = true;
    }
    if (panel.level === 3) panel.edges.style.opacity = panel.transition ? String(transitionEase) : "";

    wrapFocus(panel);
    if (panel.level === 2 && mapOpen && !panel.synced) panel.synced = { x: NaN, y: NaN };
    if (panel.level === 2 && mapOpen && !panel.animation && (panel.synced.x !== panel.focus.x || panel.synced.y !== panel.focus.y)) {
      panel.synced = { ...panel.focus };
      lastDrive = now;
      canvasApi.panToWorld?.(panel.focus.x, panel.focus.y);
    }
    const projected = new Map();
    const visibleNodes = graph.nodes.filter((node) => panel.visibleIds.has(node.id)
      || (panel.transition && panel.transition.leaving.has(node.id)));
    const cull = panel.config.cull || Infinity;
    const stacked = panel.level === 3 ? layoutNodePanel(panel) : null;
    for (const node of visibleNodes) {
      const isFocus = node.id === panel.focusId;
      const card = panel.cardElements.get(node.id);
      if (stacked) {
        const target = stacked.get(node.id);
        const previous = panel.transition?.from.get(node.id);
        let place = target;
        let opacity = 1;
        if (panel.transition) {
          const shift = (reference) => (reference.above === undefined ? 0 : reference.above ? -34 : 34);
          if (target && previous) place = lerpPlace(previous, target, transitionEase, node.height);
          else if (target) {
            place = lerpPlace({ ...target, scale: target.scale * 0.88, top: target.top + shift(target) }, target, transitionEase, node.height);
            opacity = transitionEase;
          } else if (previous) {
            place = lerpPlace(previous, { ...previous, scale: previous.scale * 0.88, top: previous.top + shift(previous) }, transitionEase, node.height);
            opacity = 1 - transitionEase;
          }
        }
        card.style.display = place ? "" : "none";
        if (!place) continue;
        card.style.height = `${place.clip ?? node.height}px`;
        card.style.width = `${place.clipW ?? node.width}px`;
        projected.set(node.id, { ...place, opacity });
        card.style.transform = `translate3d(${place.left}px, ${place.top}px, 0) scale(${place.scale})`;
        card.style.opacity = String(opacity);
        card.style.zIndex = isFocus ? "2" : "1";
        card.style.setProperty("--sp-read", "1");
        card.style.setProperty("--sp-scale", String(place.scale || 1));
        continue;
      }
      const center = projectPoint(cardCenter(node), panel.focus, panel.config, panel.size);
      const culled = !isFocus && center.distance > cull;
      card.style.display = culled ? "none" : "";
      if (culled) continue;
      const focusScale = Math.min(
        panel.config.zoom,
        (panel.size.width - 24) / node.width,
        (panel.size.height - 24) / node.height,
      );
      const scale = isFocus ? Math.max(0.1, Math.min(center.scale, focusScale)) : center.scale;
      const left = center.x - node.width * TEXT_CARD_WIDTH * scale / 2;
      const top = center.y - node.height * scale / 2;
      projected.set(node.id, { ...center, scale, left, top });
      card.style.transform = `translate3d(${left}px, ${top}px, 0) scale(${scale})`;
      card.style.opacity = isFocus ? "1" : String(center.alpha);
      card.style.zIndex = String(panel.raisedId === node.id ? 3000 : Math.max(1, 1000 - Math.round(center.distance * 100)));
    }

    for (const edge of graph.edges) {
      const path = panel.edgePaths.get(edge.id);
      const from = projected.get(edge.fromId);
      const to = projected.get(edge.toId);
      const visible = Boolean(from && to);
      path.style.display = visible ? "" : "none";
      if (!visible) continue;
      if (panel.level === 3) {
        if (edge.fromId !== panel.focusId && edge.toId !== panel.focusId) {
          path.style.display = "none";
          continue;
        }
        const other = edge.fromId === panel.focusId ? to : from;
        const own = edge.fromId === panel.focusId ? from : to;
        if (other.side) {
          const leftSide = other.side === "left";
          const start = { x: own.left + (leftSide ? 0 : own.w), y: own.top + own.h / 2 };
          const stop = { x: leftSide ? other.left + other.w : other.left, y: other.top + other.h / 2 };
          const reach = Math.max(14, Math.abs(stop.x - start.x) * 0.5);
          const dir = leftSide ? -1 : 1;
          path.setAttribute("d", `M ${start.x} ${start.y} C ${start.x + dir * reach} ${start.y}, ${stop.x - dir * reach} ${stop.y}, ${stop.x} ${stop.y}`);
        } else {
          const a = { x: from.left + from.w / 2, y: from.top + from.h };
          const end = { x: to.left + to.w / 2, y: to.top };
          const bend = Math.max(20, Math.abs(end.y - a.y) * 0.4);
          path.setAttribute("d", `M ${a.x} ${a.y} C ${a.x} ${a.y + bend}, ${end.x} ${end.y - bend}, ${end.x} ${end.y}`);
        }
        path.style.stroke = graph.nodeOf(edge.fromId === panel.focusId ? edge.toId : edge.fromId)?.color || "";
        continue;
      }
      path.style.stroke = "";
      path.classList.toggle("is-link-edge", edge.kind === "link");
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const bend = Math.max(22, Math.min(110, Math.hypot(dx, dy) * 0.32));
      const horizontal = Math.abs(dx) >= Math.abs(dy);
      const c1x = from.x + (horizontal ? Math.sign(dx) * bend : 0);
      const c1y = from.y + (horizontal ? 0 : Math.sign(dy) * bend);
      const c2x = to.x - (horizontal ? Math.sign(dx) * bend : 0);
      const c2y = to.y - (horizontal ? 0 : Math.sign(dy) * bend);
      path.setAttribute("d", `M ${from.x} ${from.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${to.x} ${to.y}`);
    }

    for (const group of graph.groups) {
      const path = panel.groupPaths.get(group.id);
      const points = groupPoints(group).map((point) => projectPoint(point, panel.focus, panel.config, panel.size));
      const left = Math.min(...points.map((point) => point.x));
      const right = Math.max(...points.map((point) => point.x));
      const top = Math.min(...points.map((point) => point.y));
      const bottom = Math.max(...points.map((point) => point.y));
      const night = document.body.classList.contains("theme-night");
      const nearGroup = panel.level === 2 && projectPoint(groupCenter(group), panel.focus, panel.config, panel.size).distance <= cull + 5;
      path.style.display = nearGroup ? "" : "none";
      const round = night !== document.body.classList.contains("groups-flipped");
      path.setAttribute("stroke", group.color);
      path.setAttribute("fill", round ? "none" : group.color);
      path.setAttribute("fill-opacity", round ? "0" : "0.08");
      path.setAttribute("d", round
        ? `M ${left + (right - left) / 2} ${top} A ${(right - left) / 2} ${(bottom - top) / 2} 0 1 1 ${left + (right - left) / 2} ${bottom} A ${(right - left) / 2} ${(bottom - top) / 2} 0 1 1 ${left + (right - left) / 2} ${top}`
        : `M ${left} ${top} H ${right} V ${bottom} H ${left} Z`);
    }
    updateLabels(panel, panel.transition ? new Map() : projected);
    if (panel.level === 3) panel.lastPlaces = projected;
    if (panel.level === 3) updateMapOverlay(false);
    return keepAnimating;
  }

  function scheduleRender() {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame((now) => {
      renderFrame = 0;
      let keepAnimating = false;
      if (panel2Open) keepAnimating = renderPanel(panel2, now) || keepAnimating;
      if (panel3Open) keepAnimating = renderPanel(panel3, now) || keepAnimating;
      if (routeState?.animation) {
        const elapsed = now - routeState.start;
        const progress = Math.min(1, elapsed / 900);
        updateRouteProgress(progress);
        if (progress >= 1) routeState.animation = false;
        else keepAnimating = true;
      }
      if (keepAnimating) scheduleRender();
    });
  }

  function updateMapOverlayGeometry(measure = true) {
    if (measure || !cachedViewportRect || !cachedCanvasRect) {
      cachedViewportRect = viewport.getBoundingClientRect();
      cachedCanvasRect = canvasApi.canvas.getBoundingClientRect();
    }
    const view = cachedViewportRect;
    frameOverlay.style.left = `${view.left}px`;
    frameOverlay.style.top = `${view.top}px`;
    frameOverlay.setAttribute("width", String(view.width));
    frameOverlay.setAttribute("height", String(view.height));
    frameOverlay.setAttribute("viewBox", `0 0 ${view.width} ${view.height}`);
  }

  function worldToOverlay(point, canvasRect, viewportRect) {
    const scale = canvasApi.getScale();
    return {
      x: canvasRect.left + point.x * scale - viewportRect.left,
      y: canvasRect.top + point.y * scale - viewportRect.top,
    };
  }

  function updateMapOverlay(measure = true) {
    if (!frameOverlay.isConnected) return;
    focusFrames.replaceChildren();
    updateMinimapFocus();
    if (!mapOpen) return;
    updateMapOverlayGeometry(measure);
    const canvasRect = canvasApi.getCanvasRect?.(canvasApi.getScale()) || cachedCanvasRect;
    const viewportRect = cachedViewportRect;
    const mapScale = canvasApi.getScale();
    if (panel3Open && panel3.focusId) {
      const node = graph.nodeOf(panel3.focusId);
      if (node) {
        const topLeft = worldToOverlay({ x: node.left, y: node.top }, canvasRect, viewportRect);
        focusFrames.append(svgElement("rect", {
          class: "sp-node-highlight",
          x: topLeft.x - 3,
          y: topLeft.y - 3,
          width: node.width * mapScale + 6,
          height: node.height * mapScale + 6,
        }));
      }
    }

    for (const level of [2]) {
      if (!panel2Open) continue;
      const panel = panels.get(level);
      const point = panel2.focus;
      const center = worldToOverlay(point, canvasRect, viewportRect);
      const visibleWidth = panel.size.width / panel.config.zoom * mapScale;
      const visibleHeight = panel.size.height / panel.config.zoom * mapScale;
      const rect = svgElement("rect", {
        x: center.x - visibleWidth / 2,
        y: center.y - visibleHeight / 2,
        width: visibleWidth,
        height: visibleHeight,
      });
      const label = svgElement("text", {
        x: center.x - visibleWidth / 2 + 3,
        y: center.y - visibleHeight / 2 - 4,
      });
      label.textContent = String(level);
      focusFrames.append(rect, label);
    }
    if (routeState) redrawRouteGeometry(canvasRect, viewportRect);
  }

  function updateMinimapFocus() {
    const svg = document.getElementById("minimap-svg");
    if (!svg) return;
    let group = svg.querySelector("#rc-minimap-focus");
    if (!group) {
      group = svgElement("g", { id: "rc-minimap-focus" });
      svg.append(group);
    }
    group.replaceChildren();
    if (panel2Open) {
      const panel = panels.get(2);
      const width = panel.size.width / panel.config.zoom;
      const height = panel.size.height / panel.config.zoom;
      group.append(svgElement("rect", {
        class: "rc-minimap-panel2",
        x: panel2.focus.x - width / 2,
        y: panel2.focus.y - height / 2,
        width,
        height,
      }));
    }
    const node = panel3Open && panel3.focusId ? graph.nodeOf(panel3.focusId) : null;
    if (node) {
      group.append(svgElement("rect", {
        class: "rc-minimap-node",
        x: node.left, y: node.top, width: node.width, height: node.height,
      }));
    }
  }

  let routeGeometry = [];
  let activeRoutePath = null;
  let activeRouteHead = null;
  let activeRouteRing = null;
  let activeRouteLength = 0;

  function drawTourRoute(tour, stop, progress = 0) {
    paintTourBadges(tour, stop);
    routeState = { tour, stop, progress, animation: false };
    routeGroup.replaceChildren();
    activeRoutePath = null;
    activeRouteHead = null;
    activeRouteRing = null;
    activeRouteLength = 0;
    routeGeometry = tour.stops.slice(0, -1).map((entry, index) => {
      const from = graph.nodeOf(entry.nodeId);
      const to = graph.nodeOf(tour.stops[index + 1].nodeId);
      const group = to ? graph.groupOf(to.id) : null;
      return { from, to, color: group?.color || "currentColor", index };
    }).filter((segment) => segment.from && segment.to);

    for (const segment of routeGeometry) {
      const path = svgElement("path", { "data-segment": segment.index });
      path.style.stroke = segment.color;
      path.style.strokeWidth = "4.5";
      if (segment.index < stop) {
        path.classList.add("is-tour-complete");
      } else if (segment.index === stop && stop < routeGeometry.length) {
        path.classList.add("is-tour-active");
        const gradient = svgElement("linearGradient", { id: "sp-tour-gradient", x1: "0%", x2: "100%" });
        const start = svgElement("stop", { offset: "0%" });
        start.setAttribute("stop-color", segment.color);
        start.setAttribute("stop-opacity", "0.12");
        const end = svgElement("stop", { offset: "100%" });
        end.setAttribute("stop-color", segment.color);
        end.setAttribute("stop-opacity", "1");
        const defs = svgElement("defs");
        gradient.append(start, end);
        defs.append(gradient);
        routeGroup.append(defs);
        path.setAttribute("stroke", "url(#sp-tour-gradient)");
        activeRoutePath = path;
        activeRouteHead = svgElement("circle", { r: 5, fill: segment.color });
        activeRouteRing = svgElement("circle", { r: 8, fill: "none", stroke: segment.color, class: "sp-tour-head-ring" });
        routeGroup.append(path, activeRouteRing, activeRouteHead);
        continue;
      } else {
        path.classList.add("is-tour-future");
      }
      path.style.strokeWidth = segment.index > stop ? "1" : "4.5";
      routeGroup.append(path);
    }
    updateMapOverlay();
    if (stop < routeGeometry.length) {
      {
        routeState.animation = true;
        routeState.start = performance.now();
        activeRouteLength = 0;
        scheduleRender();
      }
    }
    updateRouteProgress(progress);
    scheduleUrlSave();
  }

  function updateRouteProgress(progress) {
    if (!routeState) return;
    routeState.progress = progress;
    if (!activeRoutePath || !activeRouteHead || !activeRouteLength) return;
    activeRoutePath.setAttribute("stroke-dasharray", String(activeRouteLength));
    activeRoutePath.setAttribute("stroke-dashoffset", String(activeRouteLength * (1 - progress)));
    const head = activeRoutePath.getPointAtLength(activeRouteLength * progress);
    activeRouteHead.setAttribute("cx", String(head.x));
    activeRouteHead.setAttribute("cy", String(head.y));
    activeRouteRing?.setAttribute("cx", String(head.x));
    activeRouteRing?.setAttribute("cy", String(head.y));
  }

  function redrawRouteGeometry(canvasRect, viewportRect) {
    for (const segment of routeGeometry) {
      const path = routeGroup.querySelector(`path[data-segment="${segment.index}"]`);
      if (!path) continue;
      const from = worldToOverlay(cardCenter(segment.from), canvasRect, viewportRect);
      const to = worldToOverlay(cardCenter(segment.to), canvasRect, viewportRect);
      const midpointX = (from.x + to.x) / 2;
      const midpointY = (from.y + to.y) / 2;
      path.setAttribute("d", `M ${from.x} ${from.y} Q ${midpointX} ${midpointY} ${to.x} ${to.y}`);
    }
    if (!activeRoutePath || !activeRouteHead || !routeState) return;
    activeRouteLength = activeRoutePath.getTotalLength();
    updateRouteProgress(routeState.progress || 0);
  }

  function clearTourRoute() {
    paintTourBadges(null);
    routeState = null;
    routeGeometry = [];
    activeRoutePath = null;
    activeRouteHead = null;
    activeRouteRing = null;
    routeGroup.replaceChildren();
    scheduleUrlSave();
  }

  function startTourStop(nodeId) {
    const node = graph.nodeOf(nodeId);
    if (!node) return;
    const wasOpen = panel2Open && !panel3Open;
    panel2Open = true;
    mapOpen = true;
    if (!panel3Open) activeLevel = 2;
    const group = graph.groupOf(node.id);
    if (panel3Open) animateFocus(panel3, cardCenter(node), node.id, node.groupId);
    else {
      panel3.focusId = node.id;
      panel3.focus = cardCenter(node);
    }
    if (wasOpen) animateFocus(panel2, cardCenter(node), node.id, node.groupId);
    else setFocus(panel2, cardCenter(node), node.id, node.groupId);
    ignoreScaleUntil = performance.now() + 900;
    lastDrive = performance.now() + 1200;
    if (canvasApi.progress(canvasApi.getScale()) < 0.2) canvasApi.zoomToProgress(0.28);
    const target = cardCenter(node);
    const pan = () => canvasApi.panToWorld?.(target.x, target.y);
    pan();
    syncLayout();
  }

  let tourStyle = null;
  function paintTourBadges(tour, stop) {
    tourStyle ||= document.head.appendChild(document.createElement("style"));
    if (!tour) {
      tourStyle.textContent = "";
      return;
    }
    tourStyle.textContent = tour.stops.map((entry, index) => {
      const color = graph.groupOf(entry.nodeId)?.color || "currentColor";
      const id = CSS.escape(entry.nodeId);
      const active = index === stop;
      return `.sp-card[data-node-id="${id}"]::after{content:"${index + 1}";--tour-color:${color};${active ? "background:var(--tour-color);color:#000;" : ""}}`
        + `.sp-card[data-node-id="${id}"]{${active ? "box-shadow:0 0 0 3px " + color + ";" : ""}}`;
    }).join("\n");
  }

  function handleCardLink(link) {
    const node = canvasApi.nodeForLink(link);
    if (!node) return false;
    turnToNode(node.dataset.nodeId);
    return true;
  }

  function handleCardClick(event, panel) {
    if (!(event.target instanceof Element)) return;
    if (Date.now() <= (window.__canvasSuppressClickUntil || 0)) return;
    if (event.target.closest("a[href], button, iframe, audio, video")) return;
    const card = event.target.closest(".sp-card[data-node-id]");
    if (!card || card.hidden || !panel.visibleIds.has(card.dataset.nodeId)) return;
    const node = graph.nodeOf(card.dataset.nodeId);
    if (!node) return;
    if (panel.level === 2) {
      panel.raisedId = node.id;
      scheduleRender();
    }
    if (node.id === panel.focusId) return;
    // Phone, text panel: a tap on a note brings it to the middle; its title opens it in node.
    const phoneText = mobileQuery.matches && panel.level === 2;
    if (!phoneText && (panel.level === 3 || panel3Open)) turnToNode(node.id);
    else {
      animateFocus(panel2, cardCenter(node), node.id, node.groupId);
      activeLevel = 2;
      syncLayout();
    }
  }

  function beginDrag(event, panel) {
    if (event.button !== 0 || event.target.closest("button, iframe, audio, video")) return;
    // A finger may start a drag on a link (a tap still follows it); a mouse would drag the link.
    if (event.pointerType !== "touch" && event.target.closest("a[href]")) return;
    if (panel.drag || panel.level === 3) return;
    panel.drag = {
      // A drag that starts in a note's text scrolls that text when it goes up or down and the
      // text can scroll that way; any other drag (sideways, empty space, a short note) moves the world.
      content: event.target.closest(".sp-card .node-content"),
      mode: null,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false,
      velocityX: 0,
      velocityY: 0,
    };
    panel.animation = null;
    panel.inertia = null;
  }

  function moveDrag(event, panel) {
    const drag = panel.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    // A finger always trembles a little; it takes a bit more before a touch becomes a drag.
    const threshold = event.pointerType === "touch" ? 8 : 4;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > threshold) {
      drag.moved = true;
      panel.body.classList.add("is-sphere-dragging");
      try {
        panel.body.setPointerCapture(event.pointerId);
      } catch (error) {
        if (!(error instanceof DOMException)) throw error;
      }
    }
    if (!drag.moved) return;
    if (!drag.mode) {
      const totalX = event.clientX - drag.x;
      const totalY = event.clientY - drag.y;
      const content = drag.content;
      const canScroll = content && Math.abs(totalY) > Math.abs(totalX) && (totalY > 0
        ? content.scrollTop > 0
        : content.scrollTop + content.clientHeight < content.scrollHeight - 1);
      drag.mode = canScroll ? "scroll" : "world";
    }
    drag.velocityX = dx;
    drag.velocityY = dy;
    drag.lastMove = performance.now();
    drag.touch = event.pointerType === "touch";
    if (drag.mode === "scroll") {
      drag.content.scrollTop -= dy;
      event.preventDefault();
      return;
    }
    // The sphere compresses movement near the centre to 1 / soft; this gain undoes that, so the
    // text under the finger follows the finger.
    const gain = panel.config.soft || 1;
    panel.focus.x -= dx * gain / panel.config.zoom;
    panel.focus.y -= dy * gain / panel.config.zoom;
    event.preventDefault();
    updateMapOverlay(false);
    scheduleRender();
  }

  function flingContent(content, velocity) {
    let speed = velocity;
    const step = () => {
      if (Math.abs(speed) < 0.3 || !content.isConnected) return;
      const before = content.scrollTop;
      content.scrollTop -= speed;
      if (content.scrollTop === before) return;
      speed *= 0.95;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function endDrag(event, panel) {
    const drag = panel.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    panel.drag = null;
    panel.body.classList.remove("is-sphere-dragging");
    if (drag.moved) {
      window.__canvasSuppressClickUntil = Date.now() + 350;
      // Touch: a shorter, softer glide (no glide at all if the finger rested before lifting).
      // Trackpad and mouse keep the original feel.
      const rested = performance.now() - (drag.lastMove || 0) > 120;
      if (drag.mode === "scroll") {
        if (!rested) flingContent(drag.content, drag.velocityY);
        return;
      }
      const gain = panel.config.soft || 1;
      if (drag.touch && rested) panel.inertia = null;
      else if (drag.touch) panel.inertia = { x: drag.velocityX, y: drag.velocityY, decay: 0.935, gain };
      else panel.inertia = { x: drag.velocityX, y: drag.velocityY, gain };
      scheduleRender();
    } else if (panel.level === 3) {
      const nearest = smallestDistance(
        graph.nodes.filter((node) => panel.visibleIds.has(node.id)),
        panel.focus,
      );
      if (nearest && nearest.id !== panel.focusId) turnToNode(nearest.id);
    }
  }

  for (const panel of [panel2, panel3]) {
    panel.body.addEventListener("pointerdown", (event) => beginDrag(event, panel));
    panel.body.addEventListener("pointermove", (event) => moveDrag(event, panel));
    panel.body.addEventListener("pointerup", (event) => endDrag(event, panel));
    panel.body.addEventListener("pointercancel", (event) => endDrag(event, panel));
    panel.body.addEventListener("click", (event) => handleCardClick(event, panel));
    // A link only works in the focused note. A tap on a link in any other card selects that card
    // instead, so a link is never opened by accident while moving around.
    panel.body.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]");
      const card = link?.closest(".sp-card[data-node-id]");
      // A drag that started on a link never follows that link when the finger lifts.
      if (link && Date.now() <= (window.__canvasSuppressClickUntil || 0)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      // A note's title in the text panel opens that note in the node panel.
      if (card && panel.level === 2 && link.classList.contains("md-card-title-link")) {
        event.preventDefault();
        event.stopPropagation();
        const node = graph.nodeOf(card.dataset.nodeId);
        if (!node) return;
        if (panel3Open) {
          turnToNode(node.id);
        } else openNode(node);
        return;
      }
      if (!card || card.dataset.nodeId === panel.focusId) return;
      event.preventDefault();
      event.stopPropagation();
      handleCardClick({ target: card }, panel);
    }, true);
    panel.body.addEventListener("keydown", (event) => {
      if (!["Enter", " "].includes(event.key) || !(event.target instanceof Element)) return;
      const card = event.target.closest(".sp-card[data-node-id]");
      if (!card || card.hidden) return;
      event.preventDefault();
      handleCardClick({ target: card }, panel);
    });
  }

  panel2.body.addEventListener("wheel", (event) => {
    if (event.ctrlKey || event.metaKey) return;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;
    const content = event.target instanceof Element ? event.target.closest(".node-content") : null;
    if (content && Math.abs(dy) >= Math.abs(dx)) {
      const canScroll = dy < 0 ? content.scrollTop > 0 : content.scrollTop + content.clientHeight < content.scrollHeight - 1;
      if (canScroll) return;
    }
    event.preventDefault();
    panel2.animation = null;
    panel2.inertia = null;
    panel2.focus = {
      x: panel2.focus.x + dx / panel2.config.zoom,
      y: panel2.focus.y + dy / panel2.config.zoom,
    };
    updateMapOverlay(false);
    scheduleRender();
  }, { passive: false });

  window.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || !viewport.contains(event.target)) return;
    if (Date.now() <= (window.__canvasSuppressClickUntil || 0)) return;
    // Map, with text readable: a note's title opens that note in the text panel. Only for a
    // real tap: not at the end of a pinch or while the zoom is still settling.
    const title = event.target.closest(".md-card-title-link");
    const titleNode = title && graph.nodeOf(title.closest(".node[data-node-id]")?.dataset.nodeId);
    const settled = performance.now() - lastMapScaleChange > 450 && performance.now() > pinchQuietUntil;
    if (titleNode && !settled) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (titleNode && canvasApi.progress(canvasApi.getScale()) >= TEXT_PROGRESS) {
      event.preventDefault();
      event.stopPropagation();
      if (panel2Open) {
        animateFocus(panel2, cardCenter(titleNode), titleNode.id, titleNode.groupId);
        activeLevel = 2;
        syncLayout();
      } else openText(cardCenter(titleNode));
      return;
    }
    if (event.target.closest("a[href], button, iframe, audio, video, input, textarea, .node-controls")) return;
    const element = event.target.closest(".node[data-node-id]");
    const node = element && graph.nodeOf(element.dataset.nodeId);
    if (!node) return;
    event.preventDefault();
    event.stopPropagation();
    // Stay in map (and always on a phone): move to the note in the map, open no panels
    if (!autoPanels()) {
      const point = cardCenter(node);
      canvasApi.panToWorld?.(point.x, point.y);
      return;
    }
    showNodeEverywhere(node);
  }, true);

  let lastMapScaleChange = 0;
  let pinchQuietUntil = 0;
  viewport.addEventListener("touchstart", (event) => {
    if (event.touches.length > 1) pinchQuietUntil = performance.now() + 700;
  }, { passive: true, capture: true });
  viewport.addEventListener("touchend", (event) => {
    if (event.touches.length > 0 || performance.now() < pinchQuietUntil) pinchQuietUntil = performance.now() + 500;
  }, { passive: true, capture: true });

  function onMapScale(scale) {
    lastMapScaleChange = performance.now();
    if (!autoPanels()) scheduleMapTabs();
    const progress = canvasApi.progress(scale);
    const now = performance.now();
    if (now > ignoreScaleUntil) {
      if (mapOpen && autoPanels() && progress >= TEXT_PROGRESS && !panel2Open && !textDismissed) {
        openText();
      }
      if (mapOpen && autoPanels() && progress >= NODE_PROGRESS && !panel3Open && !nodeDismissed) {
        openNode(smallestDistance(graph.nodes, nearestAtPointer()));
      }
      if (mapOpen && progress < NODE_PROGRESS && lastMapProgress >= NODE_PROGRESS && panel3Open) closePanel(3);
      if (mapOpen && progress < TEXT_PROGRESS && lastMapProgress >= TEXT_PROGRESS && panel2Open) closePanel(2);
      if (progress < NODE_PROGRESS - 0.02) nodeDismissed = false;
      if (progress < TEXT_PROGRESS - 0.02) textDismissed = false;
      activeProgress = progress;
    }
    lastMapProgress = progress;
    updateHeader(1);
    updateMapPeek(progress);
    updateReadingMarker();
    updateMapOverlay(false);
    scheduleRender();
  }

  function pointForPointer(event) {
    pointerPosition = { x: event.clientX, y: event.clientY };
  }
  window.addEventListener("pointermove", pointForPointer, { passive: true });

  function setProgressFromRuler(progress) {
    const amount = Math.max(0, Math.min(1, progress));
    activeProgress = amount;
    readingScale.classList.add("is-ruler-active");
    window.clearTimeout(readingScaleActivityTimer);
    readingScaleActivityTimer = window.setTimeout(() => readingScale.classList.remove("is-ruler-active"), 1400);
    canvasApi.zoomToProgress(amount);
    updateReadingMarker();
    if (amount < NODE_PROGRESS && panel3Open) closePanel(3);
    if (amount < TEXT_PROGRESS && panel2Open) closePanel(2);
    if (!autoOpen) updateMapPeek(amount);
  }

  let rulerDrag = null;
  let readingScaleActivityTimer = 0;
  window.addEventListener("pointerdown", (event) => {
    if (!(event.target instanceof Element) || !event.target.closest(".reading-scale") || event.button !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    // A neighbour label under the ruler (left panel edge on a phone) wins: open it, don't move the ruler
    const labelUnder = document.elementsFromPoint(event.clientX, event.clientY)
      .find((element) => element.classList?.contains("sp-tab") && !element.hidden);
    if (labelUnder) {
      labelUnder.click();
      return;
    }
    const line = readingScale.querySelector(".reading-scale-line");
    const rect = line?.getBoundingClientRect();
    if (!rect || !rect.height) return;
    rulerDrag = { pointerId: event.pointerId, top: rect.top, height: rect.height };
    try {
      readingScale.setPointerCapture(event.pointerId);
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
    }
    setProgressFromRuler(1 - (event.clientY - rect.top) / rect.height);
  }, true);
  window.addEventListener("pointermove", (event) => {
    if (!rulerDrag || event.pointerId !== rulerDrag.pointerId) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    setProgressFromRuler(1 - (event.clientY - rulerDrag.top) / rulerDrag.height);
  }, { capture: true, passive: false });
  const endRulerDrag = (event) => {
    if (!rulerDrag || event.pointerId !== rulerDrag.pointerId) return;
    event.stopImmediatePropagation();
    rulerDrag = null;
  };
  window.addEventListener("pointerup", endRulerDrag, true);
  window.addEventListener("pointercancel", endRulerDrag, true);
  window.addEventListener("keydown", (event) => {
    if (!(event.target instanceof Element) || !event.target.closest(".reading-scale")) return;
    const keys = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const next = event.key === "Home" ? 0 : event.key === "End" ? 1
      : activeProgress + (event.key === "ArrowUp" || event.key === "ArrowRight" ? 0.05 : -0.05);
    setProgressFromRuler(next);
  }, true);

  const mobileQuery = matchMedia("(max-width: 760px)");
  let readingScaleHome = null;
  function setMobileState() {
    const mobile = mobileQuery.matches;
    document.body.classList.toggle("sp-mobile-panels", mobile);
    const minimap = document.querySelector("#minimap-panel");
    const minimapButton = document.querySelector("#minimap-toolbar-button");
    if (mobile && minimap) minimap.hidden = true;
    if (minimapButton) minimapButton.hidden = mobile;
    // Phone: the ruler runs along the left edge. Draw it inside the panel layout, under the
    // neighbour labels, so labels at the panel edge sit on top of it and stay tappable.
    if (mobile && readingScale.parentElement !== layout) {
      readingScaleHome = readingScaleHome || { parent: readingScale.parentElement, next: readingScale.nextSibling };
      layout.append(readingScale);
    } else if (!mobile && readingScaleHome && readingScale.parentElement === layout) {
      readingScaleHome.parent.insertBefore(readingScale, readingScaleHome.next?.parentNode === readingScaleHome.parent ? readingScaleHome.next : null);
    }
    if (mobile && activeLevel === 1) selectLevel(1);
    updateHeaders();
    applyMapCap();
    scheduleMapTabs();
    updateMapOverlay();
  }
  mobileQuery.addEventListener("change", setMobileState);
  const toolbarElement = document.querySelector(".toolbar");
  // Phone: the menu bar's box ends after its widest row (title or menu items), like on desktop,
  // so the top of the map / text / node row stays open to its right.
  function fitToolbarWidth() {
    if (!toolbarElement) return;
    if (!mobileQuery.matches) {
      if (toolbarElement.style.width) toolbarElement.style.width = "";
      return;
    }
    const left = toolbarElement.getBoundingClientRect().left;
    let right = 0;
    for (const child of toolbarElement.children) {
      if (child.classList.contains("publication-title")) {
        for (const part of child.children) right = Math.max(right, part.getBoundingClientRect().right - left);
        continue;
      }
      const rect = child.getBoundingClientRect();
      if (rect.width && rect.height) right = Math.max(right, rect.right - left);
    }
    const width = `${Math.min(window.innerWidth, Math.ceil(right + 10))}px`;
    if (right > 0 && toolbarElement.style.width !== width) toolbarElement.style.width = width;
  }
  function syncToolbarOffset() {
    fitToolbarWidth();
    const height = toolbarElement ? Math.ceil(toolbarElement.getBoundingClientRect().height) : 0;
    document.documentElement.style.setProperty("--rc-toolbar-h", `${height}px`);
    layout.style.top = mobileQuery.matches ? "" : `${height}px`;
  }
  if (toolbarElement) new ResizeObserver(syncToolbarOffset).observe(toolbarElement);
  mobileQuery.addEventListener("change", syncToolbarOffset);
  syncToolbarOffset();
  // Text size for phones and tablets: a small and a large A. Scales the text in the text and
  // node panels (the map has its own zoom). Remembered on this device.
  const TEXT_SIZES = [0.85, 1, 1.15, 1.3, 1.5];
  const textSize = document.createElement("div");
  textSize.className = "rc-text-size";
  textSize.setAttribute("role", "group");
  textSize.setAttribute("aria-label", "Text size");
  const smallerText = document.createElement("button");
  smallerText.type = "button";
  smallerText.className = "rc-text-size-smaller";
  smallerText.textContent = "A";
  smallerText.setAttribute("aria-label", "Smaller text");
  const largerText = document.createElement("button");
  largerText.type = "button";
  largerText.className = "rc-text-size-larger";
  largerText.textContent = "A";
  largerText.setAttribute("aria-label", "Larger text");
  textSize.append(smallerText, largerText);
  let textStep = Math.max(0, TEXT_SIZES.indexOf(Number(localStorage.getItem("rc-text-size")) || 1));
  function applyTextSize() {
    const value = TEXT_SIZES[textStep];
    document.documentElement.style.setProperty("--rc-text-scale", String(value));
    smallerText.disabled = textStep === 0;
    largerText.disabled = textStep === TEXT_SIZES.length - 1;
    try {
      localStorage.setItem("rc-text-size", String(value));
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
    }
    // Card heights in the node panel follow their text, so measure again.
    panel2.naturalH.clear();
    panel3.naturalH.clear();
    scheduleRender();
  }
  smallerText.addEventListener("click", () => { textStep = Math.max(0, textStep - 1); applyTextSize(); });
  largerText.addEventListener("click", () => { textStep = Math.min(TEXT_SIZES.length - 1, textStep + 1); applyTextSize(); });
  const touchDevice = matchMedia("(pointer: coarse)");
  // Phone: in the free space right of the menu bar, small A at the title row and large A at the
  // menu row. Tablet: at the end of the menu bar.
  function placeTextSize() {
    const show = mobileQuery.matches || touchDevice.matches;
    textSize.hidden = !show;
    if (!show || !toolbarElement) return;
    if (mobileQuery.matches) {
      if (textSize.parentElement !== document.body) document.body.append(textSize);
      const rect = toolbarElement.getBoundingClientRect();
      textSize.style.left = `${Math.round(rect.right)}px`;
      textSize.style.height = `${Math.round(rect.height)}px`;
    } else {
      textSize.style.left = "";
      textSize.style.height = "";
      if (textSize.parentElement !== toolbarElement) toolbarElement.append(textSize);
    }
  }
  if (toolbarElement) new ResizeObserver(placeTextSize).observe(toolbarElement);
  mobileQuery.addEventListener("change", placeTextSize);
  touchDevice.addEventListener("change", placeTextSize);
  window.addEventListener("resize", placeTextSize);
  placeTextSize();
  applyTextSize();

  function routeToUrlState(id, stop, tour) {
    routeState = id
      ? { ...(routeState || {}), id, stop, tour, progress: routeState?.progress || 0 }
      : null;
    scheduleUrlSave();
  }

  const panelApi = {
    graph,
    openText,
    openNode,
    closePanel,
    selectLevel,
    turnToNode,
    setFocus,
    startTourStop,
    drawTourRoute,
    clearTourRoute,
    setTourState: routeToUrlState,
    handleCardLink,
    onCanvasScale: onMapScale,
    updateMapOverlay,
    getPanelState() {
      return {
        mapOpen,
        panel2Open,
        panel3Open,
        activeLevel,
        panel2Focus: panel2.focusId,
        panel3Focus: panel3.focusId,
      };
    },
  };
  window.__cataloguePanels = panelApi;
  canvasApi.onScale = onMapScale;

  function syncGroupAppearance() {
    scheduleRender();
  }
  new MutationObserver(syncGroupAppearance).observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
  });
  let followTimer = 0;
  function followMap() {
    if (performance.now() - lastDrive < 250) return;
    window.clearTimeout(followTimer);
    followTimer = window.setTimeout(settleFollow, 220);
  }

  function settleFollow() {
    if (!panel2Open || !mapOpen || panel2.drag || panel2.animation || panel2.inertia) return;
    if (performance.now() - lastDrive < 250) return;
    const centre = canvasApi.getWorldPoint();
    if (!Number.isFinite(centre.x)) return;
    const nearest = smallestDistance(graph.nodes, centre);
    lastDrive = performance.now() + 700;
    animateFocus(panel2, centre, nearest?.id ?? panel2.focusId, nearest?.groupId ?? panel2.focusGroupId);
  }

  viewport.addEventListener("scroll", followMap, { passive: true });
  viewport.addEventListener("scroll", () => { updateMapOverlay(); if (!autoPanels()) { updateMapPeek(); scheduleMapTabs(); } }, { passive: true });
  window.addEventListener("resize", updateMapOverlay);
  layout.addEventListener("dblclick", (event) => {
    if (event.target instanceof Element && event.target.closest(".sp-label[data-group-id]")) {
      document.body.classList.toggle("groups-flipped");
    }
  });
  new ResizeObserver(() => {
    document.body.classList.toggle("rc-map-narrow", viewport.clientWidth < 560);
    placeMinimap();
    scheduleMapTabs();
    updateMapOverlay();
  }).observe(viewport);

  syncVisibleCards(panel2);
  syncVisibleCards(panel3);
  syncLayout();
  setMobileState();
  onMapScale(canvasApi.getScale());
  // Restored with text/node panels open: the narrow map starts unscrolled and can show nothing.
  // Once the panels have their widths, centre the map on what panels 2/3 are showing.
  if (mapOpen && (panel2Open || panel3Open)) {
    const target = panel3Open ? panel3.focus : panel2.focus;
    window.setTimeout(() => { if (mapOpen && target) canvasApi.panToWorld?.(target.x, target.y, true); }, 450);
  }
  initializeTours(panelApi);
  return panelApi;
}
