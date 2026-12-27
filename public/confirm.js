const confirmation = document.querySelector('#confirmation');
let approvedForm;

document.addEventListener('click', event => {
  const opener = event.target.closest('[data-open]');
  if (opener) document.getElementById(opener.dataset.open).showModal();
  event.target.closest('[data-close]')?.closest('dialog')?.close();
});

// Cancel the original submission, then replay the same submitter exactly once.
// Keeping the submitter also preserves its formaction on the multi-action gallery.
document.addEventListener('submit', event => {
  const form = event.target;
  const submitter = event.submitter;
  const message = submitter?.dataset.confirm || form.dataset.confirm;
  if (!message || approvedForm === form) return;
  event.preventDefault();
  if (confirmation.open) return;
  confirmation.querySelector('p').textContent = message;
  const rejecting = message.startsWith('Từ chối');
  confirmation.querySelector('h2').textContent = rejecting ? 'Từ chối yêu cầu?' : 'Xác nhận xóa';
  confirmation.querySelector('[value="accept"]').textContent = rejecting ? 'Từ chối' : 'Xóa';
  confirmation.returnValue = '';
  confirmation.addEventListener('close', () => {
    if (confirmation.returnValue !== 'accept' || !form.isConnected) return;
    approvedForm = form;
    try { form.requestSubmit(submitter || undefined); }
    finally { approvedForm = null; }
  }, { once: true });
  confirmation.showModal();
}, true);
