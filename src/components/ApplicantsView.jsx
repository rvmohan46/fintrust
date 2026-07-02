import React, { useState, useEffect } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Search, UserCheck, ShieldAlert, Sparkles, Phone, Lightbulb, ShoppingBag } from 'lucide-react';

// Maps backend feature names to readable business terms
export const FEATURE_LABELS = {
  telecom_recharge_frequency: "Mobile Recharge Frequency",
  telecom_avg_recharge_amount: "Average Recharge Size",
  telecom_missed_recharges: "Missed Cellular Payments",
  telecom_data_usage_gb: "Data Usage Rate (GB)",
  utility_electricity_delay_days: "Electricity Delay Punctuality",
  utility_avg_electricity_bill: "Average Electricity Bill",
  utility_gas_delay_days: "Gas Late Payments",
  utility_water_delay_days: "Water Late Payments",
  ecommerce_bnpl_utilization: "BNPL Account Utilization",
  ecommerce_refund_rate: "Product Return Rate",
  ecommerce_txn_count: "E-Commerce Activity",
  ecommerce_avg_order_value: "Average Order Value"
};

export default function ApplicantsView({ apiBase }) {
  const [applicants, setApplicants] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchApplicants = async () => {
    try {
      setLoading(true);
      let url = `${apiBase}/applicants?`;
      if (search) url += `search=${search}&`;
      if (tierFilter) url += `tier=${tierFilter}&`;
      
      const res = await fetch(url);
      const data = await res.json();
      setApplicants(data);
      if (data.length > 0 && !selectedId) {
        setSelectedId(data[0].id);
      }
    } catch (e) {
      console.error("Error fetching applicants:", e);
    } finally {
      setLoading(false);
    }
  };

  const fetchDetail = async (id) => {
    if (!id) return;
    try {
      setDetailLoading(true);
      const res = await fetch(`${apiBase}/applicants/${id}`);
      const data = await res.json();
      setDetail(data);
    } catch (e) {
      console.error("Error fetching applicant detail:", e);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    fetchApplicants();
  }, [search, tierFilter]);

  useEffect(() => {
    fetchDetail(selectedId);
  }, [selectedId]);

  // Construct data for score gauge (half circle)
  const getGaugeData = (score) => {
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
    <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1.75fr', gap: '24px', alignItems: 'start' }}>
      
      {/* List Column */}
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        
        {/* Filters */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '600' }}>Applicants List</h3>
          
          <div style={{ display: 'flex', position: 'relative' }}>
            <input 
              type="text" 
              className="form-input" 
              placeholder="Search applicant name..." 
              style={{ width: '100%', paddingLeft: '36px' }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '13px', color: 'var(--text-muted)' }} />
          </div>

          <div className="form-group">
            <select 
              className="form-input" 
              value={tierFilter} 
              onChange={(e) => setTierFilter(e.target.value)}
              style={{ background: 'rgba(10, 14, 23, 0.9)' }}
            >
              <option value="">All Risk Tiers</option>
              <option value="Low">Low Risk (Score &gt;= 700)</option>
              <option value="Medium">Medium Risk (550-699)</option>
              <option value="High">High Risk (Score &lt; 550)</option>
            </select>
          </div>
        </div>

        {/* Applicants Table */}
        <div className="applicant-table-wrapper" style={{ maxHeight: '480px', overflowY: 'auto' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-secondary)' }}>Querying ledger...</div>
          ) : applicants.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>No profiles match filters</div>
          ) : (
            <table className="applicant-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Score</th>
                  <th>Tier</th>
                </tr>
              </thead>
              <tbody>
                {applicants.map(app => (
                  <tr 
                    key={app.id} 
                    className={selectedId === app.id ? 'selected' : ''}
                    onClick={() => setSelectedId(app.id)}
                  >
                    <td style={{ fontWeight: '500' }}>{app.name}</td>
                    <td style={{ fontFamily: 'JetBrains Mono', fontWeight: '600' }}>{app.credit_score}</td>
                    <td>
                      <span className={`risk-tier-pill ${app.risk_tier.toLowerCase()}`} style={{ fontSize: '9px', padding: '2px 6px', margin: 0 }}>
                        {app.risk_tier}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Details & SHAP Explanation Column */}
      <div>
        {detailLoading ? (
          <div className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '300px', color: 'var(--text-secondary)' }}>
            Retrieving local encrypted records...
          </div>
        ) : detail ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* Applicant Credit Profile Card */}
            <div className="glass-card" style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '24px', alignItems: 'center' }}>
              
              {/* Left Column: Radial score */}
              <div className="score-radial-container">
                <div style={{ width: '150px', height: '100px', overflow: 'hidden', position: 'relative' }}>
                  <ResponsiveContainer width="100%" height="150%">
                    <PieChart>
                      <Pie
                        data={getGaugeData(detail.credit_score)}
                        cx="50%"
                        cy="50%"
                        startAngle={180}
                        endAngle={0}
                        innerRadius={55}
                        outerRadius={70}
                        paddingAngle={0}
                        dataKey="value"
                      >
                        {getGaugeData(detail.credit_score).map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                
                <div className="score-radial-text">
                  <span className="radial-score-num">{detail.credit_score}</span>
                  <span className="radial-score-label">Risk Score</span>
                </div>
                
                <span className={`risk-tier-pill ${detail.risk_tier.toLowerCase()}`}>
                  {detail.risk_tier} Risk
                </span>
              </div>

              {/* Right Column: Profile Stats */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <h2 style={{ fontSize: '20px', fontWeight: '700', color: '#fff' }}>{detail.name}</h2>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                  <span>Applicant ID: <strong>FT-{1000 + detail.id}</strong></span>
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                  <span>Confidence Interval: <strong>[{detail.ci_lower} - {detail.ci_upper}]</strong></span>
                </div>
                
                <div style={{ padding: '8px 12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', borderRadius: '8px', marginTop: '8px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)' }}>
                    <UserCheck size={14} />
                    <strong>Federated Credit Decision:</strong>
                  </div>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {detail.credit_score >= 550 ? "Loan Approved. Model evaluates client as creditworthy." : "Review required. Model indicates high default risk."}
                  </span>
                </div>
              </div>
            </div>

            {/* Explainable AI (SHAP Contributions) */}
            <div className="glass-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '15px' }}>
                <Sparkles size={16} style={{ color: 'var(--warning)' }} />
                <h3 style={{ fontSize: '16px', fontWeight: '600' }}>SHAP Explainability Panel</h3>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                Shows exactly how alternative credit signals pushed the score up (+) or down (-) relative to the baseline score (average applicant).
              </p>

              {/* SHAP Attributions Bar Chart */}
              <div className="shap-bar-container">
                {Object.entries(detail.shap_contributions)
                  .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])) // Sort by absolute importance
                  .map(([feature, val]) => {
                    const isPositive = val >= 0;
                    const maxBound = 100; // Normalizing boundary for bar display
                    const widthPercent = Math.min(100, (Math.abs(val) / maxBound) * 100);
                    
                    return (
                      <div className="shap-bar-row" key={feature}>
                        <span className="shap-bar-label">{FEATURE_LABELS[feature] || feature}</span>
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
                        <span className="shap-bar-val" style={{ color: isPositive ? 'var(--success)' : 'var(--danger)' }}>
                          {isPositive ? `+${val.toFixed(1)}` : `${val.toFixed(1)}`}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Raw Silo Features Panels */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
              
              {/* Telecom features */}
              <div className="glass-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px', marginBottom: '10px' }}>
                  <Phone size={14} style={{ color: 'var(--primary)' }} />
                  <span style={{ fontSize: '13px', fontWeight: '700' }}>Telecom Data</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Recharges/mo:</span>
                    <strong style={{ color: '#fff' }}>{detail.telecom.recharge_frequency.toFixed(1)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Avg Recharge:</span>
                    <strong style={{ color: '#fff' }}>₹{Math.round(detail.telecom.avg_recharge_amount)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Missed Recharges:</span>
                    <strong style={{ color: detail.telecom.missed_recharges > 0 ? 'var(--danger)' : '#fff' }}>
                      {detail.telecom.missed_recharges}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Data Usage:</span>
                    <strong style={{ color: '#fff' }}>{detail.telecom.data_usage_gb.toFixed(1)} GB</strong>
                  </div>
                </div>
              </div>

              {/* Utility features */}
              <div className="glass-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px', marginBottom: '10px' }}>
                  <Lightbulb size={14} style={{ color: '#ec4899' }} />
                  <span style={{ fontSize: '13px', fontWeight: '700' }}>Utility Data</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Elec Delay:</span>
                    <strong style={{ color: detail.utility.electricity_delay_days > 2 ? 'var(--danger)' : '#fff' }}>
                      {detail.utility.electricity_delay_days} days
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Avg Elec Bill:</span>
                    <strong style={{ color: '#fff' }}>₹{Math.round(detail.utility.avg_electricity_bill)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Gas Delay:</span>
                    <strong style={{ color: detail.utility.gas_delay_days > 2 ? 'var(--danger)' : '#fff' }}>
                      {detail.utility.gas_delay_days} days
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Water Delay:</span>
                    <strong style={{ color: detail.utility.water_delay_days > 2 ? 'var(--danger)' : '#fff' }}>
                      {detail.utility.water_delay_days} days
                    </strong>
                  </div>
                </div>
              </div>

              {/* E-commerce features */}
              <div className="glass-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px', marginBottom: '10px' }}>
                  <ShoppingBag size={14} style={{ color: 'var(--success)' }} />
                  <span style={{ fontSize: '13px', fontWeight: '700' }}>E-Commerce Data</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>BNPL Util:</span>
                    <strong style={{ color: detail.ecommerce.bnpl_utilization > 60 ? 'var(--warning)' : '#fff' }}>
                      {detail.ecommerce.bnpl_utilization.toFixed(1)}%
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Refund Rate:</span>
                    <strong style={{ color: '#fff' }}>{detail.ecommerce.refund_rate.toFixed(1)}%</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Orders/mo:</span>
                    <strong style={{ color: '#fff' }}>{detail.ecommerce.txn_count}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Avg Order:</span>
                    <strong style={{ color: '#fff' }}>₹{Math.round(detail.ecommerce.avg_order_value)}</strong>
                  </div>
                </div>
              </div>

            </div>

          </div>
        ) : (
          <div className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '300px', color: 'var(--text-muted)' }}>
            Select an applicant to review their dossier
          </div>
        )}
      </div>

    </div>
  );
}
