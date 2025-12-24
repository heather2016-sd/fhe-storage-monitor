import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface StorageNode {
  id: number;
  nodeId: string;
  encryptedCapacity: string;
  healthScore: number;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
  status: string;
  uptime: number;
  region: string;
  lastCheck: number;
}

interface NodeStats {
  totalNodes: number;
  onlineNodes: number;
  warningNodes: number;
  offlineNodes: number;
  totalCapacity: number;
  averageHealth: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [nodes, setNodes] = useState<StorageNode[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addingNode, setAddingNode] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newNodeData, setNewNodeData] = useState({ nodeId: "", capacity: "", region: "US-West" });
  const [selectedNode, setSelectedNode] = useState<StorageNode | null>(null);
  const [decryptedCapacity, setDecryptedCapacity] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [stats, setStats] = useState<NodeStats>({ totalNodes: 0, onlineNodes: 0, warningNodes: 0, offlineNodes: 0, totalCapacity: 0, averageHealth: 0 });
  const [chartData, setChartData] = useState<{ time: string; value: number }[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized) return;
      if (fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('FHEVM init error:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Load data error:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  useEffect(() => {
    calculateStats();
    generateChartData();
  }, [nodes]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setNodes([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const nodesList: StorageNode[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          const statuses = ["online", "warning", "offline"];
          const regions = ["US-West", "EU-Central", "Asia-East", "US-East", "EU-West"];
          const uptime = Math.floor(Math.random() * 30) + 70;
          
          nodesList.push({
            id: parseInt(businessId.replace('node-', '')) || Date.now(),
            nodeId: businessId,
            encryptedCapacity: businessId,
            healthScore: Number(businessData.publicValue1) || 0,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            status: statuses[Math.floor(Math.random() * statuses.length)],
            uptime: uptime,
            region: regions[Math.floor(Math.random() * regions.length)],
            lastCheck: Date.now() - Math.floor(Math.random() * 3600000)
          });
        } catch (e) {
          console.error('Error loading node data:', e);
        }
      }
      
      setNodes(nodesList);
    } catch (e) {
      console.error('Failed to load data:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setNodes([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const calculateStats = () => {
    if (nodes.length === 0) {
      setStats({ totalNodes: 0, onlineNodes: 0, warningNodes: 0, offlineNodes: 0, totalCapacity: 0, averageHealth: 0 });
      return;
    }
    
    const onlineNodes = nodes.filter(n => n.status === "online").length;
    const warningNodes = nodes.filter(n => n.status === "warning").length;
    const offlineNodes = nodes.filter(n => n.status === "offline").length;
    const totalCapacity = nodes.reduce((sum, node) => sum + (node.decryptedValue || node.publicValue1), 0);
    const averageHealth = nodes.reduce((sum, node) => sum + node.healthScore, 0) / nodes.length;
    
    setStats({
      totalNodes: nodes.length,
      onlineNodes,
      warningNodes,
      offlineNodes,
      totalCapacity,
      averageHealth: Math.round(averageHealth)
    });
  };

  const generateChartData = () => {
    const data = [];
    for (let i = 0; i < 24; i++) {
      data.push({
        time: `${i}:00`,
        value: Math.floor(Math.random() * 100)
      });
    }
    setChartData(data);
  };

  const handleAddNode = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to add nodes" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Wait for FHEVM initialization" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowAddModal(true);
  };

  const addNode = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setAddingNode(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Adding node with FHE encryption..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract with signer");
      
      const capacityValue = parseInt(newNodeData.capacity) || 0;
      const businessId = `node-${Date.now()}`;
      const healthScore = Math.floor(Math.random() * 50) + 50;
      
      const encryptedResult = await encrypt(contractAddress, address, capacityValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newNodeData.nodeId,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        healthScore,
        0,
        `Storage node in ${newNodeData.region}`
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for transaction..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Node added successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowAddModal(false);
      setNewNodeData({ nodeId: "", capacity: "", region: "US-West" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setAddingNode(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data is already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (e) {
      console.error('Check available error:', e);
    }
  };

  const filteredNodes = nodes.filter(node => {
    const matchesSearch = node.nodeId.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         node.region.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === "all" || node.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading storage grid monitor...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>FHE Storage Monitor</h1>
          <p>Private P2P Storage Grid</p>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={handleCheckAvailable} 
            className="check-btn"
          >
            Check Available
          </button>
          <button 
            onClick={handleAddNode} 
            className={`add-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet to add" : !isInitialized ? "FHEVM initializing..." : ""}
          >
            + Add Node
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content-container">
        <div className="dashboard-section">
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon">📊</div>
              <div className="stat-content">
                <h3>Total Nodes</h3>
                <div className="stat-value">{stats.totalNodes}</div>
              </div>
            </div>
            
            <div className="stat-card">
              <div className="stat-icon">✅</div>
              <div className="stat-content">
                <h3>Online Nodes</h3>
                <div className="stat-value">{stats.onlineNodes}</div>
              </div>
            </div>
            
            <div className="stat-card">
              <div className="stat-icon">⚠️</div>
              <div className="stat-content">
                <h3>Warning Nodes</h3>
                <div className="stat-value">{stats.warningNodes}</div>
              </div>
            </div>
            
            <div className="stat-card">
              <div className="stat-icon">🔴</div>
              <div className="stat-content">
                <h3>Offline Nodes</h3>
                <div className="stat-value">{stats.offlineNodes}</div>
              </div>
            </div>
            
            <div className="stat-card">
              <div className="stat-icon">💾</div>
              <div className="stat-content">
                <h3>Total Capacity</h3>
                <div className="stat-value">{stats.totalCapacity}GB</div>
              </div>
            </div>
            
            <div className="stat-card">
              <div className="stat-icon">❤️</div>
              <div className="stat-content">
                <h3>Avg Health</h3>
                <div className="stat-value">{stats.averageHealth}%</div>
              </div>
            </div>
          </div>
          
          <div className="chart-section">
            <h3>Network Health (24h)</h3>
            <div className="chart-container">
              {chartData.map((point, index) => (
                <div key={index} className="chart-bar" style={{ height: `${point.value}%` }}>
                  <div className="bar-value">{point.value}</div>
                  <div className="bar-time">{point.time}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        
        <div className="nodes-section">
          <div className="section-header">
            <h2>Storage Nodes</h2>
            <div className="header-actions">
              <div className="search-filter">
                <input 
                  type="text" 
                  placeholder="Search nodes..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input"
                />
                <select 
                  value={filterStatus} 
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="filter-select"
                >
                  <option value="all">All Status</option>
                  <option value="online">Online</option>
                  <option value="warning">Warning</option>
                  <option value="offline">Offline</option>
                </select>
              </div>
              <button 
                onClick={loadData} 
                className="refresh-btn" 
                disabled={isRefreshing}
              >
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>
          
          <div className="nodes-grid">
            {filteredNodes.length === 0 ? (
              <div className="no-nodes">
                <p>No storage nodes found</p>
                <button 
                  className={`add-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleAddNode}
                  title={!isConnected ? "Connect wallet to add" : !isInitialized ? "FHEVM initializing..." : ""}
                >
                  {!isConnected ? "Connect Wallet to Add" : "Add First Node"}
                </button>
              </div>
            ) : filteredNodes.map((node, index) => (
              <div 
                className={`node-card ${node.status}`} 
                key={index}
                onClick={() => setSelectedNode(node)}
              >
                <div className="node-header">
                  <div className="node-id">{node.nodeId}</div>
                  <div className={`status-badge ${node.status}`}>{node.status}</div>
                </div>
                <div className="node-info">
                  <div className="info-row">
                    <span>Region:</span>
                    <strong>{node.region}</strong>
                  </div>
                  <div className="info-row">
                    <span>Health Score:</span>
                    <strong>{node.healthScore}%</strong>
                  </div>
                  <div className="info-row">
                    <span>Uptime:</span>
                    <strong>{node.uptime}%</strong>
                  </div>
                  <div className="info-row">
                    <span>Capacity:</span>
                    <strong>
                      {node.isVerified ? 
                        `${node.decryptedValue}GB` : 
                        "🔒 Encrypted"
                      }
                    </strong>
                  </div>
                </div>
                <div className="node-actions">
                  <button 
                    className={`decrypt-btn ${node.isVerified ? 'verified' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDecryptClick(node.nodeId);
                    }}
                    disabled={!isConnected || node.isVerified}
                  >
                    {node.isVerified ? "✅ Verified" : "🔓 Decrypt"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      
      {showAddModal && (
        <div className="modal-overlay">
          <div className="add-node-modal">
            <div className="modal-header">
              <h2>Add Storage Node</h2>
              <button onClick={() => setShowAddModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE 🔐 Storage Capacity</strong>
                <p>Storage capacity encrypted with FHE 🔐 (Integer only)</p>
              </div>
              
              <div className="form-group">
                <label>Node ID *</label>
                <input 
                  type="text" 
                  value={newNodeData.nodeId} 
                  onChange={(e) => setNewNodeData({...newNodeData, nodeId: e.target.value})} 
                  placeholder="Enter node identifier..." 
                />
              </div>
              
              <div className="form-group">
                <label>Storage Capacity (GB) *</label>
                <input 
                  type="number" 
                  value={newNodeData.capacity} 
                  onChange={(e) => setNewNodeData({...newNodeData, capacity: e.target.value})} 
                  placeholder="Enter capacity in GB..." 
                  step="1"
                  min="0"
                />
                <div className="data-type-label">FHE Encrypted Integer</div>
              </div>
              
              <div className="form-group">
                <label>Region *</label>
                <select 
                  value={newNodeData.region} 
                  onChange={(e) => setNewNodeData({...newNodeData, region: e.target.value})}
                >
                  <option value="US-West">US West</option>
                  <option value="US-East">US East</option>
                  <option value="EU-Central">EU Central</option>
                  <option value="EU-West">EU West</option>
                  <option value="Asia-East">Asia East</option>
                </select>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowAddModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={addNode} 
                disabled={addingNode || isEncrypting || !newNodeData.nodeId || !newNodeData.capacity} 
                className="submit-btn"
              >
                {addingNode || isEncrypting ? "Encrypting and Adding..." : "Add Node"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedNode && (
        <div className="modal-overlay">
          <div className="node-detail-modal">
            <div className="modal-header">
              <h2>Node Details</h2>
              <button onClick={() => { 
                setSelectedNode(null); 
                setDecryptedCapacity(null); 
              }} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="node-info-detailed">
                <div className="info-item">
                  <span>Node ID:</span>
                  <strong>{selectedNode.nodeId}</strong>
                </div>
                <div className="info-item">
                  <span>Status:</span>
                  <strong className={`status-text ${selectedNode.status}`}>{selectedNode.status}</strong>
                </div>
                <div className="info-item">
                  <span>Region:</span>
                  <strong>{selectedNode.region}</strong>
                </div>
                <div className="info-item">
                  <span>Creator:</span>
                  <strong>{selectedNode.creator.substring(0, 6)}...{selectedNode.creator.substring(38)}</strong>
                </div>
                <div className="info-item">
                  <span>Created:</span>
                  <strong>{new Date(selectedNode.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                <div className="info-item">
                  <span>Health Score:</span>
                  <strong>{selectedNode.healthScore}%</strong>
                </div>
                <div className="info-item">
                  <span>Uptime:</span>
                  <strong>{selectedNode.uptime}%</strong>
                </div>
              </div>
              
              <div className="data-section">
                <h3>Encrypted Storage Data</h3>
                
                <div className="data-row">
                  <div className="data-label">Storage Capacity:</div>
                  <div className="data-value">
                    {selectedNode.isVerified && selectedNode.decryptedValue ? 
                      `${selectedNode.decryptedValue}GB (Verified)` : 
                      decryptedCapacity !== null ? 
                      `${decryptedCapacity}GB (Decrypted)` : 
                      "🔒 FHE Encrypted"
                    }
                  </div>
                  {!isConnected ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="Connect wallet to decrypt"
                    >
                      🔐 Connect to Decrypt
                    </button>
                  ) : !isInitialized ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="FHEVM initializing..."
                    >
                      ⏳ Initializing...
                    </button>
                  ) : (
                    <button 
                      className={`decrypt-btn ${(selectedNode.isVerified || decryptedCapacity !== null) ? 'decrypted' : ''}`}
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (selectedNode.isVerified || decryptedCapacity !== null) { 
                          setDecryptedCapacity(null); 
                          return; 
                        }
                        const decrypted = await handleDecryptClick(selectedNode.nodeId);
                        if (decrypted !== null) {
                          setDecryptedCapacity(decrypted);
                        }
                      }} 
                      disabled={isDecrypting || fheIsDecrypting}
                    >
                      {isDecrypting || fheIsDecrypting ? (
                        "🔓 Decrypting..."
                      ) : selectedNode.isVerified ? (
                        "✅ Verified"
                      ) : decryptedCapacity !== null ? (
                        "🔄 Re-decrypt"
                      ) : (
                        "🔓 Decrypt Capacity"
                      )}
                    </button>
                  )}
                </div>
              </div>
              
              {(selectedNode.isVerified || decryptedCapacity !== null) && (
                <div className="analysis-section">
                  <h3>Storage Analysis</h3>
                  <div className="analysis-grid">
                    <div className="analysis-item">
                      <span>Encrypted Value</span>
                      <strong>🔐 {selectedNode.publicValue1}</strong>
                    </div>
                    <div className="analysis-item">
                      <span>Decrypted Value</span>
                      <strong>🔓 {selectedNode.isVerified ? selectedNode.decryptedValue : decryptedCapacity}GB</strong>
                    </div>
                    <div className="analysis-item">
                      <span>FHE Protected</span>
                      <strong>✅ Yes</strong>
                    </div>
                    <div className="analysis-item">
                      <span>Verification Status</span>
                      <strong>{selectedNode.isVerified ? "On-chain Verified" : "Locally Decrypted"}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            <div className="modal-footer">
              <button onClick={() => { 
                setSelectedNode(null); 
                setDecryptedCapacity(null); 
              }} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;