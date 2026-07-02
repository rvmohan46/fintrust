import React, { useState, useEffect } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { Database, ShieldCheck, Users, BarChart3, RotateCw } from 'lucide-react';

export default function DashboardView({ apiBase }) {
  const [stats, setStats] = useState(null);
  const [silos, setSilos] = useState([]);
  const [samples, setSamples] = useState(400);
  const [generating, setGenerating] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const statsRes = await fetch(`${apiBase}/statistics`);
      const statsData = await statsRes.json();
      setStats(statsData);

      const silosRes = await fetch(`${apiBase}/silos`);
      const silosData = await silosRes.json();
      setSilos(silosData);
    } catch (e) {
      console.error("Error loading dashboard metrics:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleGenerateData = async () => {
    try {
      setGenerating(true);
      const res = await fetch(`${apiBase}/generate-data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ samples })
      });
      if (res.ok) {
        alert(`Successfully bootstrapped ${samples} applicant credit records!`);
        fetchDashboardData();
      } else {
        const err = await res.json();
        alert(`Failed to generate: ${err.detail || "Server error"}`);
      }
    } catch (e) {
      alert("Error generating synthetic profiles: " + e.message);
    } finally {
      setGenerating(false);
    }
  };

  if (loading && !stats) {
    return <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>Gathering secure alternative financial data metrics...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      
      {/* KPI Cards Grid */}
      <div className="dashboard-grid">
        <div className="glass-card stat-card">
          <div className="stat-info">
            <span className="stat-label">Federated Population</span>
            <span className="stat-value">{stats?.total_applicants || 0}</span>
          </div>
          <div className="stat-icon">
            <Users size={24} />
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-info">
            <span className="stat-label">Average Credit Score</span>
            <span className="stat-value">{stats?.average_credit_score ? Math.round(stats.average_credit_score) : 0}</span>
          </div>
          <div className="stat-icon" style={{ color: 'var(--secondary)' }}>
            <BarChart3 size={24} />
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-info">
            <span className="stat-label">Differential Privacy Layer</span>
            <span className="stat-value" style={{ fontSize: '24px', color: 'var(--success)', marginTop: '8px' }}>Opacus DP-SGD</span>
          </div>
          <div className="stat-icon" style={{ color: 'var(--success)' }}>
            <ShieldCheck size={24} />
          </div>
        </div>
      </div>

      {/* Main Charts & Controls Section */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '24px' }}>
        
        {/* Risk Distribution Chart */}
        <div className="glass-card">
          <h3 style={{ marginBottom: '20px', fontSize: '16px', fontWeight: '600' }}>Credit Risk Tier Allocation</h3>
          <div style={{ height: '240px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {stats?.risk_distribution ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.risk_distribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {stats.risk_distribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'var(--bg-darker)', borderColor: 'var(--border-color)', color: '#fff' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : <span style={{ color: 'var(--text-muted)' }}>No distribution data</span>}
            
            {/* Color Legend */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingLeft: '20px' }}>
              {stats?.risk_distribution?.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                  <div style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: item.color }} />
                  <span style={{ color: 'var(--text-secondary)' }}>{item.name}: <strong>{item.value}</strong></span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Credit Score Histogram */}
        <div className="glass-card">
          <h3 style={{ marginBottom: '20px', fontSize: '16px', fontWeight: '600' }}>Population Credit Score Distribution</h3>
          <div style={{ height: '240px' }}>
            {stats?.score_distribution ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.score_distribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="range" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <Tooltip 
                    cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                    contentStyle={{ backgroundColor: 'var(--bg-darker)', borderColor: 'var(--border-color)', color: '#fff' }}
                  />
                  <Bar dataKey="count" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <span style={{ color: 'var(--text-muted)' }}>No scoring metrics found</span>}
          </div>
        </div>
      </div>

      {/* Bootstrapper Control panel */}
      <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#fff', marginBottom: '4px' }}>Synthetic Credit Data Generator</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Bootstrap custom, high-fidelity synthetic profiles matching credit metrics (bill delays, recharge patterns, BNPL usage).
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
            <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Profiles size:</label>
            <input 
              type="number" 
              className="form-input" 
              style={{ width: '100px' }} 
              value={samples} 
              onChange={(e) => setSamples(e.target.value)} 
              min={50} 
              max={1500}
            />
          </div>
          <button className="btn btn-primary" onClick={handleGenerateData} disabled={generating}>
            <RotateCw size={16} className={generating ? "spin" : ""} />
            {generating ? "Synthesizing Profiles..." : "Generate & Reload Dataset"}
          </button>
        </div>
      </div>

      {/* Federated Data Silos Description */}
      <div className="silos-section">
        <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#fff' }}>Simulated Federated Data Silos</h2>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
          FinTrust leverages local data silos, preserving individual record security. Lenders train local models privately; only model parameters are sent for global aggregation.
        </p>
        
        <div className="silo-cards-container">
          {silos.map((silo, idx) => (
            <div key={silo.id} className="glass-card silo-card">
              <div className="silo-header">
                <span className="silo-name">{silo.name}</span>
                <span className={`silo-badge ${silo.id}`}>{silo.record_count} Records</span>
              </div>
              <p className="silo-desc">{silo.description}</p>
              
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600', display: 'block', marginBottom: '6px' }}>
                  Alternative Credit Signals:
                </span>
                <div className="silo-features-list">
                  {silo.features.map(f => (
                    <span key={f} className="feature-tag">{f}</span>
                  ))}
                </div>
              </div>
              
              <div className="silo-meta">
                <span>Secure Local Database</span>
                <span style={{ color: 'var(--success)' }}>Connected</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      
    </div>
  );
}
