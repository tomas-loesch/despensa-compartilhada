from fastapi import FastAPI, Depends, HTTPException, status
from sqlalchemy.orm import Session
import models, schemas
from database import engine, SessionLocal
from typing import List
import auth
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

# Isso diz ao SQLAlchemy para criar as tabelas no banco de dados
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="API Despensa Compartilhada")

# Função para abrir e fechar a conexão com o banco a cada requisição
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

security = HTTPBearer()

def get_usuario_atual(
    credenciais: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    token = credenciais.credentials
    payload = auth.decodificar_token(token)

    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido ou expirado."
        )

    usuario = db.query(models.Usuario).filter(models.Usuario.id == int(payload["sub"])).first()
    if not usuario:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário não encontrado."
        )

    return usuario

@app.get("/")
def read_root():
    return {"mensagem": "API da Despensa rodando perfeitamente!"}

# Rota para criar um novo grupo
@app.post("/grupos/", response_model=schemas.GrupoResponse)
def criar_grupo(
    grupo: schemas.GrupoCreate,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    novo_grupo = models.Grupo(nome=grupo.nome, tipo=grupo.tipo)
    db.add(novo_grupo)
    db.commit()
    db.refresh(novo_grupo)
    return novo_grupo

# 1. Nova rota para cadastrar usuário
@app.post("/usuarios/", response_model=schemas.UsuarioResponse)
def criar_usuario(usuario: schemas.UsuarioCreate, db: Session = Depends(get_db)):
    # Verifica se o e-mail já está cadastrado
    existente = db.query(models.Usuario).filter(models.Usuario.email == usuario.email).first()
    if existente:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Este e-mail já está cadastrado."
        )

    novo_usuario = models.Usuario(
        nome=usuario.nome,
        email=usuario.email,
        senha_hash=auth.gerar_hash_senha(usuario.senha)
    )
    db.add(novo_usuario)
    db.commit()
    db.refresh(novo_usuario)
    return novo_usuario

@app.post("/login", response_model=schemas.TokenResponse)
def fazer_login(credenciais: schemas.LoginRequest, db: Session = Depends(get_db)):
    usuario = db.query(models.Usuario).filter(models.Usuario.email == credenciais.email).first()

    if not usuario or not auth.verificar_senha(credenciais.senha, usuario.senha_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha incorretos."
        )

    token = auth.criar_token_acesso({"sub": str(usuario.id), "email": usuario.email})

    return {
        "access_token": token,
        "token_type": "bearer",
        "usuario": usuario
    }

# Rota para cadastrar um produto no sistema
@app.post("/produtos/", response_model=schemas.ProdutoResponse)
def criar_produto(
    produto: schemas.ProdutoCreate,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    novo_produto = models.Produto(nome=produto.nome)
    db.add(novo_produto)
    db.commit()
    db.refresh(novo_produto)
    return novo_produto

@app.post("/grupos/membros/")
def adicionar_membro(
    membro: schemas.MembroGrupoCreate,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    novo_membro = models.Membro_Grupo(
        usuario_id=usuario_atual.id, # Usa o ID do token, não o do body
        grupo_id=membro.grupo_id,
        papel=membro.papel
    )
    db.add(novo_membro)
    db.commit()
    return {"mensagem": "Membro adicionado ao grupo com sucesso!"}

@app.post("/grupos/convidar")
def convidar_membro(
    convite: schemas.ConvidarMembroRequest,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    # Garante que quem está convidando faz parte do grupo
    remetente_valido = db.query(models.Membro_Grupo).filter(
        models.Membro_Grupo.grupo_id == convite.grupo_id,
        models.Membro_Grupo.usuario_id == usuario_atual.id
    ).first()
    if not remetente_valido:
        raise HTTPException(status_code=403, detail="Você não tem permissão neste grupo.")

    grupo = db.query(models.Grupo).filter(models.Grupo.id == convite.grupo_id).first()
    if not grupo:
        raise HTTPException(status_code=404, detail="Grupo não encontrado.")
    if grupo.tipo != "Compartilhado":
        raise HTTPException(status_code=400, detail="Não é possível convidar membros para um grupo Privado.")

    email_limpo = convite.email.strip().lower()
    usuario_convidado = db.query(models.Usuario).filter(models.Usuario.email == email_limpo).first()
    if not usuario_convidado:
        raise HTTPException(status_code=404, detail="Nenhum usuário encontrado com este e-mail.")

    ja_membro = db.query(models.Membro_Grupo).filter(
        models.Membro_Grupo.grupo_id == convite.grupo_id,
        models.Membro_Grupo.usuario_id == usuario_convidado.id
    ).first()
    if ja_membro:
        raise HTTPException(status_code=400, detail="Este usuário já faz parte do grupo.")

    novo_membro = models.Membro_Grupo(
        usuario_id=usuario_convidado.id,
        grupo_id=convite.grupo_id,
        papel=convite.papel
    )
    db.add(novo_membro)
    db.commit()
    return {"mensagem": f"{usuario_convidado.nome} foi adicionado ao grupo {grupo.nome}!"}

# Rota principal do app: Adicionar ou Consumir estoque
@app.post("/estoque/movimentar")
def movimentar_estoque(
    movimento: schemas.MovimentoEstoque,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    # Usa usuario_atual.id vindo do JWT (ignora o movimento.usuario_id)
    membro_valido = db.query(models.Membro_Grupo).filter(
        models.Membro_Grupo.grupo_id == movimento.grupo_id,
        models.Membro_Grupo.usuario_id == usuario_atual.id
    ).first()

    if not membro_valido:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ação negada: Você não tem permissão para alterar o estoque deste grupo."
        )

    item_estoque = db.query(models.Estoque).filter(
        models.Estoque.grupo_id == movimento.grupo_id,
        models.Estoque.produto_id == movimento.produto_id
    ).first()

    quantidade_atual = item_estoque.quantidade if item_estoque else 0
    nova_quantidade = quantidade_atual + movimento.quantidade_alterada

    if nova_quantidade < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O estoque não pode ficar negativo."
        )

    if not item_estoque:
        item_estoque = models.Estoque(
            grupo_id=movimento.grupo_id,
            produto_id=movimento.produto_id,
            quantidade=nova_quantidade
        )
        db.add(item_estoque)
    else:
        item_estoque.quantidade = nova_quantidade

    nova_transacao = models.Transacao(
        grupo_id=movimento.grupo_id,
        produto_id=movimento.produto_id,
        usuario_id=usuario_atual.id, # Registra quem realmente fez a ação pelo JWT
        quantidade_alterada=movimento.quantidade_alterada,
        quantidade_resultante=item_estoque.quantidade
    )
    db.add(nova_transacao)

    db.commit()
    db.refresh(item_estoque)
    return {"mensagem": "Estoque atualizado e transação registrada!", "nova_quantidade": item_estoque.quantidade}

# Nova Rota: Puxar o feed de histórico da casa
@app.get("/estoque/historico/{grupo_id}", response_model=List[schemas.TransacaoResponse])
def ver_historico(
    grupo_id: int,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    membro_valido = db.query(models.Membro_Grupo).filter(
        models.Membro_Grupo.grupo_id == grupo_id,
        models.Membro_Grupo.usuario_id == usuario_atual.id
    ).first()
    if not membro_valido:
        raise HTTPException(status_code=403, detail="Acesso negado a este grupo.")

    resultados = (
        db.query(
            models.Transacao.id,
            models.Produto.nome.label("produto_nome"),
            models.Usuario.nome.label("usuario_nome"),
            models.Transacao.quantidade_alterada,
            models.Transacao.quantidade_resultante,
            models.Transacao.data_hora,
        )
        .join(models.Produto, models.Transacao.produto_id == models.Produto.id)
        .join(models.Usuario, models.Transacao.usuario_id == models.Usuario.id)
        .filter(models.Transacao.grupo_id == grupo_id)
        .order_by(models.Transacao.data_hora.desc())
        .limit(50)
        .all()
    )

    return [
        {
            "id": r.id,
            "produto_nome": r.produto_nome,
            "usuario_nome": r.usuario_nome,
            "quantidade_alterada": r.quantidade_alterada,
            "quantidade_resultante": r.quantidade_resultante,
            "data_hora": r.data_hora,
        }
        for r in resultados
    ]

@app.get("/estoque/{grupo_id}/{produto_id}")
def ver_estoque_item(grupo_id: int, produto_id: int, db: Session = Depends(get_db)):
    item = db.query(models.Estoque).filter(
        models.Estoque.grupo_id == grupo_id,
        models.Estoque.produto_id == produto_id
    ).first()
    
    if not item:
        return {"quantidade": 0}
        
    return {"quantidade": item.quantidade}

@app.get("/estoque/{grupo_id}", response_model=List[schemas.ItemEstoqueResponse])
def listar_estoque_grupo(
    grupo_id: int,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    membro_valido = db.query(models.Membro_Grupo).filter(
        models.Membro_Grupo.grupo_id == grupo_id,
        models.Membro_Grupo.usuario_id == usuario_atual.id
    ).first()
    if not membro_valido:
        raise HTTPException(status_code=403, detail="Acesso negado a este grupo.")

    resultados = (
        db.query(
            models.Estoque.produto_id,
            models.Produto.nome,
            models.Estoque.quantidade
        )
        .join(models.Produto, models.Estoque.produto_id == models.Produto.id)
        .filter(models.Estoque.grupo_id == grupo_id)
        .all()
    )

    return [
        {"produto_id": r.produto_id, "nome": r.nome, "quantidade": r.quantidade}
        for r in resultados
    ]

@app.get("/usuarios/{usuario_id}/grupos", response_model=List[schemas.GrupoResponse])
def listar_grupos_usuario(
    usuario_id: int,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    if usuario_atual.id != usuario_id:
        raise HTTPException(status_code=403, detail="Você só pode visualizar os seus próprios grupos.")

    return (
        db.query(models.Grupo)
        .join(models.Membro_Grupo, models.Grupo.id == models.Membro_Grupo.grupo_id)
        .filter(models.Membro_Grupo.usuario_id == usuario_atual.id)
        .all()
    )

@app.put("/estoque/{grupo_id}/{produto_id}")
def editar_produto_grupo(
    grupo_id: int,
    produto_id: int,
    dados: schemas.ProdutoCreate,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    # Verifica se o usuário faz parte do grupo
    membro_valido = db.query(models.Membro_Grupo).filter(
        models.Membro_Grupo.grupo_id == grupo_id,
        models.Membro_Grupo.usuario_id == usuario_atual.id
    ).first()
    if not membro_valido:
        raise HTTPException(status_code=403, detail="Acesso negado a este grupo.")

    produto = db.query(models.Produto).filter(models.Produto.id == produto_id).first()
    if not produto:
        raise HTTPException(status_code=404, detail="Produto não encontrado.")

    produto.nome = dados.nome.strip()
    db.commit()
    db.refresh(produto)
    return {"mensagem": "Produto atualizado!", "nome": produto.nome}

@app.delete("/estoque/{grupo_id}/{produto_id}")
def remover_produto_grupo(
    grupo_id: int,
    produto_id: int,
    db: Session = Depends(get_db),
    usuario_atual: models.Usuario = Depends(get_usuario_atual)
):
    membro_valido = db.query(models.Membro_Grupo).filter(
        models.Membro_Grupo.grupo_id == grupo_id,
        models.Membro_Grupo.usuario_id == usuario_atual.id
    ).first()
    if not membro_valido:
        raise HTTPException(status_code=403, detail="Acesso negado a este grupo.")

    item_estoque = db.query(models.Estoque).filter(
        models.Estoque.grupo_id == grupo_id,
        models.Estoque.produto_id == produto_id
    ).first()
    if not item_estoque:
        raise HTTPException(status_code=404, detail="Item não encontrado neste grupo.")

    db.delete(item_estoque)
    db.commit()
    return {"mensagem": "Produto removido da despensa!"}