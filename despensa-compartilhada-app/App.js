import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Alert,
  FlatList,
  TextInput,
  Keyboard,
  ScrollView,
  Modal,
  ActivityIndicator
} from 'react-native';

const API_URL = 'https://despensa-api-3o4p.onrender.com';

export default function App() {
  // Estados de Autenticação
  const [usuario, setUsuario] = useState(null);
  const [token, setToken] = useState(null);
  const [carregandoSessao, setCarregandoSessao] = useState(true);
  const [modoCadastro, setModoCadastro] = useState(false);
  const [nomeAuth, setNomeAuth] = useState('');
  const [emailAuth, setEmailAuth] = useState('');
  const [senhaAuth, setSenhaAuth] = useState('');

  // Estados da Despensa
  const [grupos, setGrupos] = useState([]);
  const [grupoAtual, setGrupoAtual] = useState(null);
  const [itens, setItens] = useState([]);
  const [novoProduto, setNovoProduto] = useState('');

  // Estados para o modal de criar novo grupo
  const [modalVisivel, setModalVisivel] = useState(false);
  const [nomeNovoGrupo, setNomeNovoGrupo] = useState('');
  const [tipoNovoGrupo, setTipoNovoGrupo] = useState('Compartilhado');
  const [modalConviteVisivel, setModalConviteVisivel] = useState(false);
  const [emailConvite, setEmailConvite] = useState('');

  // Estados para o modal de editar/remover produto
  const [modalEditarVisivel, setModalEditarVisivel] = useState(false);
  const [produtoEditando, setProdutoEditando] = useState(null);
  const [nomeEditando, setNomeEditando] = useState('');

  // Estados para o modal de histórico
  const [modalHistoricoVisivel, setModalHistoricoVisivel] = useState(false);
  const [historico, setHistorico] = useState([]);

  useEffect(() => {
    const carregarSessaoSalva = async () => {
      try {
        const tokenSalvo = await AsyncStorage.getItem('@despensa_token');
        const usuarioSalvo = await AsyncStorage.getItem('@despensa_usuario');

        if (tokenSalvo && usuarioSalvo) {
          setToken(tokenSalvo);
          setUsuario(JSON.parse(usuarioSalvo));
        }
      } catch (erro) {
        console.error("Erro ao restaurar sessão:", erro);
      } finally {
        setCarregandoSessao(false);
      }
    };

    carregarSessaoSalva();
  }, []);

  // --- FUNÇÕES DE AUTENTICAÇÃO ---
  const autenticar = async () => {
    const emailLimpo = emailAuth.trim().toLowerCase();
    const senhaLimpa = senhaAuth.trim();

    if (!emailLimpo || !senhaLimpa || (modoCadastro && !nomeAuth.trim())) {
      Alert.alert("Campos obrigatórios", "Preencha todos os campos.");
      return;
    }

    try {
      if (modoCadastro) {
        // 1. Cadastra o usuário
        const respCadastro = await fetch(`${API_URL}/usuarios/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: nomeAuth.trim(),
            email: emailLimpo,
            senha: senhaLimpa,
          }),
        });

        if (!respCadastro.ok) {
          const erro = await respCadastro.json();
          Alert.alert("Erro no Cadastro", erro.detail || "Não foi possível criar a conta.");
          return;
        }
      }

      // 2. Faz o login (tanto para login direto quanto logo após o cadastro)
      const respLogin = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailLimpo,
          senha: senhaLimpa,
        }),
      });

      if (respLogin.ok) {
        const dados = await respLogin.json();
        await AsyncStorage.setItem('@despensa_token', dados.access_token);
        await AsyncStorage.setItem('@despensa_usuario', JSON.stringify(dados.usuario));

        setToken(dados.access_token);
        setUsuario(dados.usuario);
        setSenhaAuth('');
        Keyboard.dismiss();
      } else {
        const erro = await respLogin.json();
        Alert.alert("Erro no Login", erro.detail || "E-mail ou senha inválidos.");
      }
    } catch (erro) {
      Alert.alert("Erro de Rede", "Não foi possível conectar à API.");
    }
  };

  const fazerLogout = async () => {
    try {
      await AsyncStorage.multiRemove(['@despensa_token', '@despensa_usuario']);
    } catch (erro) {
      console.error("Erro ao limpar sessão:", erro);
    }
    setUsuario(null);
    setToken(null);
    setGrupos([]);
    setGrupoAtual(null);
    setItens([]);
  };

  // --- FUNÇÕES DA DESPENSA ---
  const carregarGrupos = async (selecionarId = null) => {
    if (!usuario) return;
    try {
      const resposta = await fetch(`${API_URL}/usuarios/${usuario.id}/grupos`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resposta.ok) {
        const dados = await resposta.json();
        setGrupos(dados);

        if (dados.length > 0) {
          if (selecionarId) {
            const encontrado = dados.find((g) => g.id === selecionarId);
            setGrupoAtual(encontrado || dados[0]);
          } else if (!grupoAtual) {
            setGrupoAtual(dados[0]);
          }
        } else {
          setGrupoAtual(null);
          setItens([]);
        }
      }
    } catch (erro) {
      console.error("Erro ao carregar grupos:", erro);
    }
  };

  const carregarEstoque = async (grupoId) => {
    if (!grupoId) return;
    try {
      const resposta = await fetch(`${API_URL}/estoque/${grupoId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resposta.ok) {
        const dados = await resposta.json();
        setItens(dados);
      }
    } catch (erro) {
      console.error("Erro ao carregar estoque:", erro);
    }
  };

  useEffect(() => {
    if (usuario) {
      carregarGrupos();
    }
  }, [usuario]);

  useEffect(() => {
    if (grupoAtual) {
      carregarEstoque(grupoAtual.id);
    }
  }, [grupoAtual]);

  const movimentarEstoque = async (produtoId, valor) => {
    if (!grupoAtual || !usuario) return;
    try {
      const resposta = await fetch(`${API_URL}/estoque/movimentar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          grupo_id: grupoAtual.id,
          produto_id: produtoId,
          usuario_id: usuario.id,
          quantidade_alterada: valor,
        }),
      });

      if (resposta.ok) {
        carregarEstoque(grupoAtual.id);
      } else {
        const erro = await resposta.json();
        Alert.alert("Atenção", erro.detail || "Não foi possível alterar o estoque.");
      }
    } catch (erro) {
      Alert.alert("Erro de Rede", "Não foi possível conectar à API.");
    }
  };

  const adicionarNovoProduto = async () => {
    const nomeLimpo = novoProduto.trim();
    if (!nomeLimpo || !grupoAtual) return;

    try {
      const respProduto = await fetch(`${API_URL}/produtos/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ nome: nomeLimpo }),
      });

      if (!respProduto.ok) {
        Alert.alert("Erro", "Não foi possível criar o produto.");
        return;
      }

      const produtoCriado = await respProduto.json();
      await movimentarEstoque(produtoCriado.id, 1);

      setNovoProduto('');
      Keyboard.dismiss();
    } catch (erro) {
      Alert.alert("Erro de Rede", "Não foi possível conectar à API.");
    }
  };

  const criarNovoGrupo = async () => {
    const nomeLimpo = nomeNovoGrupo.trim();
    if (!nomeLimpo || !usuario) return;

    try {
      const respGrupo = await fetch(`${API_URL}/grupos/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ nome: nomeLimpo, tipo: tipoNovoGrupo }),
      });

      if (!respGrupo.ok) {
        Alert.alert("Erro", "Não foi possível criar o grupo.");
        return;
      }

      const grupoCriado = await respGrupo.json();

      await fetch(`${API_URL}/grupos/membros/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          usuario_id: usuario.id,
          grupo_id: grupoCriado.id,
          papel: 'Dono',
        }),
      });

      setNomeNovoGrupo('');
      setModalVisivel(false);
      carregarGrupos(grupoCriado.id);
    } catch (erro) {
      Alert.alert("Erro de Rede", "Não foi possível conectar à API.");
    }
  };

  const convidarMembro = async () => {
    const emailLimpo = emailConvite.trim().toLowerCase();
    if (!emailLimpo || !grupoAtual) return;

    try {
      const resposta = await fetch(`${API_URL}/grupos/convidar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          grupo_id: grupoAtual.id,
          email: emailLimpo,
        }),
      });

      const dados = await resposta.json();

      if (resposta.ok) {
        Alert.alert("Sucesso", dados.mensagem);
        setEmailConvite('');
        setModalConviteVisivel(false);
      } else {
        Alert.alert("Não foi possível convidar", dados.detail || "Verifique o e-mail informado.");
      }
    } catch (erro) {
      Alert.alert("Erro de Rede", "Não foi possível conectar à API.");
    }
  };

  const abrirModalEditar = (item) => {
    setProdutoEditando(item);
    setNomeEditando(item.nome);
    setModalEditarVisivel(true);
  };

  const salvarEdicaoProduto = async () => {
    const nomeLimpo = nomeEditando.trim();
    if (!nomeLimpo || !produtoEditando || !grupoAtual) return;

    try {
      const resposta = await fetch(
        `${API_URL}/estoque/${grupoAtual.id}/${produtoEditando.produto_id}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ nome: nomeLimpo }),
        }
      );

      if (resposta.ok) {
        setModalEditarVisivel(false);
        carregarEstoque(grupoAtual.id);
      } else {
        const erro = await resposta.json();
        Alert.alert("Erro", erro.detail || "Não foi possível editar o produto.");
      }
    } catch (erro) {
      Alert.alert("Erro de Rede", "Não foi possível conectar à API.");
    }
  };

  const confirmarRemocaoProduto = () => {
    if (!produtoEditando || !grupoAtual) return;

    Alert.alert(
      "Remover Produto",
      `Tem certeza que deseja remover "${produtoEditando.nome}" desta despensa?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Remover",
          style: "destructive",
          onPress: async () => {
            try {
              const resposta = await fetch(
                `${API_URL}/estoque/${grupoAtual.id}/${produtoEditando.produto_id}`,
                {
                  method: 'DELETE',
                  headers: { Authorization: `Bearer ${token}` },
                }
              );

              if (resposta.ok) {
                setModalEditarVisivel(false);
                carregarEstoque(grupoAtual.id);
              } else {
                const erro = await resposta.json();
                Alert.alert("Erro", erro.detail || "Não foi possível remover o produto.");
              }
            } catch (erro) {
              Alert.alert("Erro de Rede", "Não foi possível conectar à API.");
            }
          },
        },
      ]
    );
  };

  const abrirHistorico = async () => {
    if (!grupoAtual) return;
    try {
      const resposta = await fetch(`${API_URL}/estoque/historico/${grupoAtual.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (resposta.ok) {
        const dados = await resposta.json();
        setHistorico(dados);
        setModalHistoricoVisivel(true);
      } else {
        Alert.alert("Erro", "Não foi possível carregar o histórico.");
      }
    } catch (erro) {
      Alert.alert("Erro de Rede", "Não foi possível conectar à API.");
    }
  };

  const formatarDataHora = (dataIso) => {
    const dataUtc = dataIso.endsWith('Z') ? dataIso : `${dataIso}Z`;
    const data = new Date(dataUtc);
    return data.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };


  // --- TELA DE LOGIN / CADASTRO ---
  if (carregandoSessao) {
    return (
      <View style={styles.authContainer}>
        <ActivityIndicator size="large" color="#2196f3" />
      </View>
    );
  }

  if (!usuario) {
    return (
      <View style={styles.authContainer}>
        <Text style={styles.authTitulo}>Despensa Compartilhada</Text>
        <Text style={styles.authSubtitulo}>
          {modoCadastro ? 'Crie sua conta para começar' : 'Entre na sua conta'}
        </Text>

        {modoCadastro && (
          <TextInput
            style={styles.authInput}
            placeholder="Seu nome"
            value={nomeAuth}
            onChangeText={setNomeAuth}
            placeholderTextColor="#888"
          />
        )}

        <TextInput
          style={styles.authInput}
          placeholder="E-mail"
          keyboardType="email-address"
          autoCapitalize="none"
          value={emailAuth}
          onChangeText={setEmailAuth}
          placeholderTextColor="#888"
        />

        <TextInput
          style={styles.authInput}
          placeholder="Senha"
          secureTextEntry
          value={senhaAuth}
          onChangeText={setSenhaAuth}
          placeholderTextColor="#888"
        />

        <TouchableOpacity style={styles.authBotao} onPress={autenticar}>
          <Text style={styles.authTextoBotao}>
            {modoCadastro ? 'Cadastrar e Entrar' : 'Entrar'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.authLink}
          onPress={() => setModoCadastro(!modoCadastro)}
        >
          <Text style={styles.authTextoLink}>
            {modoCadastro ? 'Já tem conta? Fazer login' : 'Não tem conta? Criar agora'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // --- TELA PRINCIPAL DA DESPENSA ---
  return (
    <View style={styles.container}>
      <View style={styles.topoHeader}>
        <View>
          <Text style={styles.titulo} numberOfLines={1}>
            {grupoAtual ? grupoAtual.nome : 'Minha Despensa'}
          </Text>
          <Text style={styles.infoTopo}>
            Olá, {usuario.nome} {grupoAtual ? `• ${grupoAtual.tipo}` : ''}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {grupoAtual && grupoAtual.tipo === 'Compartilhado' && (
            <TouchableOpacity
              style={styles.botaoConvidar}
              onPress={() => setModalConviteVisivel(true)}
            >
              <Text style={styles.textoConvidar}>+ Convidar</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.botaoSair} onPress={fazerLogout}>
            <Text style={styles.textoSair}>Sair</Text>
          </TouchableOpacity>

          {grupoAtual && (
            <TouchableOpacity style={styles.botaoHistorico} onPress={abrirHistorico}>
              <Text style={styles.textoHistorico}>Histórico</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Seletor horizontal de grupos */}
      <View style={styles.containerGrupos}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {grupos.map((g) => {
            const ativo = grupoAtual && grupoAtual.id === g.id;
            return (
              <TouchableOpacity
                key={g.id}
                style={[styles.chipGrupo, ativo && styles.chipGrupoAtivo]}
                onPress={() => setGrupoAtual(g)}
              >
                <Text style={[styles.textoChip, ativo && styles.textoChipAtivo]}>
                  {g.nome}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={styles.chipNovoGrupo}
            onPress={() => setModalVisivel(true)}
          >
            <Text style={styles.textoChipNovo}>+ Novo</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Barra para adicionar novo produto */}
      <View style={styles.areaAdicionar}>
        <TextInput
          style={styles.input}
          placeholder="Novo produto (ex: Leite, Café)..."
          value={novoProduto}
          onChangeText={setNovoProduto}
          placeholderTextColor="#888"
        />
        <TouchableOpacity style={styles.botaoAdicionar} onPress={adicionarNovoProduto}>
          <Text style={styles.textoBotaoAdicionar}>Add</Text>
        </TouchableOpacity>
      </View>

      {/* Lista de produtos da despensa */}
      <FlatList
        style={styles.lista}
        data={itens}
        keyExtractor={(item) => item.produto_id.toString()}
        ListEmptyComponent={
          <Text style={styles.vazio}>
            {grupoAtual
              ? 'Nenhum produto neste grupo ainda.'
              : 'Crie seu primeiro grupo tocando em "+ Novo" acima.'}
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.cardProduto}>
            <TouchableOpacity
              style={styles.infoProduto}
              onPress={() => abrirModalEditar(item)}
            >
              <Text style={styles.nomeProduto}>{item.nome}</Text>
              <Text style={styles.qtdProduto}>Qtd: {item.quantidade}</Text>
            </TouchableOpacity>
            <View style={styles.botoesItem}>
              <TouchableOpacity
                style={[
                  styles.botaoMini,
                  item.quantidade <= 0 ? styles.botaoDesabilitado : styles.botaoMenos,
                ]}
                disabled={item.quantidade <= 0}
                onPress={() => movimentarEstoque(item.produto_id, -1)}
              >
                <Text
                  style={[
                    styles.textoBotaoMini,
                    item.quantidade <= 0 && styles.textoBotaoDesabilitado,
                  ]}
                >
                  -1
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.botaoMini, styles.botaoMais]}
                onPress={() => movimentarEstoque(item.produto_id, 1)}
              >
                <Text style={styles.textoBotaoMini}>+1</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      {/* Modal para criar novo grupo */}
      <Modal visible={modalVisivel} transparent animationType="fade">
        <View style={styles.modalFundo}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitulo}>Criar Novo Grupo</Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Nome (ex: Meu Quarto, Casa)"
              value={nomeNovoGrupo}
              onChangeText={setNomeNovoGrupo}
              placeholderTextColor="#888"
            />

            <View style={styles.seletorTipo}>
              {['Privado', 'Compartilhado'].map((tipo) => (
                <TouchableOpacity
                  key={tipo}
                  style={[
                    styles.botaoTipo,
                    tipoNovoGrupo === tipo && styles.botaoTipoAtivo,
                  ]}
                  onPress={() => setTipoNovoGrupo(tipo)}
                >
                  <Text
                    style={[
                      styles.textoTipo,
                      tipoNovoGrupo === tipo && styles.textoTipoAtivo,
                    ]}
                  >
                    {tipo}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalAcoes}>
              <TouchableOpacity
                style={styles.botaoCancelar}
                onPress={() => setModalVisivel(false)}
              >
                <Text style={styles.textoCancelar}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.botaoSalvar} onPress={criarNovoGrupo}>
                <Text style={styles.textoSalvar}>Criar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Modal para convidar membro */}
      <Modal visible={modalConviteVisivel} transparent animationType="fade">
        <View style={styles.modalFundo}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitulo}>Convidar para {grupoAtual?.nome}</Text>

            <TextInput
              style={styles.modalInput}
              placeholder="E-mail da pessoa"
              keyboardType="email-address"
              autoCapitalize="none"
              value={emailConvite}
              onChangeText={setEmailConvite}
              placeholderTextColor="#888"
            />

            <View style={styles.modalAcoes}>
              <TouchableOpacity
                style={styles.botaoCancelar}
                onPress={() => setModalConviteVisivel(false)}
              >
                <Text style={styles.textoCancelar}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.botaoSalvar} onPress={convidarMembro}>
                <Text style={styles.textoSalvar}>Convidar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Modal para editar ou remover produto */}
      <Modal visible={modalEditarVisivel} transparent animationType="fade">
        <View style={styles.modalFundo}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitulo}>Editar Produto</Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Nome do produto"
              value={nomeEditando}
              onChangeText={setNomeEditando}
              placeholderTextColor="#888"
            />

            <View style={styles.modalAcoesEditar}>
              <TouchableOpacity
                style={styles.botaoRemover}
                onPress={confirmarRemocaoProduto}
              >
                <Text style={styles.textoRemover}>Remover</Text>
              </TouchableOpacity>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  style={styles.botaoCancelar}
                  onPress={() => setModalEditarVisivel(false)}
                >
                  <Text style={styles.textoCancelar}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.botaoSalvar} onPress={salvarEdicaoProduto}>
                  <Text style={styles.textoSalvar}>Salvar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal de Histórico de Movimentações */}
      <Modal visible={modalHistoricoVisivel} transparent animationType="slide">
        <View style={styles.modalFundo}>
          <View style={[styles.modalCard, { maxHeight: '80%' }]}>
            <View style={styles.modalHeaderHistorico}>
              <Text style={styles.modalTitulo}>Histórico • {grupoAtual?.nome}</Text>
              <TouchableOpacity onPress={() => setModalHistoricoVisivel(false)}>
                <Text style={styles.textoFechar}>Fechar</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={historico}
              keyExtractor={(item) => item.id.toString()}
              ListEmptyComponent={
                <Text style={styles.vazio}>Nenhuma movimentação registrada ainda.</Text>
              }
              renderItem={({ item }) => {
                const positivo = item.quantidade_alterada > 0;
                return (
                  <View style={styles.itemHistorico}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.produtoHistorico}>{item.produto_nome}</Text>
                      <Text style={styles.detalheHistorico}>
                        {item.usuario_nome} • {formatarDataHora(item.data_hora)}
                      </Text>
                    </View>

                    <View style={{ alignItems: 'flex-end' }}>
                      <Text
                        style={[
                          styles.deltaHistorico,
                          { color: positivo ? '#4caf50' : '#ff5252' },
                        ]}
                      >
                        {positivo ? `+${item.quantidade_alterada}` : item.quantidade_alterada}
                      </Text>
                      <Text style={styles.saldoHistorico}>
                        Saldo: {item.quantidade_resultante}
                      </Text>
                    </View>
                  </View>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  // Estilos de Autenticação
  authContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  authTitulo: { fontSize: 28, fontWeight: 'bold', color: '#333', textAlign: 'center' },
  authSubtitulo: { fontSize: 15, color: '#777', textAlign: 'center', marginBottom: 30, marginTop: 6 },
  authInput: {
    backgroundColor: '#fff',
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderRadius: 10,
    fontSize: 16,
    marginBottom: 12,
    elevation: 1,
    color: '#333',
  },
  authBotao: {
    backgroundColor: '#2196f3',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
    elevation: 2,
  },
  authTextoBotao: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  authLink: { marginTop: 20, alignItems: 'center' },
  authTextoLink: { color: '#2196f3', fontSize: 15, fontWeight: '600' },

  // Estilos da Despensa
  container: { flex: 1, backgroundColor: '#f5f5f5', paddingTop: 60, paddingHorizontal: 20 },
  topoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  titulo: { fontSize: 26, fontWeight: 'bold', color: '#333' },
  infoTopo: { fontSize: 13, color: '#888', marginTop: 2 },
  botaoSair: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#eee',
  },
  textoSair: { color: '#ff5252', fontWeight: 'bold', fontSize: 14 },
  containerGrupos: { height: 44, marginBottom: 18 },
  chipGrupo: {
    backgroundColor: '#e0e0e0',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
    justifyContent: 'center',
  },
  chipGrupoAtivo: { backgroundColor: '#333' },
  textoChip: { color: '#333', fontWeight: '600', fontSize: 14 },
  textoChipAtivo: { color: '#fff' },
  chipNovoGrupo: {
    borderWidth: 1.5,
    borderColor: '#2196f3',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    justifyContent: 'center',
  },
  botaoConvidar: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#e3f2fd',
  },
  textoConvidar: { color: '#2196f3', fontWeight: 'bold', fontSize: 14 },
  textoChipNovo: { color: '#2196f3', fontWeight: 'bold', fontSize: 14 },
  areaAdicionar: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  input: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    fontSize: 16,
    elevation: 1,
    color: '#333',
  },
  botaoAdicionar: {
    backgroundColor: '#2196f3',
    paddingHorizontal: 18,
    justifyContent: 'center',
    borderRadius: 8,
    elevation: 1,
  },
  textoBotaoAdicionar: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  lista: { width: '100%' },
  vazio: { color: '#999', textAlign: 'center', marginTop: 30, fontSize: 16 },
  cardProduto: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 2,
  },
  infoProduto: { flex: 1 },
  nomeProduto: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  qtdProduto: { fontSize: 15, color: '#666', marginTop: 2 },
  botoesItem: { flexDirection: 'row', gap: 10 },
  botaoMini: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoMenos: { backgroundColor: '#ff5252' },
  botaoMais: { backgroundColor: '#4caf50' },
  botaoDesabilitado: { backgroundColor: '#e0e0e0' },
  textoBotaoMini: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  textoBotaoDesabilitado: { color: '#9e9e9e' },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: { backgroundColor: '#fff', borderRadius: 12, padding: 20 },
  modalTitulo: { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 15 },
  modalInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 15,
    color: '#333',
  },
  seletorTipo: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  botaoTipo: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccc',
    alignItems: 'center',
  },
  botaoTipoAtivo: { backgroundColor: '#333', borderColor: '#333' },
  textoTipo: { color: '#555', fontWeight: '600' },
  textoTipoAtivo: { color: '#fff' },
  modalAcoes: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  botaoCancelar: { paddingVertical: 10, paddingHorizontal: 16 },
  textoCancelar: { color: '#777', fontSize: 16 },
  botaoSalvar: {
    backgroundColor: '#2196f3',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  textoSalvar: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  modalAcoesEditar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  botaoRemover: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#ffebee',
  },
  textoRemover: { color: '#ff5252', fontWeight: 'bold', fontSize: 15 },

  botaoHistorico: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#ede7f6',
  },
  textoHistorico: { color: '#5e35b1', fontWeight: 'bold', fontSize: 13 },
  modalHeaderHistorico: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  textoFechar: { color: '#2196f3', fontWeight: 'bold', fontSize: 15 },
  itemHistorico: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  produtoHistorico: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  detalheHistorico: { fontSize: 12, color: '#777', marginTop: 2 },
  deltaHistorico: { fontSize: 16, fontWeight: 'bold' },
  saldoHistorico: { fontSize: 12, color: '#888', marginTop: 2 },
});