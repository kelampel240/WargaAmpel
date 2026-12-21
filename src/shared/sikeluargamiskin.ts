export const SIKELUARGAMISKIN_URL = 'https://sikeluargamiskin.surabaya.go.id/';

export interface SafeTextSegment {
  text: string;
  bold: boolean;
}

/**
 * Safely parses simple `<b>...</b>` tags from SIKELUARGAMISKIN response message
 * into plain text segments without using raw HTML injection.
 */
export function parseSafeGakinMessageSegments(rawMessage: string): SafeTextSegment[] {
  const clean = String(rawMessage || '').replace(/\\\//g, '/').trim();
  if (!clean) return [];

  const segments: SafeTextSegment[] = [];
  const tokenRegex = /<b>([\s\S]*?)<\/b>|<[^>]+>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null = null;

  while ((match = tokenRegex.exec(clean)) !== null) {
    if (match.index > lastIndex) {
      const plain = clean.slice(lastIndex, match.index);
      if (plain) segments.push({ text: plain, bold: false });
    }
    if (typeof match[1] === 'string') {
      const boldText = match[1].replace(/<[^>]+>/g, '');
      if (boldText) segments.push({ text: boldText, bold: true });
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < clean.length) {
    const tail = clean.slice(lastIndex);
    if (tail) segments.push({ text: tail, bold: false });
  }

  return segments;
}

/**
 * Transforms HTML fetched from sikeluargamiskin.surabaya.go.id so it preserves
 * the exact original appearance inside a sandboxed iframe srcDoc without
 * X-Frame-Options blocking or Google reCAPTCHA domain-lock errors, and bridges
 * `#form-cek-gakin` / legacy `cekGAKIN()` lookups back to the host app via postMessage.
 */
export function transformSikeluargamiskinHtml(rawHtml: string): string {
  let html = String(rawHtml || '');
  if (!html.trim()) return '';

  // Ensure relative links/assets resolve against sikeluargamiskin.surabaya.go.id
  if (/<head[^>]*>/i.test(html) && !/<base\s/i.test(html)) {
    html = html.replace(
      /<head([^>]*)>/i,
      '<head$1>\n  <base href="https://sikeluargamiskin.surabaya.go.id/">'
    );
  }

  // Prevent Html5QrcodeScanner camera errors inside sandboxed iframes from halting scripts
  html = html.replace(
    /var\s+html5QrcodeScanner\s*=\s*new\s+Html5QrcodeScanner\([\s\S]*?html5QrcodeScanner\.render\(onScanSuccess\);/i,
    `try {
      var html5QrcodeScanner = new Html5QrcodeScanner("qr-reader", { fps: 10, qrbox: 250 });
      html5QrcodeScanner.render(onScanSuccess);
    } catch (e) { /* camera blocked in embedded preview */ }`
  );

  // Strip domain-locked Google reCAPTCHA script & replace broken widget with a clean matching notice box
  html = html.replace(
    /<script\b[^>]*google\.com\/recaptcha\/api\.js[^>]*>\s*<\/script>/gi,
    ''
  );
  html = html.replace(
    /<div\b[^>]*class=["'][^"']*g-recaptcha[^"']*["'][^>]*>\s*<\/div>/gi,
    `<div style="width:100%;max-width:304px;padding:12px 14px;border-radius:4px;background:#f9f9f9;border:1px solid #d3d3d3;color:#334155;font-size:12px;line-height:1.45;text-align:left;box-sizing:border-box;display:flex;align-items:flex-start;gap:10px;box-shadow:0 1px 2px rgba(0,0,0,0.05);">
      <span aria-hidden="true" style="width:20px;height:20px;border-radius:50%;background:#e0f2fe;color:#0369a1;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex-shrink:0;margin-top:1px;">i</span>
      <div style="flex:1;min-width:0;">
        <div style="font-weight:700;color:#0f172a;margin-bottom:2px;">Verifikasi reCAPTCHA</div>
        <div style="color:#475569;">reCAPTCHA Pemkot Surabaya hanya aktif di situs resmi. Klik <b>Cari</b> untuk cek atau menyalin NIK lalu lanjut verifikasi di situs resmi.</div>
        <a href="${SIKELUARGAMISKIN_URL}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-weight:700;color:#4f46e5;text-decoration:underline;">Buka sikeluargamiskin.surabaya.go.id ↗</a>
      </div>
    </div>`
  );

  const bridgeScript = `
  <script>
    (function() {
      function activateGakinTab() {
        try {
          if (window.jQuery && window.jQuery('#tabs-icons-text-2-tab').length) {
            window.jQuery('#tabs-icons-text-2-tab').tab('show');
          } else {
            var t1 = document.getElementById('tabs-icons-text-1-tab');
            var t2 = document.getElementById('tabs-icons-text-2-tab');
            var p1 = document.getElementById('tabs-icons-text-1');
            var p2 = document.getElementById('tabs-icons-text-2');
            if (t1) t1.classList.remove('active');
            if (t2) t2.classList.add('active');
            if (p1) p1.classList.remove('active', 'show');
            if (p2) p2.classList.add('active', 'show');
          }
        } catch (err) {}
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', activateGakinTab);
      } else {
        activateGakinTab();
      }

      function setLoadingState(loading) {
        var preloadEls = document.getElementsByClassName('preload1');
        for (var i = 0; i < preloadEls.length; i++) {
          preloadEls[i].style.display = loading ? 'block' : 'none';
        }
        var form = document.getElementById('form-cek-gakin');
        if (form) {
          var btn = form.querySelector('button[type="submit"]');
          if (btn) btn.disabled = !!loading;
        }
      }

      function renderSafeMessage(container, rawMsg) {
        while (container.firstChild) {
          container.removeChild(container.firstChild);
        }
        var text = String(rawMsg || '').replace(/\\\\\\//g, '/');
        var regex = /<b>([\\s\\S]*?)<\\/b>|<[^>]+>/gi;
        var lastIdx = 0;
        var m;
        while ((m = regex.exec(text)) !== null) {
          if (m.index > lastIdx) {
            container.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
          }
          if (typeof m[1] === 'string') {
            var b = document.createElement('b');
            b.textContent = m[1].replace(/<[^>]+>/g, '');
            container.appendChild(b);
          }
          lastIdx = regex.lastIndex;
        }
        if (lastIdx < text.length) {
          container.appendChild(document.createTextNode(text.slice(lastIdx)));
        }
      }

      function renderCaptchaFallback(container, message, copied) {
        while (container.firstChild) {
          container.removeChild(container.firstChild);
        }
        var title = document.createElement('div');
        title.style.fontWeight = '700';
        title.style.marginBottom = '4px';
        title.textContent = copied
          ? 'NIK tersalin — lanjut verifikasi di situs resmi'
          : 'Verifikasi reCAPTCHA diperlukan di situs resmi';
        container.appendChild(title);

        var body = document.createElement('div');
        body.style.fontSize = '13px';
        body.style.lineHeight = '1.45';
        body.textContent = String(message || 'Selesaikan verifikasi CAPTCHA terlebih dahulu di situs resmi sikeluargamiskin.surabaya.go.id.');
        if (copied) {
          body.textContent += ' NIK 16 digit Anda sudah disalin otomatis ke papan klip.';
        }
        container.appendChild(body);

        var link = document.createElement('a');
        link.href = '${SIKELUARGAMISKIN_URL}';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Buka sikeluargamiskin.surabaya.go.id';
        link.style.display = 'inline-block';
        link.style.marginTop = '10px';
        link.style.padding = '8px 14px';
        link.style.borderRadius = '6px';
        link.style.background = '#0B6E4F';
        link.style.color = '#ffffff';
        link.style.fontWeight = '700';
        link.style.fontSize = '13px';
        link.style.textDecoration = 'none';
        container.appendChild(link);
      }

      window.cekGAKIN = function() {
        var nikInput = document.getElementById('nik');
        var nik = nikInput ? String(nikInput.value || '').replace(/[^0-9]/g, '').slice(0, 16) : '';
        if (nikInput && nikInput.value !== nik) nikInput.value = nik;
        var viewEl = document.getElementById('viewdata1');
        if (viewEl) viewEl.style.display = 'none';
        if (nik.length !== 16) {
          if (viewEl) {
            viewEl.className = 'alert alert-danger mt-3 mb-0';
            viewEl.textContent = 'NIK harus terdiri dari tepat 16 digit angka.';
            viewEl.style.display = 'block';
          } else if (window.Toast && typeof window.Toast.fire === 'function') {
            window.Toast.fire({ icon: 'error', title: 'NIK harus terdiri dari 16 digit angka.' });
          }
          return;
        }
        setLoadingState(true);
        window.parent.postMessage({ type: 'SIKELUARGAMISKIN_CEK_NIK', nik: nik }, '*');
      };

      function bindFormInterceptor() {
        var form = document.getElementById('form-cek-gakin');
        if (form && !form.__siwargaBound) {
          form.__siwargaBound = true;
          form.addEventListener('submit', function(ev) {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            window.cekGAKIN();
          }, true);
        }
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindFormInterceptor);
      } else {
        bindFormInterceptor();
      }

      var nikField = document.getElementById('nik');
      if (nikField) {
        nikField.addEventListener('keydown', function(ev) {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            window.cekGAKIN();
          }
        }, true);
      }

      window.addEventListener('message', function(ev) {
        var payload = ev && ev.data ? ev.data : null;
        if (!payload || payload.type !== 'SIKELUARGAMISKIN_CEK_RESULT') return;
        setLoadingState(false);
        var viewEl = document.getElementById('viewdata1');
        if (!viewEl) return;
        if (payload.requiresCaptcha) {
          viewEl.className = 'alert alert-warning mt-3 mb-0';
          viewEl.style.color = '#7c2d12';
          viewEl.style.backgroundColor = '#fff7ed';
          viewEl.style.borderColor = '#fed7aa';
          renderCaptchaFallback(viewEl, payload.message || payload.error, Boolean(payload.copiedNik));
          viewEl.style.display = 'block';
          return;
        }
        viewEl.style.color = '';
        viewEl.style.backgroundColor = '';
        viewEl.style.borderColor = '';
        viewEl.className = (payload.status ? 'alert alert-success' : 'alert alert-danger') + ' mt-3 mb-0';
        renderSafeMessage(viewEl, payload.message || payload.error || 'Tidak ada respons dari server.');
        viewEl.style.display = 'block';
      });
    })();
  </script>
  `;

  if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, `${bridgeScript}\n</body>`);
  } else {
    html += bridgeScript;
  }

  return html;
}

/* ------------------------------------------------------------------ */
/*  Inlining aset (CSS / JS / gambar / font) agar tampilan iframe utuh */
/* ------------------------------------------------------------------ */

export const SIKELUARGAMISKIN_HOST = 'sikeluargamiskin.surabaya.go.id';

export interface FetchedAsset {
  /** Isi teks (untuk CSS/JS) */
  text?: string;
  /** Data URI base64 (untuk gambar/font) */
  dataUri?: string;
}

export type AssetFetcher = (
  url: string,
  kind: 'text' | 'binary'
) => Promise<FetchedAsset | null>;

/** Mengubah URL relatif/protocol-relative/http menjadi https absolut. */
export function resolveSikeluargamiskinUrl(raw: string, baseUrl: string = SIKELUARGAMISKIN_URL): string {
  const val = String(raw || '').trim().replace(/^['"]|['"]$/g, '');
  if (!val || /^(data:|blob:|javascript:|#|about:)/i.test(val)) return val;
  try {
    const u = new URL(val, baseUrl);
    if (u.hostname === SIKELUARGAMISKIN_HOST) u.protocol = 'https:';
    return u.toString();
  } catch {
    return val;
  }
}

function isHostAsset(url: string): boolean {
  try {
    return new URL(url).hostname === SIKELUARGAMISKIN_HOST;
  } catch {
    return false;
  }
}

async function replaceAsync(
  input: string,
  regex: RegExp,
  fn: (...m: string[]) => Promise<string>
): Promise<string> {
  const jobs: Promise<string>[] = [];
  input.replace(regex, (...args: unknown[]) => {
    jobs.push(fn(...(args as string[])));
    return '';
  });
  const results = await Promise.all(jobs);
  let i = 0;
  return input.replace(regex, () => results[i++]);
}

function isLegacyFontFallbackUrl(url: string): boolean {
  return /(\.eot|\.ttf|webfont\.svg|nucleo-icons\.svg)(\?|#|$)/i.test(url);
}

/** Menulis ulang url(...) di dalam CSS: absolut + data URI untuk aset domain asal. */
async function inlineCssUrls(css: string, cssUrl: string, fetcher: AssetFetcher): Promise<string> {
  return replaceAsync(css, /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, async (_m, _q, ref) => {
    const abs = resolveSikeluargamiskinUrl(ref, cssUrl);
    if (/^data:/i.test(abs)) return `url("${abs}")`;
    if (isHostAsset(abs) && !isLegacyFontFallbackUrl(abs)) {
      const asset = await fetcher(abs, 'binary');
      if (asset?.dataUri) return `url("${asset.dataUri}")`;
    }
    return `url("${abs}")`;
  });
}

/**
 * Mengambil dan menyisipkan CSS, JS, gambar, dan font dari
 * sikeluargamiskin.surabaya.go.id langsung ke dalam HTML, karena server asal
 * menolak memuat aset untuk dokumen iframe (origin null / Referer domain lain).
 */
export async function inlineSikeluargamiskinAssets(rawHtml: string, fetcher: AssetFetcher): Promise<string> {
  let html = String(rawHtml || '');
  if (!html.trim()) return '';

  // 1) Paksa https untuk domain asal (cegah mixed content diblokir browser)
  html = html.replace(/http:\/\/sikeluargamiskin\.surabaya\.go\.id/gi, 'https://' + SIKELUARGAMISKIN_HOST);

  // 2) Jangan kirim Referer ke aset yang masih dimuat langsung
  if (/<head[^>]*>/i.test(html) && !/name=["']referrer["']/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, '<head$1>\n  <meta name="referrer" content="no-referrer">');
  }

  // 3) Stylesheet -> <style> (hindari duplikat stylesheet yang sama)
  const seenStyles = new Set<string>();
  html = await replaceAsync(html, /<link\b[^>]*>/gi, async (tag) => {
    if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) return tag;
    const hrefMatch = tag.match(/href\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch) return tag;
    const abs = resolveSikeluargamiskinUrl(hrefMatch[1]);
    if (seenStyles.has(abs)) return '';
    seenStyles.add(abs);
    if (!isHostAsset(abs)) return tag.replace(/\s(integrity|crossorigin)(=["'][^"']*["'])?/gi, '');
    const asset = await fetcher(abs, 'text');
    if (!asset?.text) return tag;
    const css = await inlineCssUrls(asset.text, abs, fetcher);
    return `<style data-src="${abs}">\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`;
  });

  // 4) Script eksternal -> script inline (lewati html5-qrcode.min.js yang besar & tidak dipakai di iframe)
  html = await replaceAsync(html, /<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi, async (tag, pre, src, post) => {
    const abs = resolveSikeluargamiskinUrl(src);
    if (/html5-qrcode/i.test(abs)) return '';
    if (!isHostAsset(abs)) return tag.replace(/\s(integrity|crossorigin)(=["'][^"']*["'])?/gi, '');
    const asset = await fetcher(abs, 'text');
    if (!asset?.text) return tag;
    const attrs = `${pre} ${post}`.replace(/\s(defer|async|integrity|crossorigin)(=["'][^"']*["'])?/gi, '').trim();
    return `<script${attrs ? ' ' + attrs : ''} data-src="${abs}">\n${asset.text.replace(/<\/script/gi, '<\\/script')}\n</script>`;
  });

  // 5) <img src> -> data URI
  html = await replaceAsync(html, /(<img\b[^>]*\bsrc\s*=\s*)(["'])([^"']+)\2/gi, async (_m, pre, q, src) => {
    const abs = resolveSikeluargamiskinUrl(src);
    if (isHostAsset(abs)) {
      const asset = await fetcher(abs, 'binary');
      if (asset?.dataUri) return `${pre}${q}${asset.dataUri}${q}`;
    }
    return `${pre}${q}${abs}${q}`;
  });

  // 6) url(...) di atribut style / blok <style> bawaan halaman
  html = await replaceAsync(html, /url\(\s*(&quot;|['"]?)([^'")&]+)\1\s*\)/gi, async (m, _q, ref) => {
    if (/^data:/i.test(ref)) return m;
    const abs = resolveSikeluargamiskinUrl(ref);
    if (isHostAsset(abs) && !isLegacyFontFallbackUrl(abs)) {
      const asset = await fetcher(abs, 'binary');
      if (asset?.dataUri) return `url('${asset.dataUri}')`;
    }
    return `url('${abs}')`;
  });

  return html;
}

/** Fetcher default berbasis fetch() (Node 18+/server.ts) dengan cache & batas ukuran. */
export function createNodeAssetFetcher(maxBytes = 2_500_000): AssetFetcher {
  const cache = new Map<string, Promise<FetchedAsset | null>>();
  return (url, kind) => {
    const key = kind + '|' + url;
    if (!cache.has(key)) {
      cache.set(
        key,
        (async () => {
          try {
            const r = await fetch(url, {
              headers: { 'User-Agent': 'Mozilla/5.0 (WARGA-AMPEL-Proxy)', Referer: SIKELUARGAMISKIN_URL },
              signal: AbortSignal.timeout(12000),
            });
            if (!r.ok) return null;
            const buf = Buffer.from(await r.arrayBuffer());
            if (buf.length > maxBytes) return null;
            if (kind === 'text') return { text: buf.toString('utf8') };
            const type = (r.headers.get('content-type') || guessMime(url)).split(';')[0].trim();
            return { dataUri: `data:${type};base64,${buf.toString('base64')}` };
          } catch {
            return null;
          }
        })()
      );
    }
    return cache.get(key)!;
  };
}

export function guessMime(url: string): string {
  const ext = (url.split('?')[0].split('#')[0].split('.').pop() || '').toLowerCase();
  const map: Record<string, string> = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml',
    webp: 'image/webp', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf',
    otf: 'font/otf', eot: 'application/vnd.ms-fontobject',
  };
  return map[ext] || 'application/octet-stream';
}
