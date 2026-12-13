/**
 * One-time content update for the Roman Theatre tour: real photographs in
 * place of the generated placeholders, the vaulted passage scene, the stage
 * scene removed, and the Wikimedia panorama on the home page.
 *
 * Runs on every boot from the seed and does nothing once applied (the tour's
 * settings record it). It only touches this tour's scenes, their markers and
 * the media it adds; everything else an editor made is left as it is. Each
 * step finds before it creates, so a boot that dies half-way is finished by
 * the next one.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '../../index';
import {
  destinations,
  hotspots,
  hotspotTranslations,
  mediaAssets,
  mediaTranslations,
  pointsOfInterest,
  sceneLinks,
  scenePois,
  scenes,
  sceneTranslations,
  tours,
} from '../../schema';
import { ingestMedia } from '../../../media/ingest';

const PATCH = 'jableh-photos-2026-12';

type Text = { ar: string; en: string };

const MEDIA = {
  stage: {
    file: 'stage.webp',
    name: 'jableh-theatre-approach.webp',
    kind: 'image',
    alt: {
      ar: 'المسرح الروماني في جبلة من جهة الخشبة، والمدرّج في الخلفية',
      en: 'The Roman Theatre of Jableh seen from the stage side, the seating beyond',
    },
  },
  orchestra: {
    file: 'orchestra.webp',
    name: 'jableh-theatre-orchestra.webp',
    kind: 'image',
    alt: {
      ar: 'أرضية الأوركسترا المرصوفة وقد غطّاها العشب أمام الصفوف الأولى',
      en: 'The paved orchestra floor, grown over with grass, before the first rows',
    },
  },
  passage: {
    file: 'vaulted-passage.webp',
    name: 'jableh-theatre-passage.webp',
    kind: 'image',
    alt: {
      ar: 'درج حجري داخل ممر مقبّب يصعد نحو المدرّج',
      en: 'Stone steps in a vaulted passage climbing toward the seating',
    },
  },
  cavea: {
    file: 'upper-seating.webp',
    name: 'jableh-theatre-upper-seating.webp',
    kind: 'image',
    alt: {
      ar: 'المدرّج والأوركسترا من أعلى الصفوف، والمدينة خلفهما',
      en: 'The seating and orchestra from the top rows, with the town beyond',
    },
  },
  hero: {
    file: 'theatre-panorama.jpg',
    name: 'jableh-roman-theatre-panorama.jpg',
    kind: 'panorama',
    alt: {
      ar: 'منظر بانورامي لمدرّج المسرح الروماني في جبلة',
      en: 'Panoramic view of the seating of the Roman Theatre of Jableh',
    },
    caption: { ar: 'تصوير Dosseman، رخصة CC BY-SA 4.0', en: 'Photo: Dosseman, CC BY-SA 4.0' },
  },
} satisfies Record<string, { file: string; name: string; kind: 'image' | 'panorama'; alt: Text; caption?: Text }>;

/** The scene each photo belongs to, its lens, and its place in the tour. */
const SCENES = [
  {
    slug: 'entrance',
    media: 'stage',
    position: 0,
    view: { yaw: 0, pitch: -2, fov: 78, haov: 140, vaov: 65, vcenter: -4 },
    title: { ar: 'الخشبة', en: 'The stage' },
    summary: {
      ar: 'نقطة البداية عند الخشبة، والمدرّج أمامك.',
      en: 'The starting point at the stage, with the seating ahead.',
    },
  },
  {
    slug: 'vaulted-passage',
    media: 'passage',
    position: 1,
    view: { yaw: 0, pitch: 5, fov: 82, haov: 57, vaov: 72, vcenter: 5, flat: true },
    title: { ar: 'الممر المقبّب', en: 'The vaulted passage' },
    summary: {
      ar: 'درج حجري تحت قبو يصعد نحو صفوف المدرّج.',
      en: 'Stone steps under a vault, climbing toward the seating.',
    },
    description: {
      ar: 'ممر مسقوف بقبو من الحجر، يصعد درجه نحو الضوء ونحو صفوف المدرّج.',
      en: 'A passage roofed with a stone vault, its steps climbing toward the light and the rows of seats.',
    },
  },
  {
    slug: 'orchestra',
    media: 'orchestra',
    position: 2,
    view: { yaw: 0, pitch: -28, fov: 82, haov: 72, vaov: 57, vcenter: -28, flat: true },
  },
  {
    slug: 'cavea',
    media: 'cavea',
    position: 3,
    view: { yaw: 0, pitch: -28, fov: 82, haov: 106, vaov: 90, vcenter: -28, flat: true },
  },
] as const;

const LINKS: [string, string][] = [
  ['entrance', 'vaulted-passage'],
  ['vaulted-passage', 'entrance'],
  ['vaulted-passage', 'cavea'],
  ['cavea', 'vaulted-passage'],
];

/**
 * Markers, keyed by what they point at: a scene slug for navigation, a POI
 * slug for points of interest. An existing marker is moved and relabelled;
 * a missing one is created.
 */
const MARKERS: {
  scene: string;
  type: 'navigate' | 'poi' | 'info';
  target?: string;
  yaw: number;
  pitch: number;
  icon: string;
  style: string;
  label: Text;
}[] = [
  { scene: 'entrance', type: 'navigate', target: 'orchestra', yaw: 7, pitch: -11, icon: 'arrow', style: 'arrow', label: { ar: 'إلى ساحة الأوركسترا', en: 'To the orchestra' } },
  { scene: 'entrance', type: 'poi', target: 'vaulted-entrances', yaw: 40, pitch: 5, icon: 'column', style: 'pin', label: { ar: 'المداخل المقببة', en: 'The vaulted entrances' } },
  { scene: 'entrance', type: 'info', yaw: -32, pitch: 14, icon: 'info', style: 'pulse', label: { ar: 'كيف تتنقّل', en: 'How to move around' } },
  { scene: 'entrance', type: 'navigate', target: 'vaulted-passage', yaw: 35, pitch: 0, icon: 'arrow', style: 'arrow', label: { ar: 'إلى الممر المقبّب', en: 'Into the vaulted passage' } },
  { scene: 'vaulted-passage', type: 'navigate', target: 'cavea', yaw: 2.9, pitch: 8.3, icon: 'arrow', style: 'arrow', label: { ar: 'صعوداً إلى أعلى المدرّج', en: 'Up to the top of the seating' } },
  { scene: 'vaulted-passage', type: 'poi', target: 'vaulted-entrances', yaw: -6.4, pitch: 19.5, icon: 'column', style: 'pin', label: { ar: 'المداخل المقببة', en: 'The vaulted entrances' } },
  { scene: 'vaulted-passage', type: 'navigate', target: 'entrance', yaw: 0, pitch: -10.4, icon: 'arrow', style: 'arrow', label: { ar: 'عودة إلى الخشبة', en: 'Back to the stage' } },
  { scene: 'orchestra', type: 'poi', target: 'orchestra', yaw: 0, pitch: -30.1, icon: 'stage', style: 'pin', label: { ar: 'الأوركسترا', en: 'The orchestra' } },
  { scene: 'orchestra', type: 'poi', target: 'cavea', yaw: 11.6, pitch: -7.2, icon: 'column', style: 'pin', label: { ar: 'المدرّج', en: 'The cavea' } },
  { scene: 'orchestra', type: 'navigate', target: 'cavea', yaw: -16.8, pitch: -7.1, icon: 'arrow', style: 'arrow', label: { ar: 'إلى أعلى المدرّج', en: 'Up to the seating' } },
  { scene: 'orchestra', type: 'navigate', target: 'entrance', yaw: 27, pitch: -44.6, icon: 'arrow', style: 'arrow', label: { ar: 'عودة إلى الخشبة', en: 'Back to the stage' } },
  { scene: 'cavea', type: 'poi', target: 'cavea', yaw: 35, pitch: -26.9, icon: 'column', style: 'pin', label: { ar: 'صفوف الجلوس', en: 'The seating tiers' } },
  { scene: 'cavea', type: 'navigate', target: 'orchestra', yaw: -9.1, pitch: -34.5, icon: 'arrow', style: 'arrow', label: { ar: 'النزول إلى الأوركسترا', en: 'Down to the orchestra' } },
  { scene: 'cavea', type: 'navigate', target: 'vaulted-passage', yaw: -50.5, pitch: -46.6, icon: 'arrow', style: 'arrow', label: { ar: 'النزول عبر الممر المقبّب', en: 'Down through the vaulted passage' } },
];

const asset = (file: string) => fileURLToPath(new URL(`../assets/jableh/${file}`, import.meta.url));

export async function applyJablehPhotos(destinationSlug: string, tourSlug: string) {
  const db = await getDb();

  const [tour] = await db
    .select({ id: tours.id, settings: tours.settings })
    .from(tours)
    .innerJoin(destinations, eq(destinations.id, tours.destinationId))
    .where(and(eq(destinations.slug, destinationSlug), eq(tours.slug, tourSlug)))
    .limit(1);
  if (!tour) return;
  const applied = Array.isArray(tour.settings.appliedPatches) ? (tour.settings.appliedPatches as string[]) : [];
  if (applied.includes(PATCH)) return;

  const sceneRows = await db.select().from(scenes).where(eq(scenes.tourId, tour.id));
  const sceneId = new Map(sceneRows.map((s) => [s.slug, s.id]));
  for (const slug of ['entrance', 'orchestra', 'cavea']) {
    if (!sceneId.has(slug)) {
      console.log(`· ${PATCH}: the tour has no "${slug}" scene — leaving it as it is`);
      return;
    }
  }
  console.log(`· ${PATCH}: updating the theatre tour`);

  // Media, found by file name first so a retry does not upload twice.
  const mediaId = new Map<string, string>();
  for (const [key, m] of Object.entries(MEDIA)) {
    const [found] = await db
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .where(eq(mediaAssets.originalFilename, m.name))
      .limit(1);
    if (found) {
      mediaId.set(key, found.id);
      continue;
    }
    const row = await ingestMedia(await readFile(asset(m.file)), { kind: m.kind, filename: m.name });
    const caption = 'caption' in m ? m.caption : undefined;
    await db.insert(mediaTranslations).values([
      { mediaId: row.id, locale: 'ar', altText: m.alt.ar, caption: caption?.ar ?? null },
      { mediaId: row.id, locale: 'en', altText: m.alt.en, caption: caption?.en ?? null },
    ]);
    mediaId.set(key, row.id);
  }

  // The stage scene goes, with the markers elsewhere that led to it.
  const stage = sceneId.get('stage');
  if (stage) {
    await db.delete(hotspots).where(sql`${hotspots.actionPayload}->>'sceneId' = ${stage}`);
    await db.delete(scenes).where(eq(scenes.id, stage));
  }

  const [vaulted] = await db
    .select({ id: pointsOfInterest.id })
    .from(pointsOfInterest)
    .where(eq(pointsOfInterest.slug, 'vaulted-entrances'))
    .limit(1);

  for (const s of SCENES) {
    const background = mediaId.get(s.media)!;
    let id = sceneId.get(s.slug);
    if (id) {
      await db
        .update(scenes)
        .set({ backgroundMediaId: background, thumbnailMediaId: background, view: s.view, position: s.position, updatedAt: new Date() })
        .where(eq(scenes.id, id));
    } else {
      const [row] = await db
        .insert(scenes)
        .values({
          tourId: tour.id,
          slug: s.slug,
          kind: 'panorama',
          status: 'published',
          backgroundMediaId: background,
          thumbnailMediaId: background,
          view: s.view,
          position: s.position,
        })
        .returning();
      id = row!.id;
      sceneId.set(s.slug, id);
      if (vaulted) await db.insert(scenePois).values({ sceneId: id, poiId: vaulted.id }).onConflictDoNothing();
    }
    if ('title' in s) {
      for (const locale of ['ar', 'en'] as const) {
        const values = {
          title: s.title[locale],
          summary: s.summary[locale],
          ...('description' in s ? { description: s.description[locale] } : {}),
        };
        await db
          .insert(sceneTranslations)
          .values({ sceneId: id, locale, ...values })
          .onConflictDoUpdate({ target: [sceneTranslations.sceneId, sceneTranslations.locale], set: values });
      }
    }
  }

  for (const [index, [from, to]] of LINKS.entries()) {
    await db
      .insert(sceneLinks)
      .values({ fromSceneId: sceneId.get(from)!, toSceneId: sceneId.get(to)!, position: 10 + index })
      .onConflictDoNothing();
  }

  const poiId = new Map(
    (await db.select({ id: pointsOfInterest.id, slug: pointsOfInterest.slug }).from(pointsOfInterest)).map((p) => [p.slug, p.id]),
  );
  for (const [index, m] of MARKERS.entries()) {
    const scene = sceneId.get(m.scene)!;
    const payload =
      m.type === 'navigate' ? { sceneId: sceneId.get(m.target!)! } : m.type === 'poi' ? { poiId: poiId.get(m.target!) } : {};
    if (m.type === 'poi' && !payload.poiId) continue;

    const existing = await db.select().from(hotspots).where(and(eq(hotspots.sceneId, scene), eq(hotspots.actionType, m.type)));
    const match = existing.find((h) =>
      m.type === 'navigate'
        ? h.actionPayload.sceneId === payload.sceneId
        : m.type === 'poi'
          ? h.actionPayload.poiId === payload.poiId
          : true,
    );
    let id = match?.id;
    if (id) {
      await db.update(hotspots).set({ yawDeg: m.yaw, pitchDeg: m.pitch, updatedAt: new Date() }).where(eq(hotspots.id, id));
    } else {
      const [row] = await db
        .insert(hotspots)
        .values({
          sceneId: scene,
          actionType: m.type,
          actionPayload: payload,
          yawDeg: m.yaw,
          pitchDeg: m.pitch,
          icon: m.icon,
          style: m.style,
          status: 'published',
          position: 100 + index,
        })
        .returning();
      id = row!.id;
    }
    for (const locale of ['ar', 'en'] as const) {
      await db
        .insert(hotspotTranslations)
        .values({ hotspotId: id, locale, label: m.label[locale] })
        .onConflictDoUpdate({
          target: [hotspotTranslations.hotspotId, hotspotTranslations.locale],
          set: { label: m.label[locale] },
        });
    }
  }

  await db
    .update(tours)
    .set({
      settings: { ...tour.settings, heroMediaId: mediaId.get('hero'), appliedPatches: [...applied, PATCH] },
      updatedAt: new Date(),
    })
    .where(eq(tours.id, tour.id));
  console.log(`· ${PATCH}: done`);
}
