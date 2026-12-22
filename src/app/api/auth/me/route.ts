import { NextResponse } from 'next/server';
import { currentUser, publicUser } from '@/lib/auth';
export async function GET() { try { const user = await currentUser(); return NextResponse.json({ authenticated: !!user, user: user ? publicUser(user) : null }); } catch { return NextResponse.json({ error: 'Servicio temporalmente no disponible.' }, { status: 503 }); } }
