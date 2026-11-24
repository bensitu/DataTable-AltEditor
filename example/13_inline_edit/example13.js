const people = new DataTable('#people', {
  data: [
    {
      id: 'alice',
      user: { name: 'Alice', email: 'alice@example.com' },
      age: 30,
      role: 'editor',
    },
    {
      id: 'bob',
      user: { name: 'Bob', email: 'bob@example.com' },
      age: 40,
      role: 'reader',
    },
    {
      id: 'carol',
      user: { name: 'Carol', email: 'carol@example.com' },
      age: 28,
      role: 'reader',
    },
    {
      id: 'dan',
      user: { name: 'Dan', email: 'dan@example.com' },
      age: 35,
      role: 'editor',
    },
    {
      id: 'eve',
      user: { name: 'Eve', email: 'eve@example.com' },
      age: 31,
      role: 'reader',
    },
    {
      id: 'frank',
      user: { name: 'Frank', email: 'frank@example.com' },
      age: 42,
      role: 'editor',
    },
  ],
  rowId: 'id',
  order: [],
  pageLength: 5,
  lengthMenu: [5, 10],
  columns: [
    { data: 'user.name', title: 'Name', required: true, render: DataTable.render.text() },
    {
      data: 'user.email',
      title: 'Email',
      type: 'email',
      required: true,
      unique: true,
      uniqueMsg: 'This email address is already in use.',
      render: DataTable.render.text(),
    },
    { data: 'age', title: 'Age', type: 'number', min: 0, max: 120, step: 1, render: DataTable.render.text() },
    {
      data: 'role',
      title: 'Role',
      type: 'select',
      options: { editor: 'Editor', reader: 'Reader' },
      render: DataTable.render.text(),
    },
  ],
  altEditor: {
    inlineEdit: {
      enabled: true,
      selectText: true,
      tabNavigation: true,
      submitOnBlur: false,
    },
  },
  onInlineEditRow(editor, rowData, success, error, originalRowData, meta) {
    const fail = document.querySelector('#fail-next');
    const rejected = fail.checked;
    fail.checked = false;
    setTimeout(() => {
      if (rejected)
        error(
          new Error(
            'The save failed. Correct the value or press Enter to retry.'
          )
        );
      else success();
    }, 400);
  },
});

$(people.table().node()).on(
  'alteditor-inline-submit.dt alteditor-inline-success.dt alteditor-inline-error.dt alteditor-inline-cancel.dt',
  (event, detail) => {
    const messages = {
      'alteditor-inline-submit': 'Saving…',
      'alteditor-inline-success': 'Saved.',
      'alteditor-inline-error': detail.error
        ? String(detail.error.message || detail.error)
        : 'Unable to save.',
      'alteditor-inline-cancel': 'Edit canceled.',
    };
    document.querySelector('#status').textContent = messages[event.type];
  }
);

const cities = new DataTable('#cities', {
  data: [
    ['Tokyo', 10],
    ['Osaka', 20],
  ],
  columns: [
    { data: 0, title: 'City', required: true, render: DataTable.render.text() },
    { data: 1, title: 'Quantity', type: 'number', min: 0, render: DataTable.render.text() },
  ],
  altEditor: { inlineEdit: true },
});

for (const [id, table] of [['edit-name', people], ['edit-city', cities]]) {
  document.getElementById(id).addEventListener('click', () => {
    const row = table.rows({ page: 'current' }).indexes()[0];
    if (row !== undefined) table.altEditor().startInlineEdit({ row, column: 0 });
  });
}
