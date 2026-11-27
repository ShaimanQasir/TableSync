import { Injectable } from '@nestjs/common';
import { RedisService } from '../../common/redis/redis.service';
import { isActive, nextWake, type Match } from './match';

const TTL_SEC = 3 * 60 * 60;
const DEADLINES = 'game:deadlines';
const matchKey = (id: string) => `game:match:${id}`;
const sessionKey = (sessionId: string) => `game:session:${sessionId}`;

/**
 * Compare-and-set in one atomic step: the match is saved only if nobody saved it since it was read, so two moves arriving
 * together can never overwrite each other, even with several API instances. A new match (expected version 0) is also
 * refused when the table already has the most active matches allowed. Returns 1 saved, 0 changed meanwhile, -1 gone,
 * -2 table full.
 */
const SAVE_LUA = `
local current = redis.call('GET', KEYS[1])
if ARGV[1] == '0' then
  if current then return 0 end
  if redis.call('SCARD', KEYS[2]) >= tonumber(ARGV[7]) then return -2 end
else
  if not current then return -1 end
  if cjson.decode(current).version ~= tonumber(ARGV[1]) then return 0 end
end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
if ARGV[6] == '1' then
  redis.call('SADD', KEYS[2], ARGV[4])
else
  redis.call('SREM', KEYS[2], ARGV[4])
end
redis.call('EXPIRE', KEYS[2], ARGV[3])
if ARGV[5] == '' then
  redis.call('ZREM', KEYS[3], ARGV[4])
else
  redis.call('ZADD', KEYS[3], ARGV[5], ARGV[4])
end
return 1
`;

export type SaveResult = 'saved' | 'changed' | 'gone' | 'full';

@Injectable()
export class MatchStore {
  constructor(private readonly redis: RedisService) {}

  async get(matchId: string): Promise<Match | null> {
    const raw = await this.redis.client.get(matchKey(matchId));
    return raw ? (JSON.parse(raw) as Match) : null;
  }

  /** The table's matches that are waiting or being played, oldest first. */
  async active(sessionId: string): Promise<Match[]> {
    const ids = await this.redis.client.smembers(sessionKey(sessionId));
    const matches: Match[] = [];
    for (const id of ids) {
      const match = await this.get(id);
      if (match && isActive(match)) matches.push(match);
      else await this.redis.client.srem(sessionKey(sessionId), id);
    }
    return matches.sort((a, b) => a.createdAt - b.createdAt);
  }

  /** Saves a match read at `match.version`, raising the version by one when it succeeds. */
  async save(match: Match, maxActive = 0): Promise<SaveResult> {
    const expected = match.version;
    const next = { ...match, version: expected + 1 };
    const wake = nextWake(next);
    const result = Number(
      await this.redis.client.eval(
        SAVE_LUA, 3, matchKey(match.id), sessionKey(match.sessionId), DEADLINES,
        String(expected), JSON.stringify(next), String(TTL_SEC), match.id, wake === null ? '' : String(wake), isActive(next) ? '1' : '0', String(maxActive),
      ),
    );
    if (result === 1) {
      match.version = next.version;
      return 'saved';
    }
    return result === 0 ? 'changed' : result === -2 ? 'full' : 'gone';
  }

  /** Matches whose next deadline has passed. */
  due(now: number): Promise<string[]> {
    return this.redis.client.zrangebyscore(DEADLINES, 0, now, 'LIMIT', 0, 50);
  }

  async forget(matchId: string): Promise<void> {
    await this.redis.client.zrem(DEADLINES, matchId);
  }
}
