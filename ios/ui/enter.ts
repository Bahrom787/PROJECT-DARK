/**
 * Return on the iPhone's keyboard puts the keyboard away when it does nothing else, so what lies
 * under it can be reached. A field that took the text (and is empty now) keeps it for the next one.
 */
document.addEventListener('keydown', (e) => {
  const field = e.target;
  if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented || !(field instanceof HTMLInputElement) || field.form) return;
  const before = field.value;
  setTimeout(() => {
    if (document.activeElement === field && field.value === before && before !== '') field.blur();
  }, 0);
});
