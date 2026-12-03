require('dotenv').config();
const express = require('express');
const cors = require('cors');
const db = require('./queries');

const app = express();
const PORT = process.env.API_PORT || 3000;

// --- Middlewares ---
const path = require('path');
const crypto = require('crypto');

// Grava strings de texto PDF em UTF-16BE com BOM. Isso preserva acentos
// e caracteres Unicode nas propriedades lidas pelo Adobe Acrobat.
function pdfUtf16Hex(value) {
    const text = String(value || '');
    const littleEndian = Buffer.from(text, 'utf16le');
    const bigEndian = Buffer.alloc(littleEndian.length);
    for (let i = 0; i < littleEndian.length; i += 2) {
        bigEndian[i] = littleEndian[i + 1];
        bigEndian[i + 1] = littleEndian[i];
    }
    return '<FEFF' + bigEndian.toString('hex').toUpperCase() + '>';
}

function setPdfTextProperty(pdfBuffer, property, value) {
    const source = pdfBuffer.toString('latin1');
    const marker = new RegExp('/' + property + '\\s+').exec(source);
    if (!marker) throw new Error('Propriedade PDF ausente: ' + property);
    const start = marker.index + marker[0].length;
    if (source[start] !== '(') throw new Error('Formato inesperado na propriedade PDF: ' + property);
    let depth = 1;
    let escaped = false;
    let end = start + 1;
    for (; end < source.length && depth > 0; end++) {
        const ch = source[end];
        if (escaped) { escaped = false; continue; }
        if (ch === '\\\\') { escaped = true; continue; }
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
    }
    if (depth !== 0) throw new Error('String PDF não terminada: ' + property);
    const replacement = pdfUtf16Hex(value);
    return Buffer.concat([
        Buffer.from(source.slice(0, start), 'latin1'),
        Buffer.from(replacement, 'ascii'),
        Buffer.from(source.slice(end), 'latin1')
    ]);
}

// Habilita o CORS para que a interface possa fazer requisições para esta API
app.use(cors());

// Assinatura criptográfica PAdES do PDF (a chave privada fica apenas em variável secreta do servidor).
app.post('/api/sign-pdf', express.json({ limit: '5mb' }), async (req, res) => {
    const origin = req.headers.origin || '';
    let originHost = '';
    try { originHost = new URL(origin).hostname; } catch {}
    const allowedOrigin = originHost === 'inventariodecelulares.vercel.app' ||
        originHost === 'inventariodecelulares-rubertts-projects.vercel.app' ||
        /^inventariodecelulares-[a-z0-9-]+-rubertts-projects\\.vercel\\.app$/.test(originHost);
    if (!allowedOrigin) return res.status(403).json({ error: 'Origem não autorizada.' });

    try {
        const authorization = req.headers.authorization || '';
        const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
        if (!token) return res.status(401).json({ error: 'Entre no inventário novamente para assinar o PDF.' });

        const authResponse = await fetch('https://ozyvhtbtipuhrfcficgk.supabase.co/auth/v1/user', {
            headers: {
                apikey: 'sb_publishable_sNMUeGM83wSVIGhelMzPqw_JFv6zBAD',
                Authorization: 'Bearer ' + token
            }
        });
        if (!authResponse.ok) return res.status(401).json({ error: 'Sessão expirada. Entre novamente no inventário.' });
        const user = await authResponse.json();
        if (!user || !user.id) return res.status(401).json({ error: 'Usuário não autenticado.' });

        const pdfBase64 = req.body && req.body.pdfBase64;
        if (typeof pdfBase64 !== 'string' || pdfBase64.length < 16) {
            return res.status(400).json({ error: 'PDF ausente ou inválido.' });
        }
        if (pdfBase64.length > 4 * 1024 * 1024) {
            return res.status(413).json({ error: 'O PDF excede o limite de 3 MB para assinatura.' });
        }
        const pdfBuffer = Buffer.from(pdfBase64, 'base64');
        if (pdfBuffer.length > 3 * 1024 * 1024 || pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
            return res.status(400).json({ error: 'O arquivo enviado não é um PDF válido ou excede 3 MB.' });
        }

        const signers = Array.isArray(req.body.signers) ? req.body.signers.slice(0, 5) : [];
        const cleanText = (value, max = 500) => String(value || '').replace(/[\\r\\n]+/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, max);
        const signerSummary = signers.map(item => {
            const name = cleanText(item && item.name, 120);
            const role = cleanText(item && item.role || 'Participante', 60);
            return name ? name + ' (' + role + ')' : '';
        }).filter(Boolean).join('; ');
        if (!signerSummary) return res.status(400).json({ error: 'Nenhuma assinatura foi informada no termo.' });
        const reasonSummary = signers.map(item => cleanText(item && item.reason, 500)).filter(Boolean).join(' | ').slice(0, 1500)
            || 'Aceite eletrônico registrado pelos participantes identificados no documento.';
        const locationSummary = [...new Set(signers.map(item => {
            const city = cleanText(item && item.city, 100);
            const region = cleanText(item && item.region, 100);
            const country = cleanText(item && item.country, 100);
            const place = [city, region, country].filter(Boolean).join(' - ');
            return place || cleanText(item && item.location, 300);
        }).filter(Boolean))].join(' | ').slice(0, 1000)
            || 'Localização não informada';

        // Cria o campo /Widget sobre a assinatura visual já renderizada no termo.
        // O retângulo usa pontos PDF (origem inferior esquerda), calculados no navegador.
        const suppliedWidgetRect = signers.map(item => item && item.widgetRect).find(rect =>
            Array.isArray(rect) && rect.length === 4 &&
            rect.every(value => Number.isFinite(Number(value))) &&
            Number(rect[0]) >= 0 && Number(rect[1]) >= 0 &&
            Number(rect[2]) <= 595.28 && Number(rect[3]) <= 841.89 &&
            Number(rect[2]) > Number(rect[0]) && Number(rect[3]) > Number(rect[1])
        );
        const widgetRect = suppliedWidgetRect
            ? suppliedWidgetRect.map(value => Math.round(Number(value) * 100) / 100)
            : [0, 0, 0, 0];

        const p12Base64 = process.env.INVENTORY_SIGNING_P12_BASE64;
        if (!p12Base64) return res.status(503).json({ error: 'Certificado próprio ainda não configurado no servidor.' });

        const [{ P12Signer }, { plainAddPlaceholder }, { SUBFILTER_ETSI_CADES_DETACHED }] = await Promise.all([
            import('@signpdf/signer-p12'),
            import('@signpdf/placeholder-plain'),
            import('@signpdf/utils')
        ]);

        // O servidor é CommonJS; usar require evita a camada de interop do
        // dynamic import que estava entregando um namespace sem sign().
        const signpdfPackage = require('@signpdf/signpdf');
        const SignPdfClass = signpdfPackage.SignPdf;
        const signpdf = typeof SignPdfClass === 'function'
            ? new SignPdfClass()
            : signpdfPackage.default;
        if (!signpdf || typeof signpdf.sign !== 'function') {
            throw new Error('Não foi possível inicializar a classe SignPdf do pacote @signpdf/signpdf.');
        }

        const certificateBuffer = Buffer.from(p12Base64, 'base64');
        if (!certificateBuffer.length) throw new Error('Certificado de assinatura vazio no ambiente do servidor.');
        const signer = new P12Signer(certificateBuffer);
        let pdfWithPlaceholder = plainAddPlaceholder({
            pdfBuffer,
            reason: reasonSummary,
            contactInfo: 'Inventário de Celulares',
            name: signerSummary,
            location: locationSummary,
            widgetRect,
            appName: 'Inventário de Celulares',
            subFilter: SUBFILTER_ETSI_CADES_DETACHED
        });
        // Substitui as propriedades geradas pelo placeholder por strings PDF
        // UTF-16BE explícitas, evitando mojibake no painel de propriedades do Adobe.
        pdfWithPlaceholder = setPdfTextProperty(pdfWithPlaceholder, 'Reason', reasonSummary);
        pdfWithPlaceholder = setPdfTextProperty(pdfWithPlaceholder, 'Location', locationSummary);
        pdfWithPlaceholder = setPdfTextProperty(pdfWithPlaceholder, 'Name', signerSummary);
        const signedPdf = await signpdf.sign(pdfWithPlaceholder, signer);
        const signedText = signedPdf.toString('latin1');
        const byteRangeMatch = signedText.match(new RegExp('/ByteRange\\s*\\[\\s*0\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)\\s*\\]'));
        if (!byteRangeMatch || !signedText.includes('/Contents') ||
            Number(byteRangeMatch[2]) + Number(byteRangeMatch[3]) !== signedPdf.length) {
            throw new Error('O PDF assinado não passou na verificação estrutural do ByteRange.');
        }
        const pdfSha256 = crypto.createHash('sha256').update(signedPdf).digest('hex');

        res.setHeader('X-PDF-SHA256', pdfSha256);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="termo-assinado.pdf"');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).send(signedPdf);
    } catch (error) {
        console.error('Falha ao assinar PDF:', error && error.message ? error.message : 'erro interno', error && error.stack ? error.stack : '');
        return res.status(500).json({ error: 'Não foi possível aplicar a assinatura criptográfica ao PDF. Tente novamente.' });
    }
});

app.use(express.json());

// Entrega os arquivos da interface web (HTML, CSS, JS e recursos estáticos).
app.use(express.static(__dirname));

// Página inicial do sistema.
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'celular.rubertt.html'));
});

// Rota de verificação da API
app.get('/api/health', (req, res) => {
    res.json({ info: 'API do Inventário de Celulares no ar!' });
});

// --- Rotas da API ---

// --- ROTAS DE SMARTPHONES ---

app.get('/api/smartphones', async (req, res) => {
    try {
        const smartphones = await db.getSmartphones();
        res.status(200).json(smartphones);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/smartphones', async (req, res) => {
    try {
        const newSmartphone = await db.addSmartphone(req.body);
        res.status(201).json(newSmartphone);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/smartphones/:id', async (req, res) => {
    try {
        const updatedSmartphone = await db.updateSmartphone(req.params.id, req.body);
        res.status(200).json(updatedSmartphone);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/smartphones/:id', async (req, res) => {
    try {
        await db.deleteSmartphone(req.params.id);
        res.status(204).send(); // 204 No Content
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Rota para vincular/entregar um aparelho
app.post('/api/smartphones/:id/deliver', async (req, res) => {
    try {
        // O corpo da requisição terá os dados do termo (nome, matricula, etc.)
        // E os dados da entrega (data, etc.)
        const termoData = req.body.termo;
        const entregaData = { ...termoData, dataEntrega: new Date().toISOString() };

        // Primeiro, salva o termo no histórico de termos
        await db.addTermo(termoData);
        
        // Depois, atualiza o status do smartphone e cria o registro de entrega
        const result = await db.deliverSmartphone(req.params.id, entregaData);

        res.status(200).json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// --- ROTAS DE TERMOS ---

app.get('/api/termos', async (req, res) => {
    try {
        const termos = await db.getTermos();
        res.status(200).json(termos);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// --- Inicialização do Servidor ---

app.listen(PORT, () => {
    console.log(`Servidor da API rodando na porta ${PORT}.`);
});