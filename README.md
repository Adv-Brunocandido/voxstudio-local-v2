# VoxStudio Local v2.0

Estúdio **Text-to-Speech** local-first, sem anúncios e sem rastreadores, com amplo catálogo de vozes neurais em **Português (PT-BR e PT-PT)**, limpeza inteligente de Markdown, segmentação automática para textos longos, pausas cronometradas e exportação **WAV + SRT + WebVTT**.

## Novidades da Versão 2.0

- **Piper Neural Offline (Motor Padrão):**
  - Voz **`[Masculina] Faber — Natural (Recomendada)`** (`pt_BR-faber-medium`) pronta para uso offline.
  - Instalador em 1 clique na interface para **Cadu** (`pt-BR`), **Jeff** (`pt-BR`), **Edresson** (`pt-BR`), **Tugão** (`pt-PT`), **Alan** (`en-GB`) e **Lessac** (`en-US`), além de suporte a modelos `.onnx` customizados.
- **Kokoro-82M no Navegador (`kokoro-js` WebGPU/WASM):**
  - Síntese neural 100% client-side com vozes PT-BR (**Dora**, **Alex**, **Santa**) e inglês, sem enviar texto para servidores.
- **Catálogo Azure Neural PT ampliado (BYOK):**
  - **19 vozes portuguesas pré-catalogadas** (16 `pt-BR` + 3 `pt-PT`), além de carregamento completo da região.
- **Limpeza de Markdown & Auto-Chunking Jurídico/PT:**
  - Botão **Limpar Markdown** preservando marcações `[pausa:...]`.
  - Quebra automática de textos longos respeitando abreviações em português (`Art.`, `Dr.`, `Dra.`, `Sr.`, `Sra.`, `Prof.`, `fls.`, `etc.`).
- **Windows SAPI Local, OpenAI/Kokoro-FastAPI e Web Speech:** mantidos integralmente.

## Como Executar

```powershell
cd "c:\FOLDER APPS\voxstudio-local-v2"
npm.cmd install
npm.cmd run setup:piper   # Instala piper.exe e a voz pt_BR-faber-medium em %APPDATA%\voxstudio-piper
npm.cmd run build
npm.cmd start
```

Acesse `http://127.0.0.1:4178` (ou `npm.cmd run dev` para desenvolvimento em `http://127.0.0.1:5178`).
