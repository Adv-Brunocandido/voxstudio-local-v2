# VoxStudio Local v2.1

Estúdio TTS privado + Leitor contínuo de documentos + Dicionário de Pronúncia Jurídica com síntese neural PT-BR/PT-PT offline e client-side.

## Acesso Online (Domínio Gratuito — GitHub Pages)

- **Site ao vivo:** https://adv-brunocandido.github.io/voxstudio-local-v2/

No modo online (sem servidor local), o navegador utiliza automaticamente o **Piper Navegador** (OPFS, com **Faber PT-BR**, **Edresson PT-BR** e **Tugão PT-PT**), além de **Kokoro-82M WebGPU/WASM** (runtime ORT local), **Azure Speech BYOK** (com sua chave gratuita F0) e **Web Speech**, com exportação direta em **MP3 / WAV / SRT / WebVTT**.

---

## Inicialização Rápida com 1 Clique (Windows — Offline Completo)

1. Execute **`Iniciar_VoxStudio.cmd`** (ou o atalho **`VoxStudio Local 2.0.lnk`** / **`Abrir VoxStudio 2.0.cmd`**).
2. O servidor local sobe em segundo plano em `http://127.0.0.1:4178` e abre a janela dedicada do estúdio com o catálogo oficial completo **Piper ONNX** (190+ pacotes gratuitos, incluindo **Faber**, **Cadu**, **Jeff**, **Edresson** e **Tugão**) e vozes **SAPI** do Windows.
3. Para encerrar o servidor em segundo plano, execute **`Parar_VoxStudio.cmd`** (ou `npm.cmd run app:stop`).

---

## Novidades da Versão 2.1.0

- **Exportação direta em MP3 (`@breezystack/lamejs` client-side):**
  - Escolha entre **96**, **128** e **192 kbps** no painel lateral e baixe em **MP3**, **WAV**, **SRT** e **WebVTT** (no Estúdio, Histórico e Leitor).
- **Tom (Pitch) e Velocidade universais em todos os provedores:**
  - Ajuste de **Velocidade (-50% a +100% / 0.5x a 2.0x)** e **Tom (-12 a +12 semitons)** via DSP **WSOLA** de alta precisão em Piper, Piper Navegador, Kokoro, SAPI e OpenAI-Compatível (e SSML nativo no Azure).
- **Aba Dicionário & Normalização Jurídica:**
  - Mais de **60 verbetes jurídicos brasileiros** pré-carregados (`STF`, `STJ`, `CPC`, `CF/88`, `REsp`, `RPV`, `PJe`, `CDA`, etc.).
  - Normalização automática de `Art. 5º`, `§ 2º`, `inciso IV`, valores em `R$` e percentuais (`%`) preservando tags `[pausa:...]`, com pré-visualização, teste de leitura e importar/exportar **JSON/CSV**.
- **Aba Leitor Contínuo com Retomada ("Continuar de onde parou"):**
  - Biblioteca local persistente (`IndexedDB`), leitura em blocos com destaque automático, prefetch dos próximos 2 blocos, marcadores, atalhos `-15s / +15s`, exportação MP3 completa e salvamento automático do bloco e segundo exatos onde você parou.
- **Aba Pacotes de Voz (190+ vozes gratuitas `rhasspy/piper-voices`):**
  - Baixe, gerencie ou remova pacotes individuais com barra de progresso ou instale todas as vozes portuguesas em 1 clique.
- **Azure BYOK Guia F0:**
  - Passo a passo integrado em **Provedores** para criar sua chave gratuita oficial Microsoft Azure Speech (**Plano F0 — 500 mil caracteres/mês**).
- **Runtime Kokoro ONNX 100% Local (`public/ort/`):**
  - Arquivos WASM/MJS servidos localmente com zero erros de CSP e catálogo alinhado às vozes suportadas pelo `kokoro-js`.

---

## Instalação Manual (Desenvolvedores)

```powershell
cd "c:\FOLDER APPS\voxstudio-local-v2"
npm.cmd install
npm.cmd run setup:piper:pt   # Instala piper-tts e todas as 5 vozes neurais PT-BR/PT-PT
npm.cmd run build
npm.cmd run app:start        # Inicia em segundo plano e abre o app em http://127.0.0.1:4178
```
