import { CloudConfig, MusicBackend } from '../types';
import { ApiBackend } from './apiBackend';
import { IndexedDbBackend } from './indexedDbBackend';
import { SupabaseBackend } from './supabaseBackend';

const CLOUD_CONFIG_STORAGE_KEY = 'astral_cloud_supabase_config_v1';

// Public Supabase client endpoint & publishable anon key (secured via Postgres RLS + RPCs)
const BUILTIN_SUPABASE_URL = 'https://fukkxltuzdkdgnzaupvb.supabase.co';
const BUILTIN_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ1a2t4bHR1emRrZGduemF1cHZiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDI1MjAsImV4cCI6MjExMTcxODUyMH0.3oXf4tWOoMrnigQXW579xBaoa8ZR7KpwEN5xgR-dviI';

export function getSavedCloudConfig(): CloudConfig | null {
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CloudConfig;
      if (parsed.supabaseUrl && parsed.supabaseAnonKey) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }

  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (envUrl && envKey && envUrl.startsWith('http')) {
    return { supabaseUrl: envUrl.trim(), supabaseAnonKey: envKey.trim() };
  }

  return {
    supabaseUrl: BUILTIN_SUPABASE_URL,
    supabaseAnonKey: BUILTIN_SUPABASE_ANON_KEY,
  };
}

export function saveCloudConfig(config: CloudConfig | null): void {
  if (!config || !config.supabaseUrl.trim() || !config.supabaseAnonKey.trim()) {
    localStorage.removeItem(CLOUD_CONFIG_STORAGE_KEY);
    return;
  }
  localStorage.setItem(
    CLOUD_CONFIG_STORAGE_KEY,
    JSON.stringify({
      supabaseUrl: config.supabaseUrl.trim(),
      supabaseAnonKey: config.supabaseAnonKey.trim(),
    })
  );
}

async function probeExpressServer(): Promise<boolean> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 1400);
  try {
    const res = await fetch('./api/health', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timeout);
    if (!res.ok) return false;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return false;
    const body = await res.json();
    return Boolean(body && body.ok === true);
  } catch {
    window.clearTimeout(timeout);
    return false;
  }
}

export async function initializeBackend(): Promise<{
  backend: MusicBackend;
  localHelper: IndexedDbBackend;
}> {
  const localHelper = new IndexedDbBackend();

  const cloud = getSavedCloudConfig();
  if (cloud) {
    try {
      const sb = new SupabaseBackend(cloud);
      await sb.listTracks();
      return { backend: sb, localHelper };
    } catch (err) {
      console.warn('Supabase unreachable, falling back:', err);
    }
  }

  const hasServer = await probeExpressServer();
  if (hasServer) {
    return { backend: new ApiBackend(), localHelper };
  }

  return { backend: localHelper, localHelper };
}
