# Changelog

[Project overview](README.md) · [Documentation](docs/README.md)

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Starting with 4.0.0, version numbers follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html): incompatible public API changes increment the major version, compatible features increment the minor version, and compatible fixes increment the patch version.

## 4.4.0 - 2026-12-13

### Added

- The `validationTimeout` option sets the deadline for asynchronous field validation in dialogs and inline editors. The default is 30 seconds.
- Dialog edit callbacks receive `meta.changedFields` in their sixth argument. These field paths can be used to build a partial update.
- Tables emit `alteditor-init-error.dt` when automatic editor initialization fails. The event provides the table and the error so applications can offer a read-only fallback.

### Fixed

- Editing a different dialog field preserves the original type and value of untouched controls, including dates a native input cannot display.
- WebKit users can save a dialog after clearing an optional `date`, `time`, or `datetime-local` field, even when the browser retains a stale validation error.
- Dialog and inline edits merge local changes with refreshed rows on implicit success. Conflicting edits keep the current row and report an error. After a confirmed save, refresh before retrying.
- A stalled asynchronous validator releases editing controls when the deadline expires. Late completions cannot start a save.
- Destroying a table during a Bootstrap modal transition lets Bootstrap restore page scrolling and remove its backdrop before disposal.
- Pending edits and deletions recheck the target's current row ID. Reusing a row index for a different record can no longer redirect a delayed save or deletion.
- Delete callbacks receive independent copies of the captured rows on every attempt. Failed requests cannot modify the table or the next retry through shared plain objects.
- Dialogs exclude hidden fields marked `editable: false`. A disabled column sharing a path with an editable field no longer overrides its conversion or bypasses validation.
- Updating an array row preserves its named properties, including `DT_RowId`.
- Inline editors restore the input after a canceled submission or failed save when DataTables has redrawn the table or replaced the cell contents.
- Canceling a Bootstrap show or hide event leaves the editor available for the next action.

### Changed

- The inline editing, asynchronous validation, and file upload examples now cover keyboard entry, timeout recovery, and file size limits.
- The release workflow tests the packaged UMD entry in browser, AMD, and CommonJS modes.
- Updated Playwright to 1.66.0, Rollup to 4.70.2, `@rollup/plugin-terser` to 1.1.0, ESLint to 10.17.0, and Prettier to 3.10.2.

## 4.3.1 - 2026-11-21

### Added

- Optional `persistenceTimeout` lets dialog and inline editing recover when a save stops responding.
- Added `uk.json` as the standard Ukrainian translation filename. The existing `ua.json` URL remains available.

### Fixed

- Dialogs can reopen after a framework fails to show them. Submit button IDs are unique across tables.
- Dialog templates preserve internal accessibility and SVG references when assigning IDs.
- Custom validation checks editable fields in collapsed layouts. Error feedback uses explicit messages and HTTP status codes for failed requests.
- Examples render editable text safely and simulate local saves without sending HTTP requests. The local upload server rejects unexpected hosts and origins and stops reading oversized request bodies.
- Inline editors preserve stored values that number and date/time controls cannot represent and retain edits when the browser window loses focus.
- Dialog submissions validate controls before reading attachments and retain the validated values and validator eligibility while reads are pending.
- Inline editing stops if a cancellation callback destroys the editor. Closing a cell emits one notification, and asynchronous setters are rejected before persistence.
- Select2 fields notify change handlers once during value initialization. Rejected asynchronous lifecycle callbacks are handled without an unhandled rejection.
- Added color, focus, and Select2 spacing fallbacks for older browsers without changing the DataTables 2.1 minimum.
- Explicit construction with an empty DataTables API reports a clear error. Temporary inline cell focus attributes are removed when focus leaves the cell.
- The file upload example closes a failed response after headers are sent instead of attempting a second response.
- Column-derived forms reject duplicate and overlapping writable paths while allowing display-only duplicate columns. Nested writes reject opaque objects instead of replacing their types or adding properties to them.
- Closed or closing dialogs ignore stale submissions and release their submit handlers. Pending file reads stop when a dialog closes or its editor is destroyed.
- An unavailable replacement target preserves the active dialog's context and close notifications.
- Uniqueness validation no longer replays field change callbacks during submission and preserves application-defined validity messages. Converted comparisons stop after finding a duplicate and copy row context only when it is read.
- Runtime field change callback failures report recoverable dialog errors. Initialization failures continue to reject opening.
- Required file fields allow existing attachments to be retained when editing while remaining required for new records.

### Changed

- Release builds use read-only repository access. npm publication verifies that the release archive matches the tagged source.
- Unchanged inline controls close without persistence by default. Set `inlineEdit.persistUnchanged` to retain submission for unchanged values.
- Dialog and inline editing share option construction and persistence response handling. Dialogs index form controls during initialization and submission, and copy each edited row branch once.
- Separated toolbar bindings, dialog feedback, field uniqueness checks, and inline control events from their controllers.
- Consolidated shared editor and example styles. The deployed examples serve minified stylesheets.
- Updated the examples and development setup to jQuery 3.8.0 and the date picker example to jquery-datetimepicker 2.5.21.
- The file example demonstrates required attachments and retaining the original file when editing.
- The development server listens on the loopback interface by default. Removed the obsolete minimatch override so ESLint uses its declared dependency range.
- Clarified configuration array references, trusted translation sources, and persisted row handling in edit callbacks.

## 4.3.0 - 2026-11-17

### Added

- A manual npm publishing workflow verifies published GitHub Release artifacts and publishes the scoped package through OIDC with provenance.
- Optional `altEditor.fields` defines dialog fields independently of table columns, including field order, visibility, labels, and properties absent from the table. Existing column-derived forms remain supported.
- Synchronous `getValue` and `setValue` functions explicitly convert between stored data and dialog control values. Validation uses control values, persistence receives converted values, and conversion failures retain the form for correction.
- Example 22 demonstrates independent fields and object-array conversion for multiple selections.
- Example 23 provides a complete PHP/MySQL backend with server-side paging, search, ordering, persistent creation and editing, transactional multiple-row deletion, and accessible server validation feedback. Database setup and local server instructions are included.

### Fixed

- Field conversion stops after editor destruction. Conversion errors with empty or null messages retain accessible field feedback and use the configured fallback message.

### Changed

- Configured `@bensitu/datatable-alteditor` for public npm distribution with current maintainer metadata and preserved contributor attribution. Development Node.js requirements use `devEngines` without imposing a Node.js engine requirement on browser-package consumers.
- Updated Playwright to 1.65.1, Vitest and its V8 coverage provider to 5.1.0, ESLint to 10.15.0, Prettier to 3.10.1, and Rollup to 4.68.4.
- Updated Bootstrap 5 development and example assets to 5.3.9, including matching SHA-384 integrity metadata. Existing Bootstrap 4 and DataTables 2 compatibility versions are retained.
- CI includes Node.js 26 alongside 22.22.2 and 24, validates release metadata, and exercises fields and validation in Firefox alongside the Chromium suite. Browser and coverage checks continue to run on Node.js 24.

## 4.2.2 - 2026-11-09

### Fixed

- Select2 controls now use consistent layout: multiple selects align the search field with selected values and reserve enough label space beside remove buttons, and label spacing and clear-button sizing are consistent.
- Select2 theming is now consistent with the editor: 4.0/4.1 dropdown selected and highlighted options, disabled controls, and placeholders follow the editor theme in light and dark mode, while default-theme dialog styles remain overridable by applications at the same selector specificity.

## 4.2.1 - 2026-11-05

### Fixed

- Dialog editing preserves object and array fields that cannot be represented by their controls. Inline editing requires a compatible multiple select or an explicit setter for structured values.
- Nested field writes reject existing scalar intermediate values instead of replacing them.
- Scalar response error messages remain intact, and invalid inline control configuration is reported without an uncaught exception.
- Dialog controls use exact field type matching. Uniqueness checks run on control change and submission without scanning table data on every keystroke.
- Example scripts and stylesheets include matching SHA-384 integrity metadata and anonymous cross-origin attributes. Select2 examples use the stable 4.1.0 release.
- Oversized requests to the file upload example are consumed without retaining excess data and receive a readable HTTP 413 response.
- Example guide links and the test status badge follow the deployed default branch.
- Release preparation verifies the JavaScript and stylesheet source versions against package metadata. Module loading checks verify the exposed runtime version.
- The translation guide lists all 25 default strings, including custom validation feedback.

### Changed

- Source linting rejects dynamic evaluation, unsafe calls to inherited Object methods, and self-comparisons.

## 4.2.0 - 2026-09-18

### Added

- A `style` package entry for the minified stylesheet, alongside the existing JavaScript entries.
- Optional Promise and async persistence on the existing add, edit, delete, and inline callbacks, with first-settlement semantics and unchanged callback arguments.
- Structured `fieldErrors` with accessible dialog feedback, inline correction, and global fallback for fields that cannot display local messages.
- The `editorValidate` column option for synchronous and asynchronous business rules, isolated submission context, and correction and retry.
- Example 21 demonstrates delayed Promise saves, custom validation, structured errors, and inline editing. A validation guide describes the contracts and lifecycle behavior.
- Translated fallback messages for custom validation in all bundled languages.

### Changed

- Validation and persistence share error normalization. Dialog feedback preserves existing accessibility descriptions and clears field messages on input or change.
- Native constraints and custom validation complete before submission events and persistence. Busy state and operation identity checks also cover asynchronous validation.

### Fixed

- Select2 search controls receive accessible names and field-error descriptions. Default control borders have stronger contrast, and Select2 search and removal controls have minimum target sizes.
- Inline persistence does not start when its target disappears during asynchronous validation.

## 4.1.1 - 2026-09-15

### Added

- Example 20 demonstrates lifecycle callbacks, event order, cancellation, failed saves, retries, inline editing, refresh, and editor destruction and recreation.

### Changed

- Updated the Rollup build dependency to 4.63.3.
- The jQuery peer dependency and documentation consistently require `>=1.8 <4.0.0`.
- Release validation reuses the existing build for compatibility checks.
- Minimum aggregate test coverage is 85% for statements, branches, functions, and lines, with additional coverage for native dialog closure, nested data updates, and file read recovery.
- Detached field rendering, template composition, form initialization, and framework event handling have separate responsibilities. Add and edit share one opening path, and template composition avoids an extra field clone.
- Unique validation reads column values in one operation instead of creating a separate cell API for each row.
- Documentation explains value conversion, persistence timeouts, select option replacement, event exceptions, field lookup, and explicit color overrides.

### Fixed

- Field plugin and change-callback failures during dialog initialization close the incomplete form and allow retry. Close callback exceptions release the previous dialog context.
- Failed initialization releases partially attached resources so the editor can be initialized again.
- Event listener exceptions no longer leave submission controls disabled or interrupt cleanup. Exceptions before opening or submitting cancel the operation.
- Dialog fields use instance-specific identifiers and retain correctly associated labels across multiple tables. Compact fields have accessible names, literal title text is preserved, and empty placeholders remain empty.
- Select controls retain stored values absent from their initial options. Literal JSON option strings remain intact, and multiple selections support serialized arrays without discarding matching literal options.
- Missing row identifiers containing selector characters and invalid public row or cell selectors are handled without uncaught selector errors.
- Add submissions omit unrelated deletion snapshots, and form collection uses a consistent set of column definitions.
- Inline cleanup handles controls moved into nested elements, and failed saves display feedback when the edited cell is outside the visible table body.
- File examples restrict avatar links to HTTP or HTTPS and return generic server errors without internal paths.
- Removed unnecessary dialog serialization and duplicate initialization work; normalized boolean attributes and cleared dialog state on destruction.

## 4.1.0 - 2026-09-14

### Added

- Independent add and edit dialog templates with cloned layouts, named field slots, identifier remapping, and the existing field validation and persistence behavior.
- Optional deletion details for single and multiple selected records, rendered as plain text or application-provided DOM content.
- Synchronous before-open, render, and close callbacks with structured context, plus cancelable before-open and dialog-render events.
- Explicit Bootstrap and Foundation selection and optional native browser dialogs with feature detection, scoped styles, and no additional runtime dependencies.
- Examples 18 and 19 and a dialog guide covering custom layouts, deletion summaries, lifecycle callbacks, framework selection, and browser compatibility.

### Changed

- Separate dialog shell construction, framework selection, and language validation from the dialog controller, and share add/edit field population.
- Include the native dialog browser requirement message in all bundled translations.

### Fixed

- Select2 multiple-selection placeholders use consistent alignment, spacing, and font sizing without overflowing the control. Dialog input spacing and placeholder contrast are consistent in light and dark modes.
- Opening callbacks cannot redirect edits or deletions to another record after a table replacement. Missing targets reject opening, and canceled openings preserve existing field plugins.
- Native dialog templates have consistent field spacing and scroll long forms while keeping the title and actions visible. Example 19 demonstrates typed fields, Select2, selection, and custom table rendering.
- Fast Bootstrap saves wait for the show transition before closing. Opening during a close transition is rejected until closure completes.
- Explicit Foundation dialogs avoid Bootstrap component classes and dismiss handlers when both frameworks are loaded.

## 4.0.2 - 2026-09-13

### Added

- Examples demonstrate multiple-row deletion, retained success dialogs, local HTTP persistence with raw file uploads, and advanced inline controls. Field configuration and translation examples include defaults, disabled fields, and direct language overrides.

### Changed

- Dialog rendering and form data collection have separate responsibilities. Dialog and inline controls share select option normalization and checkbox value conversion.
- Dialog operations own framework selection, opening checks, and submission binding. Add, edit, and delete dialogs share their form and action-button rendering.

### Fixed

- Submission and refresh stop after destruction during event handlers. Dialog completions preserve the submitted field set and do not close a new dialog opened by a success handler.
- Inline select options use the same missing-value defaults as dialog fields, and null native attributes are omitted.
- Inline editing leaves rendered interactive controls intact and skips them during keyboard navigation. Example 14 demonstrates direct form controls, editable content, actions, and custom widgets alongside double-click editing and explains separate persistence handling.
- Example pages link to their configuration source and guide. Documentation maps integration needs to examples and explains dependency loading, stored values, persistence, and reusable configuration.
- Dependabot update limits distinguish fixed Bootstrap 4 compatibility from Bootstrap 5, retain DataTables 2 with Buttons 3 and Select 3, and keep jQuery on 3.7.x.
- Multi-file forms validate field collection before starting encoded reads, avoiding unfinished reads when another file exceeds its limit.
- Foundation example search and page-length labels follow the selected theme. Local distribution archives include contribution and policy documents linked from the README.
- Object-based examples use salary values consistent with the array example instead of employee names in salary fields.

## 4.0.1 - 2026-09-12

### Fixed

- English bug report, feature request, usage question, and pull request templates collect relevant context without requiring unrelated checks.
- Documentation includes an index, API reference, troubleshooting, live example links, consistent light-mode screenshots, and contribution guidance.
- Foundation dialogs apply theme colors to their outer surface and border, with spacing between the header, fields, and actions. Application color overrides also apply to the outer surface.
- Node.js requirements and the CI matrix match the locked development dependencies. Matrix jobs finish independently when another Node.js version fails.
- Ajax examples use stable row identifiers, name callback arguments consistently, and avoid sending row values to static response URLs. The file example limits attachment size. Escaped DataTables source paths require an explicit inline setter. Debug mode reports callback exceptions after completion without changing the accepted result.
- The dependent select example owns its loading error message instead of relying on an unused internal form label.
- Removed unused imports, enabled unused-variable checks, and standardized text file line endings across platforms. Continuous integration verifies builds and unit tests on the minimum supported Node.js version in addition to Node.js 24.
- Selection, persistence, and file errors use configurable language strings, with complete translations in all twelve language files. Missing dialog frameworks report a visible error and reject opening without an uncaught exception.
- Invalid or unavailable translations retain working labels and report failures. Asynchronously loaded labels update open dialogs without discarding input. Invalid automatic editor configuration no longer interrupts table initialization.
- Date/time picker cleanup continues after plugin failures, optional file size limits reject oversized files before reading, and time fields support explicit date input formats.
- Dialog errors remain visible without an open modal, focus moves to the first available field after opening, Bootstrap 3 cleanup avoids unsupported methods, and Foundation dialogs prevent backdrop and Escape dismissal during saves. Dialog fields are rendered once without unused error labels.
- Dialog editing and deletion require explicit row selectors when Select is unavailable. Unsupported field paths and radio fields are excluded from dialog forms without overwriting their original values.
- Field lookup handles CSS punctuation consistently. Row copies preserve unrelated metadata without assigning object prototypes, and uniqueness checks distinguish text, numbers, empty values, and multiple selections.

## 4.0.0 - 2026-09-09

### Added

- GitHub Pages deployment for the example site and a manual release draft workflow with version validation, release notes, an npm archive, and a SHA-256 checksum.
- Tests for control value conversion, optional plugin cleanup, dialog framework lifecycle, persistence errors, and inline keyboard interactions. CI checks aggregate JavaScript coverage of at least 80% for statements, branches, functions, and lines.
- A minified distribution stylesheet with an external source map and embedded CSS source content.
- Monthly Dependabot updates for npm development dependencies and GitHub Actions within their current major versions, preserving the DataTables 2.1.x compatibility dependency.
- Simplified Chinese, Japanese, Spanish, French, German, Korean, and Turkish translations, with a language configuration and coverage guide.
- Automatic light and dark editor themes, scoped CSS custom properties, and an Appearance selector shared by the examples.
- Security policy covering supported versions, private vulnerability reporting, and application responsibilities.
- Code of conduct covering participation standards, reporting concerns, and maintainer responses.
- Cell inline editing with native controls, immutable candidate rows, keyboard navigation, IME composition handling, validation, and persistence retry.
- onInlineEditRow callback with onEditRow fallback and structured DataTables lifecycle events.
- Public table.altEditor() accessor, editor.api(), dialog methods, inline methods, refresh(), and destroy().
- Reproducible readable and minified UMD builds, source maps, CSS, and exact dependency locking.
- DataTables 2.1.x and browser compatibility commands.

### Changed

- CI dependency installation enforces declared Node.js requirements on Node.js 24.
- Generated JavaScript, source maps, and CSS in `dist/` are tracked in Git and shipped with the checkout.
- Examples use consistent DataTables table styling without overlapping Bootstrap table classes.
- Example pages share responsive navigation, typography, table containers, and an example directory. Long dialog forms scroll within the available mobile viewport.
- Historical changelog entries are grouped by change type and listed in reverse chronological order, preserving available dates and contributor credits.
- JavaScript source is organized into ES modules using DataTables 2.x public initialization and column APIs.
- Package version is 4.0.0; the package entry and example script paths now use dist/.
- Examples use DataTables 2.3.8, Buttons 3.2.6, Select 3.1.3, and Bootstrap 5, with a separate Foundation example.
- Bootstrap 5 uses its official Modal API. Bootstrap 4 and Foundation Reveal remain supported; Bootstrap 3 compatibility is best effort.
- Buttons and Select are optional for programmatic usage.
- Edit and delete targets retain their identity independently of changes in selection. Repeated callback settlements are ignored.

### Fixed

- The dialog close button's accessible label updates when an asynchronous translation finishes loading.
- Missing Italian, Russian, and Ukrainian deletion confirmations, the Italian response code label, and Ukrainian spelling in the required-field message.
- Examples generate new row identifiers consistently and remove duplicate identifiers from sample data. Validation starts with valid unique values, field options use supported constraints, and custom actions work in responsive row details.
- Ajax examples retain submitted values and assign identifiers to new rows. Dependent town options handle loading, request failures, and country changes. The file example stores and downloads attachments without discarding them on later edits.
- Example 6 retains submitted selections and dates after simulated saves, derives degree labels from the selected value, and uses the source timestamp format in its date/time control.
- Dialog close button alignment, form spacing, checkbox sizing, and stacked fields on small screens across supported dialog frameworks.
- Array fields with numeric source 0 and immutable nested row updates.
- uniqueMsg validation, safe option merging, text-only error rendering, file read failures, and optional plugin cleanup.
- Inactive dialogs remain hidden when using inline editing without a dialog framework.

### Deprecated

- _openAddModal, _openEditModal, and _openDeleteModal aliases; use the public dialog methods.
- The special column attribute; it remains readable for compatibility.

### Removed

- Unused alwaysAsk, focus, columns, update, and editor defaults.
- Direct script consumption of the single-file source. Use the built UMD distribution.

## Historical changes

The original changelog recorded most updates by month without release versions or exact release dates. The entries below retain that precision and the original contributor credits; they are not a complete release history. The original version label `2.0` is preserved without inferring a patch version. Semantic Versioning compliance is not asserted for these historical entries.

### 2021-04

Contributor: thetechnician94.

#### Added

- Additional modifiers for number columns.
- The `value` modifier for specifying an initial value in the add dialog.

#### Changed

- Disabled fields are excluded from submitted data, consistent with native HTML form submission.

#### Fixed

- Checkboxes are checked when a column value is `1`.
- Unwanted spaces around dropdown values.

### 2020-09

Contributors: luca-vercelli, viicslen.

#### Added

- Basic Foundation support and an option to close the dialog after a successful operation (luca-vercelli).
- Basic npm support (viicslen).

### 2020-06

Contributor: mjbernot.

#### Added

- Checkbox and date input fields.
- Internet Explorer compatibility.

### 2020-04

Contributor: luca-vercelli.

#### Added

- File uploads.

### 2020-02

Contributor: goalgui10.

#### Added

- Textarea fields.

### 2019-11

Contributor: seunets.

#### Added

- Internationalization support.

### 2019-07

Contributor: luca-vercelli.

#### Changed

- Improved handling of read-only and disabled fields ([#35](https://github.com/KasperOlesen/DataTable-AltEditor/issues/35)).

### 2019-05

Contributor: luca-vercelli.

#### Added

- Limited nested object support ([#15](https://github.com/KasperOlesen/DataTable-AltEditor/issues/15)).

#### Changed

- Improved documentation.

### 2019-03

Contributor: luca-vercelli.

#### Added

- Datepicker, datetimepicker, and Select2 integration.

### 2018-09

Contributor: luca-vercelli.

#### Changed

- Improved AJAX callbacks.

### 2.0 - 2018-07

Contributor: zach-hable.

#### Added

- Input validation and maximum input length support.
- AJAX callbacks for adding, editing, and deleting rows.
- Multiple-selection fields and Select2 dropdown integration.

#### Changed

- Simplified source code and improved dialog layouts.

### 2017-07

Contributor: luca-vercelli.

#### Added

- Object-based row data.
- Refresh button.
- Basic AJAX support.

#### Changed

- Simplified source code.

### 2016-09

Contributor: KasperOlesen.

#### Added

- Initial repository implementation and example.

#### Changed

- Updated editor comments.

### 2016-04

Contributor: Kingcode.

#### Added

- Original script, historically published at `http://kingkode.com/free-datatables-editor-alternative/`. The historical changelog notes that the content at that address subsequently changed.
