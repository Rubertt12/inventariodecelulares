require('dotenv').config();
const express = require('express');
const cors = require('cors');
const db = require('./queries');

const app = express();
const PORT = process.env.API_PORT || 3000;

// --- Middlewares ---
const path = require('path');
const crypto = require('crypto');

// Habilita o CORS para que a interface possa fazer requisições para esta API
app.use(cors());

// Assinaturas são eletrônicas: o PDF permanece sem certificado digital.
// A identificação de integridade e as evidências de aceite são registradas no Supabase.

// Registra evidências de assinatura eletrônica sem certificado digital ou assinatura PAdES.
app.post('/api/record-electronic-evidence', express.json({ limit: '5mb' }), async (req, res) => {
    const origin = req.headers.origin || '';
    let originHost = '';
    try { originHost = new URL(origin).hostname; } catch {}
    const allowedOrigin = originHost === 'inventariodecelulares.vercel.app' ||
        originHost === 'inventariodecelulares-rubertts-projects.vercel.app' ||
        /^inventariodecelulares-[a-z0-9-]+-rubertts-projects\.vercel\.app$/.test(originHost);
    if (!allowedOrigin) return res.status(403).json({ error: 'Origem não autorizada.' });
    try {
        const authorization = req.headers.authorization || '';
        const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
        if (!token) return res.status(401).json({ error: 'Entre no inventário para registrar a assinatura.' });
        const apiKey = 'sb_publishable_sNMUeGM83wSVIGhelMzPqw_JFv6zBAD';
        const authResponse = await fetch('https://ozyvhtbtipuhrfcficgk.supabase.co/auth/v1/user', {
            headers: { apikey: apiKey, Authorization: 'Bearer ' + token }
        });
        if (!authResponse.ok) return res.status(401).json({ error: 'Sessão expirada. Entre novamente no inventário.' });
        const user = await authResponse.json();
        if (!user?.id) return res.status(401).json({ error: 'Usuário não autenticado.' });
        const encoded = req.body?.pdfBase64;
        if (typeof encoded !== 'string' || encoded.length < 16 || encoded.length > 4 * 1024 * 1024) {
            return res.status(400).json({ error: 'PDF ausente ou acima do limite permitido.' });
        }
        const pdf = Buffer.from(encoded, 'base64');
        if (pdf.length > 3 * 1024 * 1024 || pdf.subarray(0, 5).toString('ascii') !== '%PDF-') {
            return res.status(400).json({ error: 'O arquivo enviado não é um PDF válido ou excede 3 MB.' });
        }
        const signers = Array.isArray(req.body.signers) ? req.body.signers.slice(0, 5) : [];
        if (!signers.length || signers.some(s => !s || typeof s.name !== 'string' || !s.name.trim() || s.consentAccepted !== true || !String(s.reason || '').trim())) {
            return res.status(400).json({ error: 'Cada participante precisa ter nome, confirmação de aceite e motivo registrados.' });
        }
        const clean = (value, max) => String(value || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
        const documentData = req.body.documentData && typeof req.body.documentData === 'object' ? req.body.documentData : {};
        const evidence = {
            evidence_id: crypto.randomUUID(),
            created_by: user.id,
            pdf_sha256: crypto.createHash('sha256').update(pdf).digest('hex'),
            document_data: {
                signature_type: 'eletronica',
                evidence_version: 2,
                ticket: clean(documentData.ticket, 80),
                nome: clean(documentData.nome, 120),
                matricula: clean(documentData.matricula, 60),
                localidade: clean(documentData.localidade, 100),
                modelo: clean(documentData.modelo, 120),
                imei1: clean(documentData.imei1, 40),
                imei2: clean(documentData.imei2, 40),
                serial: clean(documentData.serial, 80)
            },
            signers: signers.map(s => ({
                name: clean(s.name, 120),
                role: clean(s.role, 60),
                method: clean(s.method, 20),
                signedAt: clean(s.signedAt, 40),
                signerEvidenceId: clean(s.signerEvidenceId, 80),
                reason: clean(s.reason, 500),
                location: clean(s.location, 160),
                latitude: s.latitude != null && Number.isFinite(Number(s.latitude)) ? Number(s.latitude) : null,
                longitude: s.longitude != null && Number.isFinite(Number(s.longitude)) ? Number(s.longitude) : null,
                locationAccuracy: s.locationAccuracy != null && Number.isFinite(Number(s.locationAccuracy)) ? Number(s.locationAccuracy) : null,
                locationCapturedAt: clean(s.locationCapturedAt, 40),
                consentAccepted: true,
                consentText: clean(s.consentText, 500),
                consentRecordedAt: clean(s.consentRecordedAt, 40)
            }))
        };
        const saveResponse = await fetch('https://ozyvhtbtipuhrfcficgk.supabase.co/rest/v1/signature_evidence', {
            method: 'POST',
            headers: {
                apikey: apiKey,
                Authorization: 'Bearer ' + token,
                'Content-Type': 'application/json',
                Prefer: 'return=minimal'
            },
            body: JSON.stringify(evidence)
        });
        if (!saveResponse.ok) {
            const detail = await saveResponse.text();
            console.error('Falha ao salvar evidência no Supabase:', saveResponse.status, detail);
            return res.status(502).json({ error: 'Não foi possível salvar as evidências no histórico. Verifique sua conexão e tente novamente.' });
        }
        return res.status(200).json({ pdfSha256: evidence.pdf_sha256, evidenceId: evidence.evidence_id });
    } catch (error) {
        console.error('Falha ao registrar evidência eletrônica:', error?.message || 'erro interno');
        return res.status(500).json({ error: 'Falha ao registrar a assinatura eletrônica.' });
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