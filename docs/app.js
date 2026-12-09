"use strict";

const app = document.querySelector("#app");
const navigation = document.querySelector("#navigation");
let apiBase = localStorage.getItem("curso-api") || (location.hostname === "127.0.0.1" && location.port === "8000" ? location.origin : "");
let token = sessionStorage.getItem("curso-token") || "";
let user = null;
let modules = [];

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

function setBase(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Informe o endereço completo do servidor."); }
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Use um endereço HTTPS sem caminho; HTTP é permitido apenas para testes locais.");
  }
  apiBase = url.origin;
  localStorage.setItem("curso-api", apiBase);
}

async function request(path, data, asText = false) {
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
    throw new Error("Não foi possível conectar ao servidor. Verifique o endereço e se ele está disponível.");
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
  user = null;
  renderNavigation();
  const feedback = messageBox();
  if (info) showMessage(feedback, info);
  const form = el("form", {class: "panel stack", onsubmit: async event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    try {
      setBase(values.get("server"));
      token = "";
      sessionStorage.removeItem("curso-token");
      const result = await request("/api/login", {email: values.get("email"), password: values.get("password")});
      token = result.token;
      sessionStorage.setItem("curso-token", token);
      await start();
    } catch (error) { showMessage(feedback, error.message); }
  }},
    el("div", {}, el("p", {class: "eyebrow"}, "Sua jornada começa aqui"), el("h1", {}, "Aprender pode ser mais simples."), el("p", {class: "muted"}, "Entre para continuar suas aulas de front-end.")),
    field("Endereço do servidor", "server", "url", {value: apiBase, placeholder: "https://seu-servidor"}),
    field("E-mail", "email", "email", {autocomplete: "username"}),
    field("Senha", "password", "password", {autocomplete: "current-password"}),
    feedback,
    el("button", {class: "button", type: "submit"}, "Entrar")
  );
  app.replaceChildren(el("div", {class: "narrow"}, form));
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
  const feedback = messageBox();
  const form = el("form", {class: "panel stack", onsubmit: async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (data.get("password") !== data.get("confirm")) return showMessage(feedback, "As senhas não coincidem.");
    try {
      await request("/api/password", {current: data.get("current"), password: data.get("password")});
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
  try {
    modules = await request("/api/modules");
    const grid = el("div", {class: "grid"});
    modules.forEach((module, index) => {
      const card = el("article", {class: `card ${module.available ? "" : "locked"}`},
        el("span", {class: "number"}, String(index + 1).padStart(2, "0")),
        el("span", {class: `badge ${module.available ? "" : "lock"}`}, module.completed ? "Concluído" : module.available ? "Disponível" : "Aguardando liberação"),
        el("h3", {}, module.title), el("p", {class: "muted"}, module.description));
      if (module.available) card.append(button(module.completed ? "Revisar módulo" : "Começar módulo", () => modulePage(module.id), "secondary"));
      grid.append(card);
    });
    app.replaceChildren(
      el("section", {class: "hero"}, el("p", {class: "eyebrow"}, "Front-end do zero"), el("h1", {}, `Olá, ${user.name}!`),
        el("p", {}, "Construa seu conhecimento passo a passo e transforme suas ideias em uma loja na web.")),
      el("h2", {}, "Sua trilha de aprendizado"),
      el("p", {class: "muted"}, "Cada módulo inclui aulas, uma atividade e um resumo para baixar. O administrador libera os módulos individualmente."),
      grid
    );
  } catch (error) { app.replaceChildren(el("p", {class: "notice error"}, error.message), button("Tentar novamente", dashboard)); }
}

async function modulePage(id) {
  try {
    const module = await request(`/api/modules/${id}`);
    const content = el("div", {class: "content"});
    content.append(button("← Voltar aos módulos", dashboard, "text"),
      el("p", {class: "eyebrow"}, "Aula de front-end"),
      el("h1", {}, module.title), el("p", {class: "muted"}, module.description));
    module.lessons.forEach((lesson, index) => content.append(
      el("section", {class: "panel lesson"}, el("p", {class: "eyebrow"}, `Aula ${index + 1}`),
        el("h2", {}, lesson.title), el("div", {class: "lesson-text"}, lesson.content))
    ));
    if (modules.find(item => item.id === id)?.completed) {
      const feedback = messageBox();
      content.append(el("div", {class: "panel lesson stack"}, button("Baixar resumo", () => downloadSummary(module.id, feedback)), feedback));
    }
    const quiz = el("section", {class: "panel lesson"});
    content.append(quiz);
    app.replaceChildren(content);
    renderQuiz(quiz, module, 0, Array(module.quiz.length).fill(null));
    window.scrollTo(0, 0);
  } catch (error) { app.replaceChildren(el("p", {class: "notice error"}, error.message), button("Voltar aos módulos", dashboard)); }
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
    el("fieldset", {}, el("legend", {}, question.question), ...options),
    feedback,
    el("div", {class: "actions"},
      index > 0 ? button("Voltar", () => renderQuiz(container, module, index - 1, answers), "secondary") : null,
      el("button", {class: "button", type: "submit"}, index === module.quiz.length - 1 ? "Corrigir atividade" : "Continuar"))
  );
  container.replaceChildren(form);
}

function quizResult(container, module, result) {
  const feedback = messageBox();
  const review = result.results.map((correct, i) => el("div", {class: `notice ${correct ? "success" : "error"}`},
    el("strong", {}, `${correct ? "✓" : "✗"} ${module.quiz[i].question}`),
    el("div", {}, result.explanations[i])));
  container.replaceChildren(el("div", {class: "stack"},
    el("p", {class: "eyebrow"}, "Resultado"),
    el("h2", {}, result.passed ? "Módulo concluído!" : "Quase lá!"),
    el("p", {}, result.passed ? "Você acertou todas as perguntas. Seu resumo está pronto." : "Revise as explicações e tente novamente para concluir o módulo."),
    ...review, feedback,
    el("div", {class: "actions"},
      button("Tentar novamente", () => renderQuiz(container, module, 0, Array(module.quiz.length).fill(null)), "secondary"),
      result.passed ? button("Baixar resumo", () => downloadSummary(module.id, feedback)) : null)
  ));
}

async function downloadSummary(id, feedback) {
  try {
    const text = await request(`/api/modules/${id}/summary`, undefined, true);
    const url = URL.createObjectURL(new Blob([text], {type: "text/plain;charset=utf-8"}));
    const link = el("a", {href: url, download: `resumo-${id}.txt`});
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) { showMessage(feedback, error.message); }
}

async function students() {
  try {
    const [list, availableModules] = await Promise.all([request("/api/students"), request("/api/modules")]);
    const feedback = messageBox();
    const form = el("form", {class: "panel stack", onsubmit: async event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      try {
        await request("/api/students", {name: data.get("name"), email: data.get("email"), password: data.get("password")});
        await students();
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
  } catch (error) { app.replaceChildren(el("p", {class: "notice error"}, error.message), button("Tentar novamente", students)); }
}

if (token && apiBase) start();
else loginPage();
