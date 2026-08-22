# Verso Live

Aplicação local para exibir versículos ao vivo, com painel de controle e tela de display sincronizados.

## Instalação — importante

Não abra `control.html` ou `display.html` diretamente. Esses arquivos só funcionam através do servidor do Verso Live.

1. Abra a aba **Releases** no GitHub.
2. Baixe o arquivo `VersoLive-vX.Y.Z-Setup.exe` em **Assets**.
3. Execute o instalador.
4. Abra o atalho **Verso Live** criado no desktop.

O atalho Verso Live inicia o servidor e abre automaticamente o painel (`/control.html`) e o display (`/display.html`).

Download direto da versão mais recente: [VersoLive-latest-Setup.exe](https://github.com/GustavoShneiter/verso-live/releases/latest).

## Atualização

Altere a versão em `package.json`, gere o instalador e crie uma tag correspondente:

```powershell
npm run build:installer
git tag v1.1.1
git push origin v1.1.1
```

O GitHub Actions gera e publica o instalador automaticamente para a tag.
