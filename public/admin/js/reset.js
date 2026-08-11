// Progressive enhancement for reset forms
document.addEventListener('submit', async (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (!form.matches('form[action"/auth/reset"], form[action"/auth/reset-request"]')) return;
  e.preventDefault();
  const res = await fetch(form.action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.fromEntries(new FormData(form).entries())),
  });
  if (res.ok) {
    alert('Request completed');
  } else {
    alert('Something went wrong');
  }
});

