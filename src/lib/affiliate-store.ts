import { prisma } from '@/lib/prisma';
import { affiliates } from '@/config/affiliates';
import { affiliatePublicationIssue } from '@/lib/affiliate-types';

// Stable IDs preserve historical click reports. Concurrent initial reads cannot duplicate slots.
// Existing records (including disabled ones) are never overwritten by the defaults.
export async function seedAffiliateOffers() {
  if (await prisma.affiliateOffer.count() !== 0) return;
  await prisma.affiliateOffer.createMany({
    data: affiliates.map((offer, index) => ({
      id: offer.id, slot: index + 1, title: offer.title, badge: offer.badge,
      description: offer.description, promoCode: offer.code, url: offer.url,
      ctaText: offer.cta, legalNote: offer.legalNote, isActive: false,
    })),
    skipDuplicates: true,
  });
}

export async function getActiveAffiliateOffers() {
  await seedAffiliateOffers();
  const offers = await prisma.affiliateOffer.findMany({
    where: { isActive: true }, orderBy: { slot: 'asc' },
    select: { id: true, slot: true, title: true, badge: true, description: true,
      promoCode: true, url: true, ctaText: true, legalNote: true },
  });
  return offers.filter(offer => affiliatePublicationIssue(offer) === null);
}
