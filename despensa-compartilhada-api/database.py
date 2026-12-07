from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# URL do banco de dados (SQLite local para facilitar o desenvolvimento inicial)
SQLALCHEMY_DATABASE_URL = "sqlite:///./despensa.db"

# O 'check_same_thread' é necessário apenas para o SQLite no FastAPI
engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)

# Cria a fábrica de sessões (substitui a necessidade de abrir conexões SQL manualmente)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Classe base para os seus models (você já usou isso no models.py)
Base = declarative_base()