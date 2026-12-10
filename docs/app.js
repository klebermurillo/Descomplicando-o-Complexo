"use strict";

const SERVER_URL = "https://muriloquitzau23.pythonanywhere.com";
const app = document.querySelector("#app");
const navigation = document.querySelector("#navigation");
let token = sessionStorage.getItem("curso-token") || "";
let user = null;
let modules = [];
let activeLab = null;
let viewVersion = 0;
const outdatedServerMessage = "A atividade está indisponível porque o servidor precisa ser atualizado. Avise o administrador.";

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in node && !["role", "aria-live"].includes(key)) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter(child => child != null));
  return node;
}

function button(text, action, kind = "") {
  return el("button", {type: "button", class: `button ${kind}`, onclick: action}, text);
}

function field(label, name, type = "text", options = {}) {
  return el("label", {class: "field"}, label, el("input", {name, type, required: true, ...options}));
}

function messageBox() {
  return el("p", {class: "notice", role: "status", "aria-live": "polite"});
}

function showMessage(box, message, type = "error") {
  box.className = `notice ${type}`;
  box.textContent = message;
}

function formatScore(score) {
  const percentage = Math.floor(score.correct * 10000 / score.total) / 100;
  return `${score.correct}/${score.total} (${percentage.toLocaleString("pt-BR")}%)`;
}

function leaveLab() {
  if (!activeLab) return;
  clearTimeout(activeLab.timer);
  window.removeEventListener("message", activeLab.receive);
  activeLab = null;
}

function serverBase() {
  const value = SERVER_URL || (["localhost", "127.0.0.1"].includes(location.hostname) ? location.origin : "");
  if (!value) throw new Error("O servidor ainda não foi configurado. Entre em contato com o administrador.");
  let url;
  try { url = new URL(value); } catch { throw new Error("A configuração do servidor é inválida. Entre em contato com o administrador."); }
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("A configuração do servidor é inválida. Entre em contato com o administrador.");
  }
  return url.origin;
}

async function request(path, data, asText = false) {
  const apiBase = serverBase();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (data !== undefined) {
    headers["Content-Type"] = "application/json";
    headers["X-Requested-With"] = "curso";
  }
  let response;
  try {
    response = await fetch(apiBase + path, {method: data === undefined ? "GET" : "POST", headers, body: data === undefined ? undefined : JSON.stringify(data)});
  } catch {
    throw new Error("Não foi possível conectar ao servidor. Tente novamente mais tarde.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    if (response.status === 401 && path !== "/api/login") {
      token = "";
      sessionStorage.removeItem("curso-token");
    }
    throw new Error(body.error || `Erro do servidor (${response.status}).`);
  }
  return asText ? response.text() : response.json();
}

function renderNavigation() {
  navigation.replaceChildren();
  if (!user) return;
  if (!user.mustChange) {
    navigation.append(button("Módulos", dashboard, "text"));
    navigation.append(button("Laboratório", () => labPage(), "text"));
    if (user.role === "admin") navigation.append(button("Alunos", students, "text"));
  }
  navigation.append(button("Minha senha", passwordPage, "text"), button("Sair", logout, "text"));
}

async function logout() {
  try { await request("/api/logout", {}); }
  catch (error) { alert(`Não foi possível encerrar a sessão no servidor: ${error.message}`); return; }
  token = "";
  user = null;
  sessionStorage.removeItem("curso-token");
  loginPage();
}

function loginPage(info = "") {
  leaveLab();
  viewVersion++;
  user = null;
  renderNavigation();
  const feedback = messageBox();
  if (info) showMessage(feedback, info);
  const form = el("form", {class: "panel stack login-form", onsubmit: async event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    try {
      token = "";
      sessionStorage.removeItem("curso-token");
      const result = await request("/api/login", {email: values.get("email"), password: values.get("password")});
      token = result.token;
      sessionStorage.setItem("curso-token", token);
      await start();
    } catch (error) { showMessage(feedback, error.message); }
  }},
    el("div", {}, el("p", {class: "eyebrow"}, "Acesse sua conta"), el("h2", {}, "Bom ter você aqui."), el("p", {class: "muted"}, "Entre para continuar de onde parou.")),
    field("E-mail", "email", "email", {autocomplete: "username"}),
    field("Senha", "password", "password", {autocomplete: "current-password"}),
    feedback,
    el("button", {class: "button", type: "submit"}, "Entrar")
  );
  const intro = el("section", {class: "login-intro"},
    el("p", {class: "eyebrow"}, "Sua jornada começa aqui"),
    el("h1", {}, "O complexo fica mais simples quando você cria."),
    el("p", {class: "muted"}, "Aprenda front-end na prática e construa, passo a passo, a interface de uma loja completa."),
    el("div", {class: "intro-steps"},
      el("span", {}, "01 / Aprenda"), el("span", {}, "02 / Experimente"), el("span", {}, "03 / Crie"))
  );
  app.replaceChildren(el("div", {class: "login-layout"}, intro, form));
}

async function start() {
  try {
    user = await request("/api/me");
    renderNavigation();
    if (user.mustChange) passwordPage();
    else await dashboard();
  } catch (error) { loginPage(error.message); }
}

function passwordPage() {
  leaveLab();
  const version = ++viewVersion;
  const feedback = messageBox();
  const form = el("form", {class: "panel stack", onsubmit: async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (data.get("password") !== data.get("confirm")) return showMessage(feedback, "As senhas não coincidem.");
    try {
      await request("/api/password", {current: data.get("current"), password: data.get("password")});
      if (version !== viewVersion) return;
      user.mustChange = false;
      renderNavigation();
      await dashboard();
    } catch (error) { showMessage(feedback, error.message); }
  }},
    el("p", {class: "eyebrow"}, "Sua conta"),
    el("h1", {}, "Alterar senha"),
    el("p", {class: "muted"}, user.mustChange ? "Por segurança, troque sua senha temporária antes de continuar." : "Escolha uma senha com pelo menos 8 caracteres."),
    field("Senha atual", "current", "password", {autocomplete: "current-password"}),
    field("Nova senha", "password", "password", {minLength: 8, maxLength: 256, autocomplete: "new-password"}),
    field("Confirme a nova senha", "confirm", "password", {minLength: 8, maxLength: 256, autocomplete: "new-password"}),
    feedback, el("button", {class: "button", type: "submit"}, "Salvar senha")
  );
  app.replaceChildren(el("div", {class: "narrow"}, form));
}

async function dashboard() {
  leaveLab();
  const version = ++viewVersion;
  try {
    const result = await request("/api/modules");
    if (version !== viewVersion) return;
    modules = result;
    const grid = el("div", {class: "grid"});
    modules.forEach((module, index) => {
      const card = el("article", {class: `card ${module.available ? "" : "locked"}`},
        el("span", {class: "number"}, String(index + 1).padStart(2, "0")),
        el("span", {class: `badge ${module.available ? "" : "lock"}`}, module.completed ? "Concluído" : module.available ? "Disponível" : "Aguardando liberação"),
        el("h3", {}, module.title), el("p", {class: "muted"}, module.description));
      if (module.bestScore) card.append(el("p", {class: "muted"}, `Melhor pontuação: ${formatScore(module.bestScore)}`));
      if (module.available) card.append(button(module.completed ? "Revisar módulo" : "Começar módulo", () => modulePage(module.id), "secondary"));
      grid.append(card);
    });
    app.replaceChildren(
      el("section", {class: "hero"}, el("p", {class: "eyebrow"}, "Front-end do zero"),
        el("h1", {}, user.role === "admin" ? "Bem-vindo de volta, Murilo Quitzau!" : `Olá, ${user.name}!`),
        el("p", {}, "Construa seu conhecimento passo a passo e transforme suas ideias em uma loja na web."),
        el("span", {class: "hero-label"}, "TRILHA PRÁTICA  /  FRONT-END")),
      el("h2", {}, "Sua trilha de aprendizado"),
      el("p", {class: "muted"}, "Cada módulo inclui aulas, uma atividade e um resumo para baixar. O administrador libera os módulos individualmente."),
      grid
    );
  } catch (error) {
    if (version === viewVersion) app.replaceChildren(el("p", {class: "notice error"}, error.message), button("Tentar novamente", dashboard));
  }
}

async function modulePage(id, initialStep = 0) {
  leaveLab();
  const version = ++viewVersion;
  try {
    const module = await request(`/api/modules/${id}`);
    if (version !== viewVersion) return;
    const content = el("div", {class: "content"});
    const quiz = el("section", {class: "panel lesson"});
    const saved = modules.find(item => item.id === id);
    if (!saved || !Object.prototype.hasOwnProperty.call(saved, "bestScore") || module.quiz.length < 5) {
      quiz.append(el("p", {class: "notice error", role: "alert"}, outdatedServerMessage));
    } else {
      renderQuiz(quiz, module, 0, Array(module.quiz.length).fill(null));
    }
    const practice = PRACTICAS[id] ? practiceSection(module, PRACTICAS[id]) : null;

    function showStep(step) {
      leaveLab();
      const navigationButtons = () => el("div", {class: "actions lesson-navigation"},
        step > 0 ? button("← Aula anterior", () => showStep(step - 1), "secondary") : null,
        step < module.lessons.length ? button(step === module.lessons.length - 1 ? "Ir para atividades →" : "Próxima aula →", () => showStep(step + 1)) : null);
      const selector = el("select", {onchange: event => showStep(Number(event.currentTarget.value))},
        ...module.lessons.map((lesson, index) => el("option", {value: String(index)}, `Aula ${index + 1}: ${lesson.title}`)),
        el("option", {value: String(module.lessons.length)}, "Atividades e resumo"));
      selector.value = String(step);
      content.replaceChildren(
        button("← Voltar aos módulos", dashboard, "text"),
        el("p", {class: "eyebrow"}, "Aula de front-end"),
        el("h1", {}, module.title), el("p", {class: "muted"}, module.description),
        el("label", {class: "field lesson-selector"}, "Escolha uma aula", selector)
      );
      if (step < module.lessons.length) {
        const lesson = module.lessons[step];
        content.append(el("section", {class: "panel lesson"},
          el("p", {class: "eyebrow"}, `Aula ${step + 1} de ${module.lessons.length}`),
          el("h2", {}, lesson.title), el("div", {class: "lesson-text"}, lesson.content)));
        content.append(navigationButtons());
        if (PRACTICAS[id]) {
          const lab = createLab(module);
          content.append(el("section", {class: "lesson-example"},
            el("h2", {}, "Experimente o exemplo do módulo"),
            el("p", {class: "muted"}, "Edite o exemplo e veja o resultado. Seu código é compartilhado entre as aulas deste módulo, separado do laboratório livre."),
            el("p", {class: "notice"}, "Use apenas dados fictícios. Recursos externos são bloqueados; links podem navegar dentro da prévia."),
            lab.panel));
          lab.preview();
        }
      } else {
        if (practice) content.append(practice);
        if (modules.find(item => item.id === id)?.completed) {
          const feedback = messageBox();
          content.append(el("div", {class: "panel lesson stack"}, button("Baixar resumo em PDF", () => downloadSummary(module.id, feedback)), feedback));
        }
        content.append(quiz);
      }
      content.append(navigationButtons());
      window.scrollTo(0, 0);
    }

    app.replaceChildren(content);
    showStep(Math.max(0, Math.min(initialStep, module.lessons.length)));
  } catch (error) {
    if (version === viewVersion) app.replaceChildren(el("p", {class: "notice error"}, error.message), button("Voltar aos módulos", dashboard));
  }
}

function practiceSection(module, practice) {
  const feedback = messageBox();
  const answer = el("input", {type: "text", "aria-label": "Complete o código", autocomplete: "off", spellcheck: false,
    oninput: () => { feedback.textContent = ""; }});
  const form = el("form", {class: "stack", onsubmit: event => {
    event.preventDefault();
    const value = answer.value.trim();
    if (!value) return showMessage(feedback, "Preencha o espaço antes de conferir.");
    if (practice.answers.includes(value)) showMessage(feedback, `Correto! ${practice.explanation}`, "success");
    else showMessage(feedback, "Ainda não é essa resposta. Confira o enunciado e tente novamente.");
  }},
    el("p", {}, practice.prompt),
    el("pre", {class: "exercise-code"}, practice.before, answer, practice.after),
    feedback,
    el("div", {class: "actions"},
      el("button", {type: "submit", class: "button"}, "Conferir resposta"),
      button("Mostrar resposta", () => showMessage(feedback, `Resposta: ${practice.answers[0]}. ${practice.explanation}`, "success"), "secondary"))
  );
  return el("section", {class: "panel lesson stack"},
    el("p", {class: "eyebrow"}, "Pratique escrevendo código"),
    el("h2", {}, "Complete o código"),
    form,
    el("h3", {}, "Experimente no editor"),
    el("p", {}, practice.challenge),
    button("Editar exemplo e ver prévia", () => labPage(module), "secondary"),
    el("p", {class: "muted"}, "Esta prática é opcional. O quiz abaixo continua valendo para a conclusão do módulo.")
  );
}

function labPage(module = null) {
  leaveLab();
  viewVersion++;
  const practice = module ? PRACTICAS[module.id] : null;
  const lab = createLab(module);
  app.replaceChildren(
    ...(practice ? [button("← Voltar ao módulo", () => modulePage(module.id, module.lessons.length), "text")] : []),
    el("p", {class: "eyebrow"}, "Seu espaço de prática"),
    el("h1", {}, practice ? `Experimente: ${module.title}` : "Laboratório de código"),
    el("p", {class: "muted"}, practice ? practice.challenge : "Escreva ou importe HTML, CSS e JavaScript. A prévia é atualizada automaticamente."),
    el("p", {class: "notice"}, "O código e os dados simulados ficam apenas neste navegador. Não use senhas nem dados reais. Requisições e recursos externos são bloqueados; links podem navegar dentro da prévia."),
    lab.panel
  );
  lab.preview();
}

function createLab(module = null) {
  const feedback = messageBox();
  const practice = module ? PRACTICAS[module.id] : null;
  const key = `curso-lab-${user.email}${practice ? `-exemplo-${module.id}` : ""}`;
  const dataKey = `${key}-dados`;
  const initial = practice ? {html: practice.html, css: practice.css, js: practice.js} : {
    html: '<main class="cartao">\n  <h1>Minha loja</h1>\n  <p>Meu primeiro projeto.</p>\n  <button id="botao">Clique aqui</button>\n  <p id="mensagem"></p>\n</main>',
    css: "body { font-family: sans-serif; background: #0a1420; color: #e7eef4; padding: 2rem; }\n.cartao { background: #182b36; padding: 2rem; border-radius: 1rem; }\nbutton { background: #75e1c4; color: #09241d; padding: .75rem; cursor: pointer; }",
    js: "document.querySelector('#botao').addEventListener('click', () => {\n  document.querySelector('#mensagem').textContent = 'Olá, mundo!';\n});"
  };
  let files, stored;
  try {
    const saved = localStorage.getItem(key);
    files = saved === null ? initial : JSON.parse(saved);
    const savedData = localStorage.getItem(dataKey);
    stored = savedData === null ? {} : JSON.parse(savedData);
    if (!files || !["html", "css", "js"].every(type => typeof files[type] === "string") ||
        !stored || typeof stored !== "object" || Array.isArray(stored) ||
        !Object.values(stored).every(value => typeof value === "string")) {
      throw new Error("Os dados salvos do laboratório estão inválidos.");
    }
  } catch (error) {
    return {panel: el("p", {class: "notice error"}, `Não foi possível abrir o laboratório: ${error.message}`), preview: () => {}};
  }
  const frame = el("iframe", {class: "lab-preview", title: "Prévia do código"});
  frame.setAttribute("sandbox", "allow-scripts");
  const editors = {};
  const lab = {frame, timer: null, receive: null, stored};
  activeLab = lab;
  lab.receive = event => {
    if (activeLab !== lab || event.source !== frame.contentWindow || !event.data || typeof event.data !== "object") return;
    if (event.data.type === "curso-lab-error" && typeof event.data.message === "string") {
      showMessage(feedback, `Erro na prévia: ${event.data.message}`);
    } else if (event.data.type === "curso-lab-storage" && typeof event.data.value === "string") {
      try {
        if (event.data.value.length > 500_000) throw new Error("Os dados locais do projeto excedem o limite de 500 mil caracteres.");
        const values = JSON.parse(event.data.value);
        if (!values || typeof values !== "object" || Array.isArray(values) ||
            !Object.values(values).every(value => typeof value === "string")) throw new Error("Dados locais inválidos.");
        localStorage.setItem(dataKey, event.data.value);
        lab.stored = values;
      } catch (error) { showMessage(feedback, `Não foi possível salvar os dados do projeto: ${error.message}`); }
    }
  };
  window.addEventListener("message", lab.receive);

  function preview() {
    try {
      const payload = encodeURIComponent(JSON.stringify({css: editors.css.value, js: editors.js.value, stored: lab.stored}));
      const bootstrap = new URL("preview.js", location.href).href;
      frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
        `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${location.origin} blob:; style-src blob:; img-src blob: data:; connect-src 'none'; form-action 'none'; base-uri 'none'">` +
        `<meta name="curso-lab" content="${payload}"><script src="${bootstrap}" defer><\/script>${editors.html.value}`;
    } catch (error) { showMessage(feedback, `Não foi possível atualizar a prévia: ${error.message}`); }
  }

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(
        Object.entries(editors).map(([type, editor]) => [type, editor.value])
      )));
      showMessage(feedback, "Código salvo neste navegador.", "success");
    } catch (error) { showMessage(feedback, `Não foi possível salvar o código: ${error.message}`); }
    clearTimeout(lab.timer);
    lab.timer = setTimeout(preview, 600);
  }

  const grid = el("div", {class: "lab-grid"});
  for (const [type, label] of [["html", "HTML"], ["css", "CSS"], ["js", "JavaScript"]]) {
    editors[type] = el("textarea", {class: "lab-editor", spellcheck: false, value: files[type], oninput: save});
    grid.append(el("label", {class: "field"}, label, editors[type]));
  }
  const upload = el("input", {type: "file", accept: ".html,.css,.js", multiple: true, onchange: async event => {
    const input = event.currentTarget;
    const selected = Array.from(input.files);
    input.value = "";
    if (!selected.length) return;
    const types = selected.map(file => file.name.toLowerCase().split(".").pop());
    if (types.some(type => !["html", "css", "js"].includes(type)) ||
        new Set(types).size !== types.length || selected.some(file => file.size > 1_000_000)) {
      return showMessage(feedback, "Selecione até um arquivo HTML, CSS e JavaScript, com até 1 MB cada.");
    }
    try {
      const contents = await Promise.all(selected.map(file => file.text()));
      if (activeLab !== lab) return;
      types.forEach((type, index) => { editors[type].value = contents[index]; });
      save();
    } catch (error) { showMessage(feedback, `Não foi possível abrir os arquivos: ${error.message}`); }
  }});
  const downloads = [["html", "index.html"], ["css", "style.css"], ["js", "script.js"]].map(([type, name]) =>
    button(`Baixar ${type.toUpperCase()}`, () => {
      const url = URL.createObjectURL(new Blob([editors[type].value], {type: "text/plain;charset=utf-8"}));
      const link = el("a", {href: url, download: name});
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }, "secondary")
  );
  const restore = practice ? button("Restaurar código do exemplo", () => {
    if (!confirm("Substituir as alterações deste exemplo pelo código inicial?")) return;
    for (const type of ["html", "css", "js"]) editors[type].value = initial[type];
    save();
  }, "secondary") : null;
  return {
    panel: el("div", {class: "panel stack"},
      el("label", {class: "field lab-upload"}, "Importar arquivos .html, .css ou .js", upload),
      grid,
      el("div", {class: "actions"}, button("Atualizar prévia", preview), restore, ...downloads),
      feedback,
      el("h3", {}, "Prévia"), frame),
    preview
  };
}

function renderQuiz(container, module, index, answers) {
  const question = module.quiz[index];
  const feedback = messageBox();
  const options = question.options.map((option, i) => el("label", {class: "option"},
    el("input", {type: "radio", name: "answer", value: String(i), checked: answers[index] === i}), option));
  const form = el("form", {class: "stack", onsubmit: async event => {
    event.preventDefault();
    const selected = new FormData(event.currentTarget).get("answer");
    if (selected === null) return showMessage(feedback, "Escolha uma resposta para continuar.");
    answers[index] = Number(selected);
    if (index < module.quiz.length - 1) return renderQuiz(container, module, index + 1, answers);
    try {
      const result = await request(`/api/modules/${module.id}/quiz`, {answers});
      quizResult(container, module, result);
    } catch (error) { showMessage(feedback, error.message); }
  }},
    el("p", {class: "eyebrow"}, `Atividade · ${index + 1} de ${module.quiz.length}`),
    el("p", {class: "muted"}, "Acerte pelo menos 80% para concluir o módulo."),
    el("fieldset", {}, el("legend", {}, question.question), ...options),
    feedback,
    el("div", {class: "actions"},
      index > 0 ? button("Voltar", () => renderQuiz(container, module, index - 1, answers), "secondary") : null,
      el("button", {class: "button", type: "submit"}, index === module.quiz.length - 1 ? "Corrigir atividade" : "Continuar"))
  );
  container.replaceChildren(form);
}

function quizResult(container, module, result) {
  const validScore = score => score && Number.isInteger(score.correct) && Number.isInteger(score.total) &&
    score.total > 0 && score.correct >= 0 && score.correct <= score.total;
  if (!validScore(result.score) || !validScore(result.bestScore)) {
    throw new Error("Não foi possível verificar a pontuação. O servidor pode precisar de atualização; avise o administrador.");
  }
  const feedback = messageBox();
  const saved = modules.find(item => item.id === module.id);
  if (saved) {
    saved.bestScore = result.bestScore;
    if (result.passed) saved.completed = true;
  }
  const completed = result.passed || Boolean(saved?.completed);
  const review = result.results.map((correct, i) => el("div", {class: `notice ${correct ? "success" : "error"}`},
    el("strong", {}, `${correct ? "✓" : "✗"} ${module.quiz[i].question}`),
    el("div", {}, result.explanations[i])));
  container.replaceChildren(el("div", {class: "stack"},
    el("p", {class: "eyebrow"}, "Resultado"),
    el("h2", {}, result.passed ? "Módulo concluído!" : completed ? "Módulo já concluído" : "Quase lá!"),
    el("p", {}, `Pontuação desta tentativa: ${formatScore(result.score)}. Melhor pontuação: ${formatScore(result.bestScore)}.`),
    el("p", {}, result.passed ? "Você atingiu os 80% necessários. Seu resumo está pronto." :
      completed ? "Você já concluiu este módulo; sua melhor pontuação continua salva." :
        "Você precisa acertar pelo menos 80%. Revise as explicações e tente novamente."),
    ...review, feedback,
    el("div", {class: "actions"},
      button("Tentar novamente", () => renderQuiz(container, module, 0, Array(module.quiz.length).fill(null)), "secondary"),
      completed ? button("Baixar resumo em PDF", () => downloadSummary(module.id, feedback)) : null)
  ));
}

function createSummaryPdf(text) {
  if (!window.jspdf?.jsPDF) throw new Error("Não foi possível carregar o gerador de PDF. Recarregue a página e tente novamente.");
  const [brand, title, ...content] = text.trim().split(/\r?\n/);
  const summary = content.join("\n").trim();
  if (!brand || !title || !summary) throw new Error("Não foi possível gerar o PDF: o resumo recebido é inválido.");

  const pdf = new window.jspdf.jsPDF({unit: "mm", format: "a4"});
  const margin = 20;
  const width = pdf.internal.pageSize.getWidth() - 2 * margin;
  const bottom = pdf.internal.pageSize.getHeight() - 20;
  let y = margin;
  function write(value, size, style, color, lineHeight) {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    for (const line of pdf.splitTextToSize(value, width)) {
      if (y > bottom) {
        pdf.addPage();
        y = margin;
      }
      if (line) pdf.text(line, margin, y);
      y += lineHeight;
    }
  }
  write(brand, 10, "bold", [66, 83, 110], 6);
  y += 4;
  write(title, 20, "bold", [20, 32, 52], 9);
  y += 7;
  write(summary, 11, "normal", [40, 50, 64], 6);
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(100, 110, 125);
    pdf.text(`${page} / ${pages}`, margin + width, bottom + 10, {align: "right"});
  }
  return pdf.output("blob");
}

async function downloadSummary(id, feedback) {
  try {
    const text = await request(`/api/modules/${id}/summary`, undefined, true);
    const url = URL.createObjectURL(createSummaryPdf(text));
    const link = el("a", {href: url, download: `resumo-${id}.pdf`});
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) { showMessage(feedback, error.message); }
}

async function students() {
  leaveLab();
  const version = ++viewVersion;
  try {
    const [list, availableModules] = await Promise.all([request("/api/students"), request("/api/modules")]);
    if (version !== viewVersion) return;
    const feedback = messageBox();
    const form = el("form", {class: "panel stack", onsubmit: async event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      try {
        await request("/api/students", {name: data.get("name"), email: data.get("email"), password: data.get("password")});
        if (version === viewVersion) await students();
      } catch (error) { showMessage(feedback, error.message); }
    }},
      el("h2", {}, "Cadastrar aluno"),
      el("p", {class: "muted"}, "Compartilhe a senha temporária de forma segura. O aluno deverá trocá-la no primeiro acesso."),
      field("Nome", "name", "text", {maxLength: 100}),
      field("E-mail", "email", "email", {maxLength: 254}),
      field("Senha temporária", "password", "password", {minLength: 8, maxLength: 256, autocomplete: "new-password"}),
      feedback, el("button", {type: "submit", class: "button"}, "Cadastrar aluno"));
    const container = el("div", {class: "content"},
      el("p", {class: "eyebrow"}, "Administração"), el("h1", {}, "Alunos e acessos"),
      el("p", {class: "muted"}, "Escolha os módulos liberados para cada pessoa."), form,
      el("h2", {class: "student"}, "Alunos cadastrados"));
    if (!list.length) container.append(el("p", {}, "Nenhum aluno cadastrado."));
    list.forEach(student => {
      const status = messageBox();
      const access = el("div", {class: "access-list"});
      availableModules.forEach(module => {
        const checkbox = el("input", {type: "checkbox", checked: student.modules.includes(module.id), onchange: async event => {
          const input = event.currentTarget;
          const checked = input.checked;
          input.disabled = true;
          try {
            await request("/api/access", {studentId: student.id, moduleId: module.id, enabled: checked});
            showMessage(status, "Acesso atualizado.", "success");
          } catch (error) {
            input.checked = !checked;
            showMessage(status, error.message);
          } finally { input.disabled = false; }
        }});
        access.append(el("label", {}, checkbox, module.title));
      });
      const reset = el("form", {class: "stack", onsubmit: async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const password = new FormData(form).get("password");
        try {
          await request("/api/reset-password", {studentId: student.id, password});
          form.reset();
          showMessage(status, "Senha temporária definida. As sessões anteriores foram encerradas.", "success");
        } catch (error) { showMessage(status, error.message); }
      }},
        field("Nova senha temporária", "password", "password", {minLength: 8, maxLength: 256, autocomplete: "new-password"}),
        el("button", {type: "submit", class: "button secondary"}, "Redefinir senha"));
      container.append(el("section", {class: "panel student"},
        el("h3", {}, student.name), el("p", {class: "muted"}, student.email),
        el("strong", {}, "Módulos liberados"), access, reset, status));
    });
    app.replaceChildren(container);
  } catch (error) {
    if (version === viewVersion) app.replaceChildren(el("p", {class: "notice error"}, error.message), button("Tentar novamente", students));
  }
}

if (token) start();
else loginPage();
