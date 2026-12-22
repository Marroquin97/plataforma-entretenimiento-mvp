import { NextResponse } from 'next/server';
export async function POST() { return NextResponse.json({ error: 'Las transferencias de dinero real están deshabilitadas.' }, { status: 410 }); }
