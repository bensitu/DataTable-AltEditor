import { isPlainObject } from '../data/objects.js';

export function mergeOptions() {
  const result = {};
  Array.prototype.slice.call(arguments).forEach((source) => {
    if (!isPlainObject(source)) return;
    Object.keys(source).forEach((key) => {
      if (['__proto__', 'prototype', 'constructor'].indexOf(key) !== -1)
        throw new Error('Unsafe option key: ' + key);
      const value = source[key];
      result[key] = Array.isArray(value)
        ? value.slice()
        : isPlainObject(value)
          ? mergeOptions(result[key], value)
          : value;
    });
  });
  return result;
}

/** @typedef {Object} EditorOptions
 * @property {boolean} [closeModalOnSuccess=true] Close dialogs after successful persistence.
 * @property {boolean} [encodeFiles=true] Read uploaded files as data URLs.
 * @property {boolean} [debug=false] Enable diagnostic messages.
 * @property {number} [validationTimeout=30000] Deadline for asynchronous field validation in milliseconds.
 * @property {number} [persistenceTimeout=0] Milliseconds to wait for a persistence callback.
 * @property {Object|boolean} [inlineEdit] Cell editing configuration.
 */
export const defaults = {
  fields: null,
  closeModalOnSuccess: true,
  encodeFiles: true,
  debug: false,
  persistenceTimeout: 0,
  validationTimeout: 30000,
  dialog: {
    framework: 'auto',
    templates: { add: null, edit: null },
    deleteDetails: false,
  },
  inlineEdit: {
    enabled: false,
    submitOnBlur: false,
    selectText: true,
    tabNavigation: true,
    persistUnchanged: false,
  },
};

export function normalizeOptions(base, init, supplied) {
  const root = {};
  [
    'closeModalOnSuccess',
    'encodeFiles',
    'debug',
    'onAddRow',
    'onEditRow',
    'onDeleteRow',
    'onInlineEditRow',
  ].forEach((key) => {
    if (init[key] !== undefined) root[key] = init[key];
  });
  const options = mergeOptions(defaults, base, root, init.altEditor, supplied);
  options.inlineEdit = mergeOptions(
    defaults.inlineEdit,
    options.inlineEdit === true ? { enabled: true } : options.inlineEdit
  );
  if (
    !isPlainObject(options.dialog) ||
    !['auto', 'bootstrap', 'foundation', 'native'].includes(
      options.dialog.framework
    )
  )
    throw new TypeError(
      'Dialog framework must be auto, bootstrap, foundation, or native'
    );
  if (!isPlainObject(options.dialog.templates))
    throw new TypeError('Dialog templates must be an object');
  if (options.fields != null && !Array.isArray(options.fields))
    throw new TypeError('Form fields must be an array');
  if (
    !Number.isInteger(options.persistenceTimeout) ||
    options.persistenceTimeout < 0 ||
    options.persistenceTimeout > 2147483647
  )
    throw new TypeError(
      'Persistence timeout must be an integer between 0 and 2147483647'
    );
  if (
    !Number.isInteger(options.validationTimeout) ||
    options.validationTimeout < 1 ||
    options.validationTimeout > 2147483647
  )
    throw new TypeError(
      'Validation timeout must be an integer between 1 and 2147483647'
    );
  return options;
}
