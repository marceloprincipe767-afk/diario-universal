import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import './App.css'

const categorias = [
  'Pessoal', 'Família', 'Trabalho', 'Viagem',
  'Gratidão', 'Conquistas', 'Espiritualidade', 'Outros',
]

const humores = [
  '😊 Feliz', '🙏 Grato', '😌 Tranquilo',
  '💭 Reflexivo', '😴 Cansado', '😔 Triste', '🤩 Empolgado',
]

const BUCKET = 'fotos-momentos'
const TAMANHO_MAXIMO = 5 * 1024 * 1024
function chaveDataLocal(valor) {
  const data = new Date(valor)

  if (Number.isNaN(data.getTime())) return ''

  const ano = data.getFullYear()
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')

  return `${ano}-${mes}-${dia}`
}
function App() {
  const [session, setSession] = useState(null)
  const [modo, setModo] = useState('login')
  const [aba, setAba] = useState('inicio')

  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')

  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [categoria, setCategoria] = useState('')
  const [humor, setHumor] = useState('')

  const [fotoArquivo, setFotoArquivo] = useState(null)
  const [fotoPreview, setFotoPreview] = useState('')

  const [momentos, setMomentos] = useState([])
  const [cofreIds, setCofreIds] = useState([])
  const [carregandoCofre, setCarregandoCofre] = useState(false)
  const [editando, setEditando] = useState(null)

  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const [busca, setBusca] = useState('')
  const [dataInicial, setDataInicial] = useState('')
  const [dataFinal, setDataFinal] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [filtroHumor, setFiltroHumor] = useState('')
const [mesCalendario, setMesCalendario] = useState(
  () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
)

const [diaSelecionado, setDiaSelecionado] = useState(() => {
  const hoje = new Date()
  return [
    hoje.getFullYear(),
    String(hoje.getMonth() + 1).padStart(2, '0'),
    String(hoje.getDate()).padStart(2, '0'),
  ].join('-')
})
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setErro(error.message)
        return
      }
      setSession(data.session)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, sessionAtual) => {
      setSession(sessionAtual)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (session) {
      carregarMomentos()
      carregarCofre()
    } else {
      setMomentos([])
      setCofreIds([])
    }
  }, [session])

  useEffect(() => {
    if (!fotoArquivo) {
      setFotoPreview('')
      return
    }

    const url = URL.createObjectURL(fotoArquivo)
    setFotoPreview(url)

    return () => URL.revokeObjectURL(url)
  }, [fotoArquivo])

  async function entrar(e) {
    e.preventDefault()
    setErro('')
    setMensagem('')

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: senha,
    })

    if (error) setErro(error.message)
    else setMensagem('Login realizado com sucesso!')
  }

  async function cadastrar(e) {
    e.preventDefault()
    setErro('')
    setMensagem('')

    const { error } = await supabase.auth.signUp({
      email,
      password: senha,
    })

    if (error) {
      setErro(error.message)
    } else {
      setMensagem(
        'Cadastro realizado! Verifique seu e-mail para confirmar a conta, se solicitado.'
      )
    }
  }

  async function sair() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      setErro(error.message)
    } else {
      setSession(null)
      setCofreIds([])
      setAba('inicio')
      setMensagem('Você saiu da sua conta.')
      limparFormulario()
    }
  }

  function limparFormulario() {
    setTitulo('')
    setTexto('')
    setCategoria('')
    setHumor('')
    setFotoArquivo(null)
    setFotoPreview('')
    setEditando(null)
  }

  function cancelarEdicao() {
    limparFormulario()
    setMensagem('Edição cancelada.')
    setErro('')
  }

  function selecionarFoto(e) {
  setErro('')
  setMensagem('')

  const arquivo = e.target.files?.[0]

  if (!arquivo) {
    setFotoArquivo(null)
    return
  }

  const tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp']

  if (!tiposPermitidos.includes(arquivo.type)) {
    setFotoArquivo(null)
    setErro('Escolha uma imagem JPG, PNG ou WEBP.')
    e.target.value = ''
    return
  }

  if (arquivo.size > TAMANHO_MAXIMO) {
    setFotoArquivo(null)
    setErro('A fotografia deve ter no máximo 5 MB.')
    e.target.value = ''
    return
  }

  setFotoArquivo(arquivo)
}
  async function obterUrlFoto(caminho) {
    if (!caminho) return ''

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(caminho, 60 * 60)

    if (error) {
      console.error('Erro ao gerar link da fotografia:', error.message)
      return ''
    }

    return data.signedUrl
  }

  async function carregarMomentos() {
    if (!session?.user?.id) return

    setErro('')

    const { data, error } = await supabase
      .from('momentos')
      .select('id, titulo, momentos, categoria, humor, foto_url, created_at')
      .eq('usuario_id', session.user.id)
      .order('created_at', { ascending: false })

    if (error) {
      setErro('Não foi possível carregar suas lembranças: ' + error.message)
      return
    }

    const listaComFotos = await Promise.all(
      (data || []).map(async (momento) => {
        const fotoAssinada = await obterUrlFoto(momento.foto_url)
        return { ...momento, foto_assinada: fotoAssinada }
      })
    )

    setMomentos(listaComFotos)
  }

  // O Cofre guarda apenas o vínculo com uma lembrança existente no diário.
  // Assim, textos e fotografias não são duplicados no banco ou no Storage.
  async function carregarCofre() {
    if (!session?.user?.id) return

    setCarregandoCofre(true)
    const { data, error } = await supabase
      .from('cofre_momentos')
      .select('id, momento_id, created_at')
      .eq('usuario_id', session.user.id)
      .order('created_at', { ascending: false })

    if (error) {
      setErro('Não foi possível carregar seu Cofre: ' + error.message)
      setCarregandoCofre(false)
      return
    }

    setCofreIds((data || []).map((item) => item.momento_id))
    setCarregandoCofre(false)
  }

  async function alternarNoCofre(momento) {
    if (!session?.user?.id || !momento?.id) return

    setErro('')
    setMensagem('')
    const jaEstaNoCofre = cofreIds.includes(momento.id)

    if (jaEstaNoCofre) {
      const { error } = await supabase
        .from('cofre_momentos')
        .delete()
        .eq('usuario_id', session.user.id)
        .eq('momento_id', momento.id)

      if (error) {
        setErro('Não foi possível retirar esta lembrança do Cofre: ' + error.message)
        return
      }

      setCofreIds((atuais) => atuais.filter((id) => id !== momento.id))
      setMensagem('Lembrança retirada do Cofre. Ela continua no seu Diário.')
      return
    }

    const { error } = await supabase.from('cofre_momentos').insert({
      usuario_id: session.user.id,
      momento_id: momento.id,
    })

    if (error) {
      setErro('Não foi possível guardar esta lembrança no Cofre: ' + error.message)
      return
    }

    setCofreIds((atuais) => [...atuais, momento.id])
    setMensagem('Lembrança guardada no seu Cofre!')
  }

  async function enviarFoto() {
    if (!fotoArquivo || !session?.user?.id) return null

    const nomeSeguro = fotoArquivo.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '-')

    const caminho = `${session.user.id}/${Date.now()}-${nomeSeguro}`

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .upload(caminho, fotoArquivo, {
        cacheControl: '3600',
        upsert: false,
        contentType: fotoArquivo.type,
      })

    if (error) {
      throw new Error('Não foi possível enviar a fotografia: ' + error.message)
    }

    return data.path
  }

  async function salvarMomento(e) {
    e.preventDefault()
    setErro('')
    setMensagem('')

    if (!titulo.trim() || !texto.trim()) {
      setErro('Preencha o título e o texto da lembrança.')
      return
    }

    if (!session?.user?.id) {
      setErro('Faça login novamente para salvar sua lembrança.')
      return
    }

    setSalvando(true)
    let novoCaminhoFoto = null

    try {
      if (fotoArquivo) novoCaminhoFoto = await enviarFoto()

      const dados = {
        titulo: titulo.trim(),
        momentos: texto.trim(),
        categoria: categoria || null,
        humor: humor || null,
      }

      if (editando !== null) {
        const momentoAntigo = momentos.find((item) => item.id === editando)

        if (fotoArquivo) dados.foto_url = novoCaminhoFoto

        const { error } = await supabase
          .from('momentos')
          .update(dados)
          .eq('id', editando)
          .eq('usuario_id', session.user.id)

        if (error) {
          if (novoCaminhoFoto) {
            await supabase.storage.from(BUCKET).remove([novoCaminhoFoto])
          }
          throw error
        }

        if (
          fotoArquivo &&
          momentoAntigo?.foto_url &&
          momentoAntigo.foto_url !== novoCaminhoFoto
        ) {
          const { error: erroRemocao } = await supabase.storage
            .from(BUCKET)
            .remove([momentoAntigo.foto_url])

          if (erroRemocao) {
            console.warn('A foto antiga não foi removida:', erroRemocao.message)
          }
        }

        setMensagem('Lembrança atualizada com sucesso!')
      } else {
        const { error } = await supabase.from('momentos').insert({
          ...dados,
          usuario_id: session.user.id,
          foto_url: novoCaminhoFoto,
        })

        if (error) {
          if (novoCaminhoFoto) {
            await supabase.storage.from(BUCKET).remove([novoCaminhoFoto])
          }
          throw error
        }

        setMensagem('Lembrança salva com sucesso!')
      }

      limparFormulario()
      await carregarMomentos()
    } catch (error) {
      setErro(error.message || 'Ocorreu um erro ao salvar a lembrança.')
    } finally {
      setSalvando(false)
    }
  }

  function iniciarEdicao(momento) {
    setEditando(momento.id)
    setTitulo(momento.titulo || '')
    setTexto(momento.momentos || '')
    setCategoria(momento.categoria || '')
    setHumor(momento.humor || '')
    setFotoArquivo(null)
    setFotoPreview('')
    setMensagem('Editando sua lembrança.')
    setErro('')
    setAba('diario')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function excluirMomento(id) {

    const confirmar = window.confirm(
      'Tem certeza que deseja excluir esta lembrança?'
    )

    if (!confirmar) return

    setErro('')
    setMensagem('')

    const momento = momentos.find((item) => item.id === id)

    const { error } = await supabase
      .from('momentos')
      .delete()
      .eq('id', id)
      .eq('usuario_id', session.user.id)

    if (error) {
      setErro('Não foi possível excluir a lembrança: ' + error.message)
      return
    }

    if (momento?.foto_url) {
      const { error: erroFoto } = await supabase.storage
        .from(BUCKET)
        .remove([momento.foto_url])

      if (erroFoto) {
        console.warn('A lembrança foi excluída, mas a foto permaneceu:', erroFoto.message)
      }
    }

    if (editando === id) limparFormulario()
    setCofreIds((atuais) => atuais.filter((momentoId) => momentoId !== id))

    setMensagem('Lembrança excluída com sucesso!')
    await carregarMomentos()
  }

  const momentosFiltrados = momentos.filter((momento) => {
    const termo = busca.toLowerCase()

    const correspondeBusca =
      (momento.titulo || '').toLowerCase().includes(termo) ||
      (momento.momentos || '').toLowerCase().includes(termo)

    const dataMomento = chaveDataLocal(momento.created_at)

    return (
      correspondeBusca &&
      (!dataInicial || dataMomento >= dataInicial) &&
      (!dataFinal || dataMomento <= dataFinal) &&
      (!filtroCategoria || momento.categoria === filtroCategoria) &&
      (!filtroHumor || momento.humor === filtroHumor)
    )
  })
const anoCalendario = mesCalendario.getFullYear()
const numeroMes = mesCalendario.getMonth()

const primeiroDiaMes = new Date(anoCalendario, numeroMes, 1)
const quantidadeDias = new Date(anoCalendario, numeroMes + 1, 0).getDate()

// O calendário começa na segunda-feira.
const deslocamentoInicial = (primeiroDiaMes.getDay() + 6) % 7

const diasCalendario = [
  ...Array(deslocamentoInicial).fill(null),
  ...Array.from({ length: quantidadeDias }, (_, i) => i + 1),
]

const momentosPorDia = momentos.reduce((grupos, momento) => {
  const chave = chaveDataLocal(momento.created_at)

  if (!chave) return grupos

  if (!grupos[chave]) grupos[chave] = []

  grupos[chave].push(momento)

  return grupos
}, {})

const momentosDoDia = momentosPorDia[diaSelecionado] || []

const hojeCalendario = chaveDataLocal(new Date())

  const totalFotos = momentos.filter((item) => item.foto_url).length
  const ultimaLembranca = momentos[0]
  const nomeUsuario = session?.user?.email?.split('@')[0] || 'Visitante'

  const navegacao = [
    { id: 'inicio', icone: '⌂', nome: 'Início' },
    { id: 'diario', icone: '▤', nome: 'Meu Diário' },
    { id: 'calendario', icone: '▦', nome: 'Calendário' },
    { id: 'cofre', icone: '♡', nome: 'Meu Cofre' },
    { id: 'perfil', icone: '○', nome: 'Perfil' },
  ]
const primeiroAcesso = momentos.length === 0

  if (!session) {
    return (
      <main className="app login-page">
        <div className="login-brand">
          <span className="brand-symbol">✦</span>
          <h1>Diário Universal</h1>
          <p>Suas lembranças, suas histórias.</p>
        </div>

        <section className="login-card">
          <h2>{modo === 'login' ? 'Bem-vindo de volta!' : 'Vamos começar?'}</h2>
          <p className="login-intro">
            {modo === 'login'
              ? 'Entre para continuar guardando suas lembranças.'
              : 'Crie sua conta e comece a guardar suas histórias.'}
          </p>

          <form onSubmit={modo === 'login' ? entrar : cadastrar}>
            <label>E-mail</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label>Senha</label>
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              minLength={6}
              required
            />

            <button type="submit">
              {modo === 'login' ? 'Entrar no meu diário' : 'Criar minha conta'}
            </button>
          </form>

          <p>
            {modo === 'login' ? 'Ainda não tem conta?' : 'Já tem uma conta?'}
          </p>

          <button
            type="button"
            className="login-switch"
            onClick={() => {
              setModo(modo === 'login' ? 'cadastro' : 'login')
              setErro('')
              setMensagem('')
            }}
          >
            {modo === 'login' ? 'Criar cadastro' : 'Voltar para login'}
          </button>

          {mensagem && <p className="success-message">{mensagem}</p>}
          {erro && <p className="error-message">{erro}</p>}
        </section>
      </main>
    )
  }

  async function compartilharMomento(momento) {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1350

    const ctx = canvas.getContext('2d')

    // Fundo do cartão
    ctx.fillStyle = '#f7f3ec'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Faixa superior
    ctx.fillStyle = '#bd765f'
    ctx.fillRect(0, 0, canvas.width, 24)

    // Identidade do Diário Universal
    ctx.fillStyle = '#403a34'
    ctx.font = 'bold 48px Arial'
    ctx.fillText('Diário Universal', 70, 110)

    ctx.fillStyle = '#bd765f'
    ctx.font = 'italic 30px Arial'
    ctx.fillText(
      'Suas lembranças, suas histórias.',
      70,
      160
    )

    // Título
    ctx.fillStyle = '#403a34'
    ctx.font = 'bold 54px Arial'
    ctx.fillText(
      String(momento.titulo || 'Uma lembrança especial').slice(0, 32),
      70,
      260
    )

    // Espaço reservado para a fotografia
    const fotoY = 320
    const fotoAltura = 430
    const fotoLargura = 940

    // Carregar fotografia privada usando URL assinada
    if (momento.foto_assinada) {
      const imagem = new Image()
      imagem.crossOrigin = 'anonymous'

      await new Promise((resolve, reject) => {
        imagem.onload = resolve
        imagem.onerror = reject
        imagem.src = momento.foto_assinada
      })

      // Encaixar fotografia no cartão sem distorcer
      const escala = Math.max(
        fotoLargura / imagem.width,
        fotoAltura / imagem.height
      )

      const larguraFinal = imagem.width * escala
      const alturaFinal = imagem.height * escala

      const deslocamentoX = (fotoLargura - larguraFinal) / 2
      const deslocamentoY = (fotoAltura - alturaFinal) / 2

      ctx.save()
      ctx.beginPath()
      ctx.rect(70, fotoY, fotoLargura, fotoAltura)
      ctx.clip()

      ctx.drawImage(
        imagem,
        70 + deslocamentoX,
        fotoY + deslocamentoY,
        larguraFinal,
        alturaFinal
      )

      ctx.restore()
    }
    ctx.font = '36px Arial'
    ctx.fillStyle = '#554d45'

    const texto = String(momento.momentos || '')
    const palavras = texto.split(/\s+/)
    let linha = ''
    const linhas = []

    palavras.forEach((palavra) => {
      const teste = linha ? linha + ' ' + palavra : palavra

      if (ctx.measureText(teste).width > 920 && linha) {
        linhas.push(linha)
        linha = palavra
      } else {
        linha = teste
      }
    })

    if (linha) {
      linhas.push(linha)
    }

    // Limitar o texto para não invadir a data
    const maxLinhas = 6
    const linhasVisiveis = linhas.slice(0, maxLinhas)

    if (linhas.length > maxLinhas) {
      let ultima = linhasVisiveis[maxLinhas - 1]

      while (
        ultima.length > 0 &&
        ctx.measureText(ultima + '...').width > 920
      ) {
        ultima = ultima.slice(0, -1)
      }

      linhasVisiveis[maxLinhas - 1] = ultima + '...'
    }

    // Posicionar texto abaixo da fotografia
    linhasVisiveis.forEach((linhaTexto, indice) => {
      ctx.fillText(
        linhaTexto,
        70,
        835 + indice * 48
      )
    })

    // Data da lembrança
    const data = momento.created_at
      ? new Date(momento.created_at).toLocaleDateString('pt-BR')
      : ''

    ctx.fillStyle = '#8b7768'
    ctx.font = '28px Arial'
    ctx.fillText(data, 70, 1190)

    // Rodapé
    ctx.fillStyle = '#78917c'
    ctx.font = 'bold 28px Arial'
    ctx.fillText(
      'Uma história que merece ser lembrada.',
      70,
      1260
    )

    // Criar imagem do cartão
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/png')
    })

    if (!blob) {
      throw new Error('Não foi possível criar o cartão.')
    }

    const arquivo = new File(
      [blob],
      'minha-lembranca.png',
      { type: 'image/png' }
    )

    const textoCompartilhado =
      `${momento.titulo || 'Minha lembrança'}\n\n` +
      `${momento.momentos || ''}\n\n` +
      `Registrado em ${data}\n\n` +
      'Diário Universal — Suas lembranças, suas histórias.'

    // Compartilhar cartão e texto
    if (
      navigator.canShare &&
      navigator.canShare({ files: [arquivo] })
    ) {
      await navigator.share({
        title: momento.titulo || 'Minha lembrança',
        text: textoCompartilhado,
        files: [arquivo],
      })
    } else if (navigator.share) {
      await navigator.share({
        title: momento.titulo || 'Minha lembrança',
        text: textoCompartilhado,
      })
      } else {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'minha-lembranca.png'
  link.click()

  URL.revokeObjectURL(link.href)
  await navigator.clipboard.writeText(textoCompartilhado)

  alert('Cartão da lembrança baixado e texto copiado!')
      }
} catch (erro) {

     if (erro.name !== 'AbortError') {
      console.error('Erro ao compartilhar:', erro)
      alert('Não foi possível compartilhar esta lembrança.')
    }
}
  }

  return (
    <main className="app">
      <header className="app-header">
        <div>
          <span className="brand-symbol">✦</span>
          <h1>Diário Universal</h1>
          <p>Suas lembranças, suas histórias.</p>
        </div>
        <span className="header-decoration">Um lugar para recordar</span>
      </header>

      <nav className="main-navigation" aria-label="Navegação principal">
        {navegacao.map((item) => (
          <button
            key={item.id}
            type="button"
            className={aba === item.id ? 'nav-item active' : 'nav-item'}
            onClick={() => {
              setAba(item.id)
              setErro('')
            }}
          >
            <span className="nav-icon">{item.icone}</span>
            <span>{item.nome}</span>
          </button>
        ))}
      </nav>

      {mensagem && (
        <p className="success-message global-message">{mensagem}</p>
      )}
      {erro && <p className="error-message global-message">{erro}</p>}

      {aba === 'inicio' && (
        <section className="home-content">
          
          {primeiroAcesso ? (
  <div className="first-access">

    <section className="first-access-hero">
      <div className="first-access-text">
        <span className="eyebrow">
          SEJA BEM-VINDO AO SEU ESPAÇO
        </span>

        <h2>Sua história começa aqui!</h2>

        <p>
          Cada pessoa tem uma história única.
          Aqui você pode guardar seus momentos,
          fotografias, sentimentos e lembranças.
        </p>

        <button
          type="button"
          onClick={() => {
            limparFormulario()
            setAba('diario')
          }}
        >
          ✎ Registrar meu primeiro momento
        </button>

        <small>
          Diário Universal — Suas lembranças, suas histórias.
        </small>
      </div>

      <div
        className="first-access-illustration"
        role="img"
        aria-label="Ilustração da moça conversando com seu diário em um banco de praça"
      >
        <span>♡</span>
        <span>✧</span>
      </div>
    </section>

    <section className="empty-welcome first-access-message">
      <span>✧</span>

      <h3>Seu diário está esperando suas histórias.</h3>

      <p>
        Ainda não existem lembranças registradas.
        Que tal começar contando como foi seu dia?
      </p>

      <button
        type="button"
        onClick={() => {
          limparFormulario()
          setAba('diario')
        }}
      >
        Escrever minha primeira lembrança
      </button>
    </section>

  </div>
) : (
  <>
    <div className="welcome-panel">
      <div>
        <span className="eyebrow">SEU ESPAÇO DE MEMÓRIAS</span>

        <h2>Olá, {nomeUsuario}!</h2>

        <p>
          Cada dia tem uma história. Que tal guardar
          um pedacinho do seu hoje?
        </p>

        <button
          type="button"
          onClick={() => {
            limparFormulario()
            setAba('diario')
          }}
        >
          + Registrar uma lembrança
        </button>
      </div>

      <div className="welcome-decoration">✧</div>
    </div>

    <div className="section-heading">
      <div>
        <span className="eyebrow">SEU CAMINHO ATÉ AQUI</span>
        <h2>Seu diário em números</h2>
      </div>
    </div>

    <div className="stats-grid">
      <div className="stat-card">
        <span className="stat-icon">▤</span>
        <strong>{momentos.length}</strong>
        <span>Lembranças</span>
      </div>

      <div className="stat-card">
        <span className="stat-icon">▧</span>
        <strong>{totalFotos}</strong>
        <span>Fotografias</span>
      </div>

      <div className="stat-card">
        <span className="stat-icon">♡</span>
        <strong>
          {momentos.filter((item) => item.humor).length}
        </strong>
        <span>Humores registrados</span>
      </div>
    </div>

    <div className="section-heading">
      <div>
        <span className="eyebrow">UM PEDACINHO DA SUA HISTÓRIA</span>
        <h2>Lembrança em destaque</h2>
      </div>
    </div>

    {ultimaLembranca ? (
      <article className="featured-memory">
        {ultimaLembranca.foto_assinada && (
          <img
            src={ultimaLembranca.foto_assinada}
            alt={`Fotografia: ${ultimaLembranca.titulo}`}
          />
        )}

        <div className="featured-memory-content">
          <small>
            {new Date(
              ultimaLembranca.created_at
            ).toLocaleDateString('pt-BR')}
          </small>

          <h3>{ultimaLembranca.titulo}</h3>
          <p>{ultimaLembranca.momentos}</p>

          {ultimaLembranca.humor && (
            <span>{ultimaLembranca.humor}</span>
          )}

         <div className="featured-memory-actions">
  <button
    type="button"
    onClick={() => iniciarEdicao(ultimaLembranca)}
  >
    Ver lembrança
  </button>

  <button
    type="button"
    className="share-button"
    onClick={() => compartilharMomento(ultimaLembranca)}
  >
    <span>↗</span> Compartilhar
  </button>
</div>
        </div>
      </article>
    ) : (
      <div className="empty-welcome">
        <span>✧</span>
        <h3>Sua história começa aqui.</h3>
        <p>
          Ainda não há lembranças registradas.
          Quando você guardar seu primeiro momento,
          ele aparecerá aqui.
        </p>

        <button
          type="button"
          onClick={() => setAba('diario')}
        >
          Escrever minha primeira lembrança
        </button>
      </div>
    )}
  </>
)}<div className="welcome-panel">
            <div>
              <span className="eyebrow">SEU ESPAÇO DE MEMÓRIAS</span>
              <h2>Olá, {nomeUsuario}!</h2>
              <p>
                Cada dia tem uma história. Que tal guardar um pedacinho
                do seu hoje?
              </p>
              <button type="button" onClick={() => {
                limparFormulario()
                setAba('diario')
              }}>
                + Registrar uma lembrança
              </button>
            </div>
            <div className="welcome-decoration">✧</div>
          </div>

          <div className="section-heading">
            <div>
              <span className="eyebrow">SEU CAMINHO ATÉ AQUI</span>
              <h2>Seu diário em números</h2>
            </div>
          </div>

          <div className="stats-grid">
            <div className="stat-card">
              <span className="stat-icon">▤</span>
              <strong>{momentos.length}</strong>
              <span>Lembranças</span>
            </div>
            <div className="stat-card">
              <span className="stat-icon">▧</span>
              <strong>{totalFotos}</strong>
              <span>Fotografias</span>
            </div>
            <div className="stat-card">
              <span className="stat-icon">♡</span>
              <strong>{momentos.filter((item) => item.humor).length}</strong>
              <span>Humores registrados</span>
            </div>
          </div>

          <div className="section-heading">
            <div>
              <span className="eyebrow">UM PEDACINHO DA SUA HISTÓRIA</span>
              <h2>Lembrança em destaque</h2>
            </div>
          </div>

          {ultimaLembranca ? (
            <article className="featured-memory">
              {ultimaLembranca.foto_assinada && (
                <img
                  src={ultimaLembranca.foto_assinada}
                  alt={`Fotografia: ${ultimaLembranca.titulo}`}
                />
              )}
              <div className="featured-memory-content">
                <small>
                  {new Date(ultimaLembranca.created_at).toLocaleDateString('pt-BR')}
                </small>
                <h3>{ultimaLembranca.titulo}</h3>
                <p>{ultimaLembranca.momentos}</p>
                {ultimaLembranca.humor && <span>{ultimaLembranca.humor}</span>}
                <button
                  type="button"
                  onClick={() => iniciarEdicao(ultimaLembranca)}
                >
                  Ver lembrança
                </button>
              </div>
            </article>
          ) : (
            <div className="empty-welcome">
              <span>✧</span>
              <h3>Sua história começa aqui.</h3>
              <p>
                Ainda não há lembranças registradas. Quando você guardar
                seu primeiro momento, ele aparecerá aqui.
              </p>
              <button type="button" onClick={() => setAba('diario')}>
                Escrever minha primeira lembrança
              </button>
            </div>
          )}
        </section>
      )}

      {aba === 'diario' && (
        <>
          <section>
            <span className="eyebrow">GUARDE SEU DIA</span>
            <h2>{editando !== null ? 'Editar lembrança' : 'Nova lembrança'}</h2>

            <form onSubmit={salvarMomento}>
              <label>Título da lembrança</label>
              <input
                type="text"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Um dia especial"
                required
              />

              <label>Conte como foi seu dia</label>
              <textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Escreva aqui o que aconteceu..."
                rows={5}
                required
              />

              <label>Categoria</label>
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                <option value="">Selecione uma categoria</option>
                {categorias.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>

              <label>Como você está se sentindo?</label>
              <select value={humor} onChange={(e) => setHumor(e.target.value)}>
                <option value="">Selecione seu humor</option>
                {humores.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>

              <label>Adicionar fotografia</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={selecionarFoto}
              />
              <small>Formatos JPG, PNG ou WEBP. Tamanho máximo: 5 MB.</small>

              {fotoPreview && (
                <div>
                  <p>Pré-visualização da nova fotografia:</p>
                  <img className="form-photo" src={fotoPreview} alt="Pré-visualização" />
                  <button type="button" onClick={() => setFotoArquivo(null)}>
                    Retirar fotografia selecionada
                  </button>
                </div>
              )}

              {editando !== null && !fotoArquivo &&
                momentos.find((item) => item.id === editando)?.foto_assinada && (
                  <div>
                    <p>Fotografia atual:</p>
                    <img
                      className="form-photo"
                      src={momentos.find((item) => item.id === editando).foto_assinada}
                      alt="Fotografia atual da lembrança"
                    />
                    <small>Se não escolher outra foto, esta será mantida.</small>
                  </div>
                )}

              <button type="submit" disabled={salvando}>
                {salvando
                  ? 'Salvando...'
                  : editando !== null
                    ? 'Salvar alterações'
                    : 'Salvar lembrança'}
              </button>

              {editando !== null && (
                <button type="button" onClick={cancelarEdicao}>
                  Cancelar edição
                </button>
              )}
            </form>
          </section>

          <section>
            <span className="eyebrow">SEU ACERVO PESSOAL</span>
            <h2>Minhas lembranças</h2>

            <label>Pesquisar</label>
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por título ou texto..."
            />

            <label>Data inicial</label>
            <input type="date" value={dataInicial} onChange={(e) => setDataInicial(e.target.value)} />

            <label>Data final</label>
            <input type="date" value={dataFinal} onChange={(e) => setDataFinal(e.target.value)} />

            <label>Filtrar por categoria</label>
            <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
              <option value="">Todas as categorias</option>
              {categorias.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>

            <label>Filtrar por humor</label>
            <select value={filtroHumor} onChange={(e) => setFiltroHumor(e.target.value)}>
              <option value="">Todos os humores</option>
              {humores.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>

            <button type="button" onClick={() => {
              setBusca('')
              setDataInicial('')
              setDataFinal('')
              setFiltroCategoria('')
              setFiltroHumor('')
            }}>
              Limpar filtros
            </button>

            <p>{momentosFiltrados.length} lembrança(s) encontrada(s).</p>

            {momentosFiltrados.length === 0 ? (
              <p>Nenhuma lembrança encontrada.</p>
            ) : (
              momentosFiltrados.map((momento) => (
                <article key={momento.id}>
                  <h3>{momento.titulo}</h3>
                  <small>{new Date(momento.created_at).toLocaleString('pt-BR')}</small>
                  {momento.categoria && <p>Categoria: {momento.categoria}</p>}
                  {momento.humor && <p>Humor: {momento.humor}</p>}
                  <p>{momento.momentos}</p>
                  {momento.foto_assinada && (
                    <img src={momento.foto_assinada} alt={`Fotografia da lembrança: ${momento.titulo}`} />
                  )}
                  <button type="button" onClick={() => iniciarEdicao(momento)}>Editar</button>
                  <button type="button" onClick={() => excluirMomento(momento.id)}>Excluir</button>
                  <button type="button" onClick={() => alternarNoCofre(momento)}>
                    {cofreIds.includes(momento.id) ? '♡ Retirar do Cofre' : '♡ Guardar no Cofre'}
                  </button>
<button type="button" className="share-button" onClick={() => compartilharMomento(momento)}>
  ↗ Compartilhar
</button>
                </article>
              ))
            )}
          </section>
        </>
      )}

     {aba === 'calendario' && (
  <section className="calendar-content">

    <span className="eyebrow">SUA HISTÓRIA DIA APÓS DIA</span>
    <h2>Calendário de Recordações</h2>

    <p>
      Cada dia guarda uma história. Escolha uma data
      para revisitar suas lembranças.
    </p>

    <div className="calendar-navigation">

      <button
        type="button"
        onClick={() => {
          setMesCalendario(
            new Date(anoCalendario, numeroMes - 1, 1)
          )
        }}
      >
        ‹ Anterior
      </button>

      <h3>
        {mesCalendario.toLocaleDateString('pt-BR', {
          month: 'long',
          year: 'numeric',
        })}
      </h3>

      <button
        type="button"
        onClick={() => {
          setMesCalendario(
            new Date(anoCalendario, numeroMes + 1, 1)
          )
        }}
      >
        Próximo ›
      </button>

    </div>

    <button
      type="button"
      className="calendar-today"
      onClick={() => {
        const hoje = new Date()

        setMesCalendario(
          new Date(hoje.getFullYear(), hoje.getMonth(), 1)
        )

        setDiaSelecionado(hojeCalendario)
      }}
    >
      Ir para hoje
    </button>

    <div className="calendar-grid">

      {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(
        (dia) => (
          <div className="calendar-weekday" key={dia}>
            {dia}
          </div>
        )
      )}

      {diasCalendario.map((dia, indice) => {

        if (!dia) {
          return (
            <div
              className="calendar-empty"
              key={`vazio-${indice}`}
            />
          )
        }

        const chave = [
          anoCalendario,
          String(numeroMes + 1).padStart(2, '0'),
          String(dia).padStart(2, '0'),
        ].join('-')

        const quantidade = (momentosPorDia[chave] || []).length

        const classes = [
          'calendar-day',
          quantidade > 0 ? 'has-memory' : '',
          diaSelecionado === chave ? 'selected' : '',
          hojeCalendario === chave ? 'is-today' : '',
        ].filter(Boolean).join(' ')

        return (
          <button
            type="button"
            key={chave}
            className={classes}
            onClick={() => setDiaSelecionado(chave)}
            aria-label={`${dia} de ${mesCalendario.toLocaleDateString('pt-BR', {
              month: 'long',
            })}, ${quantidade} lembranças`}
            aria-pressed={diaSelecionado === chave}
          >
            <span>{dia}</span>

            {quantidade > 0 && (
              <small>{quantidade}</small>
            )}
          </button>
        )
      })}

    </div>

    <div className="calendar-legend">
      <span>● Dia com lembrança</span>
      <span>○ Dia sem registro</span>
    </div>

    <div className="calendar-memories">

      <span className="eyebrow">SUAS RECORDações</span>

      <h3>
        {new Date(
          Number(diaSelecionado.slice(0, 4)),
          Number(diaSelecionado.slice(5, 7)) - 1,
          Number(diaSelecionado.slice(8, 10))
        ).toLocaleDateString('pt-BR', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}
      </h3>

      {momentosDoDia.length === 0 ? (

        <div className="empty-welcome">
          <span>✧</span>
          <h3>Nenhuma lembrança nesta data.</h3>
          <p>
            Que tal registrar uma história deste dia?
          </p>

          <button
            type="button"
            onClick={() => {
              limparFormulario()
              setAba('diario')
            }}
          >
            Criar lembrança
          </button>
        </div>

      ) : (

        momentosDoDia.map((momento) => (

          <article key={momento.id} className="calendar-memory">

            {momento.foto_assinada && (
              <img
                src={momento.foto_assinada}
                alt={`Fotografia: ${momento.titulo}`}
              />
            )}

            <small>
              {new Date(momento.created_at).toLocaleTimeString(
                'pt-BR',
                {
                  hour: '2-digit',
                  minute: '2-digit',
                }
              )}
            </small>

            <h3>{momento.titulo}</h3>

            {momento.categoria && (
              <p>Categoria: {momento.categoria}</p>
            )}

            {momento.humor && (
              <p>Humor: {momento.humor}</p>
            )}

            <p>{momento.momentos}</p>

            <button
              type="button"
              onClick={() => iniciarEdicao(momento)}
            >
              Abrir lembrança no Diário
            </button>

          </article>

        ))

      )}

    </div>

  </section>
)}

      {aba === 'cofre' && (
        <section className="vault-content">
          <span className="coming-icon">♡</span>
          <span className="eyebrow">SUAS LEMBRANÇAS ESPECIAIS</span>
          <h2>Meu Cofre de Memórias</h2>
          <p>
            Aqui ficam reunidas as lembranças que você escolheu guardar com
            carinho. Elas continuam no Diário; o Cofre apenas organiza seus
            momentos especiais em um espaço separado.
          </p>

          <div className="vault-notice">
            <strong>Sobre a privacidade</strong>
            <p>
              O acesso aos registros respeita sua conta e as políticas de
              segurança do Supabase. A senha exclusiva e a criptografia
              adicional do Cofre ainda serão implementadas em uma etapa própria.
            </p>
          </div>

          <div className="section-heading">
            <div>
              <span className="eyebrow">ACERVO RESERVADO</span>
              <h3>{cofreIds.length} lembrança(s) no Cofre</h3>
            </div>
          </div>

          {carregandoCofre ? (
            <p>Carregando suas lembranças...</p>
          ) : cofreIds.length === 0 ? (
            <div className="empty-welcome">
              <span>♡</span>
              <h3>Seu Cofre está esperando por você.</h3>
              <p>
                Para guardar uma lembrança aqui, entre em Meu Diário e toque
                em “Guardar no Cofre” na lembrança escolhida.
              </p>
              <button type="button" onClick={() => setAba('diario')}>
                Ir para Meu Diário
              </button>
            </div>
          ) : (
            momentos
              .filter((momento) => cofreIds.includes(momento.id))
              .map((momento) => (
                <article className="vault-memory" key={momento.id}>
                  {momento.foto_assinada && (
                    <img src={momento.foto_assinada} alt={`Fotografia: ${momento.titulo}`} />
                  )}
                  <small>{new Date(momento.created_at).toLocaleString('pt-BR')}</small>
                  <h3>{momento.titulo}</h3>
                  {momento.categoria && <p>Categoria: {momento.categoria}</p>}
                  {momento.humor && <p>Humor: {momento.humor}</p>}
                  <p>{momento.momentos}</p>
                  <button type="button" onClick={() => iniciarEdicao(momento)}>
                    Abrir no Diário
                  </button>
                  <button type="button" onClick={() => alternarNoCofre(momento)}>
                    Retirar do Cofre
                  </button>
                  <button type="button" className="share-button" onClick={() => compartilharMomento(momento)}>
  ↗ Compartilhar
</button>
                </article>
              ))
          )}
        </section>
      )}

      {aba === 'perfil' && (
        <section className="profile-card">
          <span className="coming-icon">○</span>
          <span className="eyebrow">SUA CONTA</span>
          <h2>Meu perfil</h2>
          <p>Conta conectada:</p>
          <strong>{session.user.email}</strong>
          <p>{momentos.length} lembrança(s) guardada(s) no seu diário.</p>
          <button type="button" onClick={sair}>Sair da minha conta</button>
        </section>
      )}

      <footer className="app-footer">
        Diário Universal · Suas lembranças, suas histórias.
      </footer>
    </main>
  )
}


export default App