import { DEFAULT_ROLE, isRoleId, type RoleId } from '@faith/shared';

// 記住上一次選的角色（存在這台裝置的瀏覽器裡），下次打開先幫玩家選好
const KEY = 'faith-journey.role.v1';

export function readRole(): RoleId {
  try {
    const v = localStorage.getItem(KEY);
    if (isRoleId(v)) return v;
  } catch {
    // 讀不到就用預設
  }
  return DEFAULT_ROLE;
}

export function saveRole(role: RoleId) {
  try {
    localStorage.setItem(KEY, role);
  } catch {
    // 存不了也沒關係
  }
}
