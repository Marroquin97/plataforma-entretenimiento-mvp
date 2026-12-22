import { NextResponse } from 'next/server';
import { currentUser, publicUser } from '@/lib/auth';
export async function GET() { const user = await currentUser(); return NextResponse.json({ authenticated: !!user, user: user ? publicUser(user) : null }); }
