import { AccessToken } from 'livekit-server-sdk';
import dotenv from 'dotenv';

dotenv.config();

const API_KEY = process.env.LIVEKIT_API_KEY || 'darty-api-key';
const API_SECRET = process.env.LIVEKIT_API_SECRET;
if (!API_SECRET) {
  throw new Error('LIVEKIT_API_SECRET is required but not set in environment');
}

export function generateToken(roomName: string, identity: string): string {
  const at = new AccessToken(API_KEY, API_SECRET, {
    identity,
  });
  
  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true
  });
  
  return at.toJwt();
}

export function getLiveKitUrl(): string {
  const DEFAULT_URL = 'ws://192.168.1.106:7880';
  const url = process.env.LIVEKIT_URL || DEFAULT_URL;
  
  if (process.env.NODE_ENV === 'production' && 
      !url.startsWith('wss://') && 
      !url.includes('localhost') &&
      !url.includes('192.168.')) {
    return url.startsWith('ws://') ? url.replace('ws://', 'wss://') : `wss://${url}`;
  }
  
  return url;
}