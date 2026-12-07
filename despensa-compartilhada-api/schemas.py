from pydantic import BaseModel
import datetime

# O que esperamos receber quando alguém for criar um grupo
class GrupoCreate(BaseModel):
    nome: str
    tipo: str

# O que a API vai devolver (incluindo o ID que o banco gerou)
class GrupoResponse(BaseModel):
    id: int
    nome: str
    tipo: str

    class Config:
        from_attributes = True  # Permite que o Pydantic leia dados direto do SQLAlchemy

# Para criar um produto novo (ex: Água, Leite)
class ProdutoCreate(BaseModel):
    nome: str

class ProdutoResponse(BaseModel):
    id: int
    nome: str
    
    class Config:
        from_attributes = True

class UsuarioCreate(BaseModel):
    nome: str
    email: str
    senha: str

class UsuarioResponse(BaseModel):
    id: int
    nome: str
    email: str

    class Config:
        from_attributes = True

class LoginRequest(BaseModel):
    email: str
    senha: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    usuario: UsuarioResponse

# Para movimentar o estoque (ex: adicionar +3 ou consumir -1)
class MovimentoEstoque(BaseModel):
    grupo_id: int
    produto_id: int
    usuario_id: int
    quantidade_alterada: int  # Pode ser positiva (comprou) ou negativa (consumiu)

class TransacaoResponse(BaseModel):
    id: int
    grupo_id: int
    produto_id: int
    usuario_id: int
    quantidade_alterada: int
    quantidade_resultante: int
    data_hora: datetime.datetime

    class Config:
        from_attributes = True

class MembroGrupoCreate(BaseModel):
    usuario_id: int
    grupo_id: int
    papel: str = "Membro" # Define um valor padrão

class ItemEstoqueResponse(BaseModel):
    produto_id: int
    nome: str
    quantidade: int

class ConvidarMembroRequest(BaseModel):
    grupo_id: int
    email: str
    papel: str = "Membro"