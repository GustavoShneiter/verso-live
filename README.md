# Verso Live

Prepare o roteiro do culto no painel e projete versos e letras no telão. Use o mesmo computador Windows para operar o painel e enviar a imagem ao projetor.

## Instalar no Windows

1. [Baixe o instalador da versão com Programações](https://github.com/GustavoShneiter/verso-live/releases/download/v1.2.0-preview.1/VersoLive-v1.2.0-preview.1-Setup.exe).
2. Execute o arquivo e siga o assistente.
3. Abra **Verso Live** no menu Iniciar ou na área de trabalho. O atalho inicia o servidor local e abre o painel e o telão no navegador.

O instalador inclui o Node.js e as versões da Bíblia. O app funciona offline após o download. Programações e MP3s ficam em `%LOCALAPPDATA%\Verso Live`.

## Durante o culto

- Use **+** para criar uma programação e **⋯** para editar ou remover uma existente.
- Abra **Buscar** para localizar um verso, cadastrar uma letra em partes ou adicionar um MP3.
- Selecione um item para prepará-lo e clique em **Colocar no ar** para projetar. Para tocar MP3s, use **Reproduzir faixa**.
- Para reabrir o telão, use o ícone à direita de **Colocar no ar**. Pressione **F** no telão para alternar a tela cheia.

## Desenvolvimento

Execute `npm ci` e `npm start`. Abra [o painel](http://localhost:3000/control.html) e [o telão](http://localhost:3000/display.html). Use `npm test` para validar e `npm run build:installer` com Inno Setup 6 e Node.js x64 para gerar o instalador em `dist`.
