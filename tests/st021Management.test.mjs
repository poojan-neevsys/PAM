import test from 'node:test';
import assert from 'node:assert/strict';
import { setNavContextSource, topNav } from '../src/layout.ts';

const managementTab = /<summary[^>]*>Management<\/summary>/;

test('Management tab is shown to OGM_TECH_USERS and hidden from other groups', () => {
  setNavContextSource(() => ({ path: '/home', userName: '', groups: ['OGM_TECH_USERS'] }));
  assert.match(topNav('/home'), managementTab);

  setNavContextSource(() => ({ path: '/home', userName: '', groups: ['ADMINISTRATORS'] }));
  assert.doesNotMatch(topNav('/home'), managementTab);
});
