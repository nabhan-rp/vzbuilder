import fs from 'node:fs';
import path from 'node:path';
import { createInitialWorkspaceStore } from './seedData';
import type { WorkspaceStoreData } from './types';

const STORE_DIR = path.resolve(process.cwd(), '.vz-builder-data');
const STORE_FILE = path.resolve(STORE_DIR, 'workspace.store');

declare global {
  var __vzBuilderMemoryStore: WorkspaceStoreData | undefined;
}

function assertConfinedPath(targetPath: string): void {
  const normalizedTarget = path.resolve(targetPath);
  const normalizedDir = path.resolve(STORE_DIR);
  if (!normalizedTarget.startsWith(normalizedDir + path.sep)) {
    throw new Error('Path traversal rejected');
  }
}

function cloneStore(data: WorkspaceStoreData): WorkspaceStoreData {
  return JSON.parse(JSON.stringify(data)) as WorkspaceStoreData;
}

export function readWorkspaceStore(): WorkspaceStoreData {
  // 1. Prefer persisted local file store in Node.js environments
  try {
    assertConfinedPath(STORE_FILE);
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WorkspaceStoreData>;
      if (Array.isArray(parsed.sites) && Array.isArray(parsed.jobs)) {
        const loaded: WorkspaceStoreData = {
          sites: parsed.sites,
          jobs: parsed.jobs,
          logs: Array.isArray(parsed.logs) ? parsed.logs : [],
          abuseReports: Array.isArray(parsed.abuseReports) ? parsed.abuseReports : [],
        };
        globalThis.__vzBuilderMemoryStore = cloneStore(loaded);
        return loaded;
      }
    }
  } catch {
    // Expected in read-only edge runtimes (Cloudflare Workers) without filesystem access
  }

  // 2. Fallback to isolate in-memory store for Cloudflare Workers runtime
  if (globalThis.__vzBuilderMemoryStore) {
    return cloneStore(globalThis.__vzBuilderMemoryStore);
  }

  // 3. Initialize clean seed store
  const initial = createInitialWorkspaceStore();
  globalThis.__vzBuilderMemoryStore = cloneStore(initial);
  writeWorkspaceStore(initial);
  return initial;
}

export function writeWorkspaceStore(data: WorkspaceStoreData): void {
  globalThis.__vzBuilderMemoryStore = cloneStore(data);
  try {
    assertConfinedPath(STORE_FILE);
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
    }
    const tempFile = path.resolve(STORE_DIR, `workspace.${Date.now()}.tmp`);
    assertConfinedPath(tempFile);
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempFile, STORE_FILE);
  } catch {
    // Ignore read-only filesystem errors in Cloudflare Workers (memory cache remains updated)
  }
}
