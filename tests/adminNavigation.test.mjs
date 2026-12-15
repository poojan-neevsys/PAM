import test from 'node:test';
import assert from 'node:assert/strict';
import { setNavContextSource, topNav } from '../src/layout.ts';

function navFor(groups) {
  setNavContextSource(() => ({ path: '/admin/users', userName: '', groups }));
  return topNav('/admin/users');
}

test('administrators see the administration pages', () => {
  const nav = navFor(['ADMINISTRATORS']);
  assert.match(nav, /href="\/admin\/users"/);
  assert.match(nav, /href="\/admin\/settings"/);
  assert.match(nav, /href="\/admin\/data-load"/);
});

test('USER_MANAGEMENT members see the administration pages', () => {
  const nav = navFor(['USER_MANAGEMENT']);
  assert.match(nav, /href="\/admin\/users"/);
  assert.match(nav, /href="\/admin\/settings"/);
  assert.match(nav, /href="\/admin\/data-load"/);
});

test('users in neither group do not see the administration pages', () => {
  const nav = navFor(['OGM_TECH_USERS']);
  assert.doesNotMatch(nav, /href="\/admin\/(users|settings|data-load)"/);
});
