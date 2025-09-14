// script.js
// Funções principais para clonar, editar e baixar o site

// Garante que o DOM esteja pronto e adiciona fallback de carregamento para JSZip


document.getElementById('cloneForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const urlInput = document.getElementById('url');
    if (!urlInput || !urlInput.value.trim()) return;

    const url = urlInput.value.trim();
    const downloadBtn = document.getElementById('downloadBtn');
    let resultDiv = document.getElementById('resultDiv');
    if (!resultDiv) {
        resultDiv = document.createElement('div');
        resultDiv.id = 'resultDiv';
        document.body.appendChild(resultDiv);
    }
    if (downloadBtn) downloadBtn.disabled = true;
    resultDiv.textContent = 'Processando...';

    function resolveUrl(resource, base) {
        if (!resource) return '';
        if (/^https?:\/\//i.test(resource)) return resource;
        try { return new URL(resource, base).href; } catch { return resource; }
    }
    function getFileNameFromPath(path) {
        return path.split('/').pop().split('?')[0];
    }

    try {
        const resp = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`);
        if (!resp.ok) throw new Error('Erro ao buscar HTML');
        const htmlOriginal = await resp.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlOriginal, 'text/html');
        const baseUrl = url;

        // Função interna para baixar imagens referenciadas no CSS
        async function processCssImages(cssText, cssIndex) {
            const urlRegex = /url\((['"]?)([^'"\)]+)\1\)/g;
            let match;
            let newCss = cssText;
            const baixadas = {};
            while ((match = urlRegex.exec(cssText)) !== null) {
                let imgUrl = match[2];
                if (imgUrl.startsWith('data:')) continue;
                if (/\.(woff2?|ttf|otf|eot)(\?|$)/i.test(imgUrl) && /^https?:\/\//i.test(imgUrl)) continue;
                const absImgUrl = resolveUrl(imgUrl, baseUrl);
                if (baixadas[absImgUrl]) {
                    const pattern = new RegExp(`url\\((['"]?)${imgUrl.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\1\\)`, 'g');
                    newCss = newCss.replace(pattern, `url('${baixadas[absImgUrl]}')`);
                    continue;
                }
                try {
                    const imgResp = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(absImgUrl)}`);
                    if (imgResp.ok) {
                        const blob = await imgResp.blob();
                        let fileName = getFileNameFromPath(imgUrl);
                        if (!fileName || !/\.[a-zA-Z0-9]+$/.test(fileName)) {
                            let ext = '';
                            if (blob.type.includes('png')) ext = '.png';
                            else if (blob.type.includes('jpeg') || blob.type.includes('jpg')) ext = '.jpg';
                            else if (blob.type.includes('gif')) ext = '.gif';
                            else if (blob.type.includes('svg')) ext = '.svg';
                            else if (blob.type.includes('webp')) ext = '.webp';
                            else if (blob.type.includes('bmp')) ext = '.bmp';
                            else if (blob.type.includes('ico')) ext = '.ico';
                            else if (blob.type.includes('avif')) ext = '.avif';
                            else if (blob.type.includes('tiff')) ext = '.tiff';
                            fileName = 'cssimg' + cssIndex + '_' + match.index + ext;
                        }
                        const filePath = 'img/' + fileName;
                        zip.file(filePath, blob);
                        baixadas[absImgUrl] = filePath;
                        const pattern = new RegExp(`url\\((['"]?)${imgUrl.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\1\\)`, 'g');
                        newCss = newCss.replace(pattern, `url('${filePath}')`);
                    }
                } catch {}
            }
            return newCss;
        }

        // Garante JSZip
        if (typeof JSZip === 'undefined') {
            throw new Error('JSZip não carregado.');
        }
        const zip = new JSZip();
        zip.folder('img');

        // CSS
        const cssLinks = Array.from(doc.querySelectorAll('link[rel="stylesheet"][href]'));
        for (let i = 0; i < cssLinks.length; i++) {
            const link = cssLinks[i];
            const href = link.getAttribute('href');
            if (!href || href.startsWith('data:')) continue;
            // Mantém provedores de fontes/CDNs
            if (/^https?:\/\//i.test(href) && /(fonts\.(googleapis|gstatic)\.com|fontawesome|typekit|cloudflare|cdnfonts|use\.typekit\.net)/i.test(href)) {
                continue;
            }
            const absUrl = resolveUrl(href, baseUrl);
            try {
                const cssResp = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(absUrl)}`);
                if (cssResp.ok) {
                    let cssText = await cssResp.text();
                    cssText = await processCssImages(cssText, i);
                    const fileName = getFileNameFromPath(href) || `style${i}.css`;
                    zip.file(fileName, cssText);
                    link.setAttribute('href', fileName);
                }
            } catch {}
        }

        // JS externo -> merge
        const scripts = Array.from(doc.querySelectorAll('script[src]'));
        let mergedJs = '';
        for (const script of scripts) {
            const src = script.getAttribute('src');
            if (!src || src.startsWith('data:')) {
                script.parentNode.removeChild(script);
                continue;
            }
            const absUrl = resolveUrl(src, baseUrl);
            try {
                const jsResp = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(absUrl)}`);
                if (jsResp.ok) {
                    mergedJs += '\n\n/* -------- ' + src + ' -------- */\n' + (await jsResp.text());
                }
            } catch {}
            script.parentNode.removeChild(script);
        }
        if (mergedJs.trim()) {
            zip.file('script.js', mergedJs);
            const body = doc.body || doc.querySelector('body');
            if (body) {
                const injected = doc.createElement('script');
                injected.setAttribute('src', 'script.js');
                body.appendChild(injected);
            }
        }

        // Imagens <img>
        const imgs = Array.from(doc.querySelectorAll('img'));
        for (let i = 0; i < imgs.length; i++) {
            const img = imgs[i];
            let src = img.getAttribute('src') || img.getAttribute('data-src') || img.getAttribute('data-lazy') || img.getAttribute('data-original');
            if (!src) continue;
            const absUrl = resolveUrl(src, baseUrl);
            try {
                const imgResp = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(absUrl)}`);
                if (imgResp.ok) {
                    const blob = await imgResp.blob();
                    let fileName = getFileNameFromPath(src);
                    if (!fileName || !/\.[a-zA-Z0-9]+$/.test(fileName)) {
                        let ext = '';
                        if (blob.type.includes('png')) ext = '.png';
                        else if (blob.type.includes('jpeg') || blob.type.includes('jpg')) ext = '.jpg';
                        else if (blob.type.includes('gif')) ext = '.gif';
                        else if (blob.type.includes('svg')) ext = '.svg';
                        else if (blob.type.includes('webp')) ext = '.webp';
                        else if (blob.type.includes('ico')) ext = '.ico';
                        else if (blob.type.includes('avif')) ext = '.avif';
                        else if (blob.type.includes('tiff')) ext = '.tiff';
                        else ext = '.img';
                        fileName = 'img' + i + ext;
                    }
                    const filePath = 'img/' + fileName;
                    zip.file(filePath, blob);
                    img.setAttribute('src', filePath);
                }
            } catch {}
        }

        // Remover favicons
        doc.querySelectorAll('link[rel*="icon"]').forEach(l => l.remove());

        // WHATSAPP (agora que doc existe)
        const whatsapp = document.getElementById('whatsapp')?.value.trim();
        if (whatsapp) {
            const anchors = Array.from(doc.querySelectorAll('a[href*="wa.me"],a[href*="api.whatsapp.com"]'));
            anchors.forEach(a => {
                let href = a.getAttribute('href');
                if (href) {
                    href = href.replace(/(wa\.me\/|phone=)([0-9\-\+]+)/i,
                        (m, p1) => p1 + whatsapp.replace(/\D/g, ''));
                    a.setAttribute('href', href);
                }
            });
            const whatsRegex = /((\+?\d{2,3}\s?)?(\(?\d{2}\)?\s?)?\d{4,5}[-\s]?\d{4})/g;
            (function replaceWhatsText(node) {
                if (node.nodeType === 3 && whatsRegex.test(node.nodeValue)) {
                    node.nodeValue = node.nodeValue.replace(whatsRegex, whatsapp);
                } else if (node.nodeType === 1) {
                    node.childNodes.forEach(replaceWhatsText);
                }
            })(doc.body);
        }

        // Link afiliado
        const affiliate = document.getElementById('affiliate')?.value.trim();
        if (affiliate) {
            doc.querySelectorAll('a[href]').forEach(a => {
                const href = a.getAttribute('href');
                if (/^https?:\/\//i.test(href)) a.setAttribute('href', affiliate);
            });
            doc.querySelectorAll('button[onclick]').forEach(btn => {
                const onclick = btn.getAttribute('onclick');
                if (onclick && /(window|location|document)\./i.test(onclick)) {
                    btn.setAttribute('onclick', `window.location.href='${affiliate}';`);
                }
            });
        }

        // Salva HTML final
        zip.file('index.html', '<!DOCTYPE html>\n' + doc.documentElement.outerHTML);

        const blob = await zip.generateAsync({ type: 'blob' });
        const urlBlob = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = urlBlob;
        a.download = 'site_clonado.zip';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(urlBlob); a.remove(); }, 4000);

        resultDiv.textContent = 'Download iniciado!';
    } catch (err) {
        resultDiv.textContent = 'Erro ao clonar: ' + err.message;
    } finally {
        if (downloadBtn) downloadBtn.disabled = false;
    }
});
