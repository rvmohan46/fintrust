import os
import json
import time
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Dict, List, Optional

# Vercel requires imports to resolve from api subfolder
import sys
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from database import init_db, get_db, Applicant, SimulationStatus
import synthetic_generator as sg
import federated_learning as fl
import explainability as exp

app = FastAPI(title="FinTrust API - Serverless Core")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_TMP_DIR = "/tmp"
os.makedirs(DB_TMP_DIR, exist_ok=True)
MODEL_PATH = os.path.join(DB_TMP_DIR, "global_model.json")

# Global training history buffer for status polling fallback
_training_history_cache = []

# Helper to initialize the FL simulation state
def get_simulation():
    telecom_path = os.path.join(DB_TMP_DIR, "telecom_silo.csv")
    if not os.path.exists(telecom_path):
        print("Initializing default synthetic datasets in Vercel /tmp...")
        df = sg.generate_synthetic_data(400)
        sg.save_silo_data(df, DB_TMP_DIR)
        
        # Seed to DB
        db = next(get_db())
        init_db()
        sg.import_to_db(df, db)
        db.close()
        
    sim = fl.FederatedSimulation(DB_TMP_DIR)
    if os.path.exists(MODEL_PATH):
        sim.load_model(MODEL_PATH)
    else:
        # Train quick 1-epoch baseline weights
        sim.run_federated_round(epochs=1, lr=0.01, dp_enabled=False)
        sim.save_model(MODEL_PATH)
    return sim

@app.on_event("startup")
def startup_event():
    init_db()
    get_simulation()

class TrainRequest(BaseModel):
    rounds: int = 10
    epochs: int = 2
    lr: float = 0.01
    dp_enabled: bool = True
    noise_multiplier: float = 0.8
    max_grad_norm: float = 1.0

class PredictRequest(BaseModel):
    telecom_recharge_frequency: float
    telecom_avg_recharge_amount: float
    telecom_missed_recharges: int
    telecom_data_usage_gb: float
    utility_electricity_delay_days: int
    utility_avg_electricity_bill: float
    utility_gas_delay_days: int
    utility_water_delay_days: int
    ecommerce_bnpl_utilization: float
    ecommerce_refund_rate: float
    ecommerce_txn_count: int
    ecommerce_avg_order_value: float

@app.get("/api/silos")
def get_silos():
    counts = {}
    for silo in ["telecom", "utility", "ecommerce"]:
        try:
            df = pd.read_csv(os.path.join(DB_TMP_DIR, f"{silo}_silo.csv"))
            counts[silo] = len(df)
        except Exception:
            counts[silo] = 0
            
    return [
        {
            "id": "telecom",
            "name": "Telecom Silo",
            "description": "Simulates data hosted by major cellular providers, capturing recharging habits, monthly recharge values, late fees, and cellular data consumption.",
            "record_count": counts.get("telecom", 400),
            "features": ["recharge_frequency", "avg_recharge_amount", "missed_recharges", "data_usage_gb"]
        },
        {
            "id": "utility",
            "name": "Utility Silo",
            "description": "Simulates municipal water, electricity, and pipeline gas utility provider systems, capturing recurring payment timelines, delay distributions, and billing sizes.",
            "record_count": counts.get("utility", 400),
            "features": ["electricity_delay_days", "avg_electricity_bill", "gas_delay_days", "water_delay_days"]
        },
        {
            "id": "ecommerce",
            "name": "E-Commerce Silo",
            "description": "Simulates transactional e-commerce stores, representing Buy-Now-Pay-Later (BNPL) utilization rates, refund behaviors, transaction frequency, and average order value.",
            "record_count": counts.get("ecommerce", 400),
            "features": ["bnpl_utilization", "refund_rate", "txn_count", "avg_order_value"]
        }
    ]

@app.post("/api/generate-data")
def generate_data(request: Dict = None, db: Session = Depends(get_db)):
    init_db()
    n_samples = 400
    if request and "samples" in request:
        n_samples = int(request["samples"])
        
    df = sg.generate_synthetic_data(n_samples)
    sg.save_silo_data(df, DB_TMP_DIR)
    sg.import_to_db(df, db)
    
    # Reset model to baseline
    sim = fl.FederatedSimulation(DB_TMP_DIR)
    sim.run_federated_round(epochs=1, lr=0.01, dp_enabled=False)
    sim.save_model(MODEL_PATH)
    
    # Reset status
    status = db.query(SimulationStatus).first()
    if not status:
        status = SimulationStatus()
        db.add(status)
    status.round_number = 0
    status.global_accuracy = 0.62
    status.global_loss = 0.68
    status.epsilon_spent = 0.0
    status.delta_spent = 0.0
    status.training_active = 0
    db.commit()
    
    global _training_history_cache
    _training_history_cache = []
    
    return {"message": f"Successfully generated {n_samples} credit profiles."}

@app.post("/api/train/start")
def start_training(req: TrainRequest, db: Session = Depends(get_db)):
    """
    Vercel Serverless optimized training runner.
    Executes federated learning rounds synchronously and saves weights,
    preventing issues with background threads.
    """
    sim = get_simulation()
    
    status = db.query(SimulationStatus).first()
    if not status:
        status = SimulationStatus()
        db.add(status)
        
    status.training_active = 1
    db.commit()
    
    rounds = req.rounds
    history_rounds = []
    
    # Run the FL simulation
    for r in range(1, rounds + 1):
        metrics = sim.run_federated_round(
            epochs=req.epochs,
            lr=req.lr,
            dp_enabled=req.dp_enabled,
            noise_multiplier=req.noise_multiplier,
            max_grad_norm=req.max_grad_norm
        )
        
        round_info = {
            "round_number": r,
            "global_accuracy": metrics["accuracy"],
            "global_loss": metrics["loss"],
            "epsilon_spent": metrics["epsilon"],
            "telecom_silo_accuracy": metrics["client_accuracies"][0],
            "utility_silo_accuracy": metrics["client_accuracies"][1],
            "ecommerce_silo_accuracy": metrics["client_accuracies"][2],
        }
        history_rounds.append(round_info)
        
    # Save the aggregated model
    sim.save_model(MODEL_PATH)
    
    # Re-calculate applicant DB scores and SHAP values using the updated global weights
    try:
        applicants = db.query(Applicant).all()
        bg_features = {}
        for col in sim.feature_cols:
            bg_features[col] = sum(getattr(a, col) for a in applicants) / len(applicants) if applicants else 0.0
            
        for a in applicants:
            a_features = {col: getattr(a, col) for col in sim.feature_cols}
            pred = sim.predict_score(a_features)
            a.credit_score = pred["score"]
            a.risk_tier = pred["risk_tier"]
            a.ci_lower = pred["ci_lower"]
            a.ci_upper = pred["ci_upper"]
            
            _, _, shap_vals = exp.compute_shap_values(
                sim.global_model, sim.scaler, a_features, bg_features, sim.feature_cols
            )
            a.shap_contributions = json.dumps(shap_vals)
            
        db.commit()
    except Exception as ex:
        print(f"Error re-scoring dataset: {ex}")
        
    # Save status
    final = history_rounds[-1]
    status.round_number = final["round_number"]
    status.global_accuracy = final["global_accuracy"]
    status.global_loss = final["global_loss"]
    status.epsilon_spent = final["epsilon_spent"]
    status.telecom_silo_accuracy = final["telecom_silo_accuracy"]
    status.utility_silo_accuracy = final["utility_silo_accuracy"]
    status.ecommerce_silo_accuracy = final["ecommerce_silo_accuracy"]
    status.training_active = 0
    status.last_updated = datetime.utcnow()
    db.commit()
    
    # Store history cache
    global _training_history_cache
    _training_history_cache = history_rounds
    
    return {
        "status": "completed",
        "rounds_completed": rounds,
        "history": history_rounds
    }

@app.post("/api/train/stop")
def stop_training(db: Session = Depends(get_db)):
    status = db.query(SimulationStatus).first()
    if status:
        status.training_active = 0
        db.commit()
    return {"status": "stopped"}

@app.get("/api/train/status")
def get_training_status(db: Session = Depends(get_db)):
    status = db.query(SimulationStatus).first()
    if not status:
        return {"training_active": 0, "round_number": 0}
    return {
        "round_number": status.round_number,
        "global_accuracy": status.global_accuracy,
        "global_loss": status.global_loss,
        "epsilon_spent": status.epsilon_spent,
        "delta_spent": status.delta_spent,
        "telecom_silo_accuracy": status.telecom_silo_accuracy,
        "utility_silo_accuracy": status.utility_silo_accuracy,
        "ecommerce_silo_accuracy": status.ecommerce_silo_accuracy,
        "training_active": status.training_active,
        "history": _training_history_cache
    }

@app.get("/api/applicants")
def get_applicants(search: Optional[str] = None, tier: Optional[str] = None, db: Session = Depends(get_db)):
    init_db()
    # Check if applicants exist, if not bootstrap automatically
    count = db.query(Applicant).count()
    if count == 0:
        get_simulation() # Triggers bootstrapping
        
    query = db.query(Applicant)
    if search:
        query = query.filter(Applicant.name.contains(search))
    if tier:
        query = query.filter(Applicant.risk_tier == tier)
        
    applicants = query.order_by(Applicant.id).all()
    
    result = []
    for a in applicants:
        result.append({
            "id": a.id,
            "name": a.name,
            "credit_score": a.credit_score,
            "risk_tier": a.risk_tier,
            "ci_lower": a.ci_lower,
            "ci_upper": a.ci_upper,
            "created_at": a.created_at
        })
    return result

@app.get("/api/applicants/{id}")
def get_applicant_detail(id: int, db: Session = Depends(get_db)):
    a = db.query(Applicant).filter(Applicant.id == id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Applicant not found")
        
    shap_data = {}
    try:
        if a.shap_contributions:
            shap_data = json.loads(a.shap_contributions)
    except Exception:
        pass
        
    return {
        "id": a.id,
        "name": a.name,
        "telecom": {
            "recharge_frequency": a.telecom_recharge_frequency,
            "avg_recharge_amount": a.telecom_avg_recharge_amount,
            "missed_recharges": a.telecom_missed_recharges,
            "data_usage_gb": a.telecom_data_usage_gb
        },
        "utility": {
            "electricity_delay_days": a.utility_electricity_delay_days,
            "avg_electricity_bill": a.utility_avg_electricity_bill,
            "gas_delay_days": a.utility_gas_delay_days,
            "water_delay_days": a.utility_water_delay_days
        },
        "ecommerce": {
            "bnpl_utilization": a.ecommerce_bnpl_utilization,
            "refund_rate": a.ecommerce_refund_rate,
            "txn_count": a.ecommerce_txn_count,
            "avg_order_value": a.ecommerce_avg_order_value
        },
        "credit_score": a.credit_score,
        "risk_tier": a.risk_tier,
        "ci_lower": a.ci_lower,
        "ci_upper": a.ci_upper,
        "shap_contributions": shap_data
    }

@app.post("/api/predict")
def predict_score(req: PredictRequest, db: Session = Depends(get_db)):
    sim = get_simulation()
    features_dict = req.dict()
    
    pred = sim.predict_score(features_dict)
    
    applicants = db.query(Applicant).all()
    bg_features = {}
    for col in sim.feature_cols:
        bg_features[col] = sum(getattr(a, col) for a in applicants) / len(applicants) if applicants else 0.0
        
    if not applicants:
        bg_features = {
            "telecom_recharge_frequency": 3.5, "telecom_avg_recharge_amount": 500.0, "telecom_missed_recharges": 0.5, "telecom_data_usage_gb": 20.0,
            "utility_electricity_delay_days": 1.5, "utility_avg_electricity_bill": 1500.0, "utility_gas_delay_days": 0.5, "utility_water_delay_days": 0.8,
            "ecommerce_bnpl_utilization": 45.0, "ecommerce_refund_rate": 8.0, "ecommerce_txn_count": 6, "ecommerce_avg_order_value": 1000.0
        }
        
    base_val, target_val, shap_vals = exp.compute_shap_values(
        sim.global_model, sim.scaler, features_dict, bg_features, sim.feature_cols
    )
    
    return {
        "credit_score": pred["score"],
        "risk_tier": pred["risk_tier"],
        "ci_lower": pred["ci_lower"],
        "ci_upper": pred["ci_upper"],
        "base_value": base_val,
        "target_value": target_val,
        "shap_contributions": shap_vals
    }

@app.get("/api/statistics")
def get_statistics(db: Session = Depends(get_db)):
    init_db()
    applicants = db.query(Applicant).all()
    if not applicants:
        # Bootstrap default data
        get_simulation()
        applicants = db.query(Applicant).all()
        
    scores = [a.credit_score for a in applicants]
    tiers = [a.risk_tier for a in applicants]
    
    low_count = sum(1 for t in tiers if t == "Low")
    med_count = sum(1 for t in tiers if t == "Medium")
    high_count = sum(1 for t in tiers if t == "High")
    total = len(applicants)
    
    bins = [300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850]
    hist_counts = [0] * (len(bins) - 1)
    for s in scores:
        for i in range(len(bins) - 1):
            if bins[i] <= s < bins[i+1]:
                hist_counts[i] += 1
                break
        if s == 850:
            hist_counts[-1] += 1
            
    histogram = []
    for i in range(len(bins) - 1):
        histogram.append({
            "range": f"{bins[i]}-{bins[i+1]}",
            "count": hist_counts[i]
        })
        
    return {
        "total_applicants": total,
        "average_credit_score": sum(scores) / total,
        "risk_distribution": [
            {"name": "Low Risk (>=700)", "value": low_count, "color": "#10b981"},
            {"name": "Medium Risk (550-699)", "value": med_count, "color": "#f59e0b"},
            {"name": "High Risk (<550)", "value": high_count, "color": "#ef4444"}
        ],
        "score_distribution": histogram
    }
