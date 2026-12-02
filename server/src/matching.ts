let waitingUsers: string[] = [];
let rooms: Record<string, string[]> = {};

export function findMatch(userId: string): string | null {
  // إزالة المستخدم من الطابور إذا كان موجوداً مسبقاً (لمنع التكرار)
  waitingUsers = waitingUsers.filter(id => id !== userId);

  if (waitingUsers.length > 0) {
    const matchedUserId = waitingUsers.shift()!;
    return matchedUserId;
  } else {
    waitingUsers.push(userId);
    return null;
  }
}

export function cancelMatch(userId: string): boolean {
  const initialLength = waitingUsers.length;
  waitingUsers = waitingUsers.filter(id => id !== userId);
  return waitingUsers.length < initialLength;
}

export function trackRoom(roomName: string, users: string[]) {
  rooms[roomName] = users;
}

export function removeRoom(roomName: string) {
  delete rooms[roomName];
}

export function getStats() {
  return { waiting: waitingUsers.length, rooms: Object.keys(rooms).length };
}