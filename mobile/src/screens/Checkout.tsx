import { Linking } from 'react-native';
import { useState } from 'react';
import type { PaymentState } from '@/domain/types';
import { formatCOP } from '@/ui/lib/format';
import { useAction, useAsync } from '~/application/useAsync';
import { useRepositories } from '~/application/RepositoriesContext';
import { usingDemo } from '~/data/container';
import { Button, Failed, Go, Notice } from '~/ui/components';
import { useReloadOnReturn } from '~/ui/navigation';

type Target = { postId: string; responseId?: string } | { sessionId: string };

export function Checkout({ target, price, refresh, disabled }: {
  target: Target; price: number; refresh(): void; disabled?: boolean;
}) {
  const { payments } = useRepositories();
  const sessionId = 'sessionId' in target ? target.sessionId : undefined;
  const postId = 'postId' in target ? target.postId : undefined;
  const [opened, setOpened] = useState(false);
  const status = useAsync(async () => sessionId
    ? (await payments.forSession(sessionId)).myStatus
    : (await payments.postStatus(postId!)).myStatus, [payments, sessionId, postId]);
  useReloadOnReturn(status.reload);
  const pay = useAction(async () => {
    const result = 'sessionId' in target ? await payments.checkout(target.sessionId)
      : target.responseId ? await payments.checkoutRequest(target.responseId) : await payments.checkoutOffer(target.postId);
    if (usingDemo && postId) {
      await payments.confirmPost(postId);
      status.reload();
      refresh();
      return;
    }
    if (!result.checkoutUrl.startsWith('https://checkout.wompi.co/')) throw new Error('El enlace de pago no es válido.');
    await Linking.openURL(result.checkoutUrl);
    setOpened(true);
  });
  const check = useAction(async () => {
    if (sessionId) await payments.confirm(sessionId);
    else await payments.confirmPost(postId!);
    status.reload();
    refresh();
  });
  const state: PaymentState | undefined = status.data;
  if (status.error) return <Failed error={status.error} retry={status.reload} />;
  if (state === 'PAID') return <Go to="/mis-tutorias">Pago confirmado · Ver agenda</Go>;
  if (state === 'REFUND_PENDING' || state === 'REFUNDED') return <Notice>
    {state === 'REFUNDED' ? 'Pago reembolsado.' : 'El pago no confirmó el cupo. El reembolso está pendiente.'}
  </Notice>;
  return <>
    {state === 'DECLINED' && <Notice error>El pago fue rechazado.</Notice>}
    <Notice>{usingDemo ? 'Pago simulado, sin cobro real.' : 'El pago se completa en Wompi. Solo se confirma el cupo al aprobarse el pago.'}</Notice>
    {pay.error && <Failed error={pay.error} />}
    {check.error && <Failed error={check.error} />}
    {!opened && state !== 'PENDING' && <Button pending={pay.pending} disabled={disabled || status.loading || !state}
      onPress={() => pay.run()}>{`${usingDemo ? 'Simular pago de' : 'Pagar'} ${formatCOP(price)}`}</Button>}
    {!usingDemo && <Button tone="ghost" pending={check.pending} disabled={pay.pending} onPress={() => check.run()}>Verificar pago</Button>}
    {opened && <Button tone="ghost" onPress={() => setOpened(false)}>Volver a las opciones de pago</Button>}
  </>;
}
