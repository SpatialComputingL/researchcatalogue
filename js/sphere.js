const NODE_CLEAR_BAND = 0.74;
const CULL_WORLD = 2200;

export function projectPoint(point, focus, config, size) {
  const rx = Math.max(1, size.width / 2 - config.insetX);
  const ry = Math.max(1, size.height / 2 - config.insetY);
  let dx = point.x - focus.x;
  let dy = point.y - focus.y;
  if (config.wrap) {
    dx -= Math.round(dx / config.wrap.width) * config.wrap.width;
    dy -= Math.round(dy / config.wrap.height) * config.wrap.height;
  }
  const u = dx * config.zoom / rx;
  const v = dy * config.zoom / ry;
  const distance = Math.hypot(u, v);
  const projectedDistance = config.clearBand
    + (1 - config.clearBand) * Math.tanh(distance / config.soft);
  const directionX = distance ? u / distance : 0;
  const directionY = distance ? v / distance : 0;
  const denominator = Math.cosh(1.15 * distance / config.soft);
  const sech = 1 / denominator;
  const scale = config.zoom * (config.sizeScale || 1) * (0.26 + 0.74 * sech);

  return {
    x: size.width / 2 + directionX * projectedDistance * rx,
    y: size.height / 2 + directionY * projectedDistance * ry,
    scale,
    alpha: 0.35 + 0.65 * sech,
    distance,
  };
}

export function panelConfig(level, width, height) {
  return level === 3
    ? {
      zoom: 1.55,
      insetX: 52,
      insetY: 60,
      clearBand: NODE_CLEAR_BAND,
      soft: 0.9,
      width,
      height,
    }
    : {
      zoom: 0.8,
      insetX: 46,
      insetY: 70,
      clearBand: 0,
      soft: 2.8,
      sizeScale: 0.92,
      // A phone is narrow, so it measures the distance at which notes fade out in the world
      // instead: notes then stay visible along its borders.
      cull: width && width <= 760 ? CULL_WORLD * 0.8 / Math.max(1, width / 2 - 46) : 3,
      width,
      height,
    };
}

export function groupPoints(group) {
  return [
    [0, 0], [0.5, 0], [1, 0],
    [1, 0.5], [1, 1], [0.5, 1],
    [0, 1], [0, 0.5], [0.5, 0.5],
  ].map(([x, y]) => ({
    x: group.left + group.width * x,
    y: group.top + group.height * y,
  }));
}
