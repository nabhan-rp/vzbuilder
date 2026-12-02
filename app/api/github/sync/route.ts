import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { sanitizeGitHubRepoName } from '@/lib/codeStudioTransfer';
import { sanitizeArchiveEntryPath } from '@/lib/zipCodec';

const GITHUB_API_BASE = 'https://api.github.com';
const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]{1,100}$/;
const SAFE_BRANCH_RE = /^[a-zA-Z0-9._/-]{1,120}$/;
const MAX_PUSH_FILES = 180;
const MAX_PULL_FILES = 150;
const MAX_SINGLE_FILE_BYTES = 512 * 1024; // 512 KB per text file

interface GitHubSyncRequestBody {
  action?:
    | 'verify_token'
    | 'list_repos'
    | 'create_repo'
    | 'list_branches'
    | 'check_head'
    | 'push'
    | 'pull';
  owner?: string;
  ownerType?: 'personal' | 'org';
  repo?: string;
  branch?: string;
  description?: string;
  isPrivate?: boolean;
  commitMessage?: string;
  files?: Array<{ path: string; content: string }>;
}

function buildGitHubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'VZ-Code-Studio',
    'Content-Type': 'application/json',
  };
}

function isValidSegment(value: string | undefined): value is string {
  return Boolean(value && SAFE_SEGMENT_RE.test(value) && value !== '.' && value !== '..');
}

function isValidBranch(value: string | undefined): value is string {
  return Boolean(
    value &&
      SAFE_BRANCH_RE.test(value) &&
      !value.includes('..') &&
      !value.startsWith('/') &&
      !value.endsWith('/')
  );
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64Utf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

async function ghFetchJson<T>(
  path: string,
  token: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T | null; errorMessage?: string }> {
  const res = await fetch(`${GITHUB_API_BASE}${path}`, {
    ...init,
    headers: {
      ...buildGitHubHeaders(token),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    const msg =
      parsed && typeof parsed === 'object' && 'message' in parsed && typeof (parsed as { message: unknown }).message === 'string'
        ? (parsed as { message: string }).message
        : `GitHub API error (${res.status})`;
    return { ok: false, status: res.status, data: null, errorMessage: msg };
  }
  return { ok: true, status: res.status, data: parsed as T };
}

/**
 * Unified GitHub Sync Proxy API (strictly authenticated via VZ SSO + ephemeral x-github-token).
 * Token is NEVER logged, persisted, or echoed back.
 */
export async function POST(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk menggunakan sinkronisasi GitHub.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const token = req.headers.get('x-github-token')?.trim() ?? '';
    if (!token || token.length < 10) {
      return NextResponse.json(
        { error: 'Token GitHub (OAuth atau Personal Access Token) diperlukan.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const body = (await req.json()) as GitHubSyncRequestBody;
    const action = body.action;

    // 1. Verify token + fetch Personal profile & authorized Organizations
    if (action === 'verify_token') {
      const [userRes, orgsRes] = await Promise.all([
        ghFetchJson<{ login: string; name?: string; avatar_url?: string; html_url?: string }>(
          '/user',
          token
        ),
        ghFetchJson<Array<{ login: string; avatar_url?: string; description?: string | null }>>(
          '/user/orgs?per_page=100',
          token
        ),
      ]);

      if (!userRes.ok || !userRes.data) {
        return NextResponse.json(
          { error: userRes.errorMessage || 'Token GitHub tidak valid atau sudah kedaluwarsa.' },
          { status: 401, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      return NextResponse.json(
        {
          user: {
            login: userRes.data.login,
            name: userRes.data.name || userRes.data.login,
            avatarUrl: userRes.data.avatar_url || '',
            htmlUrl: userRes.data.html_url || '',
          },
          orgs: Array.isArray(orgsRes.data)
            ? orgsRes.data.map((o) => ({
                login: o.login,
                avatarUrl: o.avatar_url || '',
                description: o.description || '',
              }))
            : [],
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 2. List repositories for Personal account or selected Organization
    if (action === 'list_repos') {
      const ownerType = body.ownerType === 'org' ? 'org' : 'personal';
      let endpoint = '/user/repos?affiliation=owner,collaborator&sort=updated&per_page=80';
      if (ownerType === 'org') {
        if (!isValidSegment(body.owner)) {
          return NextResponse.json({ error: 'Nama organisasi GitHub tidak valid.' }, { status: 400 });
        }
        endpoint = `/orgs/${encodeURIComponent(body.owner)}/repos?type=all&sort=updated&per_page=80`;
      }

      const reposRes = await ghFetchJson<
        Array<{
          id: number;
          name: string;
          full_name: string;
          description: string | null;
          private: boolean;
          default_branch: string;
          html_url: string;
          updated_at: string;
          owner?: { login: string; type?: string };
        }>
      >(endpoint, token);

      if (!reposRes.ok || !reposRes.data) {
        return NextResponse.json(
          { error: reposRes.errorMessage || 'Gagal memuat daftar repositori GitHub.' },
          { status: reposRes.status || 400 }
        );
      }

      return NextResponse.json(
        {
          repos: reposRes.data.map((r) => ({
            id: r.id,
            name: r.name,
            fullName: r.full_name,
            owner: r.owner?.login || body.owner || '',
            ownerType: r.owner?.type === 'Organization' ? 'org' : 'personal',
            description: r.description || '',
            isPrivate: Boolean(r.private),
            defaultBranch: r.default_branch || 'main',
            htmlUrl: r.html_url,
            updatedAt: r.updated_at,
          })),
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 3. Auto-create a new repository (Personal OR Organization) with name & description
    if (action === 'create_repo') {
      const cleanName = sanitizeGitHubRepoName(body.repo || '');
      if (!cleanName || !isValidSegment(cleanName)) {
        return NextResponse.json(
          { error: 'Nama repositori tidak valid. Gunakan huruf, angka, tanda hubung, titik, atau underscore.' },
          { status: 400 }
        );
      }
      const ownerType = body.ownerType === 'org' ? 'org' : 'personal';
      let endpoint = '/user/repos';
      if (ownerType === 'org') {
        if (!isValidSegment(body.owner)) {
          return NextResponse.json({ error: 'Nama organisasi tidak valid.' }, { status: 400 });
        }
        endpoint = `/orgs/${encodeURIComponent(body.owner)}/repos`;
      }

      const description = typeof body.description === 'string' ? body.description.trim().slice(0, 260) : '';
      const createRes = await ghFetchJson<{
        id: number;
        name: string;
        full_name: string;
        description: string | null;
        private: boolean;
        default_branch: string;
        html_url: string;
        owner?: { login: string; type?: string };
      }>(endpoint, token, {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          description,
          private: Boolean(body.isPrivate),
          auto_init: true,
        }),
      });

      if (!createRes.ok || !createRes.data) {
        return NextResponse.json(
          {
            error:
              createRes.errorMessage ||
              'Gagal membuat repositori baru di GitHub. Pastikan nama belum dipakai dan izin organisasi sudah disetujui.',
          },
          { status: createRes.status || 400 }
        );
      }

      return NextResponse.json(
        {
          repo: {
            id: createRes.data.id,
            name: createRes.data.name,
            fullName: createRes.data.full_name,
            owner: createRes.data.owner?.login || body.owner || '',
            ownerType: createRes.data.owner?.type === 'Organization' ? 'org' : 'personal',
            description: createRes.data.description || description,
            isPrivate: Boolean(createRes.data.private),
            defaultBranch: createRes.data.default_branch || 'main',
            htmlUrl: createRes.data.html_url,
          },
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Remaining actions require valid owner & repo
    if (!isValidSegment(body.owner) || !isValidSegment(body.repo)) {
      return NextResponse.json(
        { error: 'Parameter owner dan nama repositori GitHub tidak valid.' },
        { status: 400 }
      );
    }
    const owner = encodeURIComponent(body.owner);
    const repo = encodeURIComponent(body.repo);

    // 4. List branches
    if (action === 'list_branches') {
      const branchesRes = await ghFetchJson<Array<{ name: string; commit?: { sha: string } }>>(
        `/repos/${owner}/${repo}/branches?per_page=50`,
        token
      );
      if (!branchesRes.ok || !branchesRes.data) {
        return NextResponse.json(
          { error: branchesRes.errorMessage || 'Gagal memuat daftar branch.' },
          { status: branchesRes.status || 400 }
        );
      }
      return NextResponse.json(
        {
          branches: branchesRes.data.map((b) => ({
            name: b.name,
            sha: b.commit?.sha || '',
          })),
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const branch = isValidBranch(body.branch) ? body.branch : 'main';
    const encodedBranch = branch.split('/').map(encodeURIComponent).join('/');

    // 5. Check remote HEAD commit SHA (for Auto-Detect Pull)
    if (action === 'check_head') {
      const commitRes = await ghFetchJson<{
        sha: string;
        html_url?: string;
        commit?: {
          message?: string;
          author?: { name?: string; date?: string };
        };
      }>(`/repos/${owner}/${repo}/commits/${encodedBranch}`, token);

      if (!commitRes.ok || !commitRes.data) {
        if (commitRes.status === 404 || commitRes.status === 409) {
          return NextResponse.json(
            { emptyRepo: true, headSha: null, message: null, author: null, committedAt: null },
            { headers: { 'Cache-Control': 'no-store' } }
          );
        }
        return NextResponse.json(
          { error: commitRes.errorMessage || 'Gagal mengecek commit terbaru di GitHub.' },
          { status: commitRes.status || 400 }
        );
      }

      return NextResponse.json(
        {
          emptyRepo: false,
          headSha: commitRes.data.sha,
          message: commitRes.data.commit?.message || '',
          author: commitRes.data.commit?.author?.name || '',
          committedAt: commitRes.data.commit?.author?.date || '',
          commitUrl: commitRes.data.html_url || '',
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 6. Push files atomically via Git Data API (with empty-repo bootstrap fallback)
    if (action === 'push') {
      const incoming = Array.isArray(body.files) ? body.files : [];
      if (incoming.length === 0 || incoming.length > MAX_PUSH_FILES) {
        return NextResponse.json(
          { error: `Jumlah berkas push harus antara 1 hingga ${MAX_PUSH_FILES}.` },
          { status: 400 }
        );
      }

      const sanitizedFiles: Array<{ path: string; content: string }> = [];
      for (const file of incoming) {
        const safePath = sanitizeArchiveEntryPath(file.path);
        if (!safePath) continue;
        const content = typeof file.content === 'string' ? file.content : '';
        if (new TextEncoder().encode(content).byteLength > MAX_SINGLE_FILE_BYTES) {
          return NextResponse.json(
            { error: `Berkas "${safePath}" melebihi batas 512 KB per berkas.` },
            { status: 400 }
          );
        }
        sanitizedFiles.push({ path: safePath, content });
      }

      if (sanitizedFiles.length === 0) {
        return NextResponse.json({ error: 'Tidak ada berkas valid untuk di-push.' }, { status: 400 });
      }

      const commitMessage =
        typeof body.commitMessage === 'string' && body.commitMessage.trim()
          ? body.commitMessage.trim().slice(0, 180)
          : `Sync from VZ Code Studio (${new Date().toISOString()})`;

      // Try reading current ref HEAD
      let refRes = await ghFetchJson<{ object?: { sha: string } }>(
        `/repos/${owner}/${repo}/git/ref/heads/${encodedBranch}`,
        token
      );

      // Bootstrap empty repo if no HEAD ref exists yet
      if (!refRes.ok && (refRes.status === 404 || refRes.status === 409)) {
        const initFile = sanitizedFiles[0];
        const bootstrapRes = await ghFetchJson<{ commit?: { sha: string } }>(
          `/repos/${owner}/${repo}/contents/${initFile.path.split('/').map(encodeURIComponent).join('/')}`,
          token,
          {
            method: 'PUT',
            body: JSON.stringify({
              message: `chore: initialize repository (${initFile.path})`,
              content: encodeBase64Utf8(initFile.content),
              branch,
            }),
          }
        );
        if (!bootstrapRes.ok) {
          return NextResponse.json(
            { error: bootstrapRes.errorMessage || 'Gagal menginisialisasi repositori kosong.' },
            { status: bootstrapRes.status || 400 }
          );
        }
        refRes = await ghFetchJson<{ object?: { sha: string } }>(
          `/repos/${owner}/${repo}/git/ref/heads/${encodedBranch}`,
          token
        );
      }

      const parentCommitSha = refRes.data?.object?.sha;
      if (!parentCommitSha) {
        return NextResponse.json(
          { error: refRes.errorMessage || `Branch "${branch}" tidak ditemukan di repositori.` },
          { status: 400 }
        );
      }

      const parentCommit = await ghFetchJson<{ tree?: { sha: string } }>(
        `/repos/${owner}/${repo}/git/commits/${parentCommitSha}`,
        token
      );
      const baseTreeSha = parentCommit.data?.tree?.sha;
      if (!baseTreeSha) {
        return NextResponse.json({ error: 'Gagal membaca tree commit induk di GitHub.' }, { status: 400 });
      }

      // Create tree entries (using inline UTF-8 content to minimize subrequest count on Workers!)
      const treeEntries = sanitizedFiles.map((f) => ({
        path: f.path,
        mode: '100644',
        type: 'blob',
        content: f.content,
      }));

      const newTreeRes = await ghFetchJson<{ sha: string }>(
        `/repos/${owner}/${repo}/git/trees`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            base_tree: baseTreeSha,
            tree: treeEntries,
          }),
        }
      );

      if (!newTreeRes.ok || !newTreeRes.data?.sha) {
        return NextResponse.json(
          { error: newTreeRes.errorMessage || 'Gagal membuat Git tree baru di GitHub.' },
          { status: newTreeRes.status || 400 }
        );
      }

      const newCommitRes = await ghFetchJson<{ sha: string; html_url?: string }>(
        `/repos/${owner}/${repo}/git/commits`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            message: commitMessage,
            tree: newTreeRes.data.sha,
            parents: [parentCommitSha],
          }),
        }
      );

      if (!newCommitRes.ok || !newCommitRes.data?.sha) {
        return NextResponse.json(
          { error: newCommitRes.errorMessage || 'Gagal membuat commit baru di GitHub.' },
          { status: newCommitRes.status || 400 }
        );
      }

      const updateRefRes = await ghFetchJson<{ object?: { sha: string } }>(
        `/repos/${owner}/${repo}/git/refs/heads/${encodedBranch}`,
        token,
        {
          method: 'PATCH',
          body: JSON.stringify({
            sha: newCommitRes.data.sha,
            force: false,
          }),
        }
      );

      if (!updateRefRes.ok) {
        return NextResponse.json(
          {
            error:
              updateRefRes.errorMessage ||
              'Branch di GitHub sudah memiliki commit lebih baru. Jalankan Pull terlebih dahulu sebelum Push.',
          },
          { status: updateRefRes.status || 409 }
        );
      }

      return NextResponse.json(
        {
          pushed: true,
          commitSha: newCommitRes.data.sha,
          commitUrl:
            newCommitRes.data.html_url ||
            `https://github.com/${body.owner}/${body.repo}/commit/${newCommitRes.data.sha}`,
          filesCount: sanitizedFiles.length,
          branch,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 7. Pull files from GitHub branch into Code Studio reconciliation importer
    if (action === 'pull') {
      const commitRes = await ghFetchJson<{
        sha: string;
        commit?: { message?: string; tree?: { sha: string } };
      }>(`/repos/${owner}/${repo}/commits/${encodedBranch}`, token);

      if (!commitRes.ok || !commitRes.data?.sha) {
        return NextResponse.json(
          { error: commitRes.errorMessage || `Gagal membaca HEAD branch "${branch}".` },
          { status: commitRes.status || 400 }
        );
      }

      const treeSha = commitRes.data.commit?.tree?.sha || commitRes.data.sha;
      const treeRes = await ghFetchJson<{
        tree?: Array<{ path: string; type: string; sha: string; size?: number }>;
      }>(`/repos/${owner}/${repo}/git/trees/${treeSha}?recursive=1`, token);

      if (!treeRes.ok || !treeRes.data?.tree) {
        return NextResponse.json(
          { error: treeRes.errorMessage || 'Gagal membaca daftar berkas dari GitHub.' },
          { status: treeRes.status || 400 }
        );
      }

      const eligibleBlobs = treeRes.data.tree
        .filter(
          (entry) =>
            entry.type === 'blob' &&
            (entry.size ?? 0) <= MAX_SINGLE_FILE_BYTES &&
            Boolean(sanitizeArchiveEntryPath(entry.path)) &&
            !entry.path.startsWith('dist/') &&
            !entry.path.startsWith('.git/') &&
            !entry.path.startsWith('node_modules/')
        )
        .slice(0, MAX_PULL_FILES);

      // Fetch blobs in controlled batches of 8 to respect edge subrequest budgets
      const pulledFiles: Array<{ path: string; content: string }> = [];
      for (let i = 0; i < eligibleBlobs.length; i += 8) {
        const batch = eligibleBlobs.slice(i, i + 8);
        const results = await Promise.all(
          batch.map(async (entry) => {
            const blobRes = await ghFetchJson<{ content?: string; encoding?: string }>(
              `/repos/${owner}/${repo}/git/blobs/${entry.sha}`,
              token
            );
            if (!blobRes.ok || !blobRes.data?.content) return null;
            const decoded =
              blobRes.data.encoding === 'base64'
                ? decodeBase64Utf8(blobRes.data.content)
                : blobRes.data.content;
            if (decoded.includes('\0')) return null;
            return { path: entry.path, content: decoded };
          })
        );
        for (const item of results) {
          if (item) pulledFiles.push(item);
        }
      }

      return NextResponse.json(
        {
          pulled: true,
          headSha: commitRes.data.sha,
          commitMessage: commitRes.data.commit?.message || '',
          files: pulledFiles,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json({ error: 'Aksi sinkronisasi GitHub tidak dikenal.' }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat berkomunikasi dengan GitHub API.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
