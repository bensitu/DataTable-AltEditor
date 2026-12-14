import { expect, test } from '@playwright/test';

test('independent fields preserve structured values through dialog saves', async ({
  page,
}) => {
  await page.goto('/tests/browser/table.html');
  await page.evaluate(() => {
    table.destroy();
    table = new DataTable('#table', {
      data: [
        {
          id: 'alice',
          name: 'Alice',
          email: 'alice@example.com',
          roles: [{ id: 1, label: 'Reader' }],
        },
      ],
      rowId: 'id',
      columns: [
        { data: 'name', title: 'Name', render: DataTable.render.text() },
      ],
      altEditor: {
        fields: [
          { name: 'email', title: 'Email', type: 'email', required: true },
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
            setValue: (ids) =>
              ids.map((id) => ({
                id: Number(id),
                label: id === '1' ? 'Reader' : 'Writer',
              })),
          },
        ],
      },
    });
    table.altEditor().openEditDialog(0);
  });
  const modal = page.locator('.altEditor-modal');
  await expect(modal).toBeVisible();
  await expect(modal.locator('[name="name"]')).toHaveCount(0);
  await expect(modal.getByLabel('Email:')).toHaveValue('alice@example.com');
  await modal.getByLabel('Email:').fill('ann@example.com');
  await modal.getByLabel('Roles:').selectOption(['1', '2']);
  await modal.locator('button[type="submit"]').click();
  await expect(modal).toBeHidden();
  expect(await page.evaluate(() => table.row(0).data())).toEqual({
    id: 'alice',
    name: 'Alice',
    email: 'ann@example.com',
    roles: [
      { id: 1, label: 'Reader' },
      { id: 2, label: 'Writer' },
    ],
  });
  await page.evaluate(() => table.altEditor().openEditDialog(0));
  await expect(modal.getByLabel('Roles:')).toHaveValues(['1', '2']);
});

test('write conversion errors keep the form editable for correction and retry', async ({
  page,
}) => {
  await page.goto('/tests/browser/table.html');
  await page.evaluate(() => {
    table.destroy();
    table = new DataTable('#table', {
      data: [{ name: 'Alice' }],
      columns: [{ data: 'name', title: 'Name' }],
      altEditor: {
        fields: [
          {
            name: 'name',
            title: 'Name',
            setValue(value) {
              if (value === 'reserved')
                throw new Error('This name is reserved.');
              return value.trim();
            },
          },
        ],
      },
    });
    table.altEditor().openEditDialog(0);
  });
  const modal = page.locator('.altEditor-modal');
  const input = modal.getByLabel('Name:');
  await input.fill('reserved');
  await modal.locator('button[type="submit"]').click();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(input).toBeFocused();
  await expect(
    modal.getByText('This name is reserved.', { exact: true })
  ).toBeVisible();
  expect(await page.evaluate(() => table.row(0).data().name)).toBe('Alice');
  await input.fill(' Ann ');
  await modal.locator('button[type="submit"]').click();
  await expect(modal).toBeHidden();
  expect(await page.evaluate(() => table.row(0).data().name)).toBe('Ann');
});

test('editing a name preserves the stored date and number; an edited date can be cleared', async ({
  page,
}) => {
  await page.goto('/tests/browser/table.html');
  await page.evaluate(() => {
    table.destroy();
    table = new DataTable('#table', {
      data: [{ id: 'r', name: 'Old', date: '2024-03-02T12:30:00Z', count: 5 }],
      rowId: 'id',
      columns: [
        { data: 'name', title: 'Name' },
        { data: 'date', title: 'Date', type: 'date' },
        { data: 'count', title: 'Count', type: 'number' },
      ],
      altEditor: {
        dialog: { framework: 'native' },
        onEditRow(_editor, values, success) {
          window.submitted = values;
          success();
        },
      },
    });
    table.altEditor().openEditDialog(0);
  });
  const modal = page.locator('dialog');
  const date = modal.locator('[name=date]');
  if (await date.evaluate((field) => field.type === 'text'))
    await expect(date).toHaveValue('2024-03-02T12:30:00Z');
  else await expect(modal).toContainText('2024-03-02T12:30:00Z');
  await modal.locator('[name=name]').fill('New');
  await modal.locator('[type=submit]').click();
  await expect(modal).toBeHidden();
  expect(await page.evaluate(() => window.submitted)).toEqual({
    name: 'New',
    date: '2024-03-02T12:30:00Z',
    count: 5,
  });
  await page.evaluate(() => table.altEditor().openEditDialog(0));
  await date.fill('2024-03-03');
  await expect(date).toHaveValue('2024-03-03');
  await date.fill('');
  await expect(date).toHaveValue('');
  await modal.locator('[type=submit]').click();
  await expect(modal).toBeHidden();
  expect(await page.evaluate(() => window.submitted.date)).toBe('');
  expect(await page.evaluate(() => table.row(0).data())).toEqual({
    id: 'r',
    name: 'New',
    date: '',
    count: 5,
  });
});
