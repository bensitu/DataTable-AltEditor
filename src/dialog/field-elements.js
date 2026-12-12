import { $ } from '../core/dependencies.js';

// Disabled display columns can share a path with a writable control.
export const fieldByControl = new WeakMap();

export function fieldControls(container) {
  return $(container).find('input, select, textarea');
}

export function indexFieldControls(container) {
  const controls = new Map();
  fieldControls(container).each(function () {
    const key = fieldByControl.get(this) || this.name || this.id;
    if (!key) return;
    const matching = controls.get(key);
    if (matching) matching.push(this);
    else controls.set(key, [this]);
  });
  return (field) => controls.get(field) || controls.get(String(field.name));
}

export function fieldElement(container, name) {
  const fieldName = String(name);
  return fieldControls(container).filter(function () {
    return (this.name || this.id) === fieldName;
  });
}
