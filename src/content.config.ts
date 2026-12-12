import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const folder = (name: string) => glob({ pattern: '**/*.md', base: `./src/content/${name}` });

const link = z.object({ label: z.string(), url: z.string() });

const education = defineCollection({
  loader: folder('education'),
  schema: z.object({
    title: z.string(),
    degree: z.string(),
    location: z.string().optional(),
    start: z.string(),
    end: z.string(),
    highlights: z.array(z.string()).default([]),
    order: z.number().default(0),
  }),
});

const experience = defineCollection({
  loader: folder('experience'),
  schema: z.object({
    title: z.string(),
    org: z.string(),
    location: z.string().optional(),
    start: z.string(),
    end: z.string(),
    tags: z.array(z.string()).default([]),
    links: z.array(link).default([]),
    order: z.number().default(0),
  }),
});

const leadership = defineCollection({
  loader: folder('leadership'),
  schema: z.object({
    title: z.string(),
    org: z.string(),
    location: z.string().optional(),
    start: z.string(),
    end: z.string(),
    tags: z.array(z.string()).default([]),
    highlights: z.array(z.string()).default([]),
    order: z.number().default(0),
  }),
});

const personal = defineCollection({
  loader: folder('personal'),
  schema: z.object({
    title: z.string(),
    summary: z.string().optional(),
    since: z.string().optional(),
    icon: z.string().optional(),
    items: z.array(z.string()).default([]),
    highlights: z.array(z.string()).default([]),
    links: z.array(link).default([]),
    order: z.number().default(0),
  }),
});

const projects = defineCollection({
  loader: folder('projects'),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    tech: z.array(z.string()).default([]),
    period: z.string().optional(),
    highlights: z.array(z.string()).default([]),
    links: z.array(link).default([]),
    order: z.number().default(0),
  }),
});

const courses = defineCollection({
  loader: folder('courses'),
  schema: z.object({
    title: z.string(),
    institution: z.string(),
    links: z.array(link).default([]),
    order: z.number().default(0),
  }),
});

const skills = defineCollection({
  loader: folder('skills'),
  schema: z.object({
    title: z.string(),
    icon: z.string().optional(),
    items: z.array(z.string()).default([]),
    order: z.number().default(0),
  }),
});

const blog = defineCollection({
  loader: folder('blog'),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string().default(''),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { education, experience, projects, leadership, courses, personal, skills, blog };
