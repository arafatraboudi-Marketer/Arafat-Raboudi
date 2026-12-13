import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_PATH = resolve(ROOT, 'assets/data/linkedin-posts.json');
const PROFILE_URL = 'https://www.linkedin.com/in/arafat-raboudi-genc';
const DEFAULT_VERSION = '202611';
const MAX_POSTS = 10;

async function requestJson(url, options, label) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`LinkedIn ${label} request failed with HTTP ${response.status}.`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error(`LinkedIn ${label} returned invalid JSON.`);
  }
}

export async function refreshAccessToken({ clientId, clientSecret, refreshToken }) {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret
  });
  const result = await requestJson('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  }, 'OAuth refresh');
  if (typeof result.access_token !== 'string' || !result.access_token) {
    throw new Error('LinkedIn OAuth refresh response did not contain an access token.');
  }
  return result.access_token;
}

export async function fetchLatestPosts({ accessToken, authorUrn, version = DEFAULT_VERSION }) {
  if (!/^urn:li:person:[A-Za-z0-9_-]+$/.test(authorUrn)) {
    throw new Error('LINKEDIN_AUTHOR_URN must be a LinkedIn person URN.');
  }
  if (!/^\d{6}$/.test(version)) {
    throw new Error('LINKEDIN_VERSION must use the YYYYMM format.');
  }
  const url = new URL('https://api.linkedin.com/rest/posts');
  url.searchParams.set('q', 'author');
  url.searchParams.set('author', authorUrn);
  url.searchParams.set('count', String(MAX_POSTS));
  url.searchParams.set('sortBy', 'CREATED');

  const result = await requestJson(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Linkedin-Version': version,
      'X-Restli-Protocol-Version': '2.0.0',
      'X-RestLi-Method': 'FINDER'
    }
  }, 'Posts API');
  return normalizePosts(result.elements);
}

function attachmentFor(post) {
  const content = post.content || {};
  const attachment = content.media || content.article || content.multiImage || content.poll;
  if (!attachment || typeof attachment !== 'object') return null;
  const title = attachment.title || attachment.question || attachment.description;
  return typeof title === 'string' && title.trim() ? title.trim() : null;
}

export function normalizePosts(elements) {
  if (!Array.isArray(elements)) {
    throw new Error('LinkedIn Posts API response did not contain a posts list.');
  }
  return elements
    .filter(post =>
      post &&
      post.lifecycleState === 'PUBLISHED' &&
      post.visibility === 'PUBLIC' &&
      typeof post.id === 'string' &&
      /^urn:li:(?:ugcPost|share):[A-Za-z0-9_-]+$/.test(post.id)
    )
    .map(post => ({
      id: post.id,
      url: `https://www.linkedin.com/feed/update/${post.id}/`,
      commentary: typeof post.commentary === 'string' ? post.commentary : '',
      attachment: attachmentFor(post),
      createdAt: Number.isFinite(post.createdAt) ? new Date(post.createdAt).toISOString() : null
    }))
    .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0))
    .slice(0, MAX_POSTS);
}

export async function syncFeed(env = process.env) {
  const { LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET, LINKEDIN_REFRESH_TOKEN, LINKEDIN_AUTHOR_URN } = env;
  if (!LINKEDIN_CLIENT_ID || !LINKEDIN_CLIENT_SECRET || !LINKEDIN_REFRESH_TOKEN || !LINKEDIN_AUTHOR_URN) {
    throw new Error('Configure LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET, LINKEDIN_REFRESH_TOKEN, and LINKEDIN_AUTHOR_URN in GitHub Actions secrets.');
  }
  const accessToken = await refreshAccessToken({
    clientId: LINKEDIN_CLIENT_ID,
    clientSecret: LINKEDIN_CLIENT_SECRET,
    refreshToken: LINKEDIN_REFRESH_TOKEN
  });
  const posts = await fetchLatestPosts({
    accessToken,
    authorUrn: LINKEDIN_AUTHOR_URN,
    version: env.LINKEDIN_VERSION || DEFAULT_VERSION
  });
  const output = {
    profileUrl: PROFILE_URL,
    syncedAt: new Date().toISOString(),
    posts
  };
  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  let existing = '';
  try {
    existing = await readFile(OUTPUT_PATH, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (existing) {
    let current;
    try {
      current = JSON.parse(existing);
    } catch {
      throw new Error('Existing LinkedIn feed JSON is invalid; refusing to overwrite it.');
    }
    if (current.profileUrl === output.profileUrl && JSON.stringify(current.posts) === JSON.stringify(posts)) {
      console.log(`LinkedIn feed is unchanged (${posts.length} public posts).`);
      return;
    }
  }
  const next = `${JSON.stringify(output, null, 2)}\n`;
  await writeFile(OUTPUT_PATH, next);
  console.log(`Synced ${posts.length} public LinkedIn posts.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  syncFeed().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
