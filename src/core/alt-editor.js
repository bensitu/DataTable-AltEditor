import { clearFieldErrors, feedbackMethods } from '../dialog/field-feedback.js';
import { $ } from './dependencies.js';
import { defaults, normalizeOptions } from './options.js';
import { normalizeColumns } from './columns.js';
import { normalizeFields } from '../data/form-fields.js';
import { emit } from './events.js';
import { readPath, writePath } from '../data/path.js';
import { resolveRow } from '../data/row-data.js';
import { cancelPersistence } from '../data/persistence.js';
import { methods as dialogs } from '../dialog/dialog.js';
import { methods as formData } from '../dialog/form-data.js';
import { methods as dialogForms } from '../dialog/dialog-form.js';
import { methods as fields } from '../dialog/field-renderer.js';
import { methods as plugins } from '../dialog/plugins.js';
import { methods as submission } from '../dialog/submission.js';
import { methods as uniqueValidation } from '../dialog/unique-validation.js';
import { InlineEditor } from '../inline/inline-editor.js';
import { bindToolbar, restoreToolbar, selectionListener } from './toolbar.js';
let instance = 0;
export function createAltEditor(DataTable) {
  /** Row-oriented dialog and cell editor for a DataTables instance.
   * @class
   * @param {DataTable.Api} dt Table API.
   * @param {Object} [options] Editor configuration.
   */
  function AltEditor(dt, options) {
    const api = new DataTable.Api(dt);
    const table = api.table().node();
    if (!table) throw new TypeError('AltEditor requires a DataTables table');
    if (table.altEditor && !table.altEditor._destroyed) return table.altEditor;
    if (!DataTable.versionCheck('2.1') || DataTable.versionCheck('3'))
      throw new Error('AltEditor requires DataTables >=2.1.0 <3');
    this.c = normalizeOptions(
      DataTable.defaults.altEditor,
      api.init(),
      options
    );
    const id = instance++;
    this._instanceId = 'altEditor' + id;
    this.s = {
      dt: api,
      namespace: '.' + this._instanceId,
      modalNamespace: '.altEditorModal' + id,
    };
    this._destroyed = false;
    this._submitting = false;
    this._buttonActions = [];
    [
      'closeModalOnSuccess',
      'encodeFiles',
      'debug',
      'onAddRow',
      'onEditRow',
      'onDeleteRow',
      'onInlineEditRow',
    ].forEach((key) => {
      if (this.c[key] !== undefined) this[key] = this.c[key];
    });
    const language = api.init().language || {};
    this.language = language.altEditor || {};
    this._initLanguage();
    try {
      table.altEditor = this;
      this.selectionListener();
      this._setup();
      bindToolbar(this);
      this._inline = new InlineEditor(this);
      if (!language.altEditor && language.altEditorUrl)
        this._languageRequest = $.ajax({
          url: language.altEditorUrl,
          dataType: 'json',
          timeout: 15000,
          success: (json) => {
            if (!this._destroyed) {
              try {
                this._initLanguage(json);
              } catch (error) {
                emit(this, 'error', { action: 'language', error });
                console.warn(
                  'AltEditor could not apply the translation',
                  error
                );
              }
            }
          },
          error: (_response, status, error) => {
            if (this._destroyed || status === 'abort') return;
            const failure = new Error(String(error || status));
            emit(this, 'error', { action: 'language', error: failure });
            console.warn('AltEditor could not load the translation', failure);
          },
        });
      api.on('destroy' + this.s.namespace, () => this.destroy());
    } catch (error) {
      this.destroy();
      throw error;
    }
  }
  Object.assign(
    AltEditor.prototype,
    dialogs,
    dialogForms,
    fields,
    formData,
    plugins,
    submission,
    uniqueValidation,
    feedbackMethods,
    {
      selectionListener,
      /** @returns {DataTable.Api} The associated table API. */
      api: function () {
        return this.s.dt;
      },
      completeColumnDefs: function () {
        return normalizeColumns(this.api());
      },
      completeFieldDefs: function () {
        const fields = this.c.fields;
        return normalizeFields(
          fields,
          fields == null ? normalizeColumns(this.api()) : undefined
        );
      },
      _getValueByPath: readPath,
      _setValueByPath: writePath,
      _resolveSnapshotRow: function (snapshot) {
        return resolveRow(this.api(), snapshot);
      },
      _selectedRows: function (selector) {
        const api = this.api();
        if (selector !== undefined) {
          try {
            return api.rows(selector);
          } catch (_error) {
            return api.rows(() => false);
          }
        }
        return typeof api.rows().select === 'function'
          ? api.rows({ selected: true })
          : api.rows(() => false);
      },
      /** @deprecated Use openAddDialog(). */
      _openAddModal: function () {
        return this.openAddDialog();
      },
      /** @deprecated Use openEditDialog(rowSelector). */
      _openEditModal: function (selector) {
        return this.openEditDialog(selector);
      },
      /** @deprecated Use openDeleteDialog(rowSelector). */
      _openDeleteModal: function (selector) {
        return this.openDeleteDialog(selector);
      },
      /** Start editing an eligible DataTables cell selector. @returns {boolean} Whether editing started. */
      startInlineEdit: function (cellSelector) {
        return this._inline.start(cellSelector);
      },
      /** Finish or submit the active cell. @returns {boolean} Whether the edit was accepted. */
      commitInlineEdit: function () {
        return this._inline.commit();
      },
      /** Cancel an unsaved cell. Pending persistence cannot be canceled. @returns {boolean} Whether editing was canceled. */
      cancelInlineEdit: function () {
        return this._inline.cancel();
      },
      /** @returns {boolean} Whether a cell is editing or awaiting persistence. */
      isInlineEditing: function () {
        return !!this._inline.session;
      },
      /** Refresh Ajax data, or redraw client-side data. */
      refresh: function () {
        if (this._destroyed) return;
        const api = this.api();
        const payload = { action: 'refresh', mode: 'dialog' };
        if (!emit(this, 'pre-submit', payload)) return;
        if (this._destroyed) return;
        emit(this, 'submit', payload);
        if (this._destroyed) return;
        const complete = () => {
          if (!this._destroyed) emit(this, 'success', payload);
        };
        if (api.ajax.url()) api.ajax.reload(complete, false);
        else {
          api.draw(false);
          complete();
        }
      },
      /** Dispose editor-owned listeners, integrations, and dialog elements. */
      destroy: function () {
        if (this._destroyed) return;
        this._destroyed = true;
        cancelPersistence(this);
        if (this._cancelValidation) this._cancelValidation();
        if (this._inline) this._inline.destroy();
        this._dialogOpen = false;
        this._abortFileReads();
        this._dialogShown = false;
        this._opening = false;
        this._closing = false;
        this._dialogContext = null;
        this._editSnapshot = null;
        this._deleteSnapshot = null;
        restoreToolbar(this);
        if (this._languageRequest) this._languageRequest.abort();
        clearFieldErrors(this);
        this._cleanupPlugins();
        const modal = $(this.modal_selector);
        modal.off(this.s.namespace);
        this._removeModalEvents(modal);
        const disposal =
          this._adapter && modal.length && this._adapter.dispose(modal[0]);
        if (disposal) {
          modal.on('submit', (event) => event.preventDefault());
          modal.find(':input').prop('disabled', true);
          disposal.then(() => modal.remove());
        } else modal.remove();
        if (this._message) this._message.remove();
        this.api().off(this.s.namespace);
        delete this.api().table().node().altEditor;
        emit(this, 'destroy', {});
      },
      _destroy: function () {
        this.destroy();
      },
    }
  );
  Object.defineProperties(AltEditor.prototype, {
    random_id: {
      get() {
        return this._instanceId;
      },
      set(value) {
        this._instanceId = value;
      },
      configurable: true,
    },
    columnDefs: {
      get() {
        return this._dialogFieldDefinitions;
      },
      set(value) {
        this._dialogFieldDefinitions = value;
      },
      configurable: true,
    },
  });
  AltEditor.version = '4.3.1';
  AltEditor.defaults = defaults;
  AltEditor.classes = { btn: 'btn' };
  return AltEditor;
}
