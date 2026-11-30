import styles from './TearTabs.module.css';

const MAX_TABS = 8;
const REQUEST_TABS = 5;

/**
 * Traduce el estado de una publicación a tiras:
 * - Oferta: una tira por cupo (escalado a 8 máx.); arrancadas = cupos tomados.
 * - Solicitud: 5 tiras; arrancadas = tutores que se postularon.
 * - Solicitud directa: una sola tira, para el tutor elegido.
 */
export function tabsFor(p: {
  type: 'REQUEST' | 'OFFER'; capacity: number; responseCount: number; acceptedCount: number; status?: string;
  targetTutorId?: string | null;
}) {
  if (p.targetTutorId) {
    const caption = p.status === 'FULL' ? 'Tutoría agendada' : p.status === 'DECLINED' ? 'El tutor no puede' : 'Esperando al tutor';
    return { total: 1, torn: p.status === 'FULL' ? 1 : 0, caption };
  }
  if (p.type === 'REQUEST' && p.status === 'FULL') {
    return { total: REQUEST_TABS, torn: REQUEST_TABS, caption: 'Tutoría agendada' };
  }
  if (p.type === 'OFFER') {
    const total = Math.min(Math.max(p.capacity, 1), MAX_TABS);
    const free = Math.max(p.capacity - p.acceptedCount, 0);
    const torn = Math.min(total, Math.round((p.acceptedCount / p.capacity) * total));
    const caption = free === 0 ? 'Sin cupos' : `${free} de ${p.capacity} ${p.capacity === 1 ? 'cupo libre' : 'cupos libres'}`;
    return { total, torn, caption };
  }
  const n = p.responseCount;
  const caption = n === 0 ? 'Aún nadie se postula' : n === 1 ? '1 tutor se postuló' : `${n} tutores se postularon`;
  return { total: REQUEST_TABS, torn: Math.min(n, REQUEST_TABS), caption };
}

interface TearTabsProps {
  label: string;
  total: number;
  torn: number;
  tearing?: number | null;
}

export function TearTabs({ label, total, torn, tearing = null }: TearTabsProps) {
  return (
    <div className={styles.tabs} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => {
        const isTorn = i < torn && i !== tearing;
        const cls = [styles.tab, isTorn && styles.torn, i === tearing && styles.tearing].filter(Boolean).join(' ');
        return (
          <span key={i} className={cls}>
            <span className={styles.text}>{label}</span>
          </span>
        );
      })}
    </div>
  );
}
