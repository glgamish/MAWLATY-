export interface WaitingUser {
  userId: string;
  role: 'user' | 'host';
  myCountry?: string;
  myLanguage?: string;
  wantCountry?: string;
  wantLanguage?: string;
  joinedAt: number;
}

const queue = new Map<string, WaitingUser>();
const rooms = new Map<string, string[]>();
const FALLBACK_TIMEOUT = 30_000; // 30 ثانية

function matchScore(a: WaitingUser, b: WaitingUser): number {
  let score = 0;
  if (a.wantCountry && b.myCountry && a.wantCountry === b.myCountry) score += 4;
  if (a.wantLanguage && b.myLanguage && a.wantLanguage === b.myLanguage) score += 2;
  if (b.wantCountry && a.myCountry && b.wantCountry === a.myCountry) score += 4;
  if (b.wantLanguage && a.myLanguage && b.wantLanguage === a.myLanguage) score += 2;
  return score;
}

function isAcceptable(a: WaitingUser, b: WaitingUser, now: number): boolean {
  if (a.role === b.role) return false;
  const score = matchScore(a, b);
  if (score >= 1) return true;

  const aHasFilters = !!(a.wantCountry || a.wantLanguage);
  const bHasFilters = !!(b.wantCountry || b.wantLanguage);
  if (!aHasFilters && !bHasFilters) return true;

  const aOk = !aHasFilters || (now - a.joinedAt) >= FALLBACK_TIMEOUT;
  const bOk = !bHasFilters || (now - b.joinedAt) >= FALLBACK_TIMEOUT;
  return aOk && bOk;
}

export function findBestMatch(
  userId: string,
  role: 'user' | 'host',
  myCountry?: string,
  myLanguage?: string,
  wantCountry?: string,
  wantLanguage?: string
): string | null {
  const now = Date.now();
  let me = queue.get(userId);
  if (me) {
    if (myCountry !== undefined) me.myCountry = myCountry;
    if (myLanguage !== undefined) me.myLanguage = myLanguage;
    if (wantCountry !== undefined) me.wantCountry = wantCountry;
    if (wantLanguage !== undefined) me.wantLanguage = wantLanguage;
  } else {
    me = { userId, role, myCountry, myLanguage, wantCountry, wantLanguage, joinedAt: now };
    queue.set(userId, me);
  }

  let best: WaitingUser | null = null;
  let bestScore = -1;
  for (const u of queue.values()) {
    if (u.userId === userId) continue;
    if (!isAcceptable(me, u, now)) continue;
    const score = matchScore(me, u);
    if (score > bestScore) {
      bestScore = score;
      best = u;
    }
  }
  return best?.userId ?? null;
}

export function acceptMatch(userId: string, partnerId: string): void {
  queue.delete(userId);
  queue.delete(partnerId);
}

export function cancelMatch(userId: string): boolean {
  return queue.delete(userId);
}

export function getQueuedUser(userId: string): WaitingUser | null {
  return queue.get(userId) || null;
}

export function getStats() {
  return {
    waitingCount: queue.size,
    waiting: Array.from(queue.values()).map((u) => ({
      userId: u.userId,
      role: u.role,
      myCountry: u.myCountry,
      myLanguage: u.myLanguage,
      wantCountry: u.wantCountry,
      wantLanguage: u.wantLanguage,
      waitedMs: Date.now() - u.joinedAt,
    })),
  };
}

// ============================================
// Room tracking (restored exports needed by index.ts)
// ============================================
export function trackRoom(roomName: string, userIds: string[]): void {
  rooms.set(roomName, userIds);
}

export function removeRoom(roomName: string): void {
  rooms.delete(roomName);
}

export function getRoomUsers(roomName: string): string[] {
  return rooms.get(roomName) || [];
}

// ============================================
// Simple async mutex for match-making
// ============================================
let _locked = false;
export async function withMatchLock<T>(fn: () => Promise<T>): Promise<T> {
  while (_locked) await new Promise((r) => setTimeout(r, 5));
  _locked = true;
  try {
    return await fn();
  } finally {
    _locked = false;
  }
}