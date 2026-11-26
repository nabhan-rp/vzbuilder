import { NextRequest, NextResponse } from 'next/server';
import { runDueAutoPostJobs } from '@/lib/autopostEngine';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    jobId?: unknown;
    forceImmediate?: unknown;
  };

  const store = readWorkspaceStore();
  const result = runDueAutoPostJobs(store, {
    nowIso: new Date().toISOString(),
    trigger: typeof body.jobId === 'string' ? 'manual_run' : 'cron',
    targetJobId: typeof body.jobId === 'string' ? body.jobId : undefined,
    forceImmediate: Boolean(body.forceImmediate),
  });

  writeWorkspaceStore(result.updatedStore);

  return NextResponse.json({
    publishedCount: result.publishedCount,
    executedJobIds: result.executedJobIds,
    newLogs: result.newLogs,
    sites: result.updatedStore.sites,
    jobs: result.updatedStore.jobs,
    logs: result.updatedStore.logs,
  });
}
