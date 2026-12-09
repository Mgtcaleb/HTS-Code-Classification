// Accept only known product-page hosts. Never follow an unvalidated redirect.
const amazon = /^(?:www\.)?amazon\.(?:in|com|co\.uk|ca|de|fr|it|es|com\.au|co\.jp|ae|sa|sg)$/i;
const buyhatkeHost = /^(?:www\.)?buyhatke\.com$/i;
const asinRe = /^(?:[a-z0-9]{10})$/i;
const listingHelp = 'We couldn’t read that listing. Paste the product title, Amazon ASIN, Amazon product URL, or BuyHatke product-page URL instead.';

function decodeEntities(s) {
    return String(s || '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+/g, ' ')
        .trim();
}

function extractAsin(input) {
    const raw = String(input || '').trim();
    if (asinRe.test(raw) && /\d/.test(raw)) return raw.toUpperCase();
    try {
        const url = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`);
        const fromPath = url.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i)?.[1];
        if (fromPath && /\d/.test(fromPath)) return fromPath.toUpperCase();
    } catch { /* not a URL */ }
    return null;
}

function amazonDp(asin, host = 'www.amazon.in') {
    return `https://${host}/dp/${asin}`;
}

/** Prefer BuyHatke (title + Amazon CDN image) over direct Amazon (often captcha). */
function buyhatkeViaAmazon(asin, host = 'www.amazon.in') {
    return `https://buyhatke.com/${amazonDp(asin, host)}`;
}

function pageFor(input) {
    const raw = String(input || '').trim();
    const asinOnly = extractAsin(raw);
    if (asinOnly && !/^(?:https?:\/\/|www\.|amazon\.|buyhatke\.com\/)/i.test(raw)) {
        return buyhatkeViaAmazon(asinOnly);
    }
    if (!/^(?:https?:\/\/|www\.|amazon\.|buyhatke\.com\/)/i.test(raw)) return null;

    const url = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`);
    if (url.port || url.username || url.password) throw Error(listingHelp);

    if (amazon.test(url.hostname)) {
        const asin = url.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i)?.[1];
        if (asin && /\d/.test(asin)) {
            const host = url.hostname.toLowerCase().startsWith('www.') ? url.hostname.toLowerCase() : `www.${url.hostname.toLowerCase()}`;
            return buyhatkeViaAmazon(asin.toUpperCase(), host);
        }
        throw Error(listingHelp);
    }

    if (buyhatkeHost.test(url.hostname)) {
        // Already a BuyHatke wrapper around an Amazon URL
        const nested = url.pathname.match(/^\/+(https?:\/\/.+)$/i)?.[1]
            || (url.pathname.match(/^\/+((?:www\.)?amazon\.[^/]+\/.+)$/i)?.[1] && `https://${url.pathname.replace(/^\/+/, '')}`);
        if (nested) {
            try {
                const nestedUrl = new URL(nested);
                if (amazon.test(nestedUrl.hostname)) {
                    const asin = nestedUrl.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i)?.[1];
                    if (asin && /\d/.test(asin)) return buyhatkeViaAmazon(asin.toUpperCase(), nestedUrl.hostname);
                }
            } catch { /* fall through */ }
        }
        // Canonical BuyHatke product page
        if (/-price-in-india-\d+-\d+\/?$/i.test(url.pathname) || /^\/amazon-/i.test(url.pathname)) {
            return `https://buyhatke.com${url.pathname.replace(/\/+$/, '')}`;
        }
        throw Error(listingHelp);
    }

    throw Error(listingHelp);
}

function normalizeAmazonImage(raw) {
    if (!raw) return null;
    let image = decodeEntities(raw).replace(/^https:\/{3,}/i, 'https://').trim();
    if (!/^https:\/\//i.test(image) && /^\/\/m\.media-amazon\.com\//i.test(image)) {
        image = `https:${image}`;
    }
    // Strip tracking / lab suffixes that break some clients; keep core Amazon image id.
    image = image.replace(/(\._[A-Z0-9,_]+_)(?=\.(?:jpg|jpeg|png|webp))/i, '._SX500_');
    if (/^https:\/\/(?:m\.media-amazon\.com|images(?:-[a-z]+)?\.ssl-images-amazon\.com)\/images\/I\/[^\s<>"']+$/i.test(image)) {
        return image;
    }
    return null;
}

function metadata(html) {
    const attr = (tag, name) => tag?.match(new RegExp(`\\s${name}=["']([^"']*)["']`, 'i'))?.[1];
    const meta = [...html.matchAll(/<meta\s[^>]*>/gi)].map(m => m[0]);
    const og = name => attr(meta.find(tag => attr(tag, 'property') === name), 'content');
    const nameMeta = name => attr(meta.find(tag => attr(tag, 'name') === name), 'content');

    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, ' ') || '';
    const productTitleSpan = html.match(/<span\b[^>]*\bid=["']productTitle["'][^>]*>([^<]+)<\/span>/i)?.[1] || '';
    const ariaImg = html.match(/aria-label=["']Product image of ([^"']+)["']/i)?.[1] || '';
    const imgAlt = html.match(/class=["'][^"']*product_image[^"']*["'][^>]*alt=["']([^"']+)["']/i)?.[1]
        || html.match(/alt=["']([^"']+)["'][^>]*class=["'][^"']*product_image[^"']*["']/i)?.[1] || '';

    let title = decodeEntities(productTitleSpan || h1 || ariaImg || imgAlt || og('og:title') || nameMeta('twitter:title') || '')
        .replace(/^Price History of\s+/i, '')
        .replace(/\s+from Amazon\s+\d+[_\d]*$/i, '')
        .replace(/\s+-\s+Amazon$/i, '')
        .replace(/\s+Price History.*$/i, '')
        .slice(0, 700);

    if (/^search results for\b/i.test(title) || /^page not found$/i.test(title)) title = '';

    const landing = html.match(/<img\b[^>]*\bid=["']landingImage["'][^>]*>/i)?.[0];
    const productImg = html.match(/<img\b[^>]*\bclass=["'][^"']*product_image[^"']*["'][^>]*>/i)?.[0]
        || html.match(/<img\b[^>]*\bsrc=["'][^"']*media-amazon\.com[^"']*["'][^>]*>/i)?.[0];
    const bgUrl = html.match(/background-image:\s*url\(([^)]+)\)/i)?.[1]?.replace(/['"]/g, '');

    const raw = attr(landing, 'data-old-hires')
        || attr(landing, 'src')
        || attr(productImg, 'src')
        || bgUrl
        || og('og:image')
        || nameMeta('twitter:image');

    const image = normalizeAmazonImage(raw);

    // Prefer the primary Buy-on-Amazon / redirect ASIN over related-product ASINs
    const redirectAsins = [...html.matchAll(/redirect\.buyhatke\.com[^"'<\s]*amazon\.(?:in|com)[^"'<\s]*?(?:gp\/product|dp)%2F([A-Z0-9]{10})/gi)]
        .map(m => m[1].toUpperCase());
    const plainAsins = [...html.matchAll(/amazon\.(?:in|com)[^"'<\s]*\/(?:gp\/product|dp)\/([A-Z0-9]{10})/gi)]
        .map(m => m[1].toUpperCase());
    const asin = redirectAsins[0] || plainAsins[0] || null;

    return { title, image, asin };
}

function isAllowedBuyhatkeUrl(url) {
    return buyhatkeHost.test(url.hostname)
        && (/-price-in-india-\d+-\d+\/?$/i.test(url.pathname)
            || /^\/amazon-/i.test(url.pathname)
            || /amazon\.[a-z.]+\/(?:dp|gp\/product)\//i.test(url.pathname + url.search));
}

async function fetchListingHtml(startUrl) {
    let url = startUrl;
    for (let hop = 0; hop < 6; hop++) {
        const r = await fetch(url, {
            redirect: 'manual',
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; HTS-Classifier/1.0; +https://localhost)',
                'Accept': 'text/html,application/xhtml+xml',
                'Accept-Language': 'en-IN,en;q=0.9'
            },
            signal: AbortSignal.timeout(12000)
        });

        if ([301, 302, 303, 307, 308].includes(r.status)) {
            const loc = r.headers.get('location');
            if (!loc) throw Error(listingHelp);
            const next = new URL(loc, url);
            // Only follow redirects that stay on BuyHatke (Amazon proxy → product page).
            if (!buyhatkeHost.test(next.hostname)) throw Error(listingHelp);
            if (next.port || next.username || next.password) throw Error(listingHelp);
            url = next.href;
            continue;
        }

        if (!r.ok) throw Error(listingHelp);

        const chunks = [];
        let size = 0;
        for await (const chunk of r.body) {
            if ((size += chunk.length) > 6000000) throw Error(listingHelp);
            chunks.push(chunk);
        }
        return { html: Buffer.concat(chunks).toString(), page: url };
    }
    throw Error(listingHelp);
}

async function resolveListing(page, describe, preferredAsin = null) {
    const { html, page: finalPage } = await fetchListingHtml(page);
    const finalUrl = new URL(finalPage);
    if (!amazon.test(finalUrl.hostname) && !isAllowedBuyhatkeUrl(finalUrl) && !buyhatkeHost.test(finalUrl.hostname)) {
        throw Error(listingHelp);
    }

    const meta = metadata(html);
    const title = meta.title;
    const image = meta.image;
    const asin = (preferredAsin && asinRe.test(preferredAsin) ? preferredAsin.toUpperCase() : null) || meta.asin;
    if (!title || /captcha|robot check|^amazon\.[a-z.]+$/i.test(title)) throw Error(listingHelp);

    let details = '';
    if (image && describe) {
        try {
            details = (await describe(image, title) || '').trim().slice(0, 300);
        } catch (e) {
            console.warn('Listing vision describe skipped:', e.message || e);
        }
    }
    return { title, details, image, page: finalPage, asin };
}

module.exports = {
    pageFor,
    resolveListing,
    metadata,
    listingHelp,
    extractAsin,
    buyhatkeViaAmazon,
    normalizeAmazonImage
};
