import type { DataRepositories } from '@/domain/ports';
import type { Account } from '@/domain/types';

export type MobileRepositories = Pick<DataRepositories,
  'catalog' | 'posts' | 'sessions' | 'profiles' | 'notifications' | 'reviews' | 'payments'> & {
  waitlist: Pick<DataRepositories['waitlist'], 'giveUpSeat'>;
  auth: DataRepositories['auth'] & {
    demoSignIn?(): Promise<Account>;
    onSessionExpired?(listener: () => void): () => void;
  };
};
