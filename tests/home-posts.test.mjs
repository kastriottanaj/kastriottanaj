import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homePosts } from '../src/lib/home-posts.mjs';

const post = (id, day, home = {}) => ({
  id,
  data: { pubDate: new Date(`2026-12-${day}`), home: { featured: false, hide: false, ...home } },
});
const ids = (posts, count) => homePosts(posts, count).map((p) => p.id);

test('the newest post leads, and only as many follow as the section holds', () => {
  const posts = [post('b', '02'), post('e', '05'), post('a', '01'), post('d', '04'), post('c', '03')];
  assert.deepEqual(ids(posts), ['e', 'd', 'c', 'b']);
  assert.deepEqual(posts.map((p) => p.id), ['b', 'e', 'a', 'd', 'c'], 'the input is left in its order');
});

test('a featured post keeps the large spot while newer ones arrive beside it', () => {
  const posts = [post('a', '01', { featured: true }), post('b', '02'), post('c', '03'), post('d', '04'), post('e', '05')];
  assert.deepEqual(ids(posts), ['a', 'e', 'd', 'c']);
});

test('with several featured, the newest of them leads', () => {
  const posts = [post('a', '01', { featured: true }), post('b', '02', { featured: true }), post('c', '03')];
  assert.deepEqual(ids(posts), ['b', 'c', 'a']);
});

test('a hidden post is left out, even a featured one', () => {
  const posts = [post('a', '01'), post('b', '02', { hide: true }), post('c', '03', { hide: true, featured: true })];
  assert.deepEqual(ids(posts), ['a']);
});

test('no posts is an empty section, not a crash', () => {
  assert.deepEqual(ids([]), []);
  assert.deepEqual(ids([post('a', '01', { hide: true })]), []);
});
