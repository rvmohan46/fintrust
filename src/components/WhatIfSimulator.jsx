import React, { useState, useEffect } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Sliders, Sparkles, User, RefreshCw, CheckCircle2 } from 'lucide-react';
import { FEATURE_LABELS } from './ApplicantsView';

export default function WhatIfSimulator({ apiBase }) {
  const [applicants, setApplicants] = useState([]);
  const [selectedApplicantId, setSelectedApplicantId] = useState("");
  
  // Sliders state
  const [features, setFeatures] = useState({
    telecom_recharge_frequency: 3.5,
    telecom_avg_recharge_amount: 500.0,
    telecom_missed_recharges: 1,
    telecom_data_usage_gb: 15.0,
    utility_electricity_delay_days: 2,
    utility_avg_electricity_bill: 1200.0,
    utility_gas_delay_days: 0,
    utility_water_delay_days: 1,
    ecommerce_bnpl_utilization: 45.0,
    ecommerce_refund_rate: 10.0,
    ecommerce_txn_count: 5,
    ecommerce_avg_order_value: 800.0
  });

  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchApplicants = async () => {
    try {
      const res = await fetch(`${apiBase}/applicants`);
      const data = await res.json();
      setApplicants(data);
    } catch (e) {
      console.error("Error fetching applicants for simulation:", e);
    }
  };

  useEffect(() => {
    fetchApplicants();
  }, []);

  const handleApplicantSelect = async (id) => {
    if (!id) return;
    setSelectedApplicantId(id);
    try {
      const res = await fetch(`${apiBase}/applicants/${id}`);
      const data = await res.json();
      
      const loadedFeatures = {
        telecom_recharge_frequency: data.telecom.recharge_frequency,
        telecom_avg_recharge_amount: data.telecom.avg_recharge_amount,
        telecom_missed_recharges: data.telecom.missed_recharges,
        telecom_data_usage_gb: data.telecom.data_usage_gb,
        utility_electricity_delay_days: data.utility.electricity_delay_days,
        utility_avg_electricity_bill: data.utility.avg_electricity_bill,
        utility_gas_delay_days: data.utility.gas_delay_days,
        utility_water_delay_days: data.utility.water_delay_days,
        ecommerce_bnpl_utilization: data.ecommerce.bnpl_utilization,
        ecommerce_refund_rate: data.ecommerce.refund_rate,
        ecommerce_txn_count: data.ecommerce.txn_count,
        ecommerce_avg_order_value: data.ecommerce.avg_order_value
      };
      
      setFeatures(loadedFeatures);
    } catch (e) {
      console.error("Error pre-loading applicant values:", e);
    }
  };

  const runPrediction = async (currentFeatures) => {
    try {
      const res = await fetch(`${apiBase}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentFeatures)
      });
      const data = await res.json();
      setPrediction(data);
    } catch (e) {
      console.error("Error during simulated prediction:", e);
    }
  };

  // Run prediction on slider change
  useEffect(() => {
    runPrediction(features);
  }, [features]);

  const handleSliderChange = (key, value) => {
    setFeatures(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const resetSliders = () => {
    setSelectedApplicantId("");
    setFeatures({
      telecom_recharge_frequency: 3.5,
      telecom_avg_recharge_amount: 500.0,
      telecom_missed_recharges: 1,
      telecom_data_usage_gb: 15.0,
      utility_electricity_delay_days: 2,
      utility_avg_electricity_bill: 1200.0,
      utility_gas_delay_days: 0,
      utility_water_delay_days: 1,
      ecommerce_bnpl_utilization: 45.0,
      ecommerce_refund_rate: 10.0,
      ecommerce_txn_count: 5,
      ecommerce_avg_order_value: 800.0
    });
  };

  const getGaugeData = (score) => {
    if (!score) return [];
    const minScore = 300;
    const maxScore = 850;
    const filled = score - minScore;
    const remaining = maxScore - score;
    return [
      { name: 'Score', value: filled, color: score >= 700 ? '#10b981' : score >= 550 ? '#f59e0b' : '#ef4444' },
      { name: 'Remaining', value: remaining, color: 'rgba(255,255,255,0.06)' }
    ];
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.75fr 1.25fr', gap: '24px', alignItems: 'start' }}>
      
      {/* Slider Controls Column */}
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        
        {/* Preload controls */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sliders size={18} style={{ color: 'var(--primary)' }} />
            <h3 style={{ fontSize: '16px', fontWeight: '600' }}>Alternative Credit Sliders</h3>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', position: 'relative' }}>
              <User size={14} style={{ position: 'absolute', left: '10px', color: 'var(--text-muted)' }} />
              <select
                className="form-input"
                style={{ paddingLeft: '28px', fontSize: '12px', background: 'var(--bg-darker)' }}
                value={selectedApplicantId}
                onChange={(e) => handleApplicantSelect(e.target.value)}
              >
                <option value="">Load Existing Profile...</option>
                {applicants.map(app => (
                  <option key={app.id} value={app.id}>{app.name} (Score: {app.credit_score})</option>
                ))}
              </select>
            </div>
            
            <button className="btn btn-secondary" onClick={resetSliders} style={{ padding: '8px 12px', fontSize: '12px' }}>
              <RefreshCw size={12} />
              Reset
            </button>
          </div>
        </div>

        {/* Sliders Grid organized by Silos */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Telecom Silo */}
          <div>
            <h4 style={{ fontSize: '13px', fontWeight: '700', color: 'var(--primary)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Telecom Client Silo
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Recharge Frequency</span>
                  <span className="slider-value">{features.telecom_recharge_frequency.toFixed(1)} / mo</span>
                </div>
                <input 
                  type="range" min="1" max="10" step="0.5" className="custom-slider" 
                  value={features.telecom_recharge_frequency} 
                  onChange={(e) => handleSliderChange('telecom_recharge_frequency', parseFloat(e.target.value))}
                />
              </div>

              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Average Recharge Size</span>
                  <span className="slider-value">₹{Math.round(features.telecom_avg_recharge_amount)}</span>
                </div>
                <input 
                  type="range" min="50" max="2000" step="50" className="custom-slider" 
                  value={features.telecom_avg_recharge_amount} 
                  onChange={(e) => handleSliderChange('telecom_avg_recharge_amount', parseFloat(e.target.value))}
                />
              </div>

              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Missed Payments</span>
                  <span className="slider-value">{features.telecom_missed_recharges} times</span>
                </div>
                <input 
                  type="range" min="0" max="5" step="1" className="custom-slider" 
                  value={features.telecom_missed_recharges} 
                  onChange={(e) => handleSliderChange('telecom_missed_recharges', parseInt(e.target.value))}
                />
              </div>

              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Data Usage (GB)</span>
                  <span className="slider-value">{features.telecom_data_usage_gb.toFixed(0)} GB</span>
                </div>
                <input 
                  type="range" min="1" max="100" step="2" className="custom-slider" 
                  value={features.telecom_data_usage_gb} 
                  onChange={(e) => handleSliderChange('telecom_data_usage_gb', parseFloat(e.target.value))}
                />
              </div>
            </div>
          </div>

          {/* Utility Silo */}
          <div>
            <h4 style={{ fontSize: '13px', fontWeight: '700', color: '#ec4899', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Utility Client Silo
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Electricity Delay</span>
                  <span className="slider-value">{features.utility_electricity_delay_days} days</span>
                </div>
                <input 
                  type="range" min="0" max="15" step="1" className="custom-slider" 
                  value={features.utility_electricity_delay_days} 
                  onChange={(e) => handleSliderChange('utility_electricity_delay_days', parseInt(e.target.value))}
                />
              </div>

              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Average Electricity Bill</span>
                  <span className="slider-value">₹{Math.round(features.utility_avg_electricity_bill)}</span>
                </div>
                <input 
                  type="range" min="100" max="5000" step="100" className="custom-slider" 
                  value={features.utility_avg_electricity_bill} 
                  onChange={(e) => handleSliderChange('utility_avg_electricity_bill', parseFloat(e.target.value))}
                />
              </div>

              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Gas Late Payments</span>
                  <span className="slider-value">{features.utility_gas_delay_days} days</span>
                </div>
                <input 
                  type="range" min="0" max="10" step="1" className="custom-slider" 
                  value={features.utility_gas_delay_days} 
                  onChange={(e) => handleSliderChange('utility_gas_delay_days', parseInt(e.target.value))}
                />
              </div>

              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Water Late Payments</span>
                  <span className="slider-value">{features.utility_water_delay_days} days</span>
                </div>
                <input 
                  type="range" min="0" max="8" step="1" className="custom-slider" 
                  value={features.utility_water_delay_days} 
                  onChange={(e) => handleSliderChange('utility_water_delay_days', parseInt(e.target.value))}
                />
              </div>
            </div>
          </div>

          {/* E-commerce Silo */}
          <div>
            <h4 style={{ fontSize: '13px', fontWeight: '700', color: 'var(--success)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              E-Commerce Client Silo
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">BNPL Utilization</span>
                  <span className="slider-value">{features.ecommerce_bnpl_utilization.toFixed(0)}%</span>
                </div>
                <input 
                  type="range" min="0" max="100" step="5" className="custom-slider" 
                  value={features.ecommerce_bnpl_utilization} 
                  onChange={(e) => handleSliderChange('ecommerce_bnpl_utilization', parseFloat(e.target.value))}
                />
              </div>

              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Refund/Return Rate</span>
                  <span className="slider-value">{features.ecommerce_refund_rate.toFixed(0)}%</span>
                </div>
                <input 
                  type="range" min="0" max="50" step="2" className="custom-slider" 
                  value={features.ecommerce_refund_rate} 
                  onChange={(e) => handleSliderChange('ecommerce_refund_rate', parseFloat(e.target.value))}
                />
              </div>

              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">E-Commerce Orders</span>
                  <span className="slider-value">{features.ecommerce_txn_count} / mo</span>
                </div>
                <input 
                  type="range" min="0" max="25" step="1" className="custom-slider" 
                  value={features.ecommerce_txn_count} 
                  onChange={(e) => handleSliderChange('ecommerce_txn_count', parseInt(e.target.value))}
                />
              </div>

              <div className="slider-container">
                <div className="slider-header">
                  <span className="slider-label">Average Order Value</span>
                  <span className="slider-value">₹{Math.round(features.ecommerce_avg_order_value)}</span>
                </div>
                <input 
                  type="range" min="50" max="5000" step="100" className="custom-slider" 
                  value={features.ecommerce_avg_order_value} 
                  onChange={(e) => handleSliderChange('ecommerce_avg_order_value', parseFloat(e.target.value))}
                />
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* Simulator Real-Time Score Gauge and SHAP Breakdown */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        {/* Underwriting Dashboard */}
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: '600', color: '#fff', borderBottom: '1px solid var(--border-color)', width: '100%', paddingBottom: '8px', textAlign: 'center' }}>
            Simulated Underwriting Outcome
          </h3>
          
          <div className="score-radial-container">
            <div style={{ width: '150px', height: '100px', overflow: 'hidden', position: 'relative' }}>
              {prediction ? (
                <ResponsiveContainer width="100%" height="150%">
                  <PieChart>
                    <Pie
                      data={getGaugeData(prediction.credit_score)}
                      cx="50%"
                      cy="50%"
                      startAngle={180}
                      endAngle={0}
                      innerRadius={55}
                      outerRadius={70}
                      paddingAngle={0}
                      dataKey="value"
                    >
                      {getGaugeData(prediction.credit_score).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              ) : null}
            </div>
            
            <div className="score-radial-text">
              <span className="radial-score-num">{prediction?.credit_score || "..."}</span>
              <span className="radial-score-label">Risk Score</span>
            </div>
            
            {prediction && (
              <span className={`risk-tier-pill ${prediction.risk_tier.toLowerCase()}`}>
                {prediction.risk_tier} Risk
              </span>
            )}
          </div>

          {prediction && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', width: '100%', fontSize: '12px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Confidence Bounds:</span>
                <strong style={{ color: '#fff' }}>[{prediction.ci_lower} - {prediction.ci_upper}]</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Decision Outcome:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: prediction.credit_score >= 550 ? 'var(--success)' : 'var(--danger)', fontWeight: '700' }}>
                  <CheckCircle2 size={13} />
                  <span>{prediction.credit_score >= 550 ? "PRE-APPROVED" : "REJECTED"}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Explainability (SHAP Waterfall) */}
        {prediction?.shap_contributions && (
          <div className="glass-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '15px' }}>
              <Sparkles size={16} style={{ color: 'var(--warning)' }} />
              <h3 style={{ fontSize: '16px', fontWeight: '600' }}>Simulated SHAP Impact</h3>
            </div>
            
            <div className="shap-bar-container">
              {Object.entries(prediction.shap_contributions)
                .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
                .slice(0, 5) // Top 5 contributors for focus
                .map(([feature, val]) => {
                  const isPositive = val >= 0;
                  const maxBound = 100;
                  const widthPercent = Math.min(100, (Math.abs(val) / maxBound) * 100);
                  
                  return (
                    <div className="shap-bar-row" key={feature}>
                      <span className="shap-bar-label" style={{ width: '150px', fontSize: '11px' }}>
                        {FEATURE_LABELS[feature] || feature}
                      </span>
                      <div className="shap-bar-wrapper">
                        <div 
                          className={`shap-bar-fill ${isPositive ? 'positive' : 'negative'}`}
                          style={{ 
                            width: `${widthPercent}%`,
                            marginLeft: isPositive ? '0' : 'auto',
                            marginRight: isPositive ? 'auto' : '0'
                          }}
                        />
                      </div>
                      <span className="shap-bar-val" style={{ color: isPositive ? 'var(--success)' : 'var(--danger)', width: '50px', fontSize: '11px' }}>
                        {isPositive ? `+${val.toFixed(1)}` : `${val.toFixed(1)}`}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

      </div>

    </div>
  );
}
