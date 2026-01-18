# Premium Live Stream Player

This is a modern, high-performance web player designed to stream your specific HLS link.

## Features
- **Premium UI**: Glassmorphism design, dark mode, responsive.
- **Advanced Player**: Uses `Plyr` + `hls.js` for the best playback experience.
- **Smart Link Handling**: Automatically attempts to format complex tokenized links for browser playback.
- **Ad Ready**: Pre-confiruged layout for Monetag ads.

## Setup Instructions

1. **Monetag Integration**:
   - Open `index.html`.
   - Locate the comment `<!-- REPLACE 'YOUR_MONETAG_ZONE_ID' ... -->` inside the `<head>` and in the body.
   - Initial placeholder code is provided. You just need to paste your actual script snippet from the Monetag dashboard into the `index.html`.

2. **Running the Website**:
   You can run this locally using any web server.
   
   Using Python:
   ```bash
   python -m http.server
   ```
   
   Using Node (npx):
   ```bash
   npx http-server .
   ```

   Then open `http://localhost:8080`.

## Troubleshooting The Stream
The link provided contains strict security tokens (Cookies, Referer). 
- **Browser Limitation**: Web browsers prevent websites from manually setting `Referer` or `Cookie` headers for security.
- **The Fix**: This player attempts to convert the `Cookie` token into a query parameter (`?hdntl=...`), which is a common way Akamai streams utilize tokens. 
- **If it fails**: If the stream still shows a network error, the Hotstar server might be enforcing a strict `Referer` check that cannot be bypassed by a pure frontend website. In that case, you would need a backend proxy.

## Customization
- Edit `style.css` to change the colors (adjust `--primary` variable).
- Edit `script.js` to change the default stream URL.
