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
  const context = vm.createContext({
    document: {querySelector: () => createElement("div"), createElement},
    sessionStorage: {getItem: () => null}
  });
  const practice = fs.readFileSync(path.join(root, "docs/pratica.js"), "utf8");
  const app = fs.readFileSync(path.join(root, "docs/app.js"), "utf8");
  vm.runInContext(`${practice}\n${app}\nglobalThis.exports = {PRACTICAS, practiceSection};`, context);
  return context.exports;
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
