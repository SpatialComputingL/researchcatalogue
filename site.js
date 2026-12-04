(() => {
  // First visit: always start at the map, ignoring any saved view or panel state in the URL.
  try {
    if (!localStorage.getItem("rc-visited")) {
      localStorage.setItem("rc-visited", "1");
      const url = new URL(location.href);
      const keys = ["canvasViews", "canvasView", "panels", "p2", "p3", "tour", "stop", "navigation"];
      if (keys.some((key) => url.searchParams.has(key))) {
        keys.forEach((key) => url.searchParams.delete(key));
        location.replace(url.href);
        return;
      }
    }
  } catch { /* storage unavailable */ }
  const modelNode = document.querySelector("#node-ca93d4f84581e0a4");
  const modelContent = modelNode?.querySelector(".node-content");
  const modelLink = modelContent?.querySelector('a[href*="lab-3d-viewer.html"]');
  if (modelNode && modelContent && modelLink) {
    const exportedModelUrl = new URL(modelLink.getAttribute("href"), document.baseURI);
    const customModelUrl = new URL("024_lab-3d-viewer.html", exportedModelUrl);
    const previewUrl = new URL(customModelUrl);
    previewUrl.searchParams.set("preview", "1");
    const openLink = modelLink.cloneNode(true);
    openLink.className = "model-preview-link";
    openLink.textContent = "Open interactive model \u2197\uFE0E";
    openLink.href = customModelUrl.href;
    const startButton = document.createElement("button");
    startButton.type = "button";
    startButton.className = "model-preview-start";
    startButton.textContent = "Tap to start the 3D model";
    const startPreview = (event) => {
      event?.stopPropagation();
      const previewFrame = document.createElement("iframe");
      previewFrame.className = "model-preview-frame";
      previewFrame.title = "Orbitable Spatial Computing Lab 3D model";
      previewFrame.src = previewUrl.href;
      startButton.isConnected ? startButton.replaceWith(previewFrame) : modelContent.append(previewFrame);
    };
    startButton.addEventListener("click", startPreview);
    modelContent.replaceChildren(openLink, startButton);
    // The live WebGL frame only runs when the map is zoomed in enough to see it.
    window.setInterval(() => {
      const scale = window.__catalogueCanvas?.getScale?.();
      if (!scale) return;
      const frame = modelContent.querySelector(".model-preview-frame");
      const box = modelNode.getBoundingClientRect();
      const visible = box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight;
      if (scale >= 0.15 && visible && !frame) startPreview();
      else if (scale < 0.12 && frame) frame.replaceWith(startButton);
    }, 400);
    modelNode.classList.add("model-preview-node", "overview-orbit-node");
  }

  const navigationButton = document.querySelector("#contents-toolbar-button");
  const contentsOverlay = document.querySelector("#contents-overlay");
  const contentsPanel = document.querySelector("#contents-panel");
  if (!navigationButton || !contentsOverlay || !contentsPanel) return;
  const contentsNavigation = contentsPanel.querySelector(".contents-navigation");
  const contentsPageLinks = [...contentsPanel.querySelectorAll(".contents-link[href]")];

  const toolbar = document.querySelector(".toolbar");
  const toolbarButtons = [...(toolbar?.querySelectorAll(":scope > button") || [])];
  toolbarButtons[0]?.classList.add("zoom-out-button");
  toolbarButtons[1]?.classList.add("zoom-in-button");
  toolbarButtons[2]?.classList.add("reset-zoom-button");
  const themeButton = document.createElement("button");
  themeButton.type = "button";
  themeButton.id = "theme-toggle-button";
  themeButton.className = "theme-toggle-button";
  const savedTheme = localStorage.getItem("spatial-lab-theme");
  const initialTheme = savedTheme === "night" || (savedTheme !== "day" && (new Date().getHours() < 7 || new Date().getHours() >= 18));
  document.body.classList.toggle("theme-night", initialTheme);
  const syncThemeButton = () => {
    const isNight = document.body.classList.contains("theme-night");
    themeButton.setAttribute("aria-pressed", String(isNight));
    themeButton.setAttribute("aria-label", isNight ? "Enable light mode" : "Enable night mode");
    themeButton.innerHTML = isNight
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.1A8.4 8.4 0 0 1 8.9 3.8 8.7 8.7 0 1 0 20.2 15.1Z"></path></svg>';
  };
  syncThemeButton();
  themeButton.addEventListener("click", () => {
    document.body.classList.toggle("theme-night");
    document.body.classList.remove("groups-flipped");
    localStorage.setItem("spatial-lab-theme", document.body.classList.contains("theme-night") ? "night" : "day");
    syncThemeButton();
  });
  const readingScale = document.createElement("div");
  readingScale.className = "reading-scale";
  readingScale.tabIndex = 0;
  readingScale.setAttribute("role", "slider");
  readingScale.setAttribute("aria-label", "Reading scale");
  readingScale.setAttribute("aria-orientation", "vertical");
  readingScale.innerHTML = '<span class="reading-scale-label reading-scale-label-top">long read</span><span class="reading-scale-line"><span class="reading-scale-ticks"></span><span class="reading-scale-marker"></span></span><span class="reading-scale-label reading-scale-label-bottom">short read</span>';
  document.body.append(readingScale);
  const zoomLevelIndicator = document.createElement("output");
  zoomLevelIndicator.className = "zoom-level-indicator";
  zoomLevelIndicator.setAttribute("aria-label", "Current zoom level");
  zoomLevelIndicator.setAttribute("aria-live", "off");
  document.body.append(zoomLevelIndicator);
  const syncZoomIndicatorMenuState = () => {
    zoomLevelIndicator.classList.toggle("is-menu-hidden", toolbar?.classList.contains("is-hidden") || false);
  };
  syncZoomIndicatorMenuState();
  if (toolbar) {
    new MutationObserver(syncZoomIndicatorMenuState).observe(toolbar, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  let toolbarHideTimer = 0;
  const hideToolbar = () => {
    window.clearTimeout(toolbarHideTimer);
    toolbarHideTimer = window.setTimeout(() => {
      const menuOpen = document.querySelector("#minimap-toolbar-button.is-active, .toolbar [aria-expanded='true']");
      if (menuOpen || matchMedia("(max-width: 760px)").matches) return;
      if (document.querySelector("#canvas-shell:not([hidden])")) toolbar?.classList.add("is-hidden");
    }, 10000);
  };
  const showToolbar = () => toolbar?.classList.remove("is-hidden");
  hideToolbar();
  window.addEventListener("pointermove", (event) => {
    if (event.clientY <= (window.matchMedia("(max-width: 760px)").matches ? 42 : 24)) {
      showToolbar();
      hideToolbar();
    }
  }, { passive: true });
  toolbar?.addEventListener("pointerenter", () => window.clearTimeout(toolbarHideTimer));
  toolbar?.addEventListener("pointerleave", hideToolbar);
  toolbar?.addEventListener("focusin", () => window.clearTimeout(toolbarHideTimer));
  toolbar?.addEventListener("focusout", hideToolbar);

  const navigationDropdown = document.createElement("div");
  navigationDropdown.className = "navigation-dropdown";
  navigationButton.before(navigationDropdown);
  navigationDropdown.append(navigationButton, contentsOverlay);
  navigationButton.textContent = "↓ CONTENT";
  // The three toolbar dropdowns (CONTENT, LINKS, GUIDE) share one look: see "Unified dropdowns" in site.css.
  contentsOverlay.classList.add("rc-dropdown");
  if (!contentsOverlay.querySelector(":scope > .rc-dropdown-heading")) {
    const contentsHeading = document.createElement("strong");
    contentsHeading.className = "rc-dropdown-heading";
    contentsHeading.textContent = "CONTENT LIST";
    contentsOverlay.prepend(contentsHeading);
  }
  const minimapButton = document.querySelector("#minimap-toolbar-button");
  const minimapPanel = document.querySelector("#minimap-panel");
  if (minimapButton) {
    minimapButton.textContent = "↓ NAVIGATION";
    minimapButton.addEventListener("click", () => { showToolbar(); hideToolbar(); }, true);
  }
  const externalLinksDropdown = document.createElement("div");
  externalLinksDropdown.className = "external-links-dropdown";
  const externalLinksButton = document.createElement("button");
  externalLinksButton.type = "button";
  externalLinksButton.className = "external-links-button";
  externalLinksButton.textContent = "↓ LINKS";
  externalLinksButton.setAttribute("aria-label", "External links");
  externalLinksButton.setAttribute("aria-haspopup", "true");
  externalLinksButton.setAttribute("aria-expanded", "false");
  const externalLinksPanel = document.createElement("div");
  externalLinksPanel.className = "external-links-panel rc-dropdown";
  externalLinksPanel.hidden = true;
  const externalLinksHeading = document.createElement("strong");
  externalLinksHeading.className = "external-links-heading rc-dropdown-heading";
  externalLinksHeading.textContent = "EXTERNAL LINKS";
  const externalLinksList = document.createElement("ul");
  externalLinksList.className = "external-links-list";
  const externalLinksByUrl = new Map();
  for (const link of document.querySelectorAll("#canvas .node-content a[href]")) {
    let url;
    try {
      url = new URL(link.getAttribute("href"), document.baseURI);
    } catch {
      continue;
    }
    if (!["http:", "https:"].includes(url.protocol) || url.origin === window.location.origin) continue;
    url.hash = "";
    const href = url.href;
    if (externalLinksByUrl.has(href)) continue;
    const text = link.textContent.trim();
    externalLinksByUrl.set(href, text && !/^https?:\/\//i.test(text) ? text : url.hostname.replace(/^www\./, ""));
  }
  const collator = new Intl.Collator(undefined, { sensitivity: "base" });
  const institutionHosts = [
    "luca-arts.be", "filmeu.eu", "wire.filmeu.eu", "ulusofona.pt", "tlu.ee",
    "cordacampus.com", "corda-arena.com", "wintercircus.be", "imec-int.com",
    "imec.be", "vlaio.be", "zhdk.ch", "researchcatalogue.net"
  ];
  const hostOf = (href) => new URL(href).hostname.replace(/^www\./, "");
  const matchesHost = (href, hosts) => hosts.some((h) => hostOf(href) === h || hostOf(href).endsWith(`.${h}`));
  const sorted = [...externalLinksByUrl].sort((x, y) => collator.compare(x[1], y[1]));
  const github = sorted.filter(([href]) => matchesHost(href, ["github.com"]));
  const institutions = sorted.filter(([href]) => matchesHost(href, institutionHosts));
  const rest = sorted.filter(([href]) => !matchesHost(href, ["github.com", ...institutionHosts]));
  const addLink = (href, text, spaced) => {
    const item = document.createElement("li");
    if (spaced) item.className = "external-links-block-end";
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = text;
    link.title = href;
    item.append(link);
    externalLinksList.append(item);
  };
  const addBlock = (entries) => {
    entries.forEach(([href, text], index) => addLink(href, text, index === entries.length - 1));
  };
  addBlock(github);
  addBlock(institutions);
  let currentLetter = "";
  for (const [href, text] of rest) {
    const letter = text.trim().charAt(0).toUpperCase() || "#";
    if (letter !== currentLetter) {
      currentLetter = letter;
      const heading = document.createElement("li");
      heading.className = "external-links-subtitle";
      heading.textContent = letter;
      externalLinksList.append(heading);
    }
    addLink(href, text, false);
  }
  externalLinksPanel.append(externalLinksHeading, externalLinksList);
  externalLinksDropdown.append(externalLinksButton, externalLinksPanel);
  minimapButton?.after(externalLinksDropdown);
  if (minimapButton) minimapButton.style.order = "-3";
  externalLinksDropdown.style.order = "-2";
  document.querySelector("#search-toolbar-button")?.style.setProperty("order", "-1");
  const syncExternalLinksState = () => {
    const isOpen = !externalLinksPanel.hidden;
    externalLinksButton.textContent = `${isOpen ? "↑" : "↓"} LINKS`;
    externalLinksButton.setAttribute("aria-expanded", String(isOpen));
  };
  externalLinksButton.addEventListener("click", () => {
    externalLinksPanel.hidden = !externalLinksPanel.hidden;
    if (!externalLinksPanel.hidden) window.closeContents?.();
    syncExternalLinksState();
  });
  // Opening CONTENT, NAVIGATION or LINKS closes the search panel
  for (const button of [navigationButton, minimapButton, externalLinksButton]) {
    button?.addEventListener("click", () => window.closeSearch?.());
  }
  document.addEventListener("click", (event) => {
    if (!externalLinksPanel.hidden && !externalLinksDropdown.contains(event.target)) {
      externalLinksPanel.hidden = true;
      syncExternalLinksState();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || externalLinksPanel.hidden) return;
    externalLinksPanel.hidden = true;
    syncExternalLinksState();
    externalLinksButton.focus();
  });
  // Unified dropdowns: each one slides out from under the lowest bar above it (the toolbar on
  // desktop, the map/text/node row on a phone), so its heading is partly tucked under that bar.
  // Desktop: aligned with its own button. Phone: from the left screen edge.
  const DROPDOWN_TUCK = 14;
  // Phone: the heading shows the lower 55% of its capital height, whatever font the device uses.
  // Phone: the heading tucks under the menu bar with about 80% of its capitals still showing.
  // The text's own box comes from a Range, so this holds for whatever font the phone uses.
  const CAPS_VISIBLE = 0.8;
  const headingTuck = (panel) => {
    const heading = panel.querySelector(".rc-dropdown-heading");
    const text = heading?.firstChild;
    if (!heading || !text) return DROPDOWN_TUCK;
    const range = document.createRange();
    range.selectNodeContents(heading);
    const box = range.getBoundingClientRect();
    const size = parseFloat(getComputedStyle(heading).fontSize) || 13;
    if (!box.height) return DROPDOWN_TUCK;
    const baseline = box.top + (box.height - size * 1.15) / 2 + size * 0.92;
    const capTop = baseline - size * 0.72;
    const hideTo = capTop + (baseline - capTop) * (1 - CAPS_VISIBLE);
    return hideTo - panel.getBoundingClientRect().top;
  };
  const placeDropdown = (panel, anchor) => {
    if (!panel || panel.hidden) return;
    const phone = document.body.classList.contains("sp-mobile-panels");
    const tabs = phone ? document.querySelector(".sp-panel-tabs") : null;
    const tabsBottom = tabs && tabs.getClientRects().length ? tabs.getBoundingClientRect().bottom : 0;
    const barBottom = Math.max(toolbar?.getBoundingClientRect().bottom || 0, tabsBottom);
    const left = phone || !anchor ? 0 : Math.max(0, Math.round(anchor.getBoundingClientRect().left));
    const tuck = phone ? headingTuck(panel) : DROPDOWN_TUCK;
    panel.style.setProperty("--dd-top", `${Math.round((barBottom - tuck) * 2) / 2}px`);
    panel.style.setProperty("--dd-left", `${left}px`);
  };
  window.__rcPlaceDropdown = placeDropdown;
  for (const [panel, anchor] of [[contentsOverlay, navigationButton], [externalLinksPanel, externalLinksButton]]) {
    new MutationObserver(() => requestAnimationFrame(() => placeDropdown(panel, anchor)))
      .observe(panel, { attributes: true, attributeFilter: ["hidden"] });
    window.addEventListener("resize", () => placeDropdown(panel, anchor));
  }
  const minimapTitle = document.querySelector("#minimap-panel .minimap-header strong");
  if (minimapTitle) minimapTitle.textContent = "NAVIGATION";
  const minimapDragHandle = document.querySelector("#minimap-drag-handle");
  if (minimapPanel && minimapDragHandle) {
    const edgeHandle = document.createElement("div");
    edgeHandle.className = "minimap-edge-handle";
    minimapPanel.prepend(edgeHandle);
    edgeHandle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      minimapDragHandle.dispatchEvent(new PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        button: event.button,
        clientX: event.clientX,
        clientY: event.clientY,
        pointerId: event.pointerId,
        pointerType: event.pointerType,
      }));
    });
  }

  const publicationTitle = document.createElement("span");
  publicationTitle.className = "publication-title";
  const titleText = document.createElement("span");
  titleText.className = "publication-title-text";
  titleText.textContent = "Spatial Computing Lab map";
  const titleMetadata = document.createElement("span");
  titleMetadata.className = "publication-title-metadata";
  const lastEdited = new Date(document.lastModified);
  const lastEditedDate = Number.isNaN(lastEdited.getTime()) ? new Date() : lastEdited;
  const formattedDate = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(lastEditedDate);
  titleMetadata.textContent = `[last edited: ${formattedDate} by Jan Duerinck]`;
  publicationTitle.append(titleText, titleMetadata);
  navigationDropdown.after(publicationTitle);
  if (minimapButton) minimapButton.textContent = "↓ NAVIGATION";
  contentsPanel.querySelector(".contents-header")?.remove();
  contentsPanel.querySelectorAll(".contents-link").forEach((link) => {
    link.classList.remove("is-current");
    link.removeAttribute("aria-current");
  });
  contentsNavigation?.replaceChildren();

  navigationButton.setAttribute("aria-haspopup", "true");
  const syncExpandedState = () => {
    const isOpen = !contentsOverlay.hidden;
    navigationButton.setAttribute("aria-expanded", String(isOpen));
    navigationButton.textContent = `${isOpen ? "↑" : "↓"} CONTENT`;
  };
  new MutationObserver(syncExpandedState).observe(contentsOverlay, { attributes: true, attributeFilter: ["hidden"] });
  syncExpandedState();
  if (minimapButton && minimapPanel) {
    const syncMinimapState = () => {
      const isOpen = minimapPanel && !minimapPanel.hidden;
      minimapButton.textContent = `${isOpen ? "↑" : "↓"} NAVIGATION`;
      minimapButton.setAttribute("aria-expanded", String(Boolean(isOpen)));
    };
    new MutationObserver(syncMinimapState).observe(minimapPanel, {
      attributes: true,
      attributeFilter: ["hidden"],
    });
    syncMinimapState();
  }

  document.addEventListener("click", (event) => {
    if (contentsOverlay.hidden || navigationDropdown.contains(event.target)) return;
    window.closeContents?.();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !contentsOverlay.hidden) {
      window.closeContents?.();
      navigationButton.focus();
    }
  });

  const zoomViewport = document.querySelector(".viewport");
  const zoomCanvas = document.querySelector("#canvas");
  const originalZoomBy = window.zoomBy;
  const originalResetZoom = window.resetZoom;
  if (!zoomViewport || !zoomCanvas || typeof originalZoomBy !== "function") return;
  document.body.append(themeButton);
  const mainMapNode = [...zoomCanvas.querySelectorAll(".node[data-node-id]")].find((node) =>
    node.querySelector(".md-card-title-link")?.textContent?.trim().toLowerCase()
      === "abstract spatial computing lab",
  );
  const groupNodes = [...zoomCanvas.querySelectorAll(".node.group[data-node-id]")];
  for (const node of zoomCanvas.querySelectorAll(".node:not(.group)")) {
    const heading = node.querySelector(".node-content h1, .node-content h2, .node-content h3");
    if (!heading?.textContent?.trim().toLowerCase().startsWith("comments on ")) continue;
    node.classList.add("overview-comment-node");
  }
  const translucentFill = /rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*0?\.[0-2]\d*\)/g;
  for (const node of zoomCanvas.querySelectorAll(".node:not(.group)")) {
    for (const property of ["background", "--node-background-color"]) {
      const value = node.style.getPropertyValue(property);
      if (translucentFill.test(value)) {
        translucentFill.lastIndex = 0;
        node.style.setProperty(property, value.replace(translucentFill, "rgb($1, $2, $3)"));
      }
      translucentFill.lastIndex = 0;
    }
  }
  for (const node of zoomCanvas.querySelectorAll(".node.text:not(.overview-comment-node)")) {
    if (node.querySelector(".md-card-title")) continue;
    const walker = document.createTreeWalker(node.querySelector(".node-content") || node, NodeFilter.SHOW_TEXT);
    let first = "";
    while (!first && walker.nextNode()) first = walker.currentNode.textContent.replace(/\s+/g, " ").trim();
    if (first) node.setAttribute("data-overview-title", first);
  }
  for (const node of zoomCanvas.querySelectorAll(".overview-comment-node, .overview-orbit-node")) {
    const icon = document.createElement("span");
    icon.className = "overview-node-icon";
    icon.setAttribute("aria-hidden", "true");
    const nodeHeight = Number(node.dataset.canvasHeight);
    icon.style.setProperty("--overview-icon-size", `${nodeHeight * 0.75}px`);
    if (node.classList.contains("overview-comment-node")) {
      icon.classList.add("overview-question-icon");
      icon.style.setProperty("--overview-question-size", `${nodeHeight * 0.8}px`);
      icon.textContent = "@";
    } else {
      icon.classList.add("overview-world-icon");
      icon.innerHTML = '<svg viewBox="0 0 100 100" focusable="false"><circle cx="50" cy="50" r="25"></circle><ellipse cx="50" cy="50" rx="43" ry="15" transform="rotate(-28 50 50)"></ellipse><path d="M29 37c12 5 30 5 42 0M27 61c14-6 32-6 46 0M50 25c-8 8-12 17-12 25s4 17 12 25m0-50c8 8 12 17 12 25s-4 17-12 25"></path></svg>';
    }
    node.append(icon);
  }
  const groupChannels = (node) => {
    const raw = getComputedStyle(node).getPropertyValue("--node-border-color").trim();
    const hex = raw.match(/^#([0-9a-f]{6})/i);
    if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
    return getComputedStyle(node).borderTopColor.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  };
  for (const node of groupNodes) {
    const channels = groupChannels(node);
    if (channels && channels.join() === "170,181,196") {
      node.classList.add("neutral-gray-group", "group-shape-oval");
      zoomCanvas
        .querySelector(`.group-title[data-group-title-node-id="${CSS.escape(node.dataset.nodeId)}"]`)
        ?.classList.add("neutral-gray-group-title");
    }
  }
  for (const node of groupNodes) {
    const channels = groupChannels(node);
    if (!channels || channels.length < 3) continue;
    const luminance = (0.299 * channels[0] + 0.587 * channels[1] + 0.114 * channels[2]) / 255;
    if (luminance < 0.8) continue;
    zoomCanvas
      .querySelector(`.group-title[data-group-title-node-id="${CSS.escape(node.dataset.nodeId)}"]`)
      ?.classList.add("light-group-title");
  }
  zoomCanvas.querySelectorAll(".group-title-text").forEach((title) => {
    title.title = "Double-click to toggle the shape of groups with this color";
  });
  if (mainMapNode) {
    const size = Math.min(Number(mainMapNode.dataset.canvasWidth), Number(mainMapNode.dataset.canvasHeight));
    const inset = (Number(mainMapNode.dataset.canvasWidth) - size) / 2;
    mainMapNode.classList.add("main-map-node");
    mainMapNode.style.setProperty("--main-node-circle-size", `${size}px`);
    mainMapNode.style.setProperty(
      "--main-node-circle-left",
      `${Number(mainMapNode.dataset.canvasLeft) + inset}px`,
    );
  }
  const originalNodePositions = new Map(
    [...zoomCanvas.querySelectorAll(".node[data-node-id]")].map((node) => [
      node.getAttribute("data-node-id"),
      {
        left: Number(node.getAttribute("data-canvas-left") || 0),
        top: Number(node.getAttribute("data-canvas-top") || 0),
      },
    ]),
  );
  const nodePositionStorageKey = `spatial-lab-node-positions:${location.pathname}`;
  const applyNodePositions = (positions) => {
    for (const node of zoomCanvas.querySelectorAll(".node[data-node-id]")) {
      const position = positions.get(node.getAttribute("data-node-id"));
      if (!position) continue;
      node.setAttribute("data-canvas-left", String(position.left));
      node.setAttribute("data-canvas-top", String(position.top));
      node.style.left = `${position.left}px`;
      node.style.top = `${position.top}px`;
      const minimapNode = document.querySelector(
        `.minimap-node[data-node-id="${node.getAttribute("data-node-id")}"]`,
      );
      if (minimapNode) {
        minimapNode.setAttribute("x", String(position.left));
        minimapNode.setAttribute("y", String(position.top));
      }
    }
    window.drawCanvasEdges?.();
    zoomViewport.dispatchEvent(new Event("scroll"));
  };
  let storedNodePositions = {};
  const storedNodePositionsJson = localStorage.getItem(nodePositionStorageKey);
  if (storedNodePositionsJson) {
    try {
      storedNodePositions = JSON.parse(storedNodePositionsJson);
    } catch (error) {
      console.warn("Ignoring invalid saved Canvas node positions.", error);
      localStorage.removeItem(nodePositionStorageKey);
    }
  }
  if (storedNodePositions && typeof storedNodePositions === "object" && !Array.isArray(storedNodePositions)) {
    const validStoredPositions = new Map(
      Object.entries(storedNodePositions).filter(([, position]) =>
        position && Number.isFinite(position.left) && Number.isFinite(position.top)),
    );
    if (validStoredPositions.size) applyNodePositions(validStoredPositions);
  }
  window.storeNodePositions = () => {
    const changedPositions = Object.fromEntries(
      [...zoomCanvas.querySelectorAll(".node[data-node-id]")].flatMap((node) => {
        const id = node.getAttribute("data-node-id");
        const original = originalNodePositions.get(id);
        if (!id || !original) return [];
        const position = {
          left: Number(node.getAttribute("data-canvas-left")),
          top: Number(node.getAttribute("data-canvas-top")),
        };
        if (!Number.isFinite(position.left) || !Number.isFinite(position.top)) return [];
        return position.left === original.left && position.top === original.top
          ? []
          : [[id, position]];
      }),
    );
    if (Object.keys(changedPositions).length) {
      localStorage.setItem(nodePositionStorageKey, JSON.stringify(changedPositions));
    } else {
      localStorage.removeItem(nodePositionStorageKey);
    }
  };
  window.resetNodePositions = () => {
    applyNodePositions(originalNodePositions);
    localStorage.removeItem(nodePositionStorageKey);
  };
  const canvasExtent = document.createElement("div");
  canvasExtent.className = "canvas-extent";
  zoomCanvas.before(canvasExtent);
  canvasExtent.append(zoomCanvas);
  zoomCanvas.style.position = "absolute";
  zoomCanvas.style.left = "0";
  zoomCanvas.style.top = "0";
  zoomCanvas.style.margin = "0";

  const boundsForVisibleNodes = () => {
    const nodes = [...zoomCanvas.querySelectorAll(".node[data-canvas-left]")]
      .filter((node) => getComputedStyle(node).display !== "none");
    const bounds = nodes.map((node) => ({
      left: Number(node.dataset.canvasLeft),
      top: Number(node.dataset.canvasTop),
      right: Number(node.dataset.canvasLeft) + Number(node.dataset.canvasWidth),
      bottom: Number(node.dataset.canvasTop) + Number(node.dataset.canvasHeight),
    }));
    if (!bounds.length) {
      return {
        left: 0,
        top: 0,
        right: zoomCanvas.offsetWidth,
        bottom: zoomCanvas.offsetHeight,
        width: zoomCanvas.offsetWidth,
        height: zoomCanvas.offsetHeight,
      };
    }
    const left = Math.min(...bounds.map((bound) => bound.left));
    const top = Math.min(...bounds.map((bound) => bound.top));
    const right = Math.max(...bounds.map((bound) => bound.right));
    const bottom = Math.max(...bounds.map((bound) => bound.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  const zoomLimits = () => {
    const bounds = boundsForVisibleNodes();
    const availableWidth = Math.max(100, zoomViewport.clientWidth - 64);
    const availableHeight = Math.max(100, zoomViewport.clientHeight - 64);
    const fitScale = Math.min(availableWidth / bounds.width, availableHeight / bounds.height);
    const maxScale = Math.max(focusedNodeScale, Math.min(1.1, Math.max(0.95, fitScale * 1.8)));
    const minScale = Math.min(0.19, fitScale * 0.95);
    return { minScale: Math.min(minScale, maxScale), maxScale };
  };
  const readCanvasMatrix = () => new DOMMatrixReadOnly(getComputedStyle(zoomCanvas).transform);
  const readCanvasScale = () => {
    const matrix = readCanvasMatrix();
    return Math.hypot(matrix.a, matrix.b);
  };
  const readTargetScale = () => {
    const transformScale = zoomCanvas.style.transform.match(/scale\(([\d.]+)\)/);
    return transformScale ? Number(transformScale[1]) : readCanvasScale();
  };
  let targetScale = readTargetScale();
  let focusedNodeScale = 0;
  let focusedNode = null;
  let readingLimits = zoomLimits();
  let readingLimitsTimer = 0;
  let maxProgressCap = null;
  const capScale = () => {
    if (maxProgressCap === null) return Infinity;
    return 0.14;
  };
  const readingProgress = (scale) => {
    const { minScale, maxScale } = readingLimits;
    if (maxScale <= minScale) return 0;
    return Math.max(0, Math.min(1, Math.log(scale / minScale) / Math.log(maxScale / minScale)));
  };
  const updateReadingScale = (scale) => {
    const progress = readingProgress(scale);
    readingScale.style.setProperty("--reading-progress", String(progress));
    const accessibleScale = Math.max(readingLimits.minScale, Math.min(readingLimits.maxScale, scale));
    readingScale.setAttribute("aria-valuenow", String(Math.round(accessibleScale * 1000) / 10));
    readingScale.setAttribute("aria-valuetext", progress <= 0.001 ? "short read" : progress >= 0.999 ? "long read" : "between");
  };
  const refreshReadingLimits = () => {
    readingLimits = zoomLimits();
    readingScale.setAttribute("aria-valuemin", String(Math.round(readingLimits.minScale * 1000) / 10));
    readingScale.setAttribute("aria-valuemax", String(Math.round(readingLimits.maxScale * 1000) / 10));
    updateReadingScale(targetScale);
  };
  const deferReadingLimits = () => {
    window.clearTimeout(readingLimitsTimer);
    readingLimitsTimer = window.setTimeout(refreshReadingLimits, 200);
  };
  refreshReadingLimits();
  let canvasLayout = null;
  let baseScale = targetScale;
  let renderedTranslation = { x: 0, y: 0 };
  const heightFitScale = (bounds = boundsForVisibleNodes()) =>
    Math.min(
      1,
      Math.max(100, zoomViewport.clientHeight - 64) / bounds.height,
      Math.max(100, zoomViewport.clientWidth - 48) / Math.max(1, bounds.width),
    );
  let fitToViewport = true;
  zoomCanvas.style.transform = `scale(${targetScale})`;
  zoomCanvas.querySelectorAll(".node[data-node-id]").forEach((node) => {
    const title = node.querySelector(".md-card-title")?.textContent?.trim();
    if (title) node.setAttribute("data-overview-title", title);
  });
  const viewportContentSize = () => {
    const style = getComputedStyle(zoomViewport);
    return {
      width: Math.max(0, zoomViewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)),
      height: Math.max(0, zoomViewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)),
      left: parseFloat(style.paddingLeft),
      top: parseFloat(style.paddingTop),
    };
  };
  const viewportContentCenter = () => {
    const rect = zoomViewport.getBoundingClientRect();
    const size = viewportContentSize();
    return {
      x: rect.left + zoomViewport.clientLeft + size.left + size.width / 2,
      y: rect.top + zoomViewport.clientTop + size.top + size.height / 2,
    };
  };
  const updateCanvasExtent = (scale = targetScale) => {
    const content = viewportContentSize();
    const bounds = boundsForVisibleNodes();
    const canvasWidth = zoomCanvas.offsetWidth;
    const canvasHeight = zoomCanvas.offsetHeight;
    const gutterX = content.width;
    const gutterY = content.height;
    const maxCanvasScale = 4;
    canvasExtent.style.width = `${Math.max(canvasWidth * maxCanvasScale, content.width) + gutterX * 2}px`;
    canvasExtent.style.height = `${Math.max(canvasHeight * maxCanvasScale, content.height) + gutterY * 2}px`;
    zoomCanvas.style.left = `${gutterX}px`;
    zoomCanvas.style.top = `${gutterY}px`;
    const viewportStyle = getComputedStyle(zoomViewport);
    const viewportRect = zoomViewport.getBoundingClientRect();
    canvasLayout = {
      content,
      boundsCenter: { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 },
      canvasWidth,
      canvasHeight,
      gutterX,
      gutterY,
      viewportOrigin: {
        x: viewportRect.left + zoomViewport.clientLeft + parseFloat(viewportStyle.paddingLeft),
        y: viewportRect.top + zoomViewport.clientTop + parseFloat(viewportStyle.paddingTop),
      },
      maxScrollLeft: 0,
      maxScrollTop: 0,
    };
    canvasLayout.maxScrollLeft = Math.max(0, zoomViewport.scrollWidth - zoomViewport.clientWidth);
    canvasLayout.maxScrollTop = Math.max(0, zoomViewport.scrollHeight - zoomViewport.clientHeight);
    const translation = canvasTranslation(scale);
    renderedTranslation = translation;
    zoomCanvas.style.transform = `translate3d(${translation.x}px, ${translation.y}px, 0) scale(${scale})`;
  };
  const canvasTranslation = (scale) => {
    if (!canvasLayout) return { x: 0, y: 0 };
    const { content, canvasWidth, canvasHeight, boundsCenter } = canvasLayout;
    return {
      x: canvasWidth * scale < content.width ? content.width / 2 - boundsCenter.x * scale : 0,
      y: canvasHeight * scale < content.height ? content.height / 2 - boundsCenter.y * scale : 0,
    };
  };
  updateCanvasExtent();
  const refreshMinimap = () => {
    zoomViewport.dispatchEvent(new Event("scroll"));
  };
  let zoomAnimationFrame = 0;
  let panAnimationFrame = 0;
  const cancelZoomAnimation = () => {
    if (!zoomAnimationFrame) return;
    cancelAnimationFrame(zoomAnimationFrame);
    zoomAnimationFrame = 0;
  };
  let lastDetailScale = 0;
  const setRenderedScale = (scale) => {
    targetScale = scale;
    updateReadingScale(scale);
    deferReadingLimits();
    const zoomPercentage = `${Math.round(scale * 100)}%`;
    zoomLevelIndicator.value = zoomPercentage;
    zoomLevelIndicator.textContent = zoomPercentage;
    zoomLevelIndicator.setAttribute("aria-label", `Current zoom level ${zoomPercentage}`);
    zoomCanvas.style.setProperty("--canvas-scale", String(scale));
    const lineFactor = 1 - 0.5 * Math.max(0, Math.min(1, (0.5 - scale) / 0.3));
    zoomCanvas.style.setProperty("--line-factor", lineFactor.toFixed(2));
    const overviewProgress = Math.round(Math.max(0, Math.min(1, (0.25 - scale) / 0.05)) * 100) / 100;
    const isNight = document.body.classList.contains("theme-night");
    // Group fill fades between 75% (start) and 15% (end) zoom
    const fillProgress = Math.round(Math.max(0, Math.min(1, (0.75 - scale) / 0.6)) * 100) / 100;
    const fillStrength = `${isNight ? 44 + fillProgress * 48 : fillProgress * 84}%`;
    if (zoomCanvas.style.getPropertyValue("--group-fill-strength") !== fillStrength) {
      zoomCanvas.style.setProperty("--group-fill-strength", fillStrength);
    }
    const detailsChanged = !lastDetailScale || Math.abs(scale - lastDetailScale) / lastDetailScale > 0.02;
    if (detailsChanged) lastDetailScale = scale;
    if (detailsChanged) zoomCanvas.style.setProperty("--canvas-title-size", `${12 + 6 * Math.min(scale, 1)}px`);
    if (detailsChanged) for (const node of zoomCanvas.querySelectorAll(".node[data-overview-title]")) {
      const title = node.getAttribute("data-overview-title") || "";
      const screenWidth = Number(node.dataset.canvasWidth || 0) * scale;
      const screenHeight = Number(node.dataset.canvasHeight || 0) * scale;
      const widthFit = (screenWidth - 8) / Math.max(1, title.length * 0.56);
      // Overview titles: fixed readable size; the label box may run wider than the note (up to 2x, 110-170px)
      const phone = window.innerWidth <= 760;
      const labelSize = scale <= 0.2 ? (phone ? 11 : 14) : Math.max(11, Math.min(14, screenHeight * 0.62, widthFit));
      const labelWidth = phone ? Math.max(64, Math.min(110, screenWidth * 1.6)) : Math.max(110, Math.min(170, screenWidth * 2));
      node.style.setProperty("--overview-label-size", `${labelSize}px`);
      node.style.setProperty("--overview-label-width", `${Math.round(labelWidth)}px`);
    }
    if (detailsChanged) for (const title of zoomCanvas.querySelectorAll(".group-title[data-group-title-node-id]")) {
      const node = zoomCanvas.querySelector(`#node-${CSS.escape(title.dataset.groupTitleNodeId)}`);
      const text = title.querySelector(".group-title-text")?.textContent?.trim() || "";
      const availableWidth = Number(node?.dataset.canvasWidth || 0) * scale;
      const widthFit = availableWidth / Math.max(1, text.length * 0.58);
      const titleSize = Math.max(scale < 0.2 ? 15 : 9, Math.min(12 + 6 * Math.min(scale, 1), widthFit));
      title.style.setProperty("--group-title-size", `${titleSize}px`);
    }
    const edgeLabelScale = Math.min(3.75, 1.25 / Math.sqrt(Math.max(scale, 0.01)));
    for (const label of zoomCanvas.querySelectorAll(".edge-label")) {
      const x = Number(label.getAttribute("x"));
      const y = Number(label.getAttribute("y"));
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const background = label.previousElementSibling;
      let centerX = x;
      let centerY = y;
      if (background?.classList.contains("edge-label-background")) {
        const backgroundX = Number(background.getAttribute("x"));
        const backgroundY = Number(background.getAttribute("y"));
        const backgroundWidth = Number(background.getAttribute("width"));
        const backgroundHeight = Number(background.getAttribute("height"));
        if (
          Number.isFinite(backgroundX)
          && Number.isFinite(backgroundY)
          && Number.isFinite(backgroundWidth)
          && Number.isFinite(backgroundHeight)
        ) {
          centerX = backgroundX + backgroundWidth / 2;
          centerY = backgroundY + backgroundHeight / 2;
        }
      }
      const transform = `translate(${centerX} ${centerY}) scale(${edgeLabelScale}) translate(${-centerX} ${-centerY})`;
      label.setAttribute("transform", transform);
      if (background?.classList.contains("edge-label-background")) {
        background.setAttribute("transform", transform);
      }
    }
    // During a two-finger pinch the detail classes wait until the fingers lift: switching them
    // mid-gesture repaints every note at once, which made iPhone Safari drop to a black screen.
    if (window.__rcPinching) return;
    const overview = scale <= 0.2;
    if (document.body.classList.contains("canvas-overview") !== overview) {
      document.body.classList.toggle("canvas-overview", overview);
    }
    const lod = scale < 0.15;
    if (document.body.classList.contains("rc-lod") !== lod) document.body.classList.toggle("rc-lod", lod);
  };
  setRenderedScale(targetScale);
  new MutationObserver(() => {
    if (zoomAnimationFrame) return;
    const scale = readCanvasScale();
    if (Math.abs(scale - targetScale) < 0.0001) return;
    targetScale = scale;
    baseScale = scale;
    updateCanvasExtent(scale);
    setRenderedScale(scale);
    window.__catalogueCanvas?.onScale?.(scale);
  }).observe(zoomCanvas, {
    attributes: true,
    attributeFilter: ["style"],
  });
  new MutationObserver(() => setRenderedScale(targetScale)).observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
  });

  document.addEventListener("dblclick", (event) => {
    if (!(event.target instanceof Element)) return;
    const title = event.target.closest(".group-title-text");
    if (!title || !zoomCanvas.contains(title)) return;
    const groupTitle = title.closest(".group-title[data-group-title-node-id]");
    const groupNode = groupTitle
      ? zoomCanvas.querySelector(`#node-${CSS.escape(groupTitle.dataset.groupTitleNodeId)}`)
      : null;
    if (!groupNode?.classList.contains("group")) return;
    event.preventDefault();
    event.stopPropagation();
    document.body.classList.toggle("groups-flipped");
  }, true);

  const setScaleAtWorldPoint = (requestedScale, worldPoint, anchor, immediate = false) => {
    const nextScale = Math.max(Math.min(requestedScale, capScale()), Math.min(requestedScale, readingLimits.minScale));
    cancelZoomAnimation();
    if (!canvasLayout) updateCanvasExtent(targetScale);
    const previousTargetScale = readCanvasScale();
    const startTranslation = { ...renderedTranslation };
    const startScrollLeft = zoomViewport.scrollLeft;
    const startScrollTop = zoomViewport.scrollTop;
    const startPoint = {
      x: canvasLayout.viewportOrigin.x + canvasLayout.gutterX + startTranslation.x
        - startScrollLeft + worldPoint.x * previousTargetScale,
      y: canvasLayout.viewportOrigin.y + canvasLayout.gutterY + startTranslation.y
        - startScrollTop + worldPoint.y * previousTargetScale,
    };
    const anchorDelta = { x: anchor.x - startPoint.x, y: anchor.y - startPoint.y };
    const startTime = performance.now();
    const duration = immediate || matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 120;
    originalZoomBy(nextScale / baseScale);
    baseScale = nextScale;
    const renderFrame = (time) => {
      const progress = duration === 0 ? 1 : Math.min(1, (time - startTime) / duration);
      const easedProgress = 1 - (1 - progress) ** 3;
      const scale = previousTargetScale + (nextScale - previousTargetScale) * easedProgress;
      setRenderedScale(scale);
      const translation = {
        x: startTranslation.x + worldPoint.x * (previousTargetScale - scale)
          + anchorDelta.x * easedProgress,
        y: startTranslation.y + worldPoint.y * (previousTargetScale - scale)
          + anchorDelta.y * easedProgress,
      };
      renderedTranslation = translation;
      zoomCanvas.style.transform = `translate3d(${translation.x}px, ${translation.y}px, 0) scale(${scale})`;
      window.__catalogueCanvas?.onScale?.(scale);
      if (progress < 1) {
        zoomAnimationFrame = requestAnimationFrame(renderFrame);
      } else {
        const finalTranslation = canvasTranslation(nextScale);
        zoomViewport.scrollLeft = Math.max(0, Math.min(
          canvasLayout.maxScrollLeft,
          canvasLayout.viewportOrigin.x + canvasLayout.gutterX + finalTranslation.x
            + worldPoint.x * nextScale - anchor.x,
        ));
        zoomViewport.scrollTop = Math.max(0, Math.min(
          canvasLayout.maxScrollTop,
          canvasLayout.viewportOrigin.y + canvasLayout.gutterY + finalTranslation.y
            + worldPoint.y * nextScale - anchor.y,
        ));
        renderedTranslation = finalTranslation;
        zoomCanvas.style.transform = `translate3d(${finalTranslation.x}px, ${finalTranslation.y}px, 0) scale(${nextScale})`;
        zoomAnimationFrame = 0;
        refreshMinimap();
      }
    };
    if (duration === 0) renderFrame(startTime);
    else zoomAnimationFrame = requestAnimationFrame(renderFrame);
  };
  window.zoomBy = (factor, anchor, immediate = false, preserveFit = false, exact = false) => {
    if (!preserveFit) fitToViewport = false;
    const rect = zoomCanvas.getBoundingClientRect();
    const viewportRect = zoomViewport.getBoundingClientRect();
    const matrix = readCanvasMatrix();
    const visualScale = Math.hypot(matrix.a, matrix.b);
    targetScale = readTargetScale();
    const limits = zoomLimits();
    const upper = Math.min(limits.maxScale, capScale());
    if (factor > 1 && targetScale >= upper - 0.0001) return;
    const nextScale = Math.max(limits.minScale, Math.min(upper, targetScale * factor));
    if (Math.abs(nextScale - targetScale) < 0.0001) return;

    const viewportCenter = viewportContentCenter();
    const centerAtOverviewLimit = factor < 1 && nextScale <= limits.minScale + 0.0001;
    const pointX = anchor?.x ?? viewportCenter.x;
    const pointY = anchor?.y ?? viewportCenter.y;
    const pointerWorld = { x: (pointX - rect.left) / visualScale, y: (pointY - rect.top) / visualScale };
    // Zooming out drifts gradually towards the whole map: over the last ~2.5x of zoom above the
    // overview limit, the zoom anchor blends from the pointer to the map's centre, so the full map
    // ends centred without a jump at the end.
    let blend = 0;
    if (factor < 1 && !exact) {
      const span = Math.log(2.5);
      blend = Math.max(0, Math.min(1, 1 - Math.log(nextScale / limits.minScale) / span));
      blend = blend * blend * (3 - 2 * blend);
    }
    let anchorWorld = pointerWorld;
    let screenPoint = { x: pointX, y: pointY };
    if (blend > 0) {
      const bounds = boundsForVisibleNodes();
      const mapCentre = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
      anchorWorld = {
        x: pointerWorld.x + (mapCentre.x - pointerWorld.x) * blend,
        y: pointerWorld.y + (mapCentre.y - pointerWorld.y) * blend,
      };
      screenPoint = {
        x: pointX + (viewportCenter.x - pointX) * blend,
        y: pointY + (viewportCenter.y - pointY) * blend,
      };
    }
    setScaleAtWorldPoint(nextScale, anchorWorld, screenPoint, immediate);
    if (centerAtOverviewLimit) {
      if (immediate) {
        window.requestAnimationFrame(() => {
          if (targetScale <= limits.minScale + 0.0001) centerMapInViewport();
        });
      } else {
        window.setTimeout(() => {
          if (targetScale <= limits.minScale + 0.0001) centerMapInViewport();
        }, 160);
      }
    }
  };
  const scaleLine = readingScale.querySelector(".reading-scale-line");
  const zoomToReadingProgress = (progress) => {
    const amount = Math.max(0, Math.min(1, progress));
    const nextScale = Math.min(
      capScale(),
      readingLimits.minScale * (readingLimits.maxScale / readingLimits.minScale) ** amount,
    );
    const rect = zoomCanvas.getBoundingClientRect();
    const visualScale = readCanvasScale();
    const center = viewportContentCenter();
    fitToViewport = false;
    const anchor = amount > 0.001 ? window.__zoomAnchor?.(center.x, center.y) || center : center;
    setScaleAtWorldPoint(nextScale, {
      x: (anchor.x - rect.left) / visualScale,
      y: (anchor.y - rect.top) / visualScale,
    }, anchor, true);
    if (amount <= 0.001) window.requestAnimationFrame(() => centerMapInViewport());
  };
  let readingDrag = null;
  readingScale.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || readingDrag) return;
    event.preventDefault();
    refreshReadingLimits();
    const rect = scaleLine.getBoundingClientRect();
    readingDrag = { pointerId: event.pointerId, top: rect.top, height: rect.height };
    readingScale.setPointerCapture(event.pointerId);
    readingScale.focus({ preventScroll: true });
    zoomToReadingProgress(1 - (event.clientY - rect.top) / rect.height);
  });
  readingScale.addEventListener("pointermove", (event) => {
    if (!readingDrag || event.pointerId !== readingDrag.pointerId) return;
    event.preventDefault();
    zoomToReadingProgress(1 - (event.clientY - readingDrag.top) / readingDrag.height);
  });
  const finishReadingDrag = (event) => {
    if (readingDrag?.pointerId !== event.pointerId) return;
    readingDrag = null;
    deferReadingLimits();
  };
  readingScale.addEventListener("pointerup", finishReadingDrag);
  readingScale.addEventListener("pointercancel", finishReadingDrag);
  readingScale.addEventListener("lostpointercapture", finishReadingDrag);
  readingScale.addEventListener("keydown", (event) => {
    if (!["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    refreshReadingLimits();
    const progress = readingProgress(targetScale);
    const next = event.key === "Home" ? 0 : event.key === "End" ? 1
      : progress + (event.key === "ArrowUp" || event.key === "ArrowRight" ? 0.05 : -0.05);
    zoomToReadingProgress(next);
  });
  const placeReadingScale = () => {
    readingScale.style.removeProperty("--reading-offset-x");
    readingScale.style.removeProperty("--reading-offset-y");
    if (!minimapPanel || minimapPanel.hidden) return;
    const scaleRect = readingScale.getBoundingClientRect();
    const mapRect = minimapPanel.getBoundingClientRect();
    if (scaleRect.right <= mapRect.left || scaleRect.left >= mapRect.right
      || scaleRect.bottom <= mapRect.top || scaleRect.top >= mapRect.bottom) return;
    const upward = scaleRect.bottom - mapRect.top + 8;
    if (scaleRect.top - upward >= 72) {
      readingScale.style.setProperty("--reading-offset-y", `${upward}px`);
    } else if (mapRect.right + 8 + scaleRect.width <= window.innerWidth) {
      readingScale.style.setProperty("--reading-offset-x", `${mapRect.right + 8 - scaleRect.left}px`);
    }
  };
  if (minimapPanel) {
    new MutationObserver(placeReadingScale).observe(minimapPanel, {
      attributes: true,
      attributeFilter: ["style", "hidden", "class"],
    });
    new ResizeObserver(placeReadingScale).observe(minimapPanel);
  }
  window.addEventListener("resize", () => {
    refreshReadingLimits();
    placeReadingScale();
  });
  placeReadingScale();
  const centerMapInViewport = () => {
    const bounds = boundsForVisibleNodes();
    const scale = readCanvasScale();
    updateCanvasExtent(scale);
    const canvasRect = zoomCanvas.getBoundingClientRect();
    const center = viewportContentCenter();
    zoomViewport.scrollLeft = Math.max(0, Math.min(
      zoomViewport.scrollWidth - zoomViewport.clientWidth,
      zoomViewport.scrollLeft + canvasRect.left + (bounds.left + bounds.width / 2) * scale - center.x,
    ));
    zoomViewport.scrollTop = Math.max(0, Math.min(
      zoomViewport.scrollHeight - zoomViewport.clientHeight,
      zoomViewport.scrollTop + canvasRect.top + (bounds.top + bounds.height / 2) * scale - center.y,
    ));
  };
  let activeCanvasPinch = null;
  const pendingPinch = { factor: 1, anchor: null, frame: 0 };
  const touchDistance = (touches) => Math.hypot(
    touches[0].clientX - touches[1].clientX,
    touches[0].clientY - touches[1].clientY,
  );
  const touchMidpoint = (touches) => ({
    x: (touches[0].clientX + touches[1].clientX) / 2,
    y: (touches[0].clientY + touches[1].clientY) / 2,
  });
  // Two-finger pinch on a phone: zoom around the point between the fingers, move with them, and
  // when they lift, ease the nearest note or group to the centre (gently magnetic).
  pendingPinch.pan = { x: 0, y: 0 };
  zoomViewport.addEventListener("touchstart", (event) => {
    if (event.touches.length < 2) return;
    event.preventDefault();
    window.__rcPinching = true;
    activeCanvasPinch = {
      distance: touchDistance(event.touches),
      mid: touchMidpoint(event.touches),
    };
  }, { passive: false });
  zoomViewport.addEventListener("touchmove", (event) => {
    if (event.touches.length < 2) {
      activeCanvasPinch = null;
      return;
    }
    event.preventDefault();
    const distance = touchDistance(event.touches);
    const mid = touchMidpoint(event.touches);
    pendingPinch.anchor = mid;
    if (activeCanvasPinch && activeCanvasPinch.distance > 0 && distance > 0) {
      pendingPinch.factor *= distance / activeCanvasPinch.distance;
      pendingPinch.pan.x += mid.x - activeCanvasPinch.mid.x;
      pendingPinch.pan.y += mid.y - activeCanvasPinch.mid.y;
      if (!pendingPinch.frame) {
        pendingPinch.frame = requestAnimationFrame(() => {
          const { factor, anchor, pan } = pendingPinch;
          pendingPinch.frame = 0;
          pendingPinch.factor = 1;
          pendingPinch.pan = { x: 0, y: 0 };
          zoomViewport.scrollLeft -= pan.x;
          zoomViewport.scrollTop -= pan.y;
          if (Math.abs(factor - 1) > 0.001) window.zoomBy(factor, anchor, true, false, true);
        });
      }
    }
    activeCanvasPinch = { distance, mid };
  }, { passive: false });
  const settleAfterPinch = () => {
    const api = window.__catalogueCanvas;
    const centre = api?.getWorldPoint?.();
    if (!centre || !Number.isFinite(centre.x)) return;
    const scale = readCanvasScale();
    const reach = Math.min(zoomViewport.clientWidth, zoomViewport.clientHeight) * 0.3 / Math.max(scale, 0.001);
    let best = null;
    for (const node of zoomCanvas.querySelectorAll(".node[data-canvas-left]")) {
      const x = Number(node.dataset.canvasLeft) + Number(node.dataset.canvasWidth) / 2;
      const y = Number(node.dataset.canvasTop) + Number(node.dataset.canvasHeight) / 2;
      const d = Math.hypot(x - centre.x, y - centre.y);
      if (d < reach && (!best || d < best.d)) best = { x, y, d };
    }
    if (best) api.panToWorld?.(best.x, best.y);
  };
  const endCanvasPinch = (event) => {
    if (event.touches.length >= 2) return;
    const wasPinching = window.__rcPinching;
    activeCanvasPinch = null;
    if (!wasPinching || event.touches.length) {
      if (!event.touches.length) window.__rcPinching = false;
      return;
    }
    window.__rcPinching = false;
    setRenderedScale(readCanvasScale());
    settleAfterPinch();
  };
  zoomViewport.addEventListener("touchend", endCanvasPinch, { passive: true });
  zoomViewport.addEventListener("touchcancel", endCanvasPinch, { passive: true });

  const nodeForLink = (link) => {
    let path;
    try {
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.toLowerCase().endsWith(".html")) return null;
      path = url.pathname;
    } catch {
      return null;
    }
    return [...zoomCanvas.querySelectorAll(".node")].find((node) => {
      const titleLink = node.querySelector(".md-card-title-link[href]");
      if (!titleLink) return false;
      try {
        return new URL(titleLink.href, window.location.href).pathname === path;
      } catch {
        return false;
      }
    }) || null;
  };
  const zoomToNode = (node) => {
    if (!node) return;
    if (getComputedStyle(node).display === "none") {
      window.expandAllBranches?.();
      requestAnimationFrame(() => zoomToNode(node));
      return;
    }
    const bounds = {
      left: Number(node.dataset.canvasLeft),
      top: Number(node.dataset.canvasTop),
      width: Number(node.dataset.canvasWidth),
      height: Number(node.dataset.canvasHeight),
    };
    const center = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
    const scale = Math.max(0.2, Math.min(
      (zoomViewport.clientWidth - 64) / bounds.width,
      (zoomViewport.clientHeight - 96) / bounds.height,
      2.25,
    ));
    const viewportRect = zoomViewport.getBoundingClientRect();
    const centerClient = {
      x: viewportRect.left + zoomViewport.clientLeft + zoomViewport.clientWidth / 2,
      y: viewportRect.top + zoomViewport.clientTop + zoomViewport.clientHeight / 2,
    };
    focusedNodeScale = scale;
    focusedNode = node;
    fitToViewport = false;
    setScaleAtWorldPoint(scale, center, centerClient);
    window.closeContents?.();
  };
  const nodeForPageLink = (link) => {
    let path;
    try {
      path = new URL(link.href, window.location.href).pathname;
    } catch {
      return null;
    }
    return [...zoomCanvas.querySelectorAll(".node")].find((node) => {
      const titleLink = node.querySelector(".md-card-title-link[href]");
      if (!titleLink) return false;
      try {
        return new URL(titleLink.href, window.location.href).pathname === path;
      } catch {
        return false;
      }
    }) || null;
  };
  if (contentsNavigation) {
    const dim = (node, key) => Number(node.dataset[key]);
    const areaOf = (node) => dim(node, "canvasWidth") * dim(node, "canvasHeight");
    const byPosition = (a, b) => dim(a.node, "canvasTop") - dim(b.node, "canvasTop")
      || dim(a.node, "canvasLeft") - dim(b.node, "canvasLeft");
    const groups = [...zoomCanvas.querySelectorAll(".node.group[data-node-id]")].map((node) => ({
      node,
      title: zoomCanvas.querySelector(
        `.group-title[data-group-title-node-id="${CSS.escape(node.dataset.nodeId)}"] .group-title-text`,
      )?.textContent?.trim() || node.querySelector(".md-card-title")?.textContent?.trim() || "Group",
      entries: [],
      children: [],
      parent: null,
    }));
    const smallest = (list) => list.sort((a, b) => areaOf(a.node) - areaOf(b.node))[0] || null;
    for (const group of groups) {
      const left = dim(group.node, "canvasLeft");
      const top = dim(group.node, "canvasTop");
      const right = left + dim(group.node, "canvasWidth");
      const bottom = top + dim(group.node, "canvasHeight");
      group.parent = smallest(groups.filter((other) => other !== group
        && areaOf(other.node) > areaOf(group.node)
        && dim(other.node, "canvasLeft") <= left && dim(other.node, "canvasTop") <= top
        && dim(other.node, "canvasLeft") + dim(other.node, "canvasWidth") >= right
        && dim(other.node, "canvasTop") + dim(other.node, "canvasHeight") >= bottom));
      group.parent?.children.push(group);
    }
    const entries = [];
    for (const node of zoomCanvas.querySelectorAll(".node[data-node-id]:not(.group):not(.model-preview-node)")) {
      const titleLink = node.querySelector(".md-card-title-link[href]");
      const label = node.querySelector(".md-card-title")?.textContent?.trim()
        || node.querySelector(".node-content :is(h1, h2, h3, h4, h5, h6)")?.textContent?.trim();
      if (!label) continue;
      const centerX = dim(node, "canvasLeft") + dim(node, "canvasWidth") / 2;
      const centerY = dim(node, "canvasTop") + dim(node, "canvasHeight") / 2;
      const group = smallest(groups.filter(({ node: g }) =>
        centerX >= dim(g, "canvasLeft") && centerX <= dim(g, "canvasLeft") + dim(g, "canvasWidth")
        && centerY >= dim(g, "canvasTop") && centerY <= dim(g, "canvasTop") + dim(g, "canvasHeight")));
      const entry = { node, label, href: titleLink?.href || null, group };
      group?.entries.push(entry);
      entries.push(entry);
    }
    const makeItem = (label, node, href) => {
      const item = document.createElement("li");
      item.className = "contents-item";
      const link = document.createElement("a");
      link.className = href ? "contents-link contents-page-link" : "contents-link contents-plain-link";
      link.href = href || "#";
      link.textContent = label;
      if (!href) {
        link.addEventListener("click", (event) => {
          event.preventDefault();
          zoomToNode(node);
        });
      }
      item.append(link);
      return item;
    };
    const appendGroup = (group, parentList) => {
      const item = makeItem(group.title, group.node, null);
      item.classList.add("contents-group-item");
      const children = document.createElement("ul");
      children.className = "contents-list contents-group-children";
      group.entries.sort(byPosition).forEach((entry) => children.append(makeItem(entry.label, entry.node, entry.href)));
      group.children.sort(byPosition).forEach((child) => appendGroup(child, children));
      if (children.childElementCount) item.append(children);
      parentList.append(item);
    };
    const list = document.createElement("ul");
    list.className = "contents-list";
    const mainEntry = entries.find((entry) => entry.node === mainMapNode);
    if (mainEntry) list.append(makeItem(mainEntry.label, mainEntry.node, mainEntry.href));
    groups.filter(({ parent }) => !parent).sort(byPosition).forEach((group) => appendGroup(group, list));
    entries
      .filter((entry) => !entry.group && entry !== mainEntry)
      .sort(byPosition)
      .forEach((entry) => list.append(makeItem(entry.label, entry.node, entry.href)));
    contentsNavigation.append(list);
  }
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (Date.now() <= (window.__canvasSuppressClickUntil || 0)) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a[href]");
    if (link?.closest(".sp-card") && window.__cataloguePanels?.handleCardLink?.(link)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (document.body.classList.contains("canvas-overview")) {
      const overviewNode = event.target.closest(".node[data-node-id]");
      if (overviewNode) {
        event.preventDefault();
        event.stopPropagation();
        zoomToNode(overviewNode);
        return;
      }
    }
    if (!link) return;
    const node = nodeForLink(link);
    if (!node) return;
    event.preventDefault();
    event.stopPropagation();
    zoomToNode(node);
  }, true);

  const wheelScroll = { el: null, time: 0 };
  const wheelPan = { time: 0 };
  // Trackpad pinch arrives as ctrl+wheel without a real Control key press.
  const heldKeys = { ctrl: false };
  window.addEventListener("keydown", (e) => { if (e.key === "Control") heldKeys.ctrl = true; });
  window.addEventListener("keyup", (e) => { if (e.key === "Control") heldKeys.ctrl = false; });
  window.addEventListener("blur", () => { heldKeys.ctrl = false; });
  const anchorLock = { el: null, time: 0 };
  const clampToViewport = (viewportRect, cx, cy) => ({
    x: Math.max(viewportRect.left + 20, Math.min(viewportRect.right - 20, cx)),
    y: Math.max(viewportRect.top + 20, Math.min(viewportRect.bottom - 20, cy)),
  });
  const zoomAnchorOnObject = (x, y) => {
    const viewportRect = zoomViewport.getBoundingClientRect();
    const now = performance.now();
    if (anchorLock.el?.isConnected && now - anchorLock.time < 450) {
      anchorLock.time = now;
      const rect = anchorLock.el.getBoundingClientRect();
      return clampToViewport(viewportRect, rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
    anchorLock.el = null;
    let best = null;
    for (const node of zoomCanvas.querySelectorAll(".node[data-node-id]:not(.group)")) {
      if (node.offsetParent === null && getComputedStyle(node).display === "none") continue;
      const rect = node.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      const dx = Math.max(rect.left - x, 0, x - rect.right);
      const dy = Math.max(rect.top - y, 0, y - rect.bottom);
      const distance = Math.hypot(dx, dy);
      if (distance === 0) return { x, y };
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const inView = cx > viewportRect.left && cx < viewportRect.right && cy > viewportRect.top && cy < viewportRect.bottom;
      const score = distance + (inView ? 0 : 1e5);
      if (!best || score < best.score) best = { score, x: cx, y: cy, inView, node };
    }
    if (!best) return { x, y };
    anchorLock.el = best.node;
    anchorLock.time = now;
    return clampToViewport(viewportRect, best.x, best.y);
  };
  window.__zoomAnchor = zoomAnchorOnObject;
  zoomViewport.addEventListener("wheel", (event) => {
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? zoomViewport.clientHeight : 1;
    const deltaX = event.deltaX * unit;
    const deltaY = event.deltaY * unit;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const keyHeld = event.metaKey || heldKeys.ctrl;
      const zoomDelta = keyHeld ? Math.max(-60, Math.min(60, deltaY)) * 0.012 : deltaY * 0.037;
      window.zoomBy(Math.exp(-zoomDelta), zoomDelta < 0 ? zoomAnchorOnObject(event.clientX, event.clientY) : { x: event.clientX, y: event.clientY }, true);
      return;
    }
    const now = performance.now();
    const gestureGap = 300;
    if (event.target instanceof Element && event.target.closest(".node-content")) {
      const horizontal = Math.abs(deltaX) > Math.abs(deltaY) || event.shiftKey;
      if (!horizontal) {
        let scroller = event.target.closest(".node-content");
        while (scroller && scroller !== zoomViewport) {
          const canScroll = scroller.scrollHeight > scroller.clientHeight + 1
            && /(auto|scroll)/.test(getComputedStyle(scroller).overflowY);
          const atEdge = deltaY < 0 ? scroller.scrollTop <= 0 : scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
          if (canScroll && now - wheelPan.time > gestureGap) {
            if (!atEdge) {
              wheelScroll.el = scroller;
              wheelScroll.time = now;
              return;
            }
            if (wheelScroll.el === scroller && now - wheelScroll.time <= gestureGap) {
              wheelScroll.time = now;
              event.preventDefault();
              return;
            }
          }
          scroller = scroller.parentElement;
        }
      }
    }
    if (!deltaX && !deltaY) return;
    wheelPan.time = now;
    event.preventDefault();
    if (event.shiftKey) {
      const horizontalDelta = deltaX || deltaY;
      zoomViewport.scrollLeft = Math.max(
        0,
        Math.min(zoomViewport.scrollWidth - zoomViewport.clientWidth, zoomViewport.scrollLeft + horizontalDelta),
      );
      return;
    }
    if (Math.abs(deltaY) >= Math.abs(deltaX)) {
      const step = Math.max(-80, Math.min(80, deltaY)) * 0.004;
      window.zoomBy(Math.exp(-step), step < 0 ? zoomAnchorOnObject(event.clientX, event.clientY) : { x: event.clientX, y: event.clientY }, true);
      return;
    }
    zoomViewport.scrollLeft = Math.max(
      0,
      Math.min(zoomViewport.scrollWidth - zoomViewport.clientWidth, zoomViewport.scrollLeft + deltaX),
    );
    zoomViewport.scrollTop = Math.max(
      0,
      Math.min(zoomViewport.scrollHeight - zoomViewport.clientHeight, zoomViewport.scrollTop + deltaY),
    );
  }, { passive: false, capture: true });

  let clampingPan = false;
  const clampPanToContent = () => {
    if (clampingPan || zoomAnimationFrame || !canvasLayout || window.__rcWrap) return;
    const bounds = boundsForVisibleNodes();
    const scale = readCanvasScale();
    const canvasRect = zoomCanvas.getBoundingClientRect();
    const viewportRect = zoomViewport.getBoundingClientRect();
    const width = zoomViewport.clientWidth;
    const height = zoomViewport.clientHeight;
    if (width < 40 || height < 40) return;
    const left = canvasRect.left + bounds.left * scale - viewportRect.left - zoomViewport.clientLeft;
    const top = canvasRect.top + bounds.top * scale - viewportRect.top - zoomViewport.clientTop;
    const contentWidth = bounds.width * scale;
    const contentHeight = bounds.height * scale;
    const needX = Math.min(width * 0.5, contentWidth);
    const needY = Math.min(height * 0.5, contentHeight);
    let dx = 0;
    let dy = 0;
    if (left > width - needX) dx = left - (width - needX);
    else if (left + contentWidth < needX) dx = left + contentWidth - needX;
    if (top > height - needY) dy = top - (height - needY);
    else if (top + contentHeight < needY) dy = top + contentHeight - needY;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    clampingPan = true;
    zoomViewport.scrollLeft += dx;
    zoomViewport.scrollTop += dy;
    clampingPan = false;
  };
  zoomViewport.addEventListener("scroll", clampPanToContent, { passive: true });

  let activeDragZoom = null;
  let suppressDragZoomClick = false;
  const modifierDragZoom = (event) => event.shiftKey || event.metaKey || event.ctrlKey;
  window.addEventListener("pointerdown", (event) => {
    if (
      event.pointerType !== "mouse"
      || event.button !== 0
      || !modifierDragZoom(event)
      || !(event.target instanceof Element)
      || !zoomViewport.contains(event.target)
      || event.target.closest("a, button, input, select, textarea, iframe, audio, video, [contenteditable='true'], .toolbar, .minimap")
    ) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    activeDragZoom = {
      pointerId: event.pointerId,
      lastY: event.clientY,
      anchor: { x: event.clientX, y: event.clientY },
      moved: false,
    };
    zoomViewport.classList.add("is-drag-zooming");
    try {
      zoomViewport.setPointerCapture(event.pointerId);
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
    }
  }, true);
  window.addEventListener("pointermove", (event) => {
    if (!activeDragZoom || event.pointerId !== activeDragZoom.pointerId) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const deltaY = activeDragZoom.lastY - event.clientY;
    activeDragZoom.lastY = event.clientY;
    if (Math.abs(deltaY) < 0.01) return;
    activeDragZoom.moved ||= Math.abs(event.clientY - activeDragZoom.anchor.y) > 3;
    window.zoomBy(Math.exp(deltaY * 0.007), activeDragZoom.anchor, true);
  }, { passive: false, capture: true });
  const finishDragZoom = (event) => {
    if (!activeDragZoom || event.pointerId !== activeDragZoom.pointerId) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressDragZoomClick = activeDragZoom.moved;
    activeDragZoom = null;
    zoomViewport.classList.remove("is-drag-zooming");
  };
  window.addEventListener("pointerup", finishDragZoom, true);
  window.addEventListener("pointercancel", finishDragZoom, true);
  document.addEventListener("click", (event) => {
    if (!suppressDragZoomClick) return;
    suppressDragZoomClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  zoomViewport.addEventListener("pointerdown", (event) => {
    if (event.target !== zoomViewport) return;
    const rect = zoomViewport.getBoundingClientRect();
    if (
      event.clientX >= rect.left + zoomViewport.clientWidth - 16
      || event.clientY >= rect.top + zoomViewport.clientHeight - 16
    ) cancelZoomAnimation();
  }, true);

  const limits = zoomLimits();
  if (targetScale < limits.minScale || targetScale > limits.maxScale) {
    window.zoomBy(limits.minScale / targetScale, {
      x: zoomViewport.getBoundingClientRect().left + zoomViewport.clientWidth / 2,
      y: zoomViewport.getBoundingClientRect().top + zoomViewport.clientHeight / 2,
    });
  }
  const updateFades = () => {
    for (const content of zoomCanvas.querySelectorAll(".node-content")) {
      content.classList.toggle(
        "has-more",
        content.scrollTop + content.clientHeight < content.scrollHeight - 2,
      );
    }
  };
  zoomCanvas.addEventListener("scroll", (event) => {
    const content = event.target;
    if (!(content instanceof Element) || !content.classList.contains("node-content")) return;
    content.classList.toggle("has-more", content.scrollTop + content.clientHeight < content.scrollHeight - 2);
  }, true);
  let userInteracted = false;
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    window.addEventListener(type, () => { userInteracted = true; }, { capture: true, once: true, passive: true });
  }
  const applyInitialState = () => {
    updateFades();
    if (userInteracted) return;
    const sharedViewParams = new URLSearchParams(window.location.search);
    const hasSharedCanvasView = ["canvasViews", "panels"]
      .some((key) => sharedViewParams.has(key));
    if (!hasSharedCanvasView) frameCanvas(true);
    window.closeContents?.();
    window.closeSearch?.();
    if (!externalLinksPanel.hidden) {
      externalLinksPanel.hidden = true;
      syncExternalLinksState();
    }
    if (window.matchMedia("(max-width: 760px)").matches) {
      if (minimapPanel) minimapPanel.hidden = true;
    } else if (minimapPanel?.hidden) window.toggleMinimap?.();
  };
  requestAnimationFrame(() => requestAnimationFrame(applyInitialState));
  window.addEventListener("load", () => window.setTimeout(applyInitialState, 250), { once: true });

  const startCenter = (bounds) => {
    if (!mainMapNode || matchMedia("(max-width: 760px)").matches) return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
    return {
      x: Number(mainMapNode.dataset.canvasLeft) + Number(mainMapNode.dataset.canvasWidth) / 2,
      y: Number(mainMapNode.dataset.canvasTop) + Number(mainMapNode.dataset.canvasHeight) / 2,
    };
  };
  const frameCanvas = (immediate = false) => {
    fitToViewport = true;
    focusedNodeScale = 0;
    focusedNode = null;
    updateCanvasExtent(targetScale);
    const bounds = boundsForVisibleNodes();
    const scale = Math.max(zoomLimits().minScale, heightFitScale(bounds));
    const anchor = viewportContentCenter();
    setScaleAtWorldPoint(scale, startCenter(bounds), anchor, immediate);
  };
  window.reframeCanvas = () => frameCanvas();
  window.addEventListener("keydown", (event) => {
    if (
      event.code !== "Space"
      || event.repeat
      || event.altKey
      || event.ctrlKey
      || event.metaKey
      || (event.target instanceof Element
        && event.target.closest("a, button, input, select, textarea, iframe, audio, video, [contenteditable='true']"))
    ) return;
    event.preventDefault();
    frameCanvas();
  }, true);
  if (typeof originalResetZoom === "function") {
    window.resetZoom = () => {
      window.resetNodePositions();
      frameCanvas();
    };
  }
  let previousViewportWidth = zoomViewport.getBoundingClientRect().width;
  let previousViewportHeight = zoomViewport.getBoundingClientRect().height;
  let previousWindowSize = `${window.innerWidth}x${window.innerHeight}`;
  let panelsWereOpen = false;
  const resizeObserver = new ResizeObserver(() => {
    const viewportRect = zoomViewport.getBoundingClientRect();
    const nextWidth = viewportRect.width;
    const nextHeight = viewportRect.height;
    if (nextWidth < 40 || nextHeight < 40) return;
    const clientWidth = zoomViewport.clientWidth;
    const widthRatio = nextWidth / Math.max(1, previousViewportWidth);
    const heightRatio = nextHeight / Math.max(1, previousViewportHeight);
    previousViewportWidth = nextWidth;
    previousViewportHeight = nextHeight;
    const windowSize = `${window.innerWidth}x${window.innerHeight}`;
    const windowResized = windowSize !== previousWindowSize;
    previousWindowSize = windowSize;
    if (widthRatio === 1 && heightRatio === 1) return;
    // The map column itself changed (panels opening, closing, a divider drag, a click that widens
    // another panel): the map stays where it is, unscaled, and the panel edge moves over it like a
    // curtain. Only a real window resize refits or rescales the map.
    const panelsOpen = document.body.classList.contains("sp-panels-open");
    const panelChange = panelsOpen || panelsWereOpen;
    panelsWereOpen = panelsOpen;
    if (!windowResized && panelChange && !document.body.classList.contains("sp-mobile-panels")) {
      const before = zoomCanvas.getBoundingClientRect();
      updateCanvasExtent(targetScale);
      const after = zoomCanvas.getBoundingClientRect();
      zoomViewport.scrollLeft += after.left - before.left;
      zoomViewport.scrollTop += after.top - before.top;
      return;
    }
    updateCanvasExtent(targetScale);
    if (focusedNode) {
      const bounds = {
        left: Number(focusedNode.dataset.canvasLeft),
        top: Number(focusedNode.dataset.canvasTop),
        width: Number(focusedNode.dataset.canvasWidth),
        height: Number(focusedNode.dataset.canvasHeight),
      };
      const scale = Math.max(0.2, Math.min(
        (zoomViewport.clientWidth - 64) / bounds.width,
        (zoomViewport.clientHeight - 96) / bounds.height,
        2.25,
      ));
      focusedNodeScale = scale;
      setScaleAtWorldPoint(
        scale,
        { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 },
        viewportContentCenter(),
        true,
      );
      return;
    }
    const limits = zoomLimits();
    if (maxProgressCap !== null) return;
    if (fitToViewport) {
      const bounds = boundsForVisibleNodes();
      const fitScale = Math.max(limits.minScale, Math.min(limits.maxScale, heightFitScale(bounds)));
      setScaleAtWorldPoint(
        fitScale,
        startCenter(bounds),
        viewportContentCenter(),
        true,
      );
      return;
    }
    // With auto panels open the map keeps its zoom when its column narrows.
    const resizeFactor = maxProgressCap !== null ? 1 : Math.min(widthRatio, heightRatio);
    window.zoomBy(resizeFactor, {
      x: viewportRect.left + zoomViewport.clientLeft + clientWidth / 2,
      y: viewportRect.top + zoomViewport.clientTop + zoomViewport.clientHeight / 2,
    }, true, true);
  });
  resizeObserver.observe(zoomViewport);
  window.canvasGroupChannels = groupChannels;
  // iPhones draw arrows such as ↗ and ↔ as colour emoji. A text-style selector after each one
  // keeps them plain glyphs in the notes, labels and links.
  const EMOJI_ARROWS = /([\u2194-\u2199\u21A9\u21AA\u2934\u2935\u25B6\u25C0\u27A1\u2B05-\u2B07])(?![\uFE0E\uFE0F])/g;
  const plainArrows = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (EMOJI_ARROWS.test(text.data)) text.data = text.data.replace(EMOJI_ARROWS, "$1\uFE0E");
      EMOJI_ARROWS.lastIndex = 0;
    }
  };
  plainArrows(document.body);

  // A sideways trackpad swipe or a focused link must not slide a card's text out of view.
  document.addEventListener("scroll", (event) => {
    const target = event.target;
    if (target instanceof Element && target.classList.contains("node-content") && target.scrollLeft) target.scrollLeft = 0;
  }, { capture: true, passive: true });

  window.__catalogueCanvas = {
    canvas: zoomCanvas,
    viewport: zoomViewport,
    readingScale,
    getCanvasRect(scale = targetScale) {
      if (!canvasLayout) return zoomCanvas.getBoundingClientRect();
      return {
        left: canvasLayout.viewportOrigin.x + canvasLayout.gutterX + renderedTranslation.x - zoomViewport.scrollLeft,
        top: canvasLayout.viewportOrigin.y + canvasLayout.gutterY + renderedTranslation.y - zoomViewport.scrollTop,
        width: canvasLayout.canvasWidth * scale,
        height: canvasLayout.canvasHeight * scale,
      };
    },
    getScale: () => targetScale,
    getProgress: () => readingProgress(targetScale),
    progress: readingProgress,
    getWorldPoint(clientX, clientY) {
      const rect = zoomCanvas.getBoundingClientRect();
      const scale = readCanvasScale();
      const center = viewportContentCenter();
      return {
        x: ((clientX ?? center.x) - rect.left) / scale,
        y: ((clientY ?? center.y) - rect.top) / scale,
      };
    },
    panToWorld(worldX, worldY, instant = false) {
      const rect = zoomCanvas.getBoundingClientRect();
      const scale = readCanvasScale();
      const center = viewportContentCenter();
      const dx = rect.left + worldX * scale - center.x;
      const dy = rect.top + worldY * scale - center.y;
      if (panAnimationFrame) cancelAnimationFrame(panAnimationFrame);
      panAnimationFrame = 0;
      const distance = Math.hypot(dx, dy);
      if (instant || distance < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches && distance < 2) {
        zoomViewport.scrollLeft += dx;
        zoomViewport.scrollTop += dy;
        return;
      }
      const startLeft = zoomViewport.scrollLeft;
      const startTop = zoomViewport.scrollTop;
      const duration = Math.min(450, 200 + distance * 0.25);
      const start = performance.now();
      const cancel = () => {
        if (panAnimationFrame) cancelAnimationFrame(panAnimationFrame);
        panAnimationFrame = 0;
      };
      zoomViewport.addEventListener("pointerdown", cancel, { once: true, capture: true });
      zoomViewport.addEventListener("wheel", cancel, { once: true, capture: true, passive: true });
      const step = (time) => {
        const t = Math.min(1, (time - start) / duration);
        const eased = 1 - (1 - t) ** 3;
        zoomViewport.scrollLeft = startLeft + dx * eased;
        zoomViewport.scrollTop = startTop + dy * eased;
        panAnimationFrame = t < 1 ? requestAnimationFrame(step) : 0;
      };
      panAnimationFrame = requestAnimationFrame(step);
    },
    zoomToNode,
    nodeForLink,
    zoomToProgress: zoomToReadingProgress,
    setMaxProgress(value) {
      maxProgressCap = value;
      if (value !== null && targetScale > capScale() + 0.0005) {
        const center = viewportContentCenter();
        window.zoomBy(capScale() / targetScale, center, false, true);
      }
    },
    frameCanvas: () => frameCanvas(),
  };
  import("./js/panels.js?v=3ff4d30d")
    .then(({ mountPanels }) => mountPanels(window.__catalogueCanvas))
    .catch((error) => console.error("Could not initialize the guided reading panels.", error));

  // Folding is disabled: branches and heading sections stay open.
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest(".branch-control, .advanced-group-control")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const summary = event.target.closest("summary.heading-summary");
    if (summary && !event.target.closest("a, button")) event.preventDefault();
  }, true);
  const openAllSections = () => {
    for (const details of document.querySelectorAll("details.heading-section:not([open])")) details.open = true;
  };
  openAllSections();
  window.__catalogueOpenSections = openAllSections;

  // Empty space inside a note's text blocks drags the note, as the note background does.
  const textBlocks = ".node-content p, .node-content li, .node-content h1, .node-content h2, .node-content h3, .node-content h4, .node-content h5, .node-content h6, .node-content blockquote, .node-content summary";
  window.addEventListener("pointerdown", (event) => {
    if (event.__emptyDrag || event.button !== 0 || event.pointerType === "touch" || event.altKey || event.shiftKey || event.metaKey || event.ctrlKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || !zoomCanvas.contains(target) || target.closest("a, button, input, select, textarea, iframe, audio, video, pre, code, table")) return;
    const block = target.closest(textBlocks);
    const node = target.closest(".node[data-node-id]");
    if (!block || !node || node.classList.contains("group")) return;
    const range = document.createRange();
    range.selectNodeContents(block);
    const overText = [...range.getClientRects()].some((rect) => (
      event.clientX >= rect.left - 2 && event.clientX <= rect.right + 2
      && event.clientY >= rect.top - 2 && event.clientY <= rect.bottom + 2
    ));
    if (overText) return;
    event.stopImmediatePropagation();
    const forwarded = new PointerEvent("pointerdown", {
      bubbles: true, cancelable: true, composed: true, view: window,
      clientX: event.clientX, clientY: event.clientY, screenX: event.screenX, screenY: event.screenY,
      button: 0, buttons: event.buttons, pointerId: event.pointerId, pointerType: event.pointerType, isPrimary: event.isPrimary,
    });
    forwarded.__emptyDrag = true;
    node.dispatchEvent(forwarded);
  }, true);

  let hoverNode = null;
  let hoverFrame = 0;
  window.addEventListener("pointermove", (event) => {
    if (event.buttons || hoverFrame) return;
    const { clientX, clientY } = event;
    const target = event.target instanceof Element ? event.target : null;
    hoverFrame = requestAnimationFrame(() => {
      hoverFrame = 0;
      let next = null;
      const block = target && zoomCanvas.contains(target) && !target.closest("a, button, input, select, textarea, iframe, audio, video, pre, code, table")
        ? target.closest(textBlocks) : null;
      const node = block && target.closest(".node[data-node-id]");
      if (node && !node.classList.contains("group")) {
        const range = document.createRange();
        range.selectNodeContents(block);
        const overText = [...range.getClientRects()].some((rect) => (
          clientX >= rect.left - 2 && clientX <= rect.right + 2 && clientY >= rect.top - 2 && clientY <= rect.bottom + 2
        ));
        if (!overText) next = node;
      }
      if (next !== hoverNode) {
        hoverNode?.classList.remove("rc-empty-hover");
        next?.classList.add("rc-empty-hover");
        hoverNode = next;
      }
    });
  }, { passive: true });

  // Below the exporter's own 2.5% floor its drag maths lags the real scale; rescale
  // pointer travel so a dragged note stays under the pointer.
  let noteDragStart = null;
  window.addEventListener("pointerdown", (event) => {
    noteDragStart = null;
    if (event.__emptyDrag || event.button !== 0 || !(event.target instanceof Element)) return;
    if (zoomCanvas.contains(event.target) && event.target.closest(".node[data-node-id]")) {
      noteDragStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }, true);
  const rescaleNoteDrag = (event) => {
    if (!noteDragStart || event.__rescaled || event.pointerId !== noteDragStart.id) return;
    const scale = readCanvasScale();
    if (!(scale > 0 && scale < 0.025)) return;
    const k = 0.025 / scale;
    event.stopImmediatePropagation();
    const forwarded = new PointerEvent(event.type, {
      bubbles: true, cancelable: true, composed: true, view: window,
      clientX: noteDragStart.x + (event.clientX - noteDragStart.x) * k,
      clientY: noteDragStart.y + (event.clientY - noteDragStart.y) * k,
      button: event.button, buttons: event.buttons, pointerId: event.pointerId,
      pointerType: event.pointerType, isPrimary: event.isPrimary,
    });
    forwarded.__rescaled = true;
    (event.target || document).dispatchEvent(forwarded);
  };
  window.addEventListener("pointermove", rescaleNoteDrag, true);
  window.addEventListener("pointerup", (event) => {
    rescaleNoteDrag(event);
    noteDragStart = null;
  }, true);

  // Infinite map: ghost copies of the canvas sit one period away on every side and the
  // scroll position jumps by a whole period, so content leaving one edge returns on the other.
  const wrapPeriod = () => {
    const bounds = boundsForVisibleNodes();
    const scale = readCanvasScale() || 0.1;
    const gapX = Math.max(400, (zoomViewport.clientWidth / scale) * 0.95);
    const gapY = Math.max(400, (zoomViewport.clientHeight / scale) * 0.95);
    return {
      bounds, gapX, gapY,
      left: bounds.left - gapX / 2,
      top: bounds.top - gapY / 2,
      width: bounds.width + gapX,
      height: bounds.height + gapY,
    };
  };
  let ghostRoot = null;
  const ghostShell = (source) => {
    const isSvg = source.tagName.toLowerCase() === "svg";
    const isGroup = source.classList.contains("group") || source.classList.contains("group-title");
    const clone = source.cloneNode(isSvg || isGroup);
    if (!isSvg && !isGroup) clone.textContent = (source.textContent || "").trim().slice(0, 28);
    for (const el of [clone, ...clone.querySelectorAll("*")]) {
      el.removeAttribute("id");
      el.removeAttribute("data-node-id");
      el.removeAttribute("data-canvas-left");
      el.removeAttribute("tabindex");
    }
    return clone;
  };
  const buildGhosts = () => {
    ghostRoot?.remove();
    const period = wrapPeriod();
    const sources = [...zoomCanvas.children].filter((child) => !child.classList.contains("rc-ghost-root"));
    ghostRoot = document.createElement("div");
    ghostRoot.className = "rc-ghost-root";
    ghostRoot.setAttribute("aria-hidden", "true");
    ghostRoot.inert = true;
    const bb = period.bounds;
    for (const i of [-1, 1]) {
      const tile = document.createElement("div");
      tile.className = "rc-ghost-tile";
      tile.style.transform = `translate(${i * period.width}px, 0)`;
      const x0 = i < 0 ? bb.left + bb.width * 0.95 : bb.left;
      const x1 = i < 0 ? bb.left + bb.width : bb.left + bb.width * 0.05;
      tile.style.clipPath = `polygon(${x0}px ${bb.top}px, ${x1}px ${bb.top}px, ${x1}px ${bb.top + bb.height}px, ${x0}px ${bb.top + bb.height}px)`;
      for (const source of sources) {
        if (source.tagName.toLowerCase() !== "svg") {
          const l = parseFloat(source.style.left);
          const w = parseFloat(source.style.width) || 0;
          if (Number.isNaN(l) || l > x1 || l + w < x0) continue;
        }
        tile.append(ghostShell(source));
      }
      ghostRoot.append(tile);
    }
    zoomCanvas.append(ghostRoot);
    window.__rcWrap = period;
  };
  let wrapping = false;
  const wrapPan = () => {
    const period = window.__rcWrap;
    if (!period || wrapping || ghostRoot?.hidden || zoomAnimationFrame || panAnimationFrame || zoomViewport.classList.contains("is-panning") || !canvasLayout) return;
    const scale = readCanvasScale();
    const rect = zoomCanvas.getBoundingClientRect();
    const view = zoomViewport.getBoundingClientRect();
    const x0 = (view.left - rect.left) / scale;
    const x1 = (view.right - rect.left) / scale;
    const y0 = (view.top - rect.top) / scale;
    const y1 = (view.bottom - rect.top) / scale;
    let dx = 0;
    let dy = 0;
    const bb = period.bounds;
    if (x0 >= bb.left + bb.width * 0.95) dx = -period.width * scale;
    else if (x1 < bb.left + bb.width * 0.05) dx = period.width * scale;
    if (!dx && !dy) return;
    wrapping = true;
    zoomViewport.scrollLeft += dx;
    zoomViewport.scrollTop += dy;
    wrapping = false;
  };
  zoomViewport.addEventListener("scroll", wrapPan, { passive: true });
  window.addEventListener("pointerup", () => window.setTimeout(wrapPan, 30), true);
  let ghostTimer = 0;
  const scheduleGhosts = (delay) => {
    window.clearTimeout(ghostTimer);
    ghostTimer = window.setTimeout(() => { if (!matchMedia("(max-width: 700px)").matches) buildGhosts(); }, delay);
  };
  scheduleGhosts(1600);
  window.setInterval(() => {
    const period = window.__rcWrap;
    if (!period || zoomAnimationFrame || panAnimationFrame || zoomViewport.classList.contains("is-panning")) return;
    if (ghostRoot) ghostRoot.hidden = readCanvasScale() < 0.04;
    const want = Math.max(400, (zoomViewport.clientWidth / (readCanvasScale() || 0.1)) * 0.95);
    if (Math.abs(want - period.gapX) / period.gapX > 0.15) scheduleGhosts(0);
  }, 700);
  window.addEventListener("pointerup", (event) => {
    if (event.target instanceof Element && event.target.closest(".node")) scheduleGhosts(500);
  }, true);

  // Keyboard: Esc closes the top panel, +/- zoom the map.
  window.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable='true'], .reading-scale")) return;
    const api = window.__cataloguePanels;
    if (event.key === "Escape" && api) {
      const state = api.getPanelState();
      const level = state.panel3Open ? 3 : state.panel2Open ? 2 : 0;
      if (level) { event.preventDefault(); api.closePanel(level, true); }
    } else if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      window.zoomBy(event.key === "-" ? 1 / 1.25 : 1.25, viewportContentCenter(), false, true);
    }
  });

  // ?debug shows fps and DOM size.
  if (new URLSearchParams(location.search).has("debug")) {
    const box = document.createElement("div");
    box.className = "rc-debug";
    document.body.append(box);
    let frames = 0;
    let last = performance.now();
    const tick = (now) => {
      frames += 1;
      if (now - last >= 1000) {
        box.textContent = `${frames} fps · ${document.getElementsByTagName("*").length} DOM · ${Math.round(readCanvasScale() * 1000) / 10}%`;
        frames = 0;
        last = now;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
})();
