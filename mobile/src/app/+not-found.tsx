import { Go, Header, Page } from '~/ui/components';

export default function NotFound() {
  return <Page><Header title="No encontramos esta pantalla" /><Go to="/cartelera">Volver a la cartelera</Go></Page>;
}
