import { expect, test } from '@playwright/test';

for (const framework of ['bootstrap', 'native']) {
  test(`${framework} validates before saving and links recoverable field errors`, async ({
    page,
  }) => {
    await page.goto('/tests/browser/table.html');
    await page.evaluate((framework) => {
      table.destroy();
      window.table = new DataTable('#table', {
        data: [{ name: 'Alice' }],
        columns: [
          {
            data: 'name',
            title: 'Name',
            required: true,
            editorValidate(value) {
              return Promise.resolve(
                value === 'invalid' ? 'Choose another name' : true
              );
            },
          },
        ],
        altEditor: {
          dialog: { framework },
          onEditRow() {
            return Promise.reject({
              fieldErrors: { name: 'Name is reserved' },
            });
          },
        },
      });
      table.altEditor().openEditDialog(0);
    }, framework);
    const dialog = page.locator('.altEditor-modal');
    const name = dialog.locator('[name="name"]');
    const save = dialog.locator('[type="submit"]');
    await name.fill('');
    await save.click();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.locator('.altEditor-field-error')).toBeVisible();
    await name.fill('invalid');
    await save.click();
    await expect(dialog.locator('.altEditor-field-error')).toHaveText(
      'Choose another name'
    );
    await expect(name).toBeFocused();
    await name.fill('Ann');
    await expect(name).not.toHaveAttribute('aria-invalid');
    await save.click();
    await expect(dialog.locator('.altEditor-field-error')).toHaveText(
      'Name is reserved'
    );
    const id = await dialog
      .locator('.altEditor-field-error')
      .getAttribute('id');
    await expect(name).toHaveAttribute('aria-describedby', id);
    await page.evaluate(() => {
      table.altEditor().onEditRow = async () => undefined;
    });
    await name.fill('Carol');
    await save.click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('tbody')).toContainText('Carol');
  });
}

test('clearing optional time fields respects required and custom validation', async ({
  page,
}) => {
  await page.goto('/tests/browser/table.html');
  await page.evaluate(() => {
    table.destroy();
    table = new DataTable('#table', {
      data: [{ day: '2024-03-02', time: '12:30', start: '2024-03-02T12:30' }],
      columns: [
        { data: 'day', title: 'Day', type: 'date', required: true },
        { data: 'time', title: 'Time', type: 'time' },
        { data: 'start', title: 'Start', type: 'datetime-local' },
      ],
      altEditor: { dialog: { framework: 'native' } },
    });
    table.altEditor().openEditDialog(0);
  });
  const dialog = page.locator('dialog');
  const day = dialog.locator('[name=day]');
  const time = dialog.locator('[name=time]');
  const start = dialog.locator('[name=start]');
  const save = dialog.locator('[type=submit]');
  await day.fill('');
  await time.fill('');
  await start.fill('');
  await time.evaluate((input) => input.setCustomValidity('Time unavailable'));
  await save.click();
  await expect(day).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByText('Time unavailable')).toBeVisible();
  await expect(start).not.toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate(() => table.row(0).data().time)).toBe('12:30');
  await day.fill('2024-03-03');
  await time.evaluate((input) => input.setCustomValidity(''));
  await time.fill('09:00');
  await time.fill('');
  await save.click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => table.row(0).data())).toEqual({
    day: '2024-03-03',
    time: '',
    start: '',
  });
});
