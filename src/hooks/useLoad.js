import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { errorMessage, logError, notify } from '../utils/feedback';

/**
 * Loads a screen's data each time the screen comes into view. The first load shows a
 * spinner and, if it fails, an error in place of the content; later loads keep what is on
 * screen, and a failure only shows a message. Only the newest request may update the
 * screen, so a slow answer can't overwrite a newer one.
 *
 * load: async () => data. Returns { data, setData, loading, refreshing, error, reload,
 * refresh, retry }. A form passes `onFocus: false` to load once, so coming back to it
 * never replaces what is being typed.
 */
export default function useLoad(
  load,
  { fallback = 'Could not load this.', onFocus = true } = {},
) {
  const [data, setDataState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const latest = useRef(0);
  const hasData = useRef(false);

  const setData = useCallback(next => {
    hasData.current = true;
    setDataState(next);
  }, []);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    try {
      const next = await load();
      if (id === latest.current) {
        setData(next);
        setError('');
      }
    } catch (e) {
      logError('load', e);
      if (id === latest.current && !e?.sessionEnded) {
        const message = errorMessage(e, fallback);
        if (hasData.current) {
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
  }, [load, fallback, setData]);

  useFocusEffect(
    useCallback(() => {
      if (onFocus) {
        reload();
      }
    }, [onFocus, reload]),
  );
  useEffect(() => {
    if (!onFocus) {
      reload();
    }
  }, [onFocus, reload]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  const retry = useCallback(() => {
    setLoading(true);
    setError('');
    reload();
  }, [reload]);

  return { data, setData, loading, refreshing, error, reload, refresh, retry };
}
