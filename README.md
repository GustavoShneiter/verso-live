# Verso Live

Aplicação local para exibir versículos ao vivo, com painel de controle e tela de display sincronizados.

## Instalação

Baixe o instalador na área de Releases do GitHub e execute `VersoLive-vX.Y.Z-Setup.exe`.

O atalho Verso Live inicia o servidor e abre automaticamente o painel (`/control.html`) e o display (`/display.html`).

## Atualização

Altere a versão em `package.json`, gere o instalador e crie uma tag correspondente:

```powershell
npm run build:installer
git tag v1.1.1
git push origin v1.1.1
```

O GitHub Actions gera e publica o instalador automaticamente para a tag.
