import { execFileSync } from 'node:child_process';
import { describe, it, expect } from 'vitest';
// Explicitly opt into the disposable PostgreSQL fixture, never the application database.
const enabled = process.env['STAFF_CHAT_SQL_TEST'] === '1';
describe.skipIf(!enabled)('isolated staff chat database authorization', () => {
  it('enforces manager calling, tenant/participant privacy, fan-out, retries and replies', () => {
    const output = execFileSync('psql', ['-h','/tmp/staff-chat-sock','-p','55439','-U','lovable','-d','postgres','-v','ON_ERROR_STOP=1','-f','src/lib/staff-chat/authorization.fixture.sql'], { encoding: 'utf8' });
    expect(output).toContain('STAFF CHAT AUTHORIZATION PASSED');
  });
});