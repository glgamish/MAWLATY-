import type { Request, Response, NextFunction } from 'express';
import { supabase } from './supabase';

export interface AuthedRequest extends Request {
  userId?: string;
  userRole?: string;
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const auth = req.headers['authorization'];
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'missing auth token' });
  }
  const token = auth.slice(7);

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return res.status(401).json({ error: 'invalid token' });
  }

  const { data: wallet } = await supabase
    .from('wallets')
    .select('role')
    .eq('user_id', data.user.id)
    .maybeSingle();

  req.userId = data.user.id;
  req.userRole = wallet?.role || 'user';
  next();
}

export async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.userId) return res.status(401).json({ error: 'unauthenticated' });
  if (!['admin', 'supervisor', 'moderator'].includes(req.userRole || '')) {
    return res.status(403).json({ error: 'forbidden' });
  }
  next();
}