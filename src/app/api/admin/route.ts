import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
function authorized(request:Request){const expected=process.env.ADMIN_TOKEN;return !!expected&&request.headers.get('authorization')===`Bearer ${expected}`;}
export async function GET(request:Request){if(!process.env.ADMIN_TOKEN)return NextResponse.json({error:'ADMIN_TOKEN no está configurado'}, {status:503});if(!authorized(request))return NextResponse.json({error:'No autorizado'},{status:401});try{const [users,clicks]=await Promise.all([prisma.user.count(),prisma.affiliateClick.groupBy({by:['offerId','source','game'],_count:{_all:true},orderBy:{_count:{offerId:'desc'}}})]);return NextResponse.json({ok:true,mode:'FREE_TO_PLAY',users,affiliateClicks:clicks});}catch{return NextResponse.json({error:'Base de datos no disponible.'},{status:503})}}
export async function PATCH(){return NextResponse.json({error:'Los retiros monetarios están deshabilitados.'},{status:410});}
