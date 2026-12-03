export interface LexiconEntry {
  readonly id: string;
  readonly term: string;
  readonly replacement: string;
  readonly caseSensitive: boolean;
  readonly wholeWord: boolean;
  readonly enabled: boolean;
  readonly category?: string;
}

const LEXICON_STORAGE_KEY = 'voxstudio.lexicon.v1';
const PAUSE_SPLIT_RE = /(\[(?:pausa|pause|break)\s*:[^\]]+\])/gi;

function legalEntry(
  id: string,
  term: string,
  replacement: string,
  options?: { caseSensitive?: boolean; wholeWord?: boolean; category?: string }
): LexiconEntry {
  return {
    id,
    term,
    replacement,
    caseSensitive: options?.caseSensitive ?? false,
    wholeWord: options?.wholeWord ?? true,
    enabled: true,
    category: options?.category ?? 'Jurídico',
  };
}

export const DEFAULT_LEGAL_LEXICON: readonly LexiconEntry[] = [
  // Tribunais Superiores, Regionais e Estaduais
  legalEntry('leg-stf', 'STF', 'Supremo Tribunal Federal', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-stj', 'STJ', 'Superior Tribunal de Justiça', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tst', 'TST', 'Tribunal Superior do Trabalho', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tse', 'TSE', 'Tribunal Superior Eleitoral', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-stm', 'STM', 'Superior Tribunal Militar', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-cnj', 'CNJ', 'Conselho Nacional de Justiça', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-cnmp', 'CNMP', 'Conselho Nacional do Ministério Público', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-cjf', 'CJF', 'Conselho da Justiça Federal', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-csjt', 'CSJT', 'Conselho Superior da Justiça do Trabalho', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tcu', 'TCU', 'Tribunal de Contas da União', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tce', 'TCE', 'Tribunal de Contas do Estado', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tcm', 'TCM', 'Tribunal de Contas do Município', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjsp', 'TJSP', 'Tribunal de Justiça de São Paulo', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjmg', 'TJMG', 'Tribunal de Justiça de Minas Gerais', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjrj', 'TJRJ', 'Tribunal de Justiça do Rio de Janeiro', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjrs', 'TJRS', 'Tribunal de Justiça do Rio Grande do Sul', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjpr', 'TJPR', 'Tribunal de Justiça do Paraná', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjsc', 'TJSC', 'Tribunal de Justiça de Santa Catarina', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjba', 'TJBA', 'Tribunal de Justiça da Bahia', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjpe', 'TJPE', 'Tribunal de Justiça de Pernambuco', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjce', 'TJCE', 'Tribunal de Justiça do Ceará', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjgo', 'TJGO', 'Tribunal de Justiça de Goiás', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjdft', 'TJDFT', 'Tribunal de Justiça do Distrito Federal e dos Territórios', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjdf', 'TJDF', 'Tribunal de Justiça do Distrito Federal', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjes', 'TJES', 'Tribunal de Justiça do Espírito Santo', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjmt', 'TJMT', 'Tribunal de Justiça de Mato Grosso', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjms', 'TJMS', 'Tribunal de Justiça de Mato Grosso do Sul', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjpa', 'TJPA', 'Tribunal de Justiça do Pará', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjam', 'TJAM', 'Tribunal de Justiça do Amazonas', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjma', 'TJMA', 'Tribunal de Justiça do Maranhão', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjpb', 'TJPB', 'Tribunal de Justiça da Paraíba', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjrn', 'TJRN', 'Tribunal de Justiça do Rio Grande do Norte', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjal', 'TJAL', 'Tribunal de Justiça de Alagoas', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjse', 'TJSE', 'Tribunal de Justiça de Sergipe', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjpi', 'TJPI', 'Tribunal de Justiça do Piauí', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjto', 'TJTO', 'Tribunal de Justiça do Tocantins', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjro', 'TJRO', 'Tribunal de Justiça de Rondônia', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjac', 'TJAC', 'Tribunal de Justiça do Acre', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjap', 'TJAP', 'Tribunal de Justiça do Amapá', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjrr', 'TJRR', 'Tribunal de Justiça de Roraima', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trf1', 'TRF1', 'Tribunal Regional Federal da Primeira Região', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trf2', 'TRF2', 'Tribunal Regional Federal da Segunda Região', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trf3', 'TRF3', 'Tribunal Regional Federal da Terceira Região', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trf4', 'TRF4', 'Tribunal Regional Federal da Quarta Região', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trf5', 'TRF5', 'Tribunal Regional Federal da Quinta Região', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trf6', 'TRF6', 'Tribunal Regional Federal da Sexta Região', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trf', 'TRF', 'Tribunal Regional Federal', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trt', 'TRT', 'Tribunal Regional do Trabalho', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tre', 'TRE', 'Tribunal Regional Eleitoral', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tnu', 'TNU', 'Turma Nacional de Uniformização', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-jec', 'JEC', 'Juizado Especial Cível', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-jef', 'JEF', 'Juizado Especial Federal', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-jecrim', 'JECRIM', 'Juizado Especial Criminal', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-carf', 'CARF', 'Conselho Administrativo de Recursos Fiscais', { caseSensitive: true, category: 'Tribunais' }),

  // Códigos, Leis e Normas
  legalEntry('leg-cf88', 'CF/88', 'Constituição Federal de mil novecentos e oitenta e oito', { category: 'Códigos' }),
  legalEntry('leg-crfb', 'CRFB', 'Constituição da República Federativa do Brasil', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-adct', 'ADCT', 'Ato das Disposições Constitucionais Transitórias', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cpc2015', 'CPC/2015', 'Código de Processo Civil de dois mil e quinze', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cpc15', 'CPC/15', 'Código de Processo Civil de dois mil e quinze', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cpc73', 'CPC/73', 'Código de Processo Civil de mil novecentos e setenta e três', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cpc', 'CPC', 'Código de Processo Civil', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cpp', 'CPP', 'Código de Processo Penal', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cp', 'CP', 'Código Penal', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cpm', 'CPM', 'Código Penal Militar', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cppm', 'CPPM', 'Código de Processo Penal Militar', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cc2002', 'CC/2002', 'Código Civil de dois mil e dois', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cc', 'CC', 'Código Civil', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cdc', 'CDC', 'Código de Defesa do Consumidor', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-clt', 'CLT', 'Consolidação das Leis do Trabalho', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-ctn', 'CTN', 'Código Tributário Nacional', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-ctb', 'CTB', 'Código de Trânsito Brasileiro', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-ce', 'CE', 'Código Eleitoral', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-eca', 'ECA', 'Estatuto da Criança e do Adolescente', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-eoab', 'EOAB', 'Estatuto da Advocacia e da O A B', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lef', 'LEF', 'Lei de Execuções Fiscais', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lrf', 'LRF', 'Lei de Responsabilidade Fiscal', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lindb', 'LINDB', 'Lei de Introdução às Normas do Direito Brasileiro', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lgpd', 'LGPD', 'Lei Geral de Proteção de Dados', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lai', 'LAI', 'Lei de Acesso à Informação', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lia', 'LIA', 'Lei de Improbidade Administrativa', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lacp', 'LACP', 'Lei da Ação Civil Pública', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lms', 'LMS', 'Lei do Mandado de Segurança', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lep', 'LEP', 'Lei de Execução Penal', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-ldb', 'LDB', 'Lei de Diretrizes e Bases da Educação', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-loman', 'LOMAN', 'Lei Orgânica da Magistratura Nacional', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lre', 'LRE', 'Lei de Recuperação Judicial e Falências', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lpi', 'LPI', 'Lei da Propriedade Industrial', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-ristf', 'RISTF', 'Regimento Interno do Supremo Tribunal Federal', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-ristj', 'RISTJ', 'Regimento Interno do Superior Tribunal de Justiça', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lc', 'LC', 'Lei Complementar', { caseSensitive: true, category: 'Normas' }),
  legalEntry('leg-ec', 'EC', 'Emenda Constitucional', { caseSensitive: true, category: 'Normas' }),
  legalEntry('leg-mpv', 'MPv', 'Medida Provisória', { caseSensitive: true, category: 'Normas' }),
  legalEntry('leg-sv', 'SV', 'Súmula Vinculante', { caseSensitive: true, category: 'Normas' }),
  legalEntry('leg-oj', 'OJ', 'Orientação Jurisprudencial', { caseSensitive: true, category: 'Normas' }),
  legalEntry('leg-irdr', 'IRDR', 'Incidente de Resolução de Demandas Repetitivas', { caseSensitive: true, category: 'Normas' }),
  legalEntry('leg-iac', 'IAC', 'Incidente de Assunção de Competência', { caseSensitive: true, category: 'Normas' }),

  // Instituições, Conselhos e Órgãos
  legalEntry('leg-mp', 'MP', 'Ministério Público', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-mpf', 'MPF', 'Ministério Público Federal', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-mpe', 'MPE', 'Ministério Público Estadual', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-mpt', 'MPT', 'Ministério Público do Trabalho', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-mpm', 'MPM', 'Ministério Público Militar', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-dpu', 'DPU', 'Defensoria Pública da União', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-dpe', 'DPE', 'Defensoria Pública Estadual', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-agu', 'AGU', 'Advocacia-Geral da União', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pgfn', 'PGFN', 'Procuradoria-Geral da Fazenda Nacional', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pgr', 'PGR', 'Procuradoria-Geral da República', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pgm', 'PGM', 'Procuradoria-Geral do Município', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pge', 'PGE', 'Procuradoria-Geral do Estado', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-prf', 'PRF', 'Polícia Rodoviária Federal', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pf', 'PF', 'Polícia Federal', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pc', 'PC', 'Polícia Civil', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pm', 'PM', 'Polícia Militar', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-oab', 'OAB', 'O A B', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-fgv', 'FGV', 'Fundação Getulio Vargas', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-cade', 'CADE', 'Conselho Administrativo de Defesa Econômica', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-bacen', 'BACEN', 'Banco Central do Brasil', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-bcb', 'BCB', 'Banco Central do Brasil', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-cvm', 'CVM', 'Comissão de Valores Mobiliários', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-anatel', 'ANATEL', 'Agência Nacional de Telecomunicações', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-aneel', 'ANEEL', 'Agência Nacional de Energia Elétrica', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-anvisa', 'ANVISA', 'Agência Nacional de Vigilância Sanitária', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-ans', 'ANS', 'Agência Nacional de Saúde Suplementar', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-anac', 'ANAC', 'Agência Nacional de Aviação Civil', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-anp', 'ANP', 'Agência Nacional do Petróleo', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-ibama', 'IBAMA', 'Instituto Brasileiro do Meio Ambiente', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-inpi', 'INPI', 'Instituto Nacional da Propriedade Industrial', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-incra', 'INCRA', 'Instituto Nacional de Colonização e Reforma Agrária', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-cgu', 'CGU', 'Controladoria-Geral da União', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-coaf', 'COAF', 'Conselho de Controle de Atividades Financeiras', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-rfb', 'RFB', 'Receita Federal do Brasil', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-procon', 'PROCON', 'Procon', { caseSensitive: false, category: 'Instituições' }),
  legalEntry('leg-detran', 'DETRAN', 'Detran', { caseSensitive: false, category: 'Instituições' }),
  legalEntry('leg-anpd', 'ANPD', 'Autoridade Nacional de Proteção de Dados', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-sus', 'SUS', 'Sistema Único de Saúde', { caseSensitive: true, category: 'Instituições' }),

  // Sistemas Judiciais e Publicações
  legalEntry('leg-pje', 'PJe', 'Pê Jota É', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-eproc', 'eproc', 'e-proc', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-esaj', 'e-SAJ', 'e-Saj', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-projudi', 'PROJUDI', 'Projudi', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-seeu', 'SEEU', 'Sistema Eletrônico de Execução Unificado', { caseSensitive: true, category: 'Sistemas' }),
  legalEntry('leg-sisbajud', 'SISBAJUD', 'Sisbajud', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-bacenjud', 'BACENJUD', 'Bacenjud', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-renajud', 'RENAJUD', 'Renajud', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-infojud', 'INFOJUD', 'Infojud', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-sniper', 'SNIPER', 'Sniper', { caseSensitive: true, category: 'Sistemas' }),
  legalEntry('leg-serasajud', 'SERASAJUD', 'Serasajud', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-bnmp', 'BNMP', 'Banco Nacional de Mandados de Prisão', { caseSensitive: true, category: 'Sistemas' }),
  legalEntry('leg-djen', 'DJEN', 'Diário de Justiça Eletrônico Nacional', { caseSensitive: true, category: 'Sistemas' }),
  legalEntry('leg-dje', 'DJe', 'Diário de Justiça Eletrônico', { caseSensitive: true, category: 'Sistemas' }),
  legalEntry('leg-dou', 'DOU', 'Diário Oficial da União', { caseSensitive: true, category: 'Sistemas' }),
  legalEntry('leg-doe', 'DOE', 'Diário Oficial do Estado', { caseSensitive: true, category: 'Sistemas' }),

  // Ações, Incidentes e Recursos
  legalEntry('leg-adi', 'ADI', 'Ação Direta de Inconstitucionalidade', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-adc', 'ADC', 'Ação Declaratória de Constitucionalidade', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-ado', 'ADO', 'Ação Direta de Inconstitucionalidade por Omissão', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-adpf', 'ADPF', 'Arguição de Descumprimento de Preceito Fundamental', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-aresp', 'AREsp', 'Agravo em Recurso Especial', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-eresp', 'EREsp', 'Embargos de Divergência em Recurso Especial', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-resp', 'REsp', 'Recurso Especial', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-are', 'ARE', 'Agravo em Recurso Extraordinário', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-re', 'RE', 'Recurso Extraordinário', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-agint', 'AgInt', 'Agravo Interno', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-agrg', 'AgRg', 'Agravo Regimental', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-edcl', 'EDcl', 'Embargos de Declaração', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-ediv', 'EDiv', 'Embargos de Divergência', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-ed', 'ED', 'Embargos de Declaração', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-ai', 'AI', 'Agravo de Instrumento', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-apciv', 'ApCiv', 'Apelação Cível', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-apcrim', 'ApCrim', 'Apelação Criminal', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-rse', 'RSE', 'Recurso em Sentido Estrito', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-ro', 'RO', 'Recurso Ordinário', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-rms', 'RMS', 'Recurso em Mandado de Segurança', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-rhc', 'RHC', 'Recurso em Habeas Corpus', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-hc', 'HC', 'Habeas Corpus', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-hd', 'HD', 'Habeas Data', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-ms', 'MS', 'Mandado de Segurança', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-mi', 'MI', 'Mandado de Injunção', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-acp', 'ACP', 'Ação Civil Pública', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-ap', 'AP', 'Ação Popular', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-rcl', 'Rcl', 'Reclamação', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-sl', 'SL', 'Suspensão de Liminar', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-ss', 'SS', 'Suspensão de Segurança', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-sta', 'STA', 'Suspensão de Tutela Antecipada', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-rr', 'RR', 'Recurso de Revista', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-airr', 'AIRR', 'Agravo de Instrumento em Recurso de Revista', { caseSensitive: true, category: 'Ações & Recursos' }),

  // Tributário, Previdenciário, Trabalhista & Financeiro
  legalEntry('leg-rpv', 'RPV', 'Requisição de Pequeno Valor', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-cda', 'CDA', 'Certidão de Dívida Ativa', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-iptu', 'IPTU', 'I P T U', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-ipva', 'IPVA', 'I P V A', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-icms', 'ICMS', 'I C M S', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-issqn', 'ISSQN', 'Imposto Sobre Serviços de Qualquer Natureza', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-iss', 'ISS', 'I S S', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-itbi', 'ITBI', 'I T B I', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-itcmd', 'ITCMD', 'I T C M D', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-itcd', 'ITCD', 'I T C D', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-ipi', 'IPI', 'I P I', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-iof', 'IOF', 'I O F', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-itr', 'ITR', 'I T R', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-irpf', 'IRPF', 'Imposto de Renda Pessoa Física', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-irpj', 'IRPJ', 'Imposto de Renda Pessoa Jurídica', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-csll', 'CSLL', 'Contribuição Social sobre o Lucro Líquido', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-pis', 'PIS', 'P I S', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-cofins', 'COFINS', 'Cofins', { caseSensitive: false, category: 'Financeiro/Tributário' }),
  legalEntry('leg-pasep', 'PASEP', 'Pasep', { caseSensitive: false, category: 'Financeiro/Tributário' }),
  legalEntry('leg-cide', 'CIDE', 'Cide', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-ibs', 'IBS', 'Imposto sobre Bens e Serviços', { caseSensitive: true, category: 'Reforma Tributária' }),
  legalEntry('leg-cbs', 'CBS', 'Contribuição sobre Bens e Serviços', { caseSensitive: true, category: 'Reforma Tributária' }),
  legalEntry('leg-is', 'IS', 'Imposto Seletivo', { caseSensitive: true, category: 'Reforma Tributária' }),
  legalEntry('leg-inss', 'INSS', 'I N S S', { caseSensitive: true, category: 'Previdenciário' }),
  legalEntry('leg-rgps', 'RGPS', 'Regime Geral de Previdência Social', { caseSensitive: true, category: 'Previdenciário' }),
  legalEntry('leg-rpps', 'RPPS', 'Regime Próprio de Previdência Social', { caseSensitive: true, category: 'Previdenciário' }),
  legalEntry('leg-bpc', 'BPC', 'Benefício de Prestação Continuada', { caseSensitive: true, category: 'Previdenciário' }),
  legalEntry('leg-loas', 'LOAS', 'Lei Orgânica da Assistência Social', { caseSensitive: true, category: 'Previdenciário' }),
  legalEntry('leg-fgts', 'FGTS', 'F G T S', { caseSensitive: true, category: 'Trabalhista' }),
  legalEntry('leg-ctps', 'CTPS', 'Carteira de Trabalho e Previdência Social', { caseSensitive: true, category: 'Trabalhista' }),
  legalEntry('leg-cipa', 'CIPA', 'Comissão Interna de Prevenção de Acidentes', { caseSensitive: true, category: 'Trabalhista' }),
  legalEntry('leg-epi', 'EPI', 'Equipamento de Proteção Individual', { caseSensitive: true, category: 'Trabalhista' }),
  legalEntry('leg-cat', 'CAT', 'Comunicação de Acidente de Trabalho', { caseSensitive: true, category: 'Trabalhista' }),
  legalEntry('leg-ppp', 'PPP', 'Perfil Profissiográfico Previdenciário', { caseSensitive: true, category: 'Previdenciário' }),
  legalEntry('leg-selic', 'SELIC', 'Selic', { caseSensitive: false, category: 'Financeiro/Tributário' }),
  legalEntry('leg-ipca', 'IPCA', 'I P C A', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-igpm', 'IGP-M', 'I G P M', { caseSensitive: false, category: 'Financeiro/Tributário' }),
  legalEntry('leg-inpc', 'INPC', 'I N P C', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-ufir', 'UFIR', 'Ufir', { caseSensitive: false, category: 'Financeiro/Tributário' }),
  legalEntry('leg-darf', 'DARF', 'Darf', { caseSensitive: false, category: 'Financeiro/Tributário' }),
  legalEntry('leg-gps', 'GPS', 'Guia da Previdência Social', { caseSensitive: true, category: 'Previdenciário' }),
  legalEntry('leg-das', 'DAS', 'Documento de Arrecadação do Simples Nacional', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-mei', 'MEI', 'Microempreendedor Individual', { caseSensitive: true, category: 'Empresarial' }),
  legalEntry('leg-epp', 'EPP', 'Empresa de Pequeno Porte', { caseSensitive: true, category: 'Empresarial' }),
  legalEntry('leg-ltda', 'Ltda.', 'Limitada', { caseSensitive: false, category: 'Empresarial' }),
  legalEntry('leg-ltda2', 'LTDA', 'Limitada', { caseSensitive: true, category: 'Empresarial' }),
  legalEntry('leg-sa', 'S/A', 'Sociedade Anônima', { caseSensitive: true, category: 'Empresarial' }),
  legalEntry('leg-nfe', 'NF-e', 'Nota Fiscal Eletrônica', { caseSensitive: false, category: 'Financeiro/Tributário' }),
  legalEntry('leg-nfse', 'NFS-e', 'Nota Fiscal de Serviços Eletrônica', { caseSensitive: false, category: 'Financeiro/Tributário' }),
  legalEntry('leg-sped', 'SPED', 'Sistema Público de Escrituração Digital', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-dctf', 'DCTF', 'Declaração de Débitos e Créditos Tributários Federais', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-pix', 'PIX', 'Pix', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-ted', 'TED', 'T E D', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-doc', 'DOC', 'D O C', { caseSensitive: true, category: 'Financeiro/Tributário' }),

  // Documentos, Siglas Civis & Expressões Frequentes
  legalEntry('leg-cpf', 'CPF', 'C P F', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-cnpj', 'CNPJ', 'C N P J', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-rg', 'RG', 'R G', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-cnh', 'CNH', 'C N H', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-cei', 'CEI', 'C E I', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-nis', 'NIS', 'N I S', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-nit', 'NIT', 'N I T', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-crm', 'CRM', 'C R M', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-crea', 'CREA', 'Crea', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-crc', 'CRC', 'C R C', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-cep', 'CEP', 'C E P', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-bo', 'BO', 'Boletim de Ocorrência', { caseSensitive: true, category: 'Documentos' }),
  legalEntry('leg-ip', 'IP', 'Inquérito Policial', { caseSensitive: true, category: 'Penal' }),
  legalEntry('leg-tco', 'TCO', 'Termo Circunstanciado de Ocorrência', { caseSensitive: true, category: 'Penal' }),
  legalEntry('leg-anpp', 'ANPP', 'Acordo de Não Persecução Penal', { caseSensitive: true, category: 'Penal' }),
  legalEntry('leg-sursis', 'sursis', 'sursis', { caseSensitive: false, category: 'Penal' }),

  // Abreviações Forenses, Tratamento & Cotidiano
  legalEntry('leg-arts', 'arts.', 'artigos', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-art', 'art.', 'artigo', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-inc', 'inc.', 'inciso', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-incs', 'incs.', 'incisos', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-al', 'al.', 'alínea', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-fls', 'fls.', 'folhas', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-fl', 'fl.', 'folha', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-pags', 'págs.', 'páginas', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-pag', 'pág.', 'página', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-pp', 'pp.', 'páginas', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-num', 'nº', 'número', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-vol', 'vol.', 'volume', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-cap', 'cap.', 'capítulo', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-tit', 'tít.', 'título', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-obs', 'obs.', 'observação', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-ex', 'ex.', 'exemplo', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-etc', 'etc.', 'etcétera', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-cf', 'cf.', 'conforme', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-cc-comb', 'c/c', 'combinado com', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-dr', 'Dr.', 'Doutor', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-dra', 'Dra.', 'Doutora', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-drs', 'Drs.', 'Doutores', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-dras', 'Dras.', 'Doutoras', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-sr', 'Sr.', 'Senhor', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-sra', 'Sra.', 'Senhora', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-srta', 'Srta.', 'Senhorita', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-prof', 'Prof.', 'Professor', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-profa', 'Profa.', 'Professora', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-exmo', 'Exmo.', 'Excelentíssimo', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-exma', 'Exma.', 'Excelentíssima', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-ilmo', 'Ilmo.', 'Ilustríssimo', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-ilma', 'Ilma.', 'Ilustríssima', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-mm', 'MM.', 'Meritíssimo', { caseSensitive: true, category: 'Tratamento' }),
  legalEntry('leg-vexa', 'V. Exa.', 'Vossa Excelência', { caseSensitive: false, category: 'Tratamento' }),
  legalEntry('leg-des', 'Des.', 'Desembargador', { caseSensitive: true, category: 'Tratamento' }),
  legalEntry('leg-min', 'Min.', 'Ministro', { caseSensitive: true, category: 'Tratamento' }),
  legalEntry('leg-rel', 'Rel.', 'Relator', { caseSensitive: true, category: 'Tratamento' }),
  legalEntry('leg-adv', 'Adv.', 'Advogado', { caseSensitive: true, category: 'Tratamento' }),
  legalEntry('leg-proc', 'Proc.', 'Procurador', { caseSensitive: true, category: 'Tratamento' }),
  legalEntry('leg-av', 'Av.', 'Avenida', { caseSensitive: true, category: 'Endereços & Unidades' }),
  legalEntry('leg-rod', 'Rod.', 'Rodovia', { caseSensitive: true, category: 'Endereços & Unidades' }),
  legalEntry('leg-km', 'km', 'quilômetros', { caseSensitive: false, category: 'Endereços & Unidades' }),
  legalEntry('leg-kg', 'kg', 'quilogramas', { caseSensitive: false, category: 'Endereços & Unidades' }),
  legalEntry('leg-m2', 'm²', 'metros quadrados', { caseSensitive: false, wholeWord: false, category: 'Endereços & Unidades' }),
  legalEntry('leg-m3', 'm³', 'metros cúbicos', { caseSensitive: false, wholeWord: false, category: 'Endereços & Unidades' }),
  legalEntry('leg-ia', 'IA', 'Inteligência Artificial', { caseSensitive: true, category: 'Tecnologia' }),
  legalEntry('leg-pdf', 'PDF', 'P D F', { caseSensitive: true, category: 'Tecnologia' }),
  legalEntry('leg-url', 'URL', 'U R L', { caseSensitive: true, category: 'Tecnologia' }),
  legalEntry('leg-api', 'API', 'A P I', { caseSensitive: true, category: 'Tecnologia' }),
  legalEntry('leg-sms', 'SMS', 'S M S', { caseSensitive: true, category: 'Tecnologia' }),
  legalEntry('leg-wa', 'WhatsApp', 'Uáts-Áp', { caseSensitive: false, category: 'Tecnologia' }),
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildEntryRegex(entry: LexiconEntry): RegExp {
  const escaped = escapeRegex(entry.term.trim());
  const flags = entry.caseSensitive ? 'gu' : 'giu';
  if (entry.wholeWord) {
    return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, flags);
  }
  return new RegExp(escaped, flags);
}

/**
 * Applies enabled lexicon substitutions across speech text while leaving
 * `[pausa:...]` tags intact. Longer terms match before shorter terms.
 */
export function applyLexicon(text: string, entries: readonly LexiconEntry[]): string {
  if (!text.trim() || entries.length === 0) {
    return text;
  }

  const active = entries
    .filter((e) => e.enabled && e.term.trim().length > 0 && e.replacement.trim().length > 0)
    .slice()
    .sort((a, b) => b.term.length - a.term.length)
    .map((entry) => ({
      regex: buildEntryRegex(entry),
      replacement: entry.replacement,
    }));

  if (active.length === 0) {
    return text;
  }

  const parts = text.split(PAUSE_SPLIT_RE);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      let current = part;
      for (const rule of active) {
        current = current.replace(rule.regex, () => rule.replacement);
      }
      return current;
    })
    .join('');
}

/** Deterministic lightweight hash of active lexicon entries for Reader audio cache keys. */
export function hashLexicon(entries: readonly LexiconEntry[], legalNormalize: boolean): string {
  const serialized =
    `${legalNormalize ? 'L1' : 'L0'}|` +
    entries
      .filter((e) => e.enabled)
      .map((e) => `${e.term}=${e.replacement}:${e.caseSensitive ? 1 : 0}:${e.wholeWord ? 1 : 0}`)
      .join(';');

  let hash = 2166136261;
  for (let i = 0; i < serialized.length; i += 1) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

/** Merges missing default entries into user-saved lexicon without overwriting user edits. */
export function mergeDefaultLexicon(saved: readonly LexiconEntry[]): LexiconEntry[] {
  const seenIds = new Set(saved.map((e) => e.id));
  const seenTerms = new Set(saved.map((e) => `${e.term.toLowerCase()}::${e.caseSensitive ? 1 : 0}`));
  const merged = [...saved];

  for (const def of DEFAULT_LEGAL_LEXICON) {
    const key = `${def.term.toLowerCase()}::${def.caseSensitive ? 1 : 0}`;
    if (!seenIds.has(def.id) && !seenTerms.has(key)) {
      merged.push(def);
    }
  }
  return merged;
}

export function loadLexicon(): LexiconEntry[] {
  try {
    const raw = window.localStorage.getItem(LEXICON_STORAGE_KEY);
    if (!raw) return [...DEFAULT_LEGAL_LEXICON];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_LEGAL_LEXICON];
    const valid: LexiconEntry[] = [];
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue;
      const rec = item as Record<string, unknown>;
      const term = typeof rec['term'] === 'string' ? rec['term'] : '';
      const replacement = typeof rec['replacement'] === 'string' ? rec['replacement'] : '';
      if (!term || !replacement) continue;
      valid.push({
        id: typeof rec['id'] === 'string' ? rec['id'] : `lex-${valid.length}-${Date.now()}`,
        term,
        replacement,
        caseSensitive: typeof rec['caseSensitive'] === 'boolean' ? rec['caseSensitive'] : false,
        wholeWord: typeof rec['wholeWord'] === 'boolean' ? rec['wholeWord'] : true,
        enabled: typeof rec['enabled'] === 'boolean' ? rec['enabled'] : true,
        ...(typeof rec['category'] === 'string' ? { category: rec['category'] } : {}),
      });
    }
    return mergeDefaultLexicon(valid);
  } catch {
    return [...DEFAULT_LEGAL_LEXICON];
  }
}

export function saveLexicon(entries: readonly LexiconEntry[]): void {
  try {
    window.localStorage.setItem(LEXICON_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function exportLexiconJson(entries: readonly LexiconEntry[]): string {
  return JSON.stringify(entries, null, 2);
}

export function exportLexiconCsv(entries: readonly LexiconEntry[]): string {
  const esc = (v: string): string => `"${v.replaceAll('"', '""')}"`;
  const lines = ['term,replacement,caseSensitive,wholeWord,enabled,category'];
  for (const e of entries) {
    lines.push(
      [
        esc(e.term),
        esc(e.replacement),
        String(e.caseSensitive),
        String(e.wholeWord),
        String(e.enabled),
        esc(e.category ?? 'Personalizado'),
      ].join(',')
    );
  }
  return lines.join('\n');
}

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] ?? '';
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === ';') {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

export function parseImportedLexicon(rawText: string): LexiconEntry[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed: unknown = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const entries: LexiconEntry[] = [];
    for (const item of arr) {
      if (typeof item !== 'object' || item === null) continue;
      const rec = item as Record<string, unknown>;
      const term = typeof rec['term'] === 'string' ? rec['term'].trim() : '';
      const replacement = typeof rec['replacement'] === 'string' ? rec['replacement'].trim() : '';
      if (!term || !replacement) continue;
      entries.push({
        id: typeof rec['id'] === 'string' && rec['id'] ? rec['id'] : `imp-${Date.now()}-${entries.length}`,
        term,
        replacement,
        caseSensitive: typeof rec['caseSensitive'] === 'boolean' ? rec['caseSensitive'] : false,
        wholeWord: typeof rec['wholeWord'] === 'boolean' ? rec['wholeWord'] : true,
        enabled: typeof rec['enabled'] === 'boolean' ? rec['enabled'] : true,
        category: typeof rec['category'] === 'string' ? rec['category'] : 'Importado',
      });
    }
    return entries;
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const out: LexiconEntry[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const cols = parseCsvRow(lines[i] ?? '');
    if (i === 0 && cols[0]?.toLowerCase() === 'term') continue;
    const term = cols[0]?.trim() ?? '';
    const replacement = cols[1]?.trim() ?? '';
    if (!term || !replacement) continue;
    out.push({
      id: `csv-${Date.now()}-${out.length}`,
      term,
      replacement,
      caseSensitive: cols[2]?.toLowerCase() === 'true',
      wholeWord: cols[3]?.toLowerCase() !== 'false',
      enabled: cols[4]?.toLowerCase() !== 'false',
      category: cols[5]?.trim() || 'Importado',
    });
  }
  return out;
}
