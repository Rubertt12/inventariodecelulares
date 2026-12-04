/* JavaScript extraído de js/gerador-termo.js; ordem original dos scripts inline preservada. */
function applyThemeFromStorage() {
        try {
          const settingsJSON = localStorage.getItem('appSettings');
          if (settingsJSON) {
            const settings = JSON.parse(settingsJSON);
            if (settings && settings.theme === 'dark') {
              document.documentElement.classList.add('dark-mode');
            } else {
              document.documentElement.classList.remove('dark-mode');
            }
          }
        } catch (e) {
          console.error("Falha ao aplicar tema do localStorage:", e);
        }
      }

      // Aplica o tema no carregamento inicial para evitar flash de conteúdo
      applyThemeFromStorage();

      // Ouve por mudanças no localStorage feitas por outras abas (sincronização em tempo real)
      window.addEventListener('storage', (event) => {
        if (event.key === 'appSettings') {
          applyThemeFromStorage();
        }
      });

;

let registros = [];
let filtroAtual = [];
let generatedPdfIds = []; // IDs de termos já gerados
function getGeneratedTermId(ticket, serial) {
  return String(ticket ?? "").trim().toUpperCase() + ":" + String(serial ?? "").trim().toUpperCase();
}
function publishGeneratedTermIds(ids, terms = []) {
  generatedPdfIds = [...new Set([...generatedPdfIds, ...ids.filter(Boolean)])];
  localStorage.setItem('updateGeneratedPdfs', JSON.stringify({
    ids: generatedPdfIds,
    terms: Array.isArray(terms) ? terms : [],
    updatedAt: Date.now()
  }));
}
let processedBatchHashes = []; // Armazena os hashes dos lotes já processados
let currentBatchHash = null;   // Armazena o hash do lote atual
let templateSettings = null;
let defaultTemplateSettings = null;
let templateSaveTimer = null;
 
const ids = [
  "fTicket","fNome","fMatricula","fCC","fLocalidade",
  "fModelo","fImei","fImei2","fSerie","fLinha","fChip","fCidade","fData"
];

function limparFormulario() {
  ids.forEach(id => document.getElementById(id).value = "");
  document.getElementById("cCartaoPuk").checked = false;
  atualizarTermo();
}

function abrirModo(modo) {
  document.getElementById("modoIndividual").classList.toggle("hidden", modo !== "individual");
  document.getElementById("modoLote").classList.toggle("hidden", modo !== "lote");
  document.getElementById("modoModelo").classList.toggle("hidden", modo !== "modelo");
  document.getElementById("tabIndividual").classList.toggle("active", modo === "individual");
  document.getElementById("tabLote").classList.toggle("active", modo === "lote");
  document.getElementById("tabModelo").classList.toggle("active", modo === "modelo");
}

function hojePorExtenso() {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  }).format(new Date());
}

document.getElementById("fData").value = hojePorExtenso();

const TEMPLATE_STORAGE_KEY = "termTemplateSettings";
const TEMPLATE_TEXT_DEFAULTS = {
  headerText: "",
  title: "TERMO DE RESPONSABILIDADE DE CELULAR",
  ticketLabel: "Ticket",
  intro: "Pelo presente instrumento, a empresa SPRINGER CARRIER LTDA., com sede no Estado do Rio Grande do Sul, no Município de Canoas, na Rua Berto Círio, nº. 521, inscrita no CNPJ/MF sob o nº. 10.948.651/0001-61, entrega para o colaborador descrito abaixo o aparelho celular corporativo:",
  collaboratorTitle: "DADOS DO COLABORADOR",
  labelName: "Nome",
  labelMatricula: "Matrícula",
  labelLocal: "Localidade",
  labelCC: "Centro de Custo",
  deviceTitle: "DADOS DO APARELHO",
  labelDeviceType: "Tipo de aparelho",
  deviceType: "SmartPhone",
  labelImei1: "IMEI 1",
  labelImei2: "IMEI 2",
  labelSerial: "S/N",
  labelLine: "Linha",
  labelChip: "CHIP",
  labelModel: "Marca e Modelo",
  accessoryIntro: "Acompanham este aparelho os itens assinalados abaixo:",
  accessoryCharger: "Carregador",
  accessoryHeadphones: "Fone de ouvido",
  accessoryAdapter: "Adaptador USB",
  rulesIntro: "O uso do aparelho possui tais restrições:",
  rules: [
    "Não pode ser utilizado para outro fim comercial que não o exercício das atividades laborais do funcionário, nos termos do seu contrato de trabalho;",
    "Nos casos de dano, perda, furto e demais sinistros durante o período, o equipamento será de total responsabilidade do usuário;",
    "A T.I. não se responsabilizará por nenhum tipo de informação deixada no aparelho;",
    "Não deve ser repassado internamente sem o conhecimento da T.I;",
    "Em caso de desligamento, a linha, o aparelho e seus acessórios devem ser devolvidos a T.I. em perfeitas condições de uso, lembrando que ambos pertencem a Midea Carrier;",
    "Ao assinar este, o colaborador assume que leu e está ciente da “NORMA DE UTILIZAÇÃO DO SERVIÇO DE TELEFONIA MÓVEL”."
  ],
  renewalRule: "Aparelho não está sujeito a política de troca por vencimento;",
  pukText: " (cartão com a senha PUK entregue ao usuário)",
  datePrefix: "",
  dateSeparator: ", ",
  dateSuffix: ".",
  signature: "Assinatura do Funcionário:",
  footerText: ""
};

const TEMPLATE_EDITOR_FIELDS = [
  ["templateHeaderText", "headerText"],
  ["templateTitle", "title"],
  ["templateTicketLabel", "ticketLabel"],
  ["templateIntro", "intro"],
  ["templateCollaboratorTitle", "collaboratorTitle"],
  ["templateLabelName", "labelName"],
  ["templateLabelMatricula", "labelMatricula"],
  ["templateLabelLocal", "labelLocal"],
  ["templateLabelCC", "labelCC"],
  ["templateDeviceTitle", "deviceTitle"],
  ["templateLabelDeviceType", "labelDeviceType"],
  ["templateDeviceType", "deviceType"],
  ["templateLabelImei1", "labelImei1"],
  ["templateLabelImei2", "labelImei2"],
  ["templateLabelSerial", "labelSerial"],
  ["templateLabelLine", "labelLine"],
  ["templateLabelChip", "labelChip"],
  ["templateLabelModel", "labelModel"],
  ["templateAccessoryIntro", "accessoryIntro"],
  ["templateAccessoryCharger", "accessoryCharger"],
  ["templateAccessoryHeadphones", "accessoryHeadphones"],
  ["templateAccessoryAdapter", "accessoryAdapter"],
  ["templateRulesIntro", "rulesIntro"],
  ["templateRenewalRule", "renewalRule"],
  ["templatePukText", "pukText"],
  ["templateDatePrefix", "datePrefix"],
  ["templateDateSeparator", "dateSeparator"],
  ["templateDateSuffix", "dateSuffix"],
  ["templateSignature", "signature"],
  ["templateFooterText", "footerText"]
];

function createDefaultTemplateSettings() {
  return {
    ...TEMPLATE_TEXT_DEFAULTS,
    headerLogo: document.querySelector(".header img")?.getAttribute("src") || "",
    footerLogo: document.querySelector(".footer img")?.getAttribute("src") || ""
  };
}

function cloneDefaultTemplateSettings() {
  return JSON.parse(JSON.stringify(defaultTemplateSettings));
}

function loadTemplateSettings() {
  const defaults = cloneDefaultTemplateSettings();
  try {
    const saved = JSON.parse(localStorage.getItem(TEMPLATE_STORAGE_KEY) || "{}");
    return {
      ...defaults,
      ...saved,
      rules: Array.isArray(saved.rules) ? saved.rules : defaults.rules
    };
  } catch (error) {
    console.error("Não foi possível carregar o modelo salvo:", error);
    return defaults;
  }
}

function setLogoPreview(image, source) {
  if (source) {
    image.src = source;
    image.hidden = false;
  } else {
    image.removeAttribute("src");
    image.hidden = true;
  }
}

function setTemplateLabel(listItem, text) {
  const label = listItem?.querySelector("strong");
  if (label) label.textContent = `${text}:`;
}

function applyTemplateSettings() {
  const setText = (selector, value) => {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  };

  setText(".title", templateSettings.title);
  const ticket = document.querySelector(".ticket");
  if (ticket?.firstChild) ticket.firstChild.textContent = `${templateSettings.ticketLabel}: `;
  setText(".intro", templateSettings.intro);

  const header = document.querySelector(".header");
  const headerImage = header.querySelector("img");
  let headerCopy = header.querySelector(".template-header-copy");
  if (!headerCopy) {
    headerCopy = document.createElement("div");
    headerCopy.className = "template-copy template-header-copy";
    header.insertBefore(headerCopy, headerImage);
  }
  headerCopy.textContent = templateSettings.headerText;
  setLogoPreview(headerImage, templateSettings.headerLogo);

  const footer = document.querySelector(".footer");
  const footerImage = footer.querySelector("img");
  let footerCopy = footer.querySelector(".template-footer-copy");
  if (!footerCopy) {
    footerCopy = document.createElement("div");
    footerCopy.className = "template-copy template-footer-copy";
    footer.insertBefore(footerCopy, footerImage);
  }
  footerCopy.textContent = templateSettings.footerText;
  setLogoPreview(footerImage, templateSettings.footerLogo);

  document.querySelectorAll(".section-title")[0].textContent = `${templateSettings.collaboratorTitle}:`;
  document.querySelectorAll(".section-title")[1].textContent = `${templateSettings.deviceTitle}:`;
  const lists = document.querySelectorAll(".data-list");
  [templateSettings.labelName, templateSettings.labelMatricula, templateSettings.labelLocal, templateSettings.labelCC]
    .forEach((label, index) => setTemplateLabel(lists[0].children[index], label));

  const deviceLabels = [
    templateSettings.labelDeviceType,
    templateSettings.labelImei1,
    templateSettings.labelImei2,
    templateSettings.labelSerial,
    templateSettings.labelLine,
    templateSettings.labelChip,
    templateSettings.labelModel
  ];
  deviceLabels.forEach((label, index) => setTemplateLabel(lists[1].children[index], label));
  const deviceTypeItem = lists[1].children[0];
  const deviceTypeValue = Array.from(deviceTypeItem.childNodes).find(node => node.nodeType === Node.TEXT_NODE);
  if (deviceTypeValue) deviceTypeValue.nodeValue = ` ${templateSettings.deviceType}`;

  const accessories = document.querySelector(".accessories");
  const marks = ["vCarregador", "vFone", "vUsb"].map(id => document.getElementById(id));
  const markValues = marks.map(mark => mark.textContent);
  accessories.replaceChildren(
    document.createTextNode("("), marks[0], document.createTextNode(`) ${templateSettings.accessoryCharger}   (`),
    marks[1], document.createTextNode(`) ${templateSettings.accessoryHeadphones}   (`),
    marks[2], document.createTextNode(`) ${templateSettings.accessoryAdapter}`)
  );
  accessories.previousElementSibling.textContent = templateSettings.accessoryIntro;
  const rulesList = document.querySelector(".rules");
  rulesList.previousElementSibling.textContent = templateSettings.rulesIntro;
  const ruleTexts = templateSettings.rules.filter(rule => String(rule).trim());
  const renewalIndex = Math.min(5, ruleTexts.length);
  const ruleItems = ruleTexts.slice(0, renewalIndex).map(text => {
    const item = document.createElement("li");
    item.textContent = text;
    return item;
  });
  if (templateSettings.renewalRule.trim()) {
    const renewalItem = document.createElement("li");
    renewalItem.id = "regraVencimento";
    renewalItem.textContent = templateSettings.renewalRule;
    ruleItems.push(renewalItem);
  }
  ruleItems.push(...ruleTexts.slice(renewalIndex).map(text => {
    const item = document.createElement("li");
    item.textContent = text;
    return item;
  }));
  rulesList.replaceChildren(...ruleItems);

  const dateLine = document.querySelector(".date-line");
  const city = document.getElementById("vCidade");
  const date = document.getElementById("vData");
  dateLine.replaceChildren(
    document.createTextNode(templateSettings.datePrefix),
    city,
    document.createTextNode(templateSettings.dateSeparator),
    date,
    document.createTextNode(templateSettings.dateSuffix)
  );
  setText(".signature", templateSettings.signature);

  setLogoPreview(document.getElementById("templateHeaderLogoPreview"), templateSettings.headerLogo);
  setLogoPreview(document.getElementById("templateFooterLogoPreview"), templateSettings.footerLogo);
  atualizarTermo();
}

function persistTemplateSettings() {
  clearTimeout(templateSaveTimer);
  try {
    localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(templateSettings));
    document.getElementById("templateSaveStatus").textContent = "Modelo salvo neste computador.";
  } catch (error) {
    console.error("Não foi possível salvar o modelo:", error);
    document.getElementById("templateSaveStatus").textContent = "Não foi possível salvar. Reduza o tamanho dos logos.";
  }
}

function scheduleTemplateSave() {
  const status = document.getElementById("templateSaveStatus");
  status.textContent = "Salvando alterações...";
  clearTimeout(templateSaveTimer);
  templateSaveTimer = setTimeout(persistTemplateSettings, 250);
}

function bindTemplateLogo(inputId, settingKey, previewId, removeButtonId) {
  const input = document.getElementById(inputId);
  input.addEventListener("change", () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
      document.getElementById("templateSaveStatus").textContent = "Use PNG, JPG ou WebP de até 2 MB.";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      templateSettings[settingKey] = String(reader.result || "");
      setLogoPreview(document.getElementById(previewId), templateSettings[settingKey]);
      applyTemplateSettings();
      persistTemplateSettings();
    };
    reader.onerror = () => {
      document.getElementById("templateSaveStatus").textContent = "Não foi possível ler esse arquivo de imagem.";
    };
    reader.readAsDataURL(file);
  });

  document.getElementById(removeButtonId).addEventListener("click", () => {
    templateSettings[settingKey] = "";
    applyTemplateSettings();
    persistTemplateSettings();
  });
}

function setupTemplateEditor() {
  defaultTemplateSettings = createDefaultTemplateSettings();
  templateSettings = loadTemplateSettings();

  TEMPLATE_EDITOR_FIELDS.forEach(([elementId, settingKey]) => {
    const input = document.getElementById(elementId);
    input.value = templateSettings[settingKey];
    input.addEventListener("input", () => {
      templateSettings[settingKey] = input.value;
      applyTemplateSettings();
      scheduleTemplateSave();
    });
  });

  const rulesInput = document.getElementById("templateRules");
  rulesInput.value = templateSettings.rules.join("\n");
  rulesInput.addEventListener("input", () => {
    templateSettings.rules = rulesInput.value.split(/\r?\n/).map(rule => rule.trim()).filter(Boolean);
    applyTemplateSettings();
    scheduleTemplateSave();
  });

  bindTemplateLogo("templateHeaderLogoFile", "headerLogo", "templateHeaderLogoPreview", "btnRemoveHeaderLogo");
  bindTemplateLogo("templateFooterLogoFile", "footerLogo", "templateFooterLogoPreview", "btnRemoveFooterLogo");
  document.getElementById("btnResetTemplate").addEventListener("click", () => {
    templateSettings = cloneDefaultTemplateSettings();
    localStorage.removeItem(TEMPLATE_STORAGE_KEY);
    setupTemplateEditorFields();
    applyTemplateSettings();
    document.getElementById("templateSaveStatus").textContent = "Modelo original restaurado.";
  });
  applyTemplateSettings();
}

function setupTemplateEditorFields() {
  TEMPLATE_EDITOR_FIELDS.forEach(([elementId, settingKey]) => {
    document.getElementById(elementId).value = templateSettings[settingKey];
  });
  document.getElementById("templateRules").value = templateSettings.rules.join("\n");
}

window.addEventListener("beforeunload", persistTemplateSettings);
setupTemplateEditor();

function atualizarTermo() {
  try { // Adicionado try-catch para depuração
    document.getElementById("vTicket").textContent = document.getElementById("fTicket").value;
    document.getElementById("vNome").textContent = document.getElementById("fNome").value;
    document.getElementById("vMatricula").textContent = document.getElementById("fMatricula").value;
    document.getElementById("vCC").textContent = document.getElementById("fCC").value;
    document.getElementById("vLocalidade").textContent = document.getElementById("fLocalidade").value;
    document.getElementById("vModelo").textContent = document.getElementById("fModelo").value; // This should now be correct
    document.getElementById("vImei").textContent = document.getElementById("fImei").value;
  document.getElementById("vImei2").textContent = document.getElementById("fImei2").value;
  document.getElementById("vSerie").textContent = document.getElementById("fSerie").value;
  document.getElementById("vLinha").textContent = document.getElementById("fLinha").value;
  document.getElementById("vChip").textContent = document.getElementById("fChip").value;
  document.getElementById("vCartaoPuk").textContent =
    document.getElementById("cCartaoPuk").checked ? templateSettings.pukText : "";
  document.getElementById("vCidade").textContent = document.getElementById("fCidade").value;
  document.getElementById("vData").textContent = document.getElementById("fData").value;

  document.getElementById("linhaImei2").style.display =
    document.getElementById("fImei2").value.trim() ? "list-item" : "none";

  document.getElementById("linhaTelefone").style.display =
    document.getElementById("fLinha").value.trim() ? "list-item" : "none";

  document.getElementById("linhaChip").style.display =
    document.getElementById("fChip").value.trim() ? "list-item" : "none";

  const modeloTermo = document.getElementById("fModeloTermo").value;
  const renewalRule = document.getElementById("regraVencimento");
  if (renewalRule) {
    renewalRule.style.display = (modeloTermo === "A07" || modeloTermo === "A06") ? "list-item" : "none";
  }

  document.getElementById("vCarregador").textContent =
    document.getElementById("cCarregador").checked ? "X" : " ";

  document.getElementById("vFone").textContent =
    document.getElementById("cFone").checked ? "X" : " ";

    document.getElementById("vUsb").textContent =
      document.getElementById("cUsb").checked ? "X" : " ";
  } catch (error) {
    console.error("Erro ao atualizar o termo:", error);
    mostrarStatus("Erro ao atualizar o termo. Verifique o console para detalhes.");
  }
}

ids.forEach(id => document.getElementById(id).addEventListener("input", atualizarTermo));
document.getElementById("fModeloTermo").addEventListener("change", function() {
  // REMOVIDO: Não sobrescrever fModelo aqui. fModelo é preenchido diretamente do registro.
  // const modelos = { A56: "Samsung Galaxy A56", iPhone: "iPhone", A07: "Samsung Galaxy A07", A06: "Samsung Galaxy A06" };
  // document.getElementById("fModelo").value = modelos[this.value] || "Samsung Galaxy A56";
  
  // Regra específica para iPhone: desmarca o carregador
  document.getElementById("cCarregador").checked = (this.value !== "iPhone");
  atualizarTermo();
});
["cCarregador","cFone","cUsb","cCartaoPuk"].forEach(id =>
  document.getElementById(id).addEventListener("change", atualizarTermo)
);

// NOVO: Adiciona um listener para o campo de modelo do telefone.
// Isso garante que, ao digitar o modelo, o "Modelo do Termo" correto seja selecionado,
// ativando as regras de negócio associadas (como a regra de vencimento).
document.getElementById("fModelo").addEventListener("input", function() {
    const modeloValue = this.value.toLowerCase();
    const modeloTermoSelect = document.getElementById("fModeloTermo");
    let newModeloTermo = "A56"; // Padrão

    if (modeloValue.includes("iphone")) {
        newModeloTermo = "iPhone";
    } else if (modeloValue.includes("a07")) {
        newModeloTermo = "A07";
    } else if (modeloValue.includes("a06")) {
        newModeloTermo = "A06";
    }
    
    // Só atualiza e dispara o evento se o valor realmente mudar
    if (modeloTermoSelect.value !== newModeloTermo) {
        modeloTermoSelect.value = newModeloTermo;
        // Dispara o evento 'change' para que a lógica associada (desmarcar carregador, atualizar regra de vencimento) seja executada.
        modeloTermoSelect.dispatchEvent(new Event('change'));
    }
});

function dadosFormulario() {
  return {
    modeloTermo: document.getElementById("fModeloTermo").value,
    ticket: document.getElementById("fTicket").value.trim(),
    nome: document.getElementById("fNome").value.trim(),
    matricula: document.getElementById("fMatricula").value.trim(),
    cc: document.getElementById("fCC").value.trim(),
    localidade: document.getElementById("fLocalidade").value.trim(),
    modelo: document.getElementById("fModelo").value.trim(),
    imei1: document.getElementById("fImei").value.trim(),
    imei2: document.getElementById("fImei2").value.trim(),
    serie: document.getElementById("fSerie").value.trim(),
    linha: document.getElementById("fLinha").value.trim(),
    chip: document.getElementById("fChip").value.trim(),
    cartaoPuk: document.getElementById("cCartaoPuk").checked,
    cidade: document.getElementById("fCidade").value.trim(),
    data: document.getElementById("fData").value.trim(),
    carregador: document.getElementById("cCarregador").checked,
    fone: document.getElementById("cFone").checked,
    usb: document.getElementById("cUsb").checked,
    selecionado: true
  };
}

function atualizarSeletorTickets(registroAtual = null) {
  const select = document.getElementById("ticketPreviewSelect");
  if (!select) return;
  const previous = registroAtual ? String(registros.indexOf(registroAtual)) : select.value;
  select.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = registros.length ? "Selecione um ticket da planilha carregada" : "Importe uma planilha para consultar os tickets";
  select.appendChild(placeholder);
  registros.forEach((registro, index) => {
    const ticket = String(registro.ticket || "").trim();
    if (!ticket) return;
    const option = document.createElement("option");
    option.value = String(index);
    const detalhes = [registro.nome, registro.serie ? "S/N " + registro.serie : "", registro.imei1 ? "IMEI " + registro.imei1 : ""].filter(Boolean);
    option.textContent = ticket + (detalhes.length ? " — " + detalhes.join(" • ") : "");
    select.appendChild(option);
  });
  if (previous && Array.from(select.options).some(option => option.value === previous)) select.value = previous;
  else select.value = "";
}

document.getElementById("ticketPreviewSelect")?.addEventListener("change", event => {
  const index = Number(event.target.value);
  if (!event.target.value || !Number.isInteger(index) || !registros[index]) return;
  const registro = registros[index];
  preencherFormulario(registro);
  atualizarTermo();
  abrirModo("individual");
  mostrarStatus("Termo do ticket " + (registro.ticket || "") + " carregado para conferência. Nenhuma movimentação foi realizada.");
});
function preencherFormulario(r) {
  // 1. Preenche todos os campos de texto e checkboxes com os dados do registro
  document.getElementById("fTicket").value = r.ticket || "";
  document.getElementById("fNome").value = r.nome || "";
  document.getElementById("fMatricula").value = r.matricula || "";
  document.getElementById("fCC").value = r.cc || "";
  document.getElementById("fLocalidade").value = r.localidade || "";
  document.getElementById("fModelo").value = r.modelo || "";
  document.getElementById("fImei").value = r.imei1 || "";
  document.getElementById("fImei2").value = r.imei2 || "";
  document.getElementById("fSerie").value = r.serie || "";
  document.getElementById("fLinha").value = r.linha || "";
  document.getElementById("fChip").value = r.chip || "";
  document.getElementById("cCartaoPuk").checked = Boolean(r.cartaoPuk);

  // ALTERADO: Pega a cidade e remove o estado (ex: "Curitiba - PR" vira "Curitiba")
  const cidadeCompleta = r.cidade || r.localidade || "Curitiba";
  document.getElementById("fCidade").value = cidadeCompleta.split(/[-/]/)[0].trim();

  document.getElementById("fData").value = r.data || hojePorExtenso();
  document.getElementById("cCarregador").checked = r.carregador;
  document.getElementById("cFone").checked = r.fone;
  document.getElementById("cUsb").checked = r.usb;

  // 2. Lógica dedicada e final para o modelo do termo
  // Se o modelo do aparelho for iPhone, força a seleção. Senão, usa o que veio do arquivo ou o padrão "A56".

  document.getElementById("fModeloTermo").value = r.modeloTermo || "A56";

  // 3. Dispara o evento 'change' para que a UI (carregador, regras de vencimento, etc.) seja atualizada
  document.getElementById("fModeloTermo").dispatchEvent(new Event('change'));
  const ticketSelect = document.getElementById("ticketPreviewSelect");
  if (ticketSelect) {
    const currentIndex = registros.indexOf(r);
    ticketSelect.value = currentIndex >= 0 ? String(currentIndex) : "";
  }
}

function limparNomeArquivo(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

function nomePdf(r) {
  const local = limparNomeArquivo(r.localidade || "Local");
  const nome = limparNomeArquivo(r.nome || "Sem_Nome");
  const serie = limparNomeArquivo(r.serie || r.imei1 || "Sem_Serie");
  return `${local}_TR_Celular_${r.modeloTermo || "A56"}_${nome}_NS_${serie}.pdf`;
}

async function registerElectronicEvidence(blob, documentData = {}) {
  const client = window.inventorySupabase || (window.parent && window.parent.inventorySupabase);
  if (!client) throw new Error("Não foi possível acessar a sessão do inventário. Recarregue a página e entre novamente.");
  const { data: { session }, error: sessionError } = await client.auth.getSession();
  if (sessionError || !session?.access_token || !session.user?.id) throw new Error("Sua sessão expirou. Entre novamente no inventário.");
  const signers = typeof window.getElectronicSignatureMetadata === "function" ? window.getElectronicSignatureMetadata() : [];
  if (!signers.length) throw new Error("Nenhuma assinatura eletrônica concluída foi encontrada.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (new TextDecoder("latin1").decode(bytes.subarray(0, 5)) !== "%PDF-") throw new Error("O arquivo gerado não é um PDF válido.");
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 0x8000) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
  const response = await fetch("/api/record-electronic-evidence", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + session.access_token },
    body: JSON.stringify({
      pdfBase64: btoa(chunks.join("")),
      signers,
      documentData: {
        ticket: String(documentData.ticket || "").slice(0, 80),
        nome: String(documentData.nome || "").slice(0, 120),
        matricula: String(documentData.matricula || "").slice(0, 60),
        localidade: String(documentData.localidade || "").slice(0, 100),
        modelo: String(documentData.modelo || "").slice(0, 120),
        imei1: String(documentData.imei1 || "").slice(0, 40),
        imei2: String(documentData.imei2 || "").slice(0, 40),
        serial: String(documentData.serie || "").slice(0, 80)
      }
    })
  });
  if (!response.ok) {
    let message = "Não foi possível registrar as evidências da assinatura eletrônica.";
    try { message = (await response.json()).error || message; } catch {}
    throw new Error(message);
  }
  const result = await response.json();
  if (!/^[a-f0-9]{64}$/.test(String(result.pdfSha256 || ""))) throw new Error("O servidor não confirmou a integridade do PDF.");
  const status = document.getElementById("signatureConfigStatus");
  if (status) status.textContent = "Assinatura eletrônica registrada. Hash SHA-256 calculado pelo servidor e evidências salvas no histórico.";
  return blob;
}
function stateSignatureRole(node) {
  const id = node?.dataset?.signatureId;
  try {
    const saved = JSON.parse(localStorage.getItem("termElectronicSignatures.v1") || "{}");
    return saved.fields?.find(field => field.id === id)?.role || "";
  } catch { return ""; }
}
async function pdfBlobAtual() {
  const elemento = document.getElementById("termo");
  const signatureNodes = Array.from(elemento.querySelectorAll(".signature-field"));
  const wasSignatureEnabled = elemento.classList.contains("signature-enabled");
  const layout = document.querySelector(".layout");
  const wasMobilePreview = layout?.classList.contains("mobile-show-preview") || false;
  const previewArea = elemento.closest(".preview-area");
  const previousPreviewDisplay = previewArea?.style.display ?? "";
  const previousPreviewVisibility = previewArea?.style.visibility ?? "";
  const originalSignaturePositions = signatureNodes.map(node => ({node,left:node.style.left,top:node.style.top}));
  if (window.__termBatchExport && !window.__termBatchSigningActive) { signatureNodes.forEach(node => node.classList.add("batch-hidden")); elemento.classList.remove("signature-enabled"); }
  layout?.classList.add("mobile-show-preview");
  if (previewArea) { previewArea.style.display="block"; previewArea.style.visibility="visible"; }
  elemento.classList.add("pdf-exporting");
  try {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    /* Alinha o campo do colaborador à linha real após aplicar o layout A4. */
    const employeeFields = signatureNodes.filter(node => String(stateSignatureRole(node)).toLocaleLowerCase("pt-BR").includes("colaborador"));
    const signatureLine = elemento.querySelector(".signature");
    const pageRect = elemento.getBoundingClientRect();
    const lineRect = signatureLine?.getBoundingClientRect();
    if (employeeFields.length && lineRect && pageRect.width > 0 && pageRect.height > 0) {
      const mmPerPxX = 210 / pageRect.width, mmPerPxY = 297 / pageRect.height;
      employeeFields.forEach(node => {
        const leftPx = lineRect.left - pageRect.left + Math.min(lineRect.width * 0.55, 58);
        const topPx = lineRect.top - pageRect.top + (lineRect.height - node.offsetHeight) / 2;
        node.style.left = (leftPx * mmPerPxX) + "mm";
        node.style.top = (topPx * mmPerPxY) + "mm";
      });
    }
    const canvas = await html2canvas(elemento, {
      scale:2,
      backgroundColor:"#ffffff",
      useCORS:true,
      width:794,
      height:1123,
      windowWidth:1024,
      windowHeight:1448,
      scrollX:0,
      scrollY:0
    });
    const img = canvas.toDataURL("image/jpeg",0.96);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation:"portrait", unit:"mm", format:"a4", compress:true });
    /* O canvas é capturado em proporção A4; não esticar nem deformar no PDF. */
    pdf.addImage(img,"JPEG",0,0,210,297,undefined,"FAST");
    const pdfBlob = pdf.output("blob");
    if ((!window.__termBatchExport || window.__termBatchSigningActive) && elemento.classList.contains("signature-enabled")) {
      return await registerElectronicEvidence(pdfBlob, dadosFormulario());
    }
    return pdfBlob;
  } finally {
    signatureNodes.forEach(node => node.classList.remove("batch-hidden"));
    originalSignaturePositions.forEach(({node,left,top}) => {node.style.left=left;node.style.top=top;});
    if (wasSignatureEnabled) elemento.classList.add("signature-enabled");
    elemento.classList.remove("pdf-exporting");
    if (!wasMobilePreview) layout?.classList.remove("mobile-show-preview");
    if (previewArea) { previewArea.style.display=previousPreviewDisplay; previewArea.style.visibility=previousPreviewVisibility; }
  }
}

function validarCamposObrigatorios() {
  const obrigatorios = [
    ["fTicket", "Ticket"],
    ["fNome", "Nome da pessoa"],
    ["fMatricula", "Matrícula"],
    ["fCC", "Centro de Custo"],
    ["fLocalidade", "Local"],
    ["fModelo", "Modelo do telefone"],
    ["fImei", "IMEI 1"],
    ["fImei2", "IMEI 2"],
    ["fSerie", "Número de série"],
    ["fCidade", "Cidade"],
    ["fData", "Data por extenso"]
  ];
  document.querySelectorAll(".field input.campo-invalido").forEach(el => el.classList.remove("campo-invalido"));
  const faltando = obrigatorios.filter(([id]) => {
    const campo = document.getElementById(id);
    return !campo || !String(campo.value || "").trim();
  });
  if (!faltando.length) return true;
  faltando.forEach(([id]) => document.getElementById(id)?.classList.add("campo-invalido"));
  const nomes = faltando.map(([, nome]) => "• " + nome).join("\n");
  mostrarStatus("Não foi possível gerar o documento. Preencha os campos obrigatórios:\n" + nomes);
  const primeiro = document.getElementById(faltando[0][0]);
  primeiro?.scrollIntoView({ behavior: "smooth", block: "center" });
  primeiro?.focus({ preventScroll: true });
  return false;
}

async function gerarPdfIndividual() {
  atualizarTermo(); // Garante que o preview esteja atualizado com os últimos dados do formulário
  const r = dadosFormulario();

  if (!validarCamposObrigatorios()) return;

  if (typeof validateElectronicSignatures === "function" && !validateElectronicSignatures()) return;
  mostrarStatus("Gerando PDF...");
  // Adicionar um pequeno atraso para garantir que o DOM seja renderizado antes de capturar
  await new Promise(resolve => setTimeout(resolve, 50)); // 50ms should be enough

  let blob;
  try { blob = await pdfBlobAtual(); }
  catch (error) { mostrarStatus(error && error.message ? error.message : "Falha ao gerar ou assinar o PDF."); return; }
  baixarBlob(blob, nomePdf(r));
  mostrarStatus("PDF individual gerado.");
  // Registra o PDF individual no histórico e solicita a baixa automática do aparelho no estoque.
  const generatedAt = new Date().toISOString();
  const generatedTerm = {
    modeloTermo: r.modeloTermo || "A56",
    ticket: r.ticket || "",
    nome: r.nome || "",
    matricula: r.matricula || "",
    local: r.localidade || "",
    marcaModelo: r.modelo || "",
    imei1: r.imei1 || "",
    imei2: r.imei2 || "",
    sn: r.serie || "",
    chip: r.chip || "",
    cc: r.cc || "",
    nomeTecnico: r.nomeTecnico || "",
    pdfGeradoEm: generatedAt,
    origemGeracao: "individual"
  };
  const identifier = getGeneratedTermId(r.ticket, r.serie || r.imei1);
  publishGeneratedTermIds([identifier], [generatedTerm]);
}

function baixarBlob(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function adicionarAtualAoLote() {
  const r = dadosFormulario();

  if (!r.nome && !r.serie && !r.imei1) {
    mostrarStatus("Preencha os dados antes de adicionar.");
    return;
  }

  registros.push(r);
  filtroAtual = [...registros];
  renderizarTabela();
  mostrarStatus("Registro adicionado ao lote.");
}

function normalizar(texto) {
  return String(texto ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function valor(linha, aliases) {
  const mapa = {};
  Object.keys(linha).forEach(k => mapa[normalizar(k)] = linha[k]);

  for (const alias of aliases) {
    const k = normalizar(alias);
    if (Object.prototype.hasOwnProperty.call(mapa, k)) {
      return String(mapa[k] ?? "").trim();
    }
  }

  return "";
}

function cleanCSVField(field) {
    if (!field) return '';
    return field.replace(/^[="]+/, '').replace(/[="]+$/, '');
}

function converterLinha(linha) {
  const modeloTelefone = valor(linha, ["Modelo do Telefone", "Modelo Telefone", "Modelo", "Marca e Modelo", "MARCA_MODELO"]);
  const modeloInformado = valor(linha, ["Modelo do Termo", "Tipo de Termo", "Modelo Termo"]);
  
  let modeloTermoFinal;

  // Lógica Aprimorada: iPhone tem prioridade máxima.
  if (/iphone/i.test(modeloTelefone)) {
    modeloTermoFinal = "iPhone";
  } else if (modeloInformado) {
    // Se não for iPhone, usa o modelo informado (normalizado) ou A56 como padrão.
    const upperModelo = modeloInformado.toUpperCase();
    modeloTermoFinal = ["A56", "A07", "A06"].includes(upperModelo) ? upperModelo : "A56";
  } else {
    // Se nenhum modelo de termo foi informado, deduz a partir do modelo do telefone.
    if (/A07/i.test(modeloTelefone)) modeloTermo = "A07";
    else if (/A06/i.test(modeloTelefone)) modeloTermo = "A06";
    else modeloTermo = "A56";
    modeloTermoFinal = modeloTermo;
  }

  return {
    modeloTermo: modeloTermoFinal,
    imei1: cleanCSVField(valor(linha, ["IMEI1","IMEI 1"])),
    imei2: cleanCSVField(valor(linha, ["IMEI2","IMEI 2"])),
    serie: cleanCSVField(valor(linha, ["Serie","Série","Número de Série","Numero Serie","S/N","NS"])),
    modelo: modeloTelefone,
    nome: valor(linha, ["Nome da Pessoa","Nome do Colaborador","Nome Colaborador","Nome","Usuário","Usuario","Colaborador","Funcionário","Funcionario"]),
    matricula: valor(linha, ["Matrícula","Matricula"]),
    localidade: valor(linha, ["Local","Localidade"]),
    cidade: valor(linha, ["Cidade"]),
    cc: valor(linha, ["CC","Centro de Custo","Centro Custo"]),
    ticket: valor(linha, ["Ticket","Ticket / Chamado","Chamado"]),
    linha: cleanCSVField(valor(linha, ["Linha","LINHA","Número da Linha","Numero da Linha","Telefone","Número do Telefone","Numero do Telefone"])),
    chip: valor(linha, ["CHIP","Chip","ICCID"]),
    cartaoPuk: /^(sim|s|true|1|x)$/i.test(valor(linha, ["Cartão PUK","Cartao PUK","PUK","Cartão com PUK","Cartao com PUK"])),
    data: valor(linha, ["Data"]) || hojePorExtenso(),
    carregador: modeloTermoFinal !== "iPhone",
    fone: false,
    usb: false,
    selecionado: true
  };
}

/**

/* Importação assistida: cruza a planilha com a cópia atualizada do estoque. */
let stockImportRows = [];

function normalizeStockImportId(value) {
  return String(value ?? "").replace(/\D/g, "");
}
function normalizeStockImportSerial(value) {
  return String(value ?? "").trim().toUpperCase().replace(/\s+/g, "");
}
function renderStockImportPreview() {
  const body = document.getElementById("stockImportBody");
  const summary = document.getElementById("stockImportSummary");
  if (!body || !summary) return;
  body.replaceChildren();
  if (!stockImportRows.length) {
    const tr = document.createElement("tr"), td = document.createElement("td");
    td.colSpan = 5; td.textContent = "Aguardando planilha."; tr.appendChild(td); body.appendChild(tr);
    summary.textContent = "Nenhuma planilha analisada.";
  } else {
    const approved = stockImportRows.filter(row => row.state === "ok").length;
    const blocked = stockImportRows.length - approved;
    summary.textContent = stockImportRows.length + " linha(s) analisada(s) • " + approved + " aprovada(s) • " + blocked + " pendente(s) ou bloqueada(s).";
    stockImportRows.forEach(row => {
      const tr = document.createElement("tr");
      [String(row.line), row.record.nome || "Não informado", row.identifier || "Sem identificador", row.deviceLabel || "—"].forEach(value => {
        const td = document.createElement("td"); td.textContent = value; tr.appendChild(td);
      });
      const stateCell = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "stock-import-state " + (row.state === "ok" ? "ok" : row.state === "warn" ? "warn" : "bad");
      badge.textContent = row.message;
      stateCell.appendChild(badge); tr.appendChild(stateCell); body.appendChild(tr);
    });
  }
  const approved = stockImportRows.filter(row => row.state === "ok").length;
  const exportButton = document.getElementById("btnExportStockImport");
  const applyButton = document.getElementById("btnApplyStockImport");
  if (exportButton) exportButton.disabled = approved === 0;
  if (applyButton) applyButton.disabled = approved === 0;
}

async function processStockAssistedImport(file) {
  if (!file) return;
  if (typeof XLSX === "undefined") {
    mostrarStatus("Biblioteca Excel indisponível. Atualize a página e tente novamente.");
    return;
  }
  let snapshot;
  try { snapshot = JSON.parse(localStorage.getItem("inventario_stock_snapshot_v1") || "null"); }
  catch (_) { snapshot = null; }
  if (!snapshot || !Array.isArray(snapshot.items)) {
    stockImportRows = [];
    renderStockImportPreview();
    mostrarStatus("Não encontrei a cópia do estoque. Abra o inventário principal, vincule a pasta de dados e aguarde o carregamento antes de importar.");
    return;
  }
  try {
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellText: true, cellDates: false });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!firstSheet) throw new Error("A planilha não possui uma primeira aba válida.");
    const sourceRows = XLSX.utils.sheet_to_json(firstSheet, { defval: "", raw: false });
    if (!sourceRows.length) throw new Error("A planilha está vazia.");
    const stock = snapshot.items;
    const usedStockIds = new Set();
    stockImportRows = sourceRows.map((source, index) => {
      const record = converterLinha(source);
      const imei1 = normalizeStockImportId(record.imei1);
      const imei2 = normalizeStockImportId(record.imei2);
      const serial = normalizeStockImportSerial(record.serie);
      const hasIdentifier = Boolean(imei1 || imei2 || serial);
      const candidates = stock.filter(item => {
        const stockImeis = [normalizeStockImportId(item.imei1), normalizeStockImportId(item.imei2)].filter(Boolean);
        const stockSerial = normalizeStockImportSerial(item.sn);
        return (imei1 && stockImeis.includes(imei1)) ||
          (imei2 && stockImeis.includes(imei2)) ||
          (serial && stockSerial && serial === stockSerial);
      });
      let state = "bad", message = "Não encontrado no estoque", item = null;
      if (!hasIdentifier) {
        message = "Informe IMEI ou número de série";
      } else if (candidates.length > 1) {
        message = "Identificadores apontam para aparelhos diferentes";
      } else if (candidates.length === 1) {
        item = candidates[0];
        const stockKey = String(item.id ?? [item.imei1, item.imei2, item.sn].join("|"));
        const normalizedStatus = String(item.status || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const stockImeis = [normalizeStockImportId(item.imei1), normalizeStockImportId(item.imei2)].filter(Boolean);
        const stockSerial = normalizeStockImportSerial(item.sn);
        const identifiersConflict = (imei1 && !stockImeis.includes(imei1)) ||
          (imei2 && !stockImeis.includes(imei2)) ||
          (serial && stockSerial && serial !== stockSerial);
        if (identifiersConflict) {
          message = "Identificadores divergentes para o mesmo aparelho";
        } else if (usedStockIds.has(stockKey)) {
          message = "Aparelho repetido nesta planilha";
        } else if (normalizedStatus !== "disponivel") {
          state = "warn";
          message = "Bloqueado: status " + (item.status || "indefinido");
        } else if (!record.nome) {
          state = "warn";
          message = "Aparelho disponível, mas falta colaborador";
        } else {
          state = "ok";
          message = "Aprovado — disponível";
          usedStockIds.add(stockKey);
          record.imei1 = record.imei1 || item.imei1 || "";
          record.imei2 = record.imei2 || item.imei2 || "";
          record.serie = record.serie || item.sn || "";
          record.modelo = item.modelo || record.modelo || "";
          record.localidade = record.localidade || item.localidade || "";
          if (/iphone/i.test(record.modelo)) record.modeloTermo = "iPhone";
          else if (/a07/i.test(record.modelo)) record.modeloTermo = "A07";
          else if (/a06/i.test(record.modelo)) record.modeloTermo = "A06";
          record.selecionado = true;
        }
      }
      const identifier = [record.imei1 && "IMEI 1: " + record.imei1, record.imei2 && "IMEI 2: " + record.imei2, record.serie && "SN: " + record.serie].filter(Boolean).join(" • ");
      return { line: index + 2, record, state, message, identifier, deviceLabel: item ? [item.modelo, item.localidade, item.status].filter(Boolean).join(" • ") : "" };
    });
    renderStockImportPreview();
    const updated = snapshot.updatedAt ? new Date(snapshot.updatedAt).toLocaleString("pt-BR") : "data não informada";
    mostrarStatus("Validação concluída usando o estoque sincronizado em " + updated + ".");
  } catch (error) {
    console.error("Erro ao validar planilha contra estoque:", error);
    stockImportRows = [];
    renderStockImportPreview();
    mostrarStatus("Não foi possível validar a planilha: " + (error.message || "arquivo inválido"));
  }
}

const stockImportInput = document.getElementById("arquivoImportacaoEstoque");
stockImportInput?.addEventListener("change", event => {
  const file = event.target.files && event.target.files[0];
  if (file) processStockAssistedImport(file);
});
document.getElementById("btnApplyStockImport")?.addEventListener("click", () => {
  const approved = stockImportRows.filter(row => row.state === "ok").map(row => ({ ...row.record, selecionado: true }));
  if (!approved.length) return;
  registros = approved;
  filtroAtual = [...registros];
  renderizarTabela();
  abrirModo("lote");
  mostrarStatus(approved.length + " aparelho(s) disponível(is) associado(s) a colaboradores e enviado(s) para a geração em lote. O estoque não foi alterado.");
});
document.getElementById("btnExportStockImport")?.addEventListener("click", () => {
  const approved = stockImportRows.filter(row => row.state === "ok").map(row => ({
    Colaborador: row.record.nome, Matrícula: row.record.matricula, "Centro de Custo": row.record.cc,
    Ticket: row.record.ticket, Modelo: row.record.modelo, "IMEI 1": row.record.imei1,
    "IMEI 2": row.record.imei2, "Número de Série": row.record.serie, Local: row.record.localidade,
    "Modelo do Termo": row.record.modeloTermo
  }));
  if (!approved.length) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(approved), "Aprovados");
  XLSX.writeFile(wb, "Aparelhos_Validados_para_Termos.xlsx");
});
document.getElementById("btnClearStockImport")?.addEventListener("click", () => {
  stockImportRows = [];
  if (stockImportInput) stockImportInput.value = "";
  renderStockImportPreview();
  mostrarStatus("Importação assistida limpa.");
});
renderStockImportPreview();

/**
 * NOVO: Calcula um hash SHA-256 para o conteúdo de um arquivo.
 * Isso cria uma "assinatura digital" única para cada lote.
 */
async function calculateFileHash(file) {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

document.getElementById("arquivoPlanilha").addEventListener("change", async e => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;

  try {
    const hash = await calculateFileHash(arquivo);
    if (processedBatchHashes.includes(hash)) {
      openConfirmModal(
        "Lote Duplicado",
        "Este arquivo de lote já foi processado anteriormente. Deseja carregá-lo mesmo assim?",
        () => processarArquivo(arquivo) // Continua se confirmar
      );
      e.target.value = ""; // Limpa o input para permitir recarregar se cancelar e tentar de novo
      return; // Interrompe a execução aqui, pois o modal cuidará do resto
    }
    currentBatchHash = hash; // Armazena o hash do lote atual
    await processarArquivo(arquivo); // Processa o arquivo se não for duplicado
  } catch (error) {
    console.error("Erro ao calcular o hash do arquivo:", error);
    mostrarStatus("Erro ao verificar o arquivo. Tente novamente.");
    return;
  }
});

/**
 * NOVO: Função para processar o conteúdo do arquivo, separada do evento.
 */
async function processarArquivo(arquivo) {
  try {
    const buffer = await arquivo.arrayBuffer();
    const wb = XLSX.read(buffer, { type: "array" });
    const aba = wb.Sheets[wb.SheetNames[0]];
    const linhas = XLSX.utils.sheet_to_json(aba, { defval: "", raw: false });

    registros = linhas
      .map(converterLinha)
      .filter(r => Object.values(r).some(v => String(v).trim() !== ""));

    filtroAtual = [...registros];
    renderizarTabela();
    mostrarStatus(`${registros.length} registro(s) carregado(s).`);
  } catch (error) {
    console.error("Erro ao processar o arquivo:", error);
    mostrarStatus("Falha ao ler o arquivo. Verifique se o formato está correto.");
  }
}

document.getElementById("pesquisaLote").addEventListener("input", function() {
  const termo = normalizar(this.value);

  filtroAtual = registros.filter(r =>
    Object.values(r).some(v => normalizar(v).includes(termo))
  );

  renderizarTabela();
});

function renderizarTabela() {
  atualizarSeletorTickets();
  const corpo = document.getElementById("corpoLote");
  corpo.innerHTML = "";

  filtroAtual.forEach(r => {
    const indiceReal = registros.indexOf(r);
    const tr = document.createElement("tr");
    if (r.selecionado) tr.classList.add("selected");

    tr.innerHTML = `
      <td><input type="checkbox" ${r.selecionado ? "checked" : ""} onchange="alternarSelecao(${indiceReal}, this.checked)"></td>
      <td>${r.nome || "-"}</td>
      <td>${r.modelo || "-"}</td>
      <td>${r.serie || "-"}</td>
      <td>${r.ticket || "-"}</td>
    `;

    tr.addEventListener("dblclick", () => {
      preencherFormulario(r);
      abrirModo("individual");
    });

    corpo.appendChild(tr);
  });

  atualizarContador();
}

function alternarSelecao(indice, valorSelecionado) {
  registros[indice].selecionado = valorSelecionado;
  renderizarTabela();
}

function selecionarTodos(valorSelecionado) {
  filtroAtual.forEach(r => r.selecionado = valorSelecionado);
  renderizarTabela();
}

function atualizarContador() {
  const selecionados = registros.filter(r => r.selecionado).length;
  document.getElementById("contadorLote").textContent =
    `${selecionados} de ${registros.length} registro(s) selecionado(s).`;
}

function visualizarSelecionado() {
  const r = registros.find(x => x.selecionado);

  if (!r) {
    mostrarStatus("Selecione pelo menos um registro.");
    return;
  }

  preencherFormulario(r);
  abrirModo("individual");
}

async function gerarZipLote() {
  const selecionados = registros.filter(r => r.selecionado);
  if (!selecionados.length) { mostrarStatus("Selecione pelo menos um registro."); return; }
  const assinaturaEmLote = !!document.getElementById("signatureEnabled")?.checked;
  if (assinaturaEmLote && typeof window.beginBatchEmployeeSignatures !== "function") {
    mostrarStatus("Não foi possível iniciar o fluxo de assinatura em lote. Atualize a página e tente novamente."); return;
  }

  window.__termBatchExport = true;
  window.__termBatchSigningActive = assinaturaEmLote;
  const zip = new JSZip(), dadosOriginais = dadosFormulario();
  const concluidos=[], falhas=[];
  if(assinaturaEmLote)window.beginBatchEmployeeSignatures();

  try {
    for (let i = 0; i < selecionados.length; i++) {
      const r = selecionados[i];
      preencherFormulario(r); atualizarTermo();
      mostrarStatus(`Conferindo ${i + 1} de ${selecionados.length}: ${r.nome || r.ticket || "registro"}...`);
      await new Promise(resolve => setTimeout(resolve, 120));

      if (!validarCamposObrigatorios()) {
        falhas.push({nome:r.nome||"Sem nome",ticket:r.ticket||"",motivo:"Campos obrigatórios incompletos"});
        continue;
      }
      if(assinaturaEmLote){
        mostrarStatus(`Aguardando confirmação e assinatura de ${r.nome} (${i+1}/${selecionados.length})...`);
        const confirmado=await window.signBatchEmployee();
        if(!confirmado){
          falhas.push({nome:r.nome||"Sem nome",ticket:r.ticket||"",motivo:"Assinatura/aceite cancelado"});
          window.resetBatchEmployeeSignature(); continue;
        }
        if(typeof validateElectronicSignatures==="function"&&!validateElectronicSignatures()){
          falhas.push({nome:r.nome||"Sem nome",ticket:r.ticket||"",motivo:"Validação da assinatura não aprovada"});
          window.resetBatchEmployeeSignature(); continue;
        }
      }
      try {
        const blob=await pdfBlobAtual();
        zip.file(nomePdf(r),blob);
        concluidos.push({nome:r.nome||"Sem nome",ticket:r.ticket||""});
      } catch(error) {
        falhas.push({nome:r.nome||"Sem nome",ticket:r.ticket||"",motivo:error?.message||"Falha ao gerar/assinar PDF"});
      } finally {
        if(assinaturaEmLote)window.resetBatchEmployeeSignature();
      }
    }
  } catch(error) {
    falhas.push({nome:"Lote",ticket:"",motivo:error?.message||"Falha inesperada"});
  } finally {
    preencherFormulario(dadosOriginais); atualizarTermo();
    window.__termBatchSigningActive=false;window.__termBatchExport=false;
    if(assinaturaEmLote)window.endBatchEmployeeSignatures();
  }

  if(!concluidos.length){mostrarStatus("Nenhum PDF foi gerado. Consulte as pendências e tente novamente.");return;}
  const relatorio=[
    "RELATÓRIO DE GERAÇÃO EM LOTE",
    "Gerados com sucesso: "+concluidos.length,
    "Com pendências: "+falhas.length,
    "",
    "CONCLUÍDOS",
    ...concluidos.map(x=>"- "+x.nome+" | Ticket: "+x.ticket),
    "",
    "PENDÊNCIAS",
    ...(falhas.length?falhas.map(x=>"- "+x.nome+" | Ticket: "+x.ticket+" | "+x.motivo):["Nenhuma"])
  ].join("\n");
  zip.file("Relatorio_Lote.txt",relatorio);
  mostrarStatus("Compactando "+concluidos.length+" PDF(s) e "+falhas.length+" pendência(s)...");
  const arquivoZip=await zip.generateAsync({type:"blob"});
  baixarBlob(arquivoZip,"Termos_Celulares.zip");

  const generatedAt=new Date().toISOString();
  const generatedTerms=selecionados.filter(r=>concluidos.some(x=>x.ticket===String(r.ticket||""))).map(r=>({
    modeloTermo:r.modeloTermo||"A56",ticket:r.ticket||"",nome:r.nome||"",matricula:r.matricula||"",
    local:r.localidade||"",marcaModelo:r.modelo||"",imei1:r.imei1||"",imei2:r.imei2||"",
    sn:r.serie||"",chip:r.chip||"",cc:r.cc||"",nomeTecnico:r.nomeTecnico||"",
    pdfGeradoEm:generatedAt,origemGeracao:"lote"
  }));
  const processedIds=generatedTerms.map(r=>getGeneratedTermId(r.ticket,r.sn));
  if(generatedTerms.length)publishGeneratedTermIds(processedIds,generatedTerms);
  if(currentBatchHash&&falhas.length===0)saveProcessedHash(currentBatchHash);
  mostrarStatus(`Lote concluído: ${concluidos.length} PDF(s) gerado(s), ${falhas.length} pendência(s). O ZIP inclui relatório.`);
}
function mostrarStatus(texto) {
  document.getElementById("status").textContent = texto;
}

/**
 * NOVO: Carrega os hashes dos lotes processados do localStorage.
 */
function loadProcessedHashes() {
    const savedHashes = localStorage.getItem('processedBatchHashes');
    if (savedHashes) {
        processedBatchHashes = JSON.parse(savedHashes);
    }
}

/**
 * NOVO: Salva um novo hash de lote processado no localStorage.
 */
function saveProcessedHash(hash) {
    if (hash && !processedBatchHashes.includes(hash)) {
        processedBatchHashes.push(hash);
        localStorage.setItem('processedBatchHashes', JSON.stringify(processedBatchHashes));
    }
}

atualizarTermo();
renderizarTabela();

 /**
 * NOVO: Preenche o formulário individual com dados da URL ao carregar a página.
 */
function preencherComDadosDaUrl() {
    const params = new URLSearchParams(window.location.search);
    if (params.toString() === "") return; // Sai se não houver parâmetros

    // Mapeia cada parâmetro da URL para o campo correspondente no formulário
    document.getElementById("fTicket").value = params.get("fTicket") || "";
    document.getElementById("fNome").value = params.get("fNome") || "";
    document.getElementById("fMatricula").value = params.get("fMatricula") || "";
    document.getElementById("fCC").value = params.get("fCC") || "";
    document.getElementById("fLocalidade").value = params.get("fLocalidade") || "";
    document.getElementById("fModelo").value = params.get("fModelo") || "";
    document.getElementById("fImei").value = params.get("fImei") || "";
    document.getElementById("fImei2").value = params.get("fImei2") || "";
    document.getElementById("fSerie").value = params.get("fSerie") || "";
    document.getElementById("fLinha").value = params.get("fLinha") || "";
    document.getElementById("fChip").value = params.get("fChip") || "";
    document.getElementById("cCartaoPuk").checked = /^(sim|s|true|1|x)$/i.test(params.get("cCartaoPuk") || "");

    // CORREÇÃO: Preenche o campo Cidade com o valor da localidade vindo da URL.
    document.getElementById("fCidade").value = params.get("fLocalidade") || "Curitiba";
    // E APLICA A REGRA para remover o estado (ex: "Curitiba - PR" vira "Curitiba")
    const cidadeCompleta = params.get("fLocalidade") || "Curitiba";
    document.getElementById("fCidade").value = cidadeCompleta.split(/[-/]/)[0].trim();

    document.getElementById("fModeloTermo").value = params.get("fModeloTermo") || "A56";

    // Dispara a atualização da UI e da folha de visualização
    document.getElementById("fModeloTermo").dispatchEvent(new Event('change'));
    atualizarTermo(); // Garante que a folha seja renderizada
}

/**
 * NOVO: Carrega os dados enviados pela página principal via sessionStorage.
 */
function loadInitialData() {
    // Carrega os IDs de PDFs já gerados do sessionStorage, se existirem.
    // Isso é importante para que, ao gerar um PDF individual, a lista de IDs
    // já contenha os termos gerados anteriormente (seja em lote ou individualmente).
    const storedGeneratedIds = localStorage.getItem('currentGeneratedPdfIds');
    if (storedGeneratedIds) {
        try {
            generatedPdfIds = JSON.parse(storedGeneratedIds);
        } catch (e) {
            console.error("Erro ao carregar generatedPdfIds do sessionStorage:", e);
            generatedPdfIds = [];
        }
    }
}

/**
 * NOVO: Verifica se a página foi aberta com o parâmetro de download automático.
 */
async function autoDownload() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autodownload') === 'true') {
        // Desabilita botões para evitar interação do usuário
        document.querySelectorAll('button').forEach(b => b.disabled = true);
        mostrarStatus("Preparando download automático...");

        try {
            // A função gerarPdfIndividual já faz tudo (atualiza, gera blob, baixa)
            await gerarPdfIndividual();
            
            // Tenta fechar a aba após um pequeno delay para garantir que o download iniciou
            setTimeout(() => {
                mostrarStatus("Download iniciado. Esta aba pode ser fechada.");
                // window.close(); // Comentado pois pode ser bloqueado pelo navegador.
            }, 1500);

        } catch (error) {
            console.error("Erro no download automático:", error);
            mostrarStatus("Falha no download automático. Verifique o console.");
            // Reabilita os botões se der erro
            document.querySelectorAll('button').forEach(b => b.disabled = false);
        }
    }
}

document.addEventListener("DOMContentLoaded", loadProcessedHashes);
document.addEventListener("DOMContentLoaded", preencherComDadosDaUrl);
document.addEventListener("DOMContentLoaded", loadInitialData);
document.addEventListener("DOMContentLoaded", autoDownload);


/* Navegação sequencial dos termos carregados no lote */
(function initTermPreviewNavigation() {
  const termo = document.getElementById("termo");
  const previewArea = termo?.parentElement;
  if (!termo || !previewArea) return;

  const layout = document.querySelector(".layout");
  const panel = document.querySelector(".panel");
  if (layout && panel && !document.querySelector(".mobile-view-switch")) {
    const switcher = document.createElement("div");
    switcher.className = "mobile-view-switch";
    switcher.innerHTML = '<button type="button" class="active" data-mobile-view="form">Preencher</button><button type="button" data-mobile-view="preview">Visualizar termo</button>';
    layout.insertBefore(switcher, panel);
    const previewOnlyMode = new URLSearchParams(location.search).get("previewOnly") === "1";
    if (previewOnlyMode) {
      layout.classList.add("mobile-show-preview");
      switcher.hidden = true;
    }
    switcher.addEventListener("click", event => {
      const button = event.target.closest("[data-mobile-view]");
      if (!button) return;
      const showPreview = button.dataset.mobileView === "preview";
      layout.classList.toggle("mobile-show-preview", showPreview);
      switcher.querySelectorAll("button").forEach(item => item.classList.toggle("active", item === button));
      if (showPreview) requestAnimationFrame(() => window.scrollTo({top:0,behavior:"smooth"}));
    });
  }

  const shell = document.createElement("div");
  shell.className = "term-preview-shell";
  previewArea.insertBefore(shell, termo);
  shell.appendChild(termo);

  const style = document.createElement("style");
  style.textContent = `
    .term-preview-shell{position:relative;display:flex;align-items:center;justify-content:center;width:100%;min-width:0}
    .term-preview-tools{display:none}
    .term-preview-zoom{width:38px;height:36px;padding:0;border:1px solid #d7e0ea;border-radius:10px;background:#fff;color:#25364a;font-size:19px}
    .term-preview-zoom-label{font:600 11px Arial,sans-serif;color:#64748b;min-width:42px;text-align:center}
    .mobile-view-switch{display:none}
    .term-preview-navigation{position:absolute;top:50%;transform:translateY(-50%);z-index:8;width:48px;height:76px;border:1px solid rgba(255,255,255,.7);border-radius:18px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;background:linear-gradient(155deg,rgba(255,255,255,.96),rgba(235,241,248,.88));color:#26384c;box-shadow:0 8px 24px rgba(22,37,55,.16),inset 0 1px 0 rgba(255,255,255,.9);font-size:29px;line-height:1;cursor:pointer;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);transition:transform .2s ease,box-shadow .2s ease,opacity .2s ease,border-color .2s ease}
    .term-preview-navigation span{font-size:9px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;opacity:.68}
    .term-preview-navigation:hover:not(:disabled){transform:translateY(-50%) scale(1.045);box-shadow:0 12px 30px rgba(22,37,55,.23),inset 0 1px 0 rgba(255,255,255,.95);border-color:rgba(80,130,190,.5)}
    .term-preview-navigation:active:not(:disabled){transform:translateY(-50%) scale(.97)}
    .term-preview-navigation:disabled{opacity:.2;cursor:not-allowed;box-shadow:none}
    .term-preview-navigation.prev{left:clamp(5px,calc(50% - 445px),72px)}
    .term-preview-navigation.next{right:clamp(5px,calc(50% - 445px),72px)}
    .term-preview-counter{position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:7;padding:5px 11px;border-radius:20px;background:rgba(25,38,52,.78);color:#fff;font:600 12px/1.2 Arial,sans-serif;white-space:nowrap;pointer-events:none}
    @media(max-width:700px){
      .mobile-view-switch{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px;background:#fff;border:1px solid #e0e6ed;border-radius:12px;margin:8px 0;position:sticky;top:env(safe-area-inset-top);z-index:30;box-shadow:0 4px 14px rgba(20,35,50,.08)}
      .mobile-view-switch button{min-height:42px;border:1px solid #dbe3eb;border-radius:9px;background:#f4f7fa;color:#334155;font-size:14px}
      .mobile-view-switch button.active{background:#176b9d;border-color:#176b9d;color:#fff}
      .layout.mobile-show-preview>.panel{display:none!important}
      .layout.mobile-show-preview>.preview-area{display:block!important}
      .layout:not(.mobile-show-preview)>.preview-area{display:none!important}
      .term-preview-shell{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:0;overflow:visible}
      .term-preview-tools{display:flex;align-items:center;justify-content:center;gap:8px;order:-1;flex:0 0 100%;width:100%;padding:8px;background:#fff;border:1px solid #e2e8f0;border-radius:12px}
      .term-preview-zoom{min-width:42px;min-height:40px}
      .term-preview-shell>.page{order:0;flex:0 0 100%;width:100%;min-width:0}
      .term-preview-navigation{position:static;top:auto;right:auto;left:auto;transform:none;width:calc(50% - 4px);height:42px;min-height:42px;flex:0 0 calc(50% - 4px);flex-direction:row;gap:7px;border-radius:12px;font-size:22px;backdrop-filter:none;-webkit-backdrop-filter:none}
      .term-preview-navigation:hover:not(:disabled),.term-preview-navigation:active:not(:disabled){transform:none}
      .term-preview-navigation span{font-size:9px}
      .term-preview-navigation.prev{order:2}
      .term-preview-navigation.next{order:3}
      .term-preview-counter{position:static;top:auto;left:auto;transform:none;order:1;flex:0 0 100%;width:100%;box-sizing:border-box;text-align:center;margin-top:8px}
    }
    .dark-mode .term-preview-navigation{background:linear-gradient(155deg,rgba(44,57,73,.97),rgba(29,39,52,.94));color:#f4f7fb;border-color:rgba(150,170,195,.3);box-shadow:0 8px 24px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.08)}
  `;
  document.head.appendChild(style);

  const previous = document.createElement("button");
  previous.type = "button";
  previous.className = "term-preview-navigation prev";
  previous.setAttribute("aria-label", "Visualizar termo anterior");
  previous.title = "Termo anterior";
  previous.innerHTML = '<b aria-hidden="true">‹</b><span>Anterior</span>';

  const next = document.createElement("button");
  next.type = "button";
  next.className = "term-preview-navigation next";
  next.setAttribute("aria-label", "Visualizar próximo termo");
  next.title = "Próximo termo";
  next.innerHTML = '<b aria-hidden="true">›</b><span>Próximo</span>';

  const counter = document.createElement("div");
  counter.className = "term-preview-counter";
  counter.setAttribute("aria-live", "polite");
  const tools = document.createElement("div");
  tools.className = "term-preview-tools";
  const zoomOut = document.createElement("button");
  zoomOut.type = "button"; zoomOut.className = "term-preview-zoom"; zoomOut.textContent = "−"; zoomOut.setAttribute("aria-label","Diminuir zoom");
  const zoomLabel = document.createElement("span");
  zoomLabel.className = "term-preview-zoom-label"; zoomLabel.textContent = "100%";
  const zoomIn = document.createElement("button");
  zoomIn.type = "button"; zoomIn.className = "term-preview-zoom"; zoomIn.textContent = "+"; zoomIn.setAttribute("aria-label","Aumentar zoom");
  const zoomReset = document.createElement("button");
  zoomReset.type = "button"; zoomReset.className = "term-preview-zoom"; zoomReset.textContent = "Ajustar"; zoomReset.setAttribute("aria-label","Ajustar à tela");
  tools.append(zoomOut,zoomLabel,zoomIn,zoomReset);
  shell.append(tools, previous, next, counter);
  let previewScale=1;
  const applyZoom=()=>{shell.style.setProperty("--preview-scale",String(previewScale));zoomLabel.textContent=Math.round(previewScale*100)+"%";zoomOut.disabled=previewScale<=1;zoomIn.disabled=previewScale>=1.6;};
  zoomOut.addEventListener("click",()=>{previewScale=Math.max(1,Math.round((previewScale-.1)*10)/10);applyZoom();});
  zoomIn.addEventListener("click",()=>{previewScale=Math.min(1.6,Math.round((previewScale+.1)*10)/10);applyZoom();});
  zoomReset.addEventListener("click",()=>{previewScale=1;applyZoom();});
  applyZoom();

  // Teclados numéricos nos campos que recebem exclusivamente números.
  [["fImei","numeric"],["fImei2","numeric"],["fLinha","tel"],["fChip","numeric"]].forEach(([id,inputmode])=>{
    const input=document.getElementById(id);
    if(input)input.setAttribute("inputmode",inputmode);
  });

  function getQueue() {
    const selected = registros.filter(item => item.selecionado);
    const ticket = String(document.getElementById("fTicket")?.value || "").trim();
    const serie = String(document.getElementById("fSerie")?.value || "").trim();
    const current = registros.find(item => String(item.ticket || "").trim() === ticket && String(item.serie || "").trim() === serie);
    return selected.length && (!current || selected.includes(current)) ? selected : registros;
  }

  function refresh() {
    const queue = getQueue();
    const ticket = String(document.getElementById("fTicket")?.value || "").trim();
    const serie = String(document.getElementById("fSerie")?.value || "").trim();
    const index = queue.findIndex(item => String(item.ticket || "").trim() === ticket && String(item.serie || "").trim() === serie);
    const valid = queue.length > 0 && index >= 0;
    previous.disabled = !valid || index <= 0;
    next.disabled = !valid || index >= queue.length - 1;
    counter.textContent = valid ? (index + 1) + " / " + queue.length : (queue.length ? "Selecione um termo" : "Nenhum termo carregado");
    counter.hidden = queue.length === 0;
  }

  function move(step) {
    const queue = getQueue();
    const ticket = String(document.getElementById("fTicket")?.value || "").trim();
    const serie = String(document.getElementById("fSerie")?.value || "").trim();
    const index = queue.findIndex(item => String(item.ticket || "").trim() === ticket && String(item.serie || "").trim() === serie);
    const targetIndex = index < 0 ? (step > 0 ? 0 : queue.length - 1) : index + step;
    if (targetIndex < 0 || targetIndex >= queue.length) return;
    const record = queue[targetIndex];
    preencherFormulario(record);
    atualizarTermo();
    const select = document.getElementById("ticketPreviewSelect");
    if (select) select.value = String(registros.indexOf(record));
    mostrarStatus("Termo " + (record.ticket || "sem ticket") + " — " + (targetIndex + 1) + " de " + queue.length + ".");
    refresh();
  }

  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));

  // Navegação pelo teclado: setas esquerda/direita, sem interferir na edição de campos.
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const target = event.target;
    if (target && (target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']"))) return;
    if (!shell.isConnected || !termo.isConnected) return;
    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  });

  // Botões laterais de navegação do mouse: voltar (4) e avançar (5).
  shell.addEventListener("auxclick", event => {
    if (event.button !== 3 && event.button !== 4) return;
    event.preventDefault();
    move(event.button === 3 ? -1 : 1);
  });
  // Também aceita rolagem horizontal sobre a folha (ou Shift + roda).
  shell.addEventListener("wheel", event => {
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : (event.shiftKey ? event.deltaY : 0);
    if (Math.abs(delta) < 18) return;
    event.preventDefault();
    move(delta > 0 ? 1 : -1);
  }, { passive: false });
  document.getElementById("ticketPreviewSelect")?.addEventListener("change", () => requestAnimationFrame(refresh));

  const originalFill = window.preencherFormulario;
  if (typeof originalFill === "function") {
    window.preencherFormulario = function(record) {
      originalFill(record);
      refresh();
    };
  }
  window.atualizarNavegacaoTermos = refresh;
  refresh();
})();


/* Assinatura eletrônica simples: desenho manuscrito, campos arrastáveis e evidências locais. */
(function initElectronicSignatures(){
  const page=document.getElementById("termo"),enabledInput=document.getElementById("signatureEnabled");
  const controls=document.getElementById("signatureControls"),addButton=document.getElementById("addSignatureField");
  const roleSelect=document.getElementById("signatureRole"),status=document.getElementById("signatureConfigStatus");
  if(!page||!enabledInput||!controls||!addButton)return;
  const STORAGE_KEY="termElectronicSignatures.v1";
  let state={enabled:false,fields:[],fingerprint:""};
  let batchSignatureResolver=null,batchFieldsSnapshot=null;
  try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"{}");if(saved&&typeof saved==="object")state={...state,...saved,fields:Array.isArray(saved.fields)?saved.fields:[]};}catch(e){console.warn("Falha ao carregar assinaturas",e);}
  const fingerprint=()=>["fTicket","fNome","fMatricula","fSerie"].map(id=>document.getElementById(id)?.value.trim()||"").join("|").toLocaleLowerCase("pt-BR");
  let currentFingerprint=fingerprint();
  if(state.fingerprint&&state.fingerprint!==currentFingerprint)state.fields=state.fields.map(f=>({...f,signature:"",signer:"",location:"",reason:"",signedAt:"",evidenceId:""}));
  state.fingerprint=currentFingerprint;
  const setStatus=message=>{if(status)status.textContent=message;};
  function persist(){state.fingerprint=fingerprint();try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch(e){setStatus("Armazenamento cheio: não foi possível salvar as assinaturas.");}}
  function render(){
    page.classList.toggle("signature-enabled",!!state.enabled);
    page.querySelectorAll(".signature-field").forEach(n=>n.remove());
    if(!state.enabled)return;
    state.fields.forEach(field=>{
      const node=document.createElement("div");node.className="signature-field signature-stamp"+(field.signature?" signed":"");node.dataset.signatureId=field.id;
      node.style.left=(Number(field.x)||10)+"%";node.style.top=(Number(field.y)||78)+"%";
      node.style.width=(Number(field.widthMm)|| (field.signature?42:48))+"mm";
      if(Number(field.heightMm)>0)node.style.height=field.heightMm+"mm";
      node.setAttribute("role","group");node.setAttribute("aria-label",field.role+" — arraste para posicionar, redimensionar ou toque para assinar");
      if(field.signature){const img=document.createElement("img");img.className="signature-preview";img.src=field.signature;img.alt="Assinatura manuscrita";node.appendChild(img);}
      else{const placeholder=document.createElement("div");placeholder.className="signature-placeholder";placeholder.textContent="Toque para assinar";node.appendChild(placeholder);}
      if(field.signature){const meta=document.createElement("div");meta.className="signature-meta";meta.textContent=field.signedAt?new Date(field.signedAt).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"";node.appendChild(meta);}
      const resize=document.createElement("span");resize.className="signature-resize-handle";resize.title="Arraste para alterar o tamanho";resize.setAttribute("role","presentation");node.appendChild(resize);
      const remove=document.createElement("button");remove.type="button";remove.className="signature-remove";remove.textContent="×";remove.title="Remover campo";remove.setAttribute("aria-label","Remover campo");node.appendChild(remove);
      bindDrag(node,field);page.appendChild(node);
    });
  }
  function bindDrag(node,field){
    let sx=0,sy=0,ox=0,oy=0,moved=false;
    node.addEventListener("pointerdown",event=>{if(event.target.closest(".signature-remove,.signature-resize-handle"))return;event.preventDefault();node.setPointerCapture(event.pointerId);const r=page.getBoundingClientRect(),n=node.getBoundingClientRect();sx=event.clientX;sy=event.clientY;ox=n.left-r.left;oy=n.top-r.top;moved=false;});
    node.addEventListener("pointermove",event=>{if(!node.hasPointerCapture(event.pointerId))return;const dx=event.clientX-sx,dy=event.clientY-sy;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;if(!moved)return;const r=page.getBoundingClientRect(),mx=Math.max(0,r.width-node.offsetWidth),my=Math.max(0,r.height-node.offsetHeight);node.style.left=(Math.min(mx,Math.max(0,ox+dx))/r.width*100)+"%";node.style.top=(Math.min(my,Math.max(0,oy+dy))/r.height*100)+"%";});
    node.addEventListener("pointerup",event=>{if(!node.hasPointerCapture(event.pointerId))return;node.releasePointerCapture(event.pointerId);if(moved){field.x=parseFloat(node.style.left);field.y=parseFloat(node.style.top);persist();setStatus("Posição do campo salva.");}else openPad(field);});
    const resize=node.querySelector(".signature-resize-handle");
    resize.addEventListener("pointerdown",event=>{event.preventDefault();event.stopPropagation();resize.setPointerCapture(event.pointerId);const pageRect=page.getBoundingClientRect();const startRect=node.getBoundingClientRect();const startWidth=startRect.width;const startHeight=startRect.height;const startX=event.clientX;const startY=event.clientY;const pxPerMmX=pageRect.width/210;const pxPerMmY=pageRect.height/297;let changed=false;
      const move=moveEvent=>{if(!resize.hasPointerCapture(moveEvent.pointerId))return;const current=node.getBoundingClientRect();const currentLeft=current.left-pageRect.left;const currentTop=current.top-pageRect.top;const availableWidth=Math.max(1,(pageRect.width-currentLeft)/pxPerMmX);const availableHeight=Math.max(1,(pageRect.height-currentTop)/pxPerMmY);const width=Math.max(1,Math.min(availableWidth,(startWidth+(moveEvent.clientX-startX))/pxPerMmX));const height=Math.max(1,Math.min(availableHeight,(startHeight+(moveEvent.clientY-startY))/pxPerMmY));node.style.width=width+"mm";node.style.height=height+"mm";field.widthMm=Math.round(width*100)/100;field.heightMm=Math.round(height*100)/100;changed=true;};
      const end=endEvent=>{if(!resize.hasPointerCapture(endEvent.pointerId))return;resize.releasePointerCapture(endEvent.pointerId);resize.removeEventListener("pointermove",move);resize.removeEventListener("pointerup",end);resize.removeEventListener("pointercancel",end);if(changed){persist();setStatus("Largura e altura da assinatura salvas.");}};
      resize.addEventListener("pointermove",move);resize.addEventListener("pointerup",end);resize.addEventListener("pointercancel",end);
    });
    node.querySelector(".signature-remove").addEventListener("click",event=>{event.stopPropagation();state.fields=state.fields.filter(f=>f.id!==field.id);persist();render();setStatus("Campo removido.");});
  }
  function openPad(field){
    const batchMode=!!window.__termBatchAwaitSignature;
    const batchPromise=batchMode?new Promise(resolve=>{batchSignatureResolver=resolve;}):null;
    let modal=document.getElementById("electronicSignatureModal");
    if(!modal){
      modal=document.createElement("div");modal.id="electronicSignatureModal";modal.className="signature-modal";modal.hidden=true;
      modal.innerHTML='<div class="signature-dialog" role="dialog" aria-modal="true" aria-labelledby="signatureDialogTitle"><h3 id="signatureDialogTitle">Assinar documento</h3><p id="signatureDialogRole"></p><label for="signatureSignerName">Nome completo de quem está assinando</label><input id="signatureSignerName" maxlength="120" autocomplete="name" placeholder="Digite seu nome completo"><label for="signatureLocation">Localização automática</label><input id="signatureLocation" maxlength="160" placeholder="Aguardando localização do navegador" readonly aria-readonly="true"><small id="signatureLocationStatus" role="status">O navegador solicitará permissão para obter a localização.</small><button type="button" class="secondary" id="signatureLocationRefresh">Obter localização</button><label for="signatureReason">Motivo da assinatura</label><textarea id="signatureReason" maxlength="500" rows="2" placeholder="Descreva o motivo ou a confirmação do aceite"></textarea><div class="signature-mode-tabs" role="tablist" aria-label="Modo de assinatura"><button type="button" class="signature-mode-tab active" data-mode="draw">✍️ Desenhar</button><button type="button" class="signature-mode-tab" data-mode="type">⌨️ Digitar</button></div><section id="signatureDrawPanel"><div class="signature-pad-wrap"><canvas id="signatureCanvas" width="1000" height="380"></canvas></div><small>Assine com o dedo ou mouse.</small></section><section id="signatureTypePanel" hidden><label for="signatureFontStyle">Estilo da escrita</label><select id="signatureFontStyle" class="signature-font-select"><option value="Caveat">Natural</option><option value="Dancing Script">Manuscrita</option><option value="Great Vibes">Elegante</option><option value="Pacifico">Marcante</option><option value="Allura">Clássica</option></select><div id="signatureTypedPreview" class="signature-typed-preview">Sua assinatura aparecerá aqui</div><small>O estilo depende das fontes disponíveis no dispositivo.</small></section><label id="signatureBatchConsentWrap" hidden style="display:block;margin:12px 0"><input type="checkbox" id="signatureBatchConsent"> Confirmo que li, compreendi e concordo com este termo. Minha confirmação será registrada como manifestação de vontade eletrônica.</label><small id="signatureValidationMessage" role="alert" aria-live="assertive" style="display:block;color:#b42318;min-height:1.2em;margin:6px 0"></small><div class="signature-dialog-actions"><button type="button" class="secondary" id="signatureClear">Limpar</button><div><button type="button" class="secondary" id="signatureCancel">Cancelar</button><button type="button" class="primary" id="signatureSave">Confirmar assinatura</button></div></div></div>';
      document.body.appendChild(modal);
      const cancelBatch=()=>{modal.hidden=true;modal.setAttribute("hidden","");modal.style.display="none";if(batchSignatureResolver){const resolve=batchSignatureResolver;batchSignatureResolver=null;resolve(false);}};
      modal.addEventListener("click",e=>{if(e.target===modal)cancelBatch();});
      document.getElementById("signatureCancel").addEventListener("click",cancelBatch);
    }
    const canvas=document.getElementById("signatureCanvas"),ctx=canvas.getContext("2d"),nameInput=document.getElementById("signatureSignerName");
    const locationInput=document.getElementById("signatureLocation"),reasonInput=document.getElementById("signatureReason");
    const locationStatus=document.getElementById("signatureLocationStatus"),locationRefresh=document.getElementById("signatureLocationRefresh");
    let capturedGeolocation=null;
    const drawPanel=document.getElementById("signatureDrawPanel"),typePanel=document.getElementById("signatureTypePanel");
    const fontSelect=document.getElementById("signatureFontStyle"),typedPreview=document.getElementById("signatureTypedPreview");
    const clearButton=document.getElementById("signatureClear"),saveButton=document.getElementById("signatureSave");
    const modeButtons=Array.from(modal.querySelectorAll(".signature-mode-tab"));
    const consentWrap=document.getElementById("signatureBatchConsentWrap"),consentInput=document.getElementById("signatureBatchConsent"),validationMessage=document.getElementById("signatureValidationMessage");
    const showValidation=(message,target)=>{if(validationMessage)validationMessage.textContent=message;setStatus(message);if(target){target.focus({preventScroll:true});target.scrollIntoView?.({block:"nearest",behavior:"smooth"});}};
    if(consentWrap){consentWrap.hidden=false;consentWrap.style.display="block";}
    if(consentInput)consentInput.checked=false;
    const isEmployee=String(field.role||"").toLocaleLowerCase("pt-BR").includes("colaborador");
    const documentName=()=>String(document.getElementById("fNome")?.value||"").trim();
    let mode=field.signatureMethod||"draw",drawing=false,ink=false;
    document.getElementById("signatureDialogRole").textContent="Campo: "+field.role+(isEmployee?" — nome vinculado ao documento":"");
    nameInput.value=isEmployee?documentName():(field.signer||"");
    nameInput.readOnly=false;
    nameInput.setAttribute("inputmode","text");nameInput.setAttribute("autocapitalize","words");nameInput.setAttribute("autocomplete","name");
    nameInput.placeholder=isEmployee?"Nome preenchido automaticamente — você pode editar":"Digite o nome completo";
    
    locationInput.value=field.location||"";
    if(field.latitude!=null&&field.longitude!=null)capturedGeolocation={latitude:Number(field.latitude),longitude:Number(field.longitude),accuracy:Number(field.locationAccuracy||0),capturedAt:field.locationCapturedAt||""};
    const captureBrowserLocation=()=>{
      if(!navigator.geolocation){locationStatus.textContent="Geolocalização não suportada neste navegador.";locationInput.value="";capturedGeolocation=null;return;}
      locationStatus.textContent="Solicitando permissão e obtendo coordenadas...";
      locationRefresh.disabled=true;
      navigator.geolocation.getCurrentPosition(async position=>{
        const c=position.coords;
        capturedGeolocation={latitude:c.latitude,longitude:c.longitude,accuracy:c.accuracy,capturedAt:new Date(position.timestamp||Date.now()).toISOString(),city:"",region:"",country:""};
        locationInput.value="Coordenadas obtidas; identificando cidade...";
        locationStatus.textContent="Consultando o serviço de mapas para identificar cidade, estado e país...";
        try{
          const url="https://api.bigdatacloud.net/data/reverse-geocode-client?latitude="+encodeURIComponent(c.latitude)+"&longitude="+encodeURIComponent(c.longitude)+"&localityLanguage=pt";
          const response=await fetch(url,{headers:{Accept:"application/json"}});
          if(!response.ok)throw new Error("Serviço de geocodificação indisponível.");
          const place=await response.json();
          const city=String(place.city||place.locality||place.localityInfo?.administrative?.find(item=>item.adminLevel===6)?.name||"").trim();
          const region=String(place.principalSubdivision||"").trim();
          const country=String(place.countryName||"").trim();
          if(!city)throw new Error("O serviço não retornou uma cidade para estas coordenadas.");
          capturedGeolocation.city=city;capturedGeolocation.region=region;capturedGeolocation.country=country;
          const locality=[city,region,country].filter(Boolean).join(" - ");
          locationInput.value=locality+" | Lat. "+c.latitude.toFixed(6)+", Lon. "+c.longitude.toFixed(6)+" (±"+Math.round(c.accuracy)+" m)";
          locationStatus.textContent="Cidade identificada automaticamente. Precisão estimada do GPS: ±"+Math.round(c.accuracy)+" metros.";
        }catch(lookupError){
          capturedGeolocation=null;locationInput.value="";
          locationStatus.textContent="Não foi possível identificar a cidade. Verifique a conexão e tente obter a localização novamente.";
        }finally{locationRefresh.disabled=false;}
      },error=>{
        capturedGeolocation=null;locationInput.value="";
        const messages={1:"Permissão de localização negada. Autorize o acesso nas configurações do navegador.",2:"Não foi possível determinar sua localização. Verifique o GPS/rede e tente novamente.",3:"Tempo esgotado ao obter a localização. Tente novamente."};
        locationStatus.textContent=messages[error.code]||"Falha ao obter localização.";
        locationRefresh.disabled=false;
      },{enableHighAccuracy:true,timeout:20000,maximumAge:0});
    };
    locationRefresh.onclick=captureBrowserLocation;
    reasonInput.value=field.reason||"Confirmo que li e concordo com o conteúdo deste termo.";
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.lineWidth=5;ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle="#17212b";
    fontSelect.value=field.signatureStyle||"Caveat";
    const renderTypedPreview=()=>{typedPreview.textContent=nameInput.value.trim()||"Preencha o nome no documento";typedPreview.style.fontFamily='"'+fontSelect.value+'", cursive';};
    const setMode=next=>{mode=next==="type"?"type":"draw";drawPanel.hidden=mode!=="draw";typePanel.hidden=mode!=="type";modeButtons.forEach(b=>b.classList.toggle("active",b.dataset.mode===mode));};
    modeButtons.forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
    renderTypedPreview();setMode(mode);
    // Reabre a assinatura existente para edição, sem exigir que seja refeita.
    if(field.signature&&mode==="draw"){
      const savedImage=new Image();
      savedImage.onload=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(savedImage,0,0,canvas.width,canvas.height);ink=true;};
      savedImage.src=field.signature;
    }
    const point=e=>{const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return{x:0,y:0};return{x:Math.max(0,Math.min(canvas.width,(e.clientX-r.left)/r.width*canvas.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-r.top)/r.height*canvas.height))};};
    canvas.onpointerdown=e=>{if(mode!=="draw")return;e.preventDefault();if(canvas.setPointerCapture)canvas.setPointerCapture(e.pointerId);const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);drawing=true;ink=true;};
    canvas.onpointermove=e=>{if(!drawing||mode!=="draw")return;e.preventDefault();const p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke();};
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{drawing=false;};
    nameInput.oninput=renderTypedPreview;fontSelect.onchange=renderTypedPreview;
    clearButton.onclick=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);ink=false;if(!isEmployee)nameInput.value="";renderTypedPreview();};
    saveButton.onclick=async()=>{
      if(validationMessage)validationMessage.textContent="";
      const signer=nameInput.value.trim();
      if(isEmployee&&!documentName()){showValidation("Preencha o nome do colaborador no documento antes de assinar.",document.getElementById("fNome"));return;}
      if(isEmployee&&signer.toLocaleLowerCase("pt-BR")!==documentName().toLocaleLowerCase("pt-BR")){showValidation("O nome digitado precisa ser igual ao nome do colaborador informado no termo.",nameInput);return;}
      if(!signer){showValidation("Informe o nome de quem está assinando.",nameInput);return;}
      if(!consentInput?.checked||!reasonInput.value.trim()){showValidation("Marque a confirmação de aceite e informe o motivo antes de assinar.",!consentInput?.checked?consentInput:reasonInput);return;}
      
      if(mode==="draw"&&!ink){showValidation("Faça a assinatura no campo antes de confirmar.",canvas);return;}
      if(mode==="type"){
        ctx.clearRect(0,0,canvas.width,canvas.height);
        const safeFonts={Caveat:"'Segoe Print','Bradley Hand',cursive","Dancing Script":"'Segoe Script','Brush Script MT',cursive","Great Vibes":"'Brush Script MT','Segoe Script',cursive",Pacifico:"'Comic Sans MS','Segoe Print',cursive",Allura:"'Segoe Script','Brush Script MT',cursive"};
        const family=safeFonts[fontSelect.value]||"cursive";
        let size=112;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#17212b";
        ctx.font='italic '+size+'px '+family;
        const maxWidth=canvas.width-64,measured=ctx.measureText(signer).width;
        if(measured>maxWidth)size=Math.max(24,Math.floor(size*maxWidth/measured));
        ctx.font='italic '+size+'px '+family;
        ctx.fillText(signer,canvas.width/2,canvas.height/2,maxWidth);
      }
      field.signature=canvas.toDataURL("image/png");field.signer=signer;field.signatureMethod=mode;field.consentAccepted=true;field.consentText="Declaro que li, compreendi e concordo com o conteúdo deste termo.";field.consentRecordedAt=new Date().toISOString();
      field.latitude=capturedGeolocation?.latitude??null;field.longitude=capturedGeolocation?.longitude??null;field.locationAccuracy=capturedGeolocation?.accuracy??null;field.locationCapturedAt=capturedGeolocation?.capturedAt||"";field.city=capturedGeolocation?.city||"";field.region=capturedGeolocation?.region||"";field.country=capturedGeolocation?.country||"";
      field.signatureStyle=mode==="type"?fontSelect.value:"";field.location=locationInput.value.trim();field.reason=reasonInput.value.trim();field.signedAt=new Date().toISOString();
      field.documentName=isEmployee?documentName():"";
      field.evidenceId="SIG-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,8).toUpperCase();
      persist();
      modal.hidden=true;modal.setAttribute("hidden","");modal.style.display="none";
      try{render();}catch(renderError){console.error("Falha ao atualizar a prévia da assinatura:",renderError);}
      setStatus(mode==="type"?"Assinatura digitada registrada neste dispositivo.":"Assinatura manuscrita registrada neste dispositivo.");
      if(batchSignatureResolver){const resolve=batchSignatureResolver;batchSignatureResolver=null;resolve(true);}
    };
    modal.hidden=false;modal.removeAttribute("hidden");modal.style.display="";if(validationMessage)validationMessage.textContent="";nameInput.focus();
    if(batchPromise)return batchPromise;
  }
  window.beginBatchEmployeeSignatures=function(){
    if(!state.enabled)return false;
    batchFieldsSnapshot=state.fields.map(f=>({...f}));
    state.fields=[{id:"sig-batch-employee",role:"Colaborador",x:12,y:76,signature:"",signer:"",signedAt:"",evidenceId:""}];
    render();persist();return true;
  };
  window.signBatchEmployee=function(){
    if(!state.enabled)return Promise.resolve(false);
    let field=state.fields.find(f=>String(f.role||"").toLocaleLowerCase("pt-BR").includes("colaborador"));
    if(!field){field={id:"sig-batch-employee",role:"Colaborador",x:12,y:76};state.fields.unshift(field);}
    Object.assign(field,{signature:"",signer:"",location:"",reason:"",signedAt:"",evidenceId:"",documentName:""});
    render();window.__termBatchAwaitSignature=true;
    try{return openPad(field);}finally{window.__termBatchAwaitSignature=false;}
  };
  window.resetBatchEmployeeSignature=function(){
    state.fields=state.fields.map(f=>({...f,signature:"",signer:"",location:"",reason:"",signedAt:"",evidenceId:"",documentName:""}));
    render();persist();
  };
  window.endBatchEmployeeSignatures=function(){
    if(batchFieldsSnapshot){state.fields=batchFieldsSnapshot;batchFieldsSnapshot=null;persist();render();}
  };
  window.getElectronicSignatureMetadata=function(){
    const currentDocumentName=String(document.getElementById("fNome")?.value||"").trim();
    const employeeMismatch=state.fields.some(f=>f.signature&&String(f.role||"").toLocaleLowerCase("pt-BR").includes("colaborador")&&(
      !currentDocumentName||String(f.signer||"").toLocaleLowerCase("pt-BR")!==currentDocumentName.toLocaleLowerCase("pt-BR")||
      String(f.documentName||"").toLocaleLowerCase("pt-BR")!==currentDocumentName.toLocaleLowerCase("pt-BR")
    ));
    if(employeeMismatch)throw new Error("A assinatura do colaborador não corresponde ao nome atual do documento. Confira o nome e assine novamente.");
    const termPage=document.getElementById("termo");
    const pageRect=termPage?.getBoundingClientRect();
    return state.fields.filter(f=>f.signature&&f.signer).map(f=>{
      const signatureNode=Array.from(termPage?.querySelectorAll(".signature-field")||[]).find(node=>node.dataset.signatureId===f.id);
      let widgetRect=null;
      if(signatureNode&&pageRect&&pageRect.width>0&&pageRect.height>0){
        const r=signatureNode.getBoundingClientRect();
        const scaleX=595.28/pageRect.width;
        const scaleY=841.89/pageRect.height;
        widgetRect=[
          Math.max(0,(r.left-pageRect.left)*scaleX),
          Math.max(0,(pageRect.bottom-r.bottom)*scaleY),
          Math.min(595.28,(r.right-pageRect.left)*scaleX),
          Math.min(841.89,(pageRect.bottom-r.top)*scaleY)
        ].map(value=>Math.round(value*100)/100);
      }
      return ({
      name:String(f.signer).slice(0,120),
      widgetRect,
      role:String(f.role||"Participante").slice(0,60),
      method:String(f.signatureMethod||"draw").slice(0,20),
      signedAt:String(f.signedAt||""),
      signerEvidenceId:String(f.evidenceId||"").slice(0,80),
      location:String(f.location||"").slice(0,160),
      latitude:f.latitude!=null&&Number.isFinite(Number(f.latitude))?Number(f.latitude):null,
      longitude:f.longitude!=null&&Number.isFinite(Number(f.longitude))?Number(f.longitude):null,
      locationAccuracy:f.locationAccuracy!=null&&Number.isFinite(Number(f.locationAccuracy))?Number(f.locationAccuracy):null,
      locationCapturedAt:String(f.locationCapturedAt||""),
      reason:String(f.reason||"").slice(0,500),
      consentAccepted:!!f.consentAccepted,
      consentText:String(f.consentText||"").slice(0,500),
      consentRecordedAt:String(f.consentRecordedAt||"")
    });});
  };
  window.validateElectronicSignatures=function(){if(!state.enabled)return true;if(!state.fields.length){setStatus("Adicione pelo menos um campo de assinatura ou desative a assinatura eletrônica.");return false;}const currentName=String(document.getElementById("fNome")?.value||"").trim();const mismatch=state.fields.some(f=>f.signature&&String(f.role||"").toLocaleLowerCase("pt-BR").includes("colaborador")&&(!currentName||String(f.signer||"").toLocaleLowerCase("pt-BR")!==currentName.toLocaleLowerCase("pt-BR")||String(f.documentName||"").toLocaleLowerCase("pt-BR")!==currentName.toLocaleLowerCase("pt-BR")));if(mismatch){setStatus("A assinatura do colaborador não corresponde ao nome do documento. Confira os dados e assine novamente.");return false;}const pending=state.fields.filter(f=>!f.signature||!f.signer||!f.consentAccepted||!String(f.reason||"").trim());if(pending.length){setStatus("Falta assinar "+pending.length+" campo(s). Toque em cada campo antes de gerar o PDF.");return false;}return true;};
  enabledInput.checked=!!state.enabled;controls.hidden=!state.enabled;
  enabledInput.addEventListener("change",()=>{state.enabled=enabledInput.checked;controls.hidden=!state.enabled;persist();render();setStatus(state.enabled?"Assinatura ativada. Adicione e posicione os campos.":"Assinatura desativada. O termo será gerado sem assinaturas.");});
  addButton.addEventListener("click",()=>{if(!state.enabled){setStatus("Ative a assinatura eletrônica primeiro.");return;}const role=roleSelect.value||"Participante";let x=12+(state.fields.length%3)*22,y=76+(state.fields.length%2)*7;if(String(role).toLocaleLowerCase("pt-BR").includes("colaborador")){const line=page.querySelector(".signature"),pr=page.getBoundingClientRect(),lr=line?.getBoundingClientRect();if(lr&&pr.width>0&&pr.height>0){x=Math.max(2,Math.min(78,(lr.left-pr.left+Math.min(lr.width*.55,58))/pr.width*100));y=Math.max(2,Math.min(94,(lr.top-pr.top+(lr.height-12)/2)/pr.height*100));}}state.fields.push({id:"sig-"+Date.now()+"-"+Math.random().toString(36).slice(2,7),role,x,y,signature:"",signer:"",signedAt:"",evidenceId:""});persist();render();setStatus("Campo adicionado. O campo do colaborador foi alinhado à linha de assinatura; você ainda pode ajustar manualmente.");});
  ["fTicket","fNome","fMatricula","fSerie"].forEach(id=>{const input=document.getElementById(id);if(!input)return;input.addEventListener("change",()=>{const next=fingerprint();if(next===currentFingerprint)return;currentFingerprint=next;state.fields=state.fields.map(f=>({...f,signature:"",signer:"",signedAt:"",evidenceId:""}));persist();render();if(state.enabled)setStatus("Os dados do destinatário mudaram. Assinaturas anteriores foram limpas.");});});
  persist();render();
})();
