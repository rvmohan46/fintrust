import os
from datetime import datetime
from sqlalchemy import create_engine, Column, Integer, Float, String, DateTime, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# Database Configuration
DATABASE_URL = os.environ.get("DATABASE_URL")
if not DATABASE_URL:
    # Vercel serverless requires writing to /tmp for local sqlite storage
    DATABASE_URL = "sqlite:////tmp/fintrust.db"
else:
    # SQLAlchemy requires postgresql:// instead of postgres:// (common in older URLs)
    if DATABASE_URL.startswith("postgres://"):
        DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

class Applicant(Base):
    __tablename__ = "applicants"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    
    # Telecom features
    telecom_recharge_frequency = Column(Float, default=0.0)
    telecom_avg_recharge_amount = Column(Float, default=0.0)
    telecom_missed_recharges = Column(Integer, default=0)
    telecom_data_usage_gb = Column(Float, default=0.0)
    
    # Utility features
    utility_electricity_delay_days = Column(Integer, default=0)
    utility_avg_electricity_bill = Column(Float, default=0.0)
    utility_gas_delay_days = Column(Integer, default=0)
    utility_water_delay_days = Column(Integer, default=0)
    
    # E-commerce features
    ecommerce_bnpl_utilization = Column(Float, default=0.0)
    ecommerce_refund_rate = Column(Float, default=0.0)
    ecommerce_txn_count = Column(Integer, default=0)
    ecommerce_avg_order_value = Column(Float, default=0.0)
    
    # Scoring outputs
    credit_score = Column(Integer, default=300)
    risk_tier = Column(String, default="High")
    ci_lower = Column(Integer, default=300)
    ci_upper = Column(Integer, default=850)
    
    # SHAP explanations (JSON string)
    shap_contributions = Column(Text, default="{}")
    
    created_at = Column(DateTime, default=datetime.utcnow)

class SimulationStatus(Base):
    __tablename__ = "simulation_status"

    id = Column(Integer, primary_key=True, index=True)
    round_number = Column(Integer, default=0)
    global_accuracy = Column(Float, default=0.0)
    global_loss = Column(Float, default=0.0)
    epsilon_spent = Column(Float, default=0.0)
    delta_spent = Column(Float, default=0.0)
    telecom_silo_accuracy = Column(Float, default=0.0)
    utility_silo_accuracy = Column(Float, default=0.0)
    ecommerce_silo_accuracy = Column(Float, default=0.0)
    training_active = Column(Integer, default=0)
    last_updated = Column(DateTime, default=datetime.utcnow)

def init_db():
    Base.metadata.create_all(bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
