// 伺服器進入點。
import { defineRoom, defineServer } from 'colyseus';
import { ARENA_ROOM, ROOM_NAME } from '@faith/shared';
import { ArenaRoom } from './rooms/ArenaRoom';
import { MissionRoom, services } from './rooms/MissionRoom';
import { GrowthService, InMemoryProfileRepository } from './services/GrowthService';

// 開發階段使用記憶體資料庫；Phase 4 改為 Supabase/PostgreSQL（見 supabase/migrations）。
services.growth = new GrowthService(new InMemoryProfileRepository());

const server = defineServer({
  rooms: {
    // 生存關卡（目前的主要玩法）
    [ARENA_ROOM]: defineRoom(ArenaRoom),
    // 舊版橫向合作驗證場（保留，之後移除）
    [ROOM_NAME]: defineRoom(MissionRoom),
  },
});

const port = Number(process.env.PORT ?? 2567);
await server.listen(port);
console.log(`[faith-journey] 伺服器已啟動 ws://localhost:${port}`);
