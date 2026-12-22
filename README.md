# Sel Safety website

One-page site for Sel Safety: a live 3D hero (Three.js), then light pages. Plain HTML, CSS and JavaScript, with no build step.

## Run it

```bash
python3 tools/serve.py 5178
```

Then open http://localhost:5178. To test the other versions, add `?stills` (images instead of live 3D) or `?reduce` (reduced motion).

## Where things are

| File | What it does |
|---|---|
| `content.js` | All the text on the site |
| `tokens.css` | Colours, fonts, sizes and spacing |
| `hero.css`, `hero.js`, `beads.js` | The dark 3D hero |
| `shoe-page.js`, `shoe.js` | The safety shoe page |
| `pages.css`, `pages.js`, `objects.js` | The light pages |
| `stills.js` | Image version for devices that can't run the 3D |
| `tools/` | Local server, and the scripts that export 3D models and still images |

The export scripts in `tools/` need the Blender files, which are not in this repository.

## Before going live

- Client approval for the fonts (Jost and Inter; the brand guide uses Roboto)
- Permission and official files for the client logos
- Licences for the stock photos
- Client check of the lines marked `NEW` in `content.js`
