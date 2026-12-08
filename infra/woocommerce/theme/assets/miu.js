const toggle = document.querySelector('.miu-menu-toggle');
const menu = document.querySelector('#miu-mobile-menu');
const search = document.querySelector('.miu-search');
const auth = document.querySelector('.miu-auth');
// Never trap checkout controls in a nested scroll area on short screens or long carts.
const checkout = document.querySelector('.wp-block-woocommerce-checkout');
if (checkout) {
  const attachSidebar = () => {
    const sidebar = checkout.querySelector('.wc-block-checkout__sidebar');
    if (!sidebar) return false;
    const header = document.querySelector('.miu-header');
    const updateSticky = () => {
      const headerBottom = header?.getBoundingClientRect().bottom || 0;
      sidebar.classList.toggle('miu-sidebar-fits',
        innerWidth >= 1024 && sidebar.getBoundingClientRect().height + headerBottom + 48 <= innerHeight);
    };
    const sizeObserver = new ResizeObserver(updateSticky);
    sizeObserver.observe(sidebar);
    if (header) sizeObserver.observe(header);
    window.addEventListener('resize', updateSticky, { passive: true });
    updateSticky();
    return true;
  };
  if (!attachSidebar()) {
    const mountObserver = new MutationObserver(() => {
      if (attachSidebar()) mountObserver.disconnect();
    });
    mountObserver.observe(checkout, { childList: true, subtree: true });
  }
}
if (auth) {
  const notices = document.querySelector('.miu-auth-page .woocommerce-notices-wrapper');
  if (notices?.children.length) auth.querySelector('.miu-auth-body').prepend(notices);
  const panels = [auth.querySelector('#customer_login > .u-column1'), auth.querySelector('#customer_login > .u-column2')];
  const tabs = [...auth.querySelectorAll('[data-auth-tab]')];
  if (panels.every(Boolean)) {
    const selectTab = (index, focus = false) => {
      if (notices) notices.hidden = index !== (auth.dataset.authInitial === 'register' ? 1 : 0);
      tabs.forEach((tab, i) => {
        tab.setAttribute('aria-selected', String(i === index));
        tab.tabIndex = i === index ? 0 : -1;
        panels[i].hidden = i !== index;
      });
      if (focus) tabs[index].focus();
    };
    tabs.forEach((tab, index) => {
      panels[index].id = `miu-${tab.dataset.authTab}-panel`;
      panels[index].setAttribute('role', 'tabpanel');
      panels[index].setAttribute('aria-labelledby', tab.id);
      tab.setAttribute('aria-controls', panels[index].id);
      tab.addEventListener('click', () => selectTab(index));
      tab.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        selectTab(event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - index, true);
      });
    });
    selectTab(auth.dataset.authInitial === 'register' ? 1 : 0);
    auth.querySelector('.miu-auth-tabs').hidden = false;
  }
}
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
