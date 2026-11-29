import { useLocation, useNavigate } from "react-router";

// Search text can contain customer details, so keep it in browser history state.
export function useSearchText(key: string): [string, (value: string) => void] {
  const { state } = useLocation();
  const navigate = useNavigate();
  const text = state?.[key];
  return [typeof text === "string" ? text : "", value => {
    navigate(window.location.search, {
      replace: true,
      state: { ...window.history.state?.usr, [key]: value },
    });
  }];
}

type Param = string | number | boolean | string[];

export function readViewParam<T extends Param>(params: URLSearchParams, key: string, fallback: T, valid?: (value: T) => boolean): T {
  const raw = params.get(key);
  if (raw === null) return fallback;
  let value: T;
  try {
    value = typeof fallback === "string" ? raw as T : JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (Array.isArray(fallback)) {
    if (!Array.isArray(value) || !value.every(item => typeof item === "string")) return fallback;
  } else if (typeof value !== typeof fallback) return fallback;
  if (typeof value === "number" && (!Number.isSafeInteger(value) || value < 1)) return fallback;
  return !valid || valid(value) ? value : fallback;
}

export function useViewParam<T extends Param>(key: string, fallback: T, valid?: (value: T) => boolean): [T, (value: T | ((current: T) => T)) => void] {
  const { search } = useLocation();
  const navigate = useNavigate();
  return [readViewParam(new URLSearchParams(search), key, fallback, valid), update => {
    // Read the latest URL so multiple field updates in one interaction compose.
    const params = new URLSearchParams(window.location.search);
    const value = typeof update === "function" ? update(readViewParam(params, key, fallback, valid)) : update;
    if (JSON.stringify(value) === JSON.stringify(fallback)) params.delete(key);
    else params.set(key, typeof value === "string" ? value : JSON.stringify(value));
    navigate("?" + params.toString(), { replace: true, state: window.history.state?.usr });
  }];
}
