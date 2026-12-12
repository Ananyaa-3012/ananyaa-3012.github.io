export const SITE = {
  name: 'Ananyaa S',
  tagline: 'AI researcher bridging machine learning and cybersecurity, using LLMs to reverse engineer firmware and binaries.',
  description:
    'Portfolio and blog of Ananyaa S, an AI researcher at IIT Madras using LLMs to reverse engineer firmware and binaries.',
  email: 'ananyaas1230@gmail.com',
  github: 'https://github.com/Ananyaa-3012',
  linkedin: 'https://www.linkedin.com/in/ananyaa-s-03a9b7254/',
  // Put a PDF at public/resume.pdf and set this to '/resume.pdf' to show "Resume" in the File menu.
  resume: null as string | null,
};

/**
 * The tabs in the ribbon. To add a section:
 *   1. add a line here,
 *   2. add a collection with the same id in src/content.config.ts,
 *   3. add a case for it in src/lib/cards.ts,
 *   4. put .md files in src/content/<id>/.
 */
export const SECTIONS = [
  { id: 'education', label: 'Education', blurb: 'Where I have studied.' },
  { id: 'experience', label: 'Experience', blurb: '' },
  { id: 'projects', label: 'Projects', blurb: 'Things I have built.' },
  { id: 'courses', label: 'Courses', blurb: 'Coursework from both of my degrees.' },
  { id: 'skills', label: 'Skills', blurb: 'Languages, tools and everything in between.' },
  { id: 'blog', label: 'Blogs', blurb: 'Things I write.' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];
