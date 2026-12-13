import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchLatestPosts, normalizePosts, refreshAccessToken } from '../scripts/sync-linkedin-feed.mjs';

test('normalizes only public, published LinkedIn posts', () => {
  const posts = normalizePosts([
    {
      id: 'urn:li:ugcPost:123',
      lifecycleState: 'PUBLISHED',
      visibility: 'PUBLIC',
      commentary: 'A new post',
      createdAt: 2000,
      content: { media: { title: 'A project photo' } }
    },
    {
      id: 'urn:li:share:456',
      lifecycleState: 'PUBLISHED',
      visibility: 'CONNECTIONS',
      commentary: 'Private post',
      createdAt: 3000
    },
    {
      id: 'urn:li:share:789',
      lifecycleState: 'DRAFT',
      visibility: 'PUBLIC',
      commentary: 'Draft',
      createdAt: 4000
    }
  ]);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].commentary, 'A new post');
  assert.equal(posts[0].attachment, 'A project photo');
  assert.equal(posts[0].url, 'https://www.linkedin.com/feed/update/urn:li:ugcPost:123/');
});

test('refreshes OAuth access tokens using form-encoded credentials', async () => {
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url: String(url), options };
    return new Response(JSON.stringify({ access_token: 'fresh-token', expires_in: 3600 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  try {
    const token = await refreshAccessToken({
      clientId: 'client',
      clientSecret: 'secret',
      refreshToken: 'refresh'
    });
    assert.equal(token, 'fresh-token');
    assert.equal(request.url, 'https://www.linkedin.com/oauth/v2/accessToken');
    assert.equal(request.options.headers['Content-Type'], 'application/x-www-form-urlencoded');
    assert.equal(request.options.body.get('grant_type'), 'refresh_token');
    assert.equal(request.options.body.get('client_secret'), 'secret');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('requests the current member posts with LinkedIn REST headers', async () => {
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url: new URL(url), options };
    return new Response(JSON.stringify({
      elements: [{
        id: 'urn:li:share:123',
        lifecycleState: 'PUBLISHED',
        visibility: 'PUBLIC',
        commentary: 'Hello',
        createdAt: 1000
      }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const posts = await fetchLatestPosts({
      accessToken: 'access-token',
      authorUrn: 'urn:li:person:member-id',
      version: '202611'
    });
    assert.equal(posts.length, 1);
    assert.equal(request.url.pathname, '/rest/posts');
    assert.equal(request.url.searchParams.get('q'), 'author');
    assert.equal(request.url.searchParams.get('author'), 'urn:li:person:member-id');
    assert.equal(request.options.headers.Authorization, 'Bearer access-token');
    assert.equal(request.options.headers['Linkedin-Version'], '202611');
    assert.equal(request.options.headers['X-Restli-Protocol-Version'], '2.0.0');
    assert.equal(request.options.headers['X-RestLi-Method'], 'FINDER');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
