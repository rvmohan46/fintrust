import React, { useState, useEffect, useRef } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Play, Square, Settings, ShieldAlert, Cpu, Server, Database } from 'lucide-react';

export default function FederatedTrainingView({ apiBase }) {
  const [rounds, setRounds] = useState(10);
  const [epochs, setEpochs] = useState(2);
  const [lr, setLr] = useState(0.01);
  const [dpEnabled, setDpEnabled] = useState(true);
  const [noiseMultiplier, setNoiseMultiplier] = useState(0.8);
  const [maxGradNorm, setMaxGradNorm] = useState(1.0);
  
  const [status, setStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [isTraining, setIsTraining] = useState(false);
  
  const timerRef = useRef(null);

  const fetchStatus = async () => {
    try {
      const res = await fetch(`${apiBase}/train/status`);
      const data = await res.json();
      setStatus(data);
      
      const trainingActive = data.training_active === 1;
      setIsTraining(trainingActive);
      
      // Update training history
      if (data.round_number > 0) {
        setHistory(prev => {
          // If round is 1, reset history or make sure we don't duplicate
          const exists = prev.some(h => h.round === data.round_number);
          if (exists) return prev;
          
          const newEntry = {
            round: data.round_number,
            accuracy: data.global_accuracy * 100,
            loss: data.global_loss,
            epsilon: data.epsilon_spent === Infinity ? null : data.epsilon_spent,
            siloA: data.telecom_silo_accuracy * 100,
            siloB: data.utility_silo_accuracy * 100,
            siloC: data.ecommerce_silo_accuracy * 100,
          };
          
          // Sort by round number
          return [...prev, newEntry].sort((a, b) => a.round - b.round);
        });
      } else {
        // Round number is 0 (training restarted or idle)
        if (!trainingActive) {
          // Keep history if we finished, only reset if a new run has started
        }
      }
    } catch (e) {
      console.error("Error fetching simulation status:", e);
    }
  };

  useEffect(() => {
    // Initial status fetch
    fetchStatus();
    
    // Poll status every 1 second
    timerRef.current = setInterval(fetchStatus, 1000);
    
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const handleStartTraining = async () => {
    try {
      setIsTraining(true);
      setHistory([]); // Clear history for new run
      setStatus({ training_active: 1, round_number: 0 });
      
      const res = await fetch(`${apiBase}/train/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rounds,
          epochs,
          lr,
          dp_enabled: dpEnabled,
          noise_multiplier: noiseMultiplier,
          max_grad_norm: maxGradNorm
        })
      });
      const data = await res.json();
      if (res.ok && data.history) {
        const historyData = data.history;
        let roundIdx = 0;
        
        // Temporarily pause global poller
        if (timerRef.current) clearInterval(timerRef.current);
        
        const playTimer = setInterval(() => {
          if (roundIdx < historyData.length) {
            const currentRoundData = historyData[roundIdx];
            setStatus({
              training_active: roundIdx === historyData.length - 1 ? 0 : 1,
              round_number: currentRoundData.round_number,
              global_accuracy: currentRoundData.global_accuracy,
              global_loss: currentRoundData.global_loss,
              epsilon_spent: currentRoundData.epsilon_spent,
              telecom_silo_accuracy: currentRoundData.telecom_silo_accuracy,
              utility_silo_accuracy: currentRoundData.utility_silo_accuracy,
              ecommerce_silo_accuracy: currentRoundData.ecommerce_silo_accuracy,
            });
            
            setHistory(prev => {
              const newEntry = {
                round: currentRoundData.round_number,
                accuracy: currentRoundData.global_accuracy * 100,
                loss: currentRoundData.global_loss,
                epsilon: currentRoundData.epsilon_spent === Infinity ? null : currentRoundData.epsilon_spent,
                siloA: currentRoundData.telecom_silo_accuracy * 100,
                siloB: currentRoundData.utility_silo_accuracy * 100,
                siloC: currentRoundData.ecommerce_silo_accuracy * 100,
              };
              return [...prev, newEntry];
            });
            roundIdx++;
          } else {
            clearInterval(playTimer);
            setIsTraining(false);
            // Resume regular polling
            timerRef.current = setInterval(fetchStatus, 2000);
          }
        }, 1000);
      } else {
        setIsTraining(false);
        alert("Failed to start training: " + (data.detail || "Server error"));
      }
    } catch (e) {
      setIsTraining(false);
      alert("Error starting training run: " + e.message);
    }
  };

  const handleStopTraining = async () => {
    try {
      const res = await fetch(`${apiBase}/train/stop`, { method: 'POST' });
      if (res.ok) {
        setIsTraining(false);
      }
    } catch (e) {
      alert("Error stopping training run: " + e.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      
      {/* Visualizer network animation and configuration panel */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '24px', alignItems: 'stretch' }}>
        
        {/* Network diagram panel */}
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#fff', marginBottom: '4px' }}>
              Federated Training Network Diagram
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
              {isTraining ? `Round ${status?.round_number || 1} in progress. Clients are uploading local gradients...` : "Network idle. Configure hyperparameters and trigger training."}
            </p>
          </div>
          
          <div className="fl-visualizer">
            {/* Connecting lines */}
            <div className="visual-link a-to-server"></div>
            <div className="visual-link c-to-server"></div>
            <div className="visual-link" style={{ width: '130px', transform: 'translate(0px, -20px) rotate(90deg)' }}></div>
            
            {/* Moving pulses while training */}
            {isTraining && (
              <>
                <div className="visual-pulse active-a"></div>
                <div className="visual-pulse active-b"></div>
                <div className="visual-pulse active-c"></div>
              </>
            )}
            
            {/* Silo A Node */}
            <div className="visual-node silo-a">
              <div className="visual-node-circle">
                <Database size={22} style={{ color: 'var(--primary)' }} />
              </div>
              <span className="visual-node-label">Telecom Silo (A)</span>
              {isTraining && <span style={{ fontSize: '9px', color: 'var(--text-secondary)' }}>Training local...</span>}
            </div>

            {/* Silo B Node */}
            <div className="visual-node silo-b">
              <div className="visual-node-circle">
                <Database size={22} style={{ color: '#ec4899' }} />
              </div>
              <span className="visual-node-label">Utility Silo (B)</span>
              {isTraining && <span style={{ fontSize: '9px', color: 'var(--text-secondary)' }}>Training local...</span>}
            </div>

            {/* Silo C Node */}
            <div className="visual-node silo-c">
              <div className="visual-node-circle">
                <Database size={22} style={{ color: 'var(--success)' }} />
              </div>
              <span className="visual-node-label">E-Commerce Silo (C)</span>
              {isTraining && <span style={{ fontSize: '9px', color: 'var(--text-secondary)' }}>Training local...</span>}
            </div>

            {/* Server Node */}
            <div className={`visual-node server ${isTraining ? "active" : ""}`}>
              <div className="visual-node-circle">
                <Server size={28} style={{ color: '#fff' }} />
              </div>
              <span className="visual-node-label" style={{ fontWeight: '700', color: '#fff' }}>Central Aggregator</span>
              {isTraining && <span style={{ fontSize: '9px', color: '#a78bfa' }}>FedAvg & Decrypt...</span>}
            </div>
          </div>
        </div>

        {/* Hyperparameter Settings */}
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyBetween: 'space-between', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
            <Settings size={18} style={{ color: 'var(--primary)' }} />
            <h3 style={{ fontSize: '16px', fontWeight: '600' }}>Training Configuration</h3>
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', flex: 1 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label">Federated Rounds</label>
                <input 
                  type="number" 
                  className="form-input" 
                  value={rounds} 
                  onChange={(e) => setRounds(parseInt(e.target.value))} 
                  disabled={isTraining}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Local Epochs</label>
                <input 
                  type="number" 
                  className="form-input" 
                  value={epochs} 
                  onChange={(e) => setEpochs(parseInt(e.target.value))}
                  disabled={isTraining}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Learning Rate: <span style={{ fontFamily: 'monospace', color: 'var(--primary)' }}>{lr}</span></label>
              <input 
                type="range" 
                min="0.001" 
                max="0.1" 
                step="0.005"
                className="custom-slider" 
                value={lr} 
                onChange={(e) => setLr(parseFloat(e.target.value))}
                disabled={isTraining}
              />
            </div>

            <div style={{ padding: '12px', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-color)', marginTop: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ fontSize: '13px', fontWeight: '600', color: '#fff' }}>Differential Privacy (Opacus)</span>
                <input 
                  type="checkbox" 
                  checked={dpEnabled} 
                  onChange={(e) => setDpEnabled(e.target.checked)}
                  disabled={isTraining}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
              </div>
              
              {dpEnabled ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div className="form-group">
                    <label className="form-label">Noise Multiplier ($\sigma$): <span style={{ fontFamily: 'monospace', color: 'var(--warning)' }}>{noiseMultiplier}</span></label>
                    <input 
                      type="range" 
                      min="0.3" 
                      max="2.5" 
                      step="0.1"
                      className="custom-slider" 
                      value={noiseMultiplier} 
                      onChange={(e) => setNoiseMultiplier(parseFloat(e.target.value))}
                      disabled={isTraining}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Max Gradient Norm ($C$): <span style={{ fontFamily: 'monospace', color: 'var(--warning)' }}>{maxGradNorm}</span></label>
                    <input 
                      type="range" 
                      min="0.1" 
                      max="3.0" 
                      step="0.1"
                      className="custom-slider" 
                      value={maxGradNorm} 
                      onChange={(e) => setMaxGradNorm(parseFloat(e.target.value))}
                      disabled={isTraining}
                    />
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', color: 'var(--danger)', fontSize: '11px', padding: '6px 0' }}>
                  <ShieldAlert size={14} />
                  <span>WARNING: Individual credit records can be reconstructed without DP layers enabled.</span>
                </div>
              )}
            </div>
          </div>
          
          <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
            {!isTraining ? (
              <button className="btn btn-primary" onClick={handleStartTraining} style={{ flex: 1 }}>
                <Play size={16} />
                Start Federated Simulation
              </button>
            ) : (
              <button className="btn btn-danger" onClick={handleStopTraining} style={{ flex: 1 }}>
                <Square size={16} />
                Abort Simulation
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Monitor Metrics Graphs */}
      {history.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '24px' }}>
          
          {/* Accuracy and Loss Chart */}
          <div className="glass-card">
            <h3 style={{ marginBottom: '20px', fontSize: '16px', fontWeight: '600' }}>Global Model Convergence</h3>
            <div style={{ height: '240px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="round" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} label={{ value: 'Round', position: 'insideBottom', offset: -5, fill: 'var(--text-muted)' }} />
                  <YAxis yAxisId="left" domain={[0, 100]} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-darker)', borderColor: 'var(--border-color)', color: '#fff' }} />
                  <Line yAxisId="left" type="monotone" dataKey="accuracy" stroke="var(--success)" name="Accuracy (%)" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                  <Line yAxisId="right" type="monotone" dataKey="loss" stroke="var(--danger)" name="Loss" strokeWidth={1.5} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Privacy Budget Epsilon Chart */}
          <div className="glass-card">
            <h3 style={{ marginBottom: '20px', fontSize: '16px', fontWeight: '600' }}>Privacy Budget Consumption ($\epsilon$)</h3>
            <div style={{ height: '240px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history.filter(h => h.epsilon !== null)} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="round" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-darker)', borderColor: 'var(--border-color)', color: '#fff' }} />
                  <Line type="monotone" dataKey="epsilon" stroke="var(--warning)" name="Epsilon Spent" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Client Silo Comparison */}
          <div className="glass-card" style={{ gridColumn: 'span 2' }}>
            <h3 style={{ marginBottom: '20px', fontSize: '16px', fontWeight: '600' }}>Local Client Training Local Performance Comparison</h3>
            <div style={{ height: '240px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="round" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-darker)', borderColor: 'var(--border-color)', color: '#fff' }} />
                  <Line type="monotone" dataKey="siloA" stroke="var(--primary)" name="Silo A (Telecom)" strokeWidth={1.5} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="siloB" stroke="#ec4899" name="Silo B (Utility)" strokeWidth={1.5} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="siloC" stroke="var(--success)" name="Silo C (E-commerce)" strokeWidth={1.5} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>
      )}
      
    </div>
  );
}
