/** A shared unit can belong to two requests when one contains the
 * entire other request. A partial overlap cannot form a hierarchy. */
export function partiallyOverlap(left: ReadonlySet<string>, right: ReadonlySet<string>): boolean {
  const [smaller, larger] = left.size <= right.size ? [left, right] : [right, left];
  let shared = false;
  let separate = false;
  for (const member of smaller) {
    if (larger.has(member)) shared = true;
    else separate = true;
    if (shared && separate) return true;
  }
  return false;
}
