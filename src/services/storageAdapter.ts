import { CloudConfig, MusicBackend } from '../types';
import { ApiBackend } from './apiBackend';
import { IndexedDbBackend } from './indexedDbBackend';
import { SupabaseBackend } from './supabaseBackend';

const CLOUD_CONFIG_STORAGE_KEY = 'astral_cloud_supabase_config_v1';

export function getSavedCloudConfig(): CloudConfig | null {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (envUrl && envKey && envUrl.startsWith('http')) {
    return { supabaseUrl: envUrl.trim(), supabaseAnonKey: envKey.trim() };
  }

  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CloudConfig;
    if (parsed.supabaseUrl && parsed.supabaseAnonKey) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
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
      // Verify table reachability before locking in; if schema not yet applied, surface clearly or fallback
      await sb.listTracks();
      return { backend: sb, localHelper };
    } catch (err) {
      console.warn('Supabase configured but unreachable or schema not initialized yet:', err);
    }
  }

  const hasServer = await probeExpressServer();
  if (hasServer) {
    return { backend: new ApiBackend(), localHelper };
  }

  return { backend: localHelper, localHelper };
}
