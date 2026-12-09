# Descomplicando o Complexo

Uma trilha de front-end com oito módulos, aulas práticas, perguntas com correção e resumos em texto. O projeto final é um **protótipo** de loja; autenticação, pagamentos e pedidos reais de uma loja exigem um servidor próprio.

## Executar localmente

Requisitos: Python 3 e SQLite 3.38 ou superior, disponíveis na instalação do Python. Não são necessários pacotes adicionais.

1. Execute `python3 app.py setup` e informe, sem digitá-las no código, as senhas temporárias do administrador e da aluna. O comando cria as contas:
   - Administrador: `quitzau.murillo@gmail.com`
   - Aluna: `vanessatech.reis@gmail.com`
2. Execute `python3 app.py` e acesse `http://127.0.0.1:8000`.
3. Entre com uma das contas e altere a senha temporária. No painel **Alunos**, o administrador pode cadastrar alunos, redefinir suas senhas e liberar ou retirar módulos individualmente. Novos alunos começam sem acesso a módulos.

O aluno responde às perguntas de cada módulo e, ao acertar todas, pode baixar o resumo. O progresso permanece salvo quando o acesso é retirado e volta a aparecer se o módulo for liberado novamente.

O arquivo local `curso.db` contém as contas, sessões, acessos e progresso. Não o publique nem o exclua; mantenha cópias de segurança protegidas. O comando de criação inicial não altera um banco existente.

## GitHub Pages e servidor

O Pages hospeda somente a interface estática em `docs/`; ele **não executa Python nem armazena as contas**. Para publicar:

1. Nas configurações do GitHub Pages, selecione a branch de publicação e a pasta `/docs`. Envie os commits para essa branch.
2. Em uma máquina separada e persistente, coloque `app.py` e `curso.json`, execute a configuração inicial e mantenha o processo Python em execução. Configure a variável `SITE_ORIGIN` com a origem exata do Pages, sem caminho nem barra final, por exemplo `https://SEU-USUARIO.github.io`.
3. Disponibilize a API por um proxy reverso HTTPS que encaminhe as requisições para `127.0.0.1:8000`. Configure proteção contra tentativas repetidas de login no proxy, mantenha o sistema atualizado e restrinja o acesso ao banco. O servidor Python sozinho não oferece HTTPS nem limitação de tentativas e **não deve ser exposto diretamente à internet**.
4. Antes de publicar, configure `SERVER_URL` no início de `docs/app.js` com a origem HTTPS do servidor, sem caminho nem barra final. Os alunos não precisam informar esse endereço. Para testes locais, deixe o valor vazio e abra o site pelo servidor local.

A sessão fica na aba e expira após 12 horas; o sistema não envia e-mails.

Nenhum serviço de hospedagem, proxy, domínio ou certificado está incluído ou configurado neste projeto. Até o servidor ser disponibilizado e configurado, o site publicado no Pages não conseguirá autenticar pessoas.

**Visibilidade:** como as aulas e respostas estão versionadas neste repositório, elas poderão ser consultadas por qualquer pessoa se ele for público. A liberação controla o acesso pela aplicação, não a leitura dos arquivos públicos do GitHub.

## Testes

Execute `python3 -m unittest discover -s tests -v`. Os testes usam um banco temporário e não alteram as contas locais.