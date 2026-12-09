"use strict";

const PRACTICAS = {
  "01-web": {
    prompt: "Complete a tag que cria o título principal da página.",
    before: "<", after: ">Minha loja</h1>", answers: ["h1"],
    explanation: "O elemento h1 identifica o título principal da página.",
    challenge: "Mude o nome e a descrição da loja na prévia.",
    html: "<h1>Minha loja</h1>\n<p>Bem-vindo à minha primeira página!</p>", css: "", js: ""
  },
  "02-html": {
    prompt: "Associe o rótulo ao campo cujo id é email.",
    before: '<label for="', after: '">E-mail</label>\n<input id="email" type="email">', answers: ["email"],
    explanation: "O valor de for no label deve ser igual ao id do campo.",
    challenge: "Adicione um campo de nome com seu próprio rótulo.",
    html: '<form>\n  <label for="email">E-mail</label>\n  <input id="email" type="email" required>\n  <button type="button">Entrar</button>\n</form>', css: "label { display: block; margin-bottom: .5rem; }", js: ""
  },
  "03-css": {
    prompt: "Complete a propriedade que ativa o CSS Grid.",
    before: ".produtos {\n  display: ", after: ";\n}", answers: ["grid"],
    explanation: "display: grid transforma o elemento em um contêiner de grade.",
    challenge: "Altere a quantidade de colunas e o espaçamento entre os cartões.",
    html: '<div class="produtos"><p>Produto 1</p><p>Produto 2</p><p>Produto 3</p></div>',
    css: ".produtos { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; }\n.produtos p { background: #d3efe5; padding: 1rem; }", js: ""
  },
  "04-js": {
    prompt: "Complete o nome do evento disparado ao clicar no botão.",
    before: "botao.addEventListener('", after: "', () => {\n  mensagem.textContent = 'Olá!';\n});", answers: ["click"],
    explanation: "O evento click ocorre quando a pessoa ativa o botão.",
    challenge: "Altere a mensagem mostrada quando o botão é ativado.",
    html: '<button id="botao">Clique aqui</button><p id="mensagem"></p>',
    css: "", js: "const botao = document.querySelector('#botao');\nconst mensagem = document.querySelector('#mensagem');\nbotao.addEventListener('click', () => {\n  mensagem.textContent = 'Olá!';\n});"
  },
  "05-formularios": {
    prompt: "Complete o tipo de campo que oculta visualmente a senha digitada.",
    before: '<input type="', after: '" name="senha">', answers: ["password"],
    explanation: "type=\"password\" mascara o texto na tela, mas não protege nem autentica a senha.",
    challenge: "Adicione um rótulo e um campo de e-mail. Use somente dados fictícios.",
    html: '<form><label for="senha">Senha fictícia</label> <input id="senha" type="password"><button type="button">Entrar</button></form>',
    css: "", js: ""
  },
  "06-animacoes": {
    prompt: "Complete a propriedade que suaviza a mudança de cor.",
    before: ".botao { ", after: ": background-color .3s; }", answers: ["transition"],
    explanation: "transition suaviza a mudança de uma propriedade entre estados.",
    challenge: "Passe o ponteiro pelo botão e experimente outra duração.",
    html: '<button class="botao">Passe o ponteiro</button>',
    css: ".botao { background-color: #297e67; color: white; padding: 1rem; transition: background-color .3s; }\n.botao:hover { background-color: #174e42; }\n@media (prefers-reduced-motion: reduce) { .botao { transition: none; } }", js: ""
  },
  "07-loja": {
    prompt: "Complete o método que adiciona um produto ao final do carrinho.",
    before: "const carrinho = [];\ncarrinho.", after: "({ nome: 'Caderno', preco: 25 });", answers: ["push"],
    explanation: "push adiciona um item ao final de um array.",
    challenge: "Troque o nome ou o preço e veja o carrinho após clicar em adicionar.",
    html: '<button id="adicionar">Adicionar caderno</button><p id="total">Itens: 0</p>',
    css: "", js: "const carrinho = [];\ndocument.querySelector('#adicionar').addEventListener('click', () => {\n  carrinho.push({ nome: 'Caderno', preco: 25 });\n  document.querySelector('#total').textContent = `Itens: ${carrinho.length}`;\n});"
  },
  "08-painel": {
    prompt: "Complete o método que encontra os pedidos com status pendente.",
    before: "const pendentes = pedidos.", after: "(pedido => pedido.status === 'pendente');", answers: ["filter"],
    explanation: "filter cria um novo array com os itens que satisfazem a condição.",
    challenge: "Mude o status de um pedido e observe a quantidade pendente.",
    html: '<h1>Painel demonstrativo</h1><p id="pendentes"></p>',
    css: "", js: "const pedidos = [{ status: 'pendente' }, { status: 'entregue' }];\nconst pendentes = pedidos.filter(pedido => pedido.status === 'pendente');\ndocument.querySelector('#pendentes').textContent = `Pendentes: ${pendentes.length}`;"
  },
  "09-restaurante-layout": {
    prompt: "Complete o destino do link para navegar até a seção com id cardapio.",
    before: '<a href="', after: '">Ver cardápio</a>\n<section id="cardapio">...</section>', answers: ["#cardapio"],
    explanation: "Uma âncora com # seguido do id aponta para a seção da página.",
    challenge: "Troque o nome do restaurante e adicione uma descrição.",
    html: '<header><strong>Minha Cozinha</strong></header>\n<main><h1>Sabores da casa</h1><a href="#cardapio">Ver cardápio</a><section id="cardapio"><h2>Cardápio</h2><p>Pratos especiais</p></section></main>',
    css: "header, section { padding: 1rem; background: #d3efe5; }", js: ""
  },
  "10-cardapio": {
    prompt: "Complete o método que encontra produtos cujo nome inclui o texto buscado.",
    before: "produto.nome.toLowerCase().", after: "(busca.toLowerCase())", answers: ["includes"],
    explanation: "includes verifica se um texto contém outro texto.",
    challenge: "Digite no campo de busca e acrescente outro produto à lista.",
    html: '<label for="busca">Buscar prato</label> <input id="busca" type="search"><ul id="lista"></ul>',
    css: "", js: "const produtos = ['Poke de salmão', 'Poke vegetariano', 'Suco'];\nconst busca = document.querySelector('#busca');\nconst lista = document.querySelector('#lista');\nfunction renderizar() {\n  lista.replaceChildren();\n  produtos.filter(nome => nome.toLowerCase().includes(busca.value.toLowerCase())).forEach(nome => {\n    const item = document.createElement('li');\n    item.textContent = nome;\n    lista.append(item);\n  });\n}\nbusca.addEventListener('input', renderizar);\nrenderizar();"
  },
  "11-personalizacao": {
    prompt: "Complete o operador usado para somar o preço base e o adicional.",
    before: "const total = precoBase ", after: " adicional;", answers: ["+"],
    explanation: "O operador + soma valores numéricos; trabalhe com centavos para evitar erros de arredondamento.",
    challenge: "Mude o valor do adicional e teste a seleção.",
    html: '<label><input id="extra" type="checkbox"> Adicionar abacate</label><p id="total"></p>',
    css: "", js: "const extra = document.querySelector('#extra');\nfunction atualizar() {\n  const precoBase = 2890;\n  const adicional = extra.checked ? 500 : 0;\n  const total = precoBase + adicional;\n  const valor = (total / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });\n  document.querySelector('#total').textContent = `Total: ${valor}`;\n}\nextra.addEventListener('change', atualizar);\natualizar();"
  },
  "12-checkout": {
    prompt: "Complete o método que impede o envio padrão do formulário durante a simulação.",
    before: "form.addEventListener('submit', evento => {\n  evento.", after: "();\n});", answers: ["preventDefault"],
    explanation: "preventDefault impede a ação padrão do formulário; o exemplo não envia pedidos reais.",
    challenge: "Preencha um nome fictício e altere a mensagem de confirmação.",
    html: '<form id="checkout"><label for="nome">Nome</label> <input id="nome" required><button>Finalizar simulação</button></form><p id="resultado" role="status"></p>',
    css: "", js: "const form = document.querySelector('#checkout');\nform.addEventListener('submit', evento => {\n  evento.preventDefault();\n  document.querySelector('#resultado').textContent = 'Pedido fictício recebido!';\n});"
  },
  "13-gestao": {
    prompt: "Complete a propriedade usada para alterar o status de um pedido fictício.",
    before: "const pedido = { status: 'pendente' };\npedido.", after: " = 'preparando';", answers: ["status"],
    explanation: "A propriedade status guarda a etapa atual do pedido no objeto.",
    challenge: "Altere o texto do próximo status e clique no botão.",
    html: '<h1>Gestão fictícia</h1><p id="status"></p><button id="avancar">Iniciar preparo</button>',
    css: "", js: "const pedido = { status: 'pendente' };\nconst campoStatus = document.querySelector('#status');\nfunction mostrar() { campoStatus.textContent = `Status: ${pedido.status}`; }\ndocument.querySelector('#avancar').addEventListener('click', () => {\n  pedido.status = 'preparando';\n  mostrar();\n});\nmostrar();"
  },
  "14-painel-tv": {
    prompt: "Complete o método que seleciona os pedidos prontos para exibição.",
    before: "const prontos = pedidos.", after: "(pedido => pedido.status === 'pronto');", answers: ["filter"],
    explanation: "filter seleciona somente os pedidos que estão prontos.",
    challenge: "Altere o status de um pedido e veja a lista de pedidos prontos.",
    html: '<h1>Pedidos prontos</h1><ul id="prontos"></ul>',
    css: "", js: "const pedidos = [{ numero: 101, status: 'pronto' }, { numero: 102, status: 'preparando' }];\nconst lista = document.querySelector('#prontos');\npedidos.filter(pedido => pedido.status === 'pronto').forEach(pedido => {\n  const item = document.createElement('li');\n  item.textContent = `Pedido ${pedido.numero}`;\n  lista.append(item);\n});"
  }
};
