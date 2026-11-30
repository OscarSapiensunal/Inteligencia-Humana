import { useRepositories } from './RepositoriesContext';
import { useAsync } from './useAsync';

export function useCatalog() {
  const { catalog } = useRepositories();
  const { data, loading } = useAsync(
    () => Promise.all([catalog.categories(), catalog.subjects()]),
    [catalog],
  );
  return { categories: data?.[0] ?? [], subjects: data?.[1] ?? [], loading };
}
