import React, { useState, useEffect } from 'react';
import { Database, ShieldCheck, UserCheck, Sliders, PlayCircle, Activity } from 'lucide-react';
import DashboardView from './components/DashboardView';
import FederatedTrainingView from './components/FederatedTrainingView';
import ApplicantsView from './components/ApplicantsView';
import WhatIfSimulator from './components/WhatIfSimulator';

const API_BASE = "/api";

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isTraining, setIsTraining] = useState(false);
  const [roundNumber, setRoundNumber] = useState(0);

  // Poll training status to update global header indicator
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const res = await fetch(`${API_BASE}/train/status`);
        if (res.ok) {
          const data = await res.json();
          setIsTraining(data.training_active === 1);
          setRoundNumber(data.round_number);
        }
      } catch (e) {
        // Silently fail if server is down, keep status offline
      }
    };
    
    checkStatus();
    const interval = setInterval(checkStatus, 1500);
    return () => clearInterval(interval);
  }, []);

  const renderView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView apiBase={API_BASE} />;
      case 'training':
        return <FederatedTrainingView apiBase={API_BASE} />;
      case 'applicants':
        return <ApplicantsView apiBase={API_BASE} />;
      case 'simulator':
        return <WhatIfSimulator apiBase={API_BASE} />;
      default:
        return <DashboardView apiBase={API_BASE} />;
    }
  };

  const getHeaderDetails = () => {
    switch (activeTab) {
      case 'dashboard':
        return { title: "Alternative Credit Dashboard", desc: "Overview of secure data silos, credit score distributions, and population statistics." };
      case 'training':
        return { title: "Federated Learning Orchestrator", desc: "Train a global credit model across distributed, non-centralized data silos with Differential Privacy." };
      case 'applicants':
        return { title: "Secure Underwriting Terminal", desc: "Review alternative applicant profiles, risk scores, confidence bounds, and SHAP explainability." };
      case 'simulator':
        return { title: "Interactive 'What-If' Sandbox", desc: "Modify simulated alternative variables in real-time to analyze credit scoring fluctuations." };
      default:
        return { title: "FinTrust Platform", desc: "" };
    }
  };

  const header = getHeaderDetails();

  return (
    <div className="app-container">
      
      {/* Sidebar Navigation */}
      <nav className="sidebar">
        <div className="logo-container">
          <div className="logo-icon">
            <ShieldCheck size={20} color="#fff" />
          </div>
          <span className="logo-text">FinTrust</span>
        </div>

        <ul className="nav-links">
          <li 
            className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <Database size={16} />
            <span>Dashboard</span>
          </li>
          
          <li 
            className={`nav-item ${activeTab === 'training' ? 'active' : ''}`}
            onClick={() => setActiveTab('training')}
          >
            <PlayCircle size={16} />
            <span>Federated Training</span>
          </li>

          <li 
            className={`nav-item ${activeTab === 'applicants' ? 'active' : ''}`}
            onClick={() => setActiveTab('applicants')}
          >
            <UserCheck size={16} />
            <span>Secure Underwriting</span>
          </li>

          <li 
            className={`nav-item ${activeTab === 'simulator' ? 'active' : ''}`}
            onClick={() => setActiveTab('simulator')}
          >
            <Sliders size={16} />
            <span>What-If Sandbox</span>
          </li>
        </ul>

        <div className="sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <Activity size={12} style={{ color: 'var(--primary)' }} />
            <span>FinTrust Core v2.0</span>
          </div>
          <span>Secure Federated Scoring</span>
        </div>
      </nav>

      {/* Main View Area */}
      <main className="main-content">
        
        {/* Top Header */}
        <header className="top-header">
          <div className="header-title">
            <h1>{header.title}</h1>
            <p>{header.desc}</p>
          </div>
          
          {isTraining ? (
            <div className="system-status training">
              <span className="status-dot-pulse"></span>
              <span>FL Training Active (Round {roundNumber})</span>
            </div>
          ) : (
            <div className="system-status">
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--success)' }}></div>
              <span>Secured Platform Online</span>
            </div>
          )}
        </header>

        {/* View Component */}
        {renderView()}

      </main>

    </div>
  );
}
