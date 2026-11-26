import fs from 'node:fs';
import path from 'node:path';
import { createInitialWorkspaceStore } from './seedData';
import type { WorkspaceStoreData } from './types';

const STORE_DIR = path.resolve(process.cwd(), '.vz-builder-data');
const STORE_FILE = path.resolve(STORE_DIR, 'workspace.store');

function assertConfinedPath(targetPath: string): void {
  const normalizedTarget = path.resolve(targetPath);
  const normalizedDir = path.resolve(STORE_DIR);
  if (!normalizedTarget.startsWith(normalizedDir + path.sep)) {
    throw new Error('Path traversal rejected');
  }
}

export function readWorkspaceStore(): WorkspaceStoreData {
  try {
    assertConfinedPath(STORE_FILE);
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WorkspaceStoreData>;
      if (Array.isArray(parsed.sites) && Array.isArray(parsed.jobs)) {
        return {
          sites: parsed.sites,
          jobs: parsed.jobs,
          logs: Array.isArray(parsed.logs) ? parsed.logs : [],
          abuseReports: Array.isArray(parsed.abuseReports) ? parsed.abuseReports : [],
        };
      }
    }
  } catch {
    // Fallback to clean seed data if file is missing or unreadable
  }

  const initial = createInitialWorkspaceStore();
  writeWorkspaceStore(initial);
  return initial;
}

export function writeWorkspaceStore(data: WorkspaceStoreData): void {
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
    // Ignore read-only filesystem errors in constrained runtimes
  }
}
