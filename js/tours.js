function normalize(value) {
  return String(value || "").toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

function validTour(value) {
  return value && typeof value.id === "string" && typeof value.title === "string"
    && Number.isFinite(value.minutes) && Array.isArray(value.stops) && value.stops.length > 0
    && value.stops.every((stop) => stop && typeof stop.node === "string" && typeof stop.text === "string");
}

function resolveTour(tour, graph) {
  const stops = tour.stops.map((stop) => {
    const node = graph.nodes.find((entry) => normalize(entry.title) === normalize(stop.node))
      || graph.nodeOf(stop.node);
    if (!node) throw new Error(`Tour "${tour.title}" refers to missing Canvas node "${stop.node}".`);
    return { ...stop, nodeId: node.id, resolvedTitle: node.title };
  });
  return { ...tour, stops };
}

const WORDS_PER_MINUTE = 200;

// Reading time of a guide: the text of every note it stops at, plus the guide's own captions.
function readingMinutes(tour, graph) {
  const seen = new Set();
  let words = 0;
  const count = (text) => (String(text || "").match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
  for (const stop of tour.stops) {
    words += count(stop.text);
    if (seen.has(stop.nodeId)) continue;
    seen.add(stop.nodeId);
    const element = graph.nodeOf(stop.nodeId)?.element?.querySelector(".node-content");
    words += count(element?.textContent);
  }
  return words ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : tour.minutes;
}

function dot(color, label) {
  const element = document.createElement("span");
  element.className = "tour-route-dot";
  element.style.setProperty("--tour-dot-color", color);
  element.title = label;
  element.setAttribute("aria-label", label);
  return element;
}

export async function initializeTours(panelApi) {
  const toolbar = document.querySelector(".toolbar");
  if (!toolbar) throw new Error("The toolbar is missing; tours cannot be shown.");

  const control = document.createElement("div");
  control.className = "external-links-dropdown tour-control";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "external-links-button tour-menu-button";
  button.setAttribute("aria-haspopup", "true");
  button.setAttribute("aria-expanded", "false");
  button.textContent = "↓ GUIDE";
  const menu = document.createElement("div");
  menu.className = "external-links-panel tour-menu rc-dropdown rc-dropdown-wide";
  menu.hidden = true;
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", "Guides");
  control.append(button, menu);
  const searchButton = document.querySelector("#search-toolbar-button");
  if (searchButton?.parentElement) searchButton.parentElement.insertBefore(control, searchButton);
  else toolbar.append(control);

  const caption = document.createElement("section");
  caption.className = "tour-caption";
  caption.hidden = true;
  caption.setAttribute("aria-label", "Guide");
  document.body.append(caption);

  let tours = [];
  let activeTour = null;
  let activeStop = 0;
  let loadError = null;

  function closeMenu() {
    menu.hidden = true;
    document.body.classList.remove("tour-menu-open");
    button.setAttribute("aria-expanded", "false");
  }

  function placeMenu() {
    window.__rcPlaceDropdown?.(menu, button);
  }
  window.addEventListener("resize", () => { if (!menu.hidden) placeMenu(); });

  function setButtonState() {
    control.querySelector(".tour-active-chip")?.remove();
    if (!activeTour) {
      button.hidden = false;
      return;
    }
    button.hidden = true;
    const chip = document.createElement("div");
    chip.className = "tour-active-chip";
    const title = document.createElement("span");
    title.textContent = `Guide · ${activeTour.title}`;
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "End guide");
    close.addEventListener("click", endTour);
    chip.append(title, close);
    control.append(chip);
  }

  function renderCaption() {
    if (!activeTour) {
      caption.hidden = true;
      caption.replaceChildren();
      return;
    }
    const stop = activeTour.stops[activeStop];
    caption.replaceChildren();
    const grip = document.createElement("div");
    grip.className = "tour-caption-grip";
    grip.setAttribute("aria-hidden", "true");
    const heading = document.createElement("h2");
    heading.textContent = `${activeTour.title} · ${activeStop + 1}/${activeTour.stops.length}`;
    const description = document.createElement("p");
    description.textContent = stop.text;
    const controls = document.createElement("div");
    controls.className = "tour-caption-controls";
    const previous = document.createElement("button");
    previous.type = "button";
    previous.textContent = "← Previous";
    previous.disabled = activeStop === 0;
    previous.addEventListener("click", () => goToStop(activeStop - 1));
    const next = document.createElement("button");
    next.type = "button";
    next.textContent = activeStop === activeTour.stops.length - 1 ? "Finish" : "Next →";
    next.addEventListener("click", () => {
      if (activeStop === activeTour.stops.length - 1) endTour();
      else goToStop(activeStop + 1);
    });
    controls.append(previous, next);
    caption.append(grip, heading, description, controls);
    caption.hidden = false;
  }

  function goToStop(index) {
    if (!activeTour || index < 0 || index >= activeTour.stops.length) return;
    activeStop = index;
    const stop = activeTour.stops[index];
    panelApi.startTourStop(stop.nodeId);
    panelApi.drawTourRoute(activeTour, index, 0);
    panelApi.setTourState(activeTour.id, index, activeTour);
    renderCaption();
  }

  function startTour(tour, index = 0) {
    activeTour = tour;
    activeStop = Math.max(0, Math.min(index, tour.stops.length - 1));
    closeMenu();
    setButtonState();
    goToStop(activeStop);
  }

  function endTour() {
    activeTour = null;
    activeStop = 0;
    panelApi.clearTourRoute();
    panelApi.setTourState(null, null, null);
    setButtonState();
    renderCaption();
  }

  function renderMenu() {
    menu.replaceChildren();
    const heading = document.createElement("strong");
    heading.className = "rc-dropdown-heading";
    heading.textContent = "FOLLOW A GUIDELINE";
    menu.append(heading);
    if (loadError) {
      const message = document.createElement("p");
      message.className = "tour-load-error";
      message.textContent = "Guides could not be loaded.";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Retry";
      retry.addEventListener("click", () => loadTours());
      menu.append(message, retry);
      return;
    }
    for (const tour of tours) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "tour-menu-item";
      item.setAttribute("role", "menuitem");
      const copy = document.createElement("span");
      copy.className = "tour-menu-copy";
      const title = document.createElement("strong");
      title.textContent = tour.title;
      const duration = document.createElement("span");
      duration.className = "tour-menu-meta";
      duration.textContent = `${tour.stops.length} stops · ${tour.readingMinutes} min reading`;
      copy.append(title, duration);
      const route = document.createElement("span");
      route.className = "tour-menu-route";
      for (const stop of tour.stops) {
        const node = panelApi.graph.nodeOf(stop.nodeId);
        route.append(dot(node?.color || "currentColor", stop.resolvedTitle));
      }
      item.append(copy, route);
      item.addEventListener("click", () => startTour(tour));
      menu.append(item);
    }
  }

  async function loadTours() {
    loadError = null;
    menu.setAttribute("aria-busy", "true");
    try {
      const response = await fetch(new URL("../tours.json", import.meta.url));
      if (!response.ok) throw new Error(`Tour data returned HTTP ${response.status}.`);
      const data = await response.json();
      if (!Array.isArray(data) || !data.every(validTour)) {
        throw new Error("Tour data has an invalid structure.");
      }
      tours = data.map((tour) => resolveTour(tour, panelApi.graph))
        .map((tour) => ({ ...tour, readingMinutes: readingMinutes(tour, panelApi.graph) }));
      renderMenu();
      const params = new URLSearchParams(window.location.search);
      const tour = tours.find((entry) => entry.id === params.get("tour"));
      if (tour) startTour(tour, Number(params.get("stop")) || 0);
    } catch (error) {
      loadError = error;
      console.error("Could not load guided tours.", error);
      renderMenu();
    } finally {
      menu.removeAttribute("aria-busy");
    }
  }

  button.addEventListener("click", () => {
    const open = menu.hidden;
    menu.hidden = !open;
    document.body.classList.toggle("tour-menu-open", open);
    if (open) placeMenu();
    button.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", (event) => {
    if (!control.contains(event.target) && !menu.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      closeMenu();
      button.focus();
    }
  });

  let dragStart = null;
  caption.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    dragStart = { id: event.pointerId, y: event.clientY };
    caption.setPointerCapture(event.pointerId);
  });
  caption.addEventListener("pointerup", (event) => {
    if (!dragStart || dragStart.id !== event.pointerId) return;
    if (event.clientY - dragStart.y > 55) endTour();
    dragStart = null;
  });
  caption.addEventListener("pointercancel", () => {
    dragStart = null;
  });

  renderMenu();
  await loadTours();
  return {
    startTour,
    endTour,
    getTours: () => tours,
  };
}
