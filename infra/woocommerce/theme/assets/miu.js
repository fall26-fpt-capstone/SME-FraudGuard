const toggle = document.querySelector('.miu-menu-toggle');
const menu = document.querySelector('#miu-mobile-menu');
const search = document.querySelector('.miu-search');
function closeMenu() {
  if (!toggle || !menu) return;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', 'Mở danh mục');
  menu.hidden = true;
}
toggle?.addEventListener('click', () => {
  const opening = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(opening));
  toggle.setAttribute('aria-label', opening ? 'Đóng danh mục' : 'Mở danh mục');
  menu.hidden = !opening;
  if (opening && search) search.open = false;
});
menu?.addEventListener('click', (event) => {
  if (event.target.closest('a')) closeMenu();
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (toggle?.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    toggle.focus();
  }
  if (search?.open) {
    search.open = false;
    search.querySelector('summary')?.focus();
  }
});
document.addEventListener('click', (event) => {
  if (search?.open && !search.contains(event.target)) search.open = false;
});
matchMedia('(min-width: 1024px)').addEventListener('change', (event) => {
  if (event.matches) closeMenu();
});
