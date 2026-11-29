// The project panel is a native modal <dialog>: the browser traps focus inside it,
// closes it on Escape, and hands focus back to the control that opened it.

export function createProjectPanel(dialog, { onClose, onBackToBoat }) {
  // Fires after every close, including Escape. It only reports; it never moves focus.
  dialog.addEventListener('close', () => onClose());
  dialog.querySelector('#panel-close').addEventListener('click', () => dialog.close());
  dialog.querySelector('#panel-back').addEventListener('click', () => {
    dialog.close();
    onBackToBoat();
  });

  return {
    open() {
      if (!dialog.open) dialog.showModal();
    },
    close() {
      if (dialog.open) dialog.close();
    },
  };
}
