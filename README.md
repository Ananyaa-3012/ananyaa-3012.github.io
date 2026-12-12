# Ananyaa S: portfolio

A portfolio and blog that looks and works like Windows Paint. Every page is a canvas you can draw on (nothing is saved). The ribbon tabs are the site sections, and clicking a card opens it in a centre peek.

Built with [Astro](https://astro.build). Fully static, deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.

## Run it locally

```sh
npm install
npm run dev      # http://localhost:4321, shows draft posts too
npm run build    # type-check + build into dist/
npm run preview  # serve dist/
```

## Add content

Everything lives in `src/content/<section>/` as one Markdown file per card. The part between the `---` lines fills the card; the text below it appears when the card is opened.

| Section | Folder | Fields |
| --- | --- | --- |
| Education | `education/` | `title`, `degree`, `location`, `start`, `end`, `highlights`, `order` |
| Experience | `experience/` | `title`, `org`, `location`, `start`, `end`, `tags`, `links`, `order` |
| Projects | `projects/` | `title`, `summary`, `tech`, `highlights`, `links`, `order` |
| Courses | `courses/` | `title`, `institution`, `links`, `order` |
| Skills | `skills/` | `title`, `items`, `order` |
| Blogs | `blog/` | `title`, `date`, `summary`, `tags`, `draft` |

`order` sorts cards (smallest first). Blog posts sort by `date`, newest first.

### Publish a blog post

1. Copy `src/content/blog/hello-world.md` to `src/content/blog/<your-slug>.md`.
2. Edit the frontmatter and remove `draft: true`.
3. Write the post in Markdown, commit and push. It appears on the Blogs tab, at `/blog/<your-slug>/`, in the File menu's "Recent posts" and in `/rss.xml`.

### Add a new tab (for example Awards)

1. Add `{ id: 'awards', label: 'Awards', blurb: '...' }` to `SECTIONS` in `src/config/site.ts`.
2. Add an `awards` collection in `src/content.config.ts`.
3. Add a `case 'awards':` in `src/lib/cards.ts` that maps an entry to a card.
4. Put `.md` files in `src/content/awards/`.

### Other settings

`src/config/site.ts` holds your name, email, GitHub and LinkedIn links. To offer a resume download, add `public/resume.pdf` and set `resume: '/resume.pdf'`.

## First deploy

1. Create an empty GitHub repository named `ananyaa-3012.github.io`.
2. `git remote add origin git@github.com:Ananyaa-3012/ananyaa-3012.github.io.git && git push -u origin main`
3. In the repository: Settings → Pages → Build and deployment → Source: **GitHub Actions**.

The site is then live at https://ananyaa-3012.github.io.
