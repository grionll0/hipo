const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');
const url = require('url');

const app = express();
const PORT = 8080;

app.use(cors());
app.use(express.static(path.join(__dirname)));

const STREAM_CONFIG = {
    userAgent: 'Hotstar;in.startv.hotstar/LivE-MAtch-liNKS(Android/15)',
    referer: 'https://www.hotstar.com/',
    origin: 'https://www.hotstar.com'
};

function resolveUrl(base, relative) {
    try {
        return new url.URL(relative, base).href;
    } catch (e) {
        return relative;
    }
}

app.get('/proxy', async (req, res) => {
    try {
        const targetUrlRaw = req.query.url;
        if (!targetUrlRaw) {
            return res.status(400).send('Missing url parameter');
        }

        console.log(`[Proxy] Request: ${targetUrlRaw.substring(0, 50)}...`);

        let fetchUrl = targetUrlRaw;
        let headers = {
            'User-Agent': STREAM_CONFIG.userAgent,
            'Referer': STREAM_CONFIG.referer,
            'Origin': STREAM_CONFIG.origin,
        };

        // Custom Parse Logic for the Pipe Syntax
        if (targetUrlRaw.includes('|') || targetUrlRaw.includes('%7C')) {
            const splitChar = targetUrlRaw.includes('|') ? '|' : '%7C';
            const parts = targetUrlRaw.split(splitChar);

            // Part 0 is the URL, often ending in ? or &
            fetchUrl = parts[0];
            if (fetchUrl.endsWith('?') || fetchUrl.endsWith('&')) {
                fetchUrl = fetchUrl.slice(0, -1);
            }

            // Part 1 is the params
            const params = parts[1];
            const paramPairs = params.split('&');
            paramPairs.forEach(pair => {
                const [key, ...values] = pair.split('=');
                const value = values.join('=');
                if (key && key.toLowerCase() === 'cookie') {
                    headers['Cookie'] = value;
                    console.log("[Proxy] Found Cookie in URL");

                    // Also try to append it as query param 'hdntl' because Akamai often wants it there
                    // value is like "hdntl=exp=..."
                    // We need to extract just the value of hdntl if it's nested like "hdntl=exp..."
                    // In this case, the cookie VALUE is strict "hdntl=exp...", so let's try appending ?hdntl=exp...

                    if (value.startsWith('hdntl=')) {
                        const tokenVal = value.replace('hdntl=', '');
                        const joinChar = fetchUrl.includes('?') ? '&' : '?';
                        fetchUrl = `${fetchUrl}${joinChar}hdntl=${tokenVal}`;
                        console.log("[Proxy] Appended token to URL query");
                    }
                }
            });
        }

        // Fallback hardcoded cookie if none found (reliability)
        if (!headers['Cookie']) {
            console.log("[Proxy] Using fallback cookie");
            const fallbackCookie = 'hdntl=exp=1768793362~acl=%2F*~id=70e49ec6ef06a45d555dad8ea38f6379~data=hdntl~hmac=15268f35393335992f701ff19094ee5ef31f6092d42b0fb6a9f854952d0f43c0';
            headers['Cookie'] = fallbackCookie;
        }

        console.log(`[Proxy] Fetching Upstream: ${fetchUrl}`);

        const response = await axios.get(fetchUrl, {
            headers: headers,
            responseType: 'arraybuffer',
            validateStatus: status => status < 500 // Let us handle 400s explicitly
        });

        if (response.status >= 400) {
            console.error(`[Proxy] Upstream Error ${response.status}`);
            return res.status(response.status).send('Upstream Error');
        }

        const contentType = response.headers['content-type'];
        res.setHeader('Content-Type', contentType);

        if (contentType.includes('mpegurl') || contentType.includes('application/x-mpegURL') || fetchUrl.includes('.m3u8')) {
            const manifest = response.data.toString();
            const lines = manifest.split('\n');
            const rewrittenLines = lines.map(line => {
                const trimmed = line.trim();
                // Rewrite non-comment lines (URLs)
                if (trimmed && !trimmed.startsWith('#')) {
                    const absoluteUrl = resolveUrl(fetchUrl, trimmed);
                    // We must encode the URL so valid param
                    return `/proxy?url=${encodeURIComponent(absoluteUrl)}`;
                }
                return line;
            });
            res.send(rewrittenLines.join('\n'));
        } else {
            res.send(response.data);
        }

    } catch (error) {
        console.error('Proxy Error:', error.message);
        res.status(500).send('Proxy Connection Error');
    }
});

app.listen(PORT, () => {
    console.log(`Stream Proxy running on port ${PORT}`);
});
