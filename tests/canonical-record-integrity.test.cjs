const { test } = require('node:test');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
test('canonical question records and original paper sequences match the frozen B003 baseline', () => {
  execFileSync('python3', ['scripts/audit-canonical-records.py', '--check'], { cwd: path.resolve(__dirname, '..'), stdio: 'pipe' });
});
