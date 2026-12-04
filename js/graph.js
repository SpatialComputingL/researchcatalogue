function readEdges() {
  for (const script of document.scripts) {
    const source = script.textContent || "";
    const match = /\bconst\s+edges\s*=\s*/.exec(source);
    if (!match) continue;

    const start = source.indexOf("[", match.index + match[0].length);
    if (start < 0) continue;
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let index = start; index < source.length; index += 1) {
      const character = source[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (character === "\\") escaped = true;
        else if (character === '"') inString = false;
        continue;
      }
      if (character === '"') inString = true;
      else if (character === "[") depth += 1;
      else if (character === "]") {
        depth -= 1;
        if (depth !== 0) continue;
        try {
          const parsed = JSON.parse(source.slice(start, index + 1));
          if (Array.isArray(parsed)) return parsed;
        } catch (error) {
          console.warn("Could not read Canvas connections for the sphere panels.", error);
          return [];
        }
      }
    }
  }
  console.warn("Canvas connections were not found; sphere panels will show cards without edges.");
  return [];
}

function colorOf(element) {
  const channels = window.canvasGroupChannels?.(element);
  if (channels?.length === 3 && channels.every(Number.isFinite)) {
    return `rgb(${channels.join(", ")})`;
  }
  const style = getComputedStyle(element);
  return style.getPropertyValue("--node-border-color").trim() || style.borderTopColor || "currentColor";
}

function titleOf(node) {
  if (node.classList.contains("model-preview-node")) return "Lab 3D model";
  return node.dataset.overviewTitle?.trim()
    || node.querySelector(".md-card-title")?.textContent?.trim()
    || node.querySelector(".node-content :is(h1, h2, h3, h4, h5, h6)")?.textContent?.trim()
    || node.querySelector(".node-content")?.textContent?.trim().split("\n")[0].slice(0, 48)
    || "Untitled note";
}

export function createGraph(canvas = document.querySelector("#canvas"), resolveLink = null) {
  if (!canvas) throw new Error("The Canvas root is missing.");

  const groupElements = [...canvas.querySelectorAll(".node.group[data-node-id]")];
  const groups = groupElements.map((element) => ({
    id: element.dataset.nodeId,
    title: canvas.querySelector(
      `.group-title[data-group-title-node-id="${CSS.escape(element.dataset.nodeId)}"] .group-title-text`,
    )?.textContent?.trim() || titleOf(element),
    element,
    left: Number(element.dataset.canvasLeft),
    top: Number(element.dataset.canvasTop),
    width: Number(element.dataset.canvasWidth),
    height: Number(element.dataset.canvasHeight),
    color: colorOf(element),
  }));
  const containsCenter = (group, node) => {
    const centerX = node.left + node.width / 2;
    const centerY = node.top + node.height / 2;
    return centerX >= group.left && centerX <= group.left + group.width
      && centerY >= group.top && centerY <= group.top + group.height;
  };
  const cards = [...canvas.querySelectorAll(".node[data-node-id]:not(.group)")].map((element) => {
    const node = {
      id: element.dataset.nodeId,
      title: titleOf(element),
      element,
      left: Number(element.dataset.canvasLeft),
      top: Number(element.dataset.canvasTop),
      width: Number(element.dataset.canvasWidth),
      height: Number(element.dataset.canvasHeight),
    };
    const group = groups
      .filter((candidate) => containsCenter(candidate, node))
      .sort((a, b) => a.width * a.height - b.width * b.height)[0] || null;
    return { ...node, groupId: group?.id || null, group, color: group?.color || colorOf(element) };
  });
  const nodeById = new Map(cards.map((node) => [node.id, node]));
  const edges = readEdges().filter((edge) => nodeById.has(edge.fromId) && nodeById.has(edge.toId));
  if (resolveLink) {
    const known = new Set(edges.map((edge) => `${edge.fromId}>${edge.toId}`));
    for (const node of cards) {
      for (const link of node.element.querySelectorAll(".node-content a[href]")) {
        const targetId = resolveLink(link);
        const key = `${node.id}>${targetId}`;
        if (!targetId || targetId === node.id || !nodeById.has(targetId) || known.has(key)) continue;
        known.add(key);
        edges.push({ id: `link:${key}`, fromId: node.id, toId: targetId, label: "", kind: "link" });
      }
    }
  }

  return {
    nodes: cards,
    groups,
    edges,
    groupOf(id) {
      return nodeById.get(id)?.group || null;
    },
    nodeOf(id) {
      return nodeById.get(id) || null;
    },
    neighbours(id) {
      return {
        in: edges.filter((edge) => edge.toId === id).map((edge) => edge.fromId),
        out: edges.filter((edge) => edge.fromId === id).map((edge) => edge.toId),
      };
    },
  };
}
