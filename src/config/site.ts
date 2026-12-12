export const SITE = {
  name: 'Ananyaa S',
  tagline: 'AI researcher bridging machine learning and cybersecurity, using LLMs to reverse engineer firmware and binaries.',
  description:
    'Portfolio and blog of Ananyaa S, an AI researcher at IIT Madras using LLMs to reverse engineer firmware and binaries.',
  location: 'Chennai, India',
  email: 'ananyaas1230@gmail.com',
  github: 'https://github.com/Ananyaa-3012',
  linkedin: 'https://www.linkedin.com/in/ananyaa-s-03a9b7254/',
  // Put a PDF at public/resume.pdf and set this to '/resume.pdf' to show "Resume" in the File menu.
  resume: null as string | null,
};

/**
 * The tabs in the ribbon. To add a section:
 *   1. add a line here (icon names come from src/lib/icons.ts),
 *   2. add a collection with the same id in src/content.config.ts,
 *   3. add a case for it in src/lib/cards.ts,
 *   4. put .md files in src/content/<id>/.
 */
export const SECTIONS = [
  { id: 'education', label: 'Education', icon: 'cap', color: '#3f48cc', blurb: 'where I learned the things' },
  { id: 'experience', label: 'Experience', icon: 'briefcase', color: '#b97a57', blurb: '' },
  { id: 'projects', label: 'Projects', icon: 'rocket', color: '#ed1c24', blurb: 'things I have built' },
  { id: 'leadership', label: 'Leadership', icon: 'megaphone', color: '#ff7f27', blurb: 'teams I have led and events I have run' },
  { id: 'courses', label: 'Courses', icon: 'book', color: '#22b14c', blurb: 'coursework from IIT Madras and M.O.P. Vaishnav' },
  { id: 'skills', label: 'Skills', icon: 'toolbox', color: '#00a2e8', blurb: 'my toolbox' },
  { id: 'personal', label: 'Personal Life', icon: 'heart', color: '#e0609a', blurb: 'what I do when I am not reading binaries' },
  { id: 'blog', label: 'Blogs', icon: 'pen', color: '#a349a4', blurb: 'things I write' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];
export type Section = (typeof SECTIONS)[number];
