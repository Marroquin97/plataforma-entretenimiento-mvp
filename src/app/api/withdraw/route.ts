import { NextResponse } from 'next/server';
export async function POST() { return NextResponse.json({ error: 'Los retiros monetarios no forman parte de PlayZone Free-to-Play.' }, { status: 410 }); }
