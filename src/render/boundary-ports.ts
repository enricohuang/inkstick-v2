import type { Port } from '../model.js';
import type { Point } from './canvas.js';
import { boundaryParentIndex, fitBoundaryCaption, insideBoundaryOwner } from './boundary-captions.js';
import { boxCorners, cornerBoxContact } from './corners.js';
import { cardCornerRadius, descriptionOutline } from './description-stencil.js';
import type { GraphLayout, PlacedNode } from './graph.js';
import { expanded, polygonReception, routeOrthogonal, segmentCrossesBox, simplifyRoute } from './orthogonal-routing.js';
import { packageFrameHidden, packageFrameOutline } from './package-stencil.js';
import type { PlacedPort } from './ports.js';

type Axis = keyof Point;

const along = (side: Port['side']): Axis => side === 'east' || side === 'west' ? 'x' : 'y';
const across = (axis: Axis): Axis => axis === 'x' ? 'y' : 'x';
const signOf = (side: Port['side']) => side === 'east' || side === 'south' ? 1 : -1;
const extentOf = (axis: Axis) => axis === 'x' ? 'width' : 'height';

function boundaryOutline(owner: PlacedNode): Point[] | undefined {
  return descriptionOutline(owner) ?? (owner.node.kind === 'package' && !owner.node.descriptionShape &&
    !packageFrameHidden(owner.node) ? packageFrameOutline(owner) : undefined);
}

function reception(owner: PlacedNode, port: PlacedPort, outline: Point[] | undefined, terminal: boolean): Point {
  const axis = along(port.side), cross = across(axis), sign = signOf(port.side);
  const center = port[cross] + port[extentOf(cross)] / 2;
  const wall = cornerBoxContact(owner, { cut: 0, radius: 0 }, port.side, center);
  if (outline) {
    // A stack's open shoulders extend beyond the face. Keep the glyph
    // within that face even when several ports fill a short side.
    const limits = outline.map(point => point[cross]);
    wall[cross] = Math.max(Math.min(...limits), Math.min(Math.max(...limits), wall[cross]));
    return polygonReception(outline, wall, { ...wall, [axis]: wall[axis] + sign }, axis === 'x');
  }
  if (terminal) return wall;
  const shape = owner.node.descriptionShape;
  if (shape === 'card') {
    // SVG 2 §9.3.8. The Card path uses a circular arc, while the
    // explicitly rounded rectangular frame uses a quadratic Bézier.
    // https://www.w3.org/TR/SVG2/paths.html#PathDataEllipticalArcCommands
    const offset = wall[cross] - owner[cross];
    const gap = Math.max(0, cardCornerRadius - Math.min(offset, owner[extentOf(cross)] - offset));
    wall[axis] -= sign * (cardCornerRadius - Math.sqrt(cardCornerRadius ** 2 - gap ** 2));
    return wall;
  }
  return shape === 'rectangle' || shape === 'frame'
    ? cornerBoxContact(owner, boxCorners(owner, owner.node.style), port.side, center) : wall;
}

/** An exterior run and a port caption can share the same axis. Clear
 * the measured caption with a short perpendicular lead and rejoin the
 * provider's route at its first point beyond the last intersection. */
function clearBoundaryCaption(route: Point[], port: PlacedPort, owner: PlacedNode, wall: Point): Point[] {
  if (!port.caption) return route;
  const label = expanded(port.caption, 1);
  let crossing = route.length - 1;
  while (crossing > 0 && !segmentCrossesBox(route[crossing - 1]!, route[crossing]!, label)) crossing--;
  if (!crossing) return route;
  const tip = route[0]!;
  const axis = along(port.side), size = extentOf(axis), sign = signOf(port.side);
  const stub = { ...tip, [axis]: tip[axis] + sign * 2 };
  if (segmentCrossesBox(tip, stub, label)) return route;
  // The tangent wall can be inset from the provider's rectangular
  // footprint, as on a stack. Keep the detour outside that wall.
  const body = { x: owner.x, y: owner.y, width: owner.width, height: owner.height };
  if (sign < 0) {
    body[size] -= wall[axis] - body[axis];
    body[axis] = wall[axis];
  } else body[size] = wall[axis] - body[axis];
  const detour = routeOrthogonal(stub, route[crossing]!, [label, body]);
  return detour ? simplifyRoute([tip, ...detour, ...route.slice(crossing + 1)]) : route;
}

function receiveRoute(points: Point[], end: 'from' | 'to', wall: Point, port: PlacedPort, owner: PlacedNode, inward: boolean): void {
  const axis = along(port.side), cross = across(axis), sign = signOf(port.side);
  const heading = inward ? -sign : sign;
  const tip = inward ? wall : { ...wall, [axis]: wall[axis] + sign * port[extentOf(axis)] };
  const route = end === 'from' ? points : [...points].reverse();
  const joinIndex = route.findIndex((point, index) => index > 0 && (point[axis] - tip[axis]) * heading > 0.01);
  const join = route[joinIndex < 0 ? 1 : joinIndex]!;
  let approach: Point[];
  if (joinIndex >= 0) {
    const middle = (tip[axis] + join[axis]) / 2;
    approach = [{ ...tip, [axis]: middle }, { ...join, [axis]: middle }];
  } else {
    const ownerWall = owner[axis] + (sign > 0 ? owner[extentOf(axis)] : 0);
    const stub = { ...tip, [axis]: inward ? tip[axis] + heading * 4 : ownerWall + sign * (port[extentOf(axis)] + 4) };
    // Unranked routes may arrive along a neighboring face. Step beyond
    // the silhouette before finding a path back to the provider route.
    const detour = !inward && routeOrthogonal(stub, join, [owner]);
    approach = detour ? detour.slice(0, -1) : [stub, { ...stub, [cross]: join[cross] }];
  }
  const fitted = simplifyRoute([tip, ...approach, ...route.slice(Math.max(1, joinIndex))]);
  const clear = inward ? fitted : clearBoundaryCaption(fitted, port, owner, wall);
  points.splice(0, points.length, ...(end === 'from' ? clear : clear.reverse()));
}

/** PlantUML Deployment, “Port [port, portIn, portOut]”, shows squares
 * outside the drawn container. Use the outer face for a connection to
 * another container and the inner face for one to a contained element.
 * UML 2.5.1 §11.3.4 covers the separate, formal Port notation.
 * https://plantuml.com/deployment-diagram#76402ab93d6541bf
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function fitBoundaryPorts(layout: GraphLayout, terminal: boolean): void {
  const placed = new Map<string, { owner: PlacedNode; port: PlacedPort; wall: Point }>();
  for (const owner of layout.nodes) {
    const boundaries = owner.ports.filter(port => port.notation === 'boundary');
    if (!boundaries.length) continue;
    const outline = boundaryOutline(owner);
    for (const port of boundaries) {
      const wall = reception(owner, port, outline, terminal);
      const axis = along(port.side), cross = across(axis);
      const bounds = { ...wall, [cross]: wall[cross] - port[extentOf(cross)] / 2,
        [axis]: wall[axis] - (signOf(port.side) < 0 ? port[extentOf(axis)] : 0) };
      if (port.caption) {
        port.caption.x += bounds.x - port.x;
        port.caption.y += bounds.y - port.y;
      }
      Object.assign(port, bounds);
      placed.set(`${owner.node.id}.${port.id}`, { owner, port, wall });
    }
  }
  if (!placed.size) return;
  const parents = boundaryParentIndex(layout.nodes.map(({ node }) => node));
  for (const route of layout.edges) {
    const { edge, points } = route;
    if (points.length < 2) continue;
    let captionOwner: PlacedNode | undefined;
    for (const end of ['from', 'to'] as const) {
      const anchor = placed.get(edge[end]);
      if (!anchor) continue;
      const inward = insideBoundaryOwner(parents, edge[end === 'from' ? 'to' : 'from'], anchor.owner.node.id);
      receiveRoute(points, end, anchor.wall, anchor.port, anchor.owner, inward);
      if (inward) captionOwner = anchor.owner;
    }
    if (captionOwner && route.labels.length)
      fitBoundaryCaption(route, captionOwner, layout.nodes.filter(node => node.node.parent === captionOwner.node.id));
  }
}
