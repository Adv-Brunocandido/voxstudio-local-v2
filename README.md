# VoxStudio Local v2.2

Estúdio de síntese de voz neural privado, rápido e sem travamentos + **Leitor Contínuo** + **Dicionário de Pronúncia Jurídica**, disponível em **versão instalada no computador (Windows offline ultrarrápida)** e **versão Web no navegador (GitHub Pages)**.

---

## Versões Disponíveis (Histórico & Acesso)

| Versão | Modo | Destaques | Link |
| :--- | :--- | :--- | :--- |
| **v2.2.0 (Atual)** | Web Online + Instalador Local | Interface ampla e limpa, Web Worker para DSP/MP3 sem travamentos, daemon Piper quente em RAM, botões grandes com **Pausar / Parar**, importação universal (**PDF, DOCX, RTF, HTML, MD, TXT, SRT, VTT**) e instalador 1-clique | [Abrir Web](https://adv-brunocandido.github.io/voxstudio-local-v2/) · [Release v2.2.0](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.2.0) |
| **v2.1.0** | Web + Local | MP3 client-side, ajuste universal de tom/velocidade, Dicionário Jurídico e Leitor contínuo | [Tag v2.1.0](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.1.0) |
| **v2.0.0** | Web + Local | Adição de vozes PT-BR (**Faber, Cadu, Jeff, Edresson, Tugão**), Kokoro WebGPU e atalhos 1-clique | [Tag v2.0.0](https://github.com/Adv-Brunocandido/voxstudio-local-v2/releases/tag/v2.0.0) |
| **v1.0.0** | Repositório separado | Primeira edição clássica preservada intacta | [voxstudio-local v1.0](https://github.com/Adv-Brunocandido/voxstudio-local) |

---

## Instalação Local no Computador (Windows — Velocidade Máxima Offline)

1. Baixe e extraia **`VoxStudio-Local-v2.2.0-Windows.zip`** (na aba **Releases** do GitHub ou Google Drive).
2. Execute **`Instalar_VoxStudio_Local.cmd`** com duplo clique.
   - Instala dependências, compila a interface, baixa permanentemente o motor Piper e todas as 5 vozes neurais portuguesas (**Faber**, **Cadu**, **Jeff**, **Edresson**, **Tugão**) em `%APPDATA%\voxstudio-piper`, e cria o atalho **`VoxStudio Local`** na Área de Trabalho e Menu Iniciar.
3. Para abrir o estúdio, clique em **`VoxStudio Local`** ou **`Iniciar_VoxStudio.cmd`** (encerre com **`Parar_VoxStudio.cmd`**).

> No modo local instalado, um **daemon Python Piper em memória RAM** (`server/piper-worker.py`) mantém os modelos pré-carregados e sintetiza segmentos até **15x mais rápido** do que o navegador.

---

## Uso Online Direto no Navegador (GitHub Pages)

- Acesse: **https://adv-brunocandido.github.io/voxstudio-local-v2/**
- Funciona 100% no navegador com **Piper Navegador (Faber PT-BR, Edresson, Tugão em OPFS)**, **Web Speech**, **Kokoro-82M (Inglês)** e **Azure Speech F0 (Francisca e Antonio grátis — até 500 mil caracteres/mês)**.

---

## Recursos Principais (v2.2.0)

- **Interface Studio Editorial Ampla e Limpa:** botões grandes (`48px`), área de texto generosa, seletor único de motor no topo e controles diretos de **Pré-visualizar Áudio**, **Pausar / Retomar** e **Parar**.
- **Zero Travamentos:** processamento de **Tom (-12 a +12 st)**, **Velocidade (-50% a +100% / 0.5x a 2.0x)** e codificação **MP3 (96 / 128 / 192 kbps)** em **Web Worker** fora da thread da tela.
- **Importação Universal de Textos:** abra ou arraste **PDF**, **DOCX**, **RTF**, **HTML**, **TXT**, **Markdown**, **SRT**, **VTT**, **CSV**, **JSON** ou **XML** diretamente para o Estúdio ou para a Biblioteca do Leitor.
- **Dicionário de Pronúncia Jurídica:** 65+ siglas e expressões brasileiras pré-carregadas (`STF`, `CPC`, `CF/88`, `Art. 5º`, `§ 2º`, `inciso IV`, `R$`, `%`), personalizável por verbete e importável em JSON/CSV.
- **Leitor Contínuo com Retomada:** salva automaticamente o bloco e o segundo exatos em `IndexedDB`, oferecendo o botão **"Continuar de onde parou"** e exportação MP3 completa.
