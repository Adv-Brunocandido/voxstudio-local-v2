# VoxStudio Local v2.0

## Acesso Online (Domínio Gratuito — GitHub Pages)

- **Site ao vivo:** https://adv-brunocandido.github.io/voxstudio-local-v2/

No modo online (sem servidor local), o navegador executa automaticamente o motor **Kokoro-82M Neural PT-BR** (**Dora**, **Alex**, **Santa**) via WebGPU/WASM, além de **Web Speech** e **Azure BYOK** (com sua própria chave), com limpeza de Markdown, pausas programadas e exportação **WAV / SRT / WebVTT**.

---

## Inicialização Rápida com 1 Clique (Windows — Offline Completo)

1. Execute **`Iniciar_VoxStudio.cmd`** (ou o atalho **`VoxStudio Local 2.0.lnk`** / **`Abrir VoxStudio 2.0.cmd`**).
2. O servidor local sobe em segundo plano em `http://127.0.0.1:4178` e abre a janela dedicada do estúdio com todas as 5 vozes neurais portuguesas Piper (**Faber**, **Cadu**, **Jeff**, **Edresson**, **Tugão**) e vozes **SAPI** do Windows.
3. Para encerrar o servidor em segundo plano, execute **`Parar_VoxStudio.cmd`** (ou `npm.cmd run app:stop`).

---

## Recursos da Versão 2.0

- **Piper Neural Offline (Modo Local):**
  - **`[Masculina] Faber — Natural (Recomendada)`** (`pt_BR-faber-medium`), **`Cadu`**, **`Jeff`**, **`Edresson`** (`pt-BR`) e **`Tugão`** (`pt-PT`), instaláveis em 1 clique na interface ou todas de uma vez via `npm.cmd run setup:piper:pt`.
  - Suporte a modelos `.onnx` customizados na pasta `%APPDATA%\voxstudio-piper`.
- **Kokoro-82M no Navegador (`kokoro-js` WebGPU/WASM):**
  - Síntese neural 100% client-side com vozes PT-BR (**Dora**, **Alex**, **Santa**) e inglês, funcionando inclusive no site hospedado no GitHub Pages.
- **Catálogo Azure Neural PT ampliado (BYOK):**
  - **19 vozes portuguesas pré-catalogadas** (16 `pt-BR` + 3 `pt-PT`), além de carregamento completo da região.
- **Limpeza de Markdown & Auto-Chunking Jurídico/PT:**
  - Botão **Limpar Markdown** preservando marcações `[pausa:...]`.
  - Quebra automática de textos longos respeitando abreviações em português (`Art.`, `Dr.`, `Dra.`, `Sr.`, `Sra.`, `Prof.`, `fls.`, `etc.`), com pausa natural entre blocos e reutilização de `AudioContext`.
- **Atalhos de Teclado:** `Ctrl+Enter` gera áudio; `Barra de Espaço` (fora de campos de texto) alterna Play/Pause.

## Instalação Manual (Desenvolvedores)

```powershell
cd "c:\FOLDER APPS\voxstudio-local-v2"
npm.cmd install
npm.cmd run setup:piper:pt   # Instala piper-tts e todas as 5 vozes neurais PT-BR/PT-PT
npm.cmd run build
npm.cmd run app:start        # Inicia em segundo plano e abre o app em http://127.0.0.1:4178
```
