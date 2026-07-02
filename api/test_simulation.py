import os
import sys
import numpy as np

# Ensure api directory is in path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from database import init_db, SessionLocal
import synthetic_generator as sg
import federated_learning as fl
import explainability as exp

def run_test():
    print("Starting Vercel Serverless NumPy-based verification tests...")
    
    # 1. Initialize DB (stored in /tmp/fintrust_test.db)
    print("1. Initializing DB...")
    os.environ["DATABASE_URL"] = "sqlite:////tmp/fintrust_test.db"
    init_db()
    
    # 2. Generate Synthetic Data
    print("2. Generating synthetic data (50 samples)...")
    df = sg.generate_synthetic_data(50)
    assert len(df) == 50, "Data generation failed to produce 50 samples"
    
    # 3. Save Silo Data
    print("3. Saving Silo CSV files in /tmp...")
    sg.save_silo_data(df, "/tmp")
    assert os.path.exists("/tmp/telecom_silo.csv"), "Telecom silo CSV not found in /tmp"
    assert os.path.exists("/tmp/utility_silo.csv"), "Utility silo CSV not found in /tmp"
    assert os.path.exists("/tmp/ecommerce_silo.csv"), "E-commerce silo CSV not found in /tmp"
    
    # 4. Import to DB
    print("4. Importing to DB...")
    db = SessionLocal()
    sg.import_to_db(df, db)
    db.close()
    
    # 5. Run Federated Learning Simulation
    print("5. Initializing Federated Simulation with NumPy model...")
    sim = fl.FederatedSimulation("/tmp", num_clients=3, batch_size=4)
    
    print("6. Running 2 rounds of Federated Learning (DP-enabled)...")
    metrics = sim.run_federated_round(epochs=1, lr=0.01, dp_enabled=True, noise_multiplier=1.2)
    print(f"   Round 1 Metrics: Loss={metrics['loss']:.4f}, Accuracy={metrics['accuracy']:.4f}, Epsilon={metrics['epsilon']:.4f}")
    
    metrics2 = sim.run_federated_round(epochs=1, lr=0.01, dp_enabled=True, noise_multiplier=1.2)
    print(f"   Round 2 Metrics: Loss={metrics2['loss']:.4f}, Accuracy={metrics2['accuracy']:.4f}, Epsilon={metrics2['epsilon']:.4f}")
    
    assert metrics2["accuracy"] >= 0.0, "Accuracy evaluation failed"
    
    # 6. Test Prediction & SHAP
    print("7. Testing Score Prediction and SHAP calculation...")
    sample_profile = {
        "telecom_recharge_frequency": 4.5,
        "telecom_avg_recharge_amount": 600.0,
        "telecom_missed_recharges": 1,
        "telecom_data_usage_gb": 22.0,
        "utility_electricity_delay_days": 2,
        "utility_avg_electricity_bill": 1800.0,
        "utility_gas_delay_days": 0,
        "utility_water_delay_days": 1,
        "ecommerce_bnpl_utilization": 30.0,
        "ecommerce_refund_rate": 10.0,
        "ecommerce_txn_count": 8,
        "ecommerce_avg_order_value": 1200.0
    }
    
    pred = sim.predict_score(sample_profile)
    print(f"   Predicted Score: {pred['score']} (Risk Tier: {pred['risk_tier']})")
    assert 300 <= pred["score"] <= 850, "Predicted score out of bounds"
    
    bg_profile = {k: 0.0 for k in sample_profile.keys()}
    base_val, target_val, shap_vals = exp.compute_shap_values(
        sim.global_model, sim.scaler, sample_profile, bg_profile, sim.feature_cols, num_permutations=20
    )
    print(f"   SHAP Base Value: {base_val:.2f}, Target Value: {target_val:.2f}")
    print("   SHAP Contributions:")
    for k, v in list(shap_vals.items())[:3]:
        print(f"      - {k}: {v:+.2f} pts")
        
    assert len(shap_vals) == 12, "SHAP values count mismatch"
    assert abs((base_val + sum(shap_vals.values())) - target_val) < 1.0, "Efficiency property violated"
    
    # Clean up test files
    for file in ["telecom_silo.csv", "utility_silo.csv", "ecommerce_silo.csv"]:
        os.remove(os.path.join("/tmp", file))
    
    try:
        os.remove("/tmp/fintrust_test.db")
    except Exception:
        pass
        
    print("\nAll NumPy-based federated simulation tests PASSED successfully!")

if __name__ == "__main__":
    run_test()
