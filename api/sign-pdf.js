const SUPABASE_URL = "https://ozyvhtbtipuhrfcficgk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_sNMUeGM83wSVIGhelMzPqw_JFv6zBAD";
const MAX_PDF_BYTES = 3 * 1024 * 1024;

function allowedOrigin(origin) {
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname;
    return host === "inventariodecelulares.vercel.app" ||
      host === "inventariodecelulares-rubertts-projects.vercel.app" ||
      /^inventariodecelulares-[a-z0-9-]+-rubertts-projects\\.vercel\\.app$/.test(host);
  } catch {
    return false;
  }
}

module.exports = async function signPdf(req, res) {
  const origin = req.headers.origin || "";
  if (!allowedOrigin(origin)) return res.status(403).json({ error: "Origem não autorizada." });
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido." });

  try {
    const authorization = req.headers.authorization || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Entre no inventário novamente para assinar o PDF." });

    const authResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + token }
    });
    if (!authResponse.ok) return res.status(401).json({ error: "Sessão expirada. Entre novamente no inventário." });
    const user = await authResponse.json();
    if (!user || !user.id) return res.status(401).json({ error: "Usuário não autenticado." });

    const pdfBase64 = req.body && req.body.pdfBase64;
    if (typeof pdfBase64 !== "string" || pdfBase64.length < 16) {
      return res.status(400).json({ error: "PDF ausente ou inválido." });
    }
    if (pdfBase64.length > Math.ceil(MAX_PDF_BYTES * 4 / 3) + 16) {
      return res.status(413).json({ error: "O PDF excede o limite de 3 MB para assinatura." });
    }
    const pdfBuffer = Buffer.from(pdfBase64, "base64");
    if (pdfBuffer.length > MAX_PDF_BYTES || pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      return res.status(400).json({ error: "O arquivo enviado não é um PDF válido ou excede 3 MB." });
    }

    const signers = Array.isArray(req.body.signers) ? req.body.signers.slice(0, 5) : [];
    const signerSummary = signers.map(item => {
      const name = String(item && item.name || "").replace(/[\\r\\n]/g, " ").trim().slice(0, 120);
      const role = String(item && item.role || "Participante").replace(/[\\r\\n]/g, " ").trim().slice(0, 60);
      return name ? name + " (" + role + ")" : "";
    }).filter(Boolean).join("; ");
    if (!signerSummary) return res.status(400).json({ error: "Nenhuma assinatura foi informada no termo." });

    const p12Base64 = process.env.INVENTORY_SIGNING_P12_BASE64;
    if (!p12Base64) return res.status(503).json({ error: "Certificado próprio ainda não configurado no servidor." });

    const [{ P12Signer }, signpdfModule, { plainAddPlaceholder }, { SUBFILTER_ETSI_CADES_DETACHED }] = await Promise.all([
      import("@signpdf/signer-p12"),
      import("@signpdf/signpdf"),
      import("@signpdf/placeholder-plain"),
      import("@signpdf/utils")
    ]);
    const signpdf = signpdfModule.default || signpdfModule;
    const certificate = Buffer.from(p12Base64, "base64");
    const signer = new P12Signer(certificate);
    const pdfWithPlaceholder = plainAddPlaceholder({
      pdfBuffer,
      reason: "Aceite eletrônico registrado por: " + signerSummary,
      contactInfo: "Inventário de Celulares",
      name: "Inventário de Celulares - Certificado próprio",
      location: "Sistema Inventário de Celulares",
      subFilter: SUBFILTER_ETSI_CADES_DETACHED
    });
    const signedPdf = await signpdf.sign(pdfWithPlaceholder, signer);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="termo-assinado.pdf"');
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(signedPdf);
  } catch (error) {
    console.error("Falha ao assinar PDF:", error && error.message ? error.message : "erro interno");
    return res.status(500).json({ error: "Não foi possível aplicar a assinatura criptográfica ao PDF. Tente novamente." });
  }
};

module.exports.config = {
  api: { bodyParser: { sizeLimit: "5mb" } }
};
