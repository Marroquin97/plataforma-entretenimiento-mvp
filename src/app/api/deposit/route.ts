import { NextResponse } from 'next/server';
export async function POST() { return NextResponse.json({ error: 'Los depósitos monetarios están deshabilitados. Usa Recarga Gratis de Fichas.' }, { status: 410 }); }
