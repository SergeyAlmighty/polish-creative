export const VARIANTS = [
  { id: 'variant1', label: '01', title: 'Reflect', subtitle: 'Scroll reveal' },
  { id: 'variant2', label: '02', title: 'Cheer', subtitle: 'Hero animation' },
  { id: 'variant3', label: '03', title: 'Toy', subtitle: 'Physics playground' },
  { id: 'variant4', label: '04', title: 'Chrome', subtitle: 'Shader lab' },
  { id: 'variant5', label: '05', title: 'Type', subtitle: 'Instanced letterform' },
  { id: 'variant6', label: '06', title: 'Orbit', subtitle: 'Motion trails' },
  { id: 'variant7', label: '07', title: 'Kaleido', subtitle: 'Mirrored ring' },
  { id: 'variant8', label: '08', title: 'Souls', subtitle: 'Interior sphere flow' },
  { id: 'variant9', label: '09', title: 'Batch', subtitle: 'Batched Polished Man' },
  { id: 'variant10', label: '10', title: 'Sculpt', subtitle: 'Brush deformation' },
];

const HASH_MAP = Object.fromEntries(
  VARIANTS.filter((v) => v.id !== 'variant1').map((v) => [v.id, v.id])
);

export function getVariantFromLocation() {
  const hash = window.location.hash.replace(/^#\/?/, '');
  return HASH_MAP[hash] || 'variant1';
}

export function navigateToVariant(id) {
  const variant = VARIANTS.find((v) => v.id === id) || VARIANTS[0];
  const nextHash = variant.id === 'variant1' ? '' : `#${variant.id}`;

  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  }

  document.querySelectorAll('[data-variant]').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.variant === variant.id);
  });

  document.querySelectorAll('[data-ui-variant]').forEach((el) => {
    el.hidden = el.dataset.uiVariant !== variant.id;
  });

  document.title = `POLISH — ${variant.title}`;
  return variant.id;
}

export function initRouter(onChange) {
  const handle = () => {
    const id = navigateToVariant(getVariantFromLocation());
    onChange(id);
  };

  window.addEventListener('hashchange', handle);

  document.querySelectorAll('[data-variant-link]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      navigateToVariant(link.dataset.variantLink);
      onChange(link.dataset.variantLink);
    });
  });

  handle();
  return () => window.removeEventListener('hashchange', handle);
}
