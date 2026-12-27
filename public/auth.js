const password = document.querySelector('#password');
const passwordConfirm = document.querySelector('#register-password-confirm');
const toggle = document.querySelector('[data-password-toggle]');
const matchMessage = document.querySelector('#password-match');

const login = document.querySelector('#login-form');
login?.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
  if (event.target !== password && event.target !== login.elements.identity) return;
  event.preventDefault();
  if (event.repeat) return;
  if (event.target === login.elements.identity && !password.value) {
    password.focus();
    return;
  }
  // Keep native validation and the same submitter as a pointer click.
  login.requestSubmit(login.querySelector('button[type="submit"]'));
});

function validatePasswordMatch() {
  if (!password || !passwordConfirm) return;
  const matches = !passwordConfirm.value || password.value === passwordConfirm.value;
  passwordConfirm.setCustomValidity(matches ? '' : 'Hai mật khẩu không trùng khớp.');
  if (matchMessage) {
    matchMessage.textContent = passwordConfirm.value ? (matches ? '✓ Mật khẩu trùng khớp' : 'Mật khẩu chưa trùng khớp') : '';
    matchMessage.classList.toggle('matches', matches && Boolean(passwordConfirm.value));
    matchMessage.classList.toggle('mismatch', !matches);
  }
}

toggle?.addEventListener('click', () => {
  const showing = password.type === 'text';
  [password, passwordConfirm].forEach((input) => { if (input) input.type = showing ? 'password' : 'text'; });
  toggle.textContent = showing ? 'Hiện' : 'Ẩn';
  toggle.setAttribute('aria-label', showing ? 'Hiện mật khẩu' : 'Ẩn mật khẩu');
  toggle.setAttribute('aria-pressed', String(!showing));
  password.focus();
});

password?.addEventListener('input', validatePasswordMatch);
passwordConfirm?.addEventListener('input', validatePasswordMatch);
