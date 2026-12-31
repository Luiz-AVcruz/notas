// Desenhados na mesma grade e com a mesma espessura, para a barra parecer uma coisa só.
import { chaveDe, t } from "./idiomas";
const traco = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;
const FORMAS: Record<string, React.ReactNode> = {
  escrever: (
    <path d="M8 4h2.2M13.800 4H16M12 5.500v13M8 20h2.200M13.800 20H16M10.200 4c1 0 1.800.500 1.800 1.500 0-1 .800-1.500 1.800-1.500M10.200 20c1 0 1.800-.500 1.800-1.500 0 1 .800 1.500 1.800 1.500" />
  ),
  caneta: (
    <path d="M4.500 19.500l1-4L15.800 5.200a1.900 1.900 0 012.700 0l.300.300a1.900 1.900 0 010 2.700L8.500 18.500l-4 1zM14 7l3 3" />
  ),
  marca: (
    <>
      <path d="M9 15.500L6.500 13l8-8.500 5 5-8.500 8L9 15.500zM6.500 13L5 17.500l1.500 1.500L11 17.500" />
      <path d="M4 21.500h9" strokeWidth="2.400" opacity=".55" />
    </>
  ),
  linha: <path d="M5 19L19 5" />,
  seta: <path d="M5 19L19 5M11.500 5H19v7.500" />,
  retangulo: <rect x="4.500" y="6" width="15" height="12" rx="2.500" />,
  elipse: <ellipse cx="12" cy="12" rx="8" ry="6.500" />,
  texto: <path d="M5.500 7V5h13v2M12 5v14M9.500 19h5" />,
  borracha: (
    <path d="M9 19.500l-4.800-4.800a1.500 1.500 0 010-2.100l7.900-7.900a1.500 1.500 0 012.100 0l5.100 5.100a1.500 1.500 0 010 2.100l-7.600 7.600H9zM8 8.900l7.200 7.200M11.500 19.500H20" />
  ),
  tocar: <path d="M8 5.500v13l10.500-6.500L8 5.500z" fill="currentColor" />,
  pausar: <path d="M8.500 6v12M15.500 6v12" strokeWidth="3" />,
  parar: (
    <rect x="7" y="7" width="10" height="10" rx="1.500" fill="currentColor" />
  ),
  gravar: (
    <circle cx="12" cy="12" r="5.500" fill="currentColor" stroke="none" />
  ),
  arquivo: <path d="M12 5v14M5 12h14" />,
  ligar: (
    <path d="M10 14a4 4 0 005.700 0l3-3A4 4 0 0013 5.300l-1.200 1.200M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1.200-1.200" />
  ),
  lista: <path d="M4 6h16M4 12h10M4 18h13" />,
  buscar: (
    <>
      <circle cx="10.500" cy="10.500" r="5.500" />
      <path d="M15 15l5 5" />
    </>
  ),
  fechar: <path d="M6 6l12 12M18 6L6 18" />,
  lado: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M13 5v14" />
    </>
  ),
  claro: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400" />
    </>
  ),
  escuro: <path d="M19.500 14.500A8 8 0 019.500 4.500a8 8 0 1010 10z" />,
  plugue: (
    <path d="M9 3.500v4M15 3.500v4M6.500 7.500h11v3.500a5.500 5.500 0 01-11 0zM12 16.500v4" />
  ),
  desfazer: <path d="M8.500 5L4.500 9l4 4M4.500 9H14a5 5 0 010 10h-3" />,
  refazer: <path d="M15.500 5l4 4-4 4M19.500 9H10a5 5 0 000 10h3" />,
  trocar: (
    <path d="M4 8h13M13.500 4.500L17 8l-3.500 3.500M20 16H7M10.500 12.500L7 16l3.500 3.500" />
  ),
  ajuda: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M9.600 9.600a2.500 2.500 0 114 2c-.900.600-1.600 1.100-1.600 2.200M12 16.500v.01" />
    </>
  ),
  voltar: <path d="M14.500 5.500L8 12l6.500 6.500" />,
  avancar: <path d="M9.500 5.500L16 12l-6.500 6.500" />,
  marcadores: (
    <>
      <path d="M9.500 6.500H20M9.500 12H20M9.500 17.500H20" />
      <path d="M5 6.500v.01M5 12v.01M5 17.500v.01" strokeWidth="2.800" />
    </>
  ),
  numeros: (
    <path d="M10.500 6.500H20M10.500 12H20M10.500 17.500H20M4 5l1.500-.800V9M4 14.500c.300-1.200 2.600-1.200 2.600.200 0 1.100-2.600 2-2.600 3.500h2.800" />
  ),
  tarefa: (
    <>
      <rect x="4.500" y="4.500" width="15" height="15" rx="3" />
      <path d="M8.500 12.200l2.500 2.500 4.800-5.200" />
    </>
  ),
  citacao: <path d="M5 5v14M10 7.500h9.500M10 12h9.500M10 16.500h6" />,
  mais: <path d="M6 12v.01M12 12v.01M18 12v.01" strokeWidth="2.600" />,
  inicio: (
    <path d="M4.500 11L12 4.500 19.500 11M6.500 9.500V19h11V9.500M10 19v-5h4v5" />
  ),
  pasta: (
    <path
      d="M3.500 7a1.500 1.500 0 011.500-1.500h4.200l2 2.300H19A1.500 1.500 0 0120.500 9.300V17a1.500 1.500 0 01-1.500 1.500H5A1.500 1.500 0 013.500 17V7z"
      fill="currentColor"
      fillOpacity=".28"
    />
  ),
  pastaCheia: (
    <g className="pasta-cheia">
      <path d="M3 6.600A1.600 1.600 0 014.600 5h4.500a1.600 1.600 0 011.100.450L11.800 7H19.400A1.600 1.600 0 0121 8.600V9H3z" />
      <path d="M3 10h18v7.400a1.600 1.600 0 01-1.600 1.600H4.600A1.600 1.600 0 013 17.400z" />
    </g>
  ),
  nota: (
    <path d="M6.500 4h7.500l4 4v12h-11.500V4zM13.800 4.200V8.200H18M9.500 12.500h5.500M9.500 15.800h3.500" />
  ),
  pdf: (
    <path d="M6.500 4h7.500l4 4v12h-11.500V4zM13.800 4.200V8.200H18M9.300 17.200v-4.700h1.700a1.450 1.450 0 010 2.900H9.300" />
  ),
  notaNova: (
    <path d="M12.500 5H6.500A1.500 1.500 0 005 6.500v11A1.500 1.500 0 006.500 19h11a1.500 1.500 0 001.500-1.500v-6M10 14l.600-2.700 7.300-7.300a1.450 1.450 0 012.050 2.050L12.700 13.400 10 14z" />
  ),
  onda: (
    <path
      d="M4 10.500v3M7.200 7.500v9M10.400 4.500v15M13.600 8.500v7M16.800 6v12M20 10v4"
      strokeWidth="1.900"
    />
  ),
  video: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M10.300 9.200v5.600l4.700-2.800z" />
    </>
  ),
  volume: (
    <path d="M4.500 10v4h3l4.500 3.800V6.200L7.500 10zM15 9.300a4 4 0 0 1 0 5.400M17.500 6.800a7.500 7.500 0 0 1 0 10.400" />
  ),
  mudo: (
    <path d="M4.500 10v4h3l4.500 3.800V6.200L7.500 10zM15.500 9.700l4.600 4.600M20.100 9.700l-4.600 4.600" />
  ),
  legenda: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M7.500 15.500h4M14 15.500h2.500M7.500 12.300h2.500M12.500 12.300h4" />
    </>
  ),
  quadro: (
    <>
      <rect x="3.500" y="4.500" width="7.500" height="6" rx="1.300" />
      <rect x="13" y="13.500" width="7.500" height="6" rx="1.300" />
      <path d="M7.300 10.500v4.200a1.800 1.800 0 001.800 1.800H13" />
    </>
  ),
  imagem: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M4.500 16.500l4.500-4.500 3.500 3.500 2.500-2.500 4.500 4.500" />
      <path d="M15.300 9v.01" strokeWidth="2.600" />
    </>
  ),
  barraLateral: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M9.500 5v14M6.300 8.500h.900M6.300 11.500h.900" />
    </>
  ),
  painelDireito: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M14.500 5v14M16.800 8.500h.900M16.800 11.500h.900" />
    </>
  ),
  teclado: (
    <>
      <rect x="3" y="6.500" width="18" height="11" rx="2" />
      <path
        d="M6.500 10v.01M9.500 10v.01M12.500 10v.01M15.500 10v.01M17.700 10v.01M8.500 14h7"
        strokeWidth="1.900"
      />
    </>
  ),
  aba: (
    <path d="M4 18.500V7A1.500 1.500 0 015.500 5.500h5V9H20v9.500H4zM10.500 9L20 9" />
  ),
  olhoFechado: (
    <path d="M4 9.500c1.500 2.700 4.400 4.700 8 4.700s6.500-2 8-4.700M12 14.200v3.300M6.700 12.700l-1.900 2.500M17.300 12.700l1.900 2.500" />
  ),
  olho: (
    <>
      <path d="M3 12s3.300-5.800 9-5.800S21 12 21 12s-3.300 5.800-9 5.800S3 12 3 12z" />
      <circle cx="12" cy="12" r="2.500" />
    </>
  ),
  mover: (
    <path d="M4 17.500V7A1.500 1.500 0 015.500 5.500H9l2 2.300h7.500A1.500 1.500 0 0120 9.300v8.200A1.500 1.500 0 0118.500 19h-13A1.500 1.500 0 014 17.500zM9.500 13.400h5M12.300 11l2.400 2.400-2.400 2.400" />
  ),
  lixeira: (
    <path d="M5 7h14M10 7V4.800h4V7M7 7l.800 12.200h8.400L17 7M10.400 10.500v5.500M13.600 10.500v5.500" />
  ),
  copiar: (
    <>
      <rect x="8.500" y="8.500" width="11" height="11" rx="1.800" />
      <path d="M15.500 8.500V6.300a1.800 1.800 0 00-1.800-1.800H6.300a1.800 1.800 0 00-1.800 1.800v7.400a1.800 1.800 0 001.800 1.800h2.200" />
    </>
  ),
  colar: (
    <>
      <path d="M8.500 6H6.800A1.300 1.300 0 005.500 7.300v11.400A1.300 1.300 0 006.800 20h10.400a1.300 1.300 0 001.300-1.300V7.300A1.300 1.300 0 0017.200 6h-1.700" />
      <rect x="8.500" y="4" width="7" height="4" rx="1" />
    </>
  ),
  recortar: (
    <>
      <circle cx="7" cy="17" r="2.500" />
      <circle cx="17" cy="17" r="2.500" />
      <path d="M8.400 15L16 4.500M15.600 15L8 4.500" />
    </>
  ),
  colunas: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M12 5v14" />
    </>
  ),
  recolher: <path d="M5 7.500l3 3 3-3M14 9h6M5 15h15M5 18.500h10" />,
  extrair: (
    <path d="M11 5H6.500A1.500 1.500 0 005 6.500v11A1.500 1.500 0 006.500 19h11a1.500 1.500 0 001.500-1.500V13M14 5h5v5M19 5l-8 8" />
  ),
  codigo: (
    <path d="M8.500 7.500L4 12l4.500 4.500M15.500 7.500L20 12l-4.500 4.500" />
  ),
  divisoria: <path d="M4 12h16M8 7h8M8 17h8" strokeDasharray="0" />,
  titulo: <path d="M6 5v14M18 5v14M6 12h12" />,
  titulo1: <path d="M4 6v12M12 6v12M4 12h8M16.500 10.500L19 9v9" />,
  titulo2: (
    <path d="M4 6v12M12 6v12M4 12h8M16 11.200a2.100 2.100 0 014.200.200c0 2.200-4.200 3.700-4.200 6.600h4.400" />
  ),
  titulo3: (
    <path d="M4 6v12M12 6v12M4 12h8M16 9h4.200l-2.500 3.500a2.700 2.700 0 11-2 4.600" />
  ),
  negrito: (
    <path d="M7.500 5h5.200a3.300 3.300 0 010 6.700H7.500zM7.500 11.700h6a3.650 3.650 0 010 7.300h-6z" />
  ),
  italico: <path d="M10 5h7M7 19h7M14 5l-4 14" />,
  tachado: (
    <path d="M4.500 12h15M16.500 7.800C16 6 14.300 5 12 5 9.500 5 7.700 6.300 7.700 8.300c0 1.600 1 2.700 2.800 3.700M7.200 15.800c.500 2 2.300 3.200 4.900 3.200 2.700 0 4.500-1.400 4.500-3.500 0-1.400-.600-2.500-1.800-3.500" />
  ),
  colarTexto: (
    <>
      <path d="M8.500 6H6.800A1.300 1.300 0 005.500 7.300v11.400A1.300 1.300 0 006.800 20h10.400a1.300 1.300 0 001.300-1.300V7.300A1.300 1.300 0 0017.200 6h-1.700M9 12h6M12 12v5" />
      <rect x="8.500" y="4" width="7" height="4" rx="1" />
    </>
  ),
  selecionar: (
    <>
      <rect
        x="4.500"
        y="4.500"
        width="15"
        height="15"
        rx="1.500"
        strokeDasharray="2.600 2.400"
      />
      <path d="M8.500 10h7M8.500 14h5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 11.500V16M12 8.200v.1" />
    </>
  ),
  relogio: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.500V12l3 2" />
    </>
  ),
  proximo: <path d="M5 12h13M12.500 6l6 6-6 6" />,
  estudo: (
    <path d="M5 5.500A1.500 1.500 0 016.500 4H19v13H6.500A1.500 1.500 0 005 18.500zM5 18.500A1.500 1.500 0 006.500 20H19v-3" />
  ),
  estrela: (
    <path d="M12 4.200l2.400 4.900 5.400.800-3.900 3.800.900 5.400-4.800-2.500-4.800 2.500.900-5.400-3.900-3.800 5.400-.800z" />
  ),
  pastaNova: (
    <>
      <path d="M20.500 11V9.300A1.500 1.500 0 0019 7.800h-7.800l-2-2.300H5A1.500 1.500 0 003.500 7v10A1.500 1.500 0 005 18.500h6.500" />
      <path d="M17.500 14v6.500M14.200 17.200h6.600" />
    </>
  ),
  ajustes: (
    <>
      <circle cx="12" cy="12" r="2.800" />
      <path d="M10.500 3.800h3l.500 2.300 1.500.800 2.200-.700 1.500 2.600-1.700 1.600v1.900l1.700 1.600-1.500 2.600-2.200-.700-1.500.900-.500 2.300h-3l-.500-2.300-1.500-.900-2.200.700-1.500-2.600 1.700-1.600v-1.900L4.800 8.800l1.500-2.600 2.200.700 1.500-.800z" />
    </>
  ),
  paleta: (
    <>
      <path d="M12 4a8 8 0 100 16c1.300 0 1.700-.900 1.300-1.900-.500-1.300.200-2.600 1.700-2.600h1.800A3.200 3.200 0 0020 12.300C20 7.600 16.400 4 12 4z" />
      <path
        d="M8 12.500v.01M9.800 8.500v.01M14 8v.01M16.800 11v.01"
        strokeWidth="2.600"
      />
    </>
  ),
  feito: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  cima: <path d="M6 14.500L12 8.500l6 6" />,
  baixo: <path d="M6 9.500l6 6 6-6" />,
  ordem: (
    <path d="M7.500 5v14M4.500 16l3 3 3-3M13.500 7h6.500M13.500 12h5M13.500 17h3.500" />
  ),
  web: (
    <>
      <circle cx="12" cy="12" r="8.200" />
      <path d="M3.800 12h16.400M12 3.800c2.300 2.300 3.400 5 3.400 8.200s-1.100 5.900-3.400 8.200c-2.300-2.300-3.400-5-3.400-8.200s1.100-5.900 3.400-8.200z" />
    </>
  ),
  imprimir: (
    <>
      <path d="M7.500 9V4.500h9V9M7.500 16.500H5A1.500 1.500 0 013.500 15v-4.500A1.500 1.500 0 015 9h14a1.500 1.500 0 011.500 1.500V15a1.500 1.500 0 01-1.500 1.500h-2.500" />
      <rect x="7.500" y="13.500" width="9" height="6" />
    </>
  ),
  monitor: (
    <>
      <rect x="3.500" y="4.500" width="17" height="12" rx="2" />
      <path d="M12 16.500v3.500M8 20h8" />
    </>
  ),
  telaCheia: (
    <path d="M4.500 9V4.500H9M15 4.500h4.500V9M19.500 15v4.500H15M9 19.500H4.500V15" />
  ),
  larga: <path d="M4 5v14M20 5v14M7.500 12h9M10 9l-3 3 3 3M14 9l3 3-3 3" />,
  modelo: (
    <>
      <rect x="4" y="4.500" width="16" height="15" rx="2" />
      <path d="M4 9.500h16M10 9.500v10" />
    </>
  ),
  cartoes: (
    <>
      <rect x="4" y="4.500" width="7" height="7" rx="1.500" />
      <rect x="13" y="4.500" width="7" height="7" rx="1.500" />
      <rect x="4" y="13" width="7" height="7" rx="1.500" />
      <rect x="13" y="13" width="7" height="7" rx="1.500" />
    </>
  ),
  caderno: (
    <>
      <rect x="6" y="4" width="12.500" height="16" rx="1.800" />
      <path d="M9.500 4v16M4.500 8h3M4.500 12h3M4.500 16h3" />
    </>
  ),
  formatura: (
    <path d="M12 5.500L2.800 10 12 14.500 21.200 10 12 5.500zM6.500 12v4.200c1.500 1.500 3.400 2.200 5.500 2.200s4-.700 5.500-2.200V12M21.200 10v5" />
  ),
  musica: (
    <>
      <path d="M9.500 17V6l9.500-2v11" />
      <circle cx="7" cy="17" r="2.500" />
      <circle cx="16.500" cy="15" r="2.500" />
    </>
  ),
  microfone: (
    <>
      <rect x="9" y="3.500" width="6" height="11" rx="3" />
      <path d="M5.500 11.500a6.500 6.500 0 0013 0M12 18v3M9 21h6" />
    </>
  ),
  fones: (
    <>
      <path d="M4.500 15v-2.500a7.500 7.500 0 0115 0V15" />
      <rect x="3.500" y="14" width="4" height="6" rx="1.800" />
      <rect x="16.500" y="14" width="4" height="6" rx="1.800" />
    </>
  ),
  terminal: (
    <>
      <rect x="3.500" y="5" width="17" height="14" rx="2" />
      <path d="M7 9.500l2.800 2.500L7 14.500M12.500 15H17" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8.500A1.500 1.500 0 015.500 7h2.700l1.300-2h5l1.300 2h2.700A1.500 1.500 0 0120 8.500v9a1.500 1.500 0 01-1.500 1.500h-13A1.500 1.500 0 014 17.500v-9z" />
      <circle cx="12" cy="12.800" r="3.300" />
    </>
  ),
  jogo: (
    <>
      <path d="M8 7h8a5 5 0 014.900 4.200l.600 4a2.500 2.500 0 01-4.400 2L15.500 15.500h-7L6.900 17.200a2.500 2.500 0 01-4.400-2l.600-4A5 5 0 018 7z" />
      <path
        d="M8.300 9.700v3M6.800 11.200h3M15 12.300v.01M17 10.300v.01"
        strokeWidth="1.900"
      />
    </>
  ),
  mala: (
    <>
      <rect x="3.500" y="7.500" width="17" height="11.500" rx="2" />
      <path d="M9 7.500V5h6v2.500M3.500 12.500h17M12 11.700v1.800" />
    </>
  ),
  pessoa: (
    <>
      <circle cx="12" cy="8.200" r="3.700" />
      <path d="M4.800 19.800c.800-3.600 3.600-5.600 7.200-5.600s6.400 2 7.200 5.600" />
    </>
  ),
  coracao: (
    <path d="M12 19.500S4 14.800 4 9.300A4.200 4.200 0 0112 7.500a4.200 4.200 0 018 1.800c0 5.500-8 10.200-8 10.200z" />
  ),
  ideia: (
    <path d="M9 17.500h6M10 20.500h4M8.800 14.800A6 6 0 1115.200 14.800c-.500.400-.700 1-.700 1.600v1.100h-5v-1.100c0-.600-.200-1.200-.700-1.600z" />
  ),
  frasco: (
    <path d="M9 4h6M10 4v5.500L4.800 18a1.400 1.400 0 001.200 2h12a1.400 1.400 0 001.200-2L14 9.500V4M7.300 14.500h9.400" />
  ),
  folha: (
    <path d="M5 19c0-9 4.500-13.500 14.500-14 .500 9.500-4 14-11.500 13.500M5 19c1.500-4.500 4.500-7.500 8.500-9.500" />
  ),
  tabela: (
    <>
      <rect x="3.500" y="5" width="17" height="14" rx="1.500" />
      <path d="M3.500 9.700h17M3.500 14.300h17M9.200 9.700V19M14.800 9.700V19" />
    </>
  ),
  linhaDaTabela: (
    <>
      <rect x="3.500" y="5" width="17" height="14" rx="1.500" />
      <path d="M3.500 9.700h17M3.500 14.300h17" />
    </>
  ),
  colunaDaTabela: (
    <>
      <rect x="3.500" y="5" width="17" height="14" rx="1.500" />
      <path d="M9.200 5v14M14.800 5v14" />
    </>
  ),
  interativo: (
    <>
      <path d="M4 7.500h8M16.500 7.500H20M4 16.500h3.500M12 16.500h8" />
      <circle cx="14.250" cy="7.500" r="2.250" />
      <circle cx="9.750" cy="16.500" r="2.250" />
    </>
  ),
  mesclar: (
    <>
      <rect x="3.500" y="5" width="17" height="14" rx="1.500" />
      <path d="M12 5v2.500M12 16.500V19M6.500 12h3.500M8.500 10l2 2-2 2M17.500 12H14M15.500 10l-2 2 2 2" />
    </>
  ),
  direita: <path d="M9.500 6l6 6-6 6" />,
  esquerda: <path d="M14.500 6l-6 6 6 6" />,
  acima: <path d="M6 14.500l6-6 6 6" />,
  abaixo: <path d="M6 9.500l6 6 6-6" />,
  setaCima: <path d="M12 19V5.500M6.500 11L12 5.500l5.500 5.500" />,
  setaBaixo: <path d="M12 5v13.500M6.500 13l5.500 5.500 5.500-5.500" />,
  setaEsquerda: <path d="M19 12H5.500M11 6.500L5.500 12l5.500 5.500" />,
  setaDireita: <path d="M5 12h13.500M13 6.500l5.500 5.500-5.500 5.500" />,
  aEsquerda: <path d="M4.500 6.500h15M4.500 12h9M4.500 17.500h12" />,
  aoCentro: <path d="M4.500 6.500h15M7.500 12h9M6 17.500h12" />,
  aDireita: <path d="M4.500 6.500h15M10.500 12h9M7.500 17.500h12" />,
  etiqueta: (
    <>
      <path d="M4 5.500a1.500 1.500 0 011.500-1.500h6L20 12.500 12.500 20 4 11.500v-6z" />
      <circle cx="8.250" cy="8.250" r="1.100" />
    </>
  ),
  calendario: (
    <path d="M5 6.500h14V19H5V6.500zM5 10.500h14M8.500 4v4M15.500 4v4" />
  ),
  kanban: (
    <path d="M4.500 5h4.300v14H4.500zM9.900 5h4.300v9H9.900zM15.200 5h4.300v11.500h-4.300z" />
  ),
  formula: <path d="M17.500 7V5H6.500l6 7-6 7h11v-2" />,
  diagrama: (
    <path d="M9 4h6v4.500H9zM3.500 15.500h6V20h-6zM14.500 15.500h6V20h-6zM12 8.500V12M6.500 15.500V12h11v3.500" />
  ),
  grafo: (
    <>
      <circle cx="6.500" cy="7" r="2.300" />
      <circle cx="17" cy="5.800" r="1.800" />
      <circle cx="14.500" cy="17" r="2.800" />
      <path d="M8.700 6.700l6.500-.700M7.800 9l4.900 5.700M16.600 7.600l-1.300 6.600" />
    </>
  ),
  raio: <path d="M13 3.500L5.500 13.500H12l-1 7 7.500-10H12l1-7z" />,
  alfinete: (
    <path d="M9 4h6l-.700 5.500 3.200 3.500h-11l3.200-3.500L9 4zM12 13v7" />
  ),
  empilhar: <path d="M4.500 5h15v5.500h-15zM4.500 13.500h15V19h-15z" />,
  alca: (
    <path
      d="M9 6v.01M9 12v.01M9 18v.01M15 6v.01M15 12v.01M15 18v.01"
      strokeWidth="2.600"
    />
  ),
};
/** Os ícones que se pode dar a um espaço, uma pasta ou uma nota. */
export const ICONES: [icone: string, nome: string][] = [
  ["estudo", t("Livro")],
  ["caderno", t("Caderno")],
  ["formatura", t("Formatura")],
  ["musica", t("Música")],
  ["microfone", t("Microfone")],
  ["fones", t("Fones")],
  ["onda", t("Onda")],
  ["codigo", t("Código")],
  ["terminal", t("Terminal")],
  ["paleta", t("Paleta")],
  ["caneta", t("Caneta")],
  ["imagem", t("Imagem")],
  ["video", t("Vídeo")],
  ["camera", t("Câmera")],
  ["jogo", t("Jogo")],
  ["mala", t("Trabalho")],
  ["pessoa", t("Pessoa")],
  ["coracao", t("Coração")],
  ["inicio", t("Casa")],
  ["ideia", t("Ideia")],
  ["frasco", t("Laboratório")],
  ["web", t("Mundo")],
  ["folha", t("Folha")],
  ["estrela", t("Estrela")],
];
export const Icone = ({
  nome,
  tamanho = 20,
}: {
  nome: string;
  tamanho?: number;
}) => (
  <svg
    viewBox="0 0 24 24"
    width={tamanho}
    height={tamanho}
    aria-hidden="true"
    {...traco}
  >
    {FORMAS[nome]}
  </svg>
);

/** O ícone de cada opção dos menus, para a mesma ação ter o mesmo sinal em todo lugar. */
const ICONE_DA_OPCAO: Record<string, string> = {
  "Nova nota": "notaNova",
  "Nova pasta": "pastaNova",
  Renomear: "caneta",
  "Excluir pasta": "lixeira",
  "Excluir só a pasta": "fechar",
  "Excluir pasta e notas": "lixeira",
  Reproduzir: "tocar",
  Pausar: "pausar",
  "Abrir ao lado": "lado",
  "Abrir em nova aba": "aba",
  "Nova aba": "aba",
  "Fechar aba": "fechar",
  "Mover para…": "mover",
  "Adicionar a este espaço": "arquivo",
  "Adicionar a outro espaço…": "estudo",
  "Remover deste espaço": "fechar",
  Remover: "fechar",
  Excluir: "lixeira",
  "Ir para a nota": "nota",
  "Converter em link": "ligar",
  "Abrir no Excalidraw": "extrair",
  "Extrair seção para nova nota": "extrair",
  "Extrair para nova nota": "extrair",
  Texto: "aEsquerda",
  "Título 3": "titulo3",
  Formatar: "texto",
  Parágrafo: "aEsquerda",
  Inserir: "arquivo",
  Bloco: "alca",
  Negrito: "negrito",
  Itálico: "italico",
  Tachado: "tachado",
  Realce: "marca",
  "Limpar formatação": "borracha",
  "Adicionar link da web": "web",
  "Colar sem formatação": "colarTexto",
  "Selecionar tudo": "selecionar",
  "Bloco de código": "codigo",
  "Mais…": "mais",
  Cor: "paleta",
  "Cor e ícone": "paleta",
  Espaço: "estudo",
  Callout: "info",
  "Quadro kanban": "kanban",
  Data: "calendario",
  Fórmula: "formula",
  Diagrama: "diagrama",
  "Incorporar esta nota": "nota",
  "Recolher títulos e listas": "recolher",
  "Expandir títulos e listas": "baixo",
  "Bloco recolhível": "recolher",
  "Adicionar coluna": "colunas",
  "Duas colunas": "colunas",
  Duplicar: "copiar",
  Recortar: "recortar",
  Copiar: "copiar",
  Colar: "colar",
  "Adicionar link para nota": "ligar",
  "Link para nota": "ligar",
  "Gravar áudio": "gravar",
  "Parar gravação": "parar",
  "Inserir áudio ou imagem": "imagem",
  "Áudio ou imagem…": "imagem",
  "Vídeo…": "video",
  "PDF…": "pdf",
  "Adicionar PDF…": "pdf",
  "Link do PDF": "ligar",
  "Copiar link da página": "ligar",
  "Copiar link do trecho": "ligar",
  "Copiar como citação": "citacao",
  Vídeos: "video",
  "Ocultar vídeos": "fechar",
  "Abrir no programa padrão": "extrair",
  "Abrir no YouTube": "web",
  "Reproduzir vídeo": "tocar",
  "Incorporar vídeo": "video",
  "Inserir imagem deste instante": "camera",
  Desenhar: "caneta",
  "Título 1": "titulo1",
  "Título 2": "titulo2",
  "Lista com marcadores": "marcadores",
  "Lista numerada": "numeros",
  "Lista de tarefas": "tarefa",
  Citação: "citacao",
  Código: "codigo",
  "Localizar na nota": "buscar",
  "Substituir na nota": "trocar",
  "Duplicar nota": "copiar",
  "Adicionar aos favoritos": "estrela",
  "Remover dos favoritos": "estrela",
  "Copiar como Markdown": "colar",
  "Imprimir ou salvar em PDF": "imprimir",
  "Reabrir aba fechada": "desfazer",
  "Fechar outras abas": "fechar",
  "Fechar abas à direita": "fechar",
  "Modo foco": "olho",
  "Sair do modo foco": "olho",
  "Tela cheia": "telaCheia",
  "Aumentar zoom": "arquivo",
  "Diminuir zoom": "linha",
  "Mudar tema": "paleta",
  Configurações: "ajustes",
  Lixeira: "lixeira",
  "Atalhos de teclado": "teclado",
  Nome: "ordem",
  "Última alteração": "relogio",
  "Data de criação": "relogio",
  Manual: "mover",
  "Recolher tudo": "recolher",
  "Expandir tudo": "baixo",
  Áudios: "onda",
  Imagens: "imagem",
  "Ocultar áudios": "fechar",
  "Ocultar imagens": "fechar",
  "Link da web": "web",
  "Abrir link": "extrair",
  "Editar link": "web",
  "Copiar endereço": "copiar",
  "Linha divisória": "divisoria",
  "Incorporar nota": "nota",
  "Usar tema claro": "claro",
  "Usar tema escuro": "escuro",
  Início: "inicio",
  "Página inicial do espaço": "inicio",
  "Mesclar com…": "extrair",
  "Histórico de versões": "relogio",
  Modelo: "modelo",
  "Modelo para novas notas": "modelo",
  "Restaurar modelo original": "desfazer",
  "Página larga": "larga",
  "Usar como modelo": "modelo",
  "Nova nota a partir de modelo…": "modelo",
  "Notas recentes": "relogio",
  "Notas em cartões": "cartoes",
  "Notas da pasta": "pasta",
  Favoritos: "estrela",
  "Tarefas pendentes": "tarefa",
  Gravações: "onda",
  "Próximo passo": "proximo",
  "Personalizar barras": "ajustes",
  "Ocultar barra de ferramentas": "fechar",
  "Mostrar barra de ferramentas": "caneta",
  "Mudar fonte": "titulo",
  "Ordenar por": "ordem",
  Ícone: "paleta",
  "Igual à barra lateral": "barraLateral",
  "Link da nota": "ligar",
  "Copiar link da nota": "ligar",
  "Texto em Markdown": "colar",
  "Novo espaço": "arquivo",
  "Editar espaço": "caneta",
  "Bloco interativo": "interativo",
  "Editar bloco interativo": "codigo",
  Reiniciar: "trocar",
  "Altura automática": "mover",
  "Fixar aba": "alfinete",
  "Desafixar aba": "alfinete",
  "Empilhar páginas": "empilhar",
  "Páginas lado a lado": "lado",
  Layouts: "cartoes",
  "Gerenciar layouts…": "cartoes",
  "Abrir o grafo": "grafo",
  "Buscar nas notas": "buscar",
  "Mostrar barra de status": "linha",
  "Ocultar barra de status": "fechar",
  "Mover para o painel direito": "painelDireito",
  "Mover para a barra lateral": "barraLateral",
  Tabela: "tabela",
  Linhas: "linhaDaTabela",
  Colunas: "colunaDaTabela",
  "Inserir acima": "arquivo",
  "Inserir abaixo": "arquivo",
  "Inserir à esquerda": "arquivo",
  "Inserir à direita": "arquivo",
  "Mover para cima": "setaCima",
  "Mover para baixo": "setaBaixo",
  "Mover para a esquerda": "setaEsquerda",
  "Mover para a direita": "setaDireita",
  "Linha de cabeçalho": "linhaDaTabela",
  "Ordenar de A a Z": "ordem",
  "Ordenar de Z a A": "ordem",
  "Distribuir colunas": "colunaDaTabela",
  "Excluir linha": "lixeira",
  "Excluir coluna": "lixeira",
  "Excluir tabela": "lixeira",
  "Mesclar células": "mesclar",
  "Dividir célula": "colunaDaTabela",
};
export function IconeDaOpcao({ nome }: { nome: string }) {
  nome = chaveDe(nome);
  const qual =
    ICONE_DA_OPCAO[nome] ??
    (nome.startsWith(t("Marcar tempo"))
      ? "relogio"
      : nome.startsWith("Criar a nota")
        ? "notaNova"
        : nome.includes("barra lateral")
          ? "barraLateral"
          : nome.includes("painel direito")
            ? "painelDireito"
            : nome.startsWith(t("Ir para o espaço"))
              ? "estudo"
              : nome.startsWith("Tema: ")
                ? "paleta"
                : nome.startsWith("Painel: ")
                  ? "painelDireito"
                  : nome.startsWith("Abrir o layout")
                    ? "cartoes"
                    : "nota");
  return <Icone nome={qual} tamanho={17} />;
}
