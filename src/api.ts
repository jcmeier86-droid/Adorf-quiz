import { hasBackend, makeSupabaseApi } from "./api-supabase";
import { makeLocalApi } from "./api-local";
import type { Api } from "./types";

export const makeApi = (): Api => (hasBackend ? makeSupabaseApi() : makeLocalApi());
