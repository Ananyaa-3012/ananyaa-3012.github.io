import { getCollection, type CollectionEntry } from 'astro:content';
import type { SectionId } from '../config/site';

export interface CardLink {
  label: string;
  url: string;
}

export interface CardData {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  chips: string[];
  highlights: string[];
  links: CardLink[];
  /** used by the Courses filter */
  group?: string;
  /** a standalone page for this entry (blog posts) */
  href?: string;
  hasBody: boolean;
  /** icon name from src/lib/icons.ts; defaults to the section's icon */
  icon?: string;
}

type AnyEntry = CollectionEntry<SectionId>;

export interface SectionItem {
  entry: AnyEntry;
  card: CardData;
}

const hasBody = (e: { body?: string }) => !!e.body && e.body.trim().length > 0;
const byOrder = (a: { data: { order: number } }, b: { data: { order: number } }) => a.data.order - b.data.order;

export const formatDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const isPublished = (e: CollectionEntry<'blog'>) => import.meta.env.DEV || !e.data.draft;

export async function getPosts() {
  const posts = await getCollection('blog', isPublished);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export async function loadSection(id: SectionId): Promise<SectionItem[]> {
  switch (id) {
    case 'education':
      return (await getCollection('education')).sort(byOrder).map((e) => ({
        entry: e,
        card: {
          id: e.id,
          title: e.data.title,
          subtitle: e.data.degree,
          meta: [`${e.data.start} – ${e.data.end}`, e.data.location].filter(Boolean).join(' · '),
          chips: [],
          highlights: e.data.highlights,
          links: [],
          hasBody: hasBody(e),
        },
      }));
    case 'experience':
      return (await getCollection('experience')).sort(byOrder).map((e) => ({
        entry: e,
        card: {
          id: e.id,
          title: e.data.title,
          subtitle: e.data.org,
          meta: [`${e.data.start} – ${e.data.end}`, e.data.location].filter(Boolean).join(' · '),
          chips: e.data.tags,
          highlights: [],
          links: e.data.links,
          hasBody: hasBody(e),
        },
      }));
    case 'projects':
      return (await getCollection('projects')).sort(byOrder).map((e) => ({
        entry: e,
        card: {
          id: e.id,
          title: e.data.title,
          subtitle: e.data.summary,
          meta: e.data.period,
          chips: e.data.tech,
          highlights: e.data.highlights,
          links: e.data.links,
          hasBody: hasBody(e),
        },
      }));
    case 'leadership':
      return (await getCollection('leadership')).sort(byOrder).map((e) => ({
        entry: e,
        card: {
          id: e.id,
          title: e.data.title,
          subtitle: e.data.org,
          meta: [`${e.data.start} – ${e.data.end}`, e.data.location].filter(Boolean).join(' · '),
          chips: e.data.tags,
          highlights: e.data.highlights,
          links: [],
          hasBody: hasBody(e),
        },
      }));
    case 'personal':
      return (await getCollection('personal')).sort(byOrder).map((e) => ({
        entry: e,
        card: {
          id: e.id,
          title: e.data.title,
          subtitle: e.data.summary,
          meta: e.data.since,
          chips: e.data.items,
          highlights: e.data.highlights,
          links: e.data.links,
          icon: e.data.icon,
          hasBody: hasBody(e),
        },
      }));
    case 'courses':
      return (await getCollection('courses')).sort(byOrder).map((e) => ({
        entry: e,
        card: {
          id: e.id,
          title: e.data.title,
          subtitle: e.data.institution,
          chips: [],
          highlights: [],
          links: e.data.links,
          group: e.data.institution,
          hasBody: hasBody(e),
        },
      }));
    case 'skills':
      return (await getCollection('skills')).sort(byOrder).map((e) => ({
        entry: e,
        card: {
          id: e.id,
          title: e.data.title,
          chips: e.data.items,
          highlights: [],
          links: [],
          icon: e.data.icon,
          hasBody: hasBody(e),
        },
      }));
    case 'blog':
      return (await getPosts()).map((e) => ({
        entry: e,
        card: {
          id: e.id,
          title: e.data.title + (e.data.draft ? ' (draft)' : ''),
          subtitle: e.data.summary,
          meta: formatDate(e.data.date),
          chips: e.data.tags,
          highlights: [],
          links: [],
          href: `/blog/${e.id}/`,
          hasBody: hasBody(e),
        },
      }));
  }
}
