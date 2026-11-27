import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';

/**
 * A button action (approve, start cooking, pay...). While `isPending` is true the UI disables the control, and the API layer
 * additionally refuses to send the identical request twice. Success and error toasts come from the API layer, so callers
 * only decide which cached lists to refresh afterwards.
 */
export function useAction<Variables, Result>(run: (variables: Variables) => Promise<Result>, refresh: QueryKey[] = []) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => Promise.all(refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}
