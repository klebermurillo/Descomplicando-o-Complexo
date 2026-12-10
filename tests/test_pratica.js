"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "..");

function createElement(tag) {
  return {
    tag, children: [], events: {}, textContent: "", value: "",
    setAttribute(name, value) { this[name] = value; },
    addEventListener(name, handler) { this.events[name] = handler; },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; }
  };
}

function loadApp() {
  const appElement = createElement("main");
  const navigation = createElement("nav");
  const context = vm.createContext({
    document: {querySelector: selector => selector === "#app" ? appElement : navigation, createElement},
    sessionStorage: {getItem: () => null},
    localStorage: {getItem: () => null},
    window: {addEventListener() {}, removeEventListener() {}, scrollTo() {}, jspdf: require("../docs/jspdf.umd.min.js")},
    location: {href: "https://example.org/", origin: "https://example.org"},
    URL, clearTimeout
  });
  const practice = fs.readFileSync(path.join(root, "docs/pratica.js"), "utf8");
  const app = fs.readFileSync(path.join(root, "docs/app.js"), "utf8");
  vm.runInContext(`${practice}\n${app}\nglobalThis.exports = {
    PRACTICAS, practiceSection, modulePage, quizResult, dashboard, createSummaryPdf,
    disablePdf() { window.jspdf = null; },
    setupDashboard(person) { user = person; request = async () => []; },
    setupModule(module, supportsScores = true) {
      user = {email: "aluno@example.org"};
      modules = [supportsScores ? {...module, bestScore: null} : module];
      request = async () => module;
    }
  };`, context);
  return {...context.exports, appElement};
}

function find(node, predicate) {
  if (typeof node === "string") return null;
  if (predicate(node)) return node;
  for (const child of node.children) {
    const result = find(child, predicate);
    if (result) return result;
  }
  return null;
}

test("cada módulo possui uma prática com exemplo JavaScript válido", () => {
  const {PRACTICAS} = loadApp();
  const modules = JSON.parse(fs.readFileSync(path.join(root, "curso.json"), "utf8"));
  assert.deepEqual(Object.keys(PRACTICAS).sort(), modules.map(module => module.id).sort());
  for (const module of modules) {
    const practice = PRACTICAS[module.id];
    assert.ok(practice.prompt && practice.challenge && practice.answers.length && practice.explanation);
    assert.ok(practice.html);
    assert.doesNotThrow(() => new vm.Script(practice.js), module.id);
  }
});

test("exercício permite tentar novamente e consultar a resposta", () => {
  const {PRACTICAS, practiceSection} = loadApp();
  const section = practiceSection({id: "01-web"}, PRACTICAS["01-web"]);
  const form = find(section, node => node.tag === "form");
  const input = find(form, node => node.tag === "input");
  const feedback = find(form, node => node.role === "status");
  const submit = () => form.events.submit({preventDefault() {}});

  submit();
  assert.match(feedback.textContent, /Preencha/);
  input.value = "h2";
  submit();
  assert.match(feedback.textContent, /tente novamente/);
  input.value = " h1 ";
  submit();
  assert.match(feedback.textContent, /^Correto!/);
  input.events.input();
  assert.equal(feedback.textContent, "");
  const reveal = find(form, node => node.tag === "button" && node.children.includes("Mostrar resposta"));
  reveal.events.click();
  assert.match(feedback.textContent, /Resposta: h1/);
});

test("módulo apresenta uma aula por vez e permite navegar até as atividades", async () => {
  const {modulePage, setupModule, appElement} = loadApp();
  const module = JSON.parse(fs.readFileSync(path.join(root, "curso.json"), "utf8"))[0];
  setupModule(module);
  await modulePage(module.id);
  const heading = title => find(appElement, node => node.tag === "h2" && node.children.includes(title));
  const button = text => find(appElement, node => node.tag === "button" && node.children.includes(text));
  assert.ok(heading(module.lessons[0].title));
  assert.equal(heading(module.lessons[1].title), null);
  assert.ok(find(appElement, node => node.tag === "textarea"));
  button("Próxima aula →").events.click();
  assert.equal(heading(module.lessons[0].title), null);
  assert.ok(heading(module.lessons[1].title));
  button("← Aula anterior").events.click();
  assert.ok(heading(module.lessons[0].title));
  const selector = find(appElement, node => node.tag === "select");
  selector.events.change({currentTarget: {value: String(module.lessons.length)}});
  assert.ok(heading("Complete o código"));
  assert.ok(find(appElement, node => node.tag === "fieldset"));
  button("← Aula anterior").events.click();
  assert.ok(heading(module.lessons.at(-1).title));
});

test("resultado exibe pontuação e mantém acesso ao resumo após nova tentativa ruim", () => {
  const {quizResult, setupModule} = loadApp();
  const module = JSON.parse(fs.readFileSync(path.join(root, "curso.json"), "utf8"))[0];
  module.completed = true;
  setupModule(module);
  const container = createElement("section");
  quizResult(container, module, {
    passed: false,
    score: {correct: 3, total: 5},
    bestScore: {correct: 4, total: 5},
    results: [true, true, true, false, false],
    explanations: module.quiz.map(question => question.explanation)
  });
  assert.ok(find(container, node => node.tag === "p" &&
    node.children.includes("Pontuação desta tentativa: 3/5 (60%). Melhor pontuação: 4/5 (80%).")));
  assert.ok(find(container, node => node.tag === "button" && node.children.includes("Baixar resumo em PDF")));
});

test("resumo gera PDF com acentos e paginação para textos longos", async () => {
  const {createSummaryPdf, disablePdf} = loadApp();
  const blob = createSummaryPdf(`Descomplicando o Complexo\nMódulo de animações\n\n${"Olá, ação e informação. ".repeat(1200)}`);
  assert.equal(blob.type, "application/pdf");
  const pdf = Buffer.from(await blob.arrayBuffer()).toString("latin1");
  assert.ok(pdf.startsWith("%PDF-"));
  assert.ok(Number(pdf.match(/\/Count (\d+)/)[1]) > 1);
  assert.ok(pdf.includes("Módulo de animações"));
  assert.ok(pdf.includes("Olá, ação e informação."));
  assert.throws(() => createSummaryPdf("Resumo incompleto"), /resumo recebido é inválido/);
  disablePdf();
  assert.throws(() => createSummaryPdf("Marca\nTítulo\nResumo"), /carregar o gerador de PDF/);
});

test("saudação do administrador é personalizada sem mudar a dos alunos", async () => {
  const {dashboard, setupDashboard, appElement} = loadApp();
  setupDashboard({role: "admin", name: "Administrador"});
  await dashboard();
  assert.ok(find(appElement, node => node.tag === "h1" && node.children.includes("Bem-vindo de volta, Murilo Quitzau!")));
  setupDashboard({role: "student", name: "Aluna"});
  await dashboard();
  assert.ok(find(appElement, node => node.tag === "h1" && node.children.includes("Olá, Aluna!")));
});

test("servidor ou curso antigo bloqueia quiz e mostra mensagem clara", async () => {
  const course = JSON.parse(fs.readFileSync(path.join(root, "curso.json"), "utf8"))[0];
  for (const [module, supportsScores] of [
    [course, false],
    [{...course, quiz: course.quiz.slice(0, 4)}, true]
  ]) {
    const {modulePage, setupModule, appElement} = loadApp();
    setupModule(module, supportsScores);
    await modulePage(module.id);
    const selector = find(appElement, node => node.tag === "select");
    selector.events.change({currentTarget: {value: String(module.lessons.length)}});
    assert.ok(find(appElement, node => node.role === "alert" &&
      node.children.some(child => typeof child === "string" && child.includes("servidor precisa ser atualizado"))));
    assert.equal(find(appElement, node => node.tag === "fieldset"), null);
  }
});

test("resposta antiga do servidor não provoca erro técnico ao exibir o resultado", () => {
  const {quizResult} = loadApp();
  assert.throws(() => quizResult(createElement("section"), {}, {passed: true, results: []}),
    /Não foi possível verificar a pontuação/);
});
