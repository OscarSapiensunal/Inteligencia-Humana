import { useRepositories } from './RepositoriesContext';
import { useAsync } from './useAsync';

export function useCatalog() {
  const { catalog } = useRepositories();
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([catalog.categories(), catalog.subjects()]),
    [catalog],
  );
  return { categories: data?.[0] ?? [], subjects: data?.[1] ?? [], loading, error, reload };
}
