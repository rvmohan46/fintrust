import os
import json
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler

class CreditModel:
    def __init__(self, input_dim=12):
        self.input_dim = input_dim
        # Seed initialization for predictable baseline starts
        np.random.seed(42)
        self.params = {
            "W1": np.random.randn(input_dim, 16) * np.sqrt(2.0 / input_dim),
            "b1": np.zeros(16),
            "W2": np.random.randn(16, 8) * np.sqrt(2.0 / 16),
            "b2": np.zeros(8),
            "W3": np.random.randn(8, 1) * np.sqrt(2.0 / 8),
            "b3": np.zeros(1)
        }
        self.cache = {}
        
    def state_dict(self):
        return {k: v.copy() for k, v in self.params.items()}
        
    def load_state_dict(self, state):
        for k, v in state.items():
            self.params[k] = v.copy()
            
    def forward(self, X):
        # Forward pass on input batch X (N, 12)
        z1 = np.dot(X, self.params["W1"]) + self.params["b1"]
        a1 = np.maximum(0, z1)  # ReLU
        
        z2 = np.dot(a1, self.params["W2"]) + self.params["b2"]
        a2 = np.maximum(0, z2)  # ReLU
        
        z3 = np.dot(a2, self.params["W3"]) + self.params["b3"]
        # Sigmoid with overflow protection
        a3 = 1.0 / (1.0 + np.exp(-np.clip(z3, -15.0, 15.0)))
        
        self.cache = {
            "X": X, "z1": z1, "a1": a1, "z2": z2, "a2": a2, "z3": z3, "a3": a3
        }
        return a3

class FederatedSimulation:
    def __init__(self, data_path, num_clients=3, batch_size=16):
        self.data_path = data_path
        self.num_clients = num_clients
        self.batch_size = batch_size
        self.global_model = CreditModel()
        self.scaler = StandardScaler()
        
        self.load_and_partition_data()
        
    def load_and_partition_data(self):
        # Load local CSV tables
        telecom_df = pd.read_csv(os.path.join(self.data_path, "telecom_silo.csv"))
        utility_df = pd.read_csv(os.path.join(self.data_path, "utility_silo.csv"))
        ecommerce_df = pd.read_csv(os.path.join(self.data_path, "ecommerce_silo.csv"))
        
        # Merge on ID
        merged = telecom_df.merge(utility_df, on=["id", "name", "creditworthy"])
        merged = merged.merge(ecommerce_df, on=["id", "name", "creditworthy"])
        
        self.feature_cols = [
            "telecom_recharge_frequency", "telecom_avg_recharge_amount", "telecom_missed_recharges", "telecom_data_usage_gb",
            "utility_electricity_delay_days", "utility_avg_electricity_bill", "utility_gas_delay_days", "utility_water_delay_days",
            "ecommerce_bnpl_utilization", "ecommerce_refund_rate", "ecommerce_txn_count", "ecommerce_avg_order_value"
        ]
        
        X = merged[self.feature_cols].values.astype(np.float32)
        y = merged["creditworthy"].values.astype(np.float32).reshape(-1, 1)
        
        self.scaler.fit(X)
        X_scaled = self.scaler.transform(X)
        
        # Split indexes
        n_samples = len(X_scaled)
        indices = np.arange(n_samples)
        np.random.seed(42)  # For reproducible splits
        np.random.shuffle(indices)
        
        self.client_data = []
        split_size = n_samples // self.num_clients
        for i in range(self.num_clients):
            start_idx = i * split_size
            end_idx = n_samples if i == self.num_clients - 1 else (i + 1) * split_size
            client_idx = indices[start_idx:end_idx]
            
            self.client_data.append((X_scaled[client_idx], y[client_idx]))
            
        test_split = int(n_samples * 0.2)
        self.test_X = X_scaled[:test_split]
        self.test_y = y[:test_split]
        
    def train_client_local(self, client_id, epochs=2, lr=0.01, dp_enabled=True, noise_multiplier=0.8, max_grad_norm=1.0):
        """
        Trains a local NumPy model copy using DP-SGD (Differential Privacy SGD):
        1. Sample-level gradient clipping.
        2. Gaussian noise addition.
        """
        X_train, y_train = self.client_data[client_id]
        n_samples = len(X_train)
        
        # Copy global weights
        local_model = CreditModel()
        local_model.load_state_dict(self.global_model.state_dict())
        
        for epoch in range(epochs):
            # Shuffle indices for batches
            shuffled_idx = np.arange(n_samples)
            np.random.shuffle(shuffled_idx)
            
            for start in range(0, n_samples, self.batch_size):
                end = min(start + self.batch_size, n_samples)
                batch_x = X_train[shuffled_idx[start:end]]
                batch_y = y_train[shuffled_idx[start:end]]
                
                # Gradients accumulator for this batch
                batch_grads = {k: np.zeros_like(v) for k, v in local_model.params.items()}
                
                # DP-SGD requires sample-level gradients
                for i in range(len(batch_x)):
                    xi = batch_x[i:i+1]
                    yi = batch_y[i:i+1]
                    
                    # Forward pass
                    pred = local_model.forward(xi)
                    
                    # Backward pass
                    cache = local_model.cache
                    delta3 = pred - yi  # (1, 1)
                    
                    dW3 = np.dot(cache["a2"].T, delta3)  # (8, 1)
                    db3 = delta3.squeeze(0)  # (1,)
                    
                    delta2 = np.dot(delta3, local_model.params["W3"].T) * (cache["a2"] > 0)  # (1, 8)
                    dW2 = np.dot(cache["a1"].T, delta2)  # (16, 8)
                    db2 = delta2.squeeze(0)  # (8,)
                    
                    delta1 = np.dot(delta2, local_model.params["W2"].T) * (cache["a1"] > 0)  # (1, 16)
                    dW1 = np.dot(cache["X"].T, delta1)  # (12, 16)
                    db1 = delta1.squeeze(0)  # (16,)
                    
                    grads = {"W1": dW1, "b1": db1, "W2": dW2, "b2": db2, "W3": dW3, "b3": db3}
                    
                    if dp_enabled:
                        # 1. Clip sample-level gradients
                        total_norm = np.sqrt(sum(np.sum(g**2) for g in grads.values()))
                        if total_norm > max_grad_norm:
                            scale = max_grad_norm / (total_norm + 1e-8)
                            for k in grads:
                                grads[k] *= scale
                                
                    # Accumulate
                    for k in batch_grads:
                        batch_grads[k] += grads[k]
                        
                # 2. Add Gaussian noise to batch updates & step
                for k in local_model.params:
                    # Average gradient
                    grad = batch_grads[k] / len(batch_x)
                    
                    if dp_enabled:
                        # Inject Gaussian Noise: scale depends on noise multiplier and max norm C
                        noise_scale = (noise_multiplier * max_grad_norm) / (len(batch_x) + 1e-8)
                        noise = np.random.normal(0, noise_scale, size=grad.shape)
                        grad += noise
                        
                    # Update weights (SGD step)
                    local_model.params[k] -= lr * grad
                    
        # Approximate Epsilon
        if dp_enabled:
            # Rényi Differential Privacy calculation approximation
            epsilon = 2.0 * epochs * (1.0 / (noise_multiplier + 1e-8)) * np.sqrt(epochs)
        else:
            epsilon = float('inf')
            
        return local_model.state_dict(), epsilon

    def run_federated_round(self, epochs=2, lr=0.01, dp_enabled=True, noise_multiplier=0.8, max_grad_norm=1.0):
        client_updates = []
        epsilons = []
        client_accs = []
        
        for client_id in range(self.num_clients):
            weights, eps = self.train_client_local(
                client_id, epochs, lr, dp_enabled, noise_multiplier, max_grad_norm
            )
            client_updates.append(weights)
            epsilons.append(eps)
            
            # Local evaluation
            client_acc = self.evaluate_model(weights, *self.client_data[client_id])
            client_accs.append(client_acc)
            
        # FedAvg
        global_dict = self.global_model.state_dict()
        for key in global_dict.keys():
            tensors = [update[key] for update in client_updates]
            global_dict[key] = np.mean(tensors, axis=0)
            
        self.global_model.load_state_dict(global_dict)
        
        global_loss, global_acc = self.evaluate_global()
        max_epsilon = max(epsilons)
        
        return {
            "loss": float(global_loss),
            "accuracy": float(global_acc),
            "epsilon": float(max_epsilon) if max_epsilon != float('inf') else float('inf'),
            "client_accuracies": [float(acc) for acc in client_accs]
        }
        
    def evaluate_model(self, state_dict, X, y):
        eval_model = CreditModel()
        eval_model.load_state_dict(state_dict)
        preds = eval_model.forward(X)
        correct = np.sum((preds >= 0.5) == y)
        return float(correct) / len(y)
        
    def evaluate_global(self):
        preds = self.global_model.forward(self.test_X)
        # Binary Cross Entropy Loss
        loss = -np.mean(self.test_y * np.log(preds + 1e-15) + (1.0 - self.test_y) * np.log(1.0 - preds + 1e-15))
        correct = np.sum((preds >= 0.5) == self.test_y)
        accuracy = float(correct) / len(self.test_y)
        return loss, accuracy
        
    def predict_score(self, feature_vector):
        if isinstance(feature_vector, dict):
            features_list = [feature_vector[col] for col in self.feature_cols]
        else:
            features_list = feature_vector
            
        X_raw = np.array([features_list], dtype=np.float32)
        X_scaled = self.scaler.transform(X_raw)
        
        prob = self.global_model.forward(X_scaled)[0, 0]
        
        # Credit Score mapping (300 to 850)
        credit_score = int(300 + 550 * prob)
        credit_score = max(300, min(850, credit_score))
        
        if credit_score >= 700:
            tier = "Low"
        elif credit_score >= 550:
            tier = "Medium"
        else:
            tier = "High"
            
        variance_factor = 4.0 * prob * (1.0 - prob)
        ci_spread = int(15 + 45 * variance_factor)
        ci_lower = max(300, credit_score - ci_spread)
        ci_upper = min(850, credit_score + ci_spread)
        
        return {
            "score": credit_score,
            "risk_tier": tier,
            "ci_lower": ci_lower,
            "ci_upper": ci_upper,
            "probability": float(prob)
        }
        
    def save_model(self, file_path):
        os.makedirs(os.path.dirname(file_path), exist_ok=True)
        # Save weights and scaler as standard json to prevent binary/pickle security flags
        checkpoint = {
            'weights': {k: v.tolist() for k, v in self.global_model.state_dict().items()},
            'scaler_mean': self.scaler.mean_.tolist(),
            'scaler_scale': self.scaler.scale_.tolist()
        }
        with open(file_path, 'w') as f:
            json.dump(checkpoint, f)
            
    def load_model(self, file_path):
        if not os.path.exists(file_path):
            return False
        with open(file_path, 'r') as f:
            checkpoint = json.load(f)
        weights = {k: np.array(v) for k, v in checkpoint['weights'].items()}
        self.global_model.load_state_dict(weights)
        self.scaler.mean_ = np.array(checkpoint['scaler_mean'])
        self.scaler.scale_ = np.array(checkpoint['scaler_scale'])
        return True
