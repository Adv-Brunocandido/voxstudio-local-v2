# VoxStudio Local v2.5

Estúdio neural e **Leitor Player Multiarquivo** otimizado para **smartphone (iPhone Safari / Android)** e computador: layout mobile sem cortes com barra retrátil de voz ativa, motor WASM/ONNX persistente (40× mais ágil na fonemização e sem vazamento de memória), áudio nativo seguro no iPhone, pronúncia PT-BR corrigida (sem troca R→L), alto contraste no tema claro/escuro, ajuste de **Tom e Velocidade ao vivo sem reiniciar**, **lembrete de retomada por página e capítulo**, **upload de pacotes de voz personalizados (.onnx + .onnx.json)**, **streaming de MP3 para áudios longos**, **7 vozes neurais gratuitas em Português** e **Dicionário Jurídico com 220+ siglas**.

---

## Versões Disponíveis (Acesso Múltiplo)

| Versão | Modo | Destaques | Link |
| :--- | :--- | :--- | :--- |
| **v2.5.0 (Atual)** | Web/Mobile PWA + Local | **Layout smartphone sem cortes** (`375px–430px`) com barra retrátil de voz ativa, **fonemizador WASM persistente** (10ms vs 400ms, zero memory leak), download streaming direto para OPFS, limite de 1 sessão ONNX em celulares (evita OOM/crash), **correção de áudio no iPhone Safari** (caminho nativo quando Tom = 0 st) e decodificador WAV puro em JS | [Abrir Web](https://adv-brunocandido.github.io/voxstudio-local-v2/) · [Release v2.5.0](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.5.0) |
| **v2.4.2** | Web/Mobile PWA + Local | Correção da pronúncia PT-BR (`r -> ɾ`, sem "Cebolinha") no Piper Navegador e janelas do tema claro em azul-ardósia distinto do escuro | [Release v2.4.2](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.4.2) |
| **v2.4.0** | Web/Mobile PWA + Local | Player Móvel Multiarquivo com Página/Capítulo, Lembrete de retomada, upload `.onnx + .onnx.json` e MP3 streaming incremental | [Release v2.4.0](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.4.0) |
| **v2.3.0** | Web + Local | Acessibilidade (`A / A+ / A++`), Tom e Velocidade ao vivo sem reiniciar, Dii High PT-BR, 7 vozes PT | [Release v2.3.0](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.3.0) |
| **v2.2.0** | Web + Local | Web Worker DSP/MP3, daemon Piper Python em RAM, Pausar/Parar e importação PDF/DOCX/RTF | [Release v2.2.0](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.2.0) |
| **v2.1.0** | Web + Local | Exportação MP3, Dicionário Jurídico e Leitor contínuo com retomada | [Tag v2.1.0](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.1.0) |
| **v2.0.0** | Web + Local | Primeiras 5 vozes Piper PT + Kokoro WebGPU | [Tag v2.0.0](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.0.0) |
| **v1.0.0** | Repositório separado | Edição clássica preservada intacta | [voxstudio-local v1.0](https://github.com/Adv-Brunocandido/voxstudio-local) |

---

## Instalação Local no Computador (Windows — Offline Completo com 7 Vozes PT)

1. Baixe e extraia **`VoxStudio-Local-v2.5.0-Windows.zip`** na aba **Releases** do GitHub ou Google Drive.
2. Execute **`Instalar_VoxStudio_Local.cmd`** com duplo clique.
   - Compila o app, instala o motor Piper e baixa **permanentemente** no computador as **7 vozes neurais portuguesas gratuitas**:
     - **`[Feminina] Dii — Natural Alta Qualidade (PT-BR)`**
     - **`[Masculina] Faber — Natural (PT-BR)`**
     - **`[Masculina] Miro — Alta Qualidade (PT-BR)`**
     - **`[Masculina] Cadu — Natural (PT-BR)`**
     - **`[Masculina] Jeff — Natural (PT-BR)`**
     - **`[Masculina] Edresson — Ultra-Rápida (PT-BR)`**
     - **`[Masculina] Tugão — Portugal (PT-PT)`**
   - Cria atalho **`VoxStudio Local`** na Área de Trabalho e Menu Iniciar.
3. Clique em **`VoxStudio Local`** ou **`Iniciar_VoxStudio.cmd`** para abrir (e **`Parar_VoxStudio.cmd`** para encerrar).

---

## Sobre Microsoft Francisca, Antonio e Vozes SAPI5 Locais

- **Azure Speech F0 (Gratuito oficial):** fornece **Francisca**, **Antonio**, **Thalita**, **Raquel** e **Duarte** gratuitamente (até 500 mil caracteres/mês) configurando sua chave em **Chaves / API**.
- **SAPI Windows Local:** caso tenha vozes instaladas no sistema Windows (como vozes SAPI5 da Microsoft ou pacotes SAPI5 instalados localmente), elas aparecem automaticamente no provedor **SAPI Windows (Local)**.

---

## Uso Online no Navegador

- **Link direto:** https://adv-brunocandido.github.io/voxstudio-local-v2/
- Executa as **7 vozes neurais PT-BR/PT-PT** diretamente no navegador com sessão ONNX em RAM e cache persistente OPFS.
