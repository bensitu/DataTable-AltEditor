import { validateFields } from '../data/validation.js';
import { $ } from '../core/dependencies.js';
import { emit } from '../core/events.js';
import {
  cloneRow,
  mergeRowChanges,
  resolveRow,
  RowConflictError,
  sameRowValue,
} from '../data/row-data.js';
import {
  acceptEditedRow,
  acceptPersistedRow,
  invokePersistence,
  parsePersistedRow,
} from '../data/persistence.js';
import { showFieldErrors, clearFieldErrors } from './field-feedback.js';
import { withValues } from '../data/path.js';
import { transformField } from '../data/form-fields.js';
import { normalizeError } from '../data/errors.js';
import { fieldControls } from './field-elements.js';

/** @callback PersistenceCallback
 * @param {Object} editor AltEditor instance.
 * @param {Object|Array} rowData Submitted values; deletion receives an array of rows.
 * @param {Function} success Accept an optional persisted row.
 * @param {Function} error Reject with an error.
 * @param {Object|Array} [originalRowData] Original row for editing.
 */
export const methods = {
  _errorCallback: function (response) {
    showFieldErrors(this, response);
    this._setDialogSubmitting(false);
  },
  _normalizeResponseData: parsePersistedRow,
  _addRowData: function () {
    return this._submitDialog('add');
  },
  _editRowData: function () {
    return this._submitDialog('edit');
  },
  _deleteRow: function () {
    return this._submitDialog('delete');
  },
  _submitDialog: function (action) {
    if (
      !this._dialogOpen ||
      this._closing ||
      this._destroyed ||
      this._submitting ||
      this._completed
    )
      return;
    const editor = this;
    const snapshot =
      action === 'edit'
        ? this._editSnapshot
        : action === 'delete'
          ? this._deleteSnapshot
          : null;
    const token = this._dialogToken;
    const active = () => !editor._destroyed && token === editor._dialogToken;
    const payload = {
      action,
      mode: 'dialog',
      row: action === 'edit' && snapshot ? cloneRow(snapshot.base) : undefined,
      rows: snapshot && snapshot.rows,
    };
    const fail = (error, persisted = false) => {
      if (active()) {
        editor._errorCallback(error);
        if (error && error.name === 'TimeoutError') editor._focusFirstInput();
        if (persisted) {
          payload.persisted = true;
          editor._completed = true;
          $(editor.modal_selector)
            .find('[type="submit"]')
            .prop('disabled', true);
          editor._showErrorMessage(
            error.message + ' ' + editor.language.error.reconcile
          );
        }
        emit(editor, 'error', Object.assign({}, payload, { error }));
      }
    };
    if (action !== 'add' && !snapshot) {
      fail(new Error(this.language.error.targetUnavailable));
      return;
    }
    const initialControls =
      action === 'edit' ? new Map(snapshot.controls) : null;
    clearFieldErrors(this);
    const form = $(this.modal_selector).find('form');
    if (!active()) return;
    const fieldDefinitions =
      action === 'delete' ? [] : editor._dialogFieldDefinitions;
    const fieldNames = new Set();
    let validators = [];
    let collection;
    try {
      this._setDialogSubmitting(true);
      if (action === 'delete')
        collection = Promise.resolve(snapshot.rows.slice());
      else {
        const nativeErrors = Object.create(null);
        editor._validateFormData(form, nativeErrors);
        if (!active()) return;
        if (Object.keys(nativeErrors).length)
          throw Object.assign(new Error(), { fieldErrors: nativeErrors });
        const controlsByName = new Map();
        const controls = fieldControls(form);
        controls.each(function () {
          const name = this.name || this.id;
          if (name && !controlsByName.has(name)) controlsByName.set(name, this);
          if (
            !this.disabled &&
            this.name &&
            (this.type !== 'radio' || this.checked) &&
            (this.type !== 'file' || this.files.length)
          )
            fieldNames.add(this.name);
        });
        validators = fieldDefinitions.filter((field) => {
          if (
            typeof field.editorValidate !== 'function' ||
            field.readonly ||
            field.visible === false ||
            field.editable === false ||
            !fieldNames.has(String(field.name))
          )
            return false;
          const control = controlsByName.get(String(field.name));
          return (
            control &&
            !control.disabled &&
            !control.readOnly &&
            control.type !== 'hidden'
          );
        });
        collection = this._collectFormData(form, controls);
      }
    } catch (error) {
      fail(error);
      return;
    }
    return collection
      .then((values) => {
        if (!active()) return;
        const fields = validators.map((field) => ({
          name: field.name,
          validate: field.editorValidate,
          value: editor._getValueByPath(values, field.name),
        }));
        const validation = validateFields(
          fields,
          editor,
          values,
          snapshot && snapshot.base,
          action,
          active
        );
        return Promise.resolve(validation).then((error) => {
          if (error) throw error;
          if (action !== 'delete' && active()) {
            const updates = [];
            fieldDefinitions.forEach((field) => {
              if (!active() || !fieldNames.has(String(field.name))) return;
              const name = String(field.name);
              const controlValue = editor._getValueByPath(values, name);
              try {
                let converted = transformField(
                  field,
                  'setValue',
                  controlValue,
                  editor,
                  action,
                  snapshot && snapshot.base,
                  values
                );
                if (
                  initialControls &&
                  initialControls.has(name) &&
                  sameRowValue(initialControls.get(name), controlValue)
                ) {
                  converted = cloneRow(
                    editor._getValueByPath(snapshot.base, name)
                  );
                }
                if (!Object.is(converted, controlValue))
                  updates.push([name, converted]);
              } catch (error) {
                throw Object.assign(new Error(), {
                  fieldErrors: {
                    [field.name]:
                      normalizeError(error, editor.language.error).message ||
                      editor.language.error.validation,
                  },
                });
              }
            });
            return withValues(values, updates);
          }
          return values;
        });
      })
      .then((values) => {
        if (!active()) return;
        payload.values = values;
        if (!emit(editor, 'pre-submit', payload)) {
          editor._setDialogSubmitting(false);
          return;
        }
        if (!active()) return;
        if (
          action === 'delete' &&
          snapshot.targets.some((target) => !resolveRow(editor.api(), target))
        )
          throw new Error(editor.language.error.targetUnavailable);
        if (action === 'edit') {
          payload.changedFields = Array.from(fieldNames).filter(
            (name) =>
              !sameRowValue(
                editor._getValueByPath(snapshot.base, name),
                editor._getValueByPath(values, name)
              )
          );
        }
        const candidate =
          action === 'edit'
            ? withValues(
                snapshot.base,
                payload.changedFields.map((name) => [
                  name,
                  editor._getValueByPath(values, name),
                ])
              )
            : values;
        if (action === 'edit') {
          const row = resolveRow(editor.api(), snapshot);
          if (!row) throw new Error(editor.language.error.targetUnavailable);
          const merged = mergeRowChanges(
            snapshot.base,
            candidate,
            row.data(),
            editor.language.error.editConflict
          );
          // A full-form callback must also see changes already present at submission.
          values = withValues(
            values,
            Array.from(fieldNames, (name) => [
              name,
              cloneRow(editor._getValueByPath(merged, name)),
            ])
          );
          payload.values = values;
        }
        emit(editor, 'submit', payload);
        if (!active()) return;
        const callback =
          editor[
            action === 'add'
              ? 'onAddRow'
              : action === 'edit'
                ? 'onEditRow'
                : 'onDeleteRow'
          ];
        invokePersistence(
          callback,
          editor,
          values,
          action === 'edit'
            ? [
                cloneRow(snapshot.base),
                { changedFields: payload.changedFields.slice() },
              ]
            : [],
          (response) => {
            if (!active()) return;
            try {
              const api = editor.api();
              if (action === 'delete') {
                const rows = snapshot.targets.map((target) =>
                  resolveRow(api, target)
                );
                if (rows.some((row) => !row))
                  throw new RowConflictError(
                    editor.language.error.targetUnavailable
                  );
                api.rows(rows.map((row) => row.index())).remove();
              } else if (action === 'add') {
                api.row.add(
                  acceptPersistedRow(
                    response,
                    candidate,
                    editor.language.error.invalidResponse
                  )
                );
              } else {
                const row = resolveRow(api, snapshot);
                if (!row)
                  throw new RowConflictError(
                    editor.language.error.targetUnavailable
                  );
                row.data(
                  acceptEditedRow(
                    response === values ? undefined : response,
                    snapshot.base,
                    candidate,
                    row.data(),
                    editor.language.error
                  )
                );
              }
              api.draw(false);
              if (!active()) return;
              editor._completed = true;
              editor._setDialogSubmitting(false);
              emit(editor, 'success', payload);
              if (active()) editor._completeSuccessfulSubmit();
            } catch (error) {
              fail(error, !!callback && error instanceof RowConflictError);
            }
          },
          fail
        );
      })
      .catch(fail);
  },
};
