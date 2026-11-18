import {execFileSync} from 'node:child_process';
import {describe,it,expect} from 'vitest';
describe.skipIf(process.env['GAME_PLAN_SQL_TEST']!=='1')('disposable Game Plan database authorization',()=>{
 it('enforces manager/rep/owner, local-day publication, 25-call targets, acknowledgments, progress, retry and tenant isolation',()=>{
  const result=execFileSync('psql',['-h','/tmp/game-plan/socket','-p','55439','-U','lovable','-d','postgres','-v','ON_ERROR_STOP=1','-f','src/lib/game-plan/authorization.fixture.sql'],{encoding:'utf8'});expect(result).toContain('GAME PLAN AUTHORIZATION PASSED');
 });
});