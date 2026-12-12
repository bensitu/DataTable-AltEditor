import $ from 'jquery';
import DataTable from 'datatables.net';
import '../src/index.js';
import { afterEach, expect, test, vi } from 'vitest';
import { transformField } from '../src/data/form-fields.js';

const tables = [];
function create(fields, options = {}) {
  const node = document.createElement('table');
  document.body.appendChild(node);
  const table = new DataTable(node, {
    data: [
      {
        id: 'a',
        name: 'Alice',
        roles: [{ id: 1, label: 'Reader' }],
        profile: { score: 2, active: true },
      },
    ],
    rowId: 'id',
    columns: [{ data: 'name', title: 'Name', visible: false }],
    altEditor: { fields },
    closeModalOnSuccess: false,
    ...options,
  });
  tables.push(table);
  const editor = node.altEditor;
  editor.internalOpenDialog = (_selector, fill) => fill();
  return { editor, table, form: () => $(editor.modal_selector).find('form') };
}

afterEach(() => {
  tables.splice(0).forEach((table) => table.destroy());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

test('isolates converter row context without reading unused properties', () => {
  const read = vi.fn(() => ({ active: true }));
  const original = {
    get profile() {
      return read();
    },
  };
  const field = { name: 'name', getValue: (value) => value };
  expect(transformField(field, 'getValue', 'Alice', {}, 'edit', original)).toBe(
    'Alice'
  );
  expect(read).not.toHaveBeenCalled();
  field.getValue = (_value, context) => {
    const row = context.originalRowData;
    row.profile.active = false;
    expect(context.originalRowData).toBe(row);
    return row.profile.active;
  };
  expect(transformField(field, 'getValue', 'Alice', {}, 'edit', original)).toBe(
    false
  );
  expect(read).toHaveBeenCalledOnce();
  expect(original.profile.active).toBe(true);
});

test('edits independent fields with structured read and write conversions', async () => {
  const validate = vi.fn(() => true);
  const save = vi.fn((_editor, _values, success) => success());
  const { editor, table, form } = create(
    [
      {
        name: 'roles',
        title: 'Roles',
        type: 'select',
        multiple: true,
        options: [
          { id: 1, text: 'Reader' },
          { id: 2, text: 'Writer' },
        ],
        getValue: (roles) => roles.map((role) => role.id),
        setValue: (ids, context) => {
          context.originalRowData.profile.active = false;
          return ids.map((id) => ({
            id: Number(id),
            label: id === '1' ? 'Reader' : 'Writer',
          }));
        },
        editorValidate: validate,
      },
      {
        name: 'profile.score',
        title: 'Score',
        type: 'number',
        setValue: Number,
      },
      { name: 'name', title: 'Full name' },
    ],
    { onEditRow: save }
  );
  const original = table.row(0).data();
  editor.openEditDialog(0);
  expect(form().find('select').val()).toEqual(['1']);
  expect(
    form()
      .find('[name="name"]')
      .closest('.altEditor-field')
      .hasClass('nonDisplay')
  ).toBe(false);
  form().find('select').val(['1', '2']);
  form().find('[name="profile.score"]').val('5');
  await editor._editRowData();
  expect(validate.mock.calls[0][0]).toEqual(['1', '2']);
  expect(validate.mock.calls[0][1].values.profile.score).toBe('5');
  expect(save.mock.calls[0][1]).toEqual({
    roles: [
      { id: 1, label: 'Reader' },
      { id: 2, label: 'Writer' },
    ],
    profile: { score: 5 },
    name: 'Alice',
  });
  expect(table.row(0).data().profile).toEqual({ score: 5, active: true });
  expect(table.row(0).data().id).toBe('a');
  expect(original.profile).toEqual({ score: 2, active: true });
  expect(original.roles).toHaveLength(1);
});

test('uses independent add defaults and omits disabled fields from conversions', async () => {
  const disabled = vi.fn();
  const { editor, table } = create([
    { name: 'name', value: 'Carol' },
    { name: 'profile.score', value: 4, getValue: String, setValue: Number },
    { name: 'secret', disabled: true, value: 'private', setValue: disabled },
  ]);
  editor.openAddDialog();
  await editor._addRowData();
  expect(table.rows().data().toArray()).toContainEqual({
    name: 'Carol',
    profile: { score: 4 },
  });
  expect(disabled).not.toHaveBeenCalled();
});

test('reports conversion errors on the field and allows correction', async () => {
  const save = vi.fn((_editor, _values, success) => success());
  const { editor, form } = create(
    [
      {
        name: 'name',
        setValue: (value) => {
          if (value === 'invalid') throw new Error('Choose another name');
          return value.trim();
        },
      },
    ],
    { onEditRow: save }
  );
  editor.openEditDialog(0);
  form().find('input').val('invalid');
  await editor._editRowData();
  expect(save).not.toHaveBeenCalled();
  expect(form().find('input').attr('aria-invalid')).toBe('true');
  expect(form().text()).toContain('Choose another name');
  form().find('input').val(' Ann ').trigger('input');
  await editor._editRowData();
  expect(save.mock.calls[0][1]).toEqual({ name: 'Ann' });
});

test('checks unique independent fields using their read conversion', async () => {
  const { editor, table, form } = create([
    {
      name: 'profile.score',
      unique: true,
      type: 'number',
      getValue: (value) => value * 10,
    },
  ]);
  table.row.add({ id: 'b', name: 'Bob', profile: { score: 3 } });
  editor.openEditDialog(0);
  const input = form().find('input')[0];
  expect(input.value).toBe('20');
  expect(input.checkValidity()).toBe(true);
  input.value = '30';
  await editor._editRowData();
  expect(input.checkValidity()).toBe(false);
  expect(table.row(0).data().profile.score).toBe(2);
});

test('retains column-based configuration and applies explicit conversions', async () => {
  const { editor, table, form } = create(undefined, {
    columns: [
      {
        data: 'profile.score',
        title: 'Score',
        getValue: (value) => value * 10,
        setValue: (value) => Number(value) / 10,
      },
    ],
  });
  editor.openEditDialog(0);
  expect(form().find('input').val()).toBe('20');
  form().find('input').val('50');
  await editor._editRowData();
  expect(table.row(0).data().profile).toEqual({ score: 5, active: true });
});

test('excludes hidden and duplicate display columns from edits and conversions', async () => {
  const ignored = vi.fn(() => 'unexpected');
  const save = vi.fn((_editor, _values, success) => success());
  const { editor, table, form } = create(undefined, {
    columns: [
      { data: 'id', type: 'hidden', editable: false },
      { data: 'name', title: 'Name' },
      { data: 'name', title: 'Display', editable: false, setValue: ignored },
    ],
    onEditRow: save,
  });
  editor.openEditDialog(0);
  form().find('[name=name]').val('Ann');
  await editor._editRowData();
  expect(save.mock.calls[0][1]).toEqual({ name: 'Ann' });
  expect(ignored).not.toHaveBeenCalled();
  expect(table.row(0).data()).toMatchObject({ id: 'a', name: 'Ann' });
});

test('keeps a disabled duplicate independent of the writable field and its validator', async () => {
  const validate = vi.fn(() => 'Choose another name');
  const ignored = vi.fn(() => 'Ignored');
  const save = vi.fn((_editor, _values, success) => success());
  const { editor, form } = create(undefined, {
    columns: [
      {
        data: 'name',
        title: 'Preview',
        disabled: true,
        getValue: (name) => name.toUpperCase(),
        setValue: ignored,
      },
      { data: 'name', title: 'Name', editorValidate: validate },
    ],
    onEditRow: save,
  });
  editor.openEditDialog(0);
  const writable = form().find('input:enabled');
  writable.val('Ann');
  await editor._editRowData();
  expect(save).not.toHaveBeenCalled();
  expect(writable.attr('aria-invalid')).toBe('true');
  expect(form().find('input:disabled').val()).toBe('ALICE');
  validate.mockReturnValue(true);
  await editor._editRowData();
  expect(ignored).not.toHaveBeenCalled();
  expect(save.mock.calls[0][1]).toEqual({ name: 'Ann' });
});

test('rejects overlapping column-derived form paths while allowing display-only duplicates', () => {
  for (const names of [
    ['name', 'name'],
    ['profile', 'profile.score'],
  ]) {
    const { editor } = create(undefined, {
      columns: names.map((data) => ({ data, title: data })),
    });
    expect(editor.openEditDialog(0)).toBe(false);
    expect($(editor.modal_selector).find('form')).toHaveLength(0);
  }
  const { editor, form } = create(undefined, {
    columns: [
      { data: 'name', title: 'Name' },
      { data: 'name', title: 'Display name', editable: false },
    ],
  });
  editor.openEditDialog(0);
  expect(form().find('input')).toHaveLength(1);
});

test.each(
  [
    [{ name: 'name' }, { name: 'name' }],
    [{ name: 'profile' }, { name: 'profile.score' }],
    [{ name: '__proto__.name' }],
    [{ name: 'name', getValue: 'name' }],
  ].map((fields) => [fields])
)('rejects invalid field definitions without changing data (%j)', (fields) => {
  const { editor, table } = create(fields);
  expect(editor.openEditDialog(0)).toBe(false);
  expect(table.row(0).data().name).toBe('Alice');
});

test('reports an asynchronous read conversion as an opening error', () => {
  const { editor } = create([
    { name: 'name', getValue: () => Promise.resolve('Alice') },
  ]);
  expect(editor.openEditDialog(0)).toBe(false);
});

test('stops write conversion and persistence after editor destruction', async () => {
  const next = vi.fn(Number);
  const save = vi.fn();
  const { editor, table } = create(
    [
      {
        name: 'name',
        setValue: (value, context) => {
          context.editor.destroy();
          return value;
        },
      },
      { name: 'profile.score', setValue: next },
    ],
    { onEditRow: save }
  );
  editor.openEditDialog(0);
  await editor._editRowData();
  expect(next).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect(table.row(0).data().profile.score).toBe(2);
});

test('retains field feedback when write conversion throws a null value', async () => {
  const save = vi.fn();
  const { editor, form } = create(
    [
      {
        name: 'name',
        setValue: () => {
          throw null;
        },
      },
    ],
    { onEditRow: save }
  );
  editor.openEditDialog(0);
  await editor._editRowData();
  expect(save).not.toHaveBeenCalled();
  expect(form().find('input').attr('aria-invalid')).toBe('true');
  expect(form().text()).toContain(editor.language.error.message);
});

test.each(['object', 'array'])(
  'preserves untouched dialog values in %s rows and reports deliberate clears',
  async (shape) => {
    const stamp = '2024-03-02T00:00:00Z';
    const values = ['Before', stamp, 5, null, 'keep'];
    const names =
      shape === 'array'
        ? [0, 1, 2, 3, 4]
        : ['name', 'date', 'count', 'note', 'clear'];
    const data =
      shape === 'array'
        ? values
        : Object.fromEntries(names.map((name, i) => [name, values[i]]));
    const save = vi.fn((_editor, _values, success) => success());
    const { editor, table, form } = create(undefined, {
      data: [data],
      rowId: undefined,
      onEditRow: save,
      columns: names.map((data, i) => ({
        data,
        title: String(data),
        type: ['text', 'date', 'number', 'text', 'text'][i],
      })),
    });
    editor.openEditDialog(0);
    const inputs = form().find('input');
    expect(inputs[1].value).toBe('');
    expect(form().text()).toContain(stamp);
    inputs[0].value = 'After';
    inputs[4].value = '';
    await editor._editRowData();
    const expected = { ...data, [names[0]]: 'After', [names[4]]: '' };
    expect(save.mock.calls[0][1]).toEqual(
      shape === 'array' ? Object.values(expected) : expected
    );
    expect(save.mock.calls[0][5].changedFields).toEqual([
      String(names[0]),
      String(names[4]),
    ]);
    expect(table.row(0).data()).toEqual(save.mock.calls[0][1]);
  }
);

test('keeps an untouched timestamp through a lossy converter, then accepts an intentional date edit', async () => {
  const stamp = '2024-03-02T12:30:00Z';
  const save = vi.fn((_editor, _values, accept) => accept());
  const { editor, table, form } = create(
    [
      { name: 'name' },
      {
        name: 'stamp',
        type: 'date',
        getValue: (value) => value.slice(0, 10),
        setValue: (value) => value + 'T00:00:00Z',
      },
    ],
    {
      data: [{ id: 'a', name: 'Before', stamp }],
      onEditRow: save,
    }
  );
  editor.openEditDialog(0);
  form().find('[name=name]').val('After');
  await editor._editRowData();
  expect(save.mock.calls[0][1].stamp).toBe(stamp);
  editor.openEditDialog(0);
  form().find('[name=stamp]').val('2024-03-03');
  await editor._editRowData();
  expect(table.row(0).data().stamp).toBe('2024-03-03T00:00:00Z');
});
