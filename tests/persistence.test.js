import $ from 'jquery';
import DataTable from 'datatables.net';
import '../src/index.js';
import { invokePersistence as invoke } from '../src/data/persistence.js';
import { afterEach, expect, test, vi } from 'vitest';

const tables = [];
function create(options = {}) {
  const node = document.createElement('table');
  document.body.appendChild(node);
  const table = new DataTable(node, {
    data: [
      { id: 'a', name: 'Alice' },
      { id: 'b', name: 'Bob' },
    ],
    rowId: 'id',
    columns: [{ data: 'name', title: 'Name' }],
    altEditor: { inlineEdit: true },
    ...options,
  });
  tables.push(table);
  const editor = table.altEditor();
  editor.internalOpenDialog = (_selector, fill) => fill();
  editor.internalCloseDialog = () => editor._handleDialogClosed();
  return { editor, table };
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
afterEach(() => {
  vi.useRealTimers();
  tables.splice(0).forEach((table) => table.destroy());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

test.each(['dialog', 'inline'])(
  'recovers from a persistence timeout in %s editing',
  async (mode) => {
    let complete;
    const save = vi.fn((_editor, _values, accept) => {
      complete = accept;
    });
    const { editor, table } = create({
      altEditor: { inlineEdit: true, persistenceTimeout: 100 },
      onEditRow: save,
    });
    vi.useFakeTimers();
    if (mode === 'dialog') {
      editor.openEditDialog(0);
      $(editor.modal_selector).find('[name="name"]').val('Ann');
      await editor._editRowData();
    } else {
      editor.startInlineEdit({ row: 0, column: 0 });
      document.querySelector('.alteditor-inline-control').value = 'Ann';
      editor.commitInlineEdit();
    }
    await vi.advanceTimersByTimeAsync(100);
    complete({ id: 'a', name: 'Late response' });
    expect(table.row(0).data().name).toBe('Alice');
    expect(document.body.textContent).toContain(
      editor.language.error.persistenceTimeout
    );
    editor.onEditRow = (_editor, values, accept) => accept();
    if (mode === 'dialog') await editor._editRowData();
    else editor.commitInlineEdit();
    expect(table.row(0).data().name).toBe('Ann');
  }
);

test('accepts only the first callback or thenable settlement and handles throwing then access', async () => {
  for (const outcome of ['success', 'error']) {
    const success = vi.fn(),
      error = vi.fn();
    invoke(
      (_editor, row, accept, reject) => {
        (outcome === 'success' ? accept : reject)('first');
        accept('duplicate');
        return Promise.reject('late');
      },
      {},
      {},
      [],
      success,
      error
    );
    await flush();
    expect(
      outcome === 'success' ? success : error
    ).toHaveBeenCalledExactlyOnceWith('first');
    expect(outcome === 'success' ? error : success).not.toHaveBeenCalled();
  }
  const success = vi.fn(),
    error = vi.fn();
  invoke(
    () => ({
      get then() {
        throw new Error('Cannot subscribe');
      },
    }),
    {},
    {},
    [],
    success,
    error
  );
  expect(error.mock.calls[0][0].message).toBe('Cannot subscribe');
  invoke(
    () => ({
      then(resolve, reject) {
        resolve('row');
        reject('late');
        throw new Error('late');
      },
    }),
    {},
    {},
    [],
    success,
    error
  );
  expect(success).toHaveBeenCalledExactlyOnceWith('row');
  expect(error).toHaveBeenCalledTimes(1);
  invoke(() => ({ name: 'ordinary return' }), {}, {}, [], success, error);
  expect(success).toHaveBeenCalledTimes(1);
});

test('async add, edit and delete preserve success defaults and apply returned server data once', async () => {
  const { editor, table } = create({
    onAddRow: async (_editor, values) => ({ ...values, id: 'c' }),
    onEditRow: async () => undefined,
    onDeleteRow: async () => undefined,
  });
  const success = vi.fn(),
    draw = vi.fn();
  table.on('alteditor-success.dt', success).on('draw.dt', draw);
  editor.openAddDialog();
  $(editor.modal_selector).find('[name="name"]').val('Carol');
  await editor._addRowData();
  await flush();
  expect(table.row('#c').data().name).toBe('Carol');
  editor.openEditDialog('#c');
  $(editor.modal_selector).find('[name="name"]').val('Caroline');
  await editor._editRowData();
  await flush();
  expect(table.row('#c').data()).toEqual({ id: 'c', name: 'Caroline' });
  editor.openDeleteDialog('#c');
  await editor._deleteRow();
  await flush();
  expect(table.row('#c').any()).toBe(false);
  expect(success).toHaveBeenCalledTimes(3);
  expect(draw).toHaveBeenCalledTimes(3);
});

test.each(['close', 'destroy', 'remove'])(
  'suppresses pending edit results after %s',
  async (action) => {
    let resolve;
    const save = vi.fn(
      () =>
        new Promise((accept) => {
          resolve = accept;
        })
    );
    const { editor, table } = create({ onEditRow: save });
    const success = vi.fn();
    table.on('alteditor-success.dt', success);
    editor.openEditDialog(0);
    await editor._editRowData();
    editor._editRowData();
    expect(save).toHaveBeenCalledTimes(1);
    if (action === 'close') {
      editor._handleDialogClosed();
      editor.openEditDialog(1);
    }
    if (action === 'destroy') editor.destroy();
    if (action === 'remove') table.row(0).remove().draw();
    resolve({ id: 'a', name: 'Late' });
    await flush();
    expect(table.row('#b').data().name).toBe('Bob');
    expect(success).not.toHaveBeenCalled();
    if (action === 'close')
      expect($(editor.modal_selector).find('[name="name"]').val()).toBe('Bob');
  }
);

test('Promise rejection wins against delayed success and allows inline correction', async () => {
  let late;
  const { editor, table } = create({
    onInlineEditRow: (_editor, _row, success) => {
      late = success;
      return Promise.reject(new Error('Try another name'));
    },
  });
  editor.startInlineEdit({ row: 0, column: 0 });
  const control = document.querySelector('.alteditor-inline-control');
  control.value = 'Ann';
  editor.commitInlineEdit();
  await flush();
  late({ id: 'a', name: 'Late' });
  expect(table.row(0).data().name).toBe('Alice');
  expect(control.disabled).toBe(false);
  expect(document.querySelector('.alteditor-inline-error').textContent).toBe(
    'Try another name'
  );
  editor.onInlineEditRow = async () => undefined;
  editor.commitInlineEdit();
  await flush();
  expect(table.row(0).data().name).toBe('Ann');
});

test('a resolved Promise wins against a later callback and a missing delete target is retained', async () => {
  let late;
  const accept = vi.fn(),
    reject = vi.fn();
  invoke(
    (_editor, _row, success) => {
      late = success;
      return Promise.resolve('first');
    },
    {},
    {},
    [],
    accept,
    reject
  );
  await flush();
  late('late');
  expect(accept).toHaveBeenCalledExactlyOnceWith('first');
  expect(reject).not.toHaveBeenCalled();
  let complete;
  const { editor, table } = create({
    onDeleteRow: () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  });
  const success = vi.fn();
  table.on('alteditor-success.dt', success);
  editor.openDeleteDialog(0);
  await editor._deleteRow();
  table.row(0).remove().draw();
  complete();
  await flush();
  expect(table.row('#b').data().name).toBe('Bob');
  expect(success).not.toHaveBeenCalled();
  expect(editor._submitting).toBe(false);
});

test.each(['dialog', 'inline'])(
  'merges only edited fields and reports post-save conflicts in %s mode',
  async (mode) => {
    let finish;
    const save = vi.fn((_editor, _values, accept) => {
      finish = accept;
    });
    const { table, editor } = create({
      data: [{ id: 'a', name: 'Alice', extra: 1 }],
      onEditRow: save,
      columns: [
        { data: 'name', title: 'Name' },
        { data: 'extra', title: 'Extra', type: 'number' },
      ],
    });
    const error = vi.fn();
    table.on(
      mode === 'dialog' ? 'alteditor-error.dt' : 'alteditor-inline-error.dt',
      error
    );
    async function submit(value) {
      if (mode === 'dialog') {
        editor.openEditDialog('#a');
        $(editor.modal_selector).find('[name=name]').val(value);
        await editor._editRowData();
      } else {
        editor.startInlineEdit({ row: 0, column: 0 });
        document.querySelector('.alteditor-inline-control').value = value;
        editor.commitInlineEdit();
      }
    }
    await submit('Ann');
    table.row('#a').data({ id: 'a', name: 'Alice', extra: 2 }).draw(false);
    finish();
    expect(table.row('#a').data()).toEqual({ id: 'a', name: 'Ann', extra: 2 });
    await submit('Ana');
    table
      .row('#a')
      .data({ id: 'a', name: 'Another writer', extra: 3 })
      .draw(false);
    finish();
    expect(table.row('#a').data().name).toBe('Another writer');
    expect(error.mock.calls[0][1]).toMatchObject({ persisted: true });
    expect(document.body.textContent).toContain(
      editor.language.error.reconcile
    );
    if (mode === 'dialog') {
      await editor._editRowData();
      expect(save).toHaveBeenCalledTimes(2);
      expect(
        $(editor.modal_selector).find('.altEditor-close').prop('disabled')
      ).toBe(false);
    } else expect(editor.isInlineEditing()).toBe(false);
  }
);

test.each(['dialog', 'inline', 'delete'])(
  'rejects a late %s result if the row index now belongs to another ID',
  async (mode) => {
    let finish;
    const save = (_editor, _values, accept) => {
      finish = accept;
    };
    const { editor, table } = create({ onEditRow: save, onDeleteRow: save });
    const failure = vi.fn();
    table.on('alteditor-error.dt alteditor-inline-error.dt', failure);
    if (mode === 'delete') {
      editor.openDeleteDialog(0);
      await editor._deleteRow();
    } else if (mode === 'dialog') {
      editor.openEditDialog(0);
      await editor._editRowData();
    } else {
      editor.startInlineEdit({ row: 0, column: 0 });
      document.querySelector('.alteditor-inline-control').value = 'Edited';
      editor.commitInlineEdit();
    }
    table.row(0).data({ id: 'new', name: 'Replacement' }).draw(false);
    finish({ id: 'a', name: 'Late reply' });
    expect(table.rows().count()).toBe(2);
    expect(table.row(0).data()).toEqual({ id: 'new', name: 'Replacement' });
    expect(failure.mock.calls[0][1]).toMatchObject({ persisted: true });
  }
);

test('distinguishes a missing ID from a literal ID after reloading rows', async () => {
  const { editor, table } = create({
    data: [{ name: 'No ID' }, { id: 'undefined', name: 'Literal ID' }],
  });
  editor.openEditDialog(0);
  expect($(editor.modal_selector).find('[name=name]').val()).toBe('No ID');
  editor.openEditDialog(1);
  $(editor.modal_selector).find('[name=name]').val('Edited');
  table
    .clear()
    .rows.add([{ id: 'undefined', name: 'Literal ID' }])
    .draw();
  await editor._editRowData();
  expect(table.row(0).data().name).toBe('Edited');
});

test('does not send a delete after an in-place ID change', async () => {
  const remove = vi.fn();
  const { editor, table } = create({ onDeleteRow: remove });
  editor.openDeleteDialog([0, 1]);
  table.row(1).data().id = 'replacement';
  await editor._deleteRow();
  expect(remove).not.toHaveBeenCalled();
  expect(table.rows().count()).toBe(2);
});

test('isolates the captured delete rows from failed requests and retries', async () => {
  const attempts = [];
  const { editor, table } = create({
    data: [{ id: 'a', name: 'Alice', profile: { version: 1 } }],
    onDeleteRow(_editor, rows, _accept, reject) {
      attempts.push(rows[0].profile.version);
      rows[0].profile.version = 99;
      reject('Retry');
    },
  });
  editor.openDeleteDialog(0);
  table.row(0).data().profile.version = 2;
  await editor._deleteRow();
  await editor._deleteRow();
  expect(attempts).toEqual([1, 1]);
  expect(table.row(0).data().profile.version).toBe(2);
});

test('an edit sees a refreshed untouched field before dispatch and rejects an in-place conflict', async () => {
  const save = vi.fn((_editor, _values, accept) => accept());
  const { editor, table } = create({
    data: [{ id: 'a', name: 'Alice', score: 1 }],
    onEditRow: save,
    columns: [
      { data: 'name', title: 'Name' },
      { data: 'score', title: 'Score', type: 'number' },
    ],
  });
  editor.openEditDialog(0);
  table.row(0).data().score = 2;
  $(editor.modal_selector).find('[name=name]').val('Ann');
  await editor._editRowData();
  expect(save.mock.calls[0][1]).toEqual({ name: 'Ann', score: 2 });
  expect(save.mock.calls[0][5].changedFields).toEqual(['name']);
  editor.openEditDialog(0);
  table.row(0).data().name = 'Remote';
  $(editor.modal_selector).find('[name=name]').val('Local');
  await editor._editRowData();
  expect(save).toHaveBeenCalledOnce();
  expect(table.row(0).data().name).toBe('Remote');
});

test('keeps inline callback changes on implicit success and accepts a complete server row on explicit success', () => {
  let accept;
  const save = vi.fn((_editor, values, success) => {
    values.name = values.name.trim();
    accept = success;
  });
  const { editor, table } = create({ onEditRow: save });
  editor.startInlineEdit({ row: 0, column: 0 });
  document.querySelector('.alteditor-inline-control').value = ' Ann ';
  editor.commitInlineEdit();
  table.row('#a').data({ id: 'a', name: 'Alice', score: 2 }).draw(false);
  accept();
  expect(table.row('#a').data()).toEqual({ id: 'a', name: 'Ann', score: 2 });
  editor.startInlineEdit({ row: 0, column: 0 });
  document.querySelector('.alteditor-inline-control').value = 'Anna';
  editor.commitInlineEdit();
  table.row('#a').data({ id: 'a', name: 'Remote', score: 3 }).draw(false);
  accept({ id: 'a', name: 'Server', score: 4 });
  expect(table.row('#a').data()).toEqual({ id: 'a', name: 'Server', score: 4 });
});
