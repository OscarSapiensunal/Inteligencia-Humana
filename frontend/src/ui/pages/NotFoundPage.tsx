import { ButtonLink } from '@/ui/components/controls';

export function NotFoundPage() {
  return (
    <div className="container" style={{ paddingBlock: 96, maxWidth: 640 }}>
      <h1 style={{ fontSize: 'var(--t-64)', marginBottom: 16 }}>Esta página no está en la cartelera.</h1>
      <p style={{ color: 'var(--ink-soft)', marginBottom: 24 }}>Revisa la dirección o vuelve al inicio.</p>
      <ButtonLink to="/">Ir al inicio</ButtonLink>
    </div>
  );
}
