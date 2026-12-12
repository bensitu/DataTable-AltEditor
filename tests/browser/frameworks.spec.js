import { expect, test } from '@playwright/test';

for (const framework of ['bootstrap4', 'foundation-sites']) {
  test(`compatibility with ${framework}`, async ({ page }) => {
    await page.goto('/tests/browser/table.html');
    await page.evaluate(() => {
      delete window.bootstrap;
      delete jQuery.fn.modal;
    });
    if (framework === 'bootstrap4') {
      await page.addScriptTag({
        url: '/node_modules/bootstrap4/dist/js/bootstrap.bundle.js',
      });
    } else {
      await page
        .locator('link[href*="bootstrap/dist/css"]')
        .evaluate((link) => link.remove());
      await page.addStyleTag({
        url: '/node_modules/foundation-sites/dist/css/foundation.css',
      });
      await page.addScriptTag({
        url: '/node_modules/foundation-sites/dist/js/foundation.js',
      });
    }
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    if (framework === 'foundation-sites') {
      await page.evaluate(() => {
        document.documentElement.dataset.alteditorTheme = 'dark';
        const unrelated = document.createElement('div');
        unrelated.className = 'reveal';
        unrelated.id = 'other-dialog';
        document.body.appendChild(unrelated);
      });
      const modal = page.locator('.altEditor-modal');
      await expect(modal).toHaveCSS('background-color', 'rgb(24, 34, 49)');
      await expect(modal).toHaveCSS('border-top-color', 'rgb(116, 131, 153)');
      await expect(page.locator('#other-dialog')).toHaveCSS(
        'background-color',
        'rgb(254, 254, 254)'
      );
      await page.evaluate(() => {
        document.documentElement.dataset.alteditorTheme = 'light';
      });
      await expect(modal).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await modal.evaluate((element) => {
        element.style.setProperty('--alteditor-surface', 'rgb(20, 40, 30)');
      });
      await expect(modal).toHaveCSS('background-color', 'rgb(20, 40, 30)');
      await expect(modal.locator('.modal-content')).toHaveCSS(
        'background-color',
        'rgb(20, 40, 30)'
      );
    }
    await page.evaluate(() => {
      table.altEditor().onAddRow = async () => {
        throw { fieldErrors: { name: 'Choose another name' } };
      };
    });
    await page.locator('.modal [name="name"]').fill('Reserved');
    await page.locator('.modal button[type="submit"]').click();
    await expect(page.locator('.altEditor-field-error')).toHaveText(
      'Choose another name'
    );
    await expect(page.locator('.modal [name="name"]')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    await page.locator('.modal [name="name"]').fill('Carol');
    await page.evaluate(() => {
      table.altEditor().onAddRow = (_editor, values, success) => {
        window.finishSave = () => success(values);
      };
    });
    await page.locator('.modal button[type="submit"]').click();
    await expect(page.locator('.altEditor-close')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal')).toBeVisible();
    await page.evaluate(() => window.finishSave());
    await expect(page.locator('tbody')).toContainText('Carol');
    await expect(page.locator('.modal')).toBeHidden();
    await page.evaluate(() => table.altEditor().destroy());
    await expect(page.locator('.altEditor-modal')).toHaveCount(0);
  });
}

test('explicit Foundation dialogs work while Bootstrap is also loaded', async ({
  page,
}) => {
  await page.goto('/tests/browser/table.html');
  await page.addStyleTag({
    url: '/node_modules/foundation-sites/dist/css/foundation.css',
  });
  await page.addScriptTag({
    url: '/node_modules/foundation-sites/dist/js/foundation.js',
  });
  await page.evaluate(() => {
    table.altEditor().c.dialog.framework = 'foundation';
    table.altEditor().openAddDialog();
  });
  const dialog = page.locator('.altEditor-modal');
  await expect(dialog).toBeVisible();
  await dialog.locator('[name="name"]').fill('Carol');
  await dialog.locator('[type="submit"]').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('tbody')).toContainText('Carol');
});

for (const mode of ['jQuery', 'native']) {
  test(`Bootstrap cancellations via ${mode} events allow another action`, async ({
    page,
  }) => {
    await page.goto('/tests/browser/table.html');
    const modal = page.locator('.altEditor-modal');
    const result = await page.evaluate((mode) => {
      const editor = table.altEditor();
      const cancel = (event) => event.preventDefault();
      if (mode === 'native') {
        document.body.setAttribute('data-bs-no-jquery', '');
        document.addEventListener('show.bs.modal', cancel, { once: true });
        document.addEventListener('hide.bs.modal', cancel, { once: true });
      } else {
        jQuery(document)
          .one('show.bs.modal', cancel)
          .one('hide.bs.modal', cancel);
      }
      let opened = 0;
      table.on('alteditor-open.dt', () => opened++);
      return { canceled: editor.openAddDialog() === false, opened };
    }, mode);
    expect(result).toEqual({ canceled: true, opened: 0 });
    await page.evaluate(async () => {
      const shown = new Promise((resolve) =>
        jQuery('.altEditor-modal').one('shown.bs.modal', resolve)
      );
      table.altEditor().openEditDialog(0);
      await shown;
    });
    await modal.locator('.altEditor-close').click();
    await expect(modal).toBeVisible();
    await modal.locator('[name=name]').fill('Ann');
    await modal.locator('[type=submit]').click();
    await expect(page.locator('tbody')).toContainText('Ann');
    await expect(modal).toBeHidden();
  });
}

for (const major of [4, 5, '5 native events']) {
  for (const phase of ['opening', 'shown', 'closing']) {
    test(`Bootstrap ${major} releases the page when destroyed while ${phase}`, async ({
      page,
    }) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto('/tests/browser/table.html');
      if (major === '5 native events') {
        await page.evaluate(() =>
          document.body.setAttribute('data-bs-no-jquery', '')
        );
      }
      if (major === 4) {
        await page.evaluate(() => {
          delete window.bootstrap;
          delete jQuery.fn.modal;
        });
        await page.addStyleTag({
          url: '/node_modules/bootstrap4/dist/css/bootstrap.css',
        });
        await page.addScriptTag({
          url: '/node_modules/bootstrap4/dist/js/bootstrap.bundle.js',
        });
      }
      await page.evaluate(async (phase) => {
        document.body.style.overflow = 'auto';
        const modal = document.querySelector('.altEditor-modal');
        const shown = new Promise((resolve) =>
          jQuery(modal).one('shown.bs.modal', resolve)
        );
        table.altEditor().openAddDialog();
        if (phase !== 'opening') await shown;
        if (phase === 'closing')
          modal.querySelector('.altEditor-close').click();
        table.destroy();
      }, phase);
      await expect(
        page.locator('.altEditor-modal, .modal-backdrop')
      ).toHaveCount(0);
      await expect(page.locator('body')).not.toHaveClass(/modal-open/);
      await expect(page.locator('body')).toHaveCSS('overflow', 'auto');
      await page.evaluate(() => {
        const next = new DataTable('#table', {
          data: [['Next']],
          columns: [{ title: 'Name' }],
          altEditor: true,
        });
        next.altEditor().openEditDialog(0);
      });
      await expect(page.locator('.altEditor-modal input')).toHaveValue('Next');
      expect(errors).toEqual([]);
    });
  }
}
