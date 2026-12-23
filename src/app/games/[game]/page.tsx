import { notFound } from 'next/navigation';
import { getGame, gamesCatalog } from '@/config/games-catalog';
import GameRoom from './room';
import EmbedRoom from './embed-room';
export function generateStaticParams() { return gamesCatalog.map(({ id }) => ({ game: id })); }
export default async function GamePage({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  const item = getGame(game);
  if (!item) notFound();
  if (item.type === 'embed') return <EmbedRoom game={item} />;
  return <GameRoom key={item.id} name={item.name} icon={item.icon} kind={item.engine} theme={item.color} />;
}
