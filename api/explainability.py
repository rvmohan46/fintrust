import numpy as np

def compute_shap_values(model, scaler, applicant_features, bg_features, feature_cols, num_permutations=50):
    """
    Computes Shapley values using a fast randomized permutation path method in NumPy.
    Provides mathematically sound, real-time feature attributions mapped directly to credit score points.
    
    Returns:
        base_value: The baseline credit score (predicted for average applicant)
        target_value: The final predicted credit score
        shap_dict: Mapping of feature name to contribution in credit score points (positive or negative)
    """
    # 1. Scale target features and background features
    target_raw = np.array([applicant_features[col] for col in feature_cols], dtype=np.float32)
    bg_raw = np.array([bg_features[col] for col in feature_cols], dtype=np.float32)
    
    target_scaled = scaler.transform(target_raw.reshape(1, -1))[0]
    bg_scaled = scaler.transform(bg_raw.reshape(1, -1))[0]
    
    d = len(feature_cols)
    
    # 2. Get baseline and target credit score predictions
    bg_prob = model.forward(bg_scaled.reshape(1, -1))[0, 0]
    bg_score = 300 + 550 * bg_prob
    
    target_prob = model.forward(target_scaled.reshape(1, -1))[0, 0]
    target_score = 300 + 550 * target_prob
        
    total_diff = target_score - bg_score
    shap_values = np.zeros(d)
    
    # 3. Randomized permutation sampling
    for _ in range(num_permutations):
        perm = np.random.permutation(d)
        curr_x = bg_scaled.copy()
        
        # Pre-build all intermediate vectors to run inference in a single batch
        path_xs = [curr_x.copy()]
        for idx in perm:
            curr_x[idx] = target_scaled[idx]
            path_xs.append(curr_x.copy())
            
        # Run forward pass on all intermediate states
        probs = model.forward(np.array(path_xs)).squeeze(-1)
        scores = 300 + 550 * probs
            
        # Extract marginal contributions
        for i, idx in enumerate(perm):
            shap_values[idx] += (scores[i+1] - scores[i])
            
    shap_values /= num_permutations
    
    # 4. Enforce efficiency property
    sum_shap = np.sum(shap_values)
    if abs(sum_shap - total_diff) > 1e-4:
        residual = total_diff - sum_shap
        shap_values += (residual / d)
        
    # Map to output dict
    shap_dict = {}
    for name, val in zip(feature_cols, shap_values):
        shap_dict[name] = float(np.round(val, 2))
        
    return float(bg_score), float(target_score), shap_dict
