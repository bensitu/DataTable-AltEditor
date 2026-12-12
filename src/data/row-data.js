import { isPlainObject } from './objects.js';

function rowIdentifier(row) {
  const id = row.id();
  // DataTables stringifies missing IDs. Require a matching DOM ID for ambiguous strings.
  if (id === 'undefined' || id === 'null') {
    const node = row.node();
    if (!node || node.id !== id) return undefined;
  }
  return id;
}

export function snapshotRow(row) {
  return {
    rowId: rowIdentifier(row),
    rowIndex: row.index(),
    rowNode: row.node(),
    originalData: row.data(),
  };
}

export function resolveRow(api, snapshot) {
  if (!snapshot) return null;
  const { rowId, originalData } = snapshot;
  if (rowId !== undefined && rowId !== '') {
    try {
      const byId = api.row('#' + rowId);
      // row().data() can leave an old ID lookup pointing at the replacement record.
      if (byId.any() && rowIdentifier(byId) === rowId) return byId;
    } catch (_error) {
      // A missing identifier can reach DataTables' CSS selector fallback.
    }
  }
  const matchesOriginal = (row) =>
    row.any() && row.data() === originalData && rowIdentifier(row) === rowId;
  if (
    snapshot.rowNode &&
    snapshot.rowNode.isConnected &&
    snapshot.rowNode.closest('table') === api.table().node()
  ) {
    const byNode = api.row(snapshot.rowNode);
    if (matchesOriginal(byNode)) return byNode;
  }
  const byIndex = api.row(snapshot.rowIndex);
  return matchesOriginal(byIndex) ? byIndex : null;
}

export function cloneRow(value, seen) {
  if (!value || typeof value !== 'object') return value;
  if (value instanceof Date) return new Date(value.getTime());
  const prototype = Object.getPrototypeOf(value);
  if (
    !Array.isArray(value) &&
    prototype !== Object.prototype &&
    prototype !== null
  )
    return value;
  seen = seen || new Map();
  if (seen.has(value)) return seen.get(value);
  const result = Array.isArray(value) ? new Array(value.length) : {};
  seen.set(value, result);
  Object.keys(value).forEach((key) => {
    Object.defineProperty(result, key, {
      value: cloneRow(value[key], seen),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  });
  return result;
}

/** Compare stored row values, including sparse arrays and cyclic plain data. */
export function sameRowValue(left, right, pairs = new Map()) {
  if (Object.is(left, right)) return true;
  if (left instanceof Date && right instanceof Date)
    return Object.is(left.getTime(), right.getTime());
  if (Array.isArray(left)) {
    if (!Array.isArray(right) || left.length !== right.length) return false;
  } else if (!isPlainObject(left) || !isPlainObject(right)) return false;
  if (pairs.has(left)) return pairs.get(left) === right;
  pairs.set(left, right);
  const keys = Object.keys(left);
  const equal =
    keys.length === Object.keys(right).length &&
    keys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(right, key) &&
        sameRowValue(left[key], right[key], pairs)
    );
  pairs.delete(left);
  return equal;
}

export class RowConflictError extends Error {}

const absent = Symbol('absent');
const ownValue = (row, key) =>
  Object.prototype.hasOwnProperty.call(row, key) ? row[key] : absent;

/** Apply only local changes to the current row; overlapping changes require reconciliation. */
export function mergeRowChanges(
  base,
  edited,
  current,
  message,
  visiting = new Set()
) {
  if (sameRowValue(base, edited) || sameRowValue(edited, current))
    return current;
  if (sameRowValue(base, current)) return edited;
  const arrays =
    visiting.size === 0 &&
    Array.isArray(base) &&
    Array.isArray(edited) &&
    Array.isArray(current);
  if (
    visiting.has(base) ||
    !(arrays
      ? base.length === edited.length && base.length === current.length
      : isPlainObject(base) && isPlainObject(edited) && isPlainObject(current))
  )
    throw new RowConflictError(message);
  visiting.add(base);
  const result = arrays ? new Array(current.length) : {};
  for (const key of new Set([
    ...Object.keys(current),
    ...Object.keys(base),
    ...Object.keys(edited),
  ])) {
    const value = mergeRowChanges(
      ownValue(base, key),
      ownValue(edited, key),
      ownValue(current, key),
      message,
      visiting
    );
    if (value !== absent)
      Object.defineProperty(result, key, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
  }
  visiting.delete(base);
  return result;
}
