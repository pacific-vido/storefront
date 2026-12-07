"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  captureAuthReturnPath,
  getAuthReturnServerSnapshot,
  getAuthReturnSnapshot,
  subscribeAuthReturn,
  type AuthReturnPath,
} from "../model/return-path";

/** Undefined until the client has read the query. Null means there is no allowed return path. */
export function useAuthReturnPath(): AuthReturnPath | null | undefined {
  const path = useSyncExternalStore(subscribeAuthReturn, getAuthReturnSnapshot, getAuthReturnServerSnapshot);
  useEffect(() => {
    captureAuthReturnPath();
  }, []);
  return path;
}
