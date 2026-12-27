import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import './App.css'

const categorias = [
  'Pessoal',
  'Família',
  'Trabalho',
  'Viagem',
  'Gratidão',
  'Conquistas',
  'Espiritualidade',
  'Outros',
]

const humores = [
  '😊 Feliz',
  '🙏 Grato',
  '😌 Tranquilo',
  '💭 Reflexivo',
  '😴 Cansado',
  '😔 Triste',
  '🤩 Empolgado',
]

const BUCKET = 'fotos-momentos'
const TAMANHO_MAXIMO = 5 * 1024 * 1024

function App() {
  const [session, setSession] = useState(null)
  const [modo, setModo] = useState('login')

  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')

  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [categoria, setCategoria] = useState('')
  const [humor, setHumor] = useState('')

  const [fotoArquivo, setFotoArquivo] = useState(null)
  const [fotoPreview, setFotoPreview] = useState('')

  const [momentos, setMomentos] = useState([])
  const [editando, setEditando] = useState(null)

  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const [busca, setBusca] = useState('')
  const [dataInicial, setDataInicial] = useState('')
  const [dataFinal, setDataFinal] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [filtroHumor, setFiltroHumor] = useState('')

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
    } else {
      setMomentos([])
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

    if (error) {
      setErro(error.message)
    } else {
      setMensagem('Login realizado com sucesso!')
    }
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
      setErro('Escolha uma imagem JPG, PNG ou WEBP.')
      e.target.value = ''
      return
    }

    if (arquivo.size > TAMANHO_MAXIMO) {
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

        return {
          ...momento,
          foto_assinada: fotoAssinada,
        }
      })
    )

    setMomentos(listaComFotos)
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
      if (fotoArquivo) {
        novoCaminhoFoto = await enviarFoto()
      }

      const dados = {
        titulo: titulo.trim(),
        momentos: texto.trim(),
        categoria: categoria || null,
        humor: humor || null,
      }

      if (editando !== null) {
        const momentoAntigo = momentos.find((item) => item.id === editando)

        if (fotoArquivo) {
          dados.foto_url = novoCaminhoFoto
        }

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
        console.warn(
          'A lembrança foi excluída, mas a foto permaneceu:',
          erroFoto.message
        )
      }
    }

    if (editando === id) {
      limparFormulario()
    }

    setMensagem('Lembrança excluída com sucesso!')
    await carregarMomentos()
  }

  const momentosFiltrados = momentos.filter((momento) => {
    const termo = busca.toLowerCase()

    const correspondeBusca =
      (momento.titulo || '').toLowerCase().includes(termo) ||
      (momento.momentos || '').toLowerCase().includes(termo)

    const dataMomento = momento.created_at
      ? new Date(momento.created_at).toISOString().slice(0, 10)
      : ''

    const correspondeDataInicial =
      !dataInicial || dataMomento >= dataInicial

    const correspondeDataFinal =
      !dataFinal || dataMomento <= dataFinal

    const correspondeCategoria =
      !filtroCategoria || momento.categoria === filtroCategoria

    const correspondeHumor =
      !filtroHumor || momento.humor === filtroHumor

    return (
      correspondeBusca &&
      correspondeDataInicial &&
      correspondeDataFinal &&
      correspondeCategoria &&
      correspondeHumor
    )
  })

  if (!session) {
    return (
      <main className="app">
        <h1>Diário Universal</h1>
        <p>Suas lembranças, suas histórias.</p>

        <h2>{modo === 'login' ? 'Entrar no diário' : 'Criar minha conta'}</h2>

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
            {modo === 'login' ? 'Entrar' : 'Cadastrar'}
          </button>
        </form>

        <p>
          {modo === 'login' ? 'Ainda não tem conta?' : 'Já tem uma conta?'}
        </p>

        <button
          type="button"
          onClick={() => {
            setModo(modo === 'login' ? 'cadastro' : 'login')
            setErro('')
            setMensagem('')
          }}
        >
          {modo === 'login' ? 'Criar cadastro' : 'Voltar para login'}
        </button>

        {mensagem && <p>{mensagem}</p>}
        {erro && <p style={{ color: 'red' }}>{erro}</p>}
      </main>
    )
  }

  return (
    <main className="app">
      <header>
        <h1>Diário Universal</h1>
        <p>Suas lembranças, suas histórias.</p>
        <p>Conectado: {session.user.email}</p>

        <button type="button" onClick={sair}>
          Sair
        </button>
      </header>

      <hr />

      <section>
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
          <select
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
          >
            <option value="">Selecione uma categoria</option>

            {categorias.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <label>Como você está se sentindo?</label>
          <select
            value={humor}
            onChange={(e) => setHumor(e.target.value)}
          >
            <option value="">Selecione seu humor</option>

            {humores.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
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

              <img
                src={fotoPreview}
                alt="Pré-visualização da fotografia selecionada"
                style={{
                  width: '100%',
                  maxWidth: '320px',
                  borderRadius: '10px',
                  display: 'block',
                }}
              />

              <button
                type="button"
                onClick={() => setFotoArquivo(null)}
              >
                Retirar fotografia selecionada
              </button>
            </div>
          )}

          {editando !== null &&
            !fotoArquivo &&
            momentos.find((item) => item.id === editando)?.foto_assinada && (
              <div>
                <p>Fotografia atual:</p>

                <img
                  src={
                    momentos.find((item) => item.id === editando)
                      .foto_assinada
                  }
                  alt="Fotografia atual da lembrança"
                  style={{
                    width: '100%',
                    maxWidth: '320px',
                    borderRadius: '10px',
                    display: 'block',
                  }}
                />

                <small>
                  Se não escolher outra foto, esta será mantida.
                </small>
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

        {mensagem && <p style={{ color: 'green' }}>{mensagem}</p>}
        {erro && <p style={{ color: 'red' }}>{erro}</p>}
      </section>

      <hr />

      <section>
        <h2>Minhas lembranças</h2>

        <label>Pesquisar</label>
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por título ou texto..."
        />

        <label>Data inicial</label>
        <input
          type="date"
          value={dataInicial}
          onChange={(e) => setDataInicial(e.target.value)}
        />

        <label>Data final</label>
        <input
          type="date"
          value={dataFinal}
          onChange={(e) => setDataFinal(e.target.value)}
        />

        <label>Filtrar por categoria</label>
        <select
          value={filtroCategoria}
          onChange={(e) => setFiltroCategoria(e.target.value)}
        >
          <option value="">Todas as categorias</option>

          {categorias.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <label>Filtrar por humor</label>
        <select
          value={filtroHumor}
          onChange={(e) => setFiltroHumor(e.target.value)}
        >
          <option value="">Todos os humores</option>

          {humores.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => {
            setBusca('')
            setDataInicial('')
            setDataFinal('')
            setFiltroCategoria('')
            setFiltroHumor('')
          }}
        >
          Limpar filtros
        </button>

        <p>{momentosFiltrados.length} lembrança(s) encontrada(s).</p>

        {momentosFiltrados.length === 0 ? (
          <p>Nenhuma lembrança encontrada.</p>
        ) : (
          momentosFiltrados.map((momento) => (
            <article
              key={momento.id}
              style={{
                border: '1px solid #ccc',
                borderRadius: '12px',
                padding: '15px',
                margin: '15px 0',
              }}
            >
              <h3>{momento.titulo}</h3>

              <small>
                {new Date(momento.created_at).toLocaleString('pt-BR')}
              </small>

              {momento.categoria && <p>Categoria: {momento.categoria}</p>}
              {momento.humor && <p>Humor: {momento.humor}</p>}

              <p style={{ whiteSpace: 'pre-wrap' }}>{momento.momentos}</p>

              {momento.foto_assinada && (
                <img
                  src={momento.foto_assinada}
                  alt={`Fotografia da lembrança: ${momento.titulo}`}
                  style={{
                    width: '100%',
                    maxWidth: '420px',
                    borderRadius: '10px',
                    display: 'block',
                    marginTop: '10px',
                  }}
                />
              )}

              <button
                type="button"
                onClick={() => iniciarEdicao(momento)}
              >
                Editar
              </button>

              <button
                type="button"
                onClick={() => excluirMomento(momento.id)}
              >
                Excluir
              </button>
            </article>
          ))
        )}
      </section>
    </main>
  )
}

export default App