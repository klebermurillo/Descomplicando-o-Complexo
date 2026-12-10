# Descomplicando o Complexo

Uma trilha de front-end com 14 módulos, aulas práticas, perguntas com correção e resumos em PDF. O projeto final é um **protótipo** de restaurante com cardápio, carrinho, checkout e painéis; autenticação, pagamentos e pedidos reais exigem um servidor próprio.

## Executar localmente

Requisitos: Python 3 e SQLite 3.24 ou superior, disponíveis na instalação do Python. Não são necessários pacotes adicionais.

1. Execute `python3 app.py setup` e informe, sem digitá-las no código, as senhas temporárias do administrador e da aluna. O comando cria as contas:
   - Administrador: `quitzau.murillo@gmail.com`
   - Aluna: `vanessatech.reis@gmail.com`
2. Execute `python3 app.py` e acesse `http://127.0.0.1:8000`.
3. Entre com uma das contas e altere a senha temporária. No painel **Alunos**, o administrador pode cadastrar alunos, redefinir suas senhas e liberar ou retirar módulos individualmente. Novos alunos começam sem acesso a módulos.

O aluno precisa acertar pelo menos 80% do quiz para concluir o módulo e baixar o resumo em PDF. O arquivo é gerado no navegador a partir do resumo autorizado pelo servidor. Cada quiz tem cinco perguntas: quatro acertos já são suficientes. A pontuação de cada tentativa aparece no resultado, e a melhor pontuação de cada módulo fica salva na conta e é mostrada na lista de módulos. O progresso e a melhor pontuação permanecem salvos quando o acesso é retirado e voltam a aparecer se o módulo for liberado novamente. Conclusões anteriores são preservadas; como as pontuações antigas não eram registradas, a melhor pontuação aparece após uma nova tentativa.

Cada módulo também oferece uma atividade opcional para completar código, com correção imediata e possibilidade de consultar a resposta, e um exemplo editável com prévia. Essas práticas não alteram a conclusão já obtida nem substituem o quiz. O código de cada exemplo é salvo separadamente do projeto livre do laboratório, apenas no navegador.

As aulas são exibidas uma por vez: use os botões ou o seletor para navegar, e acesse as atividades ao final. Em cada aula, o editor mostra o exemplo prático do módulo; as alterações são compartilhadas entre suas aulas e salvas neste navegador. O exemplo é independente do projeto livre do laboratório.

Os oito módulos originais mantêm seus identificadores, acessos e conclusões anteriores, mesmo com as aulas ampliadas. Os seis novos módulos precisam ser liberados individualmente pelo administrador.

O arquivo local `curso.db` contém as contas, sessões, acessos e progresso. Não o publique nem o exclua; mantenha cópias de segurança protegidas. O comando de criação inicial não altera um banco existente.

## Laboratório de código

Após entrar, abra **Laboratório** no menu ou em um módulo. Edite HTML, CSS e JavaScript nos campos: a prévia é atualizada automaticamente. É possível importar até um arquivo de cada tipo, de até 1 MB cada, e baixar cada campo separadamente. Ao usar os arquivos baixados fora do laboratório, inclua no HTML as referências a `style.css` e `script.js`.

O código e o `localStorage` simulado da prévia são salvos somente no navegador e não são sincronizados entre dispositivos ou entre abas de prévia. A prévia roda isolada da aplicação; requisições e recursos externos são bloqueados, embora links possam navegar dentro dela. Não coloque senhas ou informações reais. Para utilizar imagens, integre dados `data:` ao HTML ou use arquivos locais no projeto fora do laboratório.

## Publicar gratuitamente

O GitHub Pages hospeda somente a interface em `docs/`. O servidor e o banco ficam em uma conta gratuita do PythonAnywhere:

1. Crie sua conta gratuita no PythonAnywhere e transfira o projeto para uma pasta em seu diretório pessoal. No console do serviço, entre nessa pasta e execute `python3 app.py setup` para criar o banco e definir as senhas iniciais. Para preservar um banco existente, transfira-o de forma privada e não execute `setup` novamente.
2. Na aba **Web**, crie uma aplicação com **Manual configuration** e uma versão de Python cuja biblioteca SQLite seja 3.24 ou superior. Edite o arquivo WSGI indicado pelo serviço, substituindo seu conteúdo pelo exemplo abaixo e ajustando o nome da pasta e a origem do seu GitHub Pages:

   ```python
   import os
   import sys

   project = os.path.expanduser("~/Descomplicando-o-Complexo")
   sys.path.insert(0, project)
   os.environ["SITE_ORIGIN"] = "https://SEU-USUARIO.github.io"
   from app import application
   ```

3. Na aba **Web**, ative **Force HTTPS** e clique em **Reload**. Use o endereço HTTPS fornecido pelo PythonAnywhere para a API.
4. No início de `docs/app.js`, configure `SERVER_URL` com a origem HTTPS do PythonAnywhere, sem caminho nem barra final. Nas configurações do GitHub Pages, selecione a branch de publicação e a pasta `/docs`, e envie os commits para essa branch. Os alunos não precisam informar o endereço do servidor. Para testes locais, deixe `SERVER_URL` vazio e abra o site pelo servidor local.

A sessão fica na aba e expira após 12 horas; o sistema não envia e-mails.

Ao atualizar uma instalação existente, atualize `app.py` e `curso.json` no PythonAnywhere e clique em **Reload**, sem substituir `curso.db`. Atualize também os arquivos de `docs/` no GitHub Pages, incluindo `preview.js` e `pratica.js`, para disponibilizar o laboratório e as atividades.

O PDF usa a biblioteca jsPDF distribuída localmente em `docs/`, sem serviço externo. Para atualizar essa cópia, execute `npm ci` e `npm run vendor:pdf`; os arquivos gerados devem ser publicados com o restante de `docs/`.

Se o quiz informar que o servidor precisa de atualização, confirme que **ambos** os arquivos `app.py` e `curso.json` foram enviados à pasta usada pelo WSGI no PythonAnywhere e clique em **Reload** na aba Web. A versão atual tem cinco perguntas por módulo. Preserve `curso.db` e não execute `setup` novamente.

O plano gratuito do PythonAnywhere tem limites e a aplicação precisa ser renovada periodicamente na mesma conta. Ele disponibiliza SQLite, mas não o recomenda para produção: faça backups privados regulares usando o mecanismo de backup do SQLite e acompanhe o uso de espaço. Após cinco senhas incorretas para uma conta, o login dessa conta fica temporariamente bloqueado por até 15 minutos. Até o servidor ser configurado, o site no Pages não conseguirá autenticar pessoas.

O servidor local não oferece HTTPS e **não deve ser exposto diretamente à internet**.

**Visibilidade:** como as aulas e respostas estão versionadas neste repositório, elas poderão ser consultadas por qualquer pessoa se ele for público. A liberação controla o acesso pela aplicação, não a leitura dos arquivos públicos do GitHub.

## Testes

Execute `python3 -m unittest discover -s tests -v`. Os testes usam um banco temporário e não alteram as contas locais.

Para testar também as atividades de código, execute `node --test tests/test_pratica.js` (requer Node.js).