import React, { useEffect, useRef, useState } from 'react';

export function useLocalStorage<T>(
  key: string,
  initialValue: T | (() => T),
  onError?: (error: unknown) => void
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const readValue = (storageKey: string): T => {
    const fallback = typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue;
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw !== null ? (JSON.parse(raw) as T) : fallback;
    } catch (error) {
      onErrorRef.current?.(error);
      return fallback;
    }
  };

  const [storedValue, setStoredValue] = useState<T>(() => readValue(key));
  const prevKeyRef = useRef(key);

  useEffect(() => {
    if (prevKeyRef.current !== key) {
      prevKeyRef.current = key;
      setStoredValue(readValue(key));
      return;
    }
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, JSON.stringify(storedValue));
    } catch (error) {
      onErrorRef.current?.(error);
    }
  }, [key, storedValue]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== key) return;
      if (event.newValue === null) {
        const fallback = typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue;
        setStoredValue(fallback);
        return;
      }
      try {
        setStoredValue(JSON.parse(event.newValue) as T);
      } catch (error) {
        onErrorRef.current?.(error);
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [key, initialValue]);

  return [storedValue, setStoredValue];
}
