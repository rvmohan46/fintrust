import os
import json
import numpy as np
import pandas as pd
from database import Applicant

np.random.seed(42)

FIRST_NAMES = ["Aarav", "Ananya", "Rohan", "Aditi", "Kabir", "Neha", "Ishaan", "Priya", "Arjun", "Diya",
               "Dev", "Riya", "Krishna", "Shreya", "Vihaan", "Kiara", "Sai", "Aadhya", "Rahul", "Tanvi"]
LAST_NAMES = ["Sharma", "Patel", "Verma", "Gupta", "Nair", "Rao", "Joshi", "Kumar", "Singh", "Reddy",
              "Choudhury", "Mehta", "Iyer", "Sen", "Bose", "Kulkarni", "Deshmukh", "Das", "Roy", "Pillai"]

def generate_applicant_name():
    return f"{np.random.choice(FIRST_NAMES)} {np.random.choice(LAST_NAMES)}"

def generate_synthetic_data(n_samples=400):
    financial_health = np.random.beta(a=3, b=2.5, size=n_samples)
    
    # Telecom
    telecom_recharge_frequency = 1.0 + 4.0 * financial_health + np.random.normal(0, 0.5, n_samples)
    telecom_recharge_frequency = np.clip(telecom_recharge_frequency, 1.0, 10.0)
    
    telecom_avg_recharge_amount = 100.0 + 800.0 * financial_health + np.random.normal(0, 50, n_samples)
    telecom_avg_recharge_amount = np.clip(telecom_avg_recharge_amount, 50.0, 2000.0)
    
    missed_rate = np.clip(4.0 * (1.0 - financial_health), 0.0, 5.0)
    telecom_missed_recharges = np.random.poisson(missed_rate)
    
    telecom_data_usage_gb = 5.0 + 35.0 * financial_health + np.random.normal(0, 3, n_samples)
    telecom_data_usage_gb = np.clip(telecom_data_usage_gb, 1.0, 100.0)
    
    # Utility
    elec_delay_rate = np.clip(8.0 * (1.0 - financial_health), 0.0, 15.0)
    utility_electricity_delay_days = np.random.poisson(elec_delay_rate)
    
    utility_avg_electricity_bill = 400.0 + 2500.0 * financial_health + np.random.normal(0, 200, n_samples)
    utility_avg_electricity_bill = np.clip(utility_avg_electricity_bill, 100.0, 5000.0)
    
    gas_delay_rate = np.clip(5.0 * (1.0 - financial_health), 0.0, 10.0)
    utility_gas_delay_days = np.random.poisson(gas_delay_rate)
    
    water_delay_rate = np.clip(4.0 * (1.0 - financial_health), 0.0, 8.0)
    utility_water_delay_days = np.random.poisson(water_delay_rate)
    
    # E-commerce
    ecommerce_txn_count = np.random.poisson(3.0 + 15.0 * financial_health)
    
    ecommerce_avg_order_value = 200.0 + 1800.0 * financial_health + np.random.normal(0, 150, n_samples)
    ecommerce_avg_order_value = np.clip(ecommerce_avg_order_value, 50.0, 5000.0)
    
    bnpl_base = 80.0 * (1.0 - financial_health) + np.random.normal(0, 10, n_samples)
    ecommerce_bnpl_utilization = np.clip(bnpl_base, 0.0, 100.0)
    
    ecommerce_refund_rate = np.clip(25.0 * (1.0 - financial_health) + np.random.normal(0, 5, n_samples), 0.0, 50.0)
    
    df = pd.DataFrame({
        "id": range(1, n_samples + 1),
        "name": [generate_applicant_name() for _ in range(n_samples)],
        "financial_health": financial_health,
        
        # Telecom
        "telecom_recharge_frequency": telecom_recharge_frequency,
        "telecom_avg_recharge_amount": telecom_avg_recharge_amount,
        "telecom_missed_recharges": telecom_missed_recharges,
        "telecom_data_usage_gb": telecom_data_usage_gb,
        
        # Utility
        "utility_electricity_delay_days": utility_electricity_delay_days,
        "utility_avg_electricity_bill": utility_avg_electricity_bill,
        "utility_gas_delay_days": utility_gas_delay_days,
        "utility_water_delay_days": utility_water_delay_days,
        
        # E-commerce
        "ecommerce_bnpl_utilization": ecommerce_bnpl_utilization,
        "ecommerce_refund_rate": ecommerce_refund_rate,
        "ecommerce_txn_count": ecommerce_txn_count,
        "ecommerce_avg_order_value": ecommerce_avg_order_value
    })
    
    noise = np.random.normal(0, 0.08, n_samples)
    df["creditworthy"] = (df["financial_health"] + noise > 0.48).astype(int)
    return df

def save_silo_data(df, target_dir):
    os.makedirs(target_dir, exist_ok=True)
    
    telecom_cols = ["id", "name", "telecom_recharge_frequency", "telecom_avg_recharge_amount", 
                    "telecom_missed_recharges", "telecom_data_usage_gb", "creditworthy"]
    df[telecom_cols].to_csv(os.path.join(target_dir, "telecom_silo.csv"), index=False)
    
    utility_cols = ["id", "name", "utility_electricity_delay_days", "utility_avg_electricity_bill",
                    "utility_gas_delay_days", "utility_water_delay_days", "creditworthy"]
    df[utility_cols].to_csv(os.path.join(target_dir, "utility_silo.csv"), index=False)
    
    ecommerce_cols = ["id", "name", "ecommerce_bnpl_utilization", "ecommerce_refund_rate",
                      "ecommerce_txn_count", "ecommerce_avg_order_value", "creditworthy"]
    df[ecommerce_cols].to_csv(os.path.join(target_dir, "ecommerce_silo.csv"), index=False)

def import_to_db(df, db_session):
    db_session.query(Applicant).delete()
    db_session.commit()
    
    for _, row in df.iterrows():
        health = row["financial_health"]
        base_score = int(300 + 550 * health + np.random.normal(0, 15))
        base_score = np.clip(base_score, 300, 850)
        
        if base_score >= 700:
            tier = "Low"
        elif base_score >= 550:
            tier = "Medium"
        else:
            tier = "High"
            
        ci_lower = max(300, base_score - 30)
        ci_upper = min(850, base_score + 30)
        
        shap_cont = {
            "telecom_recharge_frequency": float((row["telecom_recharge_frequency"] - 3.5) * 15.0),
            "telecom_avg_recharge_amount": float((row["telecom_avg_recharge_amount"] - 500) * 0.05),
            "telecom_missed_recharges": float(row["telecom_missed_recharges"] * -30.0),
            "utility_electricity_delay_days": float(row["utility_electricity_delay_days"] * -20.0),
            "utility_avg_electricity_bill": float((row["utility_avg_electricity_bill"] - 1500) * 0.01),
            "ecommerce_bnpl_utilization": float((50.0 - row["ecommerce_bnpl_utilization"]) * 0.8),
            "ecommerce_txn_count": float((row["ecommerce_txn_count"] - 8) * 4.0),
            "ecommerce_avg_order_value": float((row["ecommerce_avg_order_value"] - 1000) * 0.02)
        }
        
        app = Applicant(
            id=int(row["id"]),
            name=row["name"],
            telecom_recharge_frequency=float(row["telecom_recharge_frequency"]),
            telecom_avg_recharge_amount=float(row["telecom_avg_recharge_amount"]),
            telecom_missed_recharges=int(row["telecom_missed_recharges"]),
            telecom_data_usage_gb=float(row["telecom_data_usage_gb"]),
            utility_electricity_delay_days=int(row["utility_electricity_delay_days"]),
            utility_avg_electricity_bill=float(row["utility_avg_electricity_bill"]),
            utility_gas_delay_days=int(row["utility_gas_delay_days"]),
            utility_water_delay_days=int(row["utility_water_delay_days"]),
            ecommerce_bnpl_utilization=float(row["ecommerce_bnpl_utilization"]),
            ecommerce_refund_rate=float(row["ecommerce_refund_rate"]),
            ecommerce_txn_count=int(row["ecommerce_txn_count"]),
            ecommerce_avg_order_value=float(row["ecommerce_avg_order_value"]),
            credit_score=base_score,
            risk_tier=tier,
            ci_lower=ci_lower,
            ci_upper=ci_upper,
            shap_contributions=json.dumps(shap_cont)
        )
        db_session.add(app)
    db_session.commit()
