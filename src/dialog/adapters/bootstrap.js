import { $, root as window } from '../../core/dependencies.js';
const modalEvents = [
  'show.bs.modal',
  'shown.bs.modal',
  'hide.bs.modal',
  'hidden.bs.modal',
];

function forwardModalEvent(nativeEvent) {
  const event = $.Event(nativeEvent.type);
  if (nativeEvent.defaultPrevented) event.preventDefault();
  $(nativeEvent.currentTarget).trigger(event);
  if (event.isDefaultPrevented()) nativeEvent.preventDefault();
}

export function available() {
  return (
    !!(
      window.bootstrap &&
      window.bootstrap.Modal &&
      window.bootstrap.Modal.getOrCreateInstance
    ) || typeof $.fn.modal === 'function'
  );
}
export function show(element) {
  const modal = $(element);
  // Bootstrap 5 emits native events when its jQuery bridge is unavailable.
  if (
    window.bootstrap &&
    window.bootstrap.Modal &&
    window.bootstrap.Modal.getOrCreateInstance &&
    (window.jQuery !== $ ||
      element.ownerDocument.body.hasAttribute('data-bs-no-jquery'))
  ) {
    modalEvents.forEach((name) =>
      element.addEventListener(name, forwardModalEvent)
    );
  }
  modal
    .off('hide.bs.modal.altEditorAdapter hidden.bs.modal.altEditorAdapter')
    .on('hide.bs.modal.altEditorAdapter', (event) => {
      element._altEditorHideEvent = event;
    })
    .on('hidden.bs.modal.altEditorAdapter', () => {
      element._altEditorHideEvent = null;
    });
  if (!$(element).hasClass('show') && !$(element).hasClass('in')) {
    element._altEditorShowing = true;
    $(element)
      .off('shown.bs.modal.altEditorAdapter')
      .one('shown.bs.modal.altEditorAdapter', () => {
        element._altEditorShowing = false;
        if (element._altEditorClosePending) {
          element._altEditorClosePending = false;
          hide(element);
        }
      });
  }
  let opening;
  modal.one('show.bs.modal.altEditorAdapter', (event) => {
    opening = event;
  });
  try {
    if (
      window.bootstrap &&
      window.bootstrap.Modal &&
      window.bootstrap.Modal.getOrCreateInstance
    )
      window.bootstrap.Modal.getOrCreateInstance(element).show();
    else modal.modal('show');
    if (opening && opening.isDefaultPrevented())
      element._altEditorShowing = false;
  } catch (error) {
    element._altEditorShowing = false;
    throw error;
  } finally {
    modal.off('show.bs.modal.altEditorAdapter');
  }
}
export function hide(element) {
  if (element._altEditorShowing) {
    element._altEditorClosePending = true;
    return;
  }
  if (
    window.bootstrap &&
    window.bootstrap.Modal &&
    window.bootstrap.Modal.getOrCreateInstance
  )
    window.bootstrap.Modal.getOrCreateInstance(element).hide();
  else $(element).modal('hide');
}
function disposeInstance(element) {
  modalEvents.forEach((name) =>
    element.removeEventListener(name, forwardModalEvent)
  );
  const modal = $(element);
  modal.off('.altEditorAdapter');
  const instance =
    window.bootstrap &&
    window.bootstrap.Modal &&
    window.bootstrap.Modal.getInstance
      ? window.bootstrap.Modal.getInstance(element)
      : modal.data('bs.modal');
  if (instance && typeof instance.dispose === 'function') instance.dispose();
  else modal.off('.bs.modal').removeData('bs.modal');
}

export function dispose(element) {
  const hiding =
    element._altEditorHideEvent &&
    !element._altEditorHideEvent.isDefaultPrevented();
  if (
    !element._altEditorShowing &&
    !hiding &&
    !element.classList.contains('show') &&
    !element.classList.contains('in')
  ) {
    disposeInstance(element);
    return;
  }
  // Bootstrap restores scrolling and releases the backdrop before emitting hidden.
  return new Promise((resolve) => {
    $(element).one('hidden.bs.modal.altEditorAdapter', () => {
      disposeInstance(element);
      resolve();
    });
    if (!hiding) hide(element);
  });
}
