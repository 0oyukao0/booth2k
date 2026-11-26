# BOOTH 2K ✦ Y2K photo booth (web app)

No build step. It's plain HTML, CSS and JS modules, so you can host this folder as is.

## Put it online (camera + AirDrop need https)
Any static host works:
- **Netlify Drop**: drag the `booth2k` folder onto https://app.netlify.com/drop
- **Cloudflare Pages** or **GitHub Pages**: upload the folder as the site root

Then on the iPad or iPhone, open the link in Safari, tap **Share → Add to Home Screen**, and launch it from the icon. It opens full screen with no Safari bars. After the first visit it still opens offline.

## How it works
| Feature | How |
|---|---|
| Photo / Live 3s | `getUserMedia` camera → 3:4 still, or a 3-second `MediaRecorder` clip |
| Filters | WebGL shader: Natural, Digicam, Cyber, Chrome, Glitch, Dreamy, Webcam, Holo, Bondi + sliders |
| Stickers | 12 vector Y2K stickers, word art, emoji; drag, pinch-rotate, corner handle, 6 animations |
| Apple Pencil | Pointer Events: pressure, tilt/azimuth (calligraphy nib), hover preview, palm rejection (when a Pencil is detected, fingers move stickers and only the Pencil draws) |
| Pens | Gel, Marker, Neon, Glitter (twinkles in video), Holo, Puffy, Calligraphy, Spray, Eraser |
| Frames | Chrome, Holo, Bubble, Digicam HUD, Retro window + custom caption, orange date stamp |
| Share | Exports JPG or 3s MP4 (animated stickers, glitter and filters baked in) → `navigator.share` → iOS share sheet → **AirDrop** |

## Files
- `js/app.js`: screens, camera, gestures, undo/redo, export and share
- `js/filters.js`: WebGL filter pipeline
- `js/pens.js`: stroke engine and pen styles
- `js/decor.js`: stickers, text styles, frames, date stamp
- `icons/ui/`: interface icons from Streamline (Solar Linear, free set)
