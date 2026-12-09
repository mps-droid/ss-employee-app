import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { isSessionEnded, type Page } from '../api/client';
import { errorMessage, logError, notify } from '../utils/feedback';

// Drops rows already in the list (a row can move to the next page while paging).
const byId = <T>(items: T[]): T[] => {
  const seen = new Set<unknown>();
  return items.filter(item => {
    const key = (item as { id?: unknown } | null)?.id;
    if (key === undefined || key === null) {
      return true;
    }
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};

/**
 * A list read a page at a time: the first page each time the screen comes into view (or
 * fetchPage changes, such as a new filter, which also clears the old rows), the next ones
 * as the list nears its end.
 *
 * fetchPage: async page => { items, page, totalPages, total }.
 */
export default function usePaged<T>(
  fetchPage: (page: number) => Promise<Page<T>>,
  { fallback = 'Could not load this list.' }: { fallback?: string } = {},
) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const latest = useRef(0);
  const hasItems = useRef(false);
  const lastFetch = useRef(fetchPage);

  const loadFirst = useCallback(async () => {
    const id = ++latest.current;
    // A new filter or search: clear the old rows at once, so they don't show under it.
    if (lastFetch.current !== fetchPage) {
      lastFetch.current = fetchPage;
      hasItems.current = false;
      setItems([]);
      setPage(0);
      setTotalPages(1);
      setError('');
      setLoading(true);
    }
    try {
      const result = await fetchPage(1);
      if (id !== latest.current) {
        return;
      }
      hasItems.current = result.items.length > 0;
      setItems(byId(result.items));
      setPage(result.page);
      setTotalPages(result.totalPages);
      setTotal(result.total);
      setError('');
    } catch (e) {
      logError('list', e);
      if (id === latest.current && !isSessionEnded(e)) {
        const message = errorMessage(e, fallback);
        if (hasItems.current) {
          notify.error(message);
        } else {
          setError(message);
        }
      }
    } finally {
      if (id === latest.current) {
        setLoading(false);
      }
    }
  }, [fetchPage, fallback]);

  useFocusEffect(
    useCallback(() => {
      loadFirst();
    }, [loadFirst]),
  );

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || page >= totalPages) {
      return;
    }
    const id = latest.current;
    setLoadingMore(true);
    try {
      const result = await fetchPage(page + 1);
      if (id === latest.current) {
        setItems(previous => byId([...previous, ...result.items]));
        setPage(result.page);
        setTotalPages(result.totalPages);
        setTotal(result.total);
      }
    } catch (e) {
      if (!isSessionEnded(e)) {
        notify.error(errorMessage(e, fallback));
      }
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, fallback, loading, loadingMore, page, totalPages]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await loadFirst();
    setRefreshing(false);
  }, [loadFirst]);

  const retry = useCallback(() => {
    setLoading(true);
    setError('');
    loadFirst();
  }, [loadFirst]);

  return {
    items,
    setItems,
    total,
    loading,
    loadingMore,
    refreshing,
    error,
    loadMore,
    refresh,
    retry,
    reload: loadFirst,
  };
}
