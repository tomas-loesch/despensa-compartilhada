from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from database import Base
import datetime

class Grupo(Base):
    __tablename__ = "grupos"

    id = Column(Integer, primary_key=True, index=True)
    nome = Column(String(50), nullable=False)
    tipo = Column(String(20), nullable=False)

class Usuario(Base):
    __tablename__ = "usuarios"

    id = Column(Integer, primary_key=True, index=True)
    nome = Column(String(50), nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    senha_hash = Column(String(255), nullable=False)

class Membro_Grupo(Base):
    __tablename__ = "membros_grupo"

    usuario_id = Column(Integer, ForeignKey("usuarios.id"), primary_key=True)
    grupo_id = Column(Integer, ForeignKey("grupos.id"), primary_key=True)
    papel = Column(String(20), nullable=False) # Ex: 'Dono' ou 'Membro'

class Produto(Base):
    __tablename__ = "produtos"

    id = Column(Integer, primary_key=True, index=True)
    nome = Column(String(100), nullable=False)

class Estoque(Base):
    __tablename__ = "estoque"

    id = Column(Integer, primary_key=True, index=True)
    grupo_id = Column(Integer, ForeignKey("grupos.id"), nullable=False)
    produto_id = Column(Integer, ForeignKey("produtos.id"), nullable=False)
    quantidade = Column(Integer, default=0)

class Transacao(Base):
    __tablename__ = "transacoes"

    id = Column(Integer, primary_key=True, index=True)
    grupo_id = Column(Integer, ForeignKey("grupos.id"), nullable=False)
    produto_id = Column(Integer, ForeignKey("produtos.id"), nullable=False)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=False)
    quantidade_alterada = Column(Integer, nullable=False) # Guarda se foi +3 ou -1
    quantidade_resultante = Column(Integer, nullable=False)
    data_hora = Column(DateTime, default=datetime.datetime.utcnow) # Pega a hora do servidor automaticamente