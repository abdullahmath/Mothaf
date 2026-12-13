import 'server-only';

import { and, asc, eq, inArray } from 'drizzle-orm';
import { getDb } from '../../db';
import {
  destinations,
  mediaAssets,
  mediaTranslations,
  scenes,
  tours,
} from '../../db/schema';
import { toMediaDTO } from '../../media/urls';
import type { MediaDTO } from '@/lib/tour/types';
import type { AppLocale } from '@/lib/i18n/config';
import { mergeTranslations } from '../i18n/resolve';
import { CACHE_TAGS, cachedRead } from './cache';

/**
 * Picks the panorama for the home page hero.
 *
 * The first published panoramic start scene, ordered the way an editor
 * arranged the destinations. Choosing it by ordering rather than by a
 * `featured` flag keeps one fewer piece of state for someone to forget to
 * update — the destination an editor put first is the one they want first.
 */
async function getHeroSceneUncached(locale: AppLocale): Promise<{
  media: MediaDTO;
  view: Record<string, unknown>;
  destinationSlug: string;
  tourSlug: string;
} | null> {
  const db = await getDb();

  const [row] = await db
    .select({
      asset: mediaAssets,
      view: scenes.view,
      tourSettings: tours.settings,
      destinationSlug: destinations.slug,
      tourSlug: tours.slug,
      defaultLocale: destinations.defaultLocale,
    })
    .from(scenes)
    .innerJoin(tours, eq(tours.id, scenes.tourId))
    .innerJoin(destinations, eq(destinations.id, tours.destinationId))
    .innerJoin(mediaAssets, eq(mediaAssets.id, scenes.backgroundMediaId))
    .where(
      and(
        eq(scenes.status, 'published'),
        eq(scenes.kind, 'panorama'),
        eq(scenes.isStart, true),
        eq(tours.status, 'published'),
        eq(destinations.status, 'published'),
        // A partial panorama is stored as an image; the scene's view says how much it covers.
        inArray(mediaAssets.kind, ['panorama', 'image']),
      ),
    )
    .orderBy(asc(destinations.position), asc(tours.position))
    .limit(1);

  if (!row) return null;

  // A tour may name its own home-page panorama (settings.heroMediaId) instead
  // of showing its start scene; it is a full sphere, so no scene view applies.
  const heroId = row.tourSettings.heroMediaId;
  const [heroAsset] =
    typeof heroId === 'string'
      ? await db
          .select()
          .from(mediaAssets)
          .where(and(eq(mediaAssets.id, heroId), eq(mediaAssets.kind, 'panorama')))
          .limit(1)
      : [];
  const asset = heroAsset ?? row.asset;

  const translations = await db
    .select()
    .from(mediaTranslations)
    .where(eq(mediaTranslations.mediaId, asset.id));

  return {
    media: toMediaDTO(asset, mergeTranslations(translations, locale, row.defaultLocale)),
    view: heroAsset ? {} : row.view,
    destinationSlug: row.destinationSlug,
    tourSlug: row.tourSlug,
  };
}

export const getHeroScene = cachedRead(getHeroSceneUncached, ['getHeroScene'], [
  CACHE_TAGS.destinations,
  CACHE_TAGS.tours,
]);
